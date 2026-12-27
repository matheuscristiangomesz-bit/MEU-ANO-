import type { Habito, MetaFinanceira, MetaPessoal } from '../types';

export function iso(d: Date = new Date()): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
}

export function dia(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return iso(d);
}

export function sem(dateIso: string): string {
  const d = new Date(`${dateIso}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return iso(d);
}

export function diasDaSemanaAtual(): string[] {
  const start = new Date(`${sem(iso())}T12:00:00`);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return iso(d);
  });
}

export function brl(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function br(dateIso: string): string {
  if (!dateIso || !dateIso.includes('-')) return dateIso;
  return dateIso.split('-').reverse().join('/');
}

export function sum<T>(list: T[], fn: (item: T) => number): number {
  return list.reduce((acc, item) => acc + fn(item), 0);
}

export function totalMetaFinanceira(m: Pick<MetaFinanceira, 'movs'>): number {
  return sum(m.movs || [], (x) => x.v);
}

export function diasRestantes(prazoIso: string): number {
  const diff = new Date(`${prazoIso}T12:00:00`).getTime() - new Date(`${iso()}T12:00:00`).getTime();
  return Math.ceil(diff / 86_400_000);
}

export function calcSequencia(feitos: string[], semanal: boolean): number {
  const set = new Set(semanal ? feitos.map(sem) : feitos);
  const step = semanal ? 7 : 1;
  const keyAt = (n: number) => (semanal ? sem(dia(-n)) : dia(-n));
  let offset = set.has(keyAt(0)) ? 0 : step;
  let count = 0;
  while (set.has(keyAt(offset))) {
    count++;
    offset += step;
  }
  return count;
}

export function calcConsistencia30(hab: Habito): number {
  const today = iso();
  const created = hab.criado || today;
  const days = Array.from({ length: 30 }, (_, i) => dia(-i)).filter((d) => d >= created);
  if (days.length === 0) return 0;
  const semanal = hab.freq === 'semanal';
  const periods = [...new Set(semanal ? days.map(sem) : days)];
  const doneSet = new Set(semanal ? (hab.feitos || []).map(sem) : hab.feitos || []);
  const hit = periods.filter((p) => doneSet.has(p)).length;
  return periods.length > 0 ? (hit / periods.length) * 100 : 0;
}

export function calcProgressoMeta(m: Pick<MetaPessoal, 'pct' | 'etapas'>): number {
  if (m.pct !== null && m.pct !== undefined) return m.pct;
  const list = m.etapas || [];
  if (list.length === 0) return 0;
  return (list.filter((e) => e.f).length / list.length) * 100;
}

export function fmtTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function noPeriodoAgenda(dateIso: string, refDate: string, view: 'dia' | 'semana' | 'mês'): boolean {
  if (view === 'dia') return dateIso === refDate;
  if (view === 'semana') return sem(dateIso) === sem(refDate);
  return dateIso.slice(0, 7) === refDate.slice(0, 7);
}

export const DIAS_SIGLA = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] as const;
