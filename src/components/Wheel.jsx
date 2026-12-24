import { useLayoutEffect, useRef } from 'react';

const ITEM = 46; // alto de cada valor (.wheel-item)

/** Rueda para elegir un número: se desliza o se toca. */
export function Wheel({ values, value, onChange, format = String, label }) {
  const box = useRef(null);
  const at = values.reduce((best, v, i) => (Math.abs(v - value) < Math.abs(values[best] - value) ? i : best), 0);
  useLayoutEffect(() => { box.current.scrollTop = at * ITEM; }, []); // solo al abrir: después manda el dedo
  const pick = (i) => { if (i !== at && i in values) onChange(values[i]); };
  return (
    <div className="wheel" role="listbox" aria-label={label} ref={box} onScroll={e => pick(Math.round(e.currentTarget.scrollTop / ITEM))}>
      {values.map((v, i) => (
        <button key={v} role="option" aria-selected={i === at} className={`wheel-item ${i === at ? 'on' : ''}`}
          onClick={() => { box.current.scrollTop = i * ITEM; pick(i); }}>{format(v)}</button>
      ))}
    </div>
  );
}

/** Valores de una rueda, de `from` a `to`. */
export const range = (from, to, step = 1) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => Math.round((from + i * step) * 100) / 100);
