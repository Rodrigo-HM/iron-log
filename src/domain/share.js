// Compartir una rutina: qué viaja y qué se acepta de lo que llega.
// Lo que depende de tus máquinas (salto de peso, pila en libras) y las notas no salen de tu cuenta.

import { MUSCLES } from './exercise-library';
import { cleanRoutine, fillExercise, freeName, MIN_REST, routineProblem, withExercises } from './routine';

const MAX = { days: 14, exercises: 30, sets: 20, reps: 999, rest: 9999, name: 80 };

const int = (lo, hi) => (v) => Number.isInteger(v) && v >= lo && v <= hi;
const oneOf = (...list) => (v) => list.includes(v);
const isName = (v) => typeof v === 'string' && !!v.trim() && v.length <= MAX.name;
const isRange = (v) => Array.isArray(v) && v.length === 2 && v.every(int(1, MAX.reps)) && v[0] <= v[1];
const isEffort = (v) => Array.isArray(v) && [1, 2].includes(v.length) && v.every(n => typeof n === 'number' && n >= 1 && n <= 10);
const areMuscles = (v) => Array.isArray(v) && v.length <= MUSCLES.length && v.every(m => MUSCLES.includes(m));
const isSets = int(1, MAX.sets);
const isRest = int(MIN_REST, MAX.rest);

const COMMON = {
  name: isName, type: oneOf('basic', 'compound', 'iso'), loadType: oneOf('bar', 'dumbbell', 'machine'), scheme: oneOf(null, 'topback'),
};
const OPTIONAL = { targetRpe: isEffort, restBetweenSets: isRest, supersetNext: oneOf(true, false), main: areMuscles, muscles: areMuscles }; // los músculos, solo en uno propio
const STRAIGHT = { sets: isSets, reps: isRange };
const TOPBACK = { topReps: isRange, backReps: isRange, backSets: isSets };

/** El ejercicio con solo los campos que se comparten, o null si alguno no vale. */
function packExercise(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const ex = fillExercise({ ...raw, scheme: raw.scheme ?? null });
  const top = ex.scheme === 'topback';
  const must = { ...COMMON, ...(top ? TOPBACK : STRAIGHT) };
  const may = { ...OPTIONAL, ...(top ? { restTopToBackoff: isRest } : {}) };
  if (!Object.entries(must).every(([k, ok]) => ok(ex[k]))) return null;
  const extra = Object.keys(may).filter(k => ex[k] != null);
  if (!extra.every(k => may[k](ex[k]))) return null;
  return Object.fromEntries([...Object.keys(must), ...extra].map(k => [k, k === 'name' ? ex.name.trim() : ex[k]]));
}

function packDay(raw) {
  if (!isName(raw?.name) || !Array.isArray(raw.exercises) || raw.exercises.length > MAX.exercises) return null;
  const exercises = raw.exercises.map(packExercise);
  return exercises.includes(null) ? null : withExercises({ name: raw.name.trim() }, exercises);
}

/** La rutina lista para compartir, o null si no vale. Sirve igual para la que se manda y para la que llega. */
export function packRoutine(raw) {
  if (!isName(raw?.name) || !Array.isArray(raw.days) || !raw.days.length || raw.days.length > MAX.days) return null;
  const days = raw.days.map(packDay);
  if (days.includes(null)) return null;
  const routine = { name: raw.name.trim(), days };
  return routineProblem(routine) ? null : routine;
}

/** La que ya tienes igual que esta (da igual el nombre), o undefined. */
export function alreadyHave(received, routines) {
  const key = JSON.stringify(received.days);
  return routines.find(r => JSON.stringify(packRoutine(cleanRoutine(r))?.days) === key);
}

/** Lo que se guarda al copiarla. `received`, en cada día: para no decir que la creaste tú. */
export const receivedCopy = ({ name, days }, routines) => ({ name: freeName(name, routines), days: days.map(d => ({ ...d, received: true })) });
/** Si te la pasaron con un enlace. */
export const wasReceived = ({ days }) => days.length > 0 && days.every(d => d.received);
