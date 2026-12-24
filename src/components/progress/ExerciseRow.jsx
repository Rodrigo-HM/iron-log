import { fmtKg } from '../../domain/target';
import { fmtReps, Sparkline } from '../Trends';
import { shortDate } from './dates';

function summary({ status, old, points, before, now, streak }) {
  const last = points[points.length - 1];
  if (!last) return 'Aún sin sesiones';
  if (status === 'new') return `${fmtKg(last.kg)} kg × ${fmtReps(last.reps)} · ${old ? `última ${shortDate(last.date)}` : 'pocas sesiones'}`;
  if (status === 'same' && streak >= 3) return `${streak} sesiones con ${fmtKg(last.kg)} kg`;
  if (before.kg !== now.kg) return `${fmtKg(before.kg)} → ${fmtKg(now.kg)} kg`;
  const [a, b] = [fmtReps(before.reps), fmtReps(now.reps)];
  return a === b ? `${fmtKg(now.kg)} kg × ${b}` : `${fmtKg(now.kg)} kg · ${a} → ${b} reps`;
}

function Row({ name, text, points, status, onClick }) {
  return (
    <button className="trend-row" onClick={onClick}>
      <span className="trend-main">
        <span className="trend-name">{name}</span>
        <span className="trend-meta">{text}</span>
      </span>
      <Sparkline points={points} status={status} />
    </button>
  );
}

/** Un ejercicio de la rutina, con cómo va. `withDay`: dice también de qué día es. */
export const ExerciseRow = ({ row, withDay, onOpen }) => (
  <Row
    name={row.name} points={row.points} status={row.status} onClick={() => onOpen(row.name, row.dayIndex)}
    text={`${summary(row)}${withDay ? ` · ${row.dayName}` : ''}`}
  />
);

/** Uno que no está en la rutina. */
export const FormerRow = ({ name, points, onOpen }) => (
  <Row
    name={name} points={points} status="new" onClick={() => onOpen(name)}
    text={`${points.length} ${points.length === 1 ? 'sesión' : 'sesiones'} · última ${shortDate(points[points.length - 1].date)}`}
  />
);
