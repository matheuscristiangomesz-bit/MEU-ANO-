import { Check, Circle } from 'lucide-react';
import type { AppDataState, Habito, TabId } from '../../types';
import {
  br,
  brl,
  calcProgressoMeta,
  iso,
  sem,
  sum,
  totalMetaFinanceira,
} from '../../lib/date';
import { ProgressBar } from '../ProgressBar';
import { BTN_LINK, CARD_CLS } from '../uiStyles';

interface DashboardViewProps {
  userName: string;
  data: AppDataState;
  onNavigate: (tab: TabId) => void;
  onToggleHabitToday: (hab: Habito, dateIso: string) => void;
}

export function DashboardView({
  userName,
  data,
  onNavigate,
  onToggleHabitToday,
}: DashboardViewProps) {
  const today = iso();
  const currentMonth = today.slice(0, 7);
  const monthTx = data.lanc.filter((x) => x.data.startsWith(currentMonth));
  const upToToday = data.lanc.filter((x) => x.data <= today);

  const receitas = (list: typeof data.lanc) =>
    sum(
      list.filter((x) => x.tipo === 'receita'),
      (x) => x.valor
    );
  const despesas = (list: typeof data.lanc) =>
    sum(
      list.filter((x) => x.tipo === 'despesa'),
      (x) => x.valor
    );

  const savedInGoals = sum(data.metaf, totalMetaFinanceira);
  const saldoDisponivel = receitas(upToToday) - despesas(upToToday) - savedInGoals;

  const currentWeek = sem(today);
  const doneHabits = new Set(
    data.hab
      .filter((h) =>
        (h.feitos || []).some((d) =>
          h.freq === 'semanal' ? sem(d) === currentWeek : d === today
        )
      )
      .map((h) => h.id)
  );

  const focoSemana = data.sess.filter((s) => sem(s.data) === currentWeek);
  const focoMinutos = sum(focoSemana, (s) => s.min);

  const pendentes = data.tar
    .filter((t) => t.status !== 'concluída')
    .sort((a, b) => a.data.localeCompare(b.data))
    .slice(0, 5);

  const proximos = data.comp
    .filter((c) => c.data >= today)
    .sort((a, b) => (a.data + a.ini).localeCompare(b.data + b.ini))
    .slice(0, 5);

  const firstName = userName.split(' ')[0] || 'você';

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#F8FAFC] text-balance">
          Olá, {firstName}
        </h1>
        <p className="text-sm text-[#94A3B8] capitalize">
          {new Date().toLocaleDateString('pt-BR', { dateStyle: 'full' })}
        </p>
      </header>

      {/* Top KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <section className={`${CARD_CLS} md:col-span-2`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-[#94A3B8]">Saldo disponível</h2>
            <button
              type="button"
              className={BTN_LINK}
              onClick={() => onNavigate('Financeiro')}
            >
              Abrir Financeiro
            </button>
          </div>
          <strong
            className={`font-mono text-3xl md:text-4xl font-bold tabular-nums tracking-tight ${
              saldoDisponivel >= 0 ? 'text-[#F8FAFC]' : 'text-[#F87171]'
            }`}
          >
            {brl(saldoDisponivel)}
          </strong>
          <p className="text-xs text-[#94A3B8]">
            Já descontado o total guardado em metas financeiras ({brl(savedInGoals)}).
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm border-t border-[#1E293B] pt-3">
            <span className="text-[#94A3B8]">
              Receitas do mês:{' '}
              <span className="font-mono font-semibold text-[#4ADE80] tabular-nums">
                {brl(receitas(monthTx))}
              </span>
            </span>
            <span aria-hidden="true" className="text-[#334155]">
              ·
            </span>
            <span className="text-[#94A3B8]">
              Despesas do mês:{' '}
              <span className="font-mono font-semibold text-[#F87171] tabular-nums">
                {brl(despesas(monthTx))}
              </span>
            </span>
          </div>
        </section>

        <section className={CARD_CLS}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-[#94A3B8]">Foco nesta semana</h2>
            <button
              type="button"
              className={BTN_LINK}
              onClick={() => onNavigate('Pomodoro')}
            >
              Timer
            </button>
          </div>
          <strong className="font-mono text-3xl font-bold tabular-nums text-[#F8FAFC]">
            {focoMinutos} min
          </strong>
          <p className="text-xs text-[#94A3B8]">
            {focoSemana.length} {focoSemana.length === 1 ? 'sessão concluída' : 'sessões concluídas'}
          </p>
        </section>

        <section className={CARD_CLS}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-[#94A3B8]">Hábitos hoje</h2>
            <button
              type="button"
              className={BTN_LINK}
              onClick={() => onNavigate('Hábitos')}
            >
              Ver todos
            </button>
          </div>
          <strong className="font-mono text-3xl font-bold tabular-nums text-[#F8FAFC]">
            {doneHabits.size}/{data.hab.length}
          </strong>
          <p className="text-xs text-[#94A3B8]">
            {data.hab.length === 0
              ? 'Nenhum hábito cadastrado ainda.'
              : doneHabits.size === data.hab.length
              ? 'Todos concluídos hoje.'
              : `${data.hab.length - doneHabits.size} pendente(s) no período.`}
          </p>
        </section>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className={CARD_CLS}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#F8FAFC]">Hábitos de hoje</h2>
            <button type="button" className={BTN_LINK} onClick={() => onNavigate('Hábitos')}>
              Gerenciar
            </button>
          </div>
          {data.hab.length === 0 ? (
            <p className="text-sm text-[#94A3B8]">Nada pendente. Cadastre seu primeiro hábito.</p>
          ) : (
            <ul className="divide-y divide-[#1E293B]">
              {data.hab.map((h) => {
                const isDone = doneHabits.has(h.id);
                return (
                  <li key={h.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleHabitToday(h, today)}
                      className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer group"
                    >
                      {isDone ? (
                        <Check className="w-4 h-4 text-[#4ADE80] shrink-0" aria-hidden="true" />
                      ) : (
                        <Circle
                          className="w-4 h-4 text-[#64748B] group-hover:text-[#38BDF8] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={`text-sm truncate ${
                          isDone ? 'text-[#94A3B8] line-through' : 'text-[#F8FAFC]'
                        }`}
                      >
                        {h.nome}
                      </span>
                    </button>
                    <span className="text-xs text-[#64748B] whitespace-nowrap shrink-0">
                      {h.freq}
                      {h.hor ? ` · ${h.hor}` : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={CARD_CLS}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#F8FAFC]">Tarefas pendentes</h2>
            <button type="button" className={BTN_LINK} onClick={() => onNavigate('Tarefas')}>
              Ver todas
            </button>
          </div>
          {pendentes.length === 0 ? (
            <p className="text-sm text-[#94A3B8]">Nada pendente por aqui.</p>
          ) : (
            <ul className="divide-y divide-[#1E293B]">
              {pendentes.map((t) => (
                <li key={t.id} className="py-2.5 flex items-baseline justify-between gap-3">
                  <span className="text-sm text-[#F8FAFC] truncate">{t.titulo}</span>
                  <span className="text-xs font-mono text-[#94A3B8] tabular-nums whitespace-nowrap shrink-0">
                    {br(t.data)} · {t.prio}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={CARD_CLS}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#F8FAFC]">Próximos compromissos</h2>
            <button type="button" className={BTN_LINK} onClick={() => onNavigate('Agenda')}>
              Abrir agenda
            </button>
          </div>
          {proximos.length === 0 ? (
            <p className="text-sm text-[#94A3B8]">Nenhum compromisso agendado.</p>
          ) : (
            <ul className="divide-y divide-[#1E293B]">
              {proximos.map((c) => (
                <li key={c.id} className="py-2.5 flex items-baseline justify-between gap-3">
                  <span className="text-sm text-[#F8FAFC] truncate">{c.titulo}</span>
                  <span className="text-xs font-mono text-[#94A3B8] tabular-nums whitespace-nowrap shrink-0">
                    {br(c.data)} · {c.ini}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={CARD_CLS}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#F8FAFC]">Metas financeiras e pessoais</h2>
            <button type="button" className={BTN_LINK} onClick={() => onNavigate('Metas')}>
              Metas
            </button>
          </div>
          {data.metaf.length === 0 && data.meta.length === 0 ? (
            <p className="text-sm text-[#94A3B8]">Nenhuma meta cadastrada ainda.</p>
          ) : (
            <div className="flex flex-col gap-3.5">
              {data.metaf.map((m) => (
                <ProgressBar
                  key={`mf-${m.id}`}
                  label={m.nome}
                  percent={(totalMetaFinanceira(m) / m.alvo) * 100}
                  colorClass="bg-[#16A34A]"
                />
              ))}
              {data.meta.map((m) => (
                <ProgressBar key={`mp-${m.id}`} label={m.nome} percent={calcProgressoMeta(m)} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
