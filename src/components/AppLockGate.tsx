import { useState, type FormEvent } from 'react';
import { Fingerprint, Loader2, Lock, LogOut } from 'lucide-react';
import { verifyPinLock } from '../lib/pinLock';
import { getPasskeyRecord, verifyDevicePasskey } from '../lib/webauthn';
import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLS } from './uiStyles';

interface AppLockGateProps {
  uid: string;
  userName: string;
  pinLength: number;
  hasPin: boolean;
  onUnlock: () => void;
  onSignOut: () => Promise<void>;
}

export function AppLockGate({
  uid,
  userName,
  pinLength,
  hasPin,
  onUnlock,
  onSignOut,
}: AppLockGateProps) {
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<'pin' | 'bio' | null>(null);
  const [attempts, setAttempts] = useState(0);

  const hasPasskey = Boolean(getPasskeyRecord(uid));

  async function handlePinSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!hasPin) {
      onUnlock();
      return;
    }
    const clean = pin.replace(/\D/g, '');
    if (clean.length < 4) {
      setErrorMsg('Digite seu PIN de 4 a 6 dígitos.');
      return;
    }
    setBusy('pin');
    try {
      const ok = await verifyPinLock(uid, clean);
      if (ok) {
        setPin('');
        setAttempts(0);
        onUnlock();
      } else {
        const nextAttempts = attempts + 1;
        setAttempts(nextAttempts);
        setPin('');
        setErrorMsg(
          nextAttempts >= 5
            ? 'Várias tentativas incorretas. Você pode sair e entrar novamente com sua conta.'
            : 'PIN incorreto. Tente novamente.'
        );
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleBiometry() {
    setErrorMsg(null);
    setBusy('bio');
    try {
      const ok = await verifyDevicePasskey(uid);
      if (ok) {
        onUnlock();
      } else {
        setErrorMsg('Não foi possível confirmar a biometria. Use seu PIN.');
      }
    } catch {
      setErrorMsg('Verificação biométrica cancelada ou indisponível.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#090D16] auth-glow text-[#F8FAFC] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-lock-title"
    >
      <div className="w-full max-w-sm bg-[#151E2E] border border-[#1E293B] rounded-2xl p-6 md:p-8 flex flex-col gap-5 auth-enter">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-12 h-12 rounded-2xl bg-[#2563EB]/20 border border-[#2563EB]/40 flex items-center justify-center text-[#38BDF8]">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 id="app-lock-title" className="text-xl font-semibold text-[#F8FAFC]">
            MEU ANO bloqueado
          </h1>
          <p className="text-sm text-[#94A3B8]">
            Olá, {userName.split(' ')[0]}. Confirme sua identidade para continuar.
          </p>
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="text-xs text-[#FCA5A5] bg-[#450A0A]/50 border border-[#7F1D1D] rounded-xl px-3.5 py-2.5 text-center"
          >
            {errorMsg}
          </p>
        )}

        {hasPasskey && (
          <button
            type="button"
            onClick={() => void handleBiometry()}
            disabled={busy !== null}
            className={`${BTN_SECONDARY} w-full py-3 rounded-xl`}
          >
            {busy === 'bio' ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Fingerprint className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
            )}
            <span>{busy === 'bio' ? 'Verificando...' : 'Desbloquear com biometria'}</span>
          </button>
        )}

        {hasPin && (
          <form onSubmit={(e) => void handlePinSubmit(e)} className="flex flex-col gap-3">
            <label htmlFor="unlock-pin" className="sr-only">
              PIN de desbloqueio
            </label>
            <input
              id="unlock-pin"
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="one-time-code"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder={`PIN (${pinLength} dígitos)`}
              className={`${INPUT_CLS} rounded-xl text-center font-mono tracking-[0.4em] text-lg`}
            />
            <button
              type="submit"
              disabled={busy !== null}
              className={`${BTN_PRIMARY} w-full py-3 rounded-xl`}
            >
              {busy === 'pin' && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{busy === 'pin' ? 'Verificando...' : 'Desbloquear'}</span>
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="inline-flex items-center justify-center gap-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] py-1 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sair da conta</span>
        </button>
      </div>
    </div>
  );
}
