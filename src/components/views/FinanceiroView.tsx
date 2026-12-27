import { useState, type FormEvent } from 'react';
import type { Lancamento, MetaFinanceira } from '../../types';
import { LIMITS, sanitizeOptStr, sanitizeStr } from '../../types';
import { br, brl, diasRestantes, iso, sum, totalMetaFinanceira } from '../../lib/date';
import { ProgressBar } from '../ProgressBar';
import { ConfirmDeleteButton } from '../ConfirmDeleteButton';
import {
  BTN_LINK,
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
} from '../uiStyles';

interface FinanceiroViewProps {
  lancamentos: Lancamento[];
  metasFinanceiras: MetaFinanceira[];
  onSaveLanc: (payload: Omit<Lancamento, 'id' | 'ownerId'>, editId?: string) => Promise<void>;
  onDeleteLanc: (id: string) => Promise<void>;
  onSaveMetaf: (
    payload: Pick<MetaFinanceira, 'nome' | 'alvo' | 'ini' | 'prazo' | 'obs'>,
    editId?: string
  ) => Promise<void>;
  onMoveMetaf: (meta: MetaFinanceira, delta: number) => Promise<void>;
  onDeleteMetaf: (id: string) => Promise<void>;
  onNotify: (text: string, ok?: boolean) => void;
}

export function FinanceiroView({
  lancamentos,
  metasFinanceiras,
  onSaveLanc,
  onDeleteLanc,
  onSaveMetaf,
  onMoveMetaf,
  onDeleteMetaf,
  onNotify,
}: FinanceiroViewProps) {
  const [mes, setMes] = useState(iso().slice(0, 7));

  // Lançamento form state
  const [editLancId, setEditLancId] = useState<string | null>(null);
  const [lTipo, setLTipo] = useState<'despesa' | 'receita'>('despesa');
  const [lDesc, setLDesc] = useState('');
  const [lCat, setLCat] = useState('');
  const [lValor, setLValor] = useState('');
  const [lData, setLData] = useState(iso());
  const [delLancId, setDelLancId] = useState<string | null>(null);

  // Meta financeira form state
  const [editMetafId, setEditMetafId] = useState<string | null>(null);
  const [mNome, setMNome] = useState('');
  const [mAlvo, setMAlvo] = useState('');
  const [mIni, setMIni] = useState(iso());
  const [mPrazo, setMPrazo] = useState(iso());
  const [mObs, setMObs] = useState('');
  const [delMetafId, setDelMetafId] = useState<string | null>(null);
  const [movValues, setMovValues] = useState<Record<string, string>>({});

  const mesLanc = lancamentos
    .filter((x) => x.data.startsWith(mes))
    .sort((a, b) => b.data.localeCompare(a.data));
  const receitas = sum(
    mesLanc.filter((x) => x.tipo === 'receita'),
    (x) => x.valor
  );
  const despesas = sum(
    mesLanc.filter((x) => x.tipo === 'despesa'),
    (x) => x.valor
  );
  const maxRD = Math.max(receitas, despesas) || 1;
  const categorias = [...new Set(mesLanc.filter((x) => x.tipo === 'despesa').map((x) => x.cat))];

  function resetLancForm() {
    setEditLancId(null);
    setLTipo('despesa');
    setLDesc('');
    setLCat('');
    setLValor('');
    setLData(iso());
  }

  function startEditLanc(item: Lancamento) {
    setEditLancId(item.id);
    setLTipo(item.tipo);
    setLDesc(item.desc);
    setLCat(item.cat);
    setLValor(String(item.valor));
    setLData(item.data);
  }

  async function handleLancSubmit(e: FormEvent) {
    e.preventDefault();
    const valorNum = Number(lValor);
    if (!Number.isFinite(valorNum) || valorNum < 0 || valorNum > LIMITS.valorMax) {
      onNotify('Informe um valor válido.');
      return;
    }
    const desc = sanitizeStr(lDesc, LIMITS.descMax);
    const cat = sanitizeStr(lCat, LIMITS.catMax);
    if (!desc || !cat) {
      onNotify('Preencha descrição e categoria.');
      return;
    }
    await onSaveLanc(
      { tipo: lTipo, desc, cat, valor: valorNum, data: lData },
      editLancId ?? undefined
    );
    resetLancForm();
  }

  function resetMetafForm() {
    setEditMetafId(null);
    setMNome('');
    setMAlvo('');
    setMIni(iso());
    setMPrazo(iso());
    setMObs('');
  }

  function startEditMetaf(item: MetaFinanceira) {
    setEditMetafId(item.id);
    setMNome(item.nome);
    setMAlvo(String(item.alvo));
    setMIni(item.ini);
    setMPrazo(item.prazo);
    setMObs(item.obs ?? '');
  }

  async function handleMetafSubmit(e: FormEvent) {
    e.preventDefault();
    const alvoNum = Number(mAlvo);
    if (!Number.isFinite(alvoNum) || alvoNum <= 0 || alvoNum > LIMITS.valorMax) {
      onNotify('Informe um valor desejado maior que zero.');
      return;
    }
    if (mPrazo < mIni) {
      onNotify('O prazo não pode ser antes da data de início.');
      return;
    }
    const nome = sanitizeStr(mNome, LIMITS.nomeMax);
    if (!nome) {
      onNotify('Informe o nome da meta.');
      return;
    }
    await onSaveMetaf(
      {
        nome,
        alvo: alvoNum,
        ini: mIni,
        prazo: mPrazo,
        obs: sanitizeOptStr(mObs, LIMITS.obsMax),
      },
      editMetafId ?? undefined
    );
    resetMetafForm();
  }

  async function handleMove(meta: MetaFinanceira, sign: 1 | -1) {
    const raw = movValues[meta.id] ?? '';
    const v = Number(raw);
    if (!Number.isFinite(v) || v <= 0) {
      onNotify('Informe um valor positivo para movimentar.');
      return;
    }
    const delta = v * sign;
    const atual = totalMetaFinanceira(meta);
    if (delta < 0 && -delta > atual) {
      onNotify('Retirada maior que o valor acumulado.');
      return;
    }
    if ((meta.movs || []).length >= LIMITS.movsMax) {
      onNotify('Limite de 200 movimentações atingido nesta meta.');
      return;
    }
    await onMoveMetaf(meta, delta);
    setMovValues((prev) => ({ ...prev, [meta.id]: '' }));
  }

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Financeiro</h1>
          <p className="text-sm text-[#94A3B8]">
            Controle de receitas, despesas e metas de economia.
          </p>
        </div>
        <label className={`${LABEL_CLS} w-44`}>
          Mês do relatório
          <input
            type="month"
            value={mes}
            onChange={(e) => setMes(e.target.value || mes)}
            className={INPUT_CLS}
          />
        </label>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Relatório Mensal */}
        <section className={`${CARD_CLS} xl:col-span-5`}>
          <h2 className="text-base font-semibold text-[#F8FAFC]">Relatório mensal</h2>
          <div className="flex flex-col gap-3">
            <ProgressBar
              label="Receitas"
              percent={(receitas / maxRD) * 100}
              valueText={brl(receitas)}
              colorClass="bg-[#16A34A]"
            />
            <ProgressBar
              label="Despesas"
              percent={(despesas / maxRD) * 100}
              valueText={brl(despesas)}
              colorClass="bg-[#EF4444]"
            />
          </div>
          <div className="flex items-baseline justify-between border-t border-[#1E293B] pt-3 text-sm">
            <span className="text-[#94A3B8]">Resultado do mês</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                receitas - despesas >= 0 ? 'text-[#4ADE80]' : 'text-[#F87171]'
              }`}
            >
              {brl(receitas - despesas)}
            </span>
          </div>
          {categorias.length > 0 && (
            <div className="flex flex-col gap-3 border-t border-[#1E293B] pt-3">
              <h3 className="text-xs font-semibold text-[#94A3B8]">Despesas por categoria</h3>
              {categorias.map((c) => {
                const v = sum(
                  mesLanc.filter((x) => x.tipo === 'despesa' && x.cat === c),
                  (x) => x.valor
                );
                return (
                  <ProgressBar
                    key={c}
                    label={c}
                    percent={despesas > 0 ? (v / despesas) * 100 : 0}
                    valueText={brl(v)}
                    colorClass="bg-[#38BDF8]"
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* Lançamentos */}
        <section className={`${CARD_CLS} xl:col-span-7`}>
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            {editLancId ? 'Editar lançamento' : 'Novo lançamento'}
          </h2>
          <form
            onSubmit={handleLancSubmit}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end"
          >
            <label className={LABEL_CLS}>
              Tipo
              <select
                value={lTipo}
                onChange={(e) => setLTipo(e.target.value as 'despesa' | 'receita')}
                className={INPUT_CLS}
              >
                <option value="despesa">Despesa</option>
                <option value="receita">Receita</option>
              </select>
            </label>
            <label className={LABEL_CLS}>
              Descrição
              <input
                type="text"
                required
                maxLength={LIMITS.descMax}
                value={lDesc}
                onChange={(e) => setLDesc(e.target.value)}
                placeholder="Ex.: Supermercado"
                className={INPUT_CLS}
              />
            </label>
            <label className={LABEL_CLS}>
              Categoria
              <input
                type="text"
                required
                maxLength={LIMITS.catMax}
                value={lCat}
                onChange={(e) => setLCat(e.target.value)}
                placeholder="Ex.: Alimentação"
                className={INPUT_CLS}
              />
            </label>
            <label className={LABEL_CLS}>
              Valor (R$)
              <input
                type="number"
                required
                step="0.01"
                min="0"
                max={LIMITS.valorMax}
                value={lValor}
                onChange={(e) => setLValor(e.target.value)}
                placeholder="0,00"
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
            </label>
            <label className={LABEL_CLS}>
              Data
              <input
                type="date"
                required
                value={lData}
                onChange={(e) => setLData(e.target.value)}
                className={INPUT_CLS}
              />
            </label>
            <div className="flex items-center gap-2">
              <button type="submit" className={`${BTN_PRIMARY} flex-1`}>
                {editLancId ? 'Salvar' : 'Adicionar'}
              </button>
              {editLancId && (
                <button type="button" onClick={resetLancForm} className={BTN_LINK}>
                  Cancelar
                </button>
              )}
            </div>
          </form>

          {mesLanc.length === 0 ? (
            <p className="text-sm text-[#94A3B8] border-t border-[#1E293B] pt-4">
              Nenhum lançamento neste mês. Use o formulário acima para registrar.
            </p>
          ) : (
            <ul className="divide-y divide-[#1E293B] border-t border-[#1E293B]">
              {mesLanc.map((item) => (
                <li
                  key={item.id}
                  className="py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#F8FAFC] truncate">{item.desc}</p>
                    <p className="text-xs text-[#94A3B8] mt-0.5">
                      <span>{item.tipo === 'receita' ? 'Receita' : 'Despesa'}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{item.cat}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">{br(item.data)}</span>
                    </p>
                  </div>
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                      item.tipo === 'receita' ? 'text-[#4ADE80]' : 'text-[#F87171]'
                    }`}
                  >
                    {item.tipo === 'receita' ? '+' : '-'} {brl(item.valor)}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      className={BTN_LINK}
                      onClick={() => startEditLanc(item)}
                    >
                      Editar
                    </button>
                    <ConfirmDeleteButton
                      isPending={delLancId === item.id}
                      onRequest={() => setDelLancId(item.id)}
                      onCancel={() => setDelLancId(null)}
                      onConfirm={async () => {
                        setDelLancId(null);
                        await onDeleteLanc(item.id);
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Metas financeiras */}
      <section className={CARD_CLS}>
        <h2 className="text-base font-semibold text-[#F8FAFC]">
          {editMetafId ? 'Editar meta financeira' : 'Metas financeiras'}
        </h2>
        <form
          onSubmit={handleMetafSubmit}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <label className={`${LABEL_CLS} lg:col-span-2`}>
            Nome da meta
            <input
              type="text"
              required
              maxLength={LIMITS.nomeMax}
              value={mNome}
              onChange={(e) => setMNome(e.target.value)}
              placeholder="Ex.: Reserva de emergência"
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Valor desejado
            <input
              type="number"
              required
              step="0.01"
              min="0.01"
              max={LIMITS.valorMax}
              value={mAlvo}
              onChange={(e) => setMAlvo(e.target.value)}
              placeholder="10000"
              className={`${INPUT_CLS} font-mono tabular-nums`}
            />
          </label>
          <label className={LABEL_CLS}>
            Início
            <input
              type="date"
              required
              value={mIni}
              onChange={(e) => setMIni(e.target.value)}
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Prazo final
            <input
              type="date"
              required
              value={mPrazo}
              onChange={(e) => setMPrazo(e.target.value)}
              className={INPUT_CLS}
            />
          </label>
          <div className="flex items-center gap-2">
            <button type="submit" className={`${BTN_PRIMARY} flex-1`}>
              {editMetafId ? 'Salvar' : 'Adicionar'}
            </button>
            {editMetafId && (
              <button type="button" onClick={resetMetafForm} className={BTN_LINK}>
                Cancelar
              </button>
            )}
          </div>
          <label className={`${LABEL_CLS} sm:col-span-2 lg:col-span-6`}>
            Descrição (opcional)
            <input
              type="text"
              maxLength={LIMITS.obsMax}
              value={mObs}
              onChange={(e) => setMObs(e.target.value)}
              placeholder="Detalhes ou objetivo dessa reserva"
              className={INPUT_CLS}
            />
          </label>
        </form>

        {metasFinanceiras.length === 0 ? (
          <p className="text-sm text-[#94A3B8] border-t border-[#1E293B] pt-4">
            Nenhuma meta financeira cadastrada ainda.
          </p>
        ) : (
          <ul className="divide-y divide-[#1E293B] border-t border-[#1E293B]">
            {metasFinanceiras.map((m) => {
              const acumulado = totalMetaFinanceira(m);
              const faltam = Math.max(m.alvo - acumulado, 0);
              const dias = diasRestantes(m.prazo);
              return (
                <li key={m.id} className="py-4 flex flex-col gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex-1 min-w-[220px] flex flex-col gap-1.5">
                      <ProgressBar
                        label={m.nome}
                        percent={(acumulado / m.alvo) * 100}
                        colorClass="bg-[#16A34A]"
                      />
                      <p className="text-xs text-[#94A3B8]">
                        <span className="font-mono tabular-nums text-[#E2E8F0]">
                          {brl(acumulado)}
                        </span>{' '}
                        acumulado · faltam{' '}
                        <span className="font-mono tabular-nums text-[#E2E8F0]">
                          {brl(faltam)}
                        </span>{' '}
                        · {dias >= 0 ? `${dias} dias restantes` : 'Prazo vencido'}
                        {m.obs ? ` · ${m.obs}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        className={BTN_LINK}
                        onClick={() => startEditMetaf(m)}
                      >
                        Editar
                      </button>
                      <ConfirmDeleteButton
                        isPending={delMetafId === m.id}
                        onRequest={() => setDelMetafId(m.id)}
                        onCancel={() => setDelMetafId(null)}
                        onConfirm={async () => {
                          setDelMetafId(null);
                          await onDeleteMetaf(m.id);
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      aria-label={`Valor para movimentar em ${m.nome}`}
                      value={movValues[m.id] ?? ''}
                      onChange={(e) =>
                        setMovValues((prev) => ({ ...prev, [m.id]: e.target.value }))
                      }
                      placeholder="Valor (R$)"
                      className={`${INPUT_CLS} max-w-[160px] font-mono tabular-nums`}
                    />
                    <button
                      type="button"
                      className={BTN_PRIMARY}
                      onClick={() => handleMove(m, 1)}
                    >
                      Guardar
                    </button>
                    <button
                      type="button"
                      className={BTN_SECONDARY}
                      onClick={() => handleMove(m, -1)}
                    >
                      Retirar
                    </button>
                  </div>

                  {(m.movs || []).length > 0 && (
                    <details className="text-xs text-[#94A3B8]">
                      <summary className="cursor-pointer hover:text-[#F8FAFC] select-none w-fit">
                        Histórico ({m.movs.length})
                      </summary>
                      <div className="mt-2 flex flex-col gap-1 pl-3 border-l border-[#2A3750]">
                        {m.movs
                          .slice()
                          .reverse()
                          .map((mov, idx) => (
                            <p key={`${mov.d}-${idx}`} className="font-mono tabular-nums">
                              {br(mov.d)}:{' '}
                              <span className={mov.v >= 0 ? 'text-[#4ADE80]' : 'text-[#F87171]'}>
                                {mov.v >= 0 ? '+' : ''}
                                {brl(mov.v)}
                              </span>
                            </p>
                          ))}
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
