import { useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RotateCcw } from 'lucide-react';
import type { AguaRegistro, Habito } from '../../types';
import { br, dia, iso, sum } from '../../lib/date';
import { ProgressBar } from '../ProgressBar';
import { ConfirmDeleteButton } from '../ConfirmDeleteButton';
import { BTN_PRIMARY, BTN_SECONDARY, CARD_CLS, INPUT_CLS, LABEL_CLS } from '../uiStyles';

interface AguaViewProps {
  registros: AguaRegistro[];
  metaMl: number;
  habitos: Habito[];
  onAddAgua: (ml: number, data?: string) => Promise<void>;
  onDeleteAgua: (id: string) => Promise<void>;
  onSaveMetaMl: (metaMl: number) => Promise<void>;
  onCreateWaterHabit: () => Promise<void>;
  onNotify: (text: string, ok?: boolean) => void;
}

export function AguaView({
  registros,
  metaMl,
  habitos,
  onAddAgua,
  onDeleteAgua,
  onSaveMetaMl,
  onCreateWaterHabit,
  onNotify,
}: AguaViewProps) {
  const [selectedDay, setSelectedDay] = useState(iso());
  const [customMl, setCustomMl] = useState('');
  const [metaInput, setMetaInput] = useState(String(metaMl));
  const [chartMode, setChartMode] = useState<'semanal' | 'mensal'>('semanal');
  const [delId, setDelId] = useState<string | null>(null);

  const dayLogs = registros
    .filter((r) => r.data === selectedDay)
    .sort((a, b) => b.hor.localeCompare(a.hor));
  const totalDayMl = sum(dayLogs, (r) => r.ml);
  const pct = metaMl > 0 ? (totalDayMl / metaMl) * 100 : 0;

  const hasWaterHabit = habitos.some((h) => h.nome.toLowerCase().includes('água') || h.nome.toLowerCase().includes('agua'));

  const chartDays = chartMode === 'semanal' ? 7 : 30;
  const chartData = Array.from({ length: chartDays }, (_, i) => {
    const d = dia(i - (chartDays - 1));
    const total = sum(
      registros.filter((r) => r.data === d),
      (r) => r.ml
    );
    return {
      label: chartMode === 'semanal' ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : d.slice(8, 10),
      ml: total,
    };
  });

  async function handleCustomSubmit(e: FormEvent) {
    e.preventDefault();
    const n = Math.round(Number(customMl));
    if (!Number.isFinite(n) || n < 1 || n > 10000) {
      onNotify('Informe um volume entre 1 ml e 10.000 ml.');
      return;
    }
    await onAddAgua(n, selectedDay);
    setCustomMl('');
  }

  async function handleSaveMeta(e: FormEvent) {
    e.preventDefault();
    const n = Math.round(Number(metaInput));
    if (!Number.isFinite(n) || n < 250 || n > 15000) {
      onNotify('A meta diária deve estar entre 250 ml e 15.000 ml.');
      return;
    }
    await onSaveMetaMl(n);
  }

  async function handleUndoLast() {
    if (dayLogs.length === 0) return;
    await onDeleteAgua(dayLogs[0].id);
  }

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Quantidade de água</h1>
          <p className="text-sm text-[#94A3B8]">
            Acompanhe sua hidratação diária. Ao bater a meta, o hábito &ldquo;Beber água&rdquo; é concluído automaticamente.
          </p>
        </div>
        <label className={`${LABEL_CLS} w-44`}>
          Dia
          <input
            type="date"
            value={selectedDay}
            onChange={(e) => setSelectedDay(e.target.value || iso())}
            className={INPUT_CLS}
          />
        </label>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className={`${CARD_CLS} lg:col-span-7`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-[#94A3B8]">Consumo em {br(selectedDay)}</h2>
              <strong className="font-mono text-4xl font-bold text-[#F8FAFC] tabular-nums">
                {totalDayMl} ml
              </strong>
              <span className="text-sm text-[#94A3B8] font-mono tabular-nums">
                {' '}
                / {metaMl} ml
              </span>
            </div>
            <button
              type="button"
              disabled={dayLogs.length === 0}
              onClick={() => void handleUndoLast()}
              className={BTN_SECONDARY}
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Desfazer último</span>
            </button>
          </div>

          <ProgressBar
            label={totalDayMl >= metaMl ? 'Meta diária atingida' : `Faltam ${metaMl - totalDayMl} ml`}
            percent={pct}
            colorClass={totalDayMl >= metaMl ? 'bg-[#16A34A]' : 'bg-[#38BDF8]'}
          />

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {[200, 300, 500].map((vol) => (
              <button
                key={vol}
                type="button"
                onClick={() => void onAddAgua(vol, selectedDay)}
                className={`${BTN_PRIMARY} font-mono tabular-nums`}
              >
                + {vol} ml
              </button>
            ))}
          </div>

          <form
            onSubmit={handleCustomSubmit}
            className="flex flex-wrap items-end gap-2 border-t border-[#1E293B] pt-4"
          >
            <label className={`${LABEL_CLS} w-44`}>
              Valor personalizado (ml)
              <input
                type="number"
                required
                min="1"
                max="10000"
                value={customMl}
                onChange={(e) => setCustomMl(e.target.value)}
                placeholder="Ex.: 750"
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
            </label>
            <button type="submit" className={BTN_SECONDARY}>
              Somar
            </button>
          </form>

          {!hasWaterHabit && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1E293B] pt-3 text-xs text-[#94A3B8]">
              <span>Ainda não existe um hábito &ldquo;Beber água&rdquo; na sua lista.</span>
              <button
                type="button"
                onClick={() => void onCreateWaterHabit()}
                className={BTN_SECONDARY}
              >
                Criar hábito automático
              </button>
            </div>
          )}
        </section>

        <section className={`${CARD_CLS} lg:col-span-5`}>
          <h2 className="text-base font-semibold text-[#F8FAFC]">Meta diária</h2>
          <form onSubmit={handleSaveMeta} className="flex flex-wrap items-end gap-2">
            <label className={`${LABEL_CLS} flex-1 min-w-[140px]`}>
              Meta (ml)
              <input
                type="number"
                required
                min="250"
                max="15000"
                step="50"
                value={metaInput}
                onChange={(e) => setMetaInput(e.target.value)}
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
            </label>
            <button type="submit" className={BTN_PRIMARY}>
              Salvar meta
            </button>
          </form>
          <p className="text-xs text-[#94A3B8]">
            Sugestão inicial: 2000 ml (2 litros). Ajuste conforme sua necessidade.
          </p>

          <div className="border-t border-[#1E293B] pt-3 flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              Registros do dia ({dayLogs.length})
            </h3>
            {dayLogs.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">Nenhum registro neste dia.</p>
            ) : (
              <ul className="divide-y divide-[#1E293B] max-h-56 overflow-y-auto">
                {dayLogs.map((r) => (
                  <li key={r.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                    <span className="font-mono text-[#E2E8F0] tabular-nums">
                      {r.hor} · +{r.ml} ml
                    </span>
                    <ConfirmDeleteButton
                      isPending={delId === r.id}
                      onRequest={() => setDelId(r.id)}
                      onCancel={() => setDelId(null)}
                      onConfirm={async () => {
                        setDelId(null);
                        await onDeleteAgua(r.id);
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Weekly / Monthly Chart */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            Histórico {chartMode === 'semanal' ? 'semanal (7 dias)' : 'mensal (30 dias)'}
          </h2>
          <div className="flex items-center gap-1 p-1 bg-[#111827] border border-[#1E293B] rounded-lg">
            {(['semanal', 'mensal'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setChartMode(m)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize cursor-pointer ${
                  chartMode === m
                    ? 'bg-[#2563EB] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
        <div className="w-full h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} tickLine={false} />
              <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0F172A',
                  border: '1px solid #2A3750',
                  borderRadius: '8px',
                  color: '#F8FAFC',
                  fontSize: '12px',
                }}
                formatter={(v) => [`${v} ml`, 'Água']}
              />
              <ReferenceLine y={metaMl} stroke="#16A34A" strokeDasharray="4 4" />
              <Bar dataKey="ml" fill="#38BDF8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
