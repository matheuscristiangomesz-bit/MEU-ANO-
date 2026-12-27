export const MENU_TABS = [
  'Dashboard',
  'Financeiro',
  'Hábitos',
  'Agenda',
  'Tarefas',
  'Metas',
  'Pomodoro',
  'Estatísticas',
] as const;

export type TabId = (typeof MENU_TABS)[number];

export interface Movimentacao {
  v: number;
  d: string; // YYYY-MM-DD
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

export interface AppDataState {
  lanc: Lancamento[];
  metaf: MetaFinanceira[];
  hab: Habito[];
  comp: Compromisso[];
  tar: Tarefa[];
  meta: MetaPessoal[];
  sess: SessaoFoco[];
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
};

// Synchronized verbatim with firebase-blueprint.json and firestore.rules
export const LIMITS = {
  displayNameMax: 120,
  emailMax: 200,
  photoURLMax: 500,
  tituloMax: 160,
  descMax: 160,
  nomeMax: 120,
  catMax: 60,
  obsMax: 500,
  etapaMax: 120,
  movsMax: 200,
  feitosMax: 400,
  etapasMax: 100,
  valorMax: 1_000_000_000,
  pomoMin: 1,
  pomoMax: 180,
} as const;

export const META_CATEGORIAS: MetaCategoria[] = [
  'Pessoal',
  'Profissional',
  'Financeira',
  'Estudos',
  'Saúde',
  'Outros',
];

export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^\d{2}:\d{2}$/;
export const ID_RE = /^[a-zA-Z0-9_-]+$/;

export function sanitizeStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function sanitizeOptStr(value: string | null | undefined, maxLen: number): string | null {
  if (!value) return null;
  const trimmed = value.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : null;
}

export function safeId(raw?: string): string {
  if (raw && ID_RE.test(raw) && raw.length <= 128) return raw;
  return crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
}
