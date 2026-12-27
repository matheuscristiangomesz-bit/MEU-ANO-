import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  Clock,
  LayoutDashboard,
  LogOut,
  Repeat,
  Target,
  Wallet,
} from 'lucide-react';
import {
  COLLECTION_PATHS,
  LIMITS,
  MENU_TABS,
  safeId,
  type AppDataState,
  type CollectionKey,
  type Compromisso,
  type Habito,
  type Lancamento,
  type MetaFinanceira,
  type MetaPessoal,
  type SessaoFoco,
  type TabId,
  type Tarefa,
} from './types';
import {
  auth,
  db,
  ensureUserProfile,
  friendlyFirestoreMessage,
  handleFirestoreError,
  OperationType,
  signOutUser,
} from './lib/firebase';
import { iso } from './lib/date';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { DashboardView } from './components/views/DashboardView';
import { FinanceiroView } from './components/views/FinanceiroView';
import { HabitosView } from './components/views/HabitosView';
import { AgendaView } from './components/views/AgendaView';
import { TarefasView } from './components/views/TarefasView';
import { MetasView } from './components/views/MetasView';
import { PomodoroView } from './components/views/PomodoroView';
import { EstatisticasView } from './components/views/EstatisticasView';

const NAV_ICONS: Record<TabId, typeof LayoutDashboard> = {
  Dashboard: LayoutDashboard,
  Financeiro: Wallet,
  Hábitos: Repeat,
  Agenda: CalendarDays,
  Tarefas: CheckSquare,
  Metas: Target,
  Pomodoro: Clock,
  Estatísticas: BarChart3,
};

const EMPTY_STATE: AppDataState = {
  lanc: [],
  metaf: [],
  hab: [],
  comp: [],
  tar: [],
  meta: [],
  sess: [],
};

const ALL_KEYS = Object.keys(COLLECTION_PATHS) as CollectionKey[];

function loadPomoConfig(): [number, number, number] {
  try {
    const raw = localStorage.getItem('meu_ano_pomo');
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (
        Array.isArray(parsed) &&
        parsed.length === 3 &&
        parsed.every((n) => typeof n === 'number' && n >= 1 && n <= 180)
      ) {
        return [parsed[0], parsed[1], parsed[2]];
      }
    }
  } catch {
    // ignore storage errors
  }
  return [25, 5, 15];
}

function MeuAnoApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [data, setData] = useState<AppDataState>(EMPTY_STATE);
  const [readyKeys, setReadyKeys] = useState<Set<CollectionKey>>(new Set());
  const [tab, setTab] = useState<TabId>('Dashboard');
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [avatarError, setAvatarError] = useState(false);
  const noticeTimer = useRef<number | null>(null);

  // Pomodoro state lives in App so timer survives tab changes
  const [pomoCfg, setPomoCfg] = useState<[number, number, number]>(loadPomoConfig);
  const [pomoMode, setPomoMode] = useState<0 | 1 | 2>(0);
  const [pomoRemaining, setPomoRemaining] = useState<number>(() => loadPomoConfig()[0] * 60);
  const [pomoEndAt, setPomoEndAt] = useState<number | null>(null);
  const pomoCycleRef = useRef(0);

  const notify = useCallback((text: string, ok = false) => {
    setNotice({ text, ok });
    if (noticeTimer.current !== null) {
      window.clearTimeout(noticeTimer.current);
    }
    noticeTimer.current = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAvatarError(false);
      setAuthReady(true);
      if (u) {
        void ensureUserProfile(u).catch((err) => {
          console.error('Profile sync error:', err);
        });
      } else {
        setData(EMPTY_STATE);
        setReadyKeys(new Set());
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubscribers = ALL_KEYS.map((key) => {
      const colName = COLLECTION_PATHS[key];
      const path = `users/${uid}/${colName}`;
      const q = query(
        collection(db, 'users', uid, colName),
        where('ownerId', '==', uid),
        limit(500)
      );
      return onSnapshot(
        q,
        (snapshot) => {
          const docs = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
          setData((prev) => ({ ...prev, [key]: docs }));
          setReadyKeys((prev) => {
            if (prev.has(key)) return prev;
            const next = new Set(prev);
            next.add(key);
            return next;
          });
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, path);
        }
      );
    });

    return () => {
      unsubscribers.forEach((fn) => fn());
    };
  }, [authReady, uid]);

  // Save completed Pomodoro session
  const recordPomodoroSession = useCallback(
    async (minutes: number) => {
      if (!uid) return;
      const docId = safeId();
      const path = `users/${uid}/${COLLECTION_PATHS.sess}/${docId}`;
      try {
        await setDoc(doc(db, 'users', uid, COLLECTION_PATHS.sess, docId), {
          ownerId: uid,
          data: iso(),
          min: Math.max(LIMITS.pomoMin, Math.min(LIMITS.pomoMax, Math.round(minutes))),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify(`Sessão de ${minutes} min registrada.`, true);
      } catch (error) {
        notify(friendlyFirestoreMessage(error));
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [uid, notify]
  );

  // Pomodoro tick interval
  useEffect(() => {
    if (pomoEndAt === null) return;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.round((pomoEndAt - Date.now()) / 1000));
      setPomoRemaining(left);
      if (left === 0) {
        window.clearInterval(id);
        setPomoEndAt(null);
        if (pomoMode === 0) {
          void recordPomodoroSession(pomoCfg[0]);
          pomoCycleRef.current += 1;
          const nextMode: 0 | 1 | 2 = pomoCycleRef.current % 4 === 0 ? 2 : 1;
          setPomoMode(nextMode);
          setPomoRemaining(pomoCfg[nextMode] * 60);
        } else {
          setPomoMode(0);
          setPomoRemaining(pomoCfg[0] * 60);
          notify('Pausa concluída. Hora de voltar ao foco.', true);
        }
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [pomoEndAt, pomoMode, pomoCfg, recordPomodoroSession, notify]);

  const handleToggleRun = () => {
    if (pomoEndAt !== null) {
      setPomoEndAt(null);
    } else {
      const durationSec = pomoRemaining > 0 ? pomoRemaining : pomoCfg[pomoMode] * 60;
      setPomoRemaining(durationSec);
      setPomoEndAt(Date.now() + durationSec * 1000);
    }
  };

  const handleResetPomo = () => {
    setPomoEndAt(null);
    setPomoRemaining(pomoCfg[pomoMode] * 60);
  };

  const handleSelectMode = (nextMode: 0 | 1 | 2) => {
    setPomoEndAt(null);
    setPomoMode(nextMode);
    setPomoRemaining(pomoCfg[nextMode] * 60);
  };

  const handleChangePomoCfg = (index: 0 | 1 | 2, minutes: number) => {
    const next: [number, number, number] = [...pomoCfg] as [number, number, number];
    next[index] = minutes;
    setPomoCfg(next);
    try {
      localStorage.setItem('meu_ano_pomo', JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    if (pomoEndAt === null && pomoMode === index) {
      setPomoRemaining(minutes * 60);
    }
  };

  // Generic delete helper
  const deleteItem = useCallback(
    async (key: CollectionKey, id: string) => {
      if (!uid) return;
      const colName = COLLECTION_PATHS[key];
      const path = `users/${uid}/${colName}/${id}`;
      try {
        await deleteDoc(doc(db, 'users', uid, colName, id));
        notify('Excluído.', true);
      } catch (error) {
        notify(friendlyFirestoreMessage(error));
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid, notify]
  );

  // Lançamentos
  const handleSaveLanc = async (
    payload: Omit<Lancamento, 'id' | 'ownerId'>,
    editId?: string
  ) => {
    if (!uid) return;
    const id = editId ? safeId(editId) : safeId();
    const path = `users/${uid}/${COLLECTION_PATHS.lanc}/${id}`;
    try {
      if (editId) {
        await updateDoc(doc(db, 'users', uid, COLLECTION_PATHS.lanc, id), {
          tipo: payload.tipo,
          desc: payload.desc,
          cat: payload.cat,
          valor: payload.valor,
          data: payload.data,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', uid, COLLECTION_PATHS.lanc, id), {
          ownerId: uid,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      notify('Lançamento salvo.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, editId ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  // Metas financeiras
  const handleSaveMetaf = async (
    payload: Pick<MetaFinanceira, 'nome' | 'alvo' | 'ini' | 'prazo' | 'obs'>,
    editId?: string
  ) => {
    if (!uid) return;
    const id = editId ? safeId(editId) : safeId();
    const path = `users/${uid}/${COLLECTION_PATHS.metaf}/${id}`;
    try {
      if (editId) {
        await updateDoc(doc(db, 'users', uid, COLLECTION_PATHS.metaf, id), {
          nome: payload.nome,
          alvo: payload.alvo,
          ini: payload.ini,
          prazo: payload.prazo,
          obs: payload.obs,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', uid, COLLECTION_PATHS.metaf, id), {
          ownerId: uid,
          ...payload,
          movs: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      notify('Meta financeira salva.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, editId ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  const handleMoveMetaf = async (meta: MetaFinanceira, delta: number) => {
    if (!uid) return;
    const path = `users/${uid}/${COLLECTION_PATHS.metaf}/${meta.id}`;
    try {
      await updateDoc(doc(db, 'users', uid, COLLECTION_PATHS.metaf, meta.id), {
        movs: [...(meta.movs || []), { v: delta, d: iso() }],
        updatedAt: serverTimestamp(),
      });
      notify(delta >= 0 ? 'Valor guardado na meta.' : 'Retirada registrada.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  // Hábitos
  const handleSaveHabito = async (
    payload: Pick<Habito, 'nome' | 'freq' | 'hor'>,
    editId?: string
  ) => {
    if (!uid) return;
    const id = editId ? safeId(editId) : safeId();
    const path = `users/${uid}/${COLLECTION_PATHS.hab}/${id}`;
    try {
      if (editId) {
        await updateDoc(doc(db, 'users', uid, COLLECTION_PATHS.hab, id), {
          nome: payload.nome,
          freq: payload.freq,
          hor: payload.hor,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', uid, COLLECTION_PATHS.hab, id), {
          ownerId: uid,
          ...payload,
          criado: iso(),
          feitos: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      notify('Hábito salvo.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, editId ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  const handleToggleHabitDia = async (habito: Habito, dateIso: string) => {
    if (!uid) return;
    const current = habito.feitos || [];
    const exists = current.includes(dateIso);
    let next = exists ? current.filter((d) => d !== dateIso) : [...current, dateIso];
    if (next.length > LIMITS.feitosMax) {
      next = next.slice(next.length - LIMITS.feitosMax);
    }
    const path = `users/${uid}/${COLLECTION_PATHS.hab}/${habito.id}`;
    try {
      await updateDoc(doc(db, 'users', uid, COLLECTION_PATHS.hab, habito.id), {
        feitos: next,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  // Compromissos
  const handleSaveComp = async (
    payload: Omit<Compromisso, 'id' | 'ownerId'>,
    editId?: string
  ) => {
    if (!uid) return;
    const id = editId ? safeId(editId) : safeId();
    const path = `users/${uid}/${COLLECTION_PATHS.comp}/${id}`;
    try {
      if (editId) {
        await updateDoc(doc(db, 'users', uid, COLLECTION_PATHS.comp, id), {
          titulo: payload.titulo,
          data: payload.data,
          ini: payload.ini,
          fim: payload.fim,
          obs: payload.obs,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', uid, COLLECTION_PATHS.comp, id), {
          ownerId: uid,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      notify('Compromisso salvo.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, editId ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  // Tarefas
  const handleSaveTarefa = async (
    payload: Omit<Tarefa, 'id' | 'ownerId'>,
    editId?: string
  ) => {
    if (!uid) return;
    const id = editId ? safeId(editId) : safeId();
    const path = `users/${uid}/${COLLECTION_PATHS.tar}/${id}`;
    try {
      if (editId) {
        await updateDoc(doc(db, 'users', uid, COLLECTION_PATHS.tar, id), {
          titulo: payload.titulo,
          obs: payload.obs,
          data: payload.data,
          hor: payload.hor,
          prio: payload.prio,
          status: payload.status,
          cat: payload.cat,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', uid, COLLECTION_PATHS.tar, id), {
          ownerId: uid,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      notify('Tarefa salva.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, editId ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  const handleCompleteTarefa = async (tarefa: Tarefa) => {
    if (!uid) return;
    const path = `users/${uid}/${COLLECTION_PATHS.tar}/${tarefa.id}`;
    try {
      await updateDoc(doc(db, 'users', uid, COLLECTION_PATHS.tar, tarefa.id), {
        status: 'concluída',
        updatedAt: serverTimestamp(),
      });
      notify('Tarefa concluída.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  // Metas pessoais
  const handleSaveMeta = async (
    payload: Omit<MetaPessoal, 'id' | 'ownerId' | 'etapas'>,
    editId?: string
  ) => {
    if (!uid) return;
    const id = editId ? safeId(editId) : safeId();
    const path = `users/${uid}/${COLLECTION_PATHS.meta}/${id}`;
    try {
      if (editId) {
        await updateDoc(doc(db, 'users', uid, COLLECTION_PATHS.meta, id), {
          nome: payload.nome,
          obs: payload.obs,
          cat: payload.cat,
          ini: payload.ini,
          prazo: payload.prazo,
          status: payload.status,
          pct: payload.pct,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', uid, COLLECTION_PATHS.meta, id), {
          ownerId: uid,
          ...payload,
          etapas: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      notify('Meta salva.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, editId ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  const handleUpdateEtapas = async (meta: MetaPessoal, etapas: MetaPessoal['etapas']) => {
    if (!uid) return;
    const path = `users/${uid}/${COLLECTION_PATHS.meta}/${meta.id}`;
    try {
      await updateDoc(doc(db, 'users', uid, COLLECTION_PATHS.meta, meta.id), {
        etapas,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#090D16] text-[#94A3B8] flex items-center justify-center p-6">
        <p className="text-sm">Carregando...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  const displayName = user.displayName || user.email?.split('@')[0] || 'Usuário';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const dataReady = readyKeys.size >= ALL_KEYS.length;

  return (
    <div className="min-h-dvh bg-[#090D16] text-[#F8FAFC] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-60 md:shrink-0 bg-[#111827] border-r border-[#1E293B] md:sticky md:top-0 md:h-dvh p-4 justify-between">
        <div className="flex flex-col gap-6">
          <div className="px-2 pt-1">
            <span className="text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap">
              MEU ANO
            </span>
          </div>

          <nav aria-label="Menu principal" className="flex flex-col gap-1">
            {MENU_TABS.map((item) => {
              const Icon = NAV_ICONS[item];
              const active = tab === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setTab(item)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap text-left min-h-[40px] ${
                    active
                      ? 'bg-[#2563EB] text-[#F8FAFC]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-[#1E293B] pt-4 flex flex-col gap-3">
          <div className="flex items-center gap-2.5 px-1 min-w-0">
            {user.photoURL && !avatarError ? (
              <img
                src={user.photoURL}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="w-8 h-8 rounded-full object-cover shrink-0 border border-[#2A3750]"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[#1E293B] text-[#F8FAFC] text-xs font-semibold flex items-center justify-center shrink-0">
                {initials || 'U'}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#F8FAFC] truncate">{displayName}</p>
              <p className="text-[11px] text-[#94A3B8] truncate">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void signOutUser()}
            className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#CBD5E1] bg-[#090D16] hover:bg-[#1E293B] border border-[#2A3750] transition-colors cursor-pointer min-h-[38px]"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Sair</span>
          </button>
        </div>
      </aside>

      {/* Mobile Compact Sticky Header */}
      <header className="md:hidden sticky top-0 z-20 bg-[#111827] border-b border-[#1E293B]">
        <div className="flex items-center justify-between px-4 h-12">
          <span className="text-base font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap">
            MEU ANO
          </span>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] px-2.5 py-1.5 rounded-lg border border-[#2A3750] cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sair</span>
          </button>
        </div>
        <nav
          aria-label="Menu principal móvel"
          className="flex items-center gap-1 overflow-x-auto px-3 pb-2"
        >
          {MENU_TABS.map((item) => {
            const active = tab === item;
            return (
              <button
                key={item}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setTab(item)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {item}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 md:p-7 lg:p-8 max-w-6xl w-full mx-auto">
        {notice && (
          <p
            role="status"
            className={`mb-4 text-sm px-4 py-2.5 rounded-lg border ${
              notice.ok
                ? 'bg-[#052E16]/70 border-[#166534] text-[#86EFAC]'
                : 'bg-[#450A0A]/70 border-[#7F1D1D] text-[#FCA5A5]'
            }`}
          >
            {notice.text}
          </p>
        )}

        {!dataReady ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-busy="true">
            <div className="h-36 rounded-xl bg-[#151E2E] border border-[#1E293B] animate-pulse" />
            <div className="h-36 rounded-xl bg-[#151E2E] border border-[#1E293B] animate-pulse" />
            <div className="h-52 rounded-xl bg-[#151E2E] border border-[#1E293B] animate-pulse md:col-span-2" />
          </div>
        ) : (
          <>
            {tab === 'Dashboard' && (
              <DashboardView
                userName={displayName}
                data={data}
                onNavigate={setTab}
                onToggleHabitToday={(h, d) => void handleToggleHabitDia(h, d)}
              />
            )}
            {tab === 'Financeiro' && (
              <FinanceiroView
                lancamentos={data.lanc}
                metasFinanceiras={data.metaf}
                onSaveLanc={handleSaveLanc}
                onDeleteLanc={(id) => deleteItem('lanc', id)}
                onSaveMetaf={handleSaveMetaf}
                onMoveMetaf={handleMoveMetaf}
                onDeleteMetaf={(id) => deleteItem('metaf', id)}
                onNotify={notify}
              />
            )}
            {tab === 'Hábitos' && (
              <HabitosView
                habitos={data.hab}
                onSaveHabito={handleSaveHabito}
                onToggleDia={handleToggleHabitDia}
                onDeleteHabito={(id) => deleteItem('hab', id)}
                onNotify={notify}
              />
            )}
            {tab === 'Agenda' && (
              <AgendaView
                compromissos={data.comp}
                tarefas={data.tar}
                onSaveComp={handleSaveComp}
                onDeleteComp={(id) => deleteItem('comp', id)}
                onNotify={notify}
              />
            )}
            {tab === 'Tarefas' && (
              <TarefasView
                tarefas={data.tar}
                onSaveTarefa={handleSaveTarefa}
                onCompleteTarefa={handleCompleteTarefa}
                onDeleteTarefa={(id) => deleteItem('tar', id)}
                onNotify={notify}
              />
            )}
            {tab === 'Metas' && (
              <MetasView
                metas={data.meta}
                onSaveMeta={handleSaveMeta}
                onUpdateEtapas={handleUpdateEtapas}
                onDeleteMeta={(id) => deleteItem('meta', id)}
                onNotify={notify}
              />
            )}
            {tab === 'Pomodoro' && (
              <PomodoroView
                mode={pomoMode}
                remainingSec={pomoRemaining}
                running={pomoEndAt !== null}
                config={pomoCfg}
                sessoes={data.sess as SessaoFoco[]}
                onToggleRun={handleToggleRun}
                onReset={handleResetPomo}
                onSelectMode={handleSelectMode}
                onChangeConfig={handleChangePomoCfg}
              />
            )}
            {tab === 'Estatísticas' && <EstatisticasView data={data} />}
          </>
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MeuAnoApp />
    </ErrorBoundary>
  );
}
