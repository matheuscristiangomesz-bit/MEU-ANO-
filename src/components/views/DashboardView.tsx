import { useEffect, useState } from 'react';
import { Check, Circle, Heart } from 'lucide-react';
import type {
  AppDataState,
  FraseFavorita,
  Habito,
  ObjetivoPrincipal,
  PrefMidias,
  TabId,
} from '../../types';
import {
  br,
  brl,
  calcProgressoMeta,
  diasRestantes,
  iso,
  sem,
  sum,
  totalMetaFinanceira,
} from '../../lib/date';
import { getQuoteOfDay, msUntilNextLocalMidnight, type DailyQuote } from '../../data/quotes';
import { ProgressBar } from '../ProgressBar';
import { BTN_LINK, CARD_CLS } from '../uiStyles';

interface DashboardViewProps {
  userName: string;
  data: AppDataState;
  metaAguaMl: number;
  prefMidias: Omit<PrefMidias, 'ownerId' | 'tipo'>;
  objetivoPrincipal?: ObjetivoPrincipal | null;
  onNavigate: (tab: TabId) => void;
  onToggleHabitToday: (hab: Habito, dateIso: string) => void;
  onToggleFavoriteQuote: (quote: DailyQuote, existing?: FraseFavorita) => Promise<void>;
}

const OBJETIVO_DESTAQUE: Record<
  ObjetivoPrincipal,
  { tab: TabId; title: string; cta: string }
> = {
  financas: {
    tab: 'Financeiro',
    title: 'Seu foco atual: organizar suas finanças e acompanhar metas de economia.',
    cta: 'Abrir Financeiro',
  },
  saude: {
    tab: 'Água',
    title: 'Seu foco atual: cuidar da saúde, hidratação e alimentação diária.',
    cta: 'Abrir Água',
  },
  estudos: {
    tab: 'Pomodoro',
    title: 'Seu foco atual: manter constância nos estudos e sessões de concentração.',
    cta: 'Abrir Pomodoro',
  },
  produtividade: {
    tab: 'Tarefas',
    title: 'Seu foco atual: executar tarefas prioritárias e manter sua rotina em dia.',
    cta: 'Abrir Tarefas',
  },
  outro: {
    tab: 'Metas',
    title: 'Seu foco atual: acompanhar suas metas pessoais passo a passo.',
    cta: 'Abrir Metas',
  },
};

export function DashboardView({
  userName,
  data,
  metaAguaMl,
  prefMidias,
  objetivoPrincipal,
  onNavigate,
  onToggleHabitToday,
  onToggleFavoriteQuote,
}: DashboardViewProps) {
  const [quote, setQuote] = useState<DailyQuote>(() => getQuoteOfDay());
  const [showFavs, setShowFavs] = useState(false);

  // Rotate quote strictly at local midnight
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuote(getQuoteOfDay(new Date()));
    }, msUntilNextLocalMidnight());
    return () => window.clearTimeout(timer);
  }, [quote.id]);

  const favRecord = data.frases.find((f) => f.quoteId === quote.id);

  const today = iso();
  const currentYear = today.slice(0, 4);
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

  const aguaHoje = sum(
    data.agua.filter((a) => a.data === today),
    (a) => a.ml
  );
  const gramasHoje = sum(
    data.refeicoes.filter((r) => r.data === today),
    (r) => r.totalGramas
  );

  const midiaConcluidaAno = (tipo: 'livro' | 'filme' | 'serie') =>
    data.midias.filter(
      (m) =>
        m.tipo === tipo &&
        m.status === 'concluido' &&
        (m.termino?.startsWith(currentYear) || !m.termino)
    ).length;

  const midiasAtivas = data.midias.filter((m) => m.status === 'andamento').slice(0, 4);

  const checkupsProximos = data.exames.filter(
    (ex) => ex.proximoCheckup && diasRestantes(ex.proximoCheckup) <= 30
  ).length;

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

      {objetivoPrincipal && OBJETIVO_DESTAQUE[objetivoPrincipal] && (
        <div className="bg-[#111827] border border-[#1E293B] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[#CBD5E1]">{OBJETIVO_DESTAQUE[objetivoPrincipal].title}</p>
          <button
            type="button"
            className={BTN_LINK}
            onClick={() => onNavigate(OBJETIVO_DESTAQUE[objetivoPrincipal].tab)}
          >
            {OBJETIVO_DESTAQUE[objetivoPrincipal].cta}
          </button>
        </div>
      )}

      {/* Frase do dia */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5 max-w-3xl">
            <span className="text-xs font-medium text-[#94A3B8]">Frase do dia</span>
            <blockquote className="text-base md:text-lg font-medium text-[#F8FAFC] leading-relaxed">
              &ldquo;{quote.texto}&rdquo;
            </blockquote>
            {quote.autor && <p className="text-xs text-[#94A3B8]">— {quote.autor}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onToggleFavoriteQuote(quote, favRecord)}
              aria-pressed={Boolean(favRecord)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                favRecord
                  ? 'bg-[#450A0A]/50 border-[#7F1D1D] text-[#FCA5A5]'
                  : 'bg-[#111827] border-[#2A3750] text-[#CBD5E1] hover:text-[#F8FAFC]'
              }`}
            >
              <Heart
                className={`w-3.5 h-3.5 ${favRecord ? 'fill-[#F87171] text-[#F87171]' : ''}`}
                aria-hidden="true"
              />
              <span>{favRecord ? 'Favorita' : 'Favoritar'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowFavs((v) => !v)}
              className={BTN_LINK}
            >
              Favoritas ({data.frases.length})
            </button>
          </div>
        </div>

        {showFavs && (
          <div className="border-t border-[#1E293B] pt-3">
            {data.frases.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">
                Você ainda não favoritou nenhuma frase.
              </p>
            ) : (
              <ul className="divide-y divide-[#1E293B]">
                {[...data.frases]
                  .sort((a, b) => b.favoritadaEm.localeCompare(a.favoritadaEm))
                  .map((f) => (
                    <li key={f.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm text-[#E2E8F0]">&ldquo;{f.texto}&rdquo;</p>
                        <p className="text-xs text-[#94A3B8]">
                          {f.autor ? `${f.autor} · ` : ''}
                          {br(f.favoritadaEm)}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="text-xs text-[#F87171] hover:text-[#FCA5A5] shrink-0 cursor-pointer"
                        onClick={() =>
                          void onToggleFavoriteQuote(
                            { id: f.quoteId, texto: f.texto, autor: f.autor },
                            f
                          )
                        }
                      >
                        Remover
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        )}
      </section>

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
              Receitas:{' '}
              <span className="font-mono font-semibold text-[#4ADE80] tabular-nums">
                {brl(receitas(monthTx))}
              </span>
            </span>
            <span aria-hidden="true" className="text-[#334155]">
              ·
            </span>
            <span className="text-[#94A3B8]">
              Despesas:{' '}
              <span className="font-mono font-semibold text-[#F87171] tabular-nums">
                {brl(despesas(monthTx))}
              </span>
            </span>
          </div>
        </section>

        <section className={CARD_CLS}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-[#94A3B8]">Água hoje</h2>
            <button type="button" className={BTN_LINK} onClick={() => onNavigate('Água')}>
              Somar
            </button>
          </div>
          <strong className="font-mono text-3xl font-bold tabular-nums text-[#F8FAFC]">
            {aguaHoje} ml
          </strong>
          <ProgressBar
            label={`Meta ${metaAguaMl} ml`}
            percent={metaAguaMl > 0 ? (aguaHoje / metaAguaMl) * 100 : 0}
            colorClass={aguaHoje >= metaAguaMl ? 'bg-[#16A34A]' : 'bg-[#38BDF8]'}
          />
        </section>

        <section className={CARD_CLS}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-[#94A3B8]">Foco nesta semana</h2>
            <button type="button" className={BTN_LINK} onClick={() => onNavigate('Pomodoro')}>
              Timer
            </button>
          </div>
          <strong className="font-mono text-3xl font-bold tabular-nums text-[#F8FAFC]">
            {focoMinutos} min
          </strong>
          <p className="text-xs text-[#94A3B8]">
            {focoSemana.length} sessões · Alimentação hoje:{' '}
            <span className="font-mono text-[#E2E8F0] tabular-nums">
              {Math.round(gramasHoje)} g
            </span>
          </p>
        </section>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className={CARD_CLS}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#F8FAFC]">
              Hábitos de hoje ({doneHabits.size}/{data.hab.length})
            </h2>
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
            <h2 className="text-base font-semibold text-[#F8FAFC]">Livros, Filmes e Séries</h2>
            <button type="button" className={BTN_LINK} onClick={() => onNavigate('Mídia')}>
              Abrir
            </button>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-[#111827] border border-[#1E293B] rounded-lg p-3">
              <p className="font-mono text-lg font-bold text-[#F8FAFC] tabular-nums">
                {midiaConcluidaAno('livro')}/{prefMidias.metaLivros}
              </p>
              <p className="text-xs text-[#94A3B8]">Livros</p>
            </div>
            <div className="bg-[#111827] border border-[#1E293B] rounded-lg p-3">
              <p className="font-mono text-lg font-bold text-[#F8FAFC] tabular-nums">
                {midiaConcluidaAno('filme')}/{prefMidias.metaFilmes}
              </p>
              <p className="text-xs text-[#94A3B8]">Filmes</p>
            </div>
            <div className="bg-[#111827] border border-[#1E293B] rounded-lg p-3">
              <p className="font-mono text-lg font-bold text-[#F8FAFC] tabular-nums">
                {midiaConcluidaAno('serie')}/{prefMidias.metaSeries}
              </p>
              <p className="text-xs text-[#94A3B8]">Séries</p>
            </div>
          </div>
          {midiasAtivas.length > 0 && (
            <div className="text-xs text-[#94A3B8] border-t border-[#1E293B] pt-3 flex flex-col gap-1">
              <span className="font-semibold text-[#CBD5E1]">Em andamento:</span>
              {midiasAtivas.map((m) => (
                <span key={m.id} className="truncate">
                  {m.titulo} · {m.tipo === 'livro' ? 'Livro' : m.tipo === 'filme' ? 'Filme' : 'Série'}
                </span>
              ))}
            </div>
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
          {checkupsProximos > 0 && (
            <div className="flex items-center justify-between gap-2 border-t border-[#1E293B] pt-3 text-xs">
              <span className="text-[#FBBF24]">
                {checkupsProximos} lembrete(s) de check-up laboral próximo(s)
              </span>
              <button type="button" className={BTN_LINK} onClick={() => onNavigate('Saúde')}>
                Ver Saúde
              </button>
            </div>
          )}
        </section>

        <section className={`${CARD_CLS} lg:col-span-2`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#F8FAFC]">Metas financeiras e pessoais</h2>
            <button type="button" className={BTN_LINK} onClick={() => onNavigate('Metas')}>
              Metas
            </button>
          </div>
          {data.metaf.length === 0 && data.meta.length === 0 ? (
            <p className="text-sm text-[#94A3B8]">Nenhuma meta cadastrada ainda.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
