import { useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, Trash2 } from 'lucide-react';
import type { AlimentoItem, PesoCorporal, Refeicao, RefeicaoTipo } from '../../types';
import { LIMITS, REFEICAO_TIPOS, sanitizeOptStr, sanitizeStr } from '../../types';
import { br, dia, iso, sum } from '../../lib/date';
import { ConfirmDeleteButton } from '../ConfirmDeleteButton';
import {
  BTN_LINK,
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
} from '../uiStyles';

interface AlimentacaoViewProps {
  refeicoes: Refeicao[];
  pesos: PesoCorporal[];
  onSaveRefeicao: (
    payload: Omit<Refeicao, 'id' | 'ownerId'>,
    editId?: string
  ) => Promise<void>;
  onDeleteRefeicao: (id: string) => Promise<void>;
  onSavePeso: (payload: Omit<PesoCorporal, 'id' | 'ownerId'>) => Promise<void>;
  onDeletePeso: (id: string) => Promise<void>;
  onNotify: (text: string, ok?: boolean) => void;
}

const EMPTY_ITEM: AlimentoItem = {
  nome: '',
  gramas: 0,
  kcal: null,
  prot: null,
  carb: null,
  gord: null,
};

function parseOptNum(raw: string, max: number): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0 || n > max) return null;
  return Math.round(n * 100) / 100;
}

function nowTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function AlimentacaoView({
  refeicoes,
  pesos,
  onSaveRefeicao,
  onDeleteRefeicao,
  onSavePeso,
  onDeletePeso,
  onNotify,
}: AlimentacaoViewProps) {
  const [selectedDay, setSelectedDay] = useState(iso());
  const [editId, setEditId] = useState<string | null>(null);
  const [tipo, setTipo] = useState<RefeicaoTipo>('almoço');
  const [data, setData] = useState(iso());
  const [hor, setHor] = useState(nowTime());
  const [obs, setObs] = useState('');
  const [itens, setItens] = useState<Array<{ nome: string; gramas: string; kcal: string; prot: string; carb: string; gord: string }>>([
    { nome: '', gramas: '', kcal: '', prot: '', carb: '', gord: '' },
  ]);
  const [delRefId, setDelRefId] = useState<string | null>(null);

  // Peso corporal
  const [pesoData, setPesoData] = useState(iso());
  const [pesoKg, setPesoKg] = useState('');
  const [pesoObs, setPesoObs] = useState('');
  const [delPesoId, setDelPesoId] = useState<string | null>(null);

  const refeicoesDia = refeicoes
    .filter((r) => r.data === selectedDay)
    .sort((a, b) => a.hor.localeCompare(b.hor));

  const totalGramasDia = sum(refeicoesDia, (r) => r.totalGramas);
  const hasMacrosDia = refeicoesDia.some((r) =>
    r.itens.some((i) => i.kcal !== null || i.prot !== null || i.carb !== null || i.gord !== null)
  );
  const totalKcalDia = sum(refeicoesDia, (r) => sum(r.itens, (i) => i.kcal ?? 0));
  const totalProtDia = sum(refeicoesDia, (r) => sum(r.itens, (i) => i.prot ?? 0));
  const totalCarbDia = sum(refeicoesDia, (r) => sum(r.itens, (i) => i.carb ?? 0));
  const totalGordDia = sum(refeicoesDia, (r) => sum(r.itens, (i) => i.gord ?? 0));

  // Weekly chart (last 7 days)
  const weeklyData = Array.from({ length: 7 }, (_, i) => {
    const d = dia(i - 6);
    const list = refeicoes.filter((r) => r.data === d);
    return {
      label: `${d.slice(8, 10)}/${d.slice(5, 7)}`,
      gramas: Math.round(sum(list, (r) => r.totalGramas)),
    };
  });

  // Weight chart sorted ascending
  const pesosSorted = [...pesos].sort((a, b) => a.data.localeCompare(b.data));
  const weightChartData = pesosSorted.slice(-30).map((p) => ({
    label: `${p.data.slice(8, 10)}/${p.data.slice(5, 7)}`,
    kg: p.kg,
  }));

  function resetForm() {
    setEditId(null);
    setTipo('almoço');
    setData(selectedDay);
    setHor(nowTime());
    setObs('');
    setItens([{ nome: '', gramas: '', kcal: '', prot: '', carb: '', gord: '' }]);
  }

  function startEdit(r: Refeicao) {
    setEditId(r.id);
    setTipo(r.tipo);
    setData(r.data);
    setHor(r.hor);
    setObs(r.obs ?? '');
    setItens(
      r.itens.length > 0
        ? r.itens.map((i) => ({
            nome: i.nome,
            gramas: String(i.gramas),
            kcal: i.kcal !== null ? String(i.kcal) : '',
            prot: i.prot !== null ? String(i.prot) : '',
            carb: i.carb !== null ? String(i.carb) : '',
            gord: i.gord !== null ? String(i.gord) : '',
          }))
        : [{ nome: '', gramas: '', kcal: '', prot: '', carb: '', gord: '' }]
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function addItemRow() {
    if (itens.length >= LIMITS.itensRefeicaoMax) {
      onNotify('Limite de 40 alimentos por refeição.');
      return;
    }
    setItens((prev) => [...prev, { nome: '', gramas: '', kcal: '', prot: '', carb: '', gord: '' }]);
  }

  function removeItemRow(idx: number) {
    if (itens.length <= 1) return;
    setItens((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateItemRow(idx: number, field: keyof typeof itens[number], value: string) {
    setItens((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
  }

  async function handleSubmitRefeicao(e: FormEvent) {
    e.preventDefault();
    const cleanedItens: AlimentoItem[] = [];
    for (const row of itens) {
      const cleanNome = sanitizeStr(row.nome, LIMITS.alimentoMax);
      const gramasNum = Number(row.gramas);
      if (!cleanNome || !Number.isFinite(gramasNum) || gramasNum <= 0 || gramasNum > 10000) {
        onNotify('Informe o nome e o peso em gramas válido para cada alimento.');
        return;
      }
      cleanedItens.push({
        ...EMPTY_ITEM,
        nome: cleanNome,
        gramas: Math.round(gramasNum * 100) / 100,
        kcal: parseOptNum(row.kcal, 20000),
        prot: parseOptNum(row.prot, 2000),
        carb: parseOptNum(row.carb, 2000),
        gord: parseOptNum(row.gord, 2000),
      });
    }
    if (cleanedItens.length === 0) {
      onNotify('Adicione pelo menos um alimento.');
      return;
    }
    const totalGramas = Math.round(sum(cleanedItens, (i) => i.gramas) * 100) / 100;
    await onSaveRefeicao(
      {
        tipo,
        data,
        hor,
        itens: cleanedItens,
        totalGramas,
        obs: sanitizeOptStr(obs, LIMITS.obsMax),
      },
      editId ?? undefined
    );
    setSelectedDay(data);
    resetForm();
  }

  async function handleSubmitPeso(e: FormEvent) {
    e.preventDefault();
    const kg = Number(pesoKg);
    if (!Number.isFinite(kg) || kg < 1 || kg > 500) {
      onNotify('Informe um peso válido em kg.');
      return;
    }
    await onSavePeso({
      data: pesoData,
      kg: Math.round(kg * 100) / 100,
      obs: sanitizeOptStr(pesoObs, 200),
    });
    setPesoKg('');
    setPesoObs('');
  }

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Alimentação</h1>
          <p className="text-sm text-[#94A3B8]">
            Registre refeições em gramas. Calorias e macros são opcionais e preenchidos manualmente por você.
          </p>
        </div>
        <label className={`${LABEL_CLS} w-44`}>
          Dia consultado
          <input
            type="date"
            value={selectedDay}
            onChange={(e) => setSelectedDay(e.target.value || iso())}
            className={INPUT_CLS}
          />
        </label>
      </header>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <section className={CARD_CLS}>
          <h2 className="text-xs font-medium text-[#94A3B8]">Total no dia ({br(selectedDay)})</h2>
          <strong className="font-mono text-2xl font-bold text-[#F8FAFC] tabular-nums">
            {Math.round(totalGramasDia)} g
          </strong>
          <p className="text-xs text-[#94A3B8]">
            {refeicoesDia.length} {refeicoesDia.length === 1 ? 'refeição' : 'refeições'}
          </p>
        </section>
        <section className={CARD_CLS}>
          <h2 className="text-xs font-medium text-[#94A3B8]">Calorias informadas</h2>
          <strong className="font-mono text-2xl font-bold text-[#F8FAFC] tabular-nums">
            {hasMacrosDia && totalKcalDia > 0 ? `${Math.round(totalKcalDia)} kcal` : '—'}
          </strong>
          <p className="text-xs text-[#94A3B8]">Somente valores preenchidos manualmente</p>
        </section>
        <section className={CARD_CLS}>
          <h2 className="text-xs font-medium text-[#94A3B8]">Macros informados (g)</h2>
          <p className="font-mono text-sm text-[#E2E8F0] tabular-nums">
            P: {totalProtDia > 0 ? `${totalProtDia.toFixed(1)}g` : '—'} · C:{' '}
            {totalCarbDia > 0 ? `${totalCarbDia.toFixed(1)}g` : '—'} · G:{' '}
            {totalGordDia > 0 ? `${totalGordDia.toFixed(1)}g` : '—'}
          </p>
          <p className="text-xs text-[#94A3B8]">Não calculamos valores automáticos</p>
        </section>
        <section className={CARD_CLS}>
          <h2 className="text-xs font-medium text-[#94A3B8]">Último peso registrado</h2>
          <strong className="font-mono text-2xl font-bold text-[#F8FAFC] tabular-nums">
            {pesosSorted.length > 0 ? `${pesosSorted[pesosSorted.length - 1].kg.toFixed(1)} kg` : '—'}
          </strong>
          <p className="text-xs text-[#94A3B8]">
            {pesosSorted.length > 0
              ? br(pesosSorted[pesosSorted.length - 1].data)
              : 'Nenhum registro ainda'}
          </p>
        </section>
      </div>

      {/* Add / Edit Meal */}
      <section className={CARD_CLS}>
        <h2 className="text-base font-semibold text-[#F8FAFC]">
          {editId ? 'Editar refeição' : 'Registrar refeição'}
        </h2>
        <form onSubmit={handleSubmitRefeicao} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 items-end">
            <label className={LABEL_CLS}>
              Refeição
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as RefeicaoTipo)}
                className={`${INPUT_CLS} capitalize`}
              >
                {REFEICAO_TIPOS.map((t) => (
                  <option key={t} value={t} className="capitalize">
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className={LABEL_CLS}>
              Data
              <input
                type="date"
                required
                value={data}
                onChange={(e) => setData(e.target.value)}
                className={INPUT_CLS}
              />
            </label>
            <label className={LABEL_CLS}>
              Horário
              <input
                type="time"
                required
                value={hor}
                onChange={(e) => setHor(e.target.value)}
                className={INPUT_CLS}
              />
            </label>
            <label className={LABEL_CLS}>
              Observações (opcional)
              <input
                type="text"
                maxLength={LIMITS.obsMax}
                value={obs}
                onChange={(e) => setObs(e.target.value)}
                placeholder="Ex.: Pós-treino"
                className={INPUT_CLS}
              />
            </label>
          </div>

          <div className="border-t border-[#1E293B] pt-3 flex flex-col gap-2.5">
            <span className="text-xs font-semibold text-[#CBD5E1]">
              Alimentos (kcal, proteína, carboidrato e gordura são opcionais)
            </span>
            {itens.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end pb-2 border-b border-[#1E293B]/60 last:border-b-0"
              >
                <label className={`${LABEL_CLS} col-span-2 sm:col-span-3`}>
                  Alimento
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.alimentoMax}
                    value={row.nome}
                    onChange={(e) => updateItemRow(idx, 'nome', e.target.value)}
                    placeholder="Ex.: Arroz cozido"
                    className={INPUT_CLS}
                  />
                </label>
                <label className={`${LABEL_CLS} sm:col-span-2`}>
                  Gramas *
                  <input
                    type="number"
                    required
                    step="0.1"
                    min="0.1"
                    max="10000"
                    value={row.gramas}
                    onChange={(e) => updateItemRow(idx, 'gramas', e.target.value)}
                    placeholder="150"
                    className={`${INPUT_CLS} font-mono tabular-nums`}
                  />
                </label>
                <label className={`${LABEL_CLS} sm:col-span-2`}>
                  kcal
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="20000"
                    value={row.kcal}
                    onChange={(e) => updateItemRow(idx, 'kcal', e.target.value)}
                    placeholder="Opcional"
                    className={`${INPUT_CLS} font-mono tabular-nums`}
                  />
                </label>
                <label className={`${LABEL_CLS} sm:col-span-1`}>
                  Prot
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="2000"
                    value={row.prot}
                    onChange={(e) => updateItemRow(idx, 'prot', e.target.value)}
                    placeholder="g"
                    className={`${INPUT_CLS} font-mono tabular-nums`}
                  />
                </label>
                <label className={`${LABEL_CLS} sm:col-span-1`}>
                  Carb
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="2000"
                    value={row.carb}
                    onChange={(e) => updateItemRow(idx, 'carb', e.target.value)}
                    placeholder="g"
                    className={`${INPUT_CLS} font-mono tabular-nums`}
                  />
                </label>
                <label className={`${LABEL_CLS} sm:col-span-2`}>
                  Gord
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="2000"
                    value={row.gord}
                    onChange={(e) => updateItemRow(idx, 'gord', e.target.value)}
                    placeholder="g"
                    className={`${INPUT_CLS} font-mono tabular-nums`}
                  />
                </label>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={itens.length <= 1}
                    onClick={() => removeItemRow(idx)}
                    aria-label="Remover alimento"
                    className="p-2.5 rounded-lg text-[#94A3B8] hover:text-[#F87171] hover:bg-[#1E293B] disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button type="button" onClick={addItemRow} className={BTN_SECONDARY}>
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Adicionar alimento</span>
              </button>
              <button type="submit" className={BTN_PRIMARY}>
                {editId ? 'Salvar refeição' : 'Registrar refeição'}
              </button>
              {editId && (
                <button type="button" onClick={resetForm} className={BTN_LINK}>
                  Cancelar
                </button>
              )}
            </div>
          </div>
        </form>
      </section>

      {/* Meals of Selected Day + Weekly Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <section className={`${CARD_CLS} xl:col-span-7`}>
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            Refeições de {br(selectedDay)}
          </h2>
          {refeicoesDia.length === 0 ? (
            <p className="text-sm text-[#94A3B8]">
              Nenhuma refeição registrada neste dia.
            </p>
          ) : (
            <ul className="divide-y divide-[#1E293B]">
              {refeicoesDia.map((r) => (
                <li key={r.id} className="py-3 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-sm font-semibold text-[#F8FAFC] capitalize">
                        {r.tipo}
                      </span>
                      <span className="text-xs text-[#94A3B8] font-mono tabular-nums">
                        {' '}
                        · {r.hor} · {Math.round(r.totalGramas)} g
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" className={BTN_LINK} onClick={() => startEdit(r)}>
                        Editar
                      </button>
                      <ConfirmDeleteButton
                        isPending={delRefId === r.id}
                        onRequest={() => setDelRefId(r.id)}
                        onCancel={() => setDelRefId(null)}
                        onConfirm={async () => {
                          setDelRefId(null);
                          await onDeleteRefeicao(r.id);
                        }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 text-xs text-[#CBD5E1]">
                    {r.itens.map((it, i) => (
                      <p key={i} className="font-mono tabular-nums">
                        <span className="font-sans text-[#E2E8F0]">{it.nome}</span> — {it.gramas} g
                        {it.kcal !== null ? ` · ${it.kcal} kcal` : ''}
                        {it.prot !== null ? ` · P ${it.prot}g` : ''}
                        {it.carb !== null ? ` · C ${it.carb}g` : ''}
                        {it.gord !== null ? ` · G ${it.gord}g` : ''}
                      </p>
                    ))}
                  </div>
                  {r.obs && <p className="text-xs text-[#94A3B8]">{r.obs}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${CARD_CLS} xl:col-span-5`}>
          <h2 className="text-base font-semibold text-[#F8FAFC]">Resumo semanal (gramas)</h2>
          <div className="w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData}>
                <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" stroke="#94A3B8" fontSize={12} tickLine={false} />
                <YAxis stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #2A3750',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  formatter={(v) => [`${v} g`, 'Total']}
                />
                <Bar dataKey="gramas" fill="#38BDF8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Body Weight */}
      <section className={CARD_CLS}>
        <h2 className="text-base font-semibold text-[#F8FAFC]">Peso corporal (opcional)</h2>
        <form
          onSubmit={handleSubmitPeso}
          className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <label className={LABEL_CLS}>
            Data
            <input
              type="date"
              required
              value={pesoData}
              onChange={(e) => setPesoData(e.target.value)}
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Peso (kg)
            <input
              type="number"
              required
              step="0.1"
              min="1"
              max="500"
              value={pesoKg}
              onChange={(e) => setPesoKg(e.target.value)}
              placeholder="Ex.: 74.5"
              className={`${INPUT_CLS} font-mono tabular-nums`}
            />
          </label>
          <label className={LABEL_CLS}>
            Observação (opcional)
            <input
              type="text"
              maxLength={200}
              value={pesoObs}
              onChange={(e) => setPesoObs(e.target.value)}
              placeholder="Ex.: Em jejum"
              className={INPUT_CLS}
            />
          </label>
          <button type="submit" className={BTN_PRIMARY}>
            Registrar peso
          </button>
        </form>

        {weightChartData.length > 0 && (
          <div className="w-full h-56 border-t border-[#1E293B] pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weightChartData}>
                <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" stroke="#94A3B8" fontSize={12} tickLine={false} />
                <YAxis
                  stroke="#94A3B8"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  domain={['auto', 'auto']}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #2A3750',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  formatter={(v) => [`${v} kg`, 'Peso']}
                />
                <Line
                  type="monotone"
                  dataKey="kg"
                  stroke="#4ADE80"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#4ADE80' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {pesosSorted.length > 0 && (
          <ul className="divide-y divide-[#1E293B] border-t border-[#1E293B]">
            {[...pesosSorted]
              .reverse()
              .slice(0, 10)
              .map((p) => (
                <li key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <span className="font-mono text-[#F8FAFC] tabular-nums">
                      {p.kg.toFixed(1)} kg
                    </span>
                    <span className="text-xs text-[#94A3B8] font-mono tabular-nums">
                      {' '}
                      · {br(p.data)}
                    </span>
                    {p.obs && <span className="text-xs text-[#94A3B8]"> · {p.obs}</span>}
                  </div>
                  <ConfirmDeleteButton
                    isPending={delPesoId === p.id}
                    onRequest={() => setDelPesoId(p.id)}
                    onCancel={() => setDelPesoId(null)}
                    onConfirm={async () => {
                      setDelPesoId(null);
                      await onDeletePeso(p.id);
                    }}
                  />
                </li>
              ))}
          </ul>
        )}
      </section>
    </div>
  );
}
