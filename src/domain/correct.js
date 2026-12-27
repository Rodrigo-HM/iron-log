// Corregir un entreno ya guardado. Se trabaja sobre un borrador (`draftOf`), que
// recuerda en `was` qué ejercicio y qué serie era cada uno, para saber qué ha
// cambiado; lo que se guarda (`fixedSession`) ya no lo lleva. La rutina no cambia.

import { exerciseDef } from './swap';
import { computeTarget } from './target';
import { buildEmptySession } from './watchBrain';
import { getExerciseHistory, getNextWorkoutDayIndex, isFree } from './workouts';

const copy = (x) => JSON.parse(JSON.stringify(x));
const without = (obj, ...keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));
const isValid = (s) => parseFloat(s.kg) >= 0 && parseFloat(s.reps) > 0;

export const draftOf = (session) => ({
  ...without(copy(session), 'pending'),
  exercises: copy(session.exercises).map((ex, was) => ({ ...ex, was, sets: ex.sets.map((s, i) => ({ ...s, was: i })) })),
});

/** Para apuntar uno que no se apuntó: ese día de la rutina, con las series por rellenar. */
export const blankSession = (day, workoutId, date) => ({ ...buildEmptySession(day, workoutId), date });

/** Lo que se guarda, sin series a medias. null si no queda ninguna. */
export function fixedSession(draft) {
  const exercises = draft.exercises
    .map(ex => ({ ...without(ex, 'was'), sets: ex.sets.filter(isValid).map(s => without(s, 'was')) }))
    .filter(ex => ex.sets.length);
  return exercises.length ? { ...draft, exercises } : null;
}

const key = (session) => JSON.stringify(fixedSession(session)?.exercises ?? []);
export const isChanged = (draft, original) => key(draft) !== key(draftOf(original));

/** Si esa serie es nueva o tiene otro peso, otras reps u otro esfuerzo. */
export function setChanged(draft, original, i, si) {
  const ex = draft.exercises[i], set = ex.sets[si];
  const old = original.exercises[ex.was]?.sets[set.was];
  return !old || ['kg', 'reps', 'effort'].some(k => (old[k] ?? null) !== (set[k] ?? null));
}

// ─── Cambios ─────────────────────────────────────────────────────────────

const change = (draft, i, fn) => ({ ...draft, exercises: draft.exercises.map((ex, k) => (k === i ? fn(ex) : ex)) });

/** Cuántas de las demás series siguen con el peso `kg`. */
export const otherWithKg = (draft, i, si, kg) => draft.exercises[i].sets.filter((s, k) => k !== si && s.kg === kg).length;
export const setKgEverywhere = (draft, i, from, to) => change(draft, i, ex => ({ ...ex, sets: ex.sets.map(s => (s.kg === from ? { ...s, kg: to } : s)) }));
export const removeSetAt = (draft, i, si) => change(draft, i, ex => ({ ...ex, sets: ex.sets.filter((_, k) => k !== si) }));
export const removeExercise = (draft, i) => ({ ...draft, exercises: draft.exercises.filter((_, k) => k !== i) });

/** Una serie más, como la última. */
export const copyLastSet = (draft, i) => change(draft, i, ex => ({
  ...without(ex, 'cut'), sets: [...ex.sets, without(ex.sets.at(-1) ?? { kg: '', reps: '', effort: null }, 'was', 'isTopSet')],
}));

/** El que hizo de verdad. Si no es el que tocaba, queda como al cambiarlo entrenando (swap.js). */
export function renameExercise(draft, i, picked, { day, days = [] } = {}) {
  const ex = draft.exercises[i];
  const planned = (name) => day?.exercises.find(e => e.name === name);
  const insteadOf = ex.insteadOf ?? (planned(ex.name) ? ex.name : undefined);
  const def = exerciseDef(picked, { days, day, old: ex.def ?? planned(ex.name), insteadOf: planned(insteadOf) && insteadOf });
  const plain = { ...without(ex, 'def', 'insteadOf'), name: picked.name, type: def.type };
  const usual = planned(picked.name) && (!insteadOf || insteadOf === picked.name);
  if (usual || !(insteadOf || ex.def)) return change(draft, i, () => plain);
  return change(draft, i, () => ({ ...plain, def, ...(insteadOf ? { insteadOf } : {}) }));
}

/** Uno que hizo y no apuntó, con una serie por rellenar. */
export function addForgotten(draft, picked, { day, days = [] } = {}) {
  const def = exerciseDef(picked, { days });
  const usual = day?.exercises.some(e => e.name === picked.name);
  const ex = { name: def.name, type: def.type, scheme: null, sets: [{ kg: '', reps: '', effort: null }], ...(usual ? {} : { def }) };
  return { ...draft, exercises: [...draft.exercises, ex] };
}

// ─── Qué cambia ──────────────────────────────────────────────────────────

const plainText = (target) => target && target.text.replace(/^Hoy: /, '').replace(/^\p{Lu}/u, c => c.toLowerCase());

/** Los ejercicios de ese día de la rutina a los que les cambia el próximo objetivo: [{ name, before, after }]; null, sin objetivo. */
export function nextChanges(draft, original, { sessions, day, phase, today }) {
  const fixed = fixedSession(draft);
  const now = [...sessions.filter(s => s !== original), ...(fixed ? [fixed] : [])];
  const next = (list, exDef) => plainText(computeTarget(exDef, getExerciseHistory(list, exDef.name), {
    today, dayIndex: original.workoutId, phase, trainingDates: [...new Set(list.map(s => s.date))].sort(),
  }));
  return (day?.exercises ?? [])
    .map(exDef => ({ name: exDef.name, before: next(sessions, exDef), after: next(now, exDef) }))
    .filter(c => c.before !== c.after);
}

/** Lo que pasa al borrarlo: series y diario que se pierden, de qué fecha saldrán los pesos y qué día vuelve a tocar (null, si no cambia). */
export function deleteInfo(session, sessions, days = []) {
  const rest = sessions.filter(s => s !== session);
  const same = rest.filter(s => s.workoutId === session.workoutId && !s.isDeload).map(s => s.date).sort();
  const latest = !session.isDeload && !isFree(session) && !same.some(d => d > session.date);
  const [now, then] = [sessions, rest].map(list => getNextWorkoutDayIndex(list, days.length));
  return {
    sets: session.exercises.reduce((n, ex) => n + ex.sets.length, 0),
    diary: !!session.checkin,
    previous: (latest && same.at(-1)) || null,
    next: now !== then ? days[then]?.name ?? null : null,
  };
}
