import { trendsBy } from '../domain/progress';
import { fmtKg } from '../domain/target';
import { SlidePill } from './SlidePill';

// Cómo va cada ejercicio de la rutina: lo usan Progreso (todos) e Inicio (los primeros).

export const fmtReps = (x) => String(Math.round(x * 10) / 10).replace('.', ',');

export const TREND = {
  up:   { label: 'Avanzan', arrow: '↗', empty: 'Ninguno avanza ahora mismo.' },
  same: { label: 'Igual',   arrow: '→', empty: 'Ninguno está igual.' },
  down: { label: 'Bajan',   arrow: '↘', empty: 'Ninguno baja. Bien.' },
};

export function Sparkline({ points, status }) {
  const pts = points.slice(-10);
  if (!pts.length) return null;
  const W = 64, H = 26, P = 4;
  const ys = pts.map(p => p.score);
  const min = Math.min(...ys), max = Math.max(...ys);
  // Con menos de un 6 % de diferencia no se estira la escala: si no, el ruido parece un cambio.
  const span = Math.max(max - min, max * 0.06);
  const mid = (max + min) / 2;
  const x = (i) => P + (pts.length < 2 ? 0 : i * (W - 2 * P) / (pts.length - 1));
  const y = (v) => H / 2 - (v - mid) / span * (H - 2 * P);
  return (
    <svg className={`spark ${status}`} width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <polyline points={pts.map((p, i) => `${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ')} />
      <circle cx={x(pts.length - 1)} cy={y(ys[ys.length - 1])} r="3" />
    </svg>
  );
}

function trendText({ before, now }) {
  const a = `${fmtKg(before.kg)} kg × ${fmtReps(before.reps)}`;
  const b = `${fmtKg(now.kg)} kg × ${fmtReps(now.reps)}`;
  return a === b ? `${b}, sin cambios` : `${a} → ${b}`;
}

/** Cuántos avanzan, siguen igual o bajan; al tocar uno se ven los suyos. */
export function TrendTabs({ rows, status, onStatus }) {
  return (
    <div className="trend-tabs">
      <SlidePill at={Object.keys(TREND).indexOf(status)} of={3} />
      {Object.entries(TREND).map(([key, st]) => (
        <button key={key} className={`trend-tab ${key} ${status === key ? 'active' : ''}`} aria-pressed={status === key} onClick={() => onStatus(key)}>
          <span className="trend-tab-count">{trendsBy(rows, key).length}</span>
          <span className="trend-tab-label">{st.arrow} {st.label}</span>
        </button>
      ))}
    </div>
  );
}

export function TrendRow({ row, onClick }) {
  return (
    <button className="trend-row" onClick={onClick}>
      <span className="trend-main">
        <span className="trend-name">{row.name}</span>
        <span className="trend-change">{trendText(row)}</span>
        <span className="trend-meta">
          {row.dayName}{row.streak >= 3 ? ` · ${row.streak} sesiones con ${fmtKg(row.points[row.points.length - 1].kg)} kg` : ''}
        </span>
      </span>
      <Sparkline points={row.points} status={row.status} />
    </button>
  );
}
