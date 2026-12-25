import { useBack } from '../hooks/useBack';

/** Pregunta antes de borrar algo. */
export function ConfirmModal({ title, message, onConfirm, onCancel, busy }) {
  useBack(true, onCancel);
  return (
    <div className="deload-modal-overlay over-sheet" onClick={onCancel}>
      <div className="deload-modal" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        {title && <b className="confirm-title">{title}</b>}
        <div className="deload-modal-text">{message}</div>
        <div className="deload-modal-buttons">
          <button className="secondary-btn" onClick={onCancel}>Cancelar</button>
          <button className="secondary-btn danger-btn" disabled={busy} onClick={onConfirm}>Borrar</button>
        </div>
      </div>
    </div>
  );
}
