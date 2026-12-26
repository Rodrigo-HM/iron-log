import { useLayoutEffect } from 'react';
import { canAnimate } from '../adapters/motion';

const MS = 200;
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';

/** Los paneles que suben: el fondo se aclara y el panel (con la cabecera que se arrastra) baja. */
export const SHEET_OUT = [[{ opacity: 0 }], ':scope > *', [{ transform: 'translateY(100%)' }]];

/**
 * La salida de un panel o una pantalla. Lo de verdad se quita al momento, para no
 * hacer esperar a nadie; lo que se ve irse es una copia que no se toca ni se lee.
 * `out`: cómo acaba la copia, o una función que la recibe y devuelve { out, ms }; empieza como esté (a medio arrastrar, por ejemplo). `inner` y `innerOut`: lo mismo para algo de dentro.
 */
export function useExit(ref, out, inner, innerOut) {
  useLayoutEffect(() => {
    const node = ref.current;
    return () => {
      if (!node || node.hidden || !canAnimate()) return;
      const ghost = node.cloneNode(true);
      const all = [...node.querySelectorAll('*')];
      const scrolled = all.map((el, i) => [i, el.scrollTop]).filter(([, top]) => top);
      ghost.classList.add('ghost');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.setAttribute('inert', '');
      // Cuando React ya lo ha quitado (en desarrollo también avisa sin quitarlo).
      queueMicrotask(() => {
        if (node.isConnected) return;
        document.querySelectorAll('.ghost').forEach(g => g.remove()); // de uno en uno: el de encima avisa el último
        document.body.appendChild(ghost);
        const copies = ghost.querySelectorAll('*');
        scrolled.forEach(([i, top]) => { copies[i].scrollTop = top; });
        const { out: end, ms = MS } = typeof out === 'function' ? out(ghost) : { out };
        const move = { duration: ms, easing: EASE, fill: 'forwards' };
        const part = inner && ghost.querySelector(inner);
        part?.animate(innerOut, move);
        ghost.animate(end, move).finished.catch(() => {}).then(() => ghost.remove());
      });
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
