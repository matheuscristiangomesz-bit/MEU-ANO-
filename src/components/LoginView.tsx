import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, Mail, ShieldCheck } from 'lucide-react';
import {
  APPLE_AUTH_ENABLED,
  completeMagicLinkSignIn,
  getSavedKeepConnected,
  getSavedMagicLinkEmail,
  MAGIC_LINK_VALID_MINUTES,
  sendMagicLinkEmail,
  sendPasswordReset,
  signInWithApple,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase';
import {
  evaluatePasswordStrength,
  isAppleDevice,
  isValidEmailFormat,
  mapAuthError,
  type AuthFriendlyError,
} from '../lib/authErrors';
import { getQuoteOfDay } from '../data/quotes';
import { LegalModal } from './LegalModal';
import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLS, LABEL_CLS } from './uiStyles';

type AuthMode = 'login' | 'signup' | 'magic' | 'reset' | 'magic_confirm';

interface LoginViewProps {
  pendingMagicLink?: boolean;
  onMagicLinkHandled?: () => void;
}

const RESEND_COOLDOWN_SEC = 60;
const MAX_MAGIC_ATTEMPTS = 4;

export function LoginView({ pendingMagicLink = false, onMagicLinkHandled }: LoginViewProps) {
  const [mode, setMode] = useState<AuthMode>(pendingMagicLink ? 'magic_confirm' : 'login');
  const [email, setEmail] = useState(() => (pendingMagicLink ? getSavedMagicLinkEmail() : ''));
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepConnected, setKeepConnected] = useState<boolean>(getSavedKeepConnected);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [legalModal, setLegalModal] = useState<'termos' | 'privacidade' | null>(null);

  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);

  const [busyAction, setBusyAction] = useState<
    null | 'google' | 'apple' | 'submit' | 'resend'
  >(null);
  const [errorState, setErrorState] = useState<AuthFriendlyError | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Magic link resend throttling
  const [cooldownSec, setCooldownSec] = useState(0);
  const [magicAttempts, setMagicAttempts] = useState(0);

  const quote = useMemo(() => getQuoteOfDay(), []);
  const showAppleBtn = useMemo(() => APPLE_AUTH_ENABLED && isAppleDevice(), []);
  const pwStrength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const emailErrId = useId();
  const pwErrId = useId();
  const formAlertId = useId();

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setTimeout(() => setCooldownSec((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldownSec]);

  // If user opened a magic link on the SAME browser where email was saved, complete automatically
  useEffect(() => {
    if (!pendingMagicLink) return;
    const saved = getSavedMagicLinkEmail();
    if (!saved) {
      setMode('magic_confirm');
      return;
    }
    let cancelled = false;
    setBusyAction('submit');
    setErrorState(null);
    void completeMagicLinkSignIn(saved)
      .then(() => {
        if (!cancelled) onMagicLinkHandled?.();
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorState(mapAuthError(err, 'magic_link'));
          setMode('magic_confirm');
        }
      })
      .finally(() => {
        if (!cancelled) setBusyAction(null);
      });
    return () => {
      cancelled = true;
    };
  }, [pendingMagicLink, onMagicLinkHandled]);

  const busy = busyAction !== null;

  const emailInvalidMsg =
    emailTouched && email.trim().length > 0 && !isValidEmailFormat(email)
      ? 'Digite um e-mail válido (ex.: nome@exemplo.com).'
      : errorState?.field === 'email'
        ? errorState.message
        : null;

  const passwordInvalidMsg =
    mode === 'signup' && passwordTouched && password.length > 0 && !pwStrength.meetsMinimum
      ? 'A senha precisa ter pelo menos 8 caracteres.'
      : errorState?.field === 'password'
        ? errorState.message
        : null;

  function switchMode(next: AuthMode) {
    setMode(next);
    setErrorState(null);
    setSuccessMsg(null);
    setPassword('');
    setPasswordTouched(false);
    setShowPassword(false);
  }

  async function handleGoogle() {
    setErrorState(null);
    setSuccessMsg(null);
    setBusyAction('google');
    try {
      await signInWithGoogle(keepConnected);
    } catch (err) {
      setErrorState(mapAuthError(err, 'google'));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleApple() {
    setErrorState(null);
    setSuccessMsg(null);
    setBusyAction('apple');
    try {
      await signInWithApple(keepConnected);
    } catch (err) {
      setErrorState(mapAuthError(err, 'apple'));
    } finally {
      setBusyAction(null);
    }
  }

  async function sendMagic() {
    if (magicAttempts >= MAX_MAGIC_ATTEMPTS) {
      setErrorState({
        message: 'Você atingiu o limite de envios por agora. Aguarde alguns minutos e tente de novo.',
        field: 'general',
        rateLimited: true,
      });
      return;
    }
    await sendMagicLinkEmail(email, keepConnected);
    setMagicAttempts((n) => n + 1);
    setCooldownSec(RESEND_COOLDOWN_SEC);
    // Neutral message: never confirms or denies whether the account exists.
    setSuccessMsg(
      `Se houver uma conta com esse e-mail, o link chegará em instantes (válido por ${MAGIC_LINK_VALID_MINUTES} minutos).`
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorState(null);
    setSuccessMsg(null);
    setEmailTouched(true);

    const cleanEmail = email.trim();
    if (!isValidEmailFormat(cleanEmail)) {
      setErrorState({ message: 'Digite um endereço de e-mail válido.', field: 'email' });
      return;
    }

    if (mode === 'magic_confirm') {
      setBusyAction('submit');
      try {
        await completeMagicLinkSignIn(cleanEmail);
        onMagicLinkHandled?.();
      } catch (err) {
        setErrorState(mapAuthError(err, 'magic_link'));
      } finally {
        setBusyAction(null);
      }
      return;
    }

    if (mode === 'magic') {
      setBusyAction('submit');
      try {
        await sendMagic();
      } catch (err) {
        setErrorState(mapAuthError(err, 'magic_link'));
      } finally {
        setBusyAction(null);
      }
      return;
    }

    if (mode === 'reset') {
      setBusyAction('submit');
      try {
        await sendPasswordReset(cleanEmail);
        setSuccessMsg(
          'Se houver uma conta com esse e-mail, enviamos um link para você criar uma nova senha.'
        );
      } catch (err) {
        setErrorState(mapAuthError(err, 'reset'));
      } finally {
        setBusyAction(null);
      }
      return;
    }

    // Login or Signup
    setPasswordTouched(true);
    if (!password) {
      setErrorState({ message: 'Informe sua senha.', field: 'password' });
      return;
    }

    if (mode === 'signup') {
      if (!pwStrength.meetsMinimum) {
        setErrorState({
          message: 'Escolha uma senha com pelo menos 8 caracteres.',
          field: 'password',
        });
        return;
      }
      if (!termsAccepted) {
        setErrorState({
          message: 'Confirme que leu e aceita os Termos de Uso e a Política de Privacidade.',
          field: 'general',
        });
        return;
      }
    }

    setBusyAction('submit');
    try {
      if (mode === 'signup') {
        await signUpWithEmail(cleanEmail, password, keepConnected);
      } else {
        await signInWithEmail(cleanEmail, password, keepConnected);
      }
    } catch (err) {
      setErrorState(mapAuthError(err, mode === 'signup' ? 'signup' : 'login'));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleResendMagic() {
    if (cooldownSec > 0 || busy) return;
    setErrorState(null);
    setBusyAction('resend');
    try {
      await sendMagic();
    } catch (err) {
      setErrorState(mapAuthError(err, 'magic_link'));
    } finally {
      setBusyAction(null);
    }
  }

  const isPrimaryAuthMode = mode === 'login' || mode === 'signup';

  return (
    <div className="min-h-dvh bg-[#090D16] auth-glow text-[#F8FAFC] flex items-center justify-center px-4 py-8 md:px-10">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
        {/* Área 1: Marca, apresentação e frase do dia (desktop completo, mobile compacto no topo) */}
        <header className="lg:col-span-6 flex flex-col gap-5 auth-enter">
          <div className="flex items-center gap-3">
            <img
              src="/icon.svg"
              alt=""
              width={40}
              height={40}
              className="w-9 h-9 md:w-10 md:h-10 rounded-xl shrink-0 border border-[#1E293B]"
            />
            <span className="text-2xl md:text-3xl font-bold tracking-tight text-[#F8FAFC]">
              MEU ANO
            </span>
          </div>

          <p className="text-sm md:text-lg text-[#94A3B8] max-w-md leading-relaxed">
            Seu espaço privado para organizar finanças, hábitos, agenda, saúde, estudos e metas em
            um só lugar.
          </p>

          <figure className="hidden lg:flex flex-col gap-2 border-t border-[#1E293B] pt-5 max-w-md">
            <figcaption className="text-xs font-medium text-[#38BDF8]">Frase do dia</figcaption>
            <blockquote className="text-sm md:text-base text-[#E2E8F0] leading-relaxed">
              &ldquo;{quote.texto}&rdquo;
            </blockquote>
            {quote.autor && <p className="text-xs text-[#94A3B8]">— {quote.autor}</p>}
          </figure>
        </header>

        {/* Área 2: Formulário de entrada / cadastro */}
        <main className="lg:col-span-6 w-full max-w-md lg:max-w-none mx-auto auth-enter-delay">
          <section
            aria-label={mode === 'signup' ? 'Criar conta' : 'Entrar na sua conta'}
            className="bg-[#151E2E] border border-[#1E293B] rounded-2xl p-6 md:p-8 flex flex-col gap-5"
          >
            {/* Cabeçalho do card */}
            <div className="flex flex-col gap-1.5">
              {mode === 'signup' && (
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-medium text-[#38BDF8]">Etapa 1 de 2</span>
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="w-8 h-1.5 rounded-full bg-[#2563EB]" />
                    <span className="w-8 h-1.5 rounded-full bg-[#1E293B]" />
                  </div>
                </div>
              )}

              {(mode === 'magic' || mode === 'reset' || mode === 'magic_confirm') && (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] self-start mb-1 cursor-pointer disabled:opacity-50"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Voltar para entrar</span>
                </button>
              )}

              <h1 className="text-xl md:text-2xl font-semibold text-[#F8FAFC] tracking-tight">
                {mode === 'login' && 'Entrar na sua conta'}
                {mode === 'signup' && 'Criar sua conta'}
                {mode === 'magic' && 'Entrar sem senha'}
                {mode === 'reset' && 'Recuperar senha'}
                {mode === 'magic_confirm' && 'Confirmar seu e-mail'}
              </h1>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                {mode === 'login' && 'Acesse seus dados privados e sincronizados.'}
                {mode === 'signup' && 'Comece com Google ou e-mail e senha.'}
                {mode === 'magic' &&
                  `Enviamos um link de uso único válido por ${MAGIC_LINK_VALID_MINUTES} minutos.`}
                {mode === 'reset' && 'Informe seu e-mail para receber o link de redefinição.'}
                {mode === 'magic_confirm' &&
                  'Para sua segurança, confirme o e-mail em que você recebeu o link.'}
              </p>
            </div>

            {/* Botões de acesso em um toque (no topo do formulário) */}
            {isPrimaryAuthMode && (
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleGoogle()}
                  disabled={busy}
                  className={`${BTN_PRIMARY} w-full py-3 rounded-xl`}
                >
                  {busyAction === 'google' ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.27-.96 2.34-2.04 3.06v2.54h3.3c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.41-.18-2.08z"
                      />
                      <path
                        fill="currentColor"
                        opacity="0.88"
                        d="M12.17 21c2.76 0 5.07-.91 6.76-2.47l-3.3-2.54c-.91.61-2.08.97-3.46.97-2.66 0-4.91-1.8-5.72-4.21H3.04v2.63A10.22 10.22 0 0 0 12.17 21z"
                      />
                      <path
                        fill="currentColor"
                        opacity="0.72"
                        d="M6.45 12.75a6.12 6.12 0 0 1 0-3.9V6.22H3.04a10.22 10.22 0 0 0 0 9.16l3.41-2.63z"
                      />
                      <path
                        fill="currentColor"
                        opacity="0.92"
                        d="M12.17 4.64c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.24 1.59 14.93.6 12.17.6A10.22 10.22 0 0 0 3.04 6.22l3.41 2.63c.81-2.41 3.06-4.21 5.72-4.21z"
                      />
                    </svg>
                  )}
                  <span>{busyAction === 'google' ? 'Conectando...' : 'Continuar com Google'}</span>
                </button>

                {showAppleBtn && (
                  <button
                    type="button"
                    onClick={() => void handleApple()}
                    disabled={busy}
                    className={`${BTN_SECONDARY} w-full py-3 rounded-xl`}
                  >
                    {busyAction === 'apple' ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M16.365 12.39c-.022-2.208 1.805-3.27 1.887-3.321-1.028-1.503-2.627-1.709-3.197-1.732-1.36-.138-2.656.801-3.346.801-.691 0-1.758-.781-2.89-.76-1.486.022-2.856.864-3.621 2.195-1.545 2.679-.395 6.649 1.11 8.822.736 1.063 1.613 2.259 2.765 2.216 1.11-.044 1.529-.718 2.87-.718 1.341 0 1.719.718 2.892.696 1.194-.022 1.949-1.085 2.68-2.152.845-1.235 1.193-2.431 1.213-2.493-.027-.012-2.339-.897-2.363-3.554zM14.17 5.915c.611-.74 1.023-1.77.91-2.795-.881.036-1.946.587-2.578 1.327-.566.654-1.062 1.701-.929 2.707.982.076 1.985-.499 2.597-1.239z" />
                      </svg>
                    )}
                    <span>{busyAction === 'apple' ? 'Conectando...' : 'Continuar com Apple'}</span>
                  </button>
                )}

                <div className="flex items-center gap-3 pt-1" role="separator">
                  <span className="h-px flex-1 bg-[#1E293B]" />
                  <span className="text-xs text-[#94A3B8]">ou</span>
                  <span className="h-px flex-1 bg-[#1E293B]" />
                </div>
              </div>
            )}

            {/* Mensagens globais de erro/sucesso */}
            {errorState && errorState.field === 'general' && (
              <div
                id={formAlertId}
                role="alert"
                aria-live="assertive"
                className="text-sm text-[#FCA5A5] bg-[#450A0A]/50 border border-[#7F1D1D] rounded-xl px-3.5 py-2.5 flex flex-col gap-2"
              >
                <p>{errorState.message}</p>
                {errorState.suggestReset && (
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-xs font-medium text-[#38BDF8] hover:text-[#7DD3FC] self-start underline underline-offset-2 cursor-pointer"
                  >
                    Recuperar minha senha
                  </button>
                )}
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                aria-live="polite"
                className="text-sm text-[#86EFAC] bg-[#052E16]/60 border border-[#166534] rounded-xl px-3.5 py-3 flex items-start gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex flex-col gap-2">
                  <p>{successMsg}</p>
                  {mode === 'magic' && (
                    <button
                      type="button"
                      onClick={() => void handleResendMagic()}
                      disabled={cooldownSec > 0 || busy || magicAttempts >= MAX_MAGIC_ATTEMPTS}
                      className="text-xs font-medium text-[#38BDF8] hover:text-[#7DD3FC] self-start cursor-pointer disabled:text-[#64748B] disabled:cursor-not-allowed"
                    >
                      {cooldownSec > 0
                        ? `Reenviar link em ${cooldownSec}s`
                        : magicAttempts >= MAX_MAGIC_ATTEMPTS
                          ? 'Limite de reenvios atingido'
                          : busyAction === 'resend'
                            ? 'Reenviando...'
                            : 'Reenviar link'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Formulário */}
            <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="auth-email" className={LABEL_CLS}>
                  E-mail
                </label>
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  required
                  value={email}
                  disabled={busy}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorState?.field === 'email' || errorState?.field === 'general') {
                      setErrorState(null);
                    }
                  }}
                  onBlur={() => setEmailTouched(true)}
                  placeholder="voce@exemplo.com"
                  aria-invalid={Boolean(emailInvalidMsg || (mode === 'login' && errorState?.field === 'general'))}
                  aria-describedby={
                    emailInvalidMsg
                      ? emailErrId
                      : errorState?.field === 'general'
                        ? formAlertId
                        : undefined
                  }
                  className={`${INPUT_CLS} rounded-xl ${
                    emailInvalidMsg ? 'border-[#EF4444]' : ''
                  }`}
                />
                {emailInvalidMsg && (
                  <p id={emailErrId} role="alert" className="text-xs text-[#FCA5A5]">
                    {emailInvalidMsg}
                    {errorState?.suggestSignup && (
                      <>
                        {' '}
                        <button
                          type="button"
                          onClick={() => switchMode('signup')}
                          className="text-[#38BDF8] underline underline-offset-2 cursor-pointer"
                        >
                          Criar conta
                        </button>
                      </>
                    )}
                    {errorState?.suggestLogin && (
                      <>
                        {' '}
                        <button
                          type="button"
                          onClick={() => switchMode('login')}
                          className="text-[#38BDF8] underline underline-offset-2 cursor-pointer"
                        >
                          Entrar
                        </button>
                      </>
                    )}
                  </p>
                )}
              </div>

              {isPrimaryAuthMode && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="auth-password" className="text-xs font-medium text-[#CBD5E1]">
                      Senha
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-xs font-medium text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
                      >
                        Esqueci minha senha
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      required
                      value={password}
                      disabled={busy}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (errorState?.field === 'password' || errorState?.field === 'general') {
                          setErrorState(null);
                        }
                      }}
                      onBlur={() => setPasswordTouched(true)}
                      placeholder={mode === 'signup' ? 'Mínimo de 8 caracteres' : 'Sua senha'}
                      aria-invalid={Boolean(passwordInvalidMsg || (mode === 'login' && errorState?.field === 'general'))}
                      aria-describedby={
                        passwordInvalidMsg
                          ? pwErrId
                          : errorState?.field === 'general'
                            ? formAlertId
                            : undefined
                      }
                      className={`${INPUT_CLS} rounded-xl pr-11 ${
                        passwordInvalidMsg ? 'border-[#EF4444]' : ''
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Esconder senha' : 'Mostrar senha'}
                      aria-pressed={showPassword}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {passwordInvalidMsg && (
                    <p id={pwErrId} role="alert" className="text-xs text-[#FCA5A5]">
                      {passwordInvalidMsg}
                    </p>
                  )}

                  {/* Indicador de força da senha no cadastro */}
                  {mode === 'signup' && password.length > 0 && (
                    <div className="flex flex-col gap-1.5 pt-1" aria-live="polite">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#94A3B8]">Força da senha</span>
                        <span className="font-medium text-[#E2E8F0]">{pwStrength.label}</span>
                      </div>
                      <div className="grid grid-cols-4 gap-1" aria-hidden="true">
                        {[1, 2, 3, 4].map((level) => (
                          <span
                            key={level}
                            className={`h-1.5 rounded-full transition-colors ${
                              pwStrength.score >= level ? pwStrength.barColor : 'bg-[#1E293B]'
                            }`}
                          />
                        ))}
                      </div>
                      {pwStrength.missing.length > 0 && (
                        <p className="text-[11px] text-[#94A3B8]">
                          Dica: adicione {pwStrength.missing.slice(0, 3).join(', ').toLowerCase()}.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Opção manter conectado */}
              {(isPrimaryAuthMode || mode === 'magic') && (
                <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={keepConnected}
                    onChange={(e) => setKeepConnected(e.target.checked)}
                    disabled={busy}
                    className="w-4 h-4 rounded accent-[#2563EB] bg-[#111827] border-[#2A3750]"
                  />
                  <span>Manter conectado neste dispositivo</span>
                </label>
              )}

              {/* Aceite dos Termos no cadastro (desmarcado por padrão) */}
              {mode === 'signup' && (
                <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1] leading-relaxed cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => {
                      setTermsAccepted(e.target.checked);
                      if (e.target.checked && errorState?.field === 'general') setErrorState(null);
                    }}
                    disabled={busy}
                    className="w-4 h-4 mt-0.5 rounded accent-[#2563EB] bg-[#111827] border-[#2A3750] shrink-0"
                  />
                  <span>
                    Li e aceito os{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setLegalModal('termos');
                      }}
                      className="text-[#38BDF8] hover:text-[#7DD3FC] underline underline-offset-2 cursor-pointer"
                    >
                      Termos de Uso
                    </button>{' '}
                    e a{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setLegalModal('privacidade');
                      }}
                      className="text-[#38BDF8] hover:text-[#7DD3FC] underline underline-offset-2 cursor-pointer"
                    >
                      Política de Privacidade
                    </button>
                    .
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={
                  busy ||
                  (mode === 'magic' && (cooldownSec > 0 || magicAttempts >= MAX_MAGIC_ATTEMPTS))
                }
                className={`${BTN_PRIMARY} w-full py-3 rounded-xl`}
              >
                {busyAction === 'submit' && (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                )}
                <span>
                  {busyAction === 'submit'
                    ? 'Aguarde...'
                    : mode === 'login'
                      ? 'Entrar'
                      : mode === 'signup'
                        ? 'Criar conta e continuar'
                        : mode === 'magic'
                          ? cooldownSec > 0
                            ? `Aguarde ${cooldownSec}s para reenviar`
                            : magicAttempts >= MAX_MAGIC_ATTEMPTS
                              ? 'Limite de envios atingido'
                              : 'Enviar link de acesso'
                          : mode === 'magic_confirm'
                            ? 'Confirmar e entrar'
                            : 'Enviar link de recuperação'}
                </span>
              </button>
            </form>

            {/* Links de navegação entre modos */}
            {isPrimaryAuthMode && (
              <div className="flex flex-col gap-3 border-t border-[#1E293B] pt-4 text-xs">
                <button
                  type="button"
                  onClick={() => switchMode('magic')}
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-2 text-[#CBD5E1] hover:text-[#F8FAFC] py-1.5 rounded-lg hover:bg-[#111827] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Mail className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                  <span>Entrar sem senha (link por e-mail)</span>
                </button>

                <p className="text-center text-[#94A3B8]">
                  {mode === 'login' ? (
                    <>
                      Ainda não tem conta?{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('signup')}
                        className="font-semibold text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
                      >
                        Criar conta
                      </button>
                    </>
                  ) : (
                    <>
                      Já tem conta?{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="font-semibold text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
                      >
                        Entrar
                      </button>
                    </>
                  )}
                </p>
              </div>
            )}

            <p className="flex items-center gap-1.5 justify-center text-[11px] text-[#64748B]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Dados privados por conta · Nunca salvamos senhas em texto puro</span>
            </p>
          </section>

          {/* Frase do dia discreta no mobile abaixo do formulário */}
          <figure className="lg:hidden mt-6 text-center flex flex-col gap-1 px-2">
            <blockquote className="text-xs text-[#94A3B8] italic leading-relaxed">
              &ldquo;{quote.texto}&rdquo;
            </blockquote>
            {quote.autor && <figcaption className="text-[11px] text-[#64748B]">— {quote.autor}</figcaption>}
          </figure>
        </main>
      </div>

      <LegalModal kind={legalModal} onClose={() => setLegalModal(null)} />
    </div>
  );
}
