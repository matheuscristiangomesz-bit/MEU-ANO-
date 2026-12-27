import { BTN_DANGER_LINK, BTN_LINK } from './uiStyles';

interface ConfirmDeleteButtonProps {
  isPending: boolean;
  onRequest: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDeleteButton({
  isPending,
  onRequest,
  onConfirm,
  onCancel,
}: ConfirmDeleteButtonProps) {
  if (isPending) {
    return (
      <div className="inline-flex items-center gap-1">
        <button type="button" onClick={onConfirm} className={BTN_DANGER_LINK}>
          Confirmar
        </button>
        <button type="button" onClick={onCancel} className={BTN_LINK}>
          Cancelar
        </button>
      </div>
    );
  }
  return (
    <button type="button" onClick={onRequest} className={BTN_DANGER_LINK}>
      Excluir
    </button>
  );
}
