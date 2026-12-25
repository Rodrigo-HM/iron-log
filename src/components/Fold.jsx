import { useEffect, useRef, useState } from 'react';
import { canAnimate } from '../adapters/motion';

const MS = 220; // igual que .fold.closing en motion.css

/**
 * Algo que se despliega y se pliega. Al cerrarse se queda un instante, tal como
 * estaba y sin poder tocarse, mientras se pliega. Si ya sale abierto, no se mueve.
 */
export function Fold({ open, children }) {
  const last = useRef(children);
  const wasClosed = useRef(!open);
  if (open) last.current = children; else wasClosed.current = true;
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (open || !canAnimate()) { setShown(open); return; }
    const t = setTimeout(() => setShown(false), MS);
    return () => clearTimeout(t);
  }, [open]);
  if (!open && (!shown || !canAnimate())) return null;
  return (
    <div className={`fold${open ? (wasClosed.current ? ' opening' : '') : ' closing'}`} inert={open ? undefined : ''} aria-hidden={!open || undefined}>
      <div>{last.current}</div>
    </div>
  );
}
