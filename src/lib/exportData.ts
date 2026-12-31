import type { AppDataState, PrefMidias, PrefNotificacoes, PrefPerfil } from '../types';

export interface ExportBundle {
  app: 'MEU ANO';
  exportedAt: string;
  user: {
    email: string | null;
    displayName: string | null;
  };
  preferencias: {
    perfil: Omit<PrefPerfil, 'ownerId' | 'tipo'>;
    aguaMetaMl: number;
    notificacoes: Omit<PrefNotificacoes, 'ownerId' | 'tipo'>;
    midias: Omit<PrefMidias, 'ownerId' | 'tipo'>;
  };
  dados: Omit<AppDataState, 'exames'>;
  examesNota: string;
}

export function downloadUserDataJson(params: {
  email: string | null;
  displayName: string | null;
  data: AppDataState;
  prefPerfil: Omit<PrefPerfil, 'ownerId' | 'tipo'>;
  metaAguaMl: number;
  prefNotif: Omit<PrefNotificacoes, 'ownerId' | 'tipo'>;
  prefMidias: Omit<PrefMidias, 'ownerId' | 'tipo'>;
}): void {
  const { exames: _encryptedExames, ...plainData } = params.data;
  const bundle: ExportBundle = {
    app: 'MEU ANO',
    exportedAt: new Date().toISOString(),
    user: {
      email: params.email,
      displayName: params.displayName,
    },
    preferencias: {
      perfil: params.prefPerfil,
      aguaMetaMl: params.metaAguaMl,
      notificacoes: params.prefNotif,
      midias: params.prefMidias,
    },
    dados: plainData,
    examesNota:
      'Por segurança, exames e laudos médicos são criptografados com a sua frase-chave e podem ser exportados descriptografados diretamente na aba Saúde.',
  };

  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const day = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `meu-ano-dados-${day}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
