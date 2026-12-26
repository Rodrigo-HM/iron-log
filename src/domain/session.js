// El entreno en curso, sin pantalla: los cambios que se le hacen, el resumen al
// terminar y los textos que se calculan a partir de él. Cada cambio devuelve una
// sesión nueva y no toca la que recibe.

import { getExerciseHistory } from './workouts';
import { extraLabel } from './live';
import { fmtKg } from './target';
import { warmupText } from './warmup';
import { buildEmptySession, savedSession } from './watchBrain';

/** El mismo entreno: por su número si los dos lo tienen; si no, por fecha y día de la rutina. */
export const sameSession = (a, b) => (a.id && b.id ? a.id === b.id : a.date === b.date && a.workoutId === b.workoutId);

export const isDone = (set) => set.kg !== '' && set.reps !== '';

/** Peso y reps que se enseñan en gris mientras no se tocan: el objetivo de hoy o, sin él, lo de la última vez. */
export const proposedSet = (goal, prev) => (goal ? { kg: goal.kg, reps: goal.reps } : { kg: prev?.kg, reps: prev?.reps });

/** Lo que le falta a la serie y sale propuesto, para darlo por bueno: { kg?, reps? }. */
export function acceptProposed(set, proposed) {
  const out = {};
  for (const key of ['kg', 'reps']) {
    const n = parseFloat(proposed[key]);
    if (set[key] === '' && Number.isFinite(n)) out[key] = String(n);
  }
  return out;
}

// ─── Cambios ─────────────────────────────────────────────────────────────

const change = (session, exIdx, fn) => {
  const copy = JSON.parse(JSON.stringify(session));
  fn(copy.exercises[exIdx]);
  return copy;
};

export const setField = (session, exIdx, setIdx, field, value) => change(session, exIdx, ex => { ex.sets[setIdx][field] = value; });
export const setNote = (session, exIdx, text) => change(session, exIdx, ex => { if (text) ex.note = text; else delete ex.note; });
/** Se guarda aunque quede vacío: así se borran los de sesiones anteriores. */
export const setSetup = (session, exIdx, text) => change(session, exIdx, ex => { ex.setup = text; });
export const markWarmup = (session, exIdx) => change(session, exIdx, ex => { ex.warmupDone = true; });
export const addSet = (session, exIdx) => change(session, exIdx, ex => { ex.sets.push({ kg: '', reps: '', effort: null }); });
export const removeSet = (session, exIdx) => change(session, exIdx, ex => { if (ex.sets.length > 1) ex.sets.pop(); });

/** Devuelve a su ejercicio la serie que se acaba de quitar (por nombre: mientras tanto puede haber cambiado de sitio). */
export function putSetBack(session, name, set) {
  const i = session.exercises.findIndex(e => e.name === name);
  return i === -1 ? session : change(session, i, ex => { ex.sets.push(set); });
}

/** Serie hecha en el reloj. null si ese ejercicio o esa serie no existen. */
export function markWatchSet(session, a) {
  if (!session.exercises[a.ex]?.sets[a.set]) return null;
  return change(session, a.ex, ex => {
    const st = ex.sets[a.set];
    st.kg = String(a.kg ?? '');
    st.reps = String(a.reps ?? '');
    if (a.effort) st.effort = a.effort;
  });
}

/** El mismo día vacío, de descarga o normal, con las notas y ajustes ya escritos. */
export function withDeload(session, day, dayIndex, on) {
  const next = buildEmptySession(day, dayIndex, on);
  next.exercises.forEach((ex, i) => {
    const { note, setup } = session.exercises[i] ?? {};
    if (note) ex.note = note;
    if (setup !== undefined) ex.setup = setup;
  });
  return next;
}

/**
 * Descanso tras una serie del reloj. `tipExtra`: segundos que pide el aviso.
 * Se suman aquí solo si el reloj no los ha sumado (app del reloj antigua o peso
 * cambiado a mano) y a su descanso le quedan más de 5 s: si el móvil recibe la
 * serie tarde, no se reabre un descanso ya acabado.
 */
export function watchRest(a, tipExtra, now = Date.now()) {
  let extra = a.extra || 0; // los que ya ha sumado el reloj (van en a.rest y a.endAt)
  let endAt = a.rest > 0 && a.endAt ? a.endAt : undefined;
  let rest = a.rest || 0;
  if (!extra && tipExtra > 0 && rest > 0 && (!endAt || endAt - now > 5000)) {
    extra = tipExtra;
    rest += extra;
    if (endAt) endAt += extra * 1000;
  }
  return { rest: Math.max(1, rest), endAt, extra };
}

// ─── Cuánto queda ────────────────────────────────────────────────────────

/** Por ejercicio, las series hechas y las que tocan hoy (lo saltado no cuenta): [{ name, done, total }]. */
export const setsProgress = (session) => session.exercises
  .map(({ name, sets }) => ({ name, done: sets.filter(isDone).length, total: sets.length }))
  .filter(e => e.total);

/** Los que tienen series por hacer. */
export const unfinished = (session) => setsProgress(session).filter(e => e.done < e.total);

// ─── Al terminar ─────────────────────────────────────────────────────────

/** Lo que se guarda (`filtered`: solo series hechas) y su resumen, o null si no hay ninguna. */
export function sessionSummary(session, durationSeconds, sessions) {
  const filtered = savedSession(session, durationSeconds);
  if (!filtered) return null;

  let totalVolume = 0;
  let totalSets = 0;
  let totalReps = 0;
  const prs = [];
  for (const ex of filtered.exercises) {
    const history = getExerciseHistory(sessions, ex.name);
    let bestPrevWeight = 0;
    let bestPrevReps = 0;
    for (const past of history) {
      for (const s of past.sets ?? []) {
        const kg = parseFloat(s.kg);
        const reps = parseInt(s.reps);
        if (!isNaN(kg) && kg > bestPrevWeight) bestPrevWeight = kg;
        if (!isNaN(reps) && reps > bestPrevReps) bestPrevReps = reps;
      }
    }
    let bestNowWeight = 0;
    let bestNowReps = 0;
    for (const s of ex.sets) {
      const kg = parseFloat(s.kg);
      const reps = parseInt(s.reps);
      if (!isNaN(kg) && !isNaN(reps)) {
        totalVolume += kg * reps;
        totalSets += 1;
        totalReps += reps;
        if (kg > bestNowWeight) bestNowWeight = kg;
        if (reps > bestNowReps) bestNowReps = reps;
      }
    }
    if (history.length > 0) {
      if (bestNowWeight > bestPrevWeight) prs.push({ name: ex.name, type: 'weight', value: bestNowWeight });
      else if (bestNowReps > bestPrevReps && bestNowWeight >= bestPrevWeight) {
        prs.push({ name: ex.name, type: 'reps', value: bestNowReps });
      }
    }
  }

  return {
    filtered,
    durationSeconds: filtered.durationSeconds,
    totalVolume: Math.round(totalVolume),
    totalSets,
    totalReps,
    prs,
  };
}

// ─── Textos ──────────────────────────────────────────────────────────────

// Texto de la notificación del descanso: qué serie toca y qué se hizo la
// última vez en esa misma serie.
export function nextSetInfo(exercise, lastSession, goalAt, extra = 0, warmups = []) {
  const sets = exercise.sets ?? [];
  const i = sets.findIndex(st => st.kg === '' || st.reps === '');
  if (i === -1) return { exercise: exercise.name, setText: '', lastText: '' };
  const goal = goalAt(i);
  const prev = lastSession?.sets?.[i];
  const hasPrev = prev && prev.kg !== '' && prev.kg != null && prev.reps !== '' && prev.reps != null;
  let lastText = '';
  if (warmups.length && !exercise.warmupDone) lastText = warmupText(warmups);
  else if (goal) lastText = goal.kg != null ? `Objetivo: ${fmtKg(goal.kg)} kg × ${goal.reps}` : `Objetivo: ${goal.down ? 'baja' : 'sube'} peso × ${goal.reps}`;
  else if (hasPrev) lastText = `Última vez: ${String(prev.kg).replace('.', ',')} kg × ${prev.reps}`;
  return {
    exercise: exercise.name,
    setText: `${extra > 0 ? `${extraLabel(extra)} · ` : ''}Serie ${i + 1} de ${sets.length}`,
    lastText,
  };
}

// Lo que se hizo la última vez, en una línea: "100 × 10 · 10 · 9 · 8".
export function lastSummary(lastSession, unit = '') {
  const sets = (lastSession?.sets ?? []).filter(st => st.kg !== '' && st.kg != null && st.reps !== '' && st.reps != null);
  if (!sets.length) return '';
  const groups = [];
  for (const st of sets) {
    const kg = String(st.kg).replace('.', ',');
    const g = groups[groups.length - 1];
    if (g && g.kg === kg) g.reps.push(st.reps); else groups.push({ kg, reps: [st.reps] });
  }
  return groups.map(g => `${g.kg}${unit} × ${g.reps.join(' · ')}`).join(' + ');
}

// Series que quedan, si el objetivo ya no es el del principio: "47,5 kg × 8 · 8".
export function adjustedSummary(exercise, target, goalAt) {
  const left = exercise.sets
    .map((st, i) => ({ st, i }))
    .filter(({ st }) => st.kg === '' || st.reps === '')
    .map(({ i }) => ({ goal: goalAt(i), base: target?.sets?.[i] }));
  if (left.length === exercise.sets.length || !left.length) return '';
  if (left.some(x => !x.goal || x.goal.kg == null)) return '';
  if (left.every(x => x.base && x.base.kg === x.goal.kg && Number(x.base.reps) === Number(x.goal.reps))) return '';
  return lastSummary({ sets: left.map(x => x.goal) }, ' kg');
}

export function nextSetBody(next) {
  if (!next) return '';
  return ['Siguiente: ' + next.exercise, next.setText.toLowerCase(), next.lastText.replace('Última vez:', 'la última vez')]
    .filter(Boolean).join(' · ');
}


/** Descanso de un ejercicio: "3min", "2:15", "45s". */
export function restLabel(seconds) {
  const min = Math.floor(seconds / 60), s = seconds % 60;
  if (!min) return `${s}s`;
  return s ? `${min}:${String(s).padStart(2, '0')}` : `${min}min`;
}

/** Duración al volver a un entreno en curso: fuera de su pantalla el tiempo sigue. */
export function resumedElapsed(saved, now) {
  const away = saved.savedAt ? Math.max(0, Math.floor((now - saved.savedAt) / 1000)) : 0;
  return (saved.elapsed ?? 0) + away;
}
