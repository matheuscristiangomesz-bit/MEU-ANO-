import { useEffect, useState, type FormEvent } from 'react';
import { Check, Fingerprint, Loader2, ShieldCheck } from 'lucide-react';
import {
  OBJETIVO_LABELS,
  TERMOS_VERSAO_ATUAL,
  type ObjetivoPrincipal,
  type PrefPerfil,
} from '../types';
import { enrollDevicePasskey, isPlatformBiometryAvailable } from '../lib/webauthn';
import { iso } from '../lib/date';
import { LegalModal } from './LegalModal';
import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLS, LABEL_CLS } from './uiStyles';

interface OnboardingViewProps {
  uid: string;
  userEmail: string;
  initialName: string;
  initialWaterMl: number;
  existingAcceptedTermsAt: string | null;
  onComplete: (
    perfil: Omit<PrefPerfil, 'ownerId' | 'tipo'>,
    metaAguaMl: number
  ) => Promise<void>;
  onSignOut: () => Promise<void>;
}

const OBJETIVOS: ObjetivoPrincipal[] = [
  'financas',
  'saude',
  'estudos',
  'produtividade',
  'outro',
];

export function OnboardingView({
  uid,
  userEmail,
  initialName,
  initialWaterMl,
  existingAcceptedTermsAt,
  onComplete,
  onSignOut,
}: OnboardingViewProps) {
  const [nome, setNome] = useState(initialName);
  const [objetivo, setObjetivo] = useState<ObjetivoPrincipal | null>(null);
  const [aguaMl, setAguaMl] = useState(String(initialWaterMl || 2000));
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [legalModal, setLegalModal] = useState<'termos' | 'privacidade' | null>(null);

  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioEnrolled, setBioEnrolled] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [bioNote, setBioNote] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    void isPlatformBiometryAvailable().then(setBioAvailable);
  }, []);

  async function handleEnrollBiometry() {
    setBioNote(null);
    setBioBusy(true);
    try {
      await enrollDevicePasskey(uid, userEmail, nome.trim() || initialName);
      setBioEnrolled(true);
      setBioNote('Biometria ativada neste dispositivo para acessos rápidos.');
    } catch (err) {
      setBioNote(
        err instanceof Error ? err.message : 'Não foi possível ativar a biometria agora.'
      );
    } finally {
      setBioBusy(false);
    }
  }

  async function finish(skipOptionalFields: boolean) {
    setErrorMsg(null);
    if (!termsAccepted) {
      setErrorMsg('Para continuar, confirme que leu e aceita os Termos de Uso e a Política de Privacidade.');
      return;
    }

    const parsedWater = Number(aguaMl);
    const finalWater =
      !skipOptionalFields && Number.isFinite(parsedWater)
        ? Math.max(250, Math.min(15000, Math.round(parsedWater)))
        : initialWaterMl || 2000;

    setSaving(true);
    try {
      await onComplete(
        {
          nome: !skipOptionalFields && nome.trim() ? nome.trim().slice(0, 120) : null,
          objetivo: skipOptionalFields ? null : objetivo,
          onboardingDone: true,
          termosAceitosEm: existingAcceptedTermsAt || iso(),
          termosVersao: TERMOS_VERSAO_ATUAL,
        },
        finalWater
      );
    } catch {
      setErrorMsg('Não foi possível salvar suas preferências agora. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void finish(false);
  }

  return (
    <div className="min-h-dvh bg-[#090D16] auth-glow text-[#F8FAFC] flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-xl bg-[#151E2E] border border-[#1E293B] rounded-2xl p-6 md:p-8 flex flex-col gap-6 auth-enter">
        <header className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#38BDF8]">Etapa 2 de 2</span>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="w-8 h-1.5 rounded-full bg-[#2563EB]" />
              <span className="w-8 h-1.5 rounded-full bg-[#2563EB]" />
            </div>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
            Personalize seu MEU ANO
          </h1>
          <p className="text-sm text-[#94A3B8] leading-relaxed">
            Esses campos são opcionais — você pode pular ou ajustar tudo depois em Configurações.
          </p>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <label className={LABEL_CLS}>
            Como podemos te chamar? (opcional)
            <input
              type="text"
              autoComplete="given-name"
              maxLength={120}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Matheus"
              className={`${INPUT_CLS} rounded-xl`}
            />
          </label>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-xs font-medium text-[#CBD5E1]">
              Qual é seu objetivo principal agora? (opcional)
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {OBJETIVOS.map((item) => {
                const active = objetivo === item;
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setObjetivo(active ? null : item)}
                    className={`px-3 py-2.5 rounded-xl text-sm font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] border-[#38BDF8] text-[#F8FAFC]'
                        : 'bg-[#111827] border-[#2A3750] text-[#CBD5E1] hover:border-[#38BDF8]/60 hover:text-[#F8FAFC]'
                    }`}
                  >
                    {OBJETIVO_LABELS[item]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <label className={LABEL_CLS}>
            Meta diária de água em ml (opcional)
            <input
              type="number"
              inputMode="numeric"
              min={250}
              max={15000}
              step={50}
              value={aguaMl}
              onChange={(e) => setAguaMl(e.target.value)}
              className={`${INPUT_CLS} rounded-xl font-mono tabular-nums`}
            />
          </label>

          {/* Oferta opcional de biometria no celular/desktop compatível */}
          {bioAvailable && (
            <div className="bg-[#111827] border border-[#1E293B] rounded-xl p-4 flex flex-col gap-2.5">
              <div className="flex items-start gap-3">
                <Fingerprint className="w-5 h-5 text-[#38BDF8] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-medium text-[#F8FAFC]">
                    Entrar com digital ou reconhecimento facial (opcional)
                  </p>
                  <p className="text-xs text-[#94A3B8] leading-relaxed">
                    Use a biometria deste aparelho como acesso rápido. Você nunca é obrigado a ativar.
                  </p>
                </div>
              </div>
              {bioEnrolled ? (
                <p className="inline-flex items-center gap-1.5 text-xs text-[#4ADE80]">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{bioNote}</span>
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleEnrollBiometry()}
                  disabled={bioBusy || saving}
                  className={`${BTN_SECONDARY} self-start text-xs py-2 rounded-xl`}
                >
                  {bioBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Fingerprint className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{bioBusy ? 'Aguardando biometria...' : 'Ativar biometria agora'}</span>
                </button>
              )}
              {bioNote && !bioEnrolled && <p className="text-xs text-[#FBBF24]">{bioNote}</p>}
            </div>
          )}

          {/* Aviso de privacidade em linguagem simples (LGPD) */}
          <div className="bg-[#111827] border border-[#1E293B] rounded-xl p-4 flex flex-col gap-2 text-xs text-[#94A3B8] leading-relaxed">
            <div className="flex items-center gap-2 text-[#F8FAFC] font-medium text-sm">
              <ShieldCheck className="w-4 h-4 text-[#38BDF8] shrink-0" aria-hidden="true" />
              <span>Sua privacidade no MEU ANO</span>
            </div>
            <p>
              Guardamos apenas o que você registrar: finanças, hábitos, agenda, tarefas, metas,
              alimentação, água, mídia, conversas do assistente e, se você usar a aba Saúde, exames
              criptografados no seu próprio aparelho.
            </p>
            <p>
              Os dados ficam privados na nuvem (Google Firebase), acessíveis só pela sua conta. Em{' '}
              <strong className="text-[#CBD5E1]">Configurações</strong>, você pode exportar ou
              apagar tudo a qualquer momento.
            </p>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1] leading-relaxed cursor-pointer select-none">
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => {
                setTermsAccepted(e.target.checked);
                if (e.target.checked) setErrorMsg(null);
              }}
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

          {errorMsg && (
            <p
              role="alert"
              className="text-sm text-[#FCA5A5] bg-[#450A0A]/50 border border-[#7F1D1D] rounded-xl px-3.5 py-2.5"
            >
              {errorMsg}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="submit"
              disabled={saving}
              className={`${BTN_PRIMARY} flex-1 py-3 rounded-xl`}
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{saving ? 'Salvando...' : 'Começar a usar'}</span>
            </button>
            <button
              type="button"
              onClick={() => void finish(true)}
              disabled={saving}
              className={`${BTN_SECONDARY} py-3 rounded-xl`}
            >
              Pular personalização
            </button>
          </div>
        </form>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="text-xs text-[#94A3B8] hover:text-[#F8FAFC] self-center cursor-pointer"
        >
          Sair desta conta ({userEmail})
        </button>
      </div>

      <LegalModal kind={legalModal} onClose={() => setLegalModal(null)} />
    </div>
  );
}
