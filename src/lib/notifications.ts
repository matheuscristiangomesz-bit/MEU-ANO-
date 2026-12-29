import type { AppDataState, PrefNotificacoes, TabId } from '../types';
import { iso, sem, sum } from './date';

export interface AppNotification {
  id: string;
  category: 'tarefas' | 'compromissos' | 'habitos' | 'agua' | 'saude' | 'resumo';
  title: string;
  body: string;
  tab: TabId;
  severity: 'info' | 'warn';
}

export function isWithinQuietHours(
  nowHHMM: string,
  quietStart: string,
  quietEnd: string
): boolean {
  if (!quietStart || !quietEnd || quietStart === quietEnd) return false;
  if (quietStart < quietEnd) {
    return nowHHMM >= quietStart && nowHHMM < quietEnd;
  }
  // Crosses midnight (e.g. 22:00 to 07:00)
  return nowHHMM >= quietStart || nowHHMM < quietEnd;
}

export function nowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function buildNotifications(
  data: AppDataState,
  prefs: Omit<PrefNotificacoes, 'ownerId' | 'tipo'>,
  metaAguaMl: number
): AppNotification[] {
  const items: AppNotification[] = [];
  const today = iso();
  const currentTime = nowHHMM();
  const currentWeek = sem(today);

  // Tasks: overdue & due today (grouped!)
  if (prefs.tarefas) {
    const overdue = data.tar.filter((t) => t.status !== 'concluída' && t.data < today);
    const dueToday = data.tar.filter((t) => t.status !== 'concluída' && t.data === today);
    if (overdue.length > 0) {
      items.push({
        id: `tar-overdue-${today}-${overdue.length}`,
        category: 'tarefas',
        title:
          overdue.length === 1
            ? '1 tarefa atrasada'
            : `${overdue.length} tarefas atrasadas`,
        body: overdue
          .slice(0, 3)
          .map((t) => t.titulo)
          .join(', '),
        tab: 'Tarefas',
        severity: 'warn',
      });
    }
    if (dueToday.length > 0) {
      items.push({
        id: `tar-today-${today}-${dueToday.length}`,
        category: 'tarefas',
        title:
          dueToday.length === 1
            ? '1 tarefa vence hoje'
            : `${dueToday.length} tarefas vencem hoje`,
        body: dueToday
          .slice(0, 3)
          .map((t) => t.titulo)
          .join(', '),
        tab: 'Tarefas',
        severity: 'info',
      });
    }
  }

  // Appointments today
  if (prefs.compromissos) {
    const todayComp = data.comp
      .filter((c) => c.data === today && c.fim >= currentTime)
      .sort((a, b) => a.ini.localeCompare(b.ini));
    if (todayComp.length > 0) {
      items.push({
        id: `comp-today-${today}-${todayComp.length}`,
        category: 'compromissos',
        title:
          todayComp.length === 1
            ? `Compromisso hoje às ${todayComp[0].ini}`
            : `${todayComp.length} compromissos hoje`,
        body: todayComp
          .slice(0, 3)
          .map((c) => `${c.ini} ${c.titulo}`)
          .join(' · '),
        tab: 'Agenda',
        severity: 'info',
      });
    }
  }

  // Pending habits today
  if (prefs.habitos) {
    const pendingHabits = data.hab.filter(
      (h) =>
        !(h.feitos || []).some((d) =>
          h.freq === 'semanal' ? sem(d) === currentWeek : d === today
        )
    );
    if (pendingHabits.length > 0) {
      items.push({
        id: `hab-pending-${today}-${pendingHabits.length}`,
        category: 'habitos',
        title:
          pendingHabits.length === 1
            ? '1 hábito pendente hoje'
            : `${pendingHabits.length} hábitos pendentes hoje`,
        body: pendingHabits
          .slice(0, 3)
          .map((h) => h.nome)
          .join(', '),
        tab: 'Hábitos',
        severity: 'info',
      });
    }
  }

  // Water goal remaining
  if (prefs.agua) {
    const drunk = sum(
      data.agua.filter((a) => a.data === today),
      (a) => a.ml
    );
    if (drunk < metaAguaMl) {
      const falta = metaAguaMl - drunk;
      items.push({
        id: `agua-${today}-${Math.floor(drunk / 500)}`,
        category: 'agua',
        title: 'Meta de água em aberto',
        body: `Você bebeu ${drunk} ml de ${metaAguaMl} ml. Faltam ${falta} ml hoje.`,
        tab: 'Água',
        severity: 'info',
      });
    }
  }

  // Upcoming health check-up reminder (non-sensitive date check only)
  const upcomingExams = data.exames.filter((ex) => {
    if (!ex.proximoCheckup) return false;
    const diff = Math.ceil(
      (new Date(`${ex.proximoCheckup}T12:00:00`).getTime() -
        new Date(`${today}T12:00:00`).getTime()) /
        86_400_000
    );
    return diff <= 30;
  });
  if (upcomingExams.length > 0) {
    items.push({
      id: `saude-checkup-${today}-${upcomingExams.length}`,
      category: 'saude',
      title:
        upcomingExams.length === 1
          ? '1 lembrete de check-up próximo'
          : `${upcomingExams.length} lembretes de check-up próximos`,
      body: 'Abra a aba Saúde para conferir as datas de renovação.',
      tab: 'Saúde',
      severity: 'warn',
    });
  }

  // Optional daily summary
  if (prefs.resumoDiario && currentTime >= prefs.resumoHorario) {
    const pendingTasks = data.tar.filter((t) => t.status !== 'concluída').length;
    const waterToday = sum(
      data.agua.filter((a) => a.data === today),
      (a) => a.ml
    );
    items.push({
      id: `resumo-${today}`,
      category: 'resumo',
      title: 'Resumo do dia',
      body: `${pendingTasks} tarefa(s) em aberto · ${waterToday}/${metaAguaMl} ml de água.`,
      tab: 'Dashboard',
      severity: 'info',
    });
  }

  return items;
}

const SENT_STORAGE_KEY = 'meu_ano_notif_sent_v1';

interface SentLog {
  day: string;
  ids: string[];
}

function readSentLog(): SentLog {
  const today = iso();
  try {
    const raw = localStorage.getItem(SENT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SentLog;
      if (parsed.day === today && Array.isArray(parsed.ids)) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return { day: today, ids: [] };
}

function writeSentLog(log: SentLog) {
  try {
    localStorage.setItem(SENT_STORAGE_KEY, JSON.stringify(log));
  } catch {
    // ignore storage errors
  }
}

export async function dispatchBrowserNotifications(
  notifications: AppNotification[],
  prefs: Omit<PrefNotificacoes, 'ownerId' | 'tipo'>
): Promise<number> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 0;
  if (Notification.permission !== 'granted') return 0;
  if (isWithinQuietHours(nowHHMM(), prefs.silencioInicio, prefs.silencioFim)) return 0;

  const log = readSentLog();
  let sentCount = 0;

  for (const n of notifications) {
    if (log.ids.length >= prefs.limiteDiario) break;
    if (log.ids.includes(n.id)) continue;

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.showNotification(n.title, {
            body: n.body,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
            tag: n.category,
            data: { url: '/', tab: n.tab },
          });
        } else {
          new Notification(n.title, { body: n.body, icon: '/pwa-192x192.png', tag: n.category });
        }
      } else {
        new Notification(n.title, { body: n.body, icon: '/pwa-192x192.png', tag: n.category });
      }
      log.ids.push(n.id);
      sentCount++;
    } catch {
      // browser blocked or unavailable
    }
  }

  if (sentCount > 0) writeSentLog(log);
  return sentCount;
}
