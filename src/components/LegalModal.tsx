import { useEffect } from 'react';
import { X } from 'lucide-react';
import { TERMOS_VERSAO_ATUAL } from '../types';
import { BTN_SECONDARY } from './uiStyles';

interface LegalModalProps {
  kind: 'termos' | 'privacidade' | null;
  onClose: () => void;
}

export function LegalModal({ kind, onClose }: LegalModalProps) {
  useEffect(() => {
    if (!kind) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kind, onClose]);

  if (!kind) return null;

  const isTermos = kind === 'termos';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[85dvh] flex flex-col bg-[#151E2E] border border-[#1E293B] rounded-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[#1E293B]">
          <div>
            <h2 id="legal-modal-title" className="text-lg font-semibold text-[#F8FAFC]">
              {isTermos ? 'Termos de Uso' : 'Política de Privacidade (LGPD)'}
            </h2>
            <p className="text-xs text-[#94A3B8]">Versão {TERMOS_VERSAO_ATUAL}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex flex-col gap-4 text-sm text-[#CBD5E1] leading-relaxed">
          {isTermos ? (
            <>
              <p>
                O <strong className="text-[#F8FAFC]">MEU ANO</strong> é uma ferramenta pessoal de
                organização para finanças, hábitos, agenda, tarefas, metas, alimentação, água,
                leitura/mídia e acompanhamento laboral.
              </p>
              <section className="flex flex-col gap-1">
                <h3 className="font-semibold text-[#F8FAFC]">1. Sua conta e segurança</h3>
                <p className="text-[#94A3B8]">
                  O acesso é individual e vinculado à sua autenticação (Google, Apple ou e-mail).
                  Você é responsável por manter sua senha e sua frase-chave de saúde em sigilo.
                </p>
              </section>
              <section className="flex flex-col gap-1">
                <h3 className="font-semibold text-[#F8FAFC]">2. Conteúdo de saúde e IA</h3>
                <p className="text-[#94A3B8]">
                  O app não substitui diagnóstico, consulta ou prescrição médica. O Assistente
                  fornece apenas orientações gerais e pode cometer erros.
                </p>
              </section>
              <section className="flex flex-col gap-1">
                <h3 className="font-semibold text-[#F8FAFC]">3. Controle dos seus dados</h3>
                <p className="text-[#94A3B8]">
                  Você pode exportar seus registros ou excluir sua conta a qualquer momento em{' '}
                  <strong className="text-[#F8FAFC]">Configurações</strong>.
                </p>
              </section>
            </>
          ) : (
            <>
              <p>
                Levamos sua privacidade a sério. Em conformidade com a{' '}
                <strong className="text-[#F8FAFC]">LGPD</strong>, explicamos de forma simples o que
                guardamos e como você controla tudo:
              </p>
              <section className="flex flex-col gap-1">
                <h3 className="font-semibold text-[#F8FAFC]">1. Quais dados guardamos</h3>
                <p className="text-[#94A3B8]">
                  E-mail e nome da sua conta, além dos registros que você escolhe adicionar:
                  finanças, metas, tarefas, hábitos, agenda, alimentação, peso, água, livros/filmes/séries,
                  sessões de foco e conversas do assistente.
                </p>
              </section>
              <section className="flex flex-col gap-1">
                <h3 className="font-semibold text-[#F8FAFC]">2. Dados sensíveis de saúde</h3>
                <p className="text-[#94A3B8]">
                  Exames e laudos médicos são criptografados no seu próprio aparelho antes de ir para
                  a nuvem. Eles nunca são enviados ao Assistente de IA nem ficam em links públicos.
                </p>
              </section>
              <section className="flex flex-col gap-1">
                <h3 className="font-semibold text-[#F8FAFC]">3. Onde ficam e quem acessa</h3>
                <p className="text-[#94A3B8]">
                  Seus dados ficam armazenados no Google Firebase (Firestore) com regras estritas:
                  somente a sua conta autenticada pode ler ou alterar seus documentos. Nunca
                  guardamos senhas em texto puro nem vendemos dados.
                </p>
              </section>
              <section className="flex flex-col gap-1">
                <h3 className="font-semibold text-[#F8FAFC]">4. Seus direitos</h3>
                <p className="text-[#94A3B8]">
                  Em <strong className="text-[#F8FAFC]">Configurações</strong>, você pode{' '}
                  <strong className="text-[#F8FAFC]">Exportar meus dados</strong> em JSON, desconectar
                  outros aparelhos ou <strong className="text-[#F8FAFC]">Excluir minha conta</strong>{' '}
                  definitivamente.
                </p>
              </section>
            </>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#1E293B] flex justify-end">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
