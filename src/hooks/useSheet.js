import { useEffect, useRef } from 'react';

const FAR_PX = 90;    // arrastrado más de esto, se cierra
const FAST = 0.25;    // px por ms: un gesto corto y rápido también
const CLOSE_MS = 180;

// La página, quieta mientras quede algún panel abierto (puede haber uno encima de otro).
// Los dos elementos: con solo `body`, en el móvil la página seguía moviéndose.
let opened = 0;
const lockPage = (overflow) => [document.documentElement, document.body].forEach(p => { p.style.overflow = overflow; });

/**
 * Lo común de los paneles que suben desde abajo: la página de detrás se queda
 * quieta y se cierran arrastrando la cabecera hacia abajo. `panel` es la ref
 * del panel y `head` va en la zona que se agarra (clase `sheet-head`).
 */
export function useSheet(onClose) {
  const panel = useRef(null);
  const drag = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    if (!opened++) lockPage('hidden');
    return () => { if (!--opened) lockPage(''); clearTimeout(timer.current); };
  }, []);

  const place = (transform, transition) => Object.assign(panel.current.style, { transform, transition });

  const start = (e) => {
    if (e.button || timer.current) return;
    drag.current = { from: e.clientY, at: e.timeStamp, dy: 0 };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    d.dy = Math.max(0, e.clientY - d.from);
    place(d.dy ? `translateY(${d.dy}px)` : '', 'none');
  };
  const end = (e) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const fast = d.dy > 20 && d.dy / Math.max(1, e.timeStamp - d.at) > FAST;
    if (e.type !== 'pointercancel' && (d.dy > FAR_PX || fast)) {
      place('translateY(100%)', `transform ${CLOSE_MS}ms ease-in`);
      timer.current = setTimeout(onClose, CLOSE_MS);
    } else {
      place('', 'transform 0.2s ease-out');
    }
  };

  return { panel, head: { onPointerDown: start, onPointerMove: move, onPointerUp: end, onPointerCancel: end } };
}
