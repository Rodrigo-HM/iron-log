// Cambiar el entreno sobre la marcha: hacer otro ejercicio, dejar uno para luego,
// saltarlo o añadir uno. Solo cambia el entreno de hoy; la rutina, con
// `keepInRoutine`, si al terminar dice que «siempre».
//
// Marcas que lleva un ejercicio de la sesión:
//   def        su definición, si no es de la rutina de hoy
//   insteadOf  a cuál de la rutina sustituye
//   skipped    las series que ya no va a hacer (para poder recuperarlas)
//   later      se dejó para el final
// Cada cambio devuelve { session, focus }: la sesión nueva y qué ejercicio toca.

import { EXERCISE_LIBRARY, sameMove, similarExercises } from './exercise-library';
import { fillExercise, replaceExercise, withExercises } from './routine';
import { muscleOf } from './recovery';
import { isDone, lastSummary } from './session';
import { initialSets } from './watchBrain';
import { supersetGroup } from './watchSteps';
import { getExerciseHistory } from './workouts';

const copy = (x) => JSON.parse(JSON.stringify(x));
const isPending = (ex) => ex.sets.some(s => !isDone(s));
const without = (obj, ...keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

/** El primero con series por hacer desde `from`, dando la vuelta; si no queda ninguno, `from`. */
function nextPending(exercises, from) {
  for (let k = 0; k < exercises.length; k++) {
    const i = (from + k) % exercises.length;
    if (isPending(exercises[i])) return i;
  }
  return Math.min(from, exercises.length - 1);
}

// ─── Cómo sale el ejercicio nuevo ────────────────────────────────────────

/** Lo que es trabajo del hueco que ocupa, no del ejercicio. */
const SLOT = ['supersetNext', 'scheme', 'sets', 'reps', 'topReps', 'backReps', 'backSets', 'targetRpe', 'restBetweenSets', 'restTopToBackoff'];

/**
 * Definición del ejercicio elegido. `days`: la rutina (si ya está en ella, trae su
 * salto de peso y su pila). `old`: la del que sustituye, del que hereda series,
 * reps, esfuerzo y descanso; sin él, lo normal del ejercicio. `day` e `insteadOf`:
 * si se vuelve al de la rutina, sale el suyo tal cual.
 */
export function exerciseDef(picked, { days = [], day, old, insteadOf } = {}) {
  if (picked.name === insteadOf) return day.exercises.find(e => e.name === insteadOf);
  const known = days.flatMap(d => d.exercises ?? []).find(e => e.name === picked.name);
  const own = known ?? replaceExercise({}, picked);
  if (!old) return without(own, 'supersetNext');
  const topback = old.scheme === 'topback';
  return fillExercise({
    ...without(own, ...SLOT),
    scheme: null,
    sets: topback ? 1 + (old.backSets ?? 3) : old.sets,
    reps: topback ? old.backReps : old.reps,
    ...(old.targetRpe ? { targetRpe: old.targetRpe } : {}),
    ...(old.restBetweenSets ? { restBetweenSets: old.restBetweenSets } : {}),
    ...(old.supersetNext ? { supersetNext: true } : {}),
  });
}

const newExercise = (def, sets) => ({ name: def.name, type: def.type, scheme: def.scheme || null, sets });

// ─── Cambios ─────────────────────────────────────────────────────────────

/** Otro en su lugar. Las series hechas se quedan en el suyo, y el nuevo sale con las que faltan. */
export function swapInSession(session, i, def, defAt) {
  const next = copy(session);
  const old = next.exercises[i];
  const done = old.sets.filter(isDone);
  const back = def.name === old.insteadOf;
  const fresh = {
    ...newExercise(def, back && !done.length
      ? initialSets(def, !!session.isDeload)
      : old.sets.filter(s => !isDone(s)).map(() => ({ kg: '', reps: '', effort: null }))),
    ...(back ? {} : { def, insteadOf: old.insteadOf ?? old.name }),
  };
  next.exercises[i] = fresh;
  if (!done.length) return { session: next, focus: i };
  // Lo hecho, fuera de la superserie: así el nuevo ocupa su sitio en ella.
  const [start] = supersetGroup(session.exercises, defAt, i);
  next.exercises.splice(start, 0, { ...skipSets(old), def: without(defAt(i), 'supersetNext') });
  return { session: next, focus: i + 1 };
}

const skipSets = (ex) => ({ ...ex, sets: ex.sets.filter(isDone), skipped: ex.sets.filter(s => !isDone(s)) });

export function skipExercise(session, i) {
  const next = copy(session);
  next.exercises[i] = skipSets(next.exercises[i]);
  return { session: next, focus: nextPending(next.exercises, i) };
}

/** Recupera lo saltado, tal como estaba. */
export function resumeExercise(session, i) {
  const next = copy(session);
  const { skipped, ...ex } = next.exercises[i];
  next.exercises[i] = { ...ex, sets: [...ex.sets, ...(skipped ?? [])] };
  return { session: next, focus: i };
}

/** Solo tiene sentido si detrás queda algo por hacer. */
export function canLeaveForLater(session, i, defAt) {
  const [, end] = supersetGroup(session.exercises, defAt, i);
  return session.exercises.slice(end + 1).some(isPending);
}

/** Al final del entreno. Una superserie se mueve entera. */
export function leaveForLater(session, i, defAt) {
  const next = copy(session);
  const [start, end] = supersetGroup(session.exercises, defAt, i);
  const moved = next.exercises.splice(start, end - start + 1);
  next.exercises.push(...moved.map(ex => ({ ...ex, later: true })));
  return { session: next, focus: nextPending(next.exercises, start) };
}

/** Al final de la lista. `current`: el que está abierto, que sigue si le queda algo. */
export function addExercise(session, def, current) {
  const next = copy(session);
  next.exercises.push({ ...newExercise(def, initialSets(def, !!session.isDeload)), def });
  return { session: next, focus: nextPending(next.exercises, Math.max(0, current)) };
}

// ─── Qué se ofrece ───────────────────────────────────────────────────────

const MAX_DONE = 4;
const MAX_SIMILAR = 6;
/**
 * En vez de `ex` ({ name, main? }): { done, similar }, del mismo músculo y sin los de `exclude`.
 * `done`: los que ya ha hecho, del más reciente al más antiguo, con su última vez.
 * `similar`: los de la biblioteca, los más parecidos primero.
 */
export function alternatives(ex, { sessions, exclude }) {
  const { name } = ex, muscle = muscleOf(ex);
  if (!muscle) return { done: [], similar: [] };
  const fits = (e) => muscleOf(e) === muscle && !exclude.includes(e.name);
  const library = EXERCISE_LIBRARY.filter(fits);

  const types = new Map(); // nombre → tipo con el que se apuntó
  for (const e of (sessions ?? []).flatMap(s => s.exercises ?? [])) if (fits(e)) types.set(e.name, e.type);
  const done = [...types]
    .map(([n, type]) => ({
      ex: library.find(e => e.name === n) ?? { name: n, type },
      last: getExerciseHistory(sessions, n).find(h => h.sets.some(isDone)),
    }))
    .filter(x => x.last)
    .sort((a, b) => b.last.date.localeCompare(a.last.date))
    .slice(0, MAX_DONE)
    .map(({ ex, last }) => ({ ex, last: lastSummary(last, ' kg') }));

  // Uno propio no está en la biblioteca: valen todos los de su músculo.
  const known = EXERCISE_LIBRARY.some(e => e.name === name);
  const similar = (known ? similarExercises(name, exclude) : [...library].sort((a, b) => sameMove(b.name, name) - sameMove(a.name, name)))
    .filter(e => !done.some(d => d.ex.name === e.name))
    .slice(0, MAX_SIMILAR)
    .map(ex => ({ ex }));
  return { done, similar };
}

/** Todos los que ha hecho: [{ ex, last }], del entreno más reciente al más antiguo y en el orden en que los hizo. `own`: los propios. */
export function doneExercises(sessions, { exclude = [], own = [] } = {}) {
  const types = new Map();
  for (const { name, type } of [...(sessions ?? [])].sort((a, b) => b.date.localeCompare(a.date)).flatMap(s => s.exercises ?? [])) {
    if (!types.has(name) && !exclude.includes(name)) types.set(name, type);
  }
  return [...types].map(([name, type]) => ({
    ex: [...own, ...EXERCISE_LIBRARY].find(e => e.name === name) ?? { name, type },
    last: lastSummary(getExerciseHistory(sessions, name)[0], ' kg'),
  })).filter(x => x.last);
}

// ─── Al terminar: solo hoy o siempre ─────────────────────────────────────

/** Lo cambiado o añadido que ha hecho: [{ def, insteadOf? }]. */
export const routineChanges = (session) => session.exercises
  .filter(ex => ex.def && !ex.skipped && ex.sets.some(isDone))
  .map(({ def, insteadOf }) => ({ def, ...(insteadOf ? { insteadOf } : {}) }));

/** El día de la rutina con esos cambios puestos. */
export function keepInRoutine(day, changes) {
  let exercises = day.exercises;
  for (const { def, insteadOf } of changes) {
    if (exercises.some(e => e.name === def.name)) continue;
    exercises = insteadOf
      ? exercises.map(e => (e.name === insteadOf ? { ...without(def, 'supersetNext'), ...(e.supersetNext ? { supersetNext: true } : {}) } : e))
      : [...exercises, def];
  }
  return withExercises(day, exercises);
}
