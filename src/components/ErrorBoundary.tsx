import { Component, type ErrorInfo, type ReactNode } from 'react';
import { BTN_PRIMARY } from './uiStyles';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    let msg = 'Ocorreu um erro inesperado ao exibir esta tela.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed.error?.includes('Missing or insufficient permissions')) {
        msg = 'Sem permissão para acessar estes dados. Verifique seu login e tente novamente.';
      } else if (parsed.error?.includes('Quota exceeded')) {
        msg = 'A cota diária do banco de dados foi atingida. Tente novamente após a renovação.';
      }
    } catch {
      if (error.message && error.message.length < 180) {
        msg = error.message;
      }
    }
    return { hasError: true, message: msg };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#090D16] text-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#151E2E] border border-[#1E293B] rounded-xl p-6 flex flex-col gap-4">
            <h1 className="text-xl font-semibold">Algo deu errado</h1>
            <p className="text-sm text-[#94A3B8] leading-relaxed">{this.state.message}</p>
            <div>
              <button
                type="button"
                className={BTN_PRIMARY}
                onClick={() => window.location.reload()}
              >
                Recarregar aplicativo
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
