import { useState } from 'react';
import { Line } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip } from 'chart.js';
import { currentTheme } from '../../adapters/theme';
import { bestPoint, exercisePoints } from '../../domain/progress';
import { fmtKg } from '../../domain/target';
import { getExerciseHistory } from '../../domain/workouts';
import { useBack } from '../../hooks/useBack';
import { Icon } from '../Icon';
import { GuideCard } from '../ExerciseGuide';
import { fmtReps } from '../Trends';
import { fullDate, MONTHS, shortDate } from './dates';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

const formatSet = (s) => <><b>{fmtKg(s.kg)}</b>×{s.reps}{s.rpe ? `@${s.rpe}` : ''}</>;

/** Fecha bajo la gráfica: si abarca varios años, solo mes y año, que si no se pisan. */
const axisDate = (iso, points) => (points[0].date.slice(0, 4) === points[points.length - 1].date.slice(0, 4)
  ? shortDate(iso)
  : `${MONTHS[Number(iso.slice(5, 7)) - 1].slice(0, 3).toLowerCase()} ${iso.slice(2, 4)}`);

const RECENT = 20;

const CHART_FONT = { family: 'Manrope', size: 11 };
/** Relleno bajo la línea: del color a nada. */
const fade = (color) => ({ chart: { ctx, chartArea: area } }) => {
  if (!area) return 'transparent'; // aún sin medir
  const g = ctx.createLinearGradient(0, area.top, 0, area.bottom);
  g.addColorStop(0, `${color}4d`);
  g.addColorStop(1, `${color}00`);
  return g;
};

function MiniChart({ title, points, value, stepped, unit, showDates }) {
  const { second, accent, dim, border } = currentTheme();
  const vals = points.map(value);
  const isLast = ({ dataIndex }) => dataIndex === vals.length - 1;
  const min = Math.min(...vals), max = Math.max(...vals);
  // Eje con números redondos: el menor paso que deja 4 líneas o menos.
  const step = [1, 2, 5, 10, 20, 50, 100].find(x => (Math.ceil((max + 0.1) / x) - Math.floor((min - 0.1) / x)) <= 4) ?? 200;
  const lo = Math.max(0, Math.floor((min - 0.1) / step) * step);
  const hi = Math.ceil((max + 0.1) / step) * step;
  return (
    <div className="mini-chart">
      <div className="mini-chart-head">
        <span>{title}</span>
        <span><b>{fmtReps(vals[vals.length - 1])}</b> {unit}</span>
      </div>
      <div className="mini-chart-canvas" style={{ height: showDates ? 132 : 112 }}>
        <Line
          data={{
            labels: points.map(p => axisDate(p.date, points)),
            datasets: [{
              data: vals,
              borderColor: second,
              backgroundColor: fade(second),
              fill: 'start',
              pointBackgroundColor: (c) => (isLast(c) ? accent : second),
              pointBorderWidth: 0,
              borderWidth: 2.5,
              stepped: stepped ? 'before' : false,
              pointRadius: (c) => (isLast(c) ? 5 : points.length > 30 ? 0 : 3),
              pointHitRadius: 14,
            }]
          }}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
              legend: { display: false },
              tooltip: {
                displayColors: false,
                callbacks: { label: (c) => { const p = points[c.dataIndex]; return `${p.sets} × ${fmtKg(p.kg)} kg × ${fmtReps(p.reps)} reps`; } }
              }
            },
            scales: {
              x: { grid: { display: false }, ticks: { display: !!showDates, align: 'inner', color: dim, maxTicksLimit: 5, maxRotation: 0, font: CHART_FONT } },
              y: {
                min: lo, max: hi,
                grid: { color: border },
                border: { display: false },
                afterFit: (axis) => { axis.width = 44; },
                ticks: { color: dim, stepSize: step, font: CHART_FONT, callback: (v) => fmtReps(v) }
              }
            }
          }}
        />
      </div>
    </div>
  );
}

/** Un ejercicio: cómo se hace, su gráfica y todas sus sesiones. */
export function ExerciseDetail({ exerciseName, initialDay = null, routine, sessions, onBack }) {
  useBack(true, onBack);
  const days = (routine?.days ?? [])
    .map((d, i) => ({ i, name: d.name, has: (d.exercises ?? []).some(e => e.name === exerciseName) }))
    .filter(d => d.has);
  const [day, setDay] = useState(days.length > 1 ? initialDay : null);
  const [all, setAll] = useState(false);
  const [whole, setWhole] = useState(false);

  const history = getExerciseHistory(sessions, exerciseName).filter(h => day === null || h.workoutId === day);
  const points = exercisePoints(sessions, exerciseName, { dayIndex: day });
  const best = bestPoint(points);
  const shown = all ? points : points.slice(-12);

  return (
    <div className="page">
      <div className="session-header">
        <button className="round-btn clear page-back" aria-label="Atrás" onClick={onBack}><Icon name="back" /></button>
      </div>
      <h1 className="exercise-heading">{exerciseName}</h1>

      <GuideCard name={exerciseName} />

      {days.length > 1 && (
        <div className="chip-row">
          {[{ i: null, name: 'Todos los días' }, ...days].map(d => (
            <button key={d.i ?? 'all'} className={`chip ${day === d.i ? 'active' : ''}`} aria-pressed={day === d.i} onClick={() => setDay(d.i)}>{d.name}</button>
          ))}
        </div>
      )}

      {shown.length > 0 && (
        <div className="progress-charts">
          <MiniChart title="Peso" unit="kg" points={shown} value={p => p.kg} stepped />
          <MiniChart title="Reps por serie" unit="reps" points={shown} value={p => p.reps} showDates />
          {points.length > 12 && (
            <button className="chart-range" onClick={() => setAll(a => !a)}>
              {all ? 'Ver solo las 12 últimas' : `Ver las ${points.length} sesiones`}
            </button>
          )}
        </div>
      )}

      <h2 className="history-title">Historial</h2>
      {!history.length && <p className="trend-help">Aún no lo has hecho.</p>}
      {history.slice(0, whole ? undefined : RECENT).map((h, i) => {
        const setsStr = h.sets.map((s, idx) => {
          const text = formatSet(s);
          return s.isTopSet ? <span key={idx} className="top-set">{text}</span> : text;
        }).reduce((acc, el, idx) => acc.concat(idx > 0 ? '  ·  ' : '', el), []);

        return (
          <div className="history-item" key={i}>
            <div className="history-date">{fullDate(h.date)}{best?.date === h.date && best.workoutId === h.workoutId && <b className="history-best">Tu mejor sesión</b>}</div>
            <div className="history-sets">{setsStr}</div>
          </div>
        );
      })}
      {!whole && history.length > RECENT && (
        <button className="chart-range" onClick={() => setWhole(true)}>Ver {history.length - RECENT} más antiguas</button>
      )}
    </div>
  );
}
