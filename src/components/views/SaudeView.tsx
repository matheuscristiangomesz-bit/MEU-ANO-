import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Download, Eye, FileText, Lock, ShieldCheck, Trash2, Unlock } from 'lucide-react';
import {
  EXAME_TIPOS,
  LIMITS,
  safeId,
  type ExameAnexoMeta,
  type ExameDecryptedPayload,
  type ExameSaude,
  type SaudeVaultConfig,
} from '../../types';
import {
  checkVaultVerifier,
  createVaultVerifier,
  decryptBytes,
  decryptJson,
  deriveVaultKey,
  encryptBytes,
  encryptJson,
  generateSaltB64,
} from '../../lib/crypto';
import {
  db,
  friendlyFirestoreMessage,
  handleFirestoreError,
  OperationType,
} from '../../lib/firebase';
import { br, diasRestantes, iso } from '../../lib/date';
import { ConfirmDeleteButton } from '../ConfirmDeleteButton';
import {
  BTN_DANGER_LINK,
  BTN_LINK,
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
} from '../uiStyles';

interface SaudeViewProps {
  uid: string;
  exames: ExameSaude[];
  vaultConfig: SaudeVaultConfig | null;
  vaultConfigLoaded: boolean;
  onNotify: (text: string, ok?: boolean) => void;
}

const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

function addMonths(isoDate: string, months: number): string {
  const d = new Date(`${isoDate}T12:00:00`);
  d.setMonth(d.getMonth() + months);
  return iso(d);
}

export function SaudeView({
  uid,
  exames,
  vaultConfig,
  vaultConfigLoaded,
  onNotify,
}: SaudeViewProps) {
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [passConfirm, setPassConfirm] = useState('');
  const [lgpdAccepted, setLgpdAccepted] = useState(false);
  const [vaultBusy, setVaultBusy] = useState(false);
  const [vaultErr, setVaultErr] = useState<string | null>(null);

  const [decryptedMap, setDecryptedMap] = useState<Record<string, ExameDecryptedPayload>>({});
  const [anexoMetaMap, setAnexoMetaMap] = useState<Record<string, ExameAnexoMeta>>({});

  // Exam form
  const [editId, setEditId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<string>(EXAME_TIPOS[1]);
  const [data, setData] = useState(iso());
  const [periodicidade, setPeriodicidade] = useState('12');
  const [proximoCheckup, setProximoCheckup] = useState(() => addMonths(iso(), 12));
  const [medico, setMedico] = useState('');
  const [obs, setObs] = useState('');
  const [resultado, setResultado] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Filters
  const [filterTipo, setFilterTipo] = useState('todos');
  const [filterDe, setFilterDe] = useState('');
  const [filterAte, setFilterAte] = useState('');
  const [delId, setDelId] = useState<string | null>(null);
  const [wipeStep, setWipeStep] = useState(false);

  // Temporary blob preview (auto-revoked!)
  const [preview, setPreview] = useState<{ url: string; name: string; mime: string } | null>(null);
  const previewTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
      if (previewTimer.current !== null) window.clearTimeout(previewTimer.current);
    };
  }, [preview]);

  // Decrypt all exams whenever vaultKey or exames change
  useEffect(() => {
    if (!vaultKey) {
      setDecryptedMap({});
      setAnexoMetaMap({});
      return;
    }
    let cancelled = false;
    (async () => {
      const nextPayload: Record<string, ExameDecryptedPayload> = {};
      const nextMeta: Record<string, ExameAnexoMeta> = {};
      for (const ex of exames) {
        try {
          nextPayload[ex.id] = await decryptJson<ExameDecryptedPayload>(
            vaultKey,
            ex.encryptedPayload,
            ex.ivB64
          );
          if (ex.hasAnexo && ex.anexoMetaB64 && ex.anexoIvB64) {
            nextMeta[ex.id] = await decryptJson<ExameAnexoMeta>(
              vaultKey,
              ex.anexoMetaB64,
              ex.anexoIvB64
            );
          }
        } catch {
          nextPayload[ex.id] = {
            nome: 'Erro ao descriptografar',
            medico: '',
            obs: '',
            resultado: '',
          };
        }
      }
      if (!cancelled) {
        setDecryptedMap(nextPayload);
        setAnexoMetaMap(nextMeta);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [vaultKey, exames]);

  async function handleCreateVault(e: FormEvent) {
    e.preventDefault();
    setVaultErr(null);
    if (!lgpdAccepted) {
      setVaultErr('Leia e aceite o aviso de privacidade (LGPD) para criar o cofre.');
      return;
    }
    if (passphrase.length < 8) {
      setVaultErr('Use uma senha de pelo menos 8 caracteres para criptografar seus dados.');
      return;
    }
    if (passphrase !== passConfirm) {
      setVaultErr('As senhas não coincidem.');
      return;
    }
    setVaultBusy(true);
    try {
      const saltB64 = generateSaltB64();
      const key = await deriveVaultKey(passphrase, saltB64);
      const { verifyB64, verifyIvB64 } = await createVaultVerifier(key);
      await setDoc(doc(db, 'users', uid, 'saude_config', 'vault'), {
        ownerId: uid,
        saltB64,
        verifyB64,
        verifyIvB64,
        lgpdConsentAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setVaultKey(key);
      setPassphrase('');
      setPassConfirm('');
      onNotify('Cofre de saúde criptografado criado e desbloqueado.', true);
    } catch (err) {
      setVaultErr(friendlyFirestoreMessage(err));
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/saude_config/vault`);
    } finally {
      setVaultBusy(false);
    }
  }

  async function handleUnlockVault(e: FormEvent) {
    e.preventDefault();
    if (!vaultConfig) return;
    setVaultErr(null);
    setVaultBusy(true);
    try {
      const key = await deriveVaultKey(passphrase, vaultConfig.saltB64);
      const ok = await checkVaultVerifier(key, vaultConfig.verifyB64, vaultConfig.verifyIvB64);
      if (!ok) {
        setVaultErr('Senha incorreta. Tente novamente.');
        return;
      }
      setVaultKey(key);
      setPassphrase('');
    } catch {
      setVaultErr('Não foi possível desbloquear o cofre agora.');
    } finally {
      setVaultBusy(false);
    }
  }

  function handleLockVault() {
    if (preview?.url) URL.revokeObjectURL(preview.url);
    setPreview(null);
    setVaultKey(null);
    setPassphrase('');
    resetForm();
  }

  function resetForm() {
    setEditId(null);
    setNome('');
    setTipo(EXAME_TIPOS[1]);
    const today = iso();
    setData(today);
    setPeriodicidade('12');
    setProximoCheckup(addMonths(today, 12));
    setMedico('');
    setObs('');
    setResultado('');
    setSelectedFile(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  function startEdit(ex: ExameSaude) {
    const dec = decryptedMap[ex.id];
    setEditId(ex.id);
    setNome(dec?.nome ?? '');
    setTipo(ex.tipo);
    setData(ex.data);
    setPeriodicidade(String(ex.periodicidadeMeses));
    setProximoCheckup(ex.proximoCheckup ?? '');
    setMedico(dec?.medico ?? '');
    setObs(dec?.obs ?? '');
    setResultado(dec?.resultado ?? '');
    setSelectedFile(null);
    if (fileRef.current) fileRef.current.value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleFileChange(file: File | null) {
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!ALLOWED_MIME.includes(file.type)) {
      onNotify('Formato não suportado. Envie apenas PDF, JPEG, PNG ou WebP.');
      if (fileRef.current) fileRef.current.value = '';
      setSelectedFile(null);
      return;
    }
    if (file.size > LIMITS.exameMaxBytes) {
      onNotify('O arquivo deve ter no máximo 1,8 MB.');
      if (fileRef.current) fileRef.current.value = '';
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  }

  async function deleteChunksForExam(exameId: string) {
    const q = query(
      collection(db, 'users', uid, 'exames_arquivos'),
      where('ownerId', '==', uid),
      where('exameId', '==', exameId)
    );
    const snap = await getDocs(q);
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  }

  async function handleSaveExam(e: FormEvent) {
    e.preventDefault();
    if (!vaultKey) return;
    const cleanNome = nome.trim().slice(0, 120);
    if (!cleanNome) {
      onNotify('Informe o nome do exame ou consulta.');
      return;
    }
    setSaving(true);
    const id = editId ? safeId(editId) : safeId();
    const path = `users/${uid}/exames/${id}`;

    try {
      const payload: ExameDecryptedPayload = {
        nome: cleanNome,
        medico: medico.trim().slice(0, 160),
        obs: obs.trim().slice(0, 1000),
        resultado: resultado.trim().slice(0, 2000),
      };
      const encPayload = await encryptJson(vaultKey, payload);

      const existing = editId ? exames.find((x) => x.id === editId) : undefined;
      let hasAnexo = existing?.hasAnexo ?? false;
      let anexoMetaB64 = existing?.anexoMetaB64 ?? null;
      let anexoIvB64 = existing?.anexoIvB64 ?? null;
      let totalPartes = existing?.totalPartes ?? 0;

      if (selectedFile) {
        if (editId) {
          await deleteChunksForExam(id);
        }
        const buf = await selectedFile.arrayBuffer();
        const bytes = new Uint8Array(buf);
        const partsCount = Math.ceil(bytes.byteLength / LIMITS.exameChunkBytes);
        if (partsCount > LIMITS.exameMaxPartes) {
          throw new Error('Arquivo excede o limite de partes criptografadas.');
        }

        const metaObj: ExameAnexoMeta = {
          fileName: selectedFile.name.slice(0, 120),
          mimeType: selectedFile.type,
          size: selectedFile.size,
        };
        const encMeta = await encryptJson(vaultKey, metaObj);

        for (let i = 0; i < partsCount; i++) {
          const slice = bytes.subarray(
            i * LIMITS.exameChunkBytes,
            Math.min(bytes.byteLength, (i + 1) * LIMITS.exameChunkBytes)
          );
          const partCopy = new Uint8Array(new ArrayBuffer(slice.byteLength));
          partCopy.set(slice);
          const { cipherB64, ivB64 } = await encryptBytes(vaultKey, partCopy);
          const partId = `${id}_${i}`;
          await setDoc(doc(db, 'users', uid, 'exames_arquivos', partId), {
            ownerId: uid,
            exameId: id,
            parteIdx: i,
            cipherB64,
            ivB64,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        hasAnexo = true;
        anexoMetaB64 = encMeta.cipherB64;
        anexoIvB64 = encMeta.ivB64;
        totalPartes = partsCount;
      }

      const perNum = Math.max(0, Math.min(120, Math.round(Number(periodicidade) || 0)));
      const nextDate = proximoCheckup.trim() || null;

      if (editId) {
        await updateDoc(doc(db, 'users', uid, 'exames', id), {
          tipo,
          data,
          proximoCheckup: nextDate,
          periodicidadeMeses: perNum,
          encryptedPayload: encPayload.cipherB64,
          ivB64: encPayload.ivB64,
          hasAnexo,
          anexoMetaB64,
          anexoIvB64,
          totalPartes,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', uid, 'exames', id), {
          ownerId: uid,
          tipo,
          data,
          proximoCheckup: nextDate,
          periodicidadeMeses: perNum,
          encryptedPayload: encPayload.cipherB64,
          ivB64: encPayload.ivB64,
          hasAnexo,
          anexoMetaB64,
          anexoIvB64,
          totalPartes,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      resetForm();
      onNotify('Exame criptografado e salvo com segurança.', true);
    } catch (err) {
      onNotify(friendlyFirestoreMessage(err));
      handleFirestoreError(err, editId ? OperationType.UPDATE : OperationType.CREATE, path);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteExam(ex: ExameSaude) {
    try {
      if (ex.hasAnexo) {
        await deleteChunksForExam(ex.id);
      }
      await deleteDoc(doc(db, 'users', uid, 'exames', ex.id));
      onNotify('Exame excluído.', true);
    } catch (err) {
      onNotify(friendlyFirestoreMessage(err));
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/exames/${ex.id}`);
    }
  }

  async function handleOpenAttachment(ex: ExameSaude) {
    if (!vaultKey || !ex.hasAnexo) return;
    try {
      const q = query(
        collection(db, 'users', uid, 'exames_arquivos'),
        where('ownerId', '==', uid),
        where('exameId', '==', ex.id)
      );
      const snap = await getDocs(q);
      const sorted = snap.docs
        .map((d) => d.data() as { parteIdx: number; cipherB64: string; ivB64: string })
        .sort((a, b) => a.parteIdx - b.parteIdx);

      const decryptedChunks: Uint8Array[] = [];
      let totalLen = 0;
      for (const part of sorted) {
        const bytes = await decryptBytes(vaultKey, part.cipherB64, part.ivB64);
        decryptedChunks.push(bytes);
        totalLen += bytes.byteLength;
      }

      const merged = new Uint8Array(new ArrayBuffer(totalLen));
      let offset = 0;
      for (const ch of decryptedChunks) {
        merged.set(ch, offset);
        offset += ch.byteLength;
      }

      const meta = anexoMetaMap[ex.id] || {
        fileName: 'laudo',
        mimeType: 'application/octet-stream',
        size: totalLen,
      };
      const blob = new Blob([merged], { type: meta.mimeType });
      const tempUrl = URL.createObjectURL(blob);

      if (preview?.url) URL.revokeObjectURL(preview.url);
      if (previewTimer.current !== null) window.clearTimeout(previewTimer.current);

      setPreview({ url: tempUrl, name: meta.fileName, mime: meta.mimeType });
      // Auto-revoke temporary link after 3 minutes
      previewTimer.current = window.setTimeout(() => {
        URL.revokeObjectURL(tempUrl);
        setPreview(null);
      }, 180_000);
    } catch {
      onNotify('Não foi possível abrir o anexo criptografado.');
    }
  }

  function handleExportJson() {
    if (!vaultKey) return;
    const exported = exames.map((ex) => ({
      id: ex.id,
      tipo: ex.tipo,
      data: ex.data,
      proximoCheckup: ex.proximoCheckup,
      periodicidadeMeses: ex.periodicidadeMeses,
      dados: decryptedMap[ex.id] ?? null,
      possuiAnexo: ex.hasAnexo,
      anexo: anexoMetaMap[ex.id] ?? null,
    }));
    const blob = new Blob(
      [JSON.stringify({ exportadoEm: new Date().toISOString(), exames: exported }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meu-ano-saude-${iso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Exportação concluída.', true);
  }

  async function handleWipeAllHealthData() {
    try {
      const filesSnap = await getDocs(
        query(collection(db, 'users', uid, 'exames_arquivos'), where('ownerId', '==', uid))
      );
      await Promise.all(filesSnap.docs.map((d) => deleteDoc(d.ref)));

      const examsSnap = await getDocs(
        query(collection(db, 'users', uid, 'exames'), where('ownerId', '==', uid))
      );
      await Promise.all(examsSnap.docs.map((d) => deleteDoc(d.ref)));

      await deleteDoc(doc(db, 'users', uid, 'saude_config', 'vault'));
      setVaultKey(null);
      setWipeStep(false);
      onNotify('Todos os dados de saúde foram apagados permanentemente.', true);
    } catch (err) {
      onNotify(friendlyFirestoreMessage(err));
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/saude_config/vault`);
    }
  }

  if (!vaultConfigLoaded) {
    return (
      <div className="flex flex-col gap-4 view-enter">
        <h1 className="text-2xl font-bold text-[#F8FAFC]">Check-up laboral</h1>
        <p className="text-sm text-[#94A3B8]">Carregando cofre de saúde...</p>
      </div>
    );
  }

  // First-use LGPD privacy notice & vault setup
  if (!vaultConfig) {
    return (
      <div className="flex flex-col gap-5 view-enter max-w-2xl">
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Check-up laboral</h1>
          <p className="text-sm text-[#94A3B8]">
            Cofre privado e criptografado para exames, consultas e laudos médicos.
          </p>
        </header>

        <section className={CARD_CLS}>
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#4ADE80] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex flex-col gap-2 text-sm text-[#CBD5E1] leading-relaxed">
              <h2 className="text-base font-semibold text-[#F8FAFC]">
                Aviso de privacidade e LGPD (dados sensíveis)
              </h2>
              <p>
                Os nomes dos exames, médicos, observações, resultados e arquivos anexos (PDF ou
                imagens) são <strong className="text-[#F8FAFC]">criptografados no seu próprio aparelho</strong>{' '}
                (AES-256-GCM) antes de serem enviados ao banco de dados. Apenas a categoria e as
                datas ficam visíveis para lembretes de renovação e filtros.
              </p>
              <p>
                Sua senha do cofre nunca é enviada para servidores e{' '}
                <strong className="text-[#F8FAFC]">não pode ser recuperada</strong> se for perdida.
                Você pode exportar ou apagar permanentemente todos os seus dados de saúde a
                qualquer momento.
              </p>
              <p>
                Nunca há links públicos para seus laudos: ao abrir um anexo, o arquivo é
                descriptografado localmente em um link temporário que expira em poucos minutos.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateVault} className="flex flex-col gap-3 border-t border-[#1E293B] pt-4">
            <label className="flex items-start gap-2.5 text-sm text-[#E2E8F0] cursor-pointer">
              <input
                type="checkbox"
                checked={lgpdAccepted}
                onChange={(e) => setLgpdAccepted(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[#38BDF8]"
              />
              <span>
                Concordo com o armazenamento criptografado dos meus dados pessoais sensíveis de
                saúde para uso exclusivo meu, nos termos da LGPD.
              </span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className={LABEL_CLS}>
                Crie a senha do cofre (mín. 8 caracteres)
                <input
                  type="password"
                  required
                  minLength={8}
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  className={INPUT_CLS}
                />
              </label>
              <label className={LABEL_CLS}>
                Confirmar senha
                <input
                  type="password"
                  required
                  minLength={8}
                  value={passConfirm}
                  onChange={(e) => setPassConfirm(e.target.value)}
                  className={INPUT_CLS}
                />
              </label>
            </div>

            {vaultErr && <p className="text-sm text-[#FCA5A5]">{vaultErr}</p>}

            <div>
              <button type="submit" disabled={vaultBusy} className={BTN_PRIMARY}>
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>{vaultBusy ? 'Criando cofre...' : 'Criar cofre criptografado'}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    );
  }

  // Vault locked state
  if (!vaultKey) {
    const upcomingCount = exames.filter(
      (ex) => ex.proximoCheckup && diasRestantes(ex.proximoCheckup) <= 30
    ).length;

    return (
      <div className="flex flex-col gap-5 view-enter max-w-lg">
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Check-up laboral</h1>
          <p className="text-sm text-[#94A3B8]">
            Seus exames estão protegidos por criptografia AES-256-GCM.
          </p>
        </header>

        <section className={CARD_CLS}>
          <div className="flex items-center gap-2 text-sm text-[#E2E8F0]">
            <Lock className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
            <span>
              Cofre bloqueado · {exames.length} registro(s)
              {upcomingCount > 0 ? ` · ${upcomingCount} lembrete(s) próximo(s)` : ''}
            </span>
          </div>
          <form onSubmit={handleUnlockVault} className="flex flex-col gap-3">
            <label className={LABEL_CLS}>
              Senha do cofre de saúde
              <input
                type="password"
                required
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Digite sua senha"
                className={INPUT_CLS}
              />
            </label>
            {vaultErr && <p className="text-sm text-[#FCA5A5]">{vaultErr}</p>}
            <button type="submit" disabled={vaultBusy} className={BTN_PRIMARY}>
              <Unlock className="w-4 h-4" aria-hidden="true" />
              <span>{vaultBusy ? 'Desbloqueando...' : 'Desbloquear cofre'}</span>
            </button>
          </form>

          <div className="border-t border-[#1E293B] pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
            <span>Esqueceu a senha ou quer exercer o direito de exclusão?</span>
            {wipeStep ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className={BTN_DANGER_LINK}
                  onClick={() => void handleWipeAllHealthData()}
                >
                  Confirmar apagar tudo
                </button>
                <button type="button" className={BTN_LINK} onClick={() => setWipeStep(false)}>
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={BTN_DANGER_LINK}
                onClick={() => setWipeStep(true)}
              >
                Apagar todos os dados de saúde
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  // Unlocked Vault View
  const filteredExames = exames
    .filter((ex) => (filterTipo === 'todos' ? true : ex.tipo === filterTipo))
    .filter((ex) => (!filterDe || ex.data >= filterDe) && (!filterAte || ex.data <= filterAte))
    .sort((a, b) => b.data.localeCompare(a.data));

  const upcomingReminders = exames
    .filter((ex) => ex.proximoCheckup && diasRestantes(ex.proximoCheckup) <= 45)
    .sort((a, b) => (a.proximoCheckup || '').localeCompare(b.proximoCheckup || ''));

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Check-up laboral</h1>
          <p className="text-sm text-[#94A3B8]">
            Cofre desbloqueado · Dados sensíveis criptografados em repouso (AES-256-GCM).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleExportJson} className={BTN_SECONDARY}>
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Exportar JSON</span>
          </button>
          <button type="button" onClick={handleLockVault} className={BTN_SECONDARY}>
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>Bloquear cofre</span>
          </button>
        </div>
      </header>

      {upcomingReminders.length > 0 && (
        <section className={CARD_CLS}>
          <h2 className="text-sm font-semibold text-[#FBBF24]">
            Lembretes de renovação e próximo check-up
          </h2>
          <ul className="divide-y divide-[#1E293B]">
            {upcomingReminders.map((ex) => {
              const d = diasRestantes(ex.proximoCheckup!);
              const dec = decryptedMap[ex.id];
              return (
                <li key={ex.id} className="py-2 flex flex-wrap justify-between gap-2 text-sm">
                  <span className="text-[#F8FAFC]">
                    {dec?.nome || ex.tipo}{' '}
                    <span className="text-xs text-[#94A3B8]">· {ex.tipo}</span>
                  </span>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      d < 0 ? 'text-[#F87171]' : 'text-[#FBBF24]'
                    }`}
                  >
                    {br(ex.proximoCheckup!)} ·{' '}
                    {d < 0 ? `Vencido há ${Math.abs(d)} dia(s)` : `Em ${d} dia(s)`}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Temporary attachment viewer */}
      {preview && (
        <section className={CARD_CLS}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#F8FAFC] truncate">
              Visualização temporária: {preview.name}
            </h2>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={preview.url}
                download={preview.name}
                className={BTN_LINK}
              >
                Baixar
              </a>
              <button
                type="button"
                className={BTN_SECONDARY}
                onClick={() => {
                  URL.revokeObjectURL(preview.url);
                  setPreview(null);
                }}
              >
                Fechar
              </button>
            </div>
          </div>
          {preview.mime.startsWith('image/') ? (
            <img
              src={preview.url}
              alt={preview.name}
              className="max-h-[420px] w-auto object-contain rounded-lg border border-[#1E293B]"
            />
          ) : (
            <iframe
              src={preview.url}
              title={preview.name}
              className="w-full h-[420px] rounded-lg border border-[#1E293B] bg-[#090D16]"
            />
          )}
          <p className="text-[11px] text-[#64748B]">
            Link local temporário — expira automaticamente em 3 minutos ou ao fechar.
          </p>
        </section>
      )}

      {/* Add / Edit Exam */}
      <section className={CARD_CLS}>
        <h2 className="text-base font-semibold text-[#F8FAFC]">
          {editId ? 'Editar exame ou consulta' : 'Cadastrar exame ou consulta'}
        </h2>
        <form
          onSubmit={handleSaveExam}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
        >
          <label className={`${LABEL_CLS} lg:col-span-2`}>
            Nome do exame ou consulta
            <input
              type="text"
              required
              maxLength={120}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: ASO Periódico 2026"
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Tipo
            <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={INPUT_CLS}>
              {EXAME_TIPOS.map((t) => (
                <option key={t} value={t}>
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
              onChange={(e) => {
                const v = e.target.value;
                setData(v);
                const pm = Math.round(Number(periodicidade) || 0);
                if (v && pm > 0) setProximoCheckup(addMonths(v, pm));
              }}
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Médico ou laboratório
            <input
              type="text"
              maxLength={160}
              value={medico}
              onChange={(e) => setMedico(e.target.value)}
              placeholder="Ex.: Clínica Saúde"
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Renovação (meses)
            <select
              value={periodicidade}
              onChange={(e) => {
                setPeriodicidade(e.target.value);
                const pm = Number(e.target.value);
                if (data && pm > 0) setProximoCheckup(addMonths(data, pm));
                else setProximoCheckup('');
              }}
              className={INPUT_CLS}
            >
              <option value="0">Sem renovação</option>
              <option value="6">A cada 6 meses</option>
              <option value="12">Anual (12 meses)</option>
              <option value="24">A cada 24 meses</option>
            </select>
          </label>
          <label className={LABEL_CLS}>
            Próximo check-up (opcional)
            <input
              type="date"
              value={proximoCheckup}
              onChange={(e) => setProximoCheckup(e.target.value)}
              className={INPUT_CLS}
            />
          </label>
          <label className={LABEL_CLS}>
            Anexo (PDF ou imagem, máx. 1,8 MB)
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              className="w-full text-xs text-[#94A3B8] file:mr-2 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#1E293B] file:text-[#F8FAFC] file:cursor-pointer"
            />
          </label>
          <label className={`${LABEL_CLS} sm:col-span-2`}>
            Resultado (criptografado)
            <input
              type="text"
              maxLength={2000}
              value={resultado}
              onChange={(e) => setResultado(e.target.value)}
              placeholder="Ex.: Apto / valores dentro da referência"
              className={INPUT_CLS}
            />
          </label>
          <label className={`${LABEL_CLS} sm:col-span-2`}>
            Observações (criptografado)
            <input
              type="text"
              maxLength={1000}
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Anotações particulares"
              className={INPUT_CLS}
            />
          </label>
          <div className="sm:col-span-2 lg:col-span-4 flex items-center gap-2">
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? 'Criptografando e salvando...' : editId ? 'Salvar exame' : 'Cadastrar exame'}
            </button>
            {editId && (
              <button type="button" onClick={resetForm} className={BTN_LINK}>
                Cancelar
              </button>
            )}
            {selectedFile && (
              <span className="text-xs text-[#94A3B8] truncate">
                Anexo selecionado: {selectedFile.name}
              </span>
            )}
          </div>
        </form>
      </section>

      {/* Filters & History */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            Histórico ({filteredExames.length})
          </h2>
          <div className="flex flex-wrap items-end gap-2">
            <label className={`${LABEL_CLS} w-44`}>
              Tipo
              <select
                value={filterTipo}
                onChange={(e) => setFilterTipo(e.target.value)}
                className={INPUT_CLS}
              >
                <option value="todos">Todos os tipos</option>
                {EXAME_TIPOS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className={`${LABEL_CLS} w-36`}>
              De
              <input
                type="date"
                value={filterDe}
                onChange={(e) => setFilterDe(e.target.value)}
                className={INPUT_CLS}
              />
            </label>
            <label className={`${LABEL_CLS} w-36`}>
              Até
              <input
                type="date"
                value={filterAte}
                onChange={(e) => setFilterAte(e.target.value)}
                className={INPUT_CLS}
              />
            </label>
          </div>
        </div>

        {filteredExames.length === 0 ? (
          <p className="text-sm text-[#94A3B8]">
            Nenhum exame encontrado para os filtros aplicados.
          </p>
        ) : (
          <ul className="divide-y divide-[#1E293B]">
            {filteredExames.map((ex) => {
              const dec = decryptedMap[ex.id];
              const meta = anexoMetaMap[ex.id];
              return (
                <li key={ex.id} className="py-3.5 flex flex-col gap-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#F8FAFC]">
                        {dec?.nome || 'Descriptografando...'}
                      </p>
                      <p className="text-xs text-[#94A3B8] mt-0.5">
                        <span>{ex.tipo}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">{br(ex.data)}</span>
                        {dec?.medico ? ` · ${dec.medico}` : ''}
                        {ex.proximoCheckup ? ` · Próx.: ${br(ex.proximoCheckup)}` : ''}
                      </p>
                      {dec?.resultado && (
                        <p className="text-xs text-[#E2E8F0] mt-1">
                          <span className="text-[#94A3B8]">Resultado:</span> {dec.resultado}
                        </p>
                      )}
                      {dec?.obs && <p className="text-xs text-[#94A3B8] mt-0.5">{dec.obs}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 shrink-0">
                      {ex.hasAnexo && (
                        <button
                          type="button"
                          onClick={() => void handleOpenAttachment(ex)}
                          className={BTN_LINK}
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{meta?.fileName ? 'Abrir anexo' : 'Ver laudo'}</span>
                        </button>
                      )}
                      <button type="button" className={BTN_LINK} onClick={() => startEdit(ex)}>
                        Editar
                      </button>
                      <ConfirmDeleteButton
                        isPending={delId === ex.id}
                        onRequest={() => setDelId(ex.id)}
                        onCancel={() => setDelId(null)}
                        onConfirm={async () => {
                          setDelId(null);
                          await handleDeleteExam(ex);
                        }}
                      />
                    </div>
                  </div>
                  {ex.hasAnexo && meta && (
                    <div className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {meta.fileName} · {(meta.size / 1024).toFixed(0)} KB (criptografado)
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/* LGPD erase all */}
        <div className="border-t border-[#1E293B] pt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
          <span>LGPD: você pode exportar ou excluir permanentemente todo o seu histórico de saúde.</span>
          {wipeStep ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={BTN_DANGER_LINK}
                onClick={() => void handleWipeAllHealthData()}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Confirmar exclusão total</span>
              </button>
              <button type="button" className={BTN_LINK} onClick={() => setWipeStep(false)}>
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={BTN_DANGER_LINK}
              onClick={() => setWipeStep(true)}
            >
              Apagar todos os dados de saúde
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
