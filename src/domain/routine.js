// Editar la rutina: qué cambia en un ejercicio o un día con cada opción, y qué se puede guardar.
// La pantalla es src/views/RoutinesView.jsx y src/components/routine/.

import { WORKOUTS } from './workouts';
import { EXERCISE_LIBRARY } from './exercise-library';

/** Top set + back offs si no se dice otra cosa. */
const TOPBACK = { topReps: [4, 6], backReps: [6, 8], backSets: 3 };
const REPS = [8, 10];
const LIBRARY = Object.fromEntries(EXERCISE_LIBRARY.map(e => [e.name, e]));

// ─── Reps ────────────────────────────────────────────────────────────────

const RANGES = [[1, 3], [2, 4], [3, 5], [4, 6], [6, 8], [8, 10], [10, 12], [12, 15], [15, 20]];

/** "8-10" → [8, 10]; null si no es un rango válido. */
export function parseRange(text) {
  const m = /^\s*(\d{1,3})\s*-\s*(\d{1,3})\s*$/.exec(text);
  if (!m) return null;
  const [lo, hi] = [Number(m[1]), Number(m[2])];
  return lo > 0 && lo <= hi ? [lo, hi] : null;
}

/** Rango que queda al arrastrar `steps` pasos desde `range` (o desde el más parecido de la lista). */
export function stepRange(range, steps) {
  const far = (r) => Math.abs(r[0] - range[0]) + Math.abs(r[1] - range[1]);
  const from = RANGES.reduce((best, r, i) => (far(r) < far(RANGES[best]) ? i : best), 0);
  return RANGES[Math.max(0, Math.min(RANGES.length - 1, from + steps))];
}

// ─── Ejercicio ───────────────────────────────────────────────────────────

export const emptyExercise = () => ({ name: '', type: 'compound', loadType: 'bar', sets: 3, reps: REPS, scheme: null });

/** Completa las reps y series que falten: sin ellas el entreno no se puede pintar. */
export function fillExercise(ex) {
  const need = ex.scheme === 'topback' ? TOPBACK : { sets: 3, reps: REPS };
  const missing = Object.entries(need).filter(([k]) => ex[k] == null);
  return missing.length ? { ...ex, ...Object.fromEntries(missing) } : ex;
}

export const setScheme = (ex, scheme) => fillExercise({ ...ex, scheme });
export const setType = (ex, type) => setScheme({ ...ex, type }, type === 'basic' ? 'topback' : null);

/** Con top set, las series que se eligen son las back off. */
const setsKey = (ex) => (ex.scheme === 'topback' ? 'backSets' : 'sets');
export const setCount = (ex) => ex[setsKey(ex)] ?? 3;
export const withSetCount = (ex, n) => ({ ...ex, [setsKey(ex)]: n });

/** `ex` con el campo opcional `key`, o sin él si `value` está vacío. */
export function withOption(ex, key, value) {
  const { [key]: _, ...rest } = ex;
  return value == null || value === '' || value === false ? rest : { ...rest, [key]: value };
}

/** Otro ejercicio en el mismo sitio: solo hereda la superserie. El salto de peso, las libras, el esfuerzo y el descanso eran del anterior. */
export function replaceExercise(ex, picked) {
  const def = picked.custom ? {} : picked;
  return fillExercise({
    ...emptyExercise(),
    name: picked.name,
    type: def.type ?? 'compound',
    loadType: def.loadType ?? 'bar',
    sets: def.sets ?? 3,
    reps: def.reps ?? REPS,
    scheme: def.scheme ?? null,
    topReps: def.topReps ?? null,
    backReps: def.backReps ?? null,
    backSets: def.backSets ?? null,
    ...(ex.supersetNext ? { supersetNext: true } : {}),
  });
}

// ─── Día y rutina ────────────────────────────────────────────────────────

/** "Pecho · Tríceps": primero los músculos principales de los ejercicios y luego los demás. */
export function inferFocus(exercises) {
  const defs = exercises.map(e => LIBRARY[e.name]).filter(Boolean);
  return [...new Set([...defs.map(d => d.muscle), ...defs.flatMap(d => d.muscles ?? [])])].filter(Boolean).join(' · ');
}

export const withExercises = (day, exercises) => ({ ...day, exercises, focus: inferFocus(exercises) });
export const emptyDay = () => ({ name: '', focus: '', exercises: [emptyExercise()] });
export const emptyRoutine = () => ({ name: '', days: [emptyDay()] });

export function exampleRoutine(name = 'Mi rutina') {
  return {
    name,
    days: Object.values(WORKOUTS).map(w => ({
      name: w.name,
      focus: w.focus,
      exercises: w.exercises.map(ex => ({
        name: ex.name, type: ex.type, loadType: ex.loadType ?? 'bar',
        sets: ex.sets ?? 3, reps: ex.reps ?? REPS, scheme: ex.scheme ?? null,
        topReps: ex.topReps ?? null, backReps: ex.backReps ?? null, backSets: ex.backSets ?? null,
      })),
    })),
  };
}

const named = (x) => !!x.name?.trim();

/** Lo que falta para poder guardar, o null. */
export function routineProblem({ name, days }) {
  if (!name?.trim()) return 'Falta el nombre de la rutina.';
  const i = days.findIndex(d => !named(d));
  if (i >= 0) return `Falta el nombre del día ${i + 1}.`;
  const empty = days.find(d => !d.exercises.some(named));
  return empty ? `«${empty.name}» no tiene ejercicios.` : null;
}

/** Sin los ejercicios que se quedaron sin nombre. */
export const cleanRoutine = (r) => ({ ...r, days: r.days.map(d => ({ ...d, exercises: d.exercises.filter(named) })) });
