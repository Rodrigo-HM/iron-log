import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

/** Panel que sube desde abajo. Fuera, Escape o ✕ cierran con `onClose`; el botón grande, con `onDone`. */
export function Sheet({ title, sub, children, onClose, onDone = onClose, done = 'Listo' }) {
  const panel = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    panel.current?.focus();
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; before?.focus?.(); };
  }, []);
  return createPortal(
    <div className="sheet-back" onClick={onClose} onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panel} onClick={e => e.stopPropagation()}>
        <div className="sheet-grip" />
        <h2 className="sheet-title">{title}</h2>
        {sub && <p className="sheet-sub">{sub}</p>}
        <div className="sheet-body">{children}</div>
        <button className="sheet-done" onClick={onDone}>{done}</button>
      </div>
    </div>,
    document.body,
  );
}
