import { useState, type FormEvent } from 'react';
import type { Habito } from '../../types';
import { LIMITS, sanitizeOptStr, sanitizeStr } from '../../types';
import {
  br,
  calcConsistencia30,
  calcSequencia,
  DIAS_SIGLA,
  diasDaSemanaAtual,
  iso,
} from '../../lib/date';
import { ProgressBar } from '../ProgressBar';
import { ConfirmDeleteButton } from '../ConfirmDeleteButton';
import { BTN_LINK, BTN_PRIMARY, CARD_CLS, INPUT_CLS, LABEL_CLS } from '../uiStyles';

interface HabitosViewProps {
  habitos: Habito[];
  onSaveHabito: (
    payload: Pick<Habito, 'nome' | 'freq' | 'hor'>,
    editId?: string
  ) => Promise<void>;
  onToggleDia: (habito: Habito, dateIso: string) => Promise<void>;
  onDeleteHabito: (id: string) => Promise<void>;
  onNotify: (text: string, ok?: boolean) => void;
}

export function HabitosView({
  habitos,
  onSaveHabito,
  onToggleDia,
  onDeleteHabito,
  onNotify,
}: HabitosViewProps) {
  const [editId, setEditId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [freq, setFreq] = useState<'diária' | 'semanal'>('diária');
  const [hor, setHor] = useState('');
  const [delId, setDelId] = useState<string | null>(null);

  const diasSemana = diasDaSemanaAtual();
  const hoje = iso();

  function resetForm() {
    setEditId(null);
    setNome('');
    setFreq('diária');
    setHor('');
  }

  function startEdit(item: Habito) {
    setEditId(item.id);
    setNome(item.nome);
    setFreq(item.freq);
    setHor(item.hor ?? '');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanNome = sanitizeStr(nome, LIMITS.nomeMax);
    if (!cleanNome) {
      onNotify('Informe o nome do hábito.');
      return;
    }
    await onSaveHabito(
      {
        nome: cleanNome,
        freq,
        hor: sanitizeOptStr(hor, 5),
      },
      editId ?? undefined
    );
    resetForm();
  }

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Hábitos</h1>
        <p className="text-sm text-[#94A3B8]">
          Marque os dias concluídos da semana e acompanhe sua sequência e consistência.
        </p>
      </header>

      <section className={CARD_CLS}>
        <h2 className="text-base font-semibold text-[#F8FAFC]">
          {editId ? 'Editar hábito' : 'Novo hábito'}
        </h2>
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
        >
          <label className={`${LABEL_CLS} lg:col-span-2`}>
            Nome
            <input
              type="text"
              required
              maxLength={LIMITS.nomeMax}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Ler 20 páginas"
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Frequência
            <select
              value={freq}
              onChange={(e) => setFreq(e.target.value as 'diária' | 'semanal')}
              className={INPUT_CLS}
            >
              <option value="diária">Diária</option>
              <option value="semanal">Semanal</option>
            </select>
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
          <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-4">
            <button type="submit" className={BTN_PRIMARY}>
              {editId ? 'Salvar' : 'Adicionar hábito'}
            </button>
            {editId && (
              <button type="button" onClick={resetForm} className={BTN_LINK}>
                Cancelar
              </button>
            )}
          </div>
        </form>
      </section>

      <section className={CARD_CLS}>
        <h2 className="text-base font-semibold text-[#F8FAFC]">Seus hábitos</h2>
        {habitos.length === 0 ? (
          <p className="text-sm text-[#94A3B8]">
            Nada por aqui ainda. Use o formulário acima para adicionar seu primeiro hábito.
          </p>
        ) : (
          <ul className="divide-y divide-[#1E293B]">
            {habitos.map((h) => {
              const feitos = h.feitos || [];
              const semanal = h.freq === 'semanal';
              const seq = calcSequencia(feitos, semanal);
              const consistencia = calcConsistencia30(h);
              return (
                <li key={h.id} className="py-4 flex flex-col gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-medium text-[#F8FAFC] truncate">{h.nome}</p>
                      <p className="text-xs text-[#94A3B8] mt-0.5">
                        <span>{h.freq}</span>
                        {h.hor ? (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums">{h.hor}</span>
                          </>
                        ) : null}
                        <span aria-hidden="true"> · </span>
                        <span>
                          Sequência:{' '}
                          <strong className="font-mono text-[#F8FAFC] tabular-nums">{seq}</strong>{' '}
                          {semanal ? 'semanas' : 'dias'}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button type="button" className={BTN_LINK} onClick={() => startEdit(h)}>
                        Editar
                      </button>
                      <ConfirmDeleteButton
                        isPending={delId === h.id}
                        onRequest={() => setDelId(h.id)}
                        onCancel={() => setDelId(null)}
                        onConfirm={async () => {
                          setDelId(null);
                          await onDeleteHabito(h.id);
                        }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-7 gap-1.5">
                    {diasSemana.map((d, idx) => {
                      const pressed = feitos.includes(d);
                      const future = d > hoje;
                      return (
                        <button
                          key={d}
                          type="button"
                          disabled={future}
                          aria-label={`${h.nome} - ${br(d)}`}
                          aria-pressed={pressed}
                          onClick={() => onToggleDia(h, d)}
                          className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed flex flex-col items-center justify-center border ${
                            pressed
                              ? 'bg-[#16A34A] border-[#16A34A] text-[#F8FAFC]'
                              : d === hoje
                              ? 'bg-[#111827] border-[#38BDF8] text-[#F8FAFC] hover:bg-[#1E293B]'
                              : 'bg-[#111827] border-[#2A3750] text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B]'
                          }`}
                        >
                          <span>{DIAS_SIGLA[idx]}</span>
                          <span className="font-mono text-[10px] opacity-80 tabular-nums">
                            {d.slice(8, 10)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <ProgressBar
                    label="Consistência em 30 dias"
                    percent={consistencia}
                    colorClass="bg-[#38BDF8]"
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
