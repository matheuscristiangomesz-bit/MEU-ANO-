export const MENU_TABS = [
  'Dashboard',
  'Financeiro',
  'Hábitos',
  'Agenda',
  'Tarefas',
  'Metas',
  'Alimentação',
  'Água',
  'Saúde',
  'Mídia',
  'Pomodoro',
  'Estatísticas',
  'Assistente',
  'Notificações',
  'Configurações',
] as const;

export type TabId = (typeof MENU_TABS)[number];

export interface Movimentacao {
  v: number;
  d: string;
}

export interface Etapa {
  t: string;
  f: boolean;
}

export interface Lancamento {
  id: string;
  ownerId: string;
  tipo: 'receita' | 'despesa';
  desc: string;
  cat: string;
  valor: number;
  data: string;
}

export interface MetaFinanceira {
  id: string;
  ownerId: string;
  nome: string;
  alvo: number;
  ini: string;
  prazo: string;
  obs: string | null;
  movs: Movimentacao[];
}

export interface Habito {
  id: string;
  ownerId: string;
  nome: string;
  freq: 'diária' | 'semanal';
  hor: string | null;
  criado: string;
  feitos: string[];
}

export interface Compromisso {
  id: string;
  ownerId: string;
  titulo: string;
  data: string;
  ini: string;
  fim: string;
  obs: string | null;
}

export type TarefaPrioridade = 'baixa' | 'média' | 'alta';
export type TarefaStatus = 'pendente' | 'em andamento' | 'concluída';

export interface Tarefa {
  id: string;
  ownerId: string;
  titulo: string;
  obs: string | null;
  data: string;
  hor: string | null;
  prio: TarefaPrioridade;
  status: TarefaStatus;
  cat: string | null;
}

export type MetaCategoria =
  | 'Pessoal'
  | 'Profissional'
  | 'Financeira'
  | 'Estudos'
  | 'Saúde'
  | 'Outros';

export type MetaStatus = 'em andamento' | 'pausada' | 'concluída';

export interface MetaPessoal {
  id: string;
  ownerId: string;
  nome: string;
  obs: string | null;
  cat: MetaCategoria;
  ini: string;
  prazo: string;
  status: MetaStatus;
  pct: number | null;
  etapas: Etapa[];
}

export interface SessaoFoco {
  id: string;
  ownerId: string;
  data: string;
  min: number;
}

export interface FraseFavorita {
  id: string;
  ownerId: string;
  quoteId: number;
  texto: string;
  autor: string | null;
  favoritadaEm: string;
}

export type RefeicaoTipo = 'café da manhã' | 'almoço' | 'jantar' | 'lanches';

export interface AlimentoItem {
  nome: string;
  gramas: number;
  kcal: number | null;
  prot: number | null;
  carb: number | null;
  gord: number | null;
}

export interface Refeicao {
  id: string;
  ownerId: string;
  tipo: RefeicaoTipo;
  data: string;
  hor: string;
  itens: AlimentoItem[];
  totalGramas: number;
  obs: string | null;
}

export interface PesoCorporal {
  id: string;
  ownerId: string;
  data: string;
  kg: number;
  obs: string | null;
}

export interface AguaRegistro {
  id: string;
  ownerId: string;
  data: string;
  hor: string;
  ml: number;
}

export interface PrefAgua {
  ownerId: string;
  tipo: 'agua';
  metaMl: number;
}

export interface PrefNotificacoes {
  ownerId: string;
  tipo: 'notificacoes';
  tarefas: boolean;
  compromissos: boolean;
  habitos: boolean;
  agua: boolean;
  resumoDiario: boolean;
  resumoHorario: string;
  silencioInicio: string;
  silencioFim: string;
  limiteDiario: number;
}

export interface PrefMidias {
  ownerId: string;
  tipo: 'midias';
  metaLivros: number;
  metaFilmes: number;
  metaSeries: number;
}

export type ObjetivoPrincipal =
  | 'financas'
  | 'saude'
  | 'estudos'
  | 'produtividade'
  | 'outro';

export interface PrefPerfil {
  ownerId: string;
  tipo: 'perfil';
  nome: string | null;
  objetivo: ObjetivoPrincipal | null;
  onboardingDone: boolean;
  termosAceitosEm: string | null;
  termosVersao: string;
}

export interface SessaoDispositivo {
  id: string;
  ownerId: string;
  deviceName: string;
  deviceType: 'desktop' | 'mobile' | 'tablet';
  browser: string;
  os: string;
  revoked: boolean;
  lastActiveAt?: { toMillis?: () => number; toDate?: () => Date } | null;
  createdAt?: { toMillis?: () => number; toDate?: () => Date } | null;
}

export interface SaudeVaultConfig {
  ownerId: string;
  saltB64: string;
  verifyB64: string;
  verifyIvB64: string;
  lgpdConsentAt: unknown;
}

export interface ExameDecryptedPayload {
  nome: string;
  medico: string;
  obs: string;
  resultado: string;
}

export interface ExameAnexoMeta {
  fileName: string;
  mimeType: string;
  size: number;
}

export interface ExameSaude {
  id: string;
  ownerId: string;
  tipo: string;
  data: string;
  proximoCheckup: string | null;
  periodicidadeMeses: number;
  encryptedPayload: string;
  ivB64: string;
  hasAnexo: boolean;
  anexoMetaB64: string | null;
  anexoIvB64: string | null;
  totalPartes: number;
}

export interface AssistenteMsg {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt?: { toMillis?: () => number } | null;
}

export type MidiaTipo = 'livro' | 'filme' | 'serie';
export type MidiaStatus = 'quero' | 'andamento' | 'concluido' | 'abandonado';

export interface MidiaItem {
  id: string;
  ownerId: string;
  tipo: MidiaTipo;
  status: MidiaStatus;
  titulo: string;
  genero: string | null;
  inicio: string | null;
  termino: string | null;
  nota: number | null;
  comentario: string | null;
  capaUrl: string | null;
  hasCapaUpload: boolean;
  autor: string | null;
  paginasLidas: number | null;
  paginasTotal: number | null;
  temporadaAtual: number | null;
  episodioAtual: number | null;
}

export interface AppDataState {
  lanc: Lancamento[];
  metaf: MetaFinanceira[];
  hab: Habito[];
  comp: Compromisso[];
  tar: Tarefa[];
  meta: MetaPessoal[];
  sess: SessaoFoco[];
  frases: FraseFavorita[];
  refeicoes: Refeicao[];
  pesos: PesoCorporal[];
  agua: AguaRegistro[];
  exames: ExameSaude[];
  msgs: AssistenteMsg[];
  midias: MidiaItem[];
}

export type CollectionKey = keyof AppDataState;

export const COLLECTION_PATHS: Record<CollectionKey, string> = {
  lanc: 'lancamentos',
  metaf: 'metas_financeiras',
  hab: 'habitos',
  comp: 'compromissos',
  tar: 'tarefas',
  meta: 'metas_pessoais',
  sess: 'sessoes_foco',
  frases: 'frases_favoritas',
  refeicoes: 'refeicoes',
  pesos: 'pesos',
  agua: 'agua_registros',
  exames: 'exames',
  msgs: 'assistente_msgs',
  midias: 'midias',
};

export const DEFAULT_PREF_AGUA = { metaMl: 2000 };
export const DEFAULT_PREF_NOTIF: Omit<PrefNotificacoes, 'ownerId' | 'tipo'> = {
  tarefas: true,
  compromissos: true,
  habitos: true,
  agua: true,
  resumoDiario: false,
  resumoHorario: '09:00',
  silencioInicio: '22:00',
  silencioFim: '07:00',
  limiteDiario: 6,
};
export const DEFAULT_PREF_MIDIAS: Omit<PrefMidias, 'ownerId' | 'tipo'> = {
  metaLivros: 12,
  metaFilmes: 24,
  metaSeries: 6,
};
export const TERMOS_VERSAO_ATUAL = '2026-12';
export const DEFAULT_PREF_PERFIL: Omit<PrefPerfil, 'ownerId' | 'tipo'> = {
  nome: null,
  objetivo: null,
  onboardingDone: false,
  termosAceitosEm: null,
  termosVersao: TERMOS_VERSAO_ATUAL,
};

export const OBJETIVO_LABELS: Record<ObjetivoPrincipal, string> = {
  financas: 'Finanças',
  saude: 'Saúde',
  estudos: 'Estudos',
  produtividade: 'Produtividade',
  outro: 'Outro',
};

export const LIMITS = {
  displayNameMax: 120,
  emailMax: 200,
  photoURLMax: 500,
  tituloMax: 160,
  midiaTituloMax: 180,
  descMax: 160,
  nomeMax: 120,
  catMax: 60,
  obsMax: 500,
  comentarioMax: 1000,
  etapaMax: 120,
  alimentoMax: 100,
  movsMax: 200,
  feitosMax: 400,
  etapasMax: 100,
  itensRefeicaoMax: 40,
  valorMax: 1_000_000_000,
  pomoMin: 1,
  pomoMax: 180,
  exameMaxBytes: 1_800_000,
  exameChunkBytes: 450_000,
  exameMaxPartes: 5,
  capaDataUrlMax: 180_000,
} as const;

export const META_CATEGORIAS: MetaCategoria[] = [
  'Pessoal',
  'Profissional',
  'Financeira',
  'Estudos',
  'Saúde',
  'Outros',
];

export const REFEICAO_TIPOS: RefeicaoTipo[] = [
  'café da manhã',
  'almoço',
  'jantar',
  'lanches',
];

export const EXAME_TIPOS = [
  'Admissional',
  'Periódico',
  'Demissional',
  'Retorno ao trabalho',
  'Mudança de risco',
  'Hemograma / Laboratorial',
  'Audiometria',
  'Acuidade visual',
  'Eletrocardiograma',
  'Espirometria',
  'Raio-X / Imagem',
  'Consulta médica',
  'Outro',
] as const;

export const MIDIA_STATUS_LABELS: Record<MidiaStatus, string> = {
  quero: 'Quero ver/ler',
  andamento: 'Em andamento',
  concluido: 'Concluído',
  abandonado: 'Abandonado',
};

export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^\d{2}:\d{2}$/;
export const ID_RE = /^[a-zA-Z0-9_-]+$/;
export const HTTP_URL_RE = /^https?:\/\/.+/i;

export function sanitizeStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function sanitizeOptStr(value: string | null | undefined, maxLen: number): string | null {
  if (!value) return null;
  const trimmed = value.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : null;
}

export function sanitizeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim().slice(0, 500);
  if (!trimmed) return null;
  if (!HTTP_URL_RE.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString().slice(0, 500);
  } catch {
    return null;
  }
}

export function safeId(raw?: string): string {
  if (raw && ID_RE.test(raw) && raw.length <= 128) return raw;
  return crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
}
