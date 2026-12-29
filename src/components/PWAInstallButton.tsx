import { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BTN_SECONDARY } from './uiStyles';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`${BTN_SECONDARY} w-full text-xs py-2`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Instalar app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`${BTN_SECONDARY} w-full text-xs py-2`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Instalar no iPhone</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm bg-[#151E2E] border border-[#1E293B] rounded-xl p-6 flex flex-col gap-3">
              <h3 className="text-base font-semibold text-[#F8FAFC]">
                Instalar no iPhone ou iPad
              </h3>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                1. Toque no botão <strong className="text-[#F8FAFC]">Compartilhar</strong> na barra
                do Safari.
                <br />
                2. Role para baixo e toque em{' '}
                <strong className="text-[#F8FAFC]">Adicionar à Tela de Início</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className={BTN_SECONDARY}
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
