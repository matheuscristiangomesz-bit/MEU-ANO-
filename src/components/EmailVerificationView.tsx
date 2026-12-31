import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, LogOut, MailCheck, RefreshCw } from 'lucide-react';
import type { User } from 'firebase/auth';
import { resendVerificationEmail, signOutUser } from '../lib/firebase';
import { mapAuthError } from '../lib/authErrors';
import { BTN_PRIMARY, BTN_SECONDARY } from './uiStyles';

interface EmailVerificationViewProps {
  user: User;
  onVerified: () => Promise<void>;
}

export function EmailVerificationView({ user, onVerified }: EmailVerificationViewProps) {
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  async function handleCheck() {
    setChecking(true);
    setFeedback(null);
    try {
      await user.reload();
      await user.getIdToken(true);
      if (user.emailVerified) {
        await onVerified();
      } else {
        setFeedback({
          text: 'Ainda não identificamos a confirmação. Abra o e-mail que enviamos e clique no link.',
          ok: false,
        });
      }
    } catch {
      setFeedback({
        text: 'Não foi possível verificar agora. Tente novamente em instantes.',
        ok: false,
      });
    } finally {
      setChecking(false);
    }
  }

  async function handleResend() {
    if (cooldown > 0) return;
    setSending(true);
    setFeedback(null);
    try {
      await resendVerificationEmail(user);
      setCooldown(60);
      setFeedback({ text: 'E-mail de confirmação reenviado.', ok: true });
    } catch (err) {
      setFeedback({ text: mapAuthError(err, 'general').message, ok: false });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#090D16] auth-glow text-[#F8FAFC] flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-[#151E2E] border border-[#1E293B] rounded-2xl p-6 md:p-8 flex flex-col gap-5 auth-enter">
        <div className="w-11 h-11 rounded-xl bg-[#2563EB]/20 border border-[#2563EB]/40 flex items-center justify-center text-[#38BDF8]">
          <MailCheck className="w-5 h-5" aria-hidden="true" />
        </div>

        <div className="flex flex-col gap-1.5">
          <h1 className="text-xl font-semibold text-[#F8FAFC]">Confirme seu e-mail</h1>
          <p className="text-sm text-[#94A3B8] leading-relaxed">
            Enviamos um link de confirmação para{' '}
            <strong className="text-[#F8FAFC] break-all">{user.email}</strong>. Isso protege seus
            dados privados antes de sincronizarmos na nuvem.
          </p>
        </div>

        {feedback && (
          <p
            role={feedback.ok ? 'status' : 'alert'}
            className={`text-sm px-3.5 py-2.5 rounded-xl border flex items-start gap-2 ${
              feedback.ok
                ? 'bg-[#052E16]/60 border-[#166534] text-[#86EFAC]'
                : 'bg-[#450A0A]/50 border-[#7F1D1D] text-[#FCA5A5]'
            }`}
          >
            {feedback.ok && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />}
            <span>{feedback.text}</span>
          </p>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => void handleCheck()}
            disabled={checking}
            className={`${BTN_PRIMARY} w-full py-3 rounded-xl`}
          >
            {checking ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{checking ? 'Verificando...' : 'Já confirmei, continuar'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleResend()}
            disabled={sending || cooldown > 0}
            className={`${BTN_SECONDARY} w-full py-2.5 rounded-xl`}
          >
            <span>
              {cooldown > 0
                ? `Reenviar em ${cooldown}s`
                : sending
                  ? 'Enviando...'
                  : 'Reenviar e-mail de confirmação'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center justify-center gap-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] py-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Usar outra conta</span>
          </button>
        </div>
      </div>
    </div>
  );
}
