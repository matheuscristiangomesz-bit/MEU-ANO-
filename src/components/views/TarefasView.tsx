import { useState, type FormEvent } from 'react';
import type { Tarefa, TarefaPrioridade, TarefaStatus } from '../../types';
import { LIMITS, sanitizeOptStr, sanitizeStr } from '../../types';
import { br, iso } from '../../lib/date';
import { ConfirmDeleteButton } from '../ConfirmDeleteButton';
import { BTN_LINK, BTN_PRIMARY, CARD_CLS, INPUT_CLS, LABEL_CLS } from '../uiStyles';

interface TarefasViewProps {
  tarefas: Tarefa[];
  onSaveTarefa: (payload: Omit<Tarefa, 'id' | 'ownerId'>, editId?: string) => Promise<void>;
  onCompleteTarefa: (tarefa: Tarefa) => Promise<void>;
  onDeleteTarefa: (id: string) => Promise<void>;
  onNotify: (text: string, ok?: boolean) => void;
}

export function TarefasView({
  tarefas,
  onSaveTarefa,
  onCompleteTarefa,
  onDeleteTarefa,
  onNotify,
}: TarefasViewProps) {
  const [filtroStatus, setFiltroStatus] = useState<'todos' | TarefaStatus>('todos');
  const [filtroPrio, setFiltroPrio] = useState<'todas' | TarefaPrioridade>('todas');

  const [editId, setEditId] = useState<string | null>(null);
  const [titulo, setTitulo] = useState('');
  const [obs, setObs] = useState('');
  const [data, setData] = useState(iso());
  const [hor, setHor] = useState('');
  const [prio, setPrio] = useState<TarefaPrioridade>('média');
  const [status, setStatus] = useState<TarefaStatus>('pendente');
  const [cat, setCat] = useState('');
  const [delId, setDelId] = useState<string | null>(null);

  const hoje = iso();
  const filtradas = tarefas
    .filter(
      (t) =>
        (filtroStatus === 'todos' || t.status === filtroStatus) &&
        (filtroPrio === 'todas' || t.prio === filtroPrio)
    )
    .sort((a, b) => (a.data + (a.hor || '')).localeCompare(b.data + (b.hor || '')));

  function resetForm() {
    setEditId(null);
    setTitulo('');
    setObs('');
    setData(iso());
    setHor('');
    setPrio('média');
    setStatus('pendente');
    setCat('');
  }

  function startEdit(item: Tarefa) {
    setEditId(item.id);
    setTitulo(item.titulo);
    setObs(item.obs ?? '');
    setData(item.data);
    setHor(item.hor ?? '');
    setPrio(item.prio);
    setStatus(item.status);
    setCat(item.cat ?? '');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanTitulo = sanitizeStr(titulo, LIMITS.tituloMax);
    if (!cleanTitulo) {
      onNotify('Informe o título da tarefa.');
      return;
    }
    await onSaveTarefa(
      {
        titulo: cleanTitulo,
        obs: sanitizeOptStr(obs, LIMITS.obsMax),
        data,
        hor: sanitizeOptStr(hor, 5),
        prio,
        status,
        cat: sanitizeOptStr(cat, LIMITS.catMax),
      },
      editId ?? undefined
    );
    resetForm();
  }

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Tarefas</h1>
          <p className="text-sm text-[#94A3B8]">
            Gerencie suas atividades por vencimento, prioridade e status.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className={`${LABEL_CLS} w-40`}>
            Status
            <select
              value={filtroStatus}
              onChange={(e) => setFiltroStatus(e.target.value as 'todos' | TarefaStatus)}
              className={INPUT_CLS}
            >
              <option value="todos">Todos</option>
              <option value="pendente">Pendente</option>
              <option value="em andamento">Em andamento</option>
              <option value="concluída">Concluída</option>
            </select>
          </label>
          <label className={`${LABEL_CLS} w-36`}>
            Prioridade
            <select
              value={filtroPrio}
              onChange={(e) => setFiltroPrio(e.target.value as 'todas' | TarefaPrioridade)}
              className={INPUT_CLS}
            >
              <option value="todas">Todas</option>
              <option value="baixa">Baixa</option>
              <option value="média">Média</option>
              <option value="alta">Alta</option>
            </select>
          </label>
        </div>
      </header>

      <section className={CARD_CLS}>
        <h2 className="text-base font-semibold text-[#F8FAFC]">
          {editId ? 'Editar tarefa' : 'Nova tarefa'}
        </h2>
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
        >
          <label className={`${LABEL_CLS} lg:col-span-2`}>
            Título
            <input
              type="text"
              required
              maxLength={LIMITS.tituloMax}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex.: Enviar relatório mensal"
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Vencimento
            <input
              type="date"
              required
              value={data}
              onChange={(e) => setData(e.target.value)}
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Horário (opcional)
            <input
              type="time"
              value={hor}
              onChange={(e) => setHor(e.target.value)}
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Prioridade
            <select
              value={prio}
              onChange={(e) => setPrio(e.target.value as TarefaPrioridade)}
              className={INPUT_CLS}
            >
              <option value="baixa">Baixa</option>
              <option value="média">Média</option>
              <option value="alta">Alta</option>
            </select>
          </label>
          <label className={LABEL_CLS}>
            Status
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TarefaStatus)}
              className={INPUT_CLS}
            >
              <option value="pendente">Pendente</option>
              <option value="em andamento">Em andamento</option>
              <option value="concluída">Concluída</option>
            </select>
          </label>
          <label className={LABEL_CLS}>
            Categoria (opcional)
            <input
              type="text"
              maxLength={LIMITS.catMax}
              value={cat}
              onChange={(e) => setCat(e.target.value)}
              placeholder="Ex.: Trabalho"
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
          <label className={`${LABEL_CLS} sm:col-span-2 lg:col-span-4`}>
            Descrição (opcional)
            <input
              type="text"
              maxLength={LIMITS.obsMax}
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Detalhes adicionais da tarefa"
              className={INPUT_CLS}
            />
          </label>
        </form>
      </section>

      <section className={CARD_CLS}>
        <h2 className="text-base font-semibold text-[#F8FAFC]">
          Lista de tarefas ({filtradas.length})
        </h2>
        {filtradas.length === 0 ? (
          <p className="text-sm text-[#94A3B8]">
            Nenhuma tarefa encontrada para os filtros selecionados.
          </p>
        ) : (
          <ul className="divide-y divide-[#1E293B]">
            {filtradas.map((t) => (
              <li
                key={t.id}
                className="py-3 flex flex-wrap sm:flex-nowrap items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-sm font-medium truncate ${
                      t.status === 'concluída'
                        ? 'text-[#94A3B8] line-through'
                        : 'text-[#F8FAFC]'
                    }`}
                  >
                    {t.titulo}
                  </p>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    <span className="font-mono tabular-nums">
                      {br(t.data)}
                      {t.data === hoje ? ' (hoje)' : ''}
                      {t.hor ? ` ${t.hor}` : ''}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span
                      className={
                        t.prio === 'alta'
                          ? 'text-[#F87171]'
                          : t.prio === 'média'
                          ? 'text-[#FBBF24]'
                          : 'text-[#94A3B8]'
                      }
                    >
                      Prioridade {t.prio}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className={t.status === 'concluída' ? 'text-[#4ADE80]' : 'text-[#CBD5E1]'}>
                      {t.status}
                    </span>
                    {t.cat ? ` · ${t.cat}` : ''}
                  </p>
                  {t.obs && <p className="text-xs text-[#94A3B8] mt-1">{t.obs}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {t.status !== 'concluída' && (
                    <button
                      type="button"
                      className="inline-flex items-center text-[#4ADE80] hover:text-[#86EFAC] font-medium text-sm px-2 py-1 rounded cursor-pointer whitespace-nowrap"
                      onClick={() => onCompleteTarefa(t)}
                    >
                      Concluir
                    </button>
                  )}
                  <button type="button" className={BTN_LINK} onClick={() => startEdit(t)}>
                    Editar
                  </button>
                  <ConfirmDeleteButton
                    isPending={delId === t.id}
                    onRequest={() => setDelId(t.id)}
                    onCancel={() => setDelId(null)}
                    onConfirm={async () => {
                      setDelId(null);
                      await onDeleteTarefa(t.id);
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
