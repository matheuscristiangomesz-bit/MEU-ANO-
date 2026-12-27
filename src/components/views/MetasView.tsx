import { useState, type FormEvent } from 'react';
import type { MetaCategoria, MetaPessoal, MetaStatus } from '../../types';
import { LIMITS, META_CATEGORIAS, sanitizeOptStr, sanitizeStr } from '../../types';
import { br, calcProgressoMeta, iso } from '../../lib/date';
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

interface MetasViewProps {
  metas: MetaPessoal[];
  onSaveMeta: (
    payload: Omit<MetaPessoal, 'id' | 'ownerId' | 'etapas'>,
    editId?: string
  ) => Promise<void>;
  onUpdateEtapas: (meta: MetaPessoal, etapas: MetaPessoal['etapas']) => Promise<void>;
  onDeleteMeta: (id: string) => Promise<void>;
  onNotify: (text: string, ok?: boolean) => void;
}

export function MetasView({
  metas,
  onSaveMeta,
  onUpdateEtapas,
  onDeleteMeta,
  onNotify,
}: MetasViewProps) {
  const [editId, setEditId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [obs, setObs] = useState('');
  const [cat, setCat] = useState<MetaCategoria>('Pessoal');
  const [ini, setIni] = useState(iso());
  const [prazo, setPrazo] = useState(iso());
  const [status, setStatus] = useState<MetaStatus>('em andamento');
  const [pct, setPct] = useState('');
  const [delId, setDelId] = useState<string | null>(null);
  const [novaEtapa, setNovaEtapa] = useState<Record<string, string>>({});

  function resetForm() {
    setEditId(null);
    setNome('');
    setObs('');
    setCat('Pessoal');
    setIni(iso());
    setPrazo(iso());
    setStatus('em andamento');
    setPct('');
  }

  function startEdit(item: MetaPessoal) {
    setEditId(item.id);
    setNome(item.nome);
    setObs(item.obs ?? '');
    setCat(item.cat);
    setIni(item.ini);
    setPrazo(item.prazo);
    setStatus(item.status);
    setPct(item.pct !== null && item.pct !== undefined ? String(item.pct) : '');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (prazo < ini) {
      onNotify('O prazo não pode ser antes do início.');
      return;
    }
    const cleanNome = sanitizeStr(nome, LIMITS.nomeMax);
    if (!cleanNome) {
      onNotify('Informe o nome da meta.');
      return;
    }
    let pctValue: number | null = null;
    if (pct.trim() !== '') {
      const n = Number(pct);
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        onNotify('O percentual manual deve estar entre 0 e 100.');
        return;
      }
      pctValue = n;
    }
    await onSaveMeta(
      {
        nome: cleanNome,
        obs: sanitizeOptStr(obs, LIMITS.obsMax),
        cat,
        ini,
        prazo,
        status,
        pct: pctValue,
      },
      editId ?? undefined
    );
    resetForm();
  }

  async function handleAddEtapa(e: FormEvent, meta: MetaPessoal) {
    e.preventDefault();
    const raw = novaEtapa[meta.id] ?? '';
    const text = sanitizeStr(raw, LIMITS.etapaMax);
    if (!text) return;
    if ((meta.etapas || []).length >= LIMITS.etapasMax) {
      onNotify('Limite de 100 etapas por meta atingido.');
      return;
    }
    await onUpdateEtapas(meta, [...(meta.etapas || []), { t: text, f: false }]);
    setNovaEtapa((prev) => ({ ...prev, [meta.id]: '' }));
  }

  async function handleToggleEtapa(meta: MetaPessoal, index: number, checked: boolean) {
    const next = (meta.etapas || []).map((et, i) => (i === index ? { ...et, f: checked } : et));
    await onUpdateEtapas(meta, next);
  }

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Metas pessoais</h1>
        <p className="text-sm text-[#94A3B8]">
          Defina objetivos, divida em etapas e acompanhe a evolução ao longo do ano.
        </p>
      </header>

      <section className={CARD_CLS}>
        <h2 className="text-base font-semibold text-[#F8FAFC]">
          {editId ? 'Editar meta' : 'Nova meta'}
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
              placeholder="Ex.: Ler 12 livros no ano"
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Categoria
            <select
              value={cat}
              onChange={(e) => setCat(e.target.value as MetaCategoria)}
              className={INPUT_CLS}
            >
              {META_CATEGORIAS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className={LABEL_CLS}>
            Status
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as MetaStatus)}
              className={INPUT_CLS}
            >
              <option value="em andamento">Em andamento</option>
              <option value="pausada">Pausada</option>
              <option value="concluída">Concluída</option>
            </select>
          </label>
          <label className={LABEL_CLS}>
            Início
            <input
              type="date"
              required
              value={ini}
              onChange={(e) => setIni(e.target.value)}
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Prazo final
            <input
              type="date"
              required
              value={prazo}
              onChange={(e) => setPrazo(e.target.value)}
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            % manual (vazio usa etapas)
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              value={pct}
              onChange={(e) => setPct(e.target.value)}
              placeholder="Automático"
              className={`${INPUT_CLS} font-mono tabular-nums`}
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
              placeholder="Motivação ou critérios de conclusão"
              className={INPUT_CLS}
            />
          </label>
        </form>
      </section>

      <section className={CARD_CLS}>
        <h2 className="text-base font-semibold text-[#F8FAFC]">Suas metas ({metas.length})</h2>
        {metas.length === 0 ? (
          <p className="text-sm text-[#94A3B8]">
            Nenhuma meta pessoal cadastrada ainda.
          </p>
        ) : (
          <ul className="divide-y divide-[#1E293B]">
            {metas.map((m) => (
              <li key={m.id} className="py-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex-1 min-w-[220px] flex flex-col gap-1.5">
                    <ProgressBar label={m.nome} percent={calcProgressoMeta(m)} />
                    <p className="text-xs text-[#94A3B8]">
                      <span>{m.cat}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{m.status}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">até {br(m.prazo)}</span>
                      {m.obs ? ` · ${m.obs}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" className={BTN_LINK} onClick={() => startEdit(m)}>
                      Editar
                    </button>
                    <ConfirmDeleteButton
                      isPending={delId === m.id}
                      onRequest={() => setDelId(m.id)}
                      onCancel={() => setDelId(null)}
                      onConfirm={async () => {
                        setDelId(null);
                        await onDeleteMeta(m.id);
                      }}
                    />
                  </div>
                </div>

                {(m.etapas || []).length > 0 && (
                  <div className="flex flex-col gap-2 pt-1">
                    {m.etapas.map((et, idx) => (
                      <label
                        key={`${m.id}-${idx}`}
                        className="flex items-center gap-2.5 text-sm text-[#E2E8F0] cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={et.f}
                          onChange={(e) => handleToggleEtapa(m, idx, e.target.checked)}
                          className="w-4 h-4 accent-[#38BDF8] rounded"
                        />
                        <span className={et.f ? 'line-through text-[#94A3B8]' : ''}>{et.t}</span>
                      </label>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => handleAddEtapa(e, m)}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.etapaMax}
                    aria-label={`Nova etapa para ${m.nome}`}
                    value={novaEtapa[m.id] ?? ''}
                    onChange={(e) =>
                      setNovaEtapa((prev) => ({ ...prev, [m.id]: e.target.value }))
                    }
                    placeholder="Nova etapa"
                    className={`${INPUT_CLS} max-w-xs`}
                  />
                  <button type="submit" className={BTN_SECONDARY}>
                    Adicionar etapa
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
