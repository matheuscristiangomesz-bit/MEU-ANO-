import { useState, type FormEvent } from 'react';
import type { Compromisso, Tarefa } from '../../types';
import { LIMITS, sanitizeOptStr, sanitizeStr } from '../../types';
import { br, iso, noPeriodoAgenda } from '../../lib/date';
import { ConfirmDeleteButton } from '../ConfirmDeleteButton';
import { BTN_LINK, BTN_PRIMARY, CARD_CLS, INPUT_CLS, LABEL_CLS } from '../uiStyles';

interface AgendaViewProps {
  compromissos: Compromisso[];
  tarefas: Tarefa[];
  onSaveComp: (
    payload: Omit<Compromisso, 'id' | 'ownerId'>,
    editId?: string
  ) => Promise<void>;
  onDeleteComp: (id: string) => Promise<void>;
  onNotify: (text: string, ok?: boolean) => void;
}

export function AgendaView({
  compromissos,
  tarefas,
  onSaveComp,
  onDeleteComp,
  onNotify,
}: AgendaViewProps) {
  const [refDate, setRefDate] = useState(iso());
  const [visao, setVisao] = useState<'dia' | 'semana' | 'mês'>('dia');

  const [editId, setEditId] = useState<string | null>(null);
  const [titulo, setTitulo] = useState('');
  const [data, setData] = useState(iso());
  const [ini, setIni] = useState('09:00');
  const [fim, setFim] = useState('10:00');
  const [obs, setObs] = useState('');
  const [delId, setDelId] = useState<string | null>(null);

  const compFiltrados = compromissos
    .filter((c) => noPeriodoAgenda(c.data, refDate, visao))
    .sort((a, b) => (a.data + a.ini).localeCompare(b.data + b.ini));

  const tarefasComHorario = tarefas
    .filter((t) => Boolean(t.hor) && noPeriodoAgenda(t.data, refDate, visao))
    .sort((a, b) => (a.data + (a.hor || '')).localeCompare(b.data + (b.hor || '')));

  function resetForm() {
    setEditId(null);
    setTitulo('');
    setData(refDate);
    setIni('09:00');
    setFim('10:00');
    setObs('');
  }

  function startEdit(item: Compromisso) {
    setEditId(item.id);
    setTitulo(item.titulo);
    setData(item.data);
    setIni(item.ini);
    setFim(item.fim);
    setObs(item.obs ?? '');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (fim <= ini) {
      onNotify('O horário de término precisa ser depois do início.');
      return;
    }
    const cleanTitulo = sanitizeStr(titulo, LIMITS.tituloMax);
    if (!cleanTitulo) {
      onNotify('Informe o título do compromisso.');
      return;
    }
    await onSaveComp(
      {
        titulo: cleanTitulo,
        data,
        ini,
        fim,
        obs: sanitizeOptStr(obs, LIMITS.obsMax),
      },
      editId ?? undefined
    );
    resetForm();
  }

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Agenda</h1>
          <p className="text-sm text-[#94A3B8]">
            Compromissos e tarefas com horário por dia, semana ou mês.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className={`${LABEL_CLS} w-44`}>
            Data de referência
            <input
              type="date"
              value={refDate}
              onChange={(e) => setRefDate(e.target.value || iso())}
              className={INPUT_CLS}
            />
          </label>
          <div
            role="group"
            aria-label="Período de exibição"
            className="flex items-center gap-1 p-1 bg-[#111827] border border-[#1E293B] rounded-lg"
          >
            {(['dia', 'semana', 'mês'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setVisao(opt)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  visao === opt
                    ? 'bg-[#2563EB] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      </header>

      <section className={CARD_CLS}>
        <h2 className="text-base font-semibold text-[#F8FAFC]">
          {editId ? 'Editar compromisso' : 'Novo compromisso'}
        </h2>
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          <label className={`${LABEL_CLS} lg:col-span-2`}>
            Título
            <input
              type="text"
              required
              maxLength={LIMITS.tituloMax}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex.: Consulta médica"
              className={INPUT_CLS}
            />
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
            Início
            <input
              type="time"
              required
              value={ini}
              onChange={(e) => setIni(e.target.value)}
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Término
            <input
              type="time"
              required
              value={fim}
              onChange={(e) => setFim(e.target.value)}
              className={INPUT_CLS}
            />
          </label>
          <label className={`${LABEL_CLS} sm:col-span-2 lg:col-span-4`}>
            Descrição (opcional)
            <input
              type="text"
              maxLength={LIMITS.obsMax}
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Local, link ou observações"
              className={INPUT_CLS}
            />
          </label>
          <div className="flex items-center gap-2">
            <button type="submit" className={`${BTN_PRIMARY} flex-1`}>
              {editId ? 'Salvar' : 'Adicionar'}
            </button>
            {editId && (
              <button type="button" onClick={resetForm} className={BTN_LINK}>
                Cancelar
              </button>
            )}
          </div>
        </form>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <section className={CARD_CLS}>
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            Compromissos ({visao})
          </h2>
          {compFiltrados.length === 0 ? (
            <p className="text-sm text-[#94A3B8]">
              Nenhum compromisso neste período.
            </p>
          ) : (
            <ul className="divide-y divide-[#1E293B]">
              {compFiltrados.map((c) => (
                <li key={c.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#F8FAFC] truncate">{c.titulo}</p>
                    <p className="text-xs text-[#94A3B8] mt-0.5 font-mono tabular-nums">
                      {br(c.data)} · {c.ini} às {c.fim}
                    </p>
                    {c.obs && <p className="text-xs text-[#94A3B8] mt-1">{c.obs}</p>}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" className={BTN_LINK} onClick={() => startEdit(c)}>
                      Editar
                    </button>
                    <ConfirmDeleteButton
                      isPending={delId === c.id}
                      onRequest={() => setDelId(c.id)}
                      onCancel={() => setDelId(null)}
                      onConfirm={async () => {
                        setDelId(null);
                        await onDeleteComp(c.id);
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={CARD_CLS}>
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            Tarefas com horário ({visao})
          </h2>
          {tarefasComHorario.length === 0 ? (
            <p className="text-sm text-[#94A3B8]">
              Nenhuma tarefa com horário neste período.
            </p>
          ) : (
            <ul className="divide-y divide-[#1E293B]">
              {tarefasComHorario.map((t) => (
                <li key={t.id} className="py-3 flex items-baseline justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm truncate ${
                        t.status === 'concluída'
                          ? 'text-[#94A3B8] line-through'
                          : 'text-[#F8FAFC]'
                      }`}
                    >
                      {t.titulo}
                    </p>
                    <p className="text-xs text-[#94A3B8] mt-0.5">
                      {t.prio} · {t.status}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[#94A3B8] tabular-nums whitespace-nowrap shrink-0">
                    {br(t.data)} · {t.hor}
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
