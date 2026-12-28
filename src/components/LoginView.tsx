import { useState } from 'react';
import { CalendarDays, CheckSquare, Clock, Target, TrendingUp, Repeat } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import { BTN_PRIMARY } from './uiStyles';

const FEATURES = [
  { icon: TrendingUp, title: 'Financeiro', desc: 'Receitas, despesas e metas de economia com histórico.' },
  { icon: Repeat, title: 'Hábitos', desc: 'Acompanhamento diário e semanal com sequência e consistência.' },
  { icon: CalendarDays, title: 'Agenda', desc: 'Compromissos e tarefas com horário por dia, semana ou mês.' },
  { icon: CheckSquare, title: 'Tarefas', desc: 'Filtros por status e prioridade com conclusão rápida.' },
  { icon: Target, title: 'Metas pessoais', desc: 'Etapas marcáveis e acompanhamento de progresso.' },
  { icon: Clock, title: 'Pomodoro', desc: 'Timer de foco com registro automático das sessões.' },
];

export function LoginView() {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleLogin() {
    setErrorMsg(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google Sign-In error:', err);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';

      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('Login cancelado. Clique novamente para entrar.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg(
          'O navegador bloqueou a janela de login. Permita pop-ups para este site e tente novamente.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg(
          `Domínio não autorizado no Firebase Authentication (${host}). Adicione este domínio em Authentication > Settings > Authorized domains no console do Firebase.`
        );
      } else if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        setErrorMsg(
          'O login com Google ainda não está habilitado no projeto Firebase. Ative o provedor Google em Authentication > Sign-in method no console do Firebase.'
        );
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg('Falha de rede ao conectar com o Google. Verifique sua conexão e tente novamente.');
      } else if (code === 'auth/web-storage-unsupported') {
        setErrorMsg(
          'Seu navegador bloqueou o armazenamento necessário para login. Libere cookies/armazenamento para este site ou abra o app em uma nova aba.'
        );
      } else if (code === 'auth/internal-error') {
        setErrorMsg(
          'Erro interno na autenticação do Google (auth/internal-error). Tente abrir o app em uma nova aba ou limpar cookies do site.'
        );
      } else {
        setErrorMsg(
          code
            ? `Não foi possível entrar agora (${code}). Tente novamente.`
            : 'Não foi possível entrar agora. Tente novamente.'
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#090D16] text-[#F8FAFC] flex items-center justify-center px-4 py-10 md:px-10">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center gap-8">
          <div className="flex flex-col gap-3">
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[#F8FAFC] text-balance">
              MEU ANO
            </h1>
            <p className="text-base md:text-lg text-[#94A3B8] max-w-xl leading-relaxed">
              Organize finanças, hábitos, agenda, tarefas, metas e sessões de foco em um só lugar,
              com seus dados salvos na nuvem.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5 border-t border-[#1E293B] pt-6">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex items-start gap-3">
                <Icon className="w-4 h-4 text-[#38BDF8] mt-1 shrink-0" aria-hidden="true" />
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-sm font-semibold text-[#F8FAFC]">{title}</span>
                  <span className="text-xs text-[#94A3B8] leading-relaxed">{desc}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col justify-center">
          <section className="bg-[#151E2E] border border-[#1E293B] rounded-xl p-6 md:p-8 flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <h2 className="text-xl font-semibold text-[#F8FAFC]">Entrar na sua conta</h2>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Use sua conta Google para acessar e sincronizar seus registros com segurança.
              </p>
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="text-sm text-[#FCA5A5] bg-[#450A0A]/50 border border-[#7F1D1D] rounded-lg px-3.5 py-2.5"
              >
                {errorMsg}
              </p>
            )}

            <button
              type="button"
              onClick={handleLogin}
              disabled={loading}
              className={`${BTN_PRIMARY} w-full py-3`}
            >
              <svg
                className="w-4 h-4 shrink-0"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.27-.96 2.34-2.04 3.06v2.54h3.3c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.41-.18-2.08z"
                />
                <path
                  fill="currentColor"
                  opacity="0.85"
                  d="M12.17 21c2.76 0 5.07-.91 6.76-2.47l-3.3-2.54c-.91.61-2.08.97-3.46.97-2.66 0-4.91-1.8-5.72-4.21H3.04v2.63A10.22 10.22 0 0 0 12.17 21z"
                />
                <path
                  fill="currentColor"
                  opacity="0.7"
                  d="M6.45 12.75a6.12 6.12 0 0 1 0-3.9V6.22H3.04a10.22 10.22 0 0 0 0 9.16l3.41-2.63z"
                />
                <path
                  fill="currentColor"
                  opacity="0.9"
                  d="M12.17 4.64c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.24 1.59 14.93.6 12.17.6A10.22 10.22 0 0 0 3.04 6.22l3.41 2.63c.81-2.41 3.06-4.21 5.72-4.21z"
                />
              </svg>
              <span>{loading ? 'Conectando...' : 'Entrar com Google'}</span>
            </button>

            <p className="text-xs text-[#64748B] leading-relaxed">
              Seus dados são privados e ficam vinculados exclusivamente à sua conta autenticada.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
