import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import type { Etapa, MetaCategoria, MetaPessoal, MetaStatus } from '../../types';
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
    payload: Omit<MetaPessoal, 'id' | 'ownerId'>,
    editId?: string
  ) => Promise<void>;
  onUpdateEtapas: (meta: MetaPessoal, etapas: Etapa[]) => Promise<void>;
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
  const [editEtapas, setEditEtapas] = useState<Etapa[]>([]);
  const [editNovaEtapa, setEditNovaEtapa] = useState('');
  const [delEtapaIdx, setDelEtapaIdx] = useState<number | null>(null);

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
    setEditEtapas([]);
    setEditNovaEtapa('');
    setDelEtapaIdx(null);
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
    setEditEtapas((item.etapas || []).map((e) => ({ ...e })));
    setEditNovaEtapa('');
    setDelEtapaIdx(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function moveEditEtapa(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= editEtapas.length) return;
    setDelEtapaIdx(null);
    setEditEtapas((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  }

  function renameEditEtapa(index: number, value: string) {
    setEditEtapas((prev) =>
      prev.map((et, i) => (i === index ? { ...et, t: value.slice(0, LIMITS.etapaMax) } : et))
    );
  }

  function toggleEditEtapa(index: number, checked: boolean) {
    setEditEtapas((prev) =>
      prev.map((et, i) => (i === index ? { ...et, f: checked } : et))
    );
  }

  function confirmDeleteEditEtapa(index: number) {
    setEditEtapas((prev) => prev.filter((_, i) => i !== index));
    setDelEtapaIdx(null);
  }

  function addEtapaInEdit() {
    const text = sanitizeStr(editNovaEtapa, LIMITS.etapaMax);
    if (!text) return;
    if (editEtapas.length >= LIMITS.etapasMax) {
      onNotify('Limite de 100 etapas por meta atingido.');
      return;
    }
    setEditEtapas((prev) => [...prev, { t: text, f: false }]);
    setEditNovaEtapa('');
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

    const cleanedEtapas = editId
      ? editEtapas
          .map((et) => ({ t: sanitizeStr(et.t, LIMITS.etapaMax), f: Boolean(et.f) }))
          .filter((et) => et.t.length > 0)
      : [];

    await onSaveMeta(
      {
        nome: cleanNome,
        obs: sanitizeOptStr(obs, LIMITS.obsMax),
        cat,
        ini,
        prazo,
        status,
        pct: pctValue,
        etapas: cleanedEtapas,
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

  const editPreviewPct = calcProgressoMeta({
    pct: pct.trim() !== '' && Number.isFinite(Number(pct)) ? Math.max(0, Math.min(100, Number(pct))) : null,
    etapas: editEtapas,
  });

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Metas pessoais</h1>
        <p className="text-sm text-[#94A3B8]">
          Defina objetivos, gerencie etapas (renomear, reordenar e excluir) e acompanhe o progresso.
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

          {editId && (
            <div className="sm:col-span-2 lg:col-span-4 border-t border-[#1E293B] pt-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#F8FAFC]">
                  Etapas desta meta ({editEtapas.length})
                </h3>
                <span className="text-xs font-mono text-[#94A3B8] tabular-nums">
                  Progresso estimado: {Math.round(editPreviewPct)}%
                </span>
              </div>

              {editEtapas.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">
                  Nenhuma etapa cadastrada. Sem etapas, a meta usará o percentual manual ou ficará em 0%.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {editEtapas.map((et, idx) => (
                    <li
                      key={idx}
                      className="flex flex-wrap sm:flex-nowrap items-center gap-2 py-1.5 border-b border-[#1E293B]/70 last:border-b-0"
                    >
                      <input
                        type="checkbox"
                        checked={et.f}
                        aria-label={`Marcar etapa ${idx + 1} como concluída`}
                        onChange={(e) => toggleEditEtapa(idx, e.target.checked)}
                        className="w-4 h-4 accent-[#38BDF8] shrink-0"
                      />
                      <input
                        type="text"
                        value={et.t}
                        maxLength={LIMITS.etapaMax}
                        aria-label={`Texto da etapa ${idx + 1}`}
                        onChange={(e) => renameEditEtapa(idx, e.target.value)}
                        className={`${INPUT_CLS} flex-1 py-1.5`}
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveEditEtapa(idx, -1)}
                          aria-label="Mover etapa para cima"
                          className="p-2 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === editEtapas.length - 1}
                          onClick={() => moveEditEtapa(idx, 1)}
                          aria-label="Mover etapa para baixo"
                          className="p-2 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <ConfirmDeleteButton
                          isPending={delEtapaIdx === idx}
                          onRequest={() => setDelEtapaIdx(idx)}
                          onCancel={() => setDelEtapaIdx(null)}
                          onConfirm={() => confirmDeleteEditEtapa(idx)}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  maxLength={LIMITS.etapaMax}
                  value={editNovaEtapa}
                  onChange={(e) => setEditNovaEtapa(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addEtapaInEdit();
                    }
                  }}
                  placeholder="Adicionar nova etapa..."
                  className={`${INPUT_CLS} max-w-sm`}
                />
                <button
                  type="button"
                  onClick={addEtapaInEdit}
                  className={BTN_SECONDARY}
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Incluir etapa</span>
                </button>
              </div>
              <p className="text-[11px] text-[#64748B]">
                Clique em &ldquo;Salvar&rdquo; acima para gravar as alterações nas etapas e na meta.
              </p>
            </div>
          )}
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
                        if (editId === m.id) resetForm();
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
                      setNovaEtapa((prev) => ({ ...prev, [metaKey(m)]: e.target.value }))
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

function metaKey(m: MetaPessoal): string {
  return m.id;
}
