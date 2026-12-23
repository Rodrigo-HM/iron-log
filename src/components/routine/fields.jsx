// Campos del editor de rutinas: se escriben con el teclado o se arrastran arriba y abajo.
// Mientras se escribe se ve lo escrito; solo se guarda si vale, y al salir vuelve el valor guardado.

import { useCallback, useRef, useState } from 'react';
import { useDragInput } from '../../hooks/useDragInput';
import { parseRange, stepRange } from '../../domain/routine';

function useDraft(shown, onText) {
  const [text, setText] = useState(null);
  return {
    reset: () => setText(null),
    input: {
      value: text ?? shown,
      onChange: e => { setText(e.target.value); onText(e.target.value); },
      onBlur: () => setText(null),
    },
  };
}

export function RangeField({ value, onChange }) {
  const { reset, input } = useDraft(value.join('-'), text => { const r = parseRange(text); if (r) onChange(r); });
  const start = useRef(null);
  const onTouchStart = e => { start.current = { y: e.touches[0].clientY, value, dragging: false }; };
  const onTouchMove = e => {
    const s = start.current;
    if (!s) return;
    const dy = s.y - e.touches[0].clientY;
    if (Math.abs(dy) >= 5) s.dragging = true;
    if (!s.dragging) return;
    e.preventDefault();
    reset();
    const steps = Math.round(dy / 20);
    onChange(steps ? stepRange(s.value, steps) : s.value);
  };
  const onTouchEnd = e => { if (start.current?.dragging) e.preventDefault(); start.current = null; };
  return (
    <input
      className="setting-input"
      style={{ width: '100%', textAlign: 'left', padding: '7px 8px', touchAction: 'none' }}
      {...input}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    />
  );
}

export function NumberField({ value, onChange, step = 1, min = 0 }) {
  const { reset, input } = useDraft(String(value), text => { const n = parseInt(text, 10); if (n >= min) onChange(n); });
  const dragged = useCallback(v => { reset(); onChange(parseFloat(v)); }, [onChange]);
  const drag = useDragInput({ value: String(value), onChange: dragged, step, min });
  return <input type="number" className="setting-input" style={{ width: '100%', touchAction: 'none' }} min={min} {...input} {...drag} />;
}

/** Número con decimales, con punto o coma, que puede quedarse vacío (null). */
export function OptionalNumberField({ value, onChange, placeholder }) {
  const { input } = useDraft(String(value ?? ''), text => {
    const n = parseFloat(text.replace(',', '.'));
    if (n > 0) onChange(n); else if (!text.trim()) onChange(null);
  });
  return <input type="text" inputMode="decimal" className="setting-input" style={{ width: '100%' }} placeholder={placeholder} {...input} />;
}
