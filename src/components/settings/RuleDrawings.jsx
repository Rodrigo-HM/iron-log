import { fmtKg } from '../../domain/target';
import { RANGE } from '../../domain/rules-examples';
import { Icon } from '../Icon';

// Dibujos de «Cómo decide la app los pesos»: series en barras, con la franja del rango detrás.
const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);
const BASE = 1.5; // las barras no salen de 0, para que 1 rep se note

/** `reps`: una por serie (null, la que aún no se ha hecho). `tone(i)`: color de cada barra; sin él, gris. */
export function Bars({ reps, kg, tone = () => 'old', width = 118, height = 82, fail }) {
  const top = Math.max(RANGE[1] + 0.4, ...reps.map(r => (r ?? 0) + 0.6));
  const y = (r) => height - 6 - ((r - BASE) / (top - BASE)) * (height - 14);
  const w = (width - 24) / reps.length;
  const [lo, hi] = RANGE.map(y);
  return (
    <svg className="rule-bars" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img"
      aria-label={`${list(reps.filter(r => r !== null))} reps${kg == null ? '' : ` con ${fmtKg(kg)} kg`}`}>
      <rect className="band" y={hi} width={width} height={lo - hi} />
      <path className="band-edge" d={`M0 ${hi}H${width}M0 ${lo}H${width}`} />
      {reps.map((r, i) => {
        const x = 12 + i * w;
        const at = y(r ?? RANGE[0]);
        return (
          <g key={i} className={r === null ? 'tone-none' : `tone-${tone(i)}`}>
            <rect x={x + 3} y={at} width={w - 6} height={height - 6 - at} rx="5" />
            {r !== null && <text x={x + w / 2} y={at + 17} textAnchor="middle">{r}</text>}
            {i === fail && <text className="skull" x={x + w / 2} y={height - 14} textAnchor="middle">💀</text>}
          </g>
        );
      })}
    </svg>
  );
}

const Weight = ({ kg, tone = '' }) => <small className={`rule-kg ${tone}`}>{fmtKg(kg)} kg</small>;

/** Lo que hizo → lo que toca. Verde lo que sube, amarillo lo que baja, gris lo que se queda. */
export function BeforeAfter({ before, after, tone }) {
  const heavier = Math.sign(after.kg - before.kg);
  const same = !heavier && after.reps.every((r, i) => r === before.reps[i]);
  const bar = (i) => {
    const d = heavier || Math.sign(after.reps[i] - before.reps[i]);
    return tone ?? (same ? 'keep' : d > 0 ? 'up' : d < 0 ? 'less' : 'old');
  };
  const missing = Array(before.reps.length - after.reps.length).fill(null);
  return (
    <div className="rule-pair">
      <div><Bars {...before} /><Weight kg={before.kg} /></div>
      <Icon name="steady" />
      <div><Bars reps={[...after.reps, ...missing]} kg={after.kg} tone={bar} /><Weight kg={after.kg} tone={heavier ? tone ?? (heavier > 0 ? 'up' : 'less') : ''} /></div>
    </div>
  );
}

/** Reps en total de cada sesión: sube y luego se queda plana hasta la que avisa. */
export function StallLine({ totals, stall }) {
  const x = (i) => 20 + i * 48;
  const y = (t) => (t === totals[0] ? 40 : 18);
  return (
    <svg className="rule-line" viewBox="0 0 310 66" role="img" aria-label={`Reps en total de cada sesión: ${list(totals)}`}>
      <polyline points={totals.map((t, i) => `${x(i)},${y(t)}`).join(' ')} />
      {totals.map((t, i) => {
        const n = i - (totals.length - stall) + 1;
        return (
          <g key={i} className={n > 0 ? 'tone-info' : 'tone-old'}>
            <circle cx={x(i)} cy={y(t)} r="13" />
            <text x={x(i)} y={y(t) + 4.5} textAnchor="middle">{t}</text>
            {n > 0 && <text className="under" x={x(i)} y="54" textAnchor="middle">{n}.ª</text>}
          </g>
        );
      })}
    </svg>
  );
}

/** Las de aproximación y, al final, el peso de hoy. */
export function WarmupSteps({ steps }) {
  return (
    <div className="rule-steps">
      {[...steps, { pct: 100 }].map(s => (
        <div key={s.pct} className={s.reps ? '' : 'today'}>
          <b style={{ height: s.pct * 0.8 }}>{s.reps ? `×${s.reps}` : 'Hoy'}</b><small>{s.pct} %</small>
        </div>
      ))}
    </div>
  );
}
