import { useState, type FormEvent } from 'react';
import { Bell, BellOff, BellRing } from 'lucide-react';
import type { PrefNotificacoes, TabId } from '../../types';
import type { AppNotification } from '../../lib/notifications';
import { dispatchBrowserNotifications, isWithinQuietHours, nowHHMM } from '../../lib/notifications';
import { BTN_LINK, BTN_PRIMARY, BTN_SECONDARY, CARD_CLS, INPUT_CLS, LABEL_CLS } from '../uiStyles';

interface NotificacoesViewProps {
  prefs: Omit<PrefNotificacoes, 'ownerId' | 'tipo'>;
  notifications: AppNotification[];
  onSavePrefs: (prefs: Omit<PrefNotificacoes, 'ownerId' | 'tipo'>) => Promise<void>;
  onNavigate: (tab: TabId) => void;
  onNotify: (text: string, ok?: boolean) => void;
}

export function NotificacoesView({
  prefs,
  notifications,
  onSavePrefs,
  onNavigate,
  onNotify,
}: NotificacoesViewProps) {
  const [form, setForm] = useState(prefs);
  const [permission, setPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const quietNow = isWithinQuietHours(nowHHMM(), form.silencioInicio, form.silencioFim);

  async function requestPushPermission() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onNotify('Este navegador não oferece suporte a notificações push.');
      return;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === 'granted') {
      onNotify('Notificações ativadas neste dispositivo.', true);
      await dispatchBrowserNotifications(notifications.slice(0, 1), form);
    } else if (result === 'denied') {
      onNotify('Permissão bloqueada. Você pode liberá-la nas configurações do navegador.');
    }
  }

  async function handleSendTest() {
    if (permission !== 'granted') {
      onNotify('Ative as notificações primeiro para testar.');
      return;
    }
    try {
      const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
      if (reg) {
        await reg.showNotification('MEU ANO — Teste', {
          body: 'As notificações estão funcionando neste aparelho.',
          icon: '/pwa-192x192.png',
          tag: 'meu-ano-test',
        });
      } else {
        new Notification('MEU ANO — Teste', {
          body: 'As notificações estão funcionando neste aparelho.',
          icon: '/pwa-192x192.png',
        });
      }
      onNotify('Notificação de teste enviada.', true);
    } catch {
      onNotify('Não foi possível exibir a notificação de teste.');
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const limitVal = Math.max(1, Math.min(30, Math.round(form.limiteDiario) || 6));
    await onSavePrefs({ ...form, limiteDiario: limitVal });
  }

  return (
    <div className="flex flex-col gap-5 view-enter">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Notificações</h1>
        <p className="text-sm text-[#94A3B8]">
          Centro de lembretes dentro do app e configurações de alertas push no navegador e celular (PWA).
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Centro de Notificações */}
        <section className={`${CARD_CLS} lg:col-span-6`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#F8FAFC]">
              Centro de notificações ({notifications.length})
            </h2>
            {quietNow && (
              <span className="text-xs text-[#FBBF24]">Horário de silêncio ativo</span>
            )}
          </div>

          {notifications.length === 0 ? (
            <p className="text-sm text-[#94A3B8]">
              Tudo em dia por aqui. Não há lembretes pendentes no momento.
            </p>
          ) : (
            <ul className="divide-y divide-[#1E293B]">
              {notifications.map((n) => (
                <li key={n.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium ${
                        n.severity === 'warn' ? 'text-[#FBBF24]' : 'text-[#F8FAFC]'
                      }`}
                    >
                      {n.title}
                    </p>
                    <p className="text-xs text-[#94A3B8] mt-0.5">{n.body}</p>
                  </div>
                  <button
                    type="button"
                    className={BTN_LINK}
                    onClick={() => onNavigate(n.tab)}
                  >
                    Abrir
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Preferências e permissão PWA */}
        <section className={`${CARD_CLS} lg:col-span-6`}>
          <h2 className="text-base font-semibold text-[#F8FAFC]">Permissão no dispositivo</h2>
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111827] border border-[#1E293B] rounded-lg p-3.5">
            <div className="flex items-center gap-2.5 text-sm">
              {permission === 'granted' ? (
                <BellRing className="w-4 h-4 text-[#4ADE80] shrink-0" aria-hidden="true" />
              ) : permission === 'denied' ? (
                <BellOff className="w-4 h-4 text-[#F87171] shrink-0" aria-hidden="true" />
              ) : (
                <Bell className="w-4 h-4 text-[#38BDF8] shrink-0" aria-hidden="true" />
              )}
              <span className="text-[#E2E8F0]">
                {permission === 'granted'
                  ? 'Notificações permitidas neste aparelho'
                  : permission === 'denied'
                  ? 'Permissão bloqueada no navegador'
                  : permission === 'unsupported'
                  ? 'Notificações push indisponíveis neste navegador'
                  : 'Permissão ainda não solicitada'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {permission !== 'granted' && permission !== 'unsupported' && (
                <button
                  type="button"
                  onClick={() => void requestPushPermission()}
                  className={BTN_PRIMARY}
                >
                  Ativar notificações
                </button>
              )}
              {permission === 'granted' && (
                <button
                  type="button"
                  onClick={() => void handleSendTest()}
                  className={BTN_SECONDARY}
                >
                  Enviar teste
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleSave} className="flex flex-col gap-3 border-t border-[#1E293B] pt-4">
            <h3 className="text-sm font-semibold text-[#F8FAFC]">Tipos de aviso</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
              {(
                [
                  ['tarefas', 'Tarefas próximas ou atrasadas'],
                  ['compromissos', 'Compromissos do dia'],
                  ['habitos', 'Hábitos pendentes'],
                  ['agua', 'Meta de água'],
                  ['resumoDiario', 'Resumo diário opcional'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2.5 text-[#E2E8F0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form[key]}
                    onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.checked }))}
                    className="w-4 h-4 accent-[#38BDF8]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <label className={LABEL_CLS}>
                Resumo às
                <input
                  type="time"
                  value={form.resumoHorario}
                  onChange={(e) => setForm((p) => ({ ...p, resumoHorario: e.target.value }))}
                  className={INPUT_CLS}
                />
              </label>
              <label className={LABEL_CLS}>
                Silêncio início
                <input
                  type="time"
                  value={form.silencioInicio}
                  onChange={(e) => setForm((p) => ({ ...p, silencioInicio: e.target.value }))}
                  className={INPUT_CLS}
                />
              </label>
              <label className={LABEL_CLS}>
                Silêncio fim
                <input
                  type="time"
                  value={form.silencioFim}
                  onChange={(e) => setForm((p) => ({ ...p, silencioFim: e.target.value }))}
                  className={INPUT_CLS}
                />
              </label>
              <label className={LABEL_CLS}>
                Máx. por dia
                <input
                  type="number"
                  min="1"
                  max="30"
                  value={form.limiteDiario}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, limiteDiario: Math.round(Number(e.target.value)) || 6 }))
                  }
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </label>
            </div>

            <div className="pt-1">
              <button type="submit" className={BTN_PRIMARY}>
                Salvar preferências
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
