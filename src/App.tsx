import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  CheckSquare,
  Clock,
  Droplets,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Repeat,
  Settings,
  Target,
  Utensils,
  Wallet,
} from 'lucide-react';
import {
  COLLECTION_PATHS,
  DEFAULT_PREF_AGUA,
  DEFAULT_PREF_MIDIAS,
  DEFAULT_PREF_NOTIF,
  DEFAULT_PREF_PERFIL,
  LIMITS,
  MENU_TABS,
  safeId,
  sanitizeStr,
  TERMOS_VERSAO_ATUAL,
  type AppDataState,
  type CollectionKey,
  type Compromisso,
  type FraseFavorita,
  type Habito,
  type Lancamento,
  type MetaFinanceira,
  type MetaPessoal,
  type MidiaItem,
  type ObjetivoPrincipal,
  type PesoCorporal,
  type PrefMidias,
  type PrefNotificacoes,
  type PrefPerfil,
  type Refeicao,
  type SaudeVaultConfig,
  type SessaoDispositivo,
  type SessaoFoco,
  type TabId,
  type Tarefa,
} from './types';
import {
  auth,
  db,
  ensureUserProfile,
  friendlyFirestoreMessage,
  getOrCreateDeviceId,
  handleFirestoreError,
  isPendingMagicLink,
  OperationType,
  registerCurrentDeviceSession,
  signOutUser,
  updateUserDisplayName,
} from './lib/firebase';
import { iso, sum } from './lib/date';
import { buildNotifications, dispatchBrowserNotifications, nowHHMM } from './lib/notifications';
import { getPinLockConfig, type PinLockConfig } from './lib/pinLock';
import { getPasskeyRecord } from './lib/webauthn';
import type { DailyQuote } from './data/quotes';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { OnboardingView } from './components/OnboardingView';
import { EmailVerificationView } from './components/EmailVerificationView';
import { AppLockGate } from './components/AppLockGate';
import { PWAInstallButton } from './components/PWAInstallButton';
import { DashboardView } from './components/views/DashboardView';
import { FinanceiroView } from './components/views/FinanceiroView';
import { HabitosView } from './components/views/HabitosView';
import { AgendaView } from './components/views/AgendaView';
import { TarefasView } from './components/views/TarefasView';
import { MetasView } from './components/views/MetasView';
import { AlimentacaoView } from './components/views/AlimentacaoView';
import { AguaView } from './components/views/AguaView';
import { SaudeView } from './components/views/SaudeView';
import { MidiaView } from './components/views/MidiaView';
import { PomodoroView } from './components/views/PomodoroView';
import { EstatisticasView } from './components/views/EstatisticasView';
import { AssistenteView } from './components/views/AssistenteView';
import { NotificacoesView } from './components/views/NotificacoesView';
import { ConfiguracoesView } from './components/views/ConfiguracoesView';

const NAV_ICONS: Record<TabId, typeof LayoutDashboard> = {
  Dashboard: LayoutDashboard,
  Financeiro: Wallet,
  Hábitos: Repeat,
  Agenda: CalendarDays,
  Tarefas: CheckSquare,
  Metas: Target,
  Alimentação: Utensils,
  Água: Droplets,
  Saúde: HeartPulse,
  Mídia: BookOpen,
  Pomodoro: Clock,
  Estatísticas: BarChart3,
  Assistente: MessageSquare,
  Notificações: Bell,
  Configurações: Settings,
};

const EMPTY_STATE: AppDataState = {
  lanc: [],
  metaf: [],
  hab: [],
  comp: [],
  tar: [],
  meta: [],
  sess: [],
  frases: [],
  refeicoes: [],
  pesos: [],
  agua: [],
  exames: [],
  msgs: [],
  midias: [],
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

  // Per-user preferences & health vault config
  const [prefAgua, setPrefAgua] = useState<{ metaMl: number }>(DEFAULT_PREF_AGUA);
  const [prefNotif, setPrefNotif] =
    useState<Omit<PrefNotificacoes, 'ownerId' | 'tipo'>>(DEFAULT_PREF_NOTIF);
  const [prefMidias, setPrefMidias] =
    useState<Omit<PrefMidias, 'ownerId' | 'tipo'>>(DEFAULT_PREF_MIDIAS);
  const [prefPerfil, setPrefPerfil] =
    useState<Omit<PrefPerfil, 'ownerId' | 'tipo'>>(DEFAULT_PREF_PERFIL);
  const [perfilLoaded, setPerfilLoaded] = useState(false);
  const [vaultConfig, setVaultConfig] = useState<SaudeVaultConfig | null>(null);
  const [vaultConfigLoaded, setVaultConfigLoaded] = useState(false);

  // Security & device sessions
  const [pendingMagicLink, setPendingMagicLink] = useState<boolean>(() => isPendingMagicLink());
  const [dispositivos, setDispositivos] = useState<SessaoDispositivo[]>([]);
  const currentDeviceIdRef = useRef<string>(getOrCreateDeviceId());
  const [emailVerifiedTick, setEmailVerifiedTick] = useState(0);
  const [pinCfg, setPinCfg] = useState<PinLockConfig | null>(null);
  const [appLocked, setAppLocked] = useState(false);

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

  // Listen to Service Worker notification clicks to navigate directly to the relevant tab
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const payload = event.data as { type?: string; tab?: string } | null;
      if (payload?.type === 'MEU_ANO_NAVIGATE' && payload.tab) {
        if ((MENU_TABS as readonly string[]).includes(payload.tab)) {
          setTab(payload.tab as TabId);
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAvatarError(false);
      setAuthReady(true);
      if (u) {
        const storedPin = getPinLockConfig(u.uid);
        const storedPasskey = getPasskeyRecord(u.uid);
        setPinCfg(storedPin);
        setAppLocked(Boolean(storedPin || storedPasskey));
        if (u.emailVerified) {
          void ensureUserProfile(u).catch((err) => {
            console.error('Profile sync error:', err);
          });
          void registerCurrentDeviceSession(u)
            .then((devId) => {
              currentDeviceIdRef.current = devId;
            })
            .catch(() => undefined);
        }
      } else {
        setData(EMPTY_STATE);
        setReadyKeys(new Set());
        setPrefAgua(DEFAULT_PREF_AGUA);
        setPrefNotif(DEFAULT_PREF_NOTIF);
        setPrefMidias(DEFAULT_PREF_MIDIAS);
        setPrefPerfil(DEFAULT_PREF_PERFIL);
        setPerfilLoaded(false);
        setDispositivos([]);
        setVaultConfig(null);
        setVaultConfigLoaded(false);
        setPinCfg(null);
        setAppLocked(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;
  const emailVerified = Boolean(user?.emailVerified);

  // Idle auto-lock timer when optional PIN is enabled
  useEffect(() => {
    if (!uid || !pinCfg || pinCfg.timeoutMinutes <= 0 || appLocked) return;
    let idleTimer: number | null = null;
    const reset = () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        setAppLocked(true);
      }, pinCfg.timeoutMinutes * 60 * 1000);
    };
    const events = ['mousemove', 'keydown', 'touchstart', 'click'] as const;
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    reset();
    return () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [uid, pinCfg, appLocked]);

  // Subscribe to all 14 owner-scoped collections (only once email is verified)
  useEffect(() => {
    if (!authReady || !uid || !emailVerified) return;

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

    // Subscribe to per-user preferences collection
    const prefsQuery = query(
      collection(db, 'users', uid, 'preferencias'),
      where('ownerId', '==', uid),
      limit(10)
    );
    const unsubPrefs = onSnapshot(
      prefsQuery,
      (snapshot) => {
        for (const d of snapshot.docs) {
          const val = d.data() as Record<string, unknown>;
          if (d.id === 'agua' && typeof val.metaMl === 'number') {
            setPrefAgua({ metaMl: val.metaMl });
          } else if (d.id === 'notificacoes') {
            setPrefNotif({
              tarefas: Boolean(val.tarefas),
              compromissos: Boolean(val.compromissos),
              habitos: Boolean(val.habitos),
              agua: Boolean(val.agua),
              resumoDiario: Boolean(val.resumoDiario),
              resumoHorario:
                typeof val.resumoHorario === 'string'
                  ? val.resumoHorario
                  : DEFAULT_PREF_NOTIF.resumoHorario,
              silencioInicio:
                typeof val.silencioInicio === 'string'
                  ? val.silencioInicio
                  : DEFAULT_PREF_NOTIF.silencioInicio,
              silencioFim:
                typeof val.silencioFim === 'string'
                  ? val.silencioFim
                  : DEFAULT_PREF_NOTIF.silencioFim,
              limiteDiario:
                typeof val.limiteDiario === 'number'
                  ? val.limiteDiario
                  : DEFAULT_PREF_NOTIF.limiteDiario,
            });
          } else if (d.id === 'midias') {
            setPrefMidias({
              metaLivros:
                typeof val.metaLivros === 'number'
                  ? val.metaLivros
                  : DEFAULT_PREF_MIDIAS.metaLivros,
              metaFilmes:
                typeof val.metaFilmes === 'number'
                  ? val.metaFilmes
                  : DEFAULT_PREF_MIDIAS.metaFilmes,
              metaSeries:
                typeof val.metaSeries === 'number'
                  ? val.metaSeries
                  : DEFAULT_PREF_MIDIAS.metaSeries,
            });
          } else if (d.id === 'perfil') {
            setPrefPerfil({
              nome: typeof val.nome === 'string' ? val.nome : null,
              objetivo:
                typeof val.objetivo === 'string'
                  ? (val.objetivo as ObjetivoPrincipal)
                  : null,
              onboardingDone: Boolean(val.onboardingDone),
              termosAceitosEm:
                typeof val.termosAceitosEm === 'string' ? val.termosAceitosEm : null,
              termosVersao:
                typeof val.termosVersao === 'string'
                  ? val.termosVersao
                  : TERMOS_VERSAO_ATUAL,
            });
          }
        }
        setPerfilLoaded(true);
      },
      (error) => {
        setPerfilLoaded(true);
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/preferencias`);
      }
    );

    // Subscribe to connected devices; immediately sign out if THIS device was revoked remotely
    const devicesQuery = query(
      collection(db, 'users', uid, 'sessoes_dispositivos'),
      where('ownerId', '==', uid),
      limit(25)
    );
    const unsubDevices = onSnapshot(
      devicesQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as SessaoDispositivo[];
        setDispositivos(list);
        const mine = list.find((s) => s.id === currentDeviceIdRef.current);
        if (mine?.revoked) {
          void signOutUser();
        }
      },
      () => undefined
    );

    // Subscribe to health vault config doc (get only; list denied by rules)
    const vaultRef = doc(db, 'users', uid, 'saude_config', 'vault');
    const unsubVault = onSnapshot(
      vaultRef,
      (snap) => {
        if (snap.exists()) {
          setVaultConfig(snap.data() as SaudeVaultConfig);
        } else {
          setVaultConfig(null);
        }
        setVaultConfigLoaded(true);
      },
      (error) => {
        setVaultConfigLoaded(true);
        handleFirestoreError(error, OperationType.GET, `users/${uid}/saude_config/vault`);
      }
    );

    return () => {
      unsubscribers.forEach((fn) => fn());
      unsubPrefs();
      unsubDevices();
      unsubVault();
    };
  }, [authReady, uid, emailVerified, emailVerifiedTick]);

  const dataReady = readyKeys.size >= ALL_KEYS.length;

  // Build grouped in-app notifications
  const notifications = useMemo(
    () => buildNotifications(data, prefNotif, prefAgua.metaMl),
    [data, prefNotif, prefAgua.metaMl]
  );

  // Dispatch browser push notifications gently when permission was granted by user
  useEffect(() => {
    if (!dataReady || !uid) return;
    const run = () => {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        void dispatchBrowserNotifications(notifications, prefNotif);
      }
    };
    run();
    const timer = window.setInterval(run, 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [dataReady, uid, notifications, prefNotif]);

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

  // Frase do dia: favorite / unfavorite
  const handleToggleFavoriteQuote = async (quote: DailyQuote, existing?: FraseFavorita) => {
    if (!uid) return;
    const id = existing ? safeId(existing.id) : safeId(String(quote.id));
    const path = `users/${uid}/${COLLECTION_PATHS.frases}/${id}`;
    try {
      if (existing) {
        await deleteDoc(doc(db, 'users', uid, COLLECTION_PATHS.frases, id));
        notify('Frase removida das favoritas.', true);
      } else {
        await setDoc(doc(db, 'users', uid, COLLECTION_PATHS.frases, id), {
          ownerId: uid,
          quoteId: Math.max(1, Math.min(366, Math.round(quote.id))),
          texto: sanitizeStr(quote.texto, 400),
          autor: quote.autor ? sanitizeStr(quote.autor, 120) : null,
          favoritadaEm: iso(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify('Frase salva nas favoritas.', true);
      }
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, existing ? OperationType.DELETE : OperationType.CREATE, path);
    }
  };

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

  // Metas pessoais (inclui edição, reordenação e exclusão de etapas)
  const handleSaveMeta = async (
    payload: Omit<MetaPessoal, 'id' | 'ownerId'>,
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
          etapas: payload.etapas,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', uid, COLLECTION_PATHS.meta, id), {
          ownerId: uid,
          ...payload,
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

  // Alimentação
  const handleSaveRefeicao = async (
    payload: Omit<Refeicao, 'id' | 'ownerId'>,
    editId?: string
  ) => {
    if (!uid) return;
    const id = editId ? safeId(editId) : safeId();
    const path = `users/${uid}/${COLLECTION_PATHS.refeicoes}/${id}`;
    try {
      if (editId) {
        await updateDoc(doc(db, 'users', uid, COLLECTION_PATHS.refeicoes, id), {
          tipo: payload.tipo,
          data: payload.data,
          hor: payload.hor,
          itens: payload.itens,
          totalGramas: payload.totalGramas,
          obs: payload.obs,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', uid, COLLECTION_PATHS.refeicoes, id), {
          ownerId: uid,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      notify('Refeição salva.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, editId ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  const handleSavePeso = async (payload: Omit<PesoCorporal, 'id' | 'ownerId'>) => {
    if (!uid) return;
    const id = safeId();
    const path = `users/${uid}/${COLLECTION_PATHS.pesos}/${id}`;
    try {
      await setDoc(doc(db, 'users', uid, COLLECTION_PATHS.pesos, id), {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      notify('Peso registrado.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  // Água (integra automaticamente com hábito "Beber água" ao atingir a meta do dia)
  const handleAddAgua = async (ml: number, targetDay?: string) => {
    if (!uid) return;
    const day = targetDay || iso();
    const amount = Math.max(1, Math.min(10000, Math.round(ml)));
    const id = safeId();
    const path = `users/${uid}/${COLLECTION_PATHS.agua}/${id}`;
    try {
      await setDoc(doc(db, 'users', uid, COLLECTION_PATHS.agua, id), {
        ownerId: uid,
        data: day,
        hor: nowHHMM(),
        ml: amount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const prevTotal = sum(
        data.agua.filter((a) => a.data === day),
        (a) => a.ml
      );
      const newTotal = prevTotal + amount;
      let autoCompletedHabit = false;

      if (day === iso() && newTotal >= prefAgua.metaMl) {
        const waterHabits = data.hab.filter(
          (h) => /água|agua/i.test(h.nome) && !(h.feitos || []).includes(day)
        );
        for (const h of waterHabits) {
          let nextFeitos = [...(h.feitos || []), day];
          if (nextFeitos.length > LIMITS.feitosMax) {
            nextFeitos = nextFeitos.slice(nextFeitos.length - LIMITS.feitosMax);
          }
          await updateDoc(doc(db, 'users', uid, COLLECTION_PATHS.hab, h.id), {
            feitos: nextFeitos,
            updatedAt: serverTimestamp(),
          });
          autoCompletedHabit = true;
        }
      }

      notify(
        autoCompletedHabit
          ? `+${amount} ml registrado. Meta atingida e hábito concluído!`
          : `+${amount} ml registrado.`,
        true
      );
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const handleSaveMetaAgua = async (metaMl: number) => {
    if (!uid) return;
    const valid = Math.max(250, Math.min(15000, Math.round(metaMl)));
    const path = `users/${uid}/preferencias/agua`;
    try {
      await setDoc(doc(db, 'users', uid, 'preferencias', 'agua'), {
        ownerId: uid,
        tipo: 'agua',
        metaMl: valid,
        updatedAt: serverTimestamp(),
      });
      notify('Meta diária de água salva.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleCreateWaterHabit = async () => {
    if (!uid) return;
    const existing = data.hab.some((h) => /água|agua/i.test(h.nome));
    if (existing) {
      notify('Já existe um hábito de beber água.', true);
      return;
    }
    await handleSaveHabito({ nome: 'Beber água', freq: 'diária', hor: null });
  };

  // Preferências de notificações
  const handleSavePrefNotif = async (next: Omit<PrefNotificacoes, 'ownerId' | 'tipo'>) => {
    if (!uid) return;
    const path = `users/${uid}/preferencias/notificacoes`;
    try {
      await setDoc(doc(db, 'users', uid, 'preferencias', 'notificacoes'), {
        ownerId: uid,
        tipo: 'notificacoes',
        tarefas: Boolean(next.tarefas),
        compromissos: Boolean(next.compromissos),
        habitos: Boolean(next.habitos),
        agua: Boolean(next.agua),
        resumoDiario: Boolean(next.resumoDiario),
        resumoHorario: next.resumoHorario,
        silencioInicio: next.silencioInicio,
        silencioFim: next.silencioFim,
        limiteDiario: Math.max(1, Math.min(30, Math.round(next.limiteDiario))),
        updatedAt: serverTimestamp(),
      });
      notify('Preferências de notificações salvas.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  // Assistente de IA
  const handleSaveAssistenteMsg = async (role: 'user' | 'assistant', content: string) => {
    if (!uid) return;
    const id = safeId();
    const path = `users/${uid}/${COLLECTION_PATHS.msgs}/${id}`;
    try {
      await setDoc(doc(db, 'users', uid, COLLECTION_PATHS.msgs, id), {
        ownerId: uid,
        role,
        content: sanitizeStr(content, 8000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const handleClearAssistenteHistory = async () => {
    if (!uid) return;
    try {
      const batch = writeBatch(db);
      data.msgs.forEach((m) => {
        batch.delete(doc(db, 'users', uid, COLLECTION_PATHS.msgs, m.id));
      });
      await batch.commit();
      notify('Histórico do assistente limpo.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}/${COLLECTION_PATHS.msgs}`);
    }
  };

  // Livros, Filmes e Séries
  const handleSaveMidia = async (
    payload: Omit<MidiaItem, 'id' | 'ownerId'>,
    editId?: string,
    capaDataUrl?: string | null
  ) => {
    if (!uid) return;
    const id = editId ? safeId(editId) : safeId();
    const path = `users/${uid}/${COLLECTION_PATHS.midias}/${id}`;
    try {
      if (editId) {
        await updateDoc(doc(db, 'users', uid, COLLECTION_PATHS.midias, id), {
          tipo: payload.tipo,
          status: payload.status,
          titulo: payload.titulo,
          genero: payload.genero,
          inicio: payload.inicio,
          termino: payload.termino,
          nota: payload.nota,
          comentario: payload.comentario,
          capaUrl: payload.capaUrl,
          hasCapaUpload: payload.hasCapaUpload,
          autor: payload.autor,
          paginasLidas: payload.paginasLidas,
          paginasTotal: payload.paginasTotal,
          temporadaAtual: payload.temporadaAtual,
          episodioAtual: payload.episodioAtual,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', uid, COLLECTION_PATHS.midias, id), {
          ownerId: uid,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const capaRef = doc(db, 'users', uid, 'midia_capas', id);
      if (capaDataUrl) {
        const snap = await getDoc(capaRef);
        if (snap.exists()) {
          await updateDoc(capaRef, { dataUrl: capaDataUrl, updatedAt: serverTimestamp() });
        } else {
          await setDoc(capaRef, {
            ownerId: uid,
            dataUrl: capaDataUrl,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else if (editId && !payload.hasCapaUpload) {
        await deleteDoc(capaRef).catch(() => undefined);
      }

      notify('Item salvo na biblioteca.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, editId ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  const handleDeleteMidia = async (item: MidiaItem) => {
    if (!uid) return;
    try {
      if (item.hasCapaUpload) {
        await deleteDoc(doc(db, 'users', uid, 'midia_capas', item.id)).catch(() => undefined);
      }
      await deleteDoc(doc(db, 'users', uid, COLLECTION_PATHS.midias, item.id));
      notify('Item removido.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `users/${uid}/${COLLECTION_PATHS.midias}/${item.id}`
      );
    }
  };

  const handleSavePrefMidias = async (next: Omit<PrefMidias, 'ownerId' | 'tipo'>) => {
    if (!uid) return;
    const path = `users/${uid}/preferencias/midias`;
    try {
      await setDoc(doc(db, 'users', uid, 'preferencias', 'midias'), {
        ownerId: uid,
        tipo: 'midias',
        metaLivros: Math.max(0, Math.min(500, Math.round(next.metaLivros))),
        metaFilmes: Math.max(0, Math.min(1000, Math.round(next.metaFilmes))),
        metaSeries: Math.max(0, Math.min(500, Math.round(next.metaSeries))),
        updatedAt: serverTimestamp(),
      });
      notify('Metas anuais de mídia salvas.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  // Perfil / Onboarding
  const handleSavePerfil = async (next: Omit<PrefPerfil, 'ownerId' | 'tipo'>) => {
    if (!uid || !user) return;
    const path = `users/${uid}/preferencias/perfil`;
    try {
      await setDoc(doc(db, 'users', uid, 'preferencias', 'perfil'), {
        ownerId: uid,
        tipo: 'perfil',
        nome: next.nome ? sanitizeStr(next.nome, 120) : null,
        objetivo: next.objetivo ?? null,
        onboardingDone: Boolean(next.onboardingDone),
        termosAceitosEm: next.termosAceitosEm ?? null,
        termosVersao: sanitizeStr(next.termosVersao || TERMOS_VERSAO_ATUAL, 20),
        updatedAt: serverTimestamp(),
      });
      if (next.nome) {
        void updateUserDisplayName(user, next.nome).catch(() => undefined);
      }
      setPrefPerfil(next);
      notify('Preferências salvas.', true);
    } catch (error) {
      notify(friendlyFirestoreMessage(error));
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleCompleteOnboarding = async (
    nextPerfil: Omit<PrefPerfil, 'ownerId' | 'tipo'>,
    metaAguaMl: number
  ) => {
    await handleSavePerfil(nextPerfil);
    if (metaAguaMl !== prefAgua.metaMl) {
      await handleSaveMetaAgua(metaAguaMl);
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
    return (
      <LoginView
        pendingMagicLink={pendingMagicLink}
        onMagicLinkHandled={() => setPendingMagicLink(false)}
      />
    );
  }

  if (!user.emailVerified) {
    return (
      <EmailVerificationView
        user={user}
        onVerified={async () => {
          setEmailVerifiedTick((t) => t + 1);
          await ensureUserProfile(user).catch(() => undefined);
          await registerCurrentDeviceSession(user)
            .then((devId) => {
              currentDeviceIdRef.current = devId;
            })
            .catch(() => undefined);
        }}
      />
    );
  }

  const displayName =
    prefPerfil.nome || user.displayName || user.email?.split('@')[0] || 'Usuário';

  if (appLocked && (pinCfg || getPasskeyRecord(user.uid))) {
    return (
      <AppLockGate
        uid={user.uid}
        userName={displayName}
        pinLength={pinCfg?.pinLength ?? 4}
        hasPin={Boolean(pinCfg)}
        onUnlock={() => setAppLocked(false)}
        onSignOut={signOutUser}
      />
    );
  }

  if (!perfilLoaded) {
    return (
      <div className="min-h-dvh bg-[#090D16] text-[#94A3B8] flex items-center justify-center p-6">
        <p className="text-sm">Preparando seu espaço...</p>
      </div>
    );
  }

  if (!prefPerfil.onboardingDone) {
    return (
      <OnboardingView
        uid={user.uid}
        userEmail={user.email || ''}
        initialName={prefPerfil.nome || user.displayName || ''}
        initialWaterMl={prefAgua.metaMl}
        existingAcceptedTermsAt={prefPerfil.termosAceitosEm}
        onComplete={handleCompleteOnboarding}
        onSignOut={signOutUser}
      />
    );
  }

  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div className="min-h-dvh bg-[#090D16] text-[#F8FAFC] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-60 md:shrink-0 bg-[#111827] border-r border-[#1E293B] md:sticky md:top-0 md:h-dvh p-4 justify-between gap-4">
        <div className="flex flex-col gap-4 min-h-0 flex-1">
          <div className="px-2 pt-1 shrink-0">
            <span className="text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap">
              MEU ANO
            </span>
          </div>

          <nav
            aria-label="Menu principal"
            className="flex flex-col gap-0.5 overflow-y-auto pr-1 min-h-0 flex-1"
          >
            {MENU_TABS.map((item) => {
              const Icon = NAV_ICONS[item];
              const active = tab === item;
              const isNotif = item === 'Notificações';
              const notifCount = isNotif ? notifications.length : 0;
              return (
                <button
                  key={item}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setTab(item)}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap text-left min-h-[38px] shrink-0 ${
                    active
                      ? 'bg-[#2563EB] text-[#F8FAFC]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item}</span>
                  </span>
                  {notifCount > 0 && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        active ? 'text-[#DBEAFE]' : 'text-[#38BDF8]'
                      }`}
                    >
                      {notifCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-[#1E293B] pt-3 flex flex-col gap-2.5 shrink-0">
          <PWAInstallButton />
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
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('Notificações')}
              aria-label="Notificações"
              className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-[#CBD5E1] hover:text-[#F8FAFC] px-2 py-1.5 rounded-lg border border-[#2A3750] cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" aria-hidden="true" />
              {notifications.length > 0 && <span>{notifications.length}</span>}
            </button>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] px-2.5 py-1.5 rounded-lg border border-[#2A3750] cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sair</span>
            </button>
          </div>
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
                metaAguaMl={prefAgua.metaMl}
                prefMidias={prefMidias}
                objetivoPrincipal={prefPerfil.objetivo}
                onNavigate={setTab}
                onToggleHabitToday={(h, d) => void handleToggleHabitDia(h, d)}
                onToggleFavoriteQuote={handleToggleFavoriteQuote}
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
            {tab === 'Alimentação' && (
              <AlimentacaoView
                refeicoes={data.refeicoes}
                pesos={data.pesos}
                onSaveRefeicao={handleSaveRefeicao}
                onDeleteRefeicao={(id) => deleteItem('refeicoes', id)}
                onSavePeso={handleSavePeso}
                onDeletePeso={(id) => deleteItem('pesos', id)}
                onNotify={notify}
              />
            )}
            {tab === 'Água' && (
              <AguaView
                registros={data.agua}
                metaMl={prefAgua.metaMl}
                habitos={data.hab}
                onAddAgua={handleAddAgua}
                onDeleteAgua={(id) => deleteItem('agua', id)}
                onSaveMetaMl={handleSaveMetaAgua}
                onCreateWaterHabit={handleCreateWaterHabit}
                onNotify={notify}
              />
            )}
            {tab === 'Saúde' && (
              <SaudeView
                uid={uid!}
                exames={data.exames}
                vaultConfig={vaultConfig}
                vaultConfigLoaded={vaultConfigLoaded}
                onNotify={notify}
              />
            )}
            {tab === 'Mídia' && (
              <MidiaView
                uid={uid!}
                midias={data.midias}
                prefs={prefMidias}
                onSaveMidia={handleSaveMidia}
                onDeleteMidia={handleDeleteMidia}
                onSavePrefs={handleSavePrefMidias}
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
            {tab === 'Estatísticas' && (
              <EstatisticasView data={data} prefMidias={prefMidias} />
            )}
            {tab === 'Assistente' && (
              <AssistenteView
                messages={data.msgs}
                data={data}
                metaAguaMl={prefAgua.metaMl}
                onSaveMsg={handleSaveAssistenteMsg}
                onClearHistory={handleClearAssistenteHistory}
                onNotify={notify}
              />
            )}
            {tab === 'Notificações' && (
              <NotificacoesView
                prefs={prefNotif}
                notifications={notifications}
                onSavePrefs={handleSavePrefNotif}
                onNavigate={setTab}
                onNotify={notify}
              />
            )}
            {tab === 'Configurações' && (
              <ConfiguracoesView
                user={user}
                data={data}
                prefPerfil={prefPerfil}
                metaAguaMl={prefAgua.metaMl}
                prefNotif={prefNotif}
                prefMidias={prefMidias}
                dispositivos={dispositivos}
                currentDeviceId={currentDeviceIdRef.current}
                onSavePerfil={handleSavePerfil}
                onPinConfigChange={(cfg) => {
                  setPinCfg(cfg);
                  if (!cfg) setAppLocked(false);
                }}
                onNotify={notify}
              />
            )}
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
