import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useBack } from '../hooks/useBack';
import { SHEET_OUT, useExit } from '../hooks/useExit';
import { useSheet } from '../hooks/useSheet';

/** Panel que sube desde abajo. Tocar fuera, Escape o arrastrarlo hacia abajo cierran con `onClose`; el botón grande, con `onDone`. */
export function Sheet({ title, sub, children, onClose, onDone = onClose, done = 'Listo' }) {
  const { panel, head } = useSheet(onClose);
  const back = useRef(null);
  useExit(back, ...SHEET_OUT);
  useBack(true, onClose);
  useEffect(() => {
    const before = document.activeElement;
    panel.current?.focus();
    return () => before?.focus?.();
  }, [panel]);
  return createPortal(
    <div className="sheet-back" ref={back} onClick={onClose} onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panel} onClick={e => e.stopPropagation()}>
        <div className="sheet-head" {...head}>
          <div className="sheet-grip" />
          <h2 className="sheet-title">{title}</h2>
          {sub && <p className="sheet-sub">{sub}</p>}
        </div>
        <div className="sheet-body">{children}</div>
        <button className="sheet-done" onClick={onDone}>{done}</button>
      </div>
    </div>,
    document.body,
  );
}
