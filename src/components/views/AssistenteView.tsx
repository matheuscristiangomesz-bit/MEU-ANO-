import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import type { AppDataState, AssistenteMsg } from '../../types';
import { auth } from '../../lib/firebase';
import { iso, sem, sum } from '../../lib/date';
import { ConfirmDeleteButton } from '../ConfirmDeleteButton';
import { BTN_PRIMARY, CARD_CLS, INPUT_CLS } from '../uiStyles';

interface AssistenteViewProps {
  messages: AssistenteMsg[];
  data: AppDataState;
  metaAguaMl: number;
  onSaveMsg: (role: 'user' | 'assistant', content: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
  onNotify: (text: string, ok?: boolean) => void;
}

function buildSafeUserContext(data: AppDataState, metaAguaMl: number): string {
  const today = iso();
  const week = sem(today);
  const pendingTasks = data.tar
    .filter((t) => t.status !== 'concluída')
    .slice(0, 10)
    .map((t) => `- ${t.titulo} (vencimento: ${t.data}, prioridade: ${t.prio})`);
  const habits = data.hab.slice(0, 10).map((h) => {
    const done = (h.feitos || []).some((d) => (h.freq === 'semanal' ? sem(d) === week : d === today));
    return `- ${h.nome} (${h.freq}): ${done ? 'concluído' : 'pendente'}`;
  });
  const goals = data.meta.slice(0, 8).map((m) => `- ${m.nome} (${m.status}, prazo ${m.prazo})`);
  const waterToday = sum(
    data.agua.filter((a) => a.data === today),
    (a) => a.ml
  );
  const activeMedia = data.midias
    .filter((m) => m.status === 'andamento')
    .slice(0, 6)
    .map((m) => `- ${m.tipo}: ${m.titulo}`);

  return [
    `Data local: ${today}`,
    `Água hoje: ${waterToday} ml / ${metaAguaMl} ml`,
    `Tarefas abertas (${pendingTasks.length}):\n${pendingTasks.join('\n') || 'nenhuma'}`,
    `Hábitos (${habits.length}):\n${habits.join('\n') || 'nenhum'}`,
    `Metas pessoais (${goals.length}):\n${goals.join('\n') || 'nenhuma'}`,
    `Mídias em andamento (${activeMedia.length}):\n${activeMedia.join('\n') || 'nenhuma'}`,
  ].join('\n\n');
}

export function AssistenteView({
  messages,
  data,
  metaAguaMl,
  onSaveMsg,
  onClearHistory,
  onNotify,
}: AssistenteViewProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [includeContext, setIncludeContext] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const ordered = [...messages].sort((a, b) => {
    const am = a.createdAt?.toMillis?.() ?? 0;
    const bm = b.createdAt?.toMillis?.() ?? 0;
    return am - bm;
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [ordered.length, sending]);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    if (text.length > 1500) {
      onNotify('A pergunta deve ter no máximo 1500 caracteres.');
      return;
    }

    setErrorMsg(null);
    setSending(true);
    setInput('');

    try {
      const user = auth.currentUser;
      if (!user) {
        setErrorMsg('Faça login novamente para usar o assistente.');
        return;
      }
      const idToken = await user.getIdToken();
      await onSaveMsg('user', text);

      const historyPayload = ordered.slice(-10).map((m) => ({
        role: m.role,
        content: m.content.slice(0, 2000),
      }));

      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          message: text,
          history: historyPayload,
          includeContext,
          userContext: includeContext ? buildSafeUserContext(data, metaAguaMl) : '',
        }),
      });

      const body = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!res.ok) {
        setErrorMsg(body.error || 'Não foi possível obter resposta do assistente agora.');
        return;
      }
      if (body.reply) {
        await onSaveMsg('assistant', body.reply.slice(0, 8000));
      }
    } catch {
      setErrorMsg('Erro de conexão ao consultar o assistente. Tente novamente.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 view-enter h-[calc(100dvh-10rem)] md:h-[calc(100dvh-4.5rem)]">
      <header className="flex flex-wrap items-start justify-between gap-3 shrink-0">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Assistente</h1>
          <p className="text-xs text-[#94A3B8]">
            A IA pode cometer erros. Em temas de saúde, traz apenas informação geral e não
            substitui avaliação de um profissional.
          </p>
        </div>
        {ordered.length > 0 && (
          <ConfirmDeleteButton
            isPending={confirmClear}
            onRequest={() => setConfirmClear(true)}
            onCancel={() => setConfirmClear(false)}
            onConfirm={async () => {
              setConfirmClear(false);
              await onClearHistory();
            }}
          />
        )}
      </header>

      <section className={`${CARD_CLS} flex-1 min-h-0 flex flex-col gap-3`}>
        <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer shrink-0 border-b border-[#1E293B] pb-3">
          <input
            type="checkbox"
            checked={includeContext}
            onChange={(e) => setIncludeContext(e.target.checked)}
            className="w-4 h-4 accent-[#38BDF8]"
          />
          <span>
            Autorizar o envio do resumo das minhas tarefas, hábitos, metas, água e mídias (nunca
            inclui exames de saúde).
          </span>
        </label>

        <div className="flex-1 overflow-y-auto flex flex-col gap-3 pr-1 min-h-0">
          {ordered.length === 0 ? (
            <div className="my-auto text-center max-w-md mx-auto flex flex-col gap-2 py-8">
              <p className="text-sm font-medium text-[#E2E8F0]">Como posso ajudar hoje?</p>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Pergunte como usar qualquer aba do MEU ANO ou peça ajuda para quebrar metas em
                etapas, planejar sua semana e organizar sua rotina.
              </p>
            </div>
          ) : (
            ordered.map((m) => (
              <div
                key={m.id}
                className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                  m.role === 'user'
                    ? 'self-end bg-[#2563EB] text-[#F8FAFC]'
                    : 'self-start bg-[#111827] border border-[#1E293B] text-[#E2E8F0]'
                }`}
              >
                {m.content}
              </div>
            ))
          )}
          {sending && (
            <div className="self-start bg-[#111827] border border-[#1E293B] rounded-xl px-4 py-2.5 text-sm text-[#94A3B8]">
              Pensando...
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="text-xs text-[#FCA5A5] bg-[#450A0A]/50 border border-[#7F1D1D] rounded-lg px-3 py-2 shrink-0"
          >
            {errorMsg}
          </p>
        )}

        <form onSubmit={handleSend} className="flex items-center gap-2 pt-2 border-t border-[#1E293B] shrink-0">
          <input
            type="text"
            maxLength={1500}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Digite sua dúvida..."
            disabled={sending}
            className={`${INPUT_CLS} flex-1`}
          />
          <button type="submit" disabled={sending || !input.trim()} className={BTN_PRIMARY}>
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>Enviar</span>
          </button>
        </form>
      </section>
    </div>
  );
}
