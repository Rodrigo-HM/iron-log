// Campos del editor de rutinas: se escriben con el teclado o se arrastran arriba y abajo.
// − y + van a los lados (Stepper). Mientras se escribe se ve lo escrito; solo se guarda si vale, y al salir vuelve el valor guardado.

import { useCallback, useRef, useState } from 'react';
import { useDragInput } from '../../hooks/useDragInput';
import { MIN_REST, parseRange, parseRest, restText, stepRange } from '../../domain/routine';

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

/** Una fila con su nombre y el campo entre − y +. `onStep(-1 | 1)`. */
export function Stepper({ label, onStep, children }) {
  return (
    <div className="step-row">
      <span>{label}</span>
      <button aria-label={`Menos: ${label}`} onClick={() => onStep(-1)}>−</button>
      {children}
      <button aria-label={`Más: ${label}`} onClick={() => onStep(1)}>+</button>
    </div>
  );
}

export function RangeField({ label, value, onChange }) {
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
  const step = (n) => { reset(); onChange(stepRange(value, n)); };
  return (
    <Stepper label={label} onStep={step}>
      <input className="step-input" aria-label={label} {...input} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} />
    </Stepper>
  );
}

export function NumberField({ label, value, onChange, min = 0 }) {
  const { reset, input } = useDraft(String(value), text => { const n = parseInt(text, 10); if (n >= min) onChange(n); });
  const dragged = useCallback(v => { reset(); onChange(parseFloat(v)); }, [onChange]);
  const drag = useDragInput({ value: String(value), onChange: dragged, min });
  const step = (n) => { reset(); onChange(Math.max(min, value + n)); };
  return (
    <Stepper label={label} onStep={step}>
      <input type="number" inputMode="numeric" className="step-input" aria-label={label} min={min} {...input} {...drag} />
    </Stepper>
  );
}

const REST_STEP = 15;

/** Descanso en segundos, que se ve como 2:30. Vale escribir 2:30 o 150. */
export function RestField({ label, value, onChange }) {
  const { reset, input } = useDraft(restText(value), text => { const n = parseRest(text); if (n) onChange(n); });
  const dragged = useCallback(v => { reset(); onChange(parseFloat(v)); }, [onChange]);
  const drag = useDragInput({ value: String(value), onChange: dragged, step: REST_STEP, min: MIN_REST });
  const step = (n) => { reset(); onChange(Math.max(MIN_REST, value + n * REST_STEP)); };
  return (
    <Stepper label={label} onStep={step}>
      <input className="step-input" aria-label={label} {...input} {...drag} />
    </Stepper>
  );
}

/** Número con decimales, con punto o coma, que puede quedarse vacío (null). */
export function OptionalNumberField({ label, value, onChange, placeholder }) {
  const { input } = useDraft(String(value ?? ''), text => {
    const n = parseFloat(text.replace(',', '.'));
    if (n > 0) onChange(n); else if (!text.trim()) onChange(null);
  });
  return <input type="text" inputMode="decimal" className="line-input" aria-label={label} placeholder={placeholder} {...input} />;
}
