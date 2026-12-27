import { useState } from 'react';
import type { AppDataState } from '../../types';
import { brl, dia, sum } from '../../lib/date';
import { ProgressBar } from '../ProgressBar';
import { CARD_CLS, INPUT_CLS, LABEL_CLS } from '../uiStyles';

interface EstatisticasViewProps {
  data: AppDataState;
}

interface MetricBlock {
  title: string;
  atual: number;
  anterior: number;
  format: (v: number) => string;
  colorClass: string;
}

export function EstatisticasView({ data }: EstatisticasViewProps) {
  const [periodo, setPeriodo] = useState<7 | 30>(7);

  const inRange = <T extends { data: string }>(list: T[], startOffset: number, endOffset: number) => {
    const start = dia(startOffset);
    const end = dia(endOffset);
    return list.filter((item) => item.data >= start && item.data <= end);
  };

  const habitEvents = data.hab.flatMap((h) => (h.feitos || []).map((d) => ({ data: d })));
  const tarefasDone = data.tar.filter((t) => t.status === 'concluída');

  const blocks: MetricBlock[] = [
    {
      title: 'Tarefas concluídas (por vencimento)',
      atual: inRange(tarefasDone, 1 - periodo, 0).length,
      anterior: inRange(tarefasDone, 1 - 2 * periodo, -periodo).length,
      format: (v) => `${v}`,
      colorClass: 'bg-[#38BDF8]',
    },
    {
      title: 'Hábitos realizados',
      atual: inRange(habitEvents, 1 - periodo, 0).length,
      anterior: inRange(habitEvents, 1 - 2 * periodo, -periodo).length,
      format: (v) => `${v}`,
      colorClass: 'bg-[#16A34A]',
    },
    {
      title: 'Minutos de foco',
      atual: sum(inRange(data.sess, 1 - periodo, 0), (s) => s.min),
      anterior: sum(inRange(data.sess, 1 - 2 * periodo, -periodo), (s) => s.min),
      format: (v) => `${v} min`,
      colorClass: 'bg-[#2563EB]',
    },
    {
      title: 'Resultado financeiro',
      atual: sum(inRange(data.lanc, 1 - periodo, 0), (x) =>
        x.tipo === 'receita' ? x.valor : -x.valor
      ),
      anterior: sum(inRange(data.lanc, 1 - 2 * periodo, -periodo), (x) =>
        x.tipo === 'receita' ? x.valor : -x.valor
      ),
      format: brl,
      colorClass: 'bg-[#38BDF8]',
    },
  ];

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Estatísticas</h1>
          <p className="text-sm text-[#94A3B8]">
            Comparação entre o período atual e o período imediatamente anterior.
          </p>
        </div>
        <label className={`${LABEL_CLS} w-40`}>
          Período
          <select
            value={periodo}
            onChange={(e) => setPeriodo(Number(e.target.value) === 30 ? 30 : 7)}
            className={INPUT_CLS}
          >
            <option value={7}>Últimos 7 dias</option>
            <option value={30}>Últimos 30 dias</option>
          </select>
        </label>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {blocks.map((block) => {
          const max = Math.max(Math.abs(block.atual), Math.abs(block.anterior)) || 1;
          const isFinance = block.title === 'Resultado financeiro';
          const atualColor = isFinance && block.atual < 0 ? 'bg-[#EF4444]' : block.colorClass;
          const antColor = isFinance && block.anterior < 0 ? 'bg-[#EF4444]/60' : 'bg-[#475569]';
          return (
            <section key={block.title} className={CARD_CLS}>
              <h2 className="text-base font-semibold text-[#F8FAFC]">{block.title}</h2>
              <div className="flex flex-col gap-3">
                <ProgressBar
                  label={`Atual (${periodo} dias)`}
                  percent={(Math.abs(block.atual) / max) * 100}
                  valueText={block.format(block.atual)}
                  colorClass={atualColor}
                />
                <ProgressBar
                  label={`Anterior (${periodo} dias)`}
                  percent={(Math.abs(block.anterior) / max) * 100}
                  valueText={block.format(block.anterior)}
                  colorClass={antColor}
                />
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
