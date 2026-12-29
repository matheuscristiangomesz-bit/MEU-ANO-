import { useEffect, useState, type FormEvent } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { BookOpen, Film, Search, Star, Tv } from 'lucide-react';
import {
  LIMITS,
  MIDIA_STATUS_LABELS,
  sanitizeHttpUrl,
  sanitizeOptStr,
  sanitizeStr,
  type MidiaItem,
  type MidiaStatus,
  type MidiaTipo,
  type PrefMidias,
} from '../../types';
import { db } from '../../lib/firebase';
import { br, iso } from '../../lib/date';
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

interface MidiaViewProps {
  uid: string;
  midias: MidiaItem[];
  prefs: Omit<PrefMidias, 'ownerId' | 'tipo'>;
  onSaveMidia: (
    payload: Omit<MidiaItem, 'id' | 'ownerId'>,
    editId?: string,
    capaDataUrl?: string | null
  ) => Promise<void>;
  onDeleteMidia: (item: MidiaItem) => Promise<void>;
  onSavePrefs: (prefs: Omit<PrefMidias, 'ownerId' | 'tipo'>) => Promise<void>;
  onNotify: (text: string, ok?: boolean) => void;
}

const SUBTABS: Array<{ id: MidiaTipo; label: string; icon: typeof BookOpen }> = [
  { id: 'livro', label: 'Livros', icon: BookOpen },
  { id: 'filme', label: 'Filmes', icon: Film },
  { id: 'serie', label: 'Séries', icon: Tv },
];

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const maxW = 240;
      const maxH = 360;
      let { width, height } = img;
      const scale = Math.min(maxW / width, maxH / height, 1);
      width = Math.max(1, Math.round(width * scale));
      height = Math.max(1, Math.round(height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas indisponível'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      if (dataUrl.length > LIMITS.capaDataUrlMax) {
        reject(new Error('Imagem muito grande mesmo após compressão.'));
        return;
      }
      resolve(dataUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível ler a imagem.'));
    };
    img.src = url;
  });
}

function MidiaCover({
  uid,
  item,
}: {
  uid: string;
  item: MidiaItem;
}) {
  const [src, setSrc] = useState<string | null>(item.capaUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (item.capaUrl) {
      setSrc(item.capaUrl);
      return;
    }
    if (!item.hasCapaUpload) {
      setSrc(null);
      return;
    }
    let cancelled = false;
    getDoc(doc(db, 'users', uid, 'midia_capas', item.id))
      .then((snap) => {
        if (!cancelled && snap.exists()) {
          const d = snap.data() as { dataUrl?: string };
          if (d.dataUrl) setSrc(d.dataUrl);
        }
      })
      .catch(() => {
        if (!cancelled) setSrc(null);
      });
    return () => {
      cancelled = true;
    };
  }, [uid, item.id, item.capaUrl, item.hasCapaUpload]);

  if (!src || failed) {
    const Icon = item.tipo === 'livro' ? BookOpen : item.tipo === 'filme' ? Film : Tv;
    return (
      <div className="w-16 h-24 rounded-lg bg-[#111827] border border-[#2A3750] flex items-center justify-center shrink-0">
        <Icon className="w-5 h-5 text-[#475569]" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`Capa de ${item.titulo}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-16 h-24 rounded-lg object-cover border border-[#2A3750] shrink-0"
    />
  );
}

export function MidiaView({
  uid,
  midias,
  prefs,
  onSaveMidia,
  onDeleteMidia,
  onSavePrefs,
  onNotify,
}: MidiaViewProps) {
  const [activeTipo, setActiveTipo] = useState<MidiaTipo>('livro');
  const [filterStatus, setFilterStatus] = useState<'todos' | MidiaStatus>('todos');
  const [filterGenero, setFilterGenero] = useState('todos');
  const [search, setSearch] = useState('');

  // Form
  const [editId, setEditId] = useState<string | null>(null);
  const [titulo, setTitulo] = useState('');
  const [status, setStatus] = useState<MidiaStatus>('quero');
  const [genero, setGenero] = useState('');
  const [inicio, setInicio] = useState('');
  const [termino, setTermino] = useState('');
  const [nota, setNota] = useState('');
  const [comentario, setComentario] = useState('');
  const [capaUrl, setCapaUrl] = useState('');
  const [capaDataUrl, setCapaDataUrl] = useState<string | null>(null);
  const [autor, setAutor] = useState('');
  const [paginasLidas, setPaginasLidas] = useState('');
  const [paginasTotal, setPaginasTotal] = useState('');
  const [temporada, setTemporada] = useState('');
  const [episodio, setEpisodio] = useState('');
  const [delId, setDelId] = useState<string | null>(null);

  // Annual goals form
  const [showGoals, setShowGoals] = useState(false);
  const [metaLivros, setMetaLivros] = useState(String(prefs.metaLivros));
  const [metaFilmes, setMetaFilmes] = useState(String(prefs.metaFilmes));
  const [metaSeries, setMetaSeries] = useState(String(prefs.metaSeries));

  const currentYear = String(new Date().getFullYear());
  const ofType = midias.filter((m) => m.tipo === activeTipo);
  const generos = [...new Set(ofType.map((m) => m.genero).filter((g): g is string => Boolean(g)))];

  const completedYearCount = (t: MidiaTipo) =>
    midias.filter(
      (m) =>
        m.tipo === t &&
        m.status === 'concluido' &&
        (m.termino?.startsWith(currentYear) || (!m.termino && true))
    ).length;

  const filtered = ofType
    .filter((m) => (filterStatus === 'todos' ? true : m.status === filterStatus))
    .filter((m) => (filterGenero === 'todos' ? true : m.genero === filterGenero))
    .filter((m) =>
      search.trim() ? m.titulo.toLowerCase().includes(search.trim().toLowerCase()) : true
    )
    .sort((a, b) => a.titulo.localeCompare(b.titulo));

  function resetForm() {
    setEditId(null);
    setTitulo('');
    setStatus('quero');
    setGenero('');
    setInicio('');
    setTermino('');
    setNota('');
    setComentario('');
    setCapaUrl('');
    setCapaDataUrl(null);
    setAutor('');
    setPaginasLidas('');
    setPaginasTotal('');
    setTemporada('');
    setEpisodio('');
  }

  function startEdit(item: MidiaItem) {
    setActiveTipo(item.tipo);
    setEditId(item.id);
    setTitulo(item.titulo);
    setStatus(item.status);
    setGenero(item.genero ?? '');
    setInicio(item.inicio ?? '');
    setTermino(item.termino ?? '');
    setNota(item.nota !== null ? String(item.nota) : '');
    setComentario(item.comentario ?? '');
    setCapaUrl(item.capaUrl ?? '');
    setCapaDataUrl(null);
    setAutor(item.autor ?? '');
    setPaginasLidas(item.paginasLidas !== null ? String(item.paginasLidas) : '');
    setPaginasTotal(item.paginasTotal !== null ? String(item.paginasTotal) : '');
    setTemporada(item.temporadaAtual !== null ? String(item.temporadaAtual) : '');
    setEpisodio(item.episodioAtual !== null ? String(item.episodioAtual) : '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleUploadCapa(file: File | null) {
    if (!file) {
      setCapaDataUrl(null);
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onNotify('Envie uma imagem JPEG, PNG ou WebP para a capa.');
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setCapaDataUrl(dataUrl);
      setCapaUrl('');
      onNotify('Capa carregada e otimizada.', true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao processar a imagem.');
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanTitulo = sanitizeStr(titulo, LIMITS.midiaTituloMax);
    if (!cleanTitulo) {
      onNotify('Informe o título.');
      return;
    }
    const cleanCapaUrl = capaUrl.trim() ? sanitizeHttpUrl(capaUrl) : null;
    if (capaUrl.trim() && !cleanCapaUrl) {
      onNotify('Informe uma URL de capa válida começando com http:// ou https://');
      return;
    }

    const existing = editId ? midias.find((m) => m.id === editId) : undefined;
    const optInt = (v: string, max: number): number | null => {
      if (!v.trim()) return null;
      const n = Math.round(Number(v));
      if (!Number.isFinite(n) || n < 0 || n > max) return null;
      return n;
    };

    const notaNum = optInt(nota, 5);
    const validNota = notaNum !== null && notaNum >= 1 && notaNum <= 5 ? notaNum : null;
    const effectiveTermino =
      status === 'concluido' && !termino ? iso() : termino.trim() || null;

    await onSaveMidia(
      {
        tipo: activeTipo,
        status,
        titulo: cleanTitulo,
        genero: sanitizeOptStr(genero, LIMITS.catMax),
        inicio: inicio.trim() || null,
        termino: effectiveTermino,
        nota: validNota,
        comentario: sanitizeOptStr(comentario, LIMITS.comentarioMax),
        capaUrl: capaDataUrl ? null : cleanCapaUrl,
        hasCapaUpload: Boolean(capaDataUrl || (!cleanCapaUrl && existing?.hasCapaUpload)),
        autor: activeTipo === 'livro' ? sanitizeOptStr(autor, 120) : null,
        paginasLidas: activeTipo === 'livro' ? optInt(paginasLidas, 50000) : null,
        paginasTotal: activeTipo === 'livro' ? optInt(paginasTotal, 50000) : null,
        temporadaAtual: activeTipo === 'serie' ? optInt(temporada, 200) : null,
        episodioAtual: activeTipo === 'serie' ? optInt(episodio, 2000) : null,
      },
      editId ?? undefined,
      capaDataUrl
    );
    resetForm();
  }

  async function handleSaveGoals(e: FormEvent) {
    e.preventDefault();
    await onSavePrefs({
      metaLivros: Math.max(0, Math.min(500, Math.round(Number(metaLivros)) || 0)),
      metaFilmes: Math.max(0, Math.min(1000, Math.round(Number(metaFilmes)) || 0)),
      metaSeries: Math.max(0, Math.min(500, Math.round(Number(metaSeries)) || 0)),
    });
    setShowGoals(false);
  }

  const goalsMap: Record<MidiaTipo, { done: number; goal: number; label: string }> = {
    livro: { done: completedYearCount('livro'), goal: prefs.metaLivros, label: `Livros em ${currentYear}` },
    filme: { done: completedYearCount('filme'), goal: prefs.metaFilmes, label: `Filmes em ${currentYear}` },
    serie: { done: completedYearCount('serie'), goal: prefs.metaSeries, label: `Séries em ${currentYear}` },
  };

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
            Livros, Filmes e Séries
          </h1>
          <p className="text-sm text-[#94A3B8]">
            Acompanhe leituras, filmes e séries com notas, progresso e metas anuais.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowGoals((v) => !v)}
          className={BTN_SECONDARY}
        >
          {showGoals ? 'Fechar metas' : 'Configurar metas anuais'}
        </button>
      </header>

      {/* Annual Goals Progress */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(['livro', 'filme', 'serie'] as const).map((t) => {
          const g = goalsMap[t];
          return (
            <section key={t} className={CARD_CLS}>
              <ProgressBar
                label={g.label}
                percent={g.goal > 0 ? (g.done / g.goal) * 100 : 0}
                valueText={`${g.done}/${g.goal}`}
                colorClass={t === 'livro' ? 'bg-[#38BDF8]' : t === 'filme' ? 'bg-[#16A34A]' : 'bg-[#2563EB]'}
              />
            </section>
          );
        })}
      </div>

      {showGoals && (
        <section className={CARD_CLS}>
          <h2 className="text-base font-semibold text-[#F8FAFC]">Metas anuais ({currentYear})</h2>
          <form onSubmit={handleSaveGoals} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <label className={LABEL_CLS}>
              Livros no ano
              <input
                type="number"
                min="0"
                max="500"
                value={metaLivros}
                onChange={(e) => setMetaLivros(e.target.value)}
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
            </label>
            <label className={LABEL_CLS}>
              Filmes no ano
              <input
                type="number"
                min="0"
                max="1000"
                value={metaFilmes}
                onChange={(e) => setMetaFilmes(e.target.value)}
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
            </label>
            <label className={LABEL_CLS}>
              Séries no ano
              <input
                type="number"
                min="0"
                max="500"
                value={metaSeries}
                onChange={(e) => setMetaSeries(e.target.value)}
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
            </label>
            <button type="submit" className={BTN_PRIMARY}>
              Salvar metas
            </button>
          </form>
        </section>
      )}

      {/* Internal Tabs */}
      <div
        role="tablist"
        aria-label="Tipo de mídia"
        className="flex items-center gap-1 p-1 bg-[#111827] border border-[#1E293B] rounded-lg w-fit"
      >
        {SUBTABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={activeTipo === id}
            onClick={() => {
              setActiveTipo(id);
              setFilterGenero('todos');
              if (!editId) resetForm();
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTipo === id
                ? 'bg-[#2563EB] text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Add / Edit Form */}
      <section className={CARD_CLS}>
        <h2 className="text-base font-semibold text-[#F8FAFC]">
          {editId ? 'Editar item' : `Adicionar ${activeTipo === 'livro' ? 'livro' : activeTipo === 'filme' ? 'filme' : 'série'}`}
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
              maxLength={LIMITS.midiaTituloMax}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Nome do título"
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Status
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as MidiaStatus)}
              className={INPUT_CLS}
            >
              {(Object.entries(MIDIA_STATUS_LABELS) as Array<[MidiaStatus, string]>).map(
                ([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                )
              )}
            </select>
          </label>
          <label className={LABEL_CLS}>
            Gênero (opcional)
            <input
              type="text"
              maxLength={LIMITS.catMax}
              value={genero}
              onChange={(e) => setGenero(e.target.value)}
              placeholder="Ex.: Ficção"
              className={INPUT_CLS}
            />
          </label>

          {activeTipo === 'livro' && (
            <>
              <label className={`${LABEL_CLS} lg:col-span-2`}>
                Autor (opcional)
                <input
                  type="text"
                  maxLength={120}
                  value={autor}
                  onChange={(e) => setAutor(e.target.value)}
                  placeholder="Nome do autor"
                  className={INPUT_CLS}
                />
              </label>
              <label className={LABEL_CLS}>
                Páginas lidas
                <input
                  type="number"
                  min="0"
                  max="50000"
                  value={paginasLidas}
                  onChange={(e) => setPaginasLidas(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </label>
              <label className={LABEL_CLS}>
                Total de páginas
                <input
                  type="number"
                  min="0"
                  max="50000"
                  value={paginasTotal}
                  onChange={(e) => setPaginasTotal(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </label>
            </>
          )}

          {activeTipo === 'serie' && (
            <>
              <label className={LABEL_CLS}>
                Temporada atual
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={temporada}
                  onChange={(e) => setTemporada(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </label>
              <label className={LABEL_CLS}>
                Episódio atual
                <input
                  type="number"
                  min="0"
                  max="2000"
                  value={episodio}
                  onChange={(e) => setEpisodio(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </label>
            </>
          )}

          <label className={LABEL_CLS}>
            Início (opcional)
            <input
              type="date"
              value={inicio}
              onChange={(e) => setInicio(e.target.value)}
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Término (opcional)
            <input
              type="date"
              value={termino}
              onChange={(e) => setTermino(e.target.value)}
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Nota (1 a 5)
            <select value={nota} onChange={(e) => setNota(e.target.value)} className={INPUT_CLS}>
              <option value="">Sem nota</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} / 5
                </option>
              ))}
            </select>
          </label>
          <label className={LABEL_CLS}>
            URL da capa (opcional)
            <input
              type="url"
              maxLength={500}
              value={capaUrl}
              onChange={(e) => {
                setCapaUrl(e.target.value);
                if (e.target.value) setCapaDataUrl(null);
              }}
              placeholder="https://..."
              className={INPUT_CLS}
            />
          </label>
          <label className={`${LABEL_CLS} sm:col-span-2`}>
            Ou enviar imagem de capa
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleUploadCapa(e.target.files?.[0] ?? null)}
              className="w-full text-xs text-[#94A3B8] file:mr-2 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#1E293B] file:text-[#F8FAFC] file:cursor-pointer"
            />
          </label>
          <label className={`${LABEL_CLS} sm:col-span-2 lg:col-span-4`}>
            Comentário (opcional)
            <input
              type="text"
              maxLength={LIMITS.comentarioMax}
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              placeholder="O que achou?"
              className={INPUT_CLS}
            />
          </label>

          <div className="sm:col-span-2 lg:col-span-4 flex items-center gap-2">
            <button type="submit" className={BTN_PRIMARY}>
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

      {/* Filters & List */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            Lista ({filtered.length})
          </h2>
          <div className="flex flex-wrap items-end gap-2">
            <label className={`${LABEL_CLS} w-48`}>
              Buscar por título
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-3" aria-hidden="true" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar..."
                  className={`${INPUT_CLS} pl-8`}
                />
              </div>
            </label>
            <label className={`${LABEL_CLS} w-40`}>
              Status
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as 'todos' | MidiaStatus)}
                className={INPUT_CLS}
              >
                <option value="todos">Todos</option>
                {(Object.entries(MIDIA_STATUS_LABELS) as Array<[MidiaStatus, string]>).map(
                  ([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  )
                )}
              </select>
            </label>
            <label className={`${LABEL_CLS} w-36`}>
              Gênero
              <select
                value={filterGenero}
                onChange={(e) => setFilterGenero(e.target.value)}
                className={INPUT_CLS}
              >
                <option value="todos">Todos</option>
                {generos.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-[#94A3B8]">
            Nenhum item encontrado nesta categoria.
          </p>
        ) : (
          <ul className="divide-y divide-[#1E293B]">
            {filtered.map((item) => {
              const pagePct =
                item.tipo === 'livro' &&
                item.paginasTotal &&
                item.paginasTotal > 0 &&
                item.paginasLidas !== null
                  ? (item.paginasLidas / item.paginasTotal) * 100
                  : null;
              return (
                <li key={item.id} className="py-4 flex items-start gap-4">
                  <MidiaCover uid={uid} item={item} />
                  <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-base font-semibold text-[#F8FAFC] truncate">
                          {item.titulo}
                        </p>
                        <p className="text-xs text-[#94A3B8]">
                          <span>{MIDIA_STATUS_LABELS[item.status]}</span>
                          {item.autor ? ` · ${item.autor}` : ''}
                          {item.genero ? ` · ${item.genero}` : ''}
                          {item.tipo === 'serie' &&
                          (item.temporadaAtual !== null || item.episodioAtual !== null)
                            ? ` · T${item.temporadaAtual ?? 1}E${item.episodioAtual ?? 1}`
                            : ''}
                          {item.inicio ? ` · Início ${br(item.inicio)}` : ''}
                          {item.termino ? ` · Fim ${br(item.termino)}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {item.nota !== null && (
                          <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-[#FBBF24] mr-2 tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-[#FBBF24]" aria-hidden="true" />
                            {item.nota}/5
                          </span>
                        )}
                        <button
                          type="button"
                          className={BTN_LINK}
                          onClick={() => startEdit(item)}
                        >
                          Editar
                        </button>
                        <ConfirmDeleteButton
                          isPending={delId === item.id}
                          onRequest={() => setDelId(item.id)}
                          onCancel={() => setDelId(null)}
                          onConfirm={async () => {
                            setDelId(null);
                            await onDeleteMidia(item);
                          }}
                        />
                      </div>
                    </div>

                    {pagePct !== null && (
                      <div className="max-w-xs">
                        <ProgressBar
                          label={`${item.paginasLidas} / ${item.paginasTotal} páginas`}
                          percent={pagePct}
                          colorClass="bg-[#38BDF8]"
                        />
                      </div>
                    )}
                    {item.comentario && (
                      <p className="text-xs text-[#CBD5E1] leading-relaxed">{item.comentario}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
