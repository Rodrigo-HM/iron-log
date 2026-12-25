import { useLayoutEffect, useRef } from 'react';

export const one = (kg) => kg.toLocaleString('es-ES', { maximumFractionDigits: 1 });
const VISIBLE = 6; // meses que caben a la vez; los demás, arrastrando
const FLOOR = 164; // hasta dónde baja el relleno
const W = 350, H = 190, TOP = 30, BOTTOM = 140, LEFT = 22, STEP = (W - 2 * LEFT) / (VISIBLE - 1);

/** Peso medio de cada mes. Con más de 6 meses se arrastra hacia los lados; la línea del objetivo se queda quieta. */
export function WeightChart({ months, goal }) {
  const box = useRef(null);
  const count = months.length;
  useLayoutEffect(() => { box.current.scrollLeft = box.current.scrollWidth; }, [count]);

  const known = months.map((m, i) => ({ ...m, i })).filter(m => m.kg !== null);
  const all = [...known.map(m => m.kg), ...(goal ? [goal] : [])];
  const low = Math.min(...all), span = Math.max(2, Math.max(...all) - low);
  const width = Math.max(W, 2 * LEFT + (count - 1) * STEP);
  const x = (i) => (count === 1 ? W / 2 : LEFT + (i * (width - 2 * LEFT)) / (count - 1));
  const y = (kg) => BOTTOM - ((kg - low) / span) * (BOTTOM - TOP);
  // El número va del lado contrario al objetivo, para que la línea no lo tape.
  const goalBelow = goal && goal < known.reduce((t, m) => t + m.kg, 0) / known.length;
  const last = known[known.length - 1], line = known.map(m => `${x(m.i)},${y(m.kg)}`).join(' ');
  return (
    <div className="weight-plot">
      {goal > 0 && (
        <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} className="weight-chart weight-goal">
          <line x1="0" x2={W} y1={y(goal)} y2={y(goal)} stroke="var(--text-dim)" strokeWidth="1.500" strokeDasharray="5 5" />
          <text x="0" y={y(goal) + (goalBelow ? 17 : -7)} className="dim">Objetivo {one(goal)} kg</text>
        </svg>
      )}
      <div className="weight-scroll" ref={box}>
        <svg role="img" aria-label={`Peso medio de cada mes: ${known.map(m => `${m.label} ${one(m.kg)}`).join(', ')}`}
          key={line} viewBox={`0 0 ${width} ${H}`} className="weight-chart" style={{ width: `${(width / W) * 100}%` }}>
          <defs>
            <linearGradient id="weight-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--second)" stopOpacity="0.32" /><stop offset="1" stopColor="var(--second)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {known.length > 1 && <polygon points={`${x(known[0].i)},${FLOOR} ${line} ${x(last.i)},${FLOOR}`} fill="url(#weight-fill)" className="weight-area" />}
          <polyline points={line} fill="none" stroke="var(--second)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" pathLength="1" className="weight-line" />
          {months.map((m, i) => (
            <g key={m.month} textAnchor="middle">
              {m.kg !== null && (
                <>
                  <circle cx={x(i)} cy={y(m.kg)} r={m.month === last.month ? 7 : 5} className={m.month === last.month ? 'now' : ''} />
                  <text x={x(i)} y={y(m.kg) + (goalBelow ? -12 : 22)} className="strong">{one(m.kg)}</text>
                </>
              )}
              <text x={x(i)} y="184" className="dim">{m.label}</text>
            </g>
          ))}
        </svg>
      </div>
      <small>Media de cada mes{count > VISIBLE && ' · arrastra para ver más'}</small>
    </div>
  );
}
