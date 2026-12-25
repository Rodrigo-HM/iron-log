import { useRef } from 'react';
import { useBack } from '../hooks/useBack';
import { useExit } from '../hooks/useExit';

/** Pregunta antes de borrar algo o de perder cambios. `yes` y `no`: qué pone en cada botón. */
export function ConfirmModal({ title, message, yes = 'Borrar', no = 'Cancelar', danger = true, onConfirm, onCancel, busy }) {
  const box = useRef(null);
  useExit(box, [{ opacity: 0 }]);
  useBack(true, onCancel);
  return (
    <div className="deload-modal-overlay over-sheet" ref={box} onClick={onCancel}>
      <div className="deload-modal confirm" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        {title && <b className="confirm-title">{title}</b>}
        <div className="deload-modal-text">{message}</div>
        <div className="deload-modal-buttons">
          <button className="big-btn soft" onClick={onCancel}>{no}</button>
          <button className={`big-btn ${danger ? 'danger' : ''}`} disabled={busy} onClick={onConfirm}>{yes}</button>
        </div>
      </div>
    </div>
  );
}
