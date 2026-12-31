import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read Firebase projectId strictly for stateless verifyIdToken (no IAM required)
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseProjectId = process.env.FIREBASE_PROJECT_ID || '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const raw = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as { projectId?: string };
    if (raw.projectId && raw.projectId !== 'remixed-project-id') {
      firebaseProjectId = raw.projectId;
    }
  } catch (err) {
    console.error('Failed to read firebase-applet-config.json:', err);
  }
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : undefined);

// Per-user sliding window rate limiter (15 requests per 10 minutes)
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQ = 15;
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(uid: string): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const prev = (rateBuckets.get(uid) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQ) {
    const oldest = prev[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000));
    rateBuckets.set(uid, prev);
    return { allowed: false, remaining: 0, retryAfterSec };
  }
  prev.push(now);
  rateBuckets.set(uid, prev);
  return { allowed: true, remaining: RATE_MAX_REQ - prev.length, retryAfterSec: 0 };
}

// Rate limiter for auth attempts (prevents brute force / email bombing)
const authRateBuckets = new Map<string, number[]>();
const AUTH_LIMITS = {
  login: { max: 10, windowMs: 10 * 60 * 1000 },
  signup: { max: 6, windowMs: 15 * 60 * 1000 },
  magic_link: { max: 5, windowMs: 15 * 60 * 1000 },
  reset: { max: 5, windowMs: 15 * 60 * 1000 },
} as const;
type AuthAction = keyof typeof AUTH_LIMITS;

function checkAuthRateLimit(key: string, action: AuthAction): { allowed: boolean; retryAfterSec: number } {
  const cfg = AUTH_LIMITS[action];
  const now = Date.now();
  const prev = (authRateBuckets.get(key) || []).filter((ts) => now - ts < cfg.windowMs);
  if (prev.length >= cfg.max) {
    const oldest = prev[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((cfg.windowMs - (now - oldest)) / 1000));
    authRateBuckets.set(key, prev);
    return { allowed: false, retryAfterSec };
  }
  prev.push(now);
  authRateBuckets.set(key, prev);
  // Keep map bounded in long-lived servers
  if (authRateBuckets.size > 5000) {
    for (const [k, list] of authRateBuckets.entries()) {
      if (list.every((ts) => now - ts > 15 * 60 * 1000)) {
        authRateBuckets.delete(k);
      }
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

function hashKeyPart(raw: string): string {
  return crypto.createHash('sha256').update(raw.trim().toLowerCase()).digest('hex').slice(0, 24);
}

interface AuthedRequest extends Request {
  userUid?: string;
}

async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autenticação necessária para usar o assistente.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 4096) {
    res.status(401).json({ error: 'Token de autenticação inválido.' });
    return;
  }
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    if (!decoded.uid) {
      res.status(401).json({ error: 'Sessão inválida. Entre novamente.' });
      return;
    }
    req.userUid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ error: 'Sessão expirada ou inválida. Faça login novamente.' });
  }
}

const SYSTEM_INSTRUCTION = `Você é o assistente do aplicativo "MEU ANO", um app brasileiro de produtividade e gestão pessoal com tema escuro.
Suas funções:
- Responder dúvidas práticas sobre como usar as abas do app: Dashboard, Financeiro, Hábitos, Agenda, Tarefas, Metas, Alimentação, Água, Check-up laboral, Livros/Filmes/Séries, Pomodoro, Estatísticas, Notificações e Assistente.
- Ajudar o usuário a organizar tarefas, metas, etapas, hábitos, leitura e rotina de forma objetiva e realista.
- Responder sempre em português do Brasil, de forma clara, direta, respeitosa e sem exageros.
- Nunca invente dados sobre o usuário que não foram explicitamente fornecidos no contexto autorizado.
- Se o usuário perguntar sobre saúde, exames, sintomas, dieta clínica ou medicamentos, forneça apenas informações gerais e educativas e oriente sempre a procurar um médico, nutricionista ou profissional de saúde habilitado. Você NÃO diagnostica, NÃO interpreta laudos como diagnóstico e NÃO prescreve tratamentos.
- Se não tiver certeza sobre algo, diga claramente.`;

interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
}

function sanitizeHistory(raw: unknown): ChatTurnInput[] {
  if (!Array.isArray(raw)) return [];
  const result: ChatTurnInput[] = [];
  for (const item of raw.slice(-12)) {
    if (
      item &&
      typeof item === 'object' &&
      'role' in item &&
      'content' in item &&
      (item.role === 'user' || item.role === 'assistant') &&
      typeof item.content === 'string'
    ) {
      const content = item.content.trim().slice(0, 2000);
      if (content) {
        result.push({ role: item.role, content });
      }
    }
  }
  return result;
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/auth/guard', (req: Request, res: Response) => {
    const body = req.body as { action?: unknown; email?: unknown } | null;
    const action = typeof body?.action === 'string' ? body.action : '';
    if (!(action in AUTH_LIMITS)) {
      res.status(400).json({ error: 'Ação inválida.' });
      return;
    }
    const typedAction = action as AuthAction;
    const ip = hashKeyPart(req.ip || req.socket.remoteAddress || 'unknown');
    const ipCheck = checkAuthRateLimit(`ip:${typedAction}:${ip}`, typedAction);
    if (!ipCheck.allowed) {
      res.setHeader('Retry-After', String(ipCheck.retryAfterSec));
      res.status(429).json({
        allowed: false,
        retryAfterSec: ipCheck.retryAfterSec,
        error: 'Você tentou muitas vezes. Aguarde alguns minutos e tente de novo.',
      });
      return;
    }

    if (
      (typedAction === 'magic_link' || typedAction === 'reset') &&
      typeof body?.email === 'string' &&
      body.email.trim().length > 0
    ) {
      const emailHash = hashKeyPart(body.email);
      const emailCheck = checkAuthRateLimit(`em:${typedAction}:${emailHash}`, typedAction);
      if (!emailCheck.allowed) {
        res.setHeader('Retry-After', String(emailCheck.retryAfterSec));
        res.status(429).json({
          allowed: false,
          retryAfterSec: emailCheck.retryAfterSec,
          error: 'Aguarde alguns minutos antes de solicitar um novo e-mail.',
        });
        return;
      }
    }

    res.json({ allowed: true });
  });

  app.post('/api/auth/sessions/revoke-all', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.userUid!;
    try {
      await getAuth(adminApp).revokeRefreshTokens(uid);
      res.json({ ok: true, revokedTokens: true });
    } catch {
      // Starter Tier projects may not grant Admin IAM to revokeRefreshTokens;
      // clients still revoke active sessions immediately via Firestore listener.
      res.json({ ok: true, revokedTokens: false });
    }
  });

  app.post('/api/assistant', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.userUid!;
    const rl = checkRateLimit(uid);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({
        error: `Limite de uso atingido. Aguarde cerca de ${Math.ceil(rl.retryAfterSec / 60)} min para enviar outra pergunta.`,
      });
      return;
    }

    const body = req.body as {
      message?: unknown;
      history?: unknown;
      includeContext?: unknown;
      userContext?: unknown;
    } | null;

    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    if (!message || message.length > 1500) {
      res.status(400).json({ error: 'Envie uma pergunta com entre 1 e 1500 caracteres.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'O serviço de IA ainda não está configurado no servidor (chave ausente).',
      });
      return;
    }

    const history = sanitizeHistory(body?.history);
    const includeContext = body?.includeContext === true;
    const contextText =
      includeContext && typeof body?.userContext === 'string'
        ? body.userContext.trim().slice(0, 3500)
        : '';

    const systemWithContext = contextText
      ? `${SYSTEM_INSTRUCTION}\n\nContexto autorizado pelo próprio usuário (sem dados sensíveis de saúde):\n${contextText}`
      : SYSTEM_INSTRUCTION;

    const inputSteps: Array<
      | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
      | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
    > = [];

    for (const turn of history) {
      if (turn.role === 'user') {
        inputSteps.push({ type: 'user_input', content: [{ type: 'text', text: turn.content }] });
      } else {
        inputSteps.push({ type: 'model_output', content: [{ type: 'text', text: turn.content }] });
      }
    }
    inputSteps.push({ type: 'user_input', content: [{ type: 'text', text: message }] });

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputSteps,
        system_instruction: systemWithContext,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const reply = (interaction.output_text ?? '').trim();
      if (!reply) {
        res.status(502).json({ error: 'O assistente não retornou uma resposta válida. Tente novamente.' });
        return;
      }

      res.json({ reply, remaining: rl.remaining });
    } catch (err) {
      console.error('Assistant API error:', err);
      const rawMsg = err instanceof Error ? err.message : '';
      if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
        res.status(429).json({
          error: 'Limite de solicitações da IA temporariamente atingido. Tente novamente em instantes.',
        });
        return;
      }
      if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED')) {
        res.status(503).json({
          error: 'Chave da API de IA inválida ou sem permissão no servidor.',
        });
        return;
      }
      res.status(502).json({
        error: 'Não foi possível consultar o assistente agora. Tente novamente.',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`MEU ANO server listening on http://localhost:${port}`);
  });
}

void createApp();
