import type { SessaoFoco } from '../../types';
import { LIMITS } from '../../types';
import { br, fmtTimer, sum } from '../../lib/date';
import { BTN_PRIMARY, BTN_SECONDARY, CARD_CLS, INPUT_CLS, LABEL_CLS } from '../uiStyles';

interface PomodoroViewProps {
  mode: 0 | 1 | 2;
  remainingSec: number;
  running: boolean;
  config: [number, number, number];
  sessoes: SessaoFoco[];
  onToggleRun: () => void;
  onReset: () => void;
  onSelectMode: (mode: 0 | 1 | 2) => void;
  onChangeConfig: (index: 0 | 1 | 2, minutes: number) => void;
}

const MODE_LABELS = ['Foco', 'Pausa curta', 'Pausa longa'] as const;

export function PomodoroView({
  mode,
  remainingSec,
  running,
  config,
  sessoes,
  onToggleRun,
  onReset,
  onSelectMode,
  onChangeConfig,
}: PomodoroViewProps) {
  const totalMin = sum(sessoes, (s) => s.min);
  const recentes = [...sessoes]
    .sort((a, b) => b.data.localeCompare(a.data))
    .slice(0, 10);

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Pomodoro</h1>
        <p className="text-sm text-[#94A3B8]">
          Sessões de foco salvas automaticamente no seu histórico na nuvem.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className={`${CARD_CLS} lg:col-span-7 items-center text-center py-8 md:py-10`}>
          <div
            role="group"
            aria-label="Modo do timer"
            className="flex items-center gap-1 p-1 bg-[#111827] border border-[#1E293B] rounded-lg"
          >
            {MODE_LABELS.map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => onSelectMode(idx as 0 | 1 | 2)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  mode === idx
                    ? 'bg-[#2563EB] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <strong
            aria-live="polite"
            className="font-mono text-6xl md:text-7xl font-bold tracking-tight text-[#F8FAFC] tabular-nums my-4"
          >
            {fmtTimer(remainingSec)}
          </strong>

          <div className="flex items-center justify-center gap-3">
            <button type="button" onClick={onToggleRun} className={`${BTN_PRIMARY} px-8 py-3`}>
              {running ? 'Pausar' : 'Iniciar'}
            </button>
            <button type="button" onClick={onReset} className={BTN_SECONDARY}>
              Reiniciar
            </button>
          </div>

          <div className="w-full max-w-md grid grid-cols-3 gap-3 border-t border-[#1E293B] pt-6 mt-4 text-left">
            {(['Foco', 'Curta', 'Longa'] as const).map((label, idx) => (
              <label key={label} className={LABEL_CLS}>
                {label} (min)
                <input
                  type="number"
                  min={LIMITS.pomoMin}
                  max={LIMITS.pomoMax}
                  value={config[idx]}
                  onChange={(e) => {
                    const next = Math.max(
                      LIMITS.pomoMin,
                      Math.min(LIMITS.pomoMax, Math.round(Number(e.target.value)) || 1)
                    );
                    onChangeConfig(idx as 0 | 1 | 2, next);
                  }}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </label>
            ))}
          </div>
        </section>

        <section className={`${CARD_CLS} lg:col-span-5`}>
          <h2 className="text-base font-semibold text-[#F8FAFC]">Histórico de foco</h2>
          <div className="flex items-baseline justify-between border-b border-[#1E293B] pb-3">
            <span className="text-sm text-[#94A3B8]">Total registrado</span>
            <span className="font-mono text-lg font-bold text-[#F8FAFC] tabular-nums">
              {totalMin} min
            </span>
          </div>
          <p className="text-xs text-[#94A3B8]">
            {sessoes.length} {sessoes.length === 1 ? 'sessão concluída' : 'sessões concluídas'}
          </p>
          {recentes.length === 0 ? (
            <p className="text-sm text-[#94A3B8] pt-2">
              Conclua sua primeira sessão de foco para ver o registro aqui.
            </p>
          ) : (
            <ul className="divide-y divide-[#1E293B]">
              {recentes.map((s) => (
                <li key={s.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="font-mono text-[#CBD5E1] tabular-nums">{br(s.data)}</span>
                  <span className="font-mono font-semibold text-[#38BDF8] tabular-nums">
                    {s.min} min
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
