// ─── POCO DESCANSO DE UN MÚSCULO (aviso antes de empezar) ───────────────────
//
// Misma regla que el comentario del entreno (repo entrenador:
// scripts/comentario_auto.py, `descanso_corto`, y conocimiento/
// reglas-entrenador.md §2d). Si cambia una, cambia la otra.
// Corto: 3 días o menos desde la última sesión con 3 series o más de ese
// músculo y al menos 2 menos de lo habitual en ese día de la rutina (mediana de
// las últimas 8 veces). Solo informa: no cambia el objetivo.

const MUSCLES = [
  [/hack|extensi[oó]n cu[aá]dr|prensa|sentadilla/i, 'cuádriceps'],
  [/femoral|rumano/i, 'femoral'],
  [/press (inclinado|banca)|aperturas|fondos/i, 'pecho'],
  [/dominadas|remo|jal[oó]n/i, 'espalda'],
  [/press franc|tr[ií]ceps/i, 'tríceps'],
  [/curl/i, 'bíceps'],
  [/gemelo/i, 'gemelo'],
  [/laterales/i, 'hombro lateral'],
];

export const muscleOf = (name) => MUSCLES.find(([re]) => re.test(name ?? ''))?.[1] ?? null;

const isDone = (st) => [st?.kg, st?.reps].every(v => v !== '' && v != null && Number.isFinite(parseFloat(String(v).replace(',', '.'))));
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

/** { days, usual } si `muscle` llega con poco descanso a la sesión de `date`; si no, null. */
export function shortRest(sessions, { date, dayIndex, muscle }) {
  if (!muscle) return null;
  const setsOf = (s) => (s.exercises ?? [])
    .filter(e => muscleOf(e.name) === muscle)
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

/** Músculos de los ejercicios grandes de hoy que llegan con poco descanso, con su primer ejercicio. */
export function restWarnings(sessions, { date, dayIndex, exercises }) {
  const seen = new Set();
  const out = [];
  exercises.forEach((ex, exIdx) => {
    const muscle = muscleOf(ex.name);
    if (!muscle || seen.has(muscle)) return;
    if (ex.type === 'iso' && !exercises.some(o => o.type !== 'iso' && muscleOf(o.name) === muscle)) return;
    seen.add(muscle);
    const rest = shortRest(sessions, { date, dayIndex, muscle });
    if (rest) out.push({ muscle, exercise: ex.name, exIdx, ...rest });
  });
  return out;
}
