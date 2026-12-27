// ─── POCO DESCANSO DE UN MÚSCULO (aviso antes de empezar) ───────────────────
//
// Misma regla que el comentario del entreno (repo entrenador:
// scripts/comentario_auto.py, `descanso_corto`, y conocimiento/
// reglas-entrenador.md §2d). Si cambia una, cambia la otra.
// Corto: 3 días o menos desde la última sesión con 3 series o más de ese
// músculo y al menos 2 menos de lo habitual en ese día de la rutina (mediana de
// las últimas 8 veces). Solo informa: no cambia el objetivo.

import { muscleGroups } from './week';

const musclesOf = (ex) => muscleGroups(ex ?? {}).filter(m => m !== 'Otros').map(m => m.toLowerCase());
/** El principal de un ejercicio ({ name, main? }), en minúsculas para las frases; null si no se sabe. */
export const muscleOf = (ex) => musclesOf(ex)[0] ?? null;

const isDone = (st) => [st?.kg, st?.reps].every(v => v !== '' && v != null && Number.isFinite(parseFloat(String(v).replace(',', '.'))));
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

/** { days, usual } si `muscle` llega con poco descanso a la sesión de `date`; si no, null. */
export function shortRest(sessions, { date, dayIndex, muscle }) {
  if (!muscle) return null;
  const setsOf = (s) => (s.exercises ?? [])
    .filter(e => musclesOf(e).includes(muscle))
    .reduce((n, e) => n + (e.sets ?? []).filter(isDone).length, 0);
  const trained = [...new Set(sessions.filter(s => setsOf(s) >= 3).map(s => s.date))].sort();
  const restAt = (d) => {
    const before = trained.filter(x => x < d);
    return before.length ? daysBetween(before[before.length - 1], d) : null;
  };
  const usual = sessions
    .filter(s => s.workoutId === dayIndex && s.date < date && setsOf(s) > 0)
    .map(s => s.date).sort().slice(-8)
    .map(restAt).filter(d => d !== null)
    .sort((a, b) => a - b);
  const days = restAt(date);
  if (days === null || usual.length < 4) return null;
  const median = usual[Math.floor(usual.length / 2)];
  return days <= 3 && days <= median - 2 ? { days, usual: median } : null;
}

/** Músculos de los ejercicios grandes de hoy que llegan con poco descanso, con el primero de cada uno. */
export function restWarnings(sessions, { date, dayIndex, exercises }) {
  const seen = new Set();
  const out = [];
  exercises.forEach((ex, exIdx) => {
    const muscle = muscleOf(ex);
    if (!muscle || ex.type === 'iso' || seen.has(muscle)) return;
    seen.add(muscle);
    const rest = shortRest(sessions, { date, dayIndex, muscle });
    if (rest) out.push({ muscle, exercise: ex.name, exIdx, ...rest });
  });
  return out;
}
