import { useEffect, useRef, useState } from 'react';
import { canAnimate } from '../adapters/motion';

/** Un número que corre hasta el suyo al salir (`from`, tras `wait` ms) y cada vez que cambia. */
export function CountUp({ value, from = value, format = String, ms = 700, wait = 0 }) {
  const [shown, setShown] = useState(() => (canAnimate() ? from : value));
  const at = useRef(shown);
  useEffect(() => {
    const start = at.current;
    const put = (v) => { at.current = v; setShown(v); };
    if (start === value || !canAnimate()) { put(value); return; }
    let frame, t0;
    const step = (t) => {
      t0 ??= t;
      const p = Math.min(1, Math.max(0, t - t0 - wait) / ms);
      put(p < 1 ? start + (value - start) * (1 - (1 - p) ** 3) : value);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, ms, wait]);
  return format(shown);
}
