// Ejercicios propios: los que crea cada persona porque no están en la lista de la app.
// Viven en sus ajustes: { name, type, loadType, main, muscles, was?, off? }.
//   main, muscles  los principales y los que ayudan; puede haber varios de cada
//   was  nombres que tuvo antes. Lo guardado no se reescribe: al leerlo se le pone el de ahora
//   off  quitado de su lista; se queda para que su historial no se parta
// Los de la app son fijos: nombre, material, tipo y músculos no se cambian.

import { EXERCISE_LIBRARY, plain } from './exercise-library';
import { totalSets } from './routine';

const FIXED = new Map(EXERCISE_LIBRARY.map(e => [plain(e.name), e.name]));

/** Si es uno de los de la app. */
export const isFixed = (name) => FIXED.get(plain(name)) === name;

/** Los que se ofrecen al buscar. */
export const shownOwn = (own) => (own ?? []).filter(e => !e.off);

/** Mueve más de una articulación si trabaja más de un músculo: es lo que se propone. */
export const typeFor = (main, muscles) => (main.length + muscles.length > 1 ? 'compound' : 'iso');

/** Lo que falta para guardarlo, o null. `before`: cómo se llama ahora, si ya existía. */
export function ownProblem(ex, own, before = null) {
  const name = ex.name?.trim(), same = (n) => plain(n) === plain(name);
  if (!name) return 'Falta el nombre.';
  const others = own.filter(e => e.name !== before);
  if (FIXED.has(plain(name)) || shownOwn(others).some(e => same(e.name))) return `Ya hay un ejercicio que se llama «${name}».`;
  const old = others.find(e => e.was?.some(same));
  if (old) return `«${old.name}» se llamaba así antes. Elige otro nombre.`;
  if (!ex.loadType) return 'Falta con qué se hace.';
  if (!ex.main?.length) return 'Falta el músculo principal.';
  return null;
}

/** La lista con `ex` creado o cambiado. */
export function putOwn(own, { name, type, loadType, main, muscles }, before = null) {
  const next = { name: name.trim(), type, loadType, main, muscles };
  const old = own.find(e => e.name === before) ?? own.find(e => plain(e.name) === plain(next.name));
  const was = [...new Set([...(old?.was ?? []), old?.name ?? before])].filter(n => n && n !== next.name);
  const saved = { ...next, ...(was.length ? { was } : {}) };
  return old ? own.map(e => (e === old ? saved : e)) : [...own, saved];
}

export const hideOwn = (own, name) => own.map(e => (e.name === name ? { ...e, off: true } : e));

// ─── Al leer: con el nombre y los datos de ahora ─────────────────────────

const finder = (own) => {
  const by = new Map((own ?? []).flatMap(e => [e.name, ...(e.was ?? [])].map(n => [n, e])));
  return (name) => by.get(name);
};
const sameList = (a, b) => String(a) === String(b);
/** Como `list.map(fn)`, pero si nada cambia devuelve la misma lista. */
const mapSame = (list, fn) => {
  const next = list.map(fn);
  return next.some((x, i) => x !== list[i]) ? next : list;
};

/** Un ejercicio de la rutina con lo que dice la lista; las series, reps y descansos son suyos. */
function planned(ex, find) {
  const mine = find(ex.name);
  if (!mine) return ex;
  const { name, type, loadType, main, muscles } = mine;
  if (ex.name === name && ex.type === type && ex.loadType === loadType && sameList(ex.main, main) && sameList(ex.muscles, muscles)) return ex;
  const top = ex.scheme === 'topback' && type !== 'basic' ? { scheme: null, sets: totalSets(ex), reps: ex.backReps } : {};
  return { ...ex, ...top, name, type, loadType, main, muscles };
}

function done(ex, find) {
  const mine = find(ex.name), other = find(ex.insteadOf), def = ex.def && planned(ex.def, find);
  if ((!mine || (ex.name === mine.name && sameList(ex.main, mine.main) && sameList(ex.muscles, mine.muscles))) && (!other || other.name === ex.insteadOf) && def === ex.def) return ex;
  return { ...ex, ...(mine ? { name: mine.name, main: mine.main, muscles: mine.muscles } : {}), ...(other ? { insteadOf: other.name } : {}), ...(def ? { def } : {}) };
}

const eachExercise = (list, fn) => mapSame(list, x => {
  const exercises = mapSame(x.exercises ?? [], fn);
  return exercises === (x.exercises ?? exercises) ? x : { ...x, exercises };
});

export function ownRoutines(routines, own) {
  if (!own?.length) return routines;
  const find = finder(own);
  return mapSame(routines, r => {
    const days = eachExercise(r.days, ex => planned(ex, find));
    return days === r.days ? r : { ...r, days };
  });
}

export function ownSessions(sessions, own) {
  if (!own?.length) return sessions;
  const find = finder(own);
  return eachExercise(sessions, ex => done(ex, find));
}

export function ownMarks(marks, own) {
  const find = finder(own);
  return marks.map(m => ({ ...m, name: find(m.name)?.name ?? m.name }));
}
