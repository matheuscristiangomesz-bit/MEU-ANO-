import { useEffect, useState, type FormEvent } from 'react';
import {
  Download,
  Fingerprint,
  Laptop,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  OBJETIVO_LABELS,
  type AppDataState,
  type ObjetivoPrincipal,
  type PrefMidias,
  type PrefNotificacoes,
  type PrefPerfil,
  type SessaoDispositivo,
} from '../../types';
import {
  deleteAllUserDataAndAccount,
  revokeAllSessionsEverywhere,
  revokeDeviceSession,
} from '../../lib/firebase';
import {
  getPinLockConfig,
  removePinLockConfig,
  savePinLockConfig,
  updatePinLockTimeout,
  type PinLockConfig,
} from '../../lib/pinLock';
import {
  enrollDevicePasskey,
  getPasskeyRecord,
  isPlatformBiometryAvailable,
  removePasskeyRecord,
  type PasskeyRecord,
} from '../../lib/webauthn';
import { downloadUserDataJson } from '../../lib/exportData';
import { mapAuthError } from '../../lib/authErrors';
import { LegalModal } from '../LegalModal';
import { BTN_DANGER_LINK, BTN_PRIMARY, BTN_SECONDARY, CARD_CLS, INPUT_CLS, LABEL_CLS } from '../uiStyles';

interface ConfiguracoesViewProps {
  user: User;
  data: AppDataState;
  prefPerfil: Omit<PrefPerfil, 'ownerId' | 'tipo'>;
  metaAguaMl: number;
  prefNotif: Omit<PrefNotificacoes, 'ownerId' | 'tipo'>;
  prefMidias: Omit<PrefMidias, 'ownerId' | 'tipo'>;
  dispositivos: SessaoDispositivo[];
  currentDeviceId: string;
  onSavePerfil: (next: Omit<PrefPerfil, 'ownerId' | 'tipo'>) => Promise<void>;
  onPinConfigChange: (cfg: PinLockConfig | null) => void;
  onNotify: (text: string, ok?: boolean) => void;
}

const OBJETIVOS: ObjetivoPrincipal[] = [
  'financas',
  'saude',
  'estudos',
  'produtividade',
  'outro',
];

function formatDateTime(ts: SessaoDispositivo['lastActiveAt']): string {
  try {
    if (ts && typeof ts.toDate === 'function') {
      return ts.toDate().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    }
  } catch {
    // ignore
  }
  return 'Agora';
}

export function ConfiguracoesView({
  user,
  data,
  prefPerfil,
  metaAguaMl,
  prefNotif,
  prefMidias,
  dispositivos,
  currentDeviceId,
  onSavePerfil,
  onPinConfigChange,
  onNotify,
}: ConfiguracoesViewProps) {
  const [nome, setNome] = useState(prefPerfil.nome || user.displayName || '');
  const [objetivo, setObjetivo] = useState<ObjetivoPrincipal | ''>(prefPerfil.objetivo || '');
  const [savingPerfil, setSavingPerfil] = useState(false);

  // Connected devices
  const [revokingAll, setRevokingAll] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  // Biometry (WebAuthn passkey)
  const [bioAvailable, setBioAvailable] = useState(false);
  const [passkey, setPasskey] = useState<PasskeyRecord | null>(() => getPasskeyRecord(user.uid));
  const [bioBusy, setBioBusy] = useState(false);

  // Optional PIN lock
  const [pinCfg, setPinCfg] = useState<PinLockConfig | null>(() => getPinLockConfig(user.uid));
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinTimeout, setPinTimeout] = useState<number>(pinCfg?.timeoutMinutes ?? 5);
  const [savingPin, setSavingPin] = useState(false);

  // Privacy modal & Delete account confirmation
  const [legalModal, setLegalModal] = useState<'termos' | 'privacidade' | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    void isPlatformBiometryAvailable().then(setBioAvailable);
  }, []);

  async function handleSavePerfilSubmit(e: FormEvent) {
    e.preventDefault();
    setSavingPerfil(true);
    try {
      await onSavePerfil({
        ...prefPerfil,
        nome: nome.trim() ? nome.trim().slice(0, 120) : null,
        objetivo: objetivo ? objetivo : null,
      });
    } finally {
      setSavingPerfil(false);
    }
  }

  async function handleRevokeOne(id: string) {
    setRevokingId(id);
    try {
      await revokeDeviceSession(user.uid, id);
      onNotify('Dispositivo desconectado.', true);
    } catch {
      onNotify('Não foi possível desconectar este dispositivo.');
    } finally {
      setRevokingId(null);
    }
  }

  async function handleRevokeAll() {
    setRevokingAll(true);
    try {
      await revokeAllSessionsEverywhere(user);
    } catch {
      onNotify('Não foi possível encerrar todas as sessões agora.');
      setRevokingAll(false);
    }
  }

  async function handleTogglePasskey() {
    setBioBusy(true);
    try {
      if (passkey) {
        removePasskeyRecord(user.uid);
        setPasskey(null);
        onNotify('Biometria desativada neste dispositivo.', true);
      } else {
        const record = await enrollDevicePasskey(
          user.uid,
          user.email || user.uid,
          prefPerfil.nome || user.displayName || 'Usuário'
        );
        setPasskey(record);
        onNotify('Biometria ativada neste dispositivo.', true);
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Não foi possível alterar a biometria agora.'
      );
    } finally {
      setBioBusy(false);
    }
  }

  async function handleSavePin(e: FormEvent) {
    e.preventDefault();
    const clean = newPin.replace(/\D/g, '');
    if (clean.length < 4 || clean.length > 6) {
      onNotify('O PIN precisa ter de 4 a 6 dígitos.');
      return;
    }
    if (clean !== confirmPin.replace(/\D/g, '')) {
      onNotify('Os dois PINs digitados não coincidem.');
      return;
    }
    setSavingPin(true);
    try {
      const saved = await savePinLockConfig(user.uid, clean, pinTimeout);
      setPinCfg(saved);
      onPinConfigChange(saved);
      setNewPin('');
      setConfirmPin('');
      onNotify('Bloqueio por PIN ativado neste aparelho.', true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao configurar PIN.');
    } finally {
      setSavingPin(false);
    }
  }

  function handleChangeTimeout(mins: number) {
    setPinTimeout(mins);
    if (pinCfg) {
      const next = updatePinLockTimeout(user.uid, mins);
      setPinCfg(next);
      onPinConfigChange(next);
      onNotify('Tempo de bloqueio automático atualizado.', true);
    }
  }

  function handleRemovePin() {
    removePinLockConfig(user.uid);
    setPinCfg(null);
    onPinConfigChange(null);
    onNotify('Bloqueio por PIN desativado.', true);
  }

  function handleExportData() {
    downloadUserDataJson({
      email: user.email,
      displayName: prefPerfil.nome || user.displayName,
      data,
      prefPerfil,
      metaAguaMl,
      prefNotif,
      prefMidias,
    });
    onNotify('Exportação iniciada (arquivo JSON).', true);
  }

  async function handleDeleteAccount() {
    if (deleteText.trim().toUpperCase() !== 'EXCLUIR') {
      setDeleteError('Digite EXCLUIR em letras maiúsculas para confirmar.');
      return;
    }
    setDeleteError(null);
    setDeletingAccount(true);
    try {
      removePinLockConfig(user.uid);
      removePasskeyRecord(user.uid);
      await deleteAllUserDataAndAccount(user);
    } catch (err) {
      setDeleteError(mapAuthError(err, 'general').message);
      setDeletingAccount(false);
    }
  }

  const activeDevices = dispositivos
    .filter((d) => !d.revoked)
    .sort((a, b) => (a.id === currentDeviceId ? -1 : b.id === currentDeviceId ? 1 : 0));

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Configurações</h1>
        <p className="text-sm text-[#94A3B8]">
          Gerencie seu perfil, dispositivos conectados, bloqueio do app e privacidade.
        </p>
      </header>

      {/* Perfil e personalização */}
      <section className={CARD_CLS}>
        <div className="flex items-center gap-2">
          <UserIcon className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[#F8FAFC]">Perfil e personalização</h2>
        </div>

        <form onSubmit={(e) => void handleSavePerfilSubmit(e)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className={LABEL_CLS}>
            Nome exibido
            <input
              type="text"
              maxLength={120}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Como prefere ser chamado"
              className={INPUT_CLS}
            />
          </label>

          <label className={LABEL_CLS}>
            Objetivo principal (destaque no Dashboard)
            <select
              value={objetivo}
              onChange={(e) => setObjetivo(e.target.value as ObjetivoPrincipal | '')}
              className={INPUT_CLS}
            >
              <option value="">Sem destaque específico</option>
              {OBJETIVOS.map((obj) => (
                <option key={obj} value={obj}>
                  {OBJETIVO_LABELS[obj]}
                </option>
              ))}
            </select>
          </label>

          <div className="md:col-span-2 flex justify-start">
            <button type="submit" disabled={savingPerfil} className={BTN_PRIMARY}>
              {savingPerfil && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{savingPerfil ? 'Salvando...' : 'Salvar preferências'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Dispositivos conectados */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#F8FAFC]">Dispositivos conectados</h2>
            <p className="text-xs text-[#94A3B8]">
              Acompanhe onde sua conta está aberta. Não guardamos endereços IP nem senhas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleRevokeAll()}
            disabled={revokingAll}
            className={BTN_SECONDARY}
          >
            {revokingAll ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{revokingAll ? 'Encerrando...' : 'Sair de todos os dispositivos'}</span>
          </button>
        </div>

        {activeDevices.length === 0 ? (
          <p className="text-sm text-[#94A3B8]">Apenas este dispositivo está ativo no momento.</p>
        ) : (
          <ul className="divide-y divide-[#1E293B]">
            {activeDevices.map((d) => {
              const Icon =
                d.deviceType === 'mobile'
                  ? Smartphone
                  : d.deviceType === 'tablet'
                    ? Tablet
                    : Laptop;
              const isCurrent = d.id === currentDeviceId;
              return (
                <li key={d.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 text-[#38BDF8] shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F8FAFC] truncate">
                        {d.deviceName}
                        {isCurrent && (
                          <span className="ml-2 text-xs font-normal text-[#4ADE80]">
                            (este dispositivo)
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[#94A3B8]">
                        Última atividade: {formatDateTime(d.lastActiveAt)}
                      </p>
                    </div>
                  </div>
                  {!isCurrent && (
                    <button
                      type="button"
                      onClick={() => void handleRevokeOne(d.id)}
                      disabled={revokingId === d.id}
                      className={BTN_DANGER_LINK}
                    >
                      {revokingId === d.id ? 'Saindo...' : 'Desconectar'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Biometria (WebAuthn) e Bloqueio por PIN */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className={CARD_CLS}>
          <div className="flex items-center gap-2">
            <Fingerprint className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#F8FAFC]">Biometria (passkey)</h2>
          </div>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Opcional: use digital ou reconhecimento facial para desbloquear o app rapidamente neste
            aparelho.
          </p>
          {!bioAvailable ? (
            <p className="text-xs text-[#64748B]">
              Este navegador ou dispositivo não informou suporte a biometria integrada.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-[#CBD5E1]">
                Estado:{' '}
                <strong className={passkey ? 'text-[#4ADE80]' : 'text-[#94A3B8]'}>
                  {passkey ? 'Ativada neste aparelho' : 'Desativada'}
                </strong>
              </p>
              <button
                type="button"
                onClick={() => void handleTogglePasskey()}
                disabled={bioBusy}
                className={`${BTN_SECONDARY} self-start`}
              >
                {bioBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Fingerprint className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {passkey ? 'Desativar biometria' : 'Ativar biometria neste aparelho'}
                </span>
              </button>
            </div>
          )}
        </section>

        <section className={CARD_CLS}>
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#F8FAFC]">Bloqueio por PIN</h2>
          </div>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Proteja o app neste dispositivo com um PIN de 4 a 6 dígitos. O código nunca é salvo em
            texto puro.
          </p>

          <label className={LABEL_CLS}>
            Bloquear automaticamente após inatividade
            <select
              value={pinTimeout}
              onChange={(e) => handleChangeTimeout(Number(e.target.value))}
              className={INPUT_CLS}
            >
              <option value={0}>Apenas ao abrir o app</option>
              <option value={1}>1 minuto sem uso</option>
              <option value={5}>5 minutos sem uso</option>
              <option value={15}>15 minutos sem uso</option>
              <option value={30}>30 minutos sem uso</option>
            </select>
          </label>

          {pinCfg ? (
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-sm text-[#4ADE80]">
                PIN ativo ({pinCfg.pinLength} dígitos)
              </span>
              <button type="button" onClick={handleRemovePin} className={BTN_DANGER_LINK}>
                Desativar PIN
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSavePin(e)} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-2.5">
                <label className={LABEL_CLS}>
                  Novo PIN (4–6 dígitos)
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••"
                    className={`${INPUT_CLS} font-mono tracking-widest`}
                  />
                </label>
                <label className={LABEL_CLS}>
                  Confirmar PIN
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••"
                    className={`${INPUT_CLS} font-mono tracking-widest`}
                  />
                </label>
              </div>
              <button type="submit" disabled={savingPin} className={`${BTN_PRIMARY} self-start`}>
                {savingPin && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>Ativar PIN</span>
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Privacidade, Exportação e Exclusão de Conta (LGPD) */}
      <section className={CARD_CLS}>
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[#F8FAFC]">Privacidade e seus dados (LGPD)</h2>
        </div>

        <p className="text-sm text-[#94A3B8] leading-relaxed">
          Seus registros ficam privados na sua conta. Exames e laudos de saúde são criptografados no
          próprio aparelho e podem ser exportados diretamente na aba <strong className="text-[#CBD5E1]">Saúde</strong>.
        </p>

        <div className="flex flex-wrap gap-3 text-xs">
          <button
            type="button"
            onClick={() => setLegalModal('termos')}
            className="text-[#38BDF8] hover:text-[#7DD3FC] underline underline-offset-2 cursor-pointer"
          >
            Ler Termos de Uso
          </button>
          <button
            type="button"
            onClick={() => setLegalModal('privacidade')}
            className="text-[#38BDF8] hover:text-[#7DD3FC] underline underline-offset-2 cursor-pointer"
          >
            Ler Política de Privacidade
          </button>
        </div>

        <div className="flex flex-wrap gap-3 pt-2 border-t border-[#1E293B]">
          <button type="button" onClick={handleExportData} className={BTN_SECONDARY}>
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Exportar meus dados</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDeleteError(null);
              setDeleteText('');
              setConfirmDeleteOpen((v) => !v);
            }}
            className="inline-flex items-center justify-center gap-2 bg-[#450A0A]/50 hover:bg-[#7F1D1D]/60 border border-[#7F1D1D] text-[#FCA5A5] font-medium text-sm rounded-lg px-4 py-2.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>Excluir minha conta</span>
          </button>
        </div>

        {confirmDeleteOpen && (
          <div className="bg-[#450A0A]/30 border border-[#7F1D1D] rounded-xl p-4 flex flex-col gap-3">
            <p className="text-sm text-[#FCA5A5] leading-relaxed">
              Esta ação apaga permanentemente todos os seus registros, exames e a sua conta. Não há
              como desfazer.
            </p>
            <label className={LABEL_CLS}>
              Digite EXCLUIR para confirmar
              <input
                type="text"
                value={deleteText}
                onChange={(e) => setDeleteText(e.target.value)}
                placeholder="EXCLUIR"
                className={INPUT_CLS}
              />
            </label>
            {deleteError && (
              <p role="alert" className="text-xs text-[#FCA5A5]">
                {deleteError}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleDeleteAccount()}
                disabled={deletingAccount}
                className="inline-flex items-center justify-center gap-2 bg-[#DC2626] hover:bg-[#B91C1C] text-[#F8FAFC] font-semibold text-sm rounded-lg px-4 py-2.5 cursor-pointer disabled:opacity-50"
              >
                {deletingAccount && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{deletingAccount ? 'Excluindo...' : 'Confirmar exclusão definitiva'}</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                disabled={deletingAccount}
                className={BTN_SECONDARY}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </section>

      <LegalModal kind={legalModal} onClose={() => setLegalModal(null)} />
    </div>
  );
}
