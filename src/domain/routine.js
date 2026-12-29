// Editar la rutina: qué cambia en un ejercicio o un día con cada opción, y qué se puede guardar.
// Las rutinas del catálogo y cuál recomendar, en plans.js. Las pantallas: src/views/RoutinesView.jsx y src/components/routine/.

import { WORKOUTS } from './workouts';
import { EXERCISE_LIBRARY, mainMuscles } from './exercise-library';
import { groupOf } from './week';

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

// ─── Descanso ────────────────────────────────────────────────────────────

export const MIN_REST = 30;
/** 150 → "2:30". */
export const restText = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
/** "2:30" o "150" → 150; null si no vale o es menos de MIN_REST. */
export function parseRest(text) {
  const m = /^\s*(?:(\d{1,2}):([0-5]\d)|(\d{1,4}))\s*$/.exec(text);
  if (!m) return null;
  const seconds = m[3] ? Number(m[3]) : Number(m[1]) * 60 + Number(m[2]);
  return seconds >= MIN_REST ? seconds : null;
}
/** Lo que descansa la app si el ejercicio no dice otra cosa. */
export const restOf = (ex) => ex.restBetweenSets ?? (ex.type === 'iso' ? 120 : 150);
export const topRestOf = (ex) => ex.restTopToBackoff ?? 240;

// ─── Ejercicio ───────────────────────────────────────────────────────────

export const emptyExercise = () => ({ name: '', type: 'compound', loadType: 'bar', sets: 3, reps: REPS, scheme: null });

/** Completa las reps y series que falten: sin ellas el entreno no se puede pintar. */
export function fillExercise(ex) {
  const need = ex.scheme === 'topback' ? TOPBACK : { sets: 3, reps: REPS };
  const missing = Object.entries(need).filter(([k]) => ex[k] == null);
  return missing.length ? { ...ex, ...Object.fromEntries(missing) } : ex;
}

export const setScheme = (ex, scheme) => fillExercise({ ...ex, scheme });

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
export function replaceExercise(ex, def) {
  return fillExercise({
    ...emptyExercise(),
    name: def.name,
    type: def.type ?? 'compound',
    loadType: def.loadType ?? 'bar',
    sets: def.sets ?? 3,
    reps: def.reps ?? REPS,
    scheme: def.scheme ?? null,
    topReps: def.topReps ?? null,
    backReps: def.backReps ?? null,
    backSets: def.backSets ?? null,
    ...(def.main && !LIBRARY[def.name] ? { main: def.main, muscles: def.muscles ?? [] } : {}),
    ...(ex.supersetNext ? { supersetNext: true } : {}),
  });
}

/** Todas las series, con la principal. */
export const totalSets = (ex) => setCount(ex) + (ex.scheme === 'topback' ? 1 : 0);

/** Cambiar uno por otro: mantiene series y reps. La serie principal solo sigue si el nuevo también es básico. */
export function swapExercise(ex, picked) {
  const next = replaceExercise(ex, picked);
  if (!ex.name) return next;
  if (ex.scheme === 'topback' && next.type === 'basic') return { ...next, scheme: 'topback', topReps: ex.topReps, backReps: ex.backReps, backSets: ex.backSets };
  return { ...next, scheme: null, sets: totalSets(ex), reps: ex.scheme === 'topback' ? ex.backReps : ex.reps };
}

/** "4 × 8-10", o "1 × 4-6 y 3 × 6-8" con serie principal. */
export const setsText = (ex) => (ex.scheme === 'topback'
  ? `1 × ${ex.topReps.join('-')} y ${setCount(ex)} × ${ex.backReps.join('-')}`
  : `${setCount(ex)} × ${ex.reps.join('-')}`);

// ─── Día y rutina ────────────────────────────────────────────────────────

/** Quién dice qué músculos trabaja: la lista de la app o, si es propio, él mismo. */
const musclesOf = (ex) => LIBRARY[ex.name] ?? ex;

/** "Pecho · Tríceps": primero los músculos principales, del que más series lleva al que menos, y luego los que solo ayudan. */
export function inferFocus(exercises) {
  const direct = new Map();
  for (const ex of exercises) for (const m of mainMuscles(musclesOf(ex))) direct.set(m, (direct.get(m) ?? 0) + totalSets(ex));
  const main = [...direct].sort((a, b) => b[1] - a[1]).map(([m]) => m);
  return [...new Set([...main, ...exercises.flatMap(ex => musclesOf(ex).muscles ?? [])])].join(' · ');
}

export const withExercises = (day, exercises) => ({ ...day, exercises, focus: inferFocus(exercises) });
export const emptyDay = () => ({ name: '', focus: '', exercises: [] });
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

/** Lo que suman `sets` series de un ejercicio: una entera para sus músculos principales y media para los que ayudan. */
export function muscleShares(ex, sets) {
  const def = musclesOf(ex);
  const main = mainMuscles(def);
  if (!main.length) main.push(groupOf(ex.name).split(' ')[0]);
  if (main[0] === 'Otros') return [];
  return [
    ...main.map(muscle => ({ muscle, sets, helps: false })),
    ...(def.muscles ?? []).map(muscle => ({ muscle, sets: sets / 2, helps: true })),
  ];
}

/** Series por músculo a la semana, de más a menos. */
export function weeklySets(days) {
  const sum = {};
  for (const ex of days.flatMap(d => d.exercises)) {
    for (const { muscle, sets } of muscleShares(ex, totalSets(ex))) sum[muscle] = (sum[muscle] ?? 0) + sets;
  }
  return Object.entries(sum).map(([muscle, sets]) => ({ muscle, sets })).sort((a, b) => b.sets - a.sets);
}

/** Lo que dura un día, más o menos: 5 min de calentar y, por ejercicio, 1:30 de cambio, 40 s por serie y sus descansos. */
export function dayMinutes(day) {
  const seconds = day.exercises.reduce((t, ex) => {
    const n = setCount(ex) * (40 + restOf(ex));
    return t + 90 + n + (ex.scheme === 'topback' ? 40 + topRestOf(ex) : 0);
  }, 300);
  return Math.round(seconds / 60);
}

/** Si dos rutinas tienen los mismos días, ejercicios, series y reps. */
export function sameDays(a, b) {
  const key = (days) => JSON.stringify(days.map(d => [d.name, d.exercises.map(e => [e.name, setsText(e)])]));
  return key(a) === key(b);
}

/** `name`, o con número detrás si ya hay una rutina que se llama así. */
export function freeName(name, routines) {
  const taken = (n) => routines.some(r => r.name === n);
  if (!taken(name)) return name;
  let n = 2;
  while (taken(`${name} (${n})`)) n++;
  return `${name} (${n})`;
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
