// ─── PROGRESO POR EJERCICIO ────────────────────────────────────────────────
//
// Pantalla de Progreso: dice si un ejercicio avanza, sigue igual o baja. Solo
// informa; no cambia el objetivo del día (eso es target.js).
//
// Compara la sesión central (mediana) de las 3 últimas con la de las 3
// anteriores, en el mismo día de la rutina. Así un mal día suelto no cuenta.
// También avanza si las 3 últimas van cada vez a más y la última ya supera a las
// 3 anteriores: son mejoras de pocas reps, que la mediana aún no enseña.
// El peso y las reps se juntan en una sola nota por sesión (Epley con el peso
// de trabajo), para que subir de peso y bajar de reps no parezca un retroceso.

import { workingSets } from './target';
import { isFree, routineOnly } from './workouts';

export const UP_PCT = 2;
export const DOWN_PCT = -3;
const WINDOW = 3;
const MIN_SESSIONS = 5;
const OLD_DAYS = 28;

// En lastrados, la carga real es el peso corporal más el lastre.
export const usesBodyweight = (name) => /lastrad|dominada/i.test(name ?? '');

// El mismo ejercicio con dos nombres: el importador de JEFIT usaba el primero.
const RENAMED = [['Dominadas', 'Dominadas lastradas'], ['Abductor máquina', 'Abductores máquina']];

/**
 * Los entrenos con cada uno de esos ejercicios bajo un solo nombre, el último
 * que ha usado. Solo para mirar el historial: lo guardado y los objetivos no
 * cambian. Si los dos están en su rutina, son ejercicios distintos.
 */
export function joinRenamed(sessions, routine = null) {
  const last = {};
  for (const s of sessions) for (const e of s.exercises ?? []) if (!(last[e.name] > s.date)) last[e.name] = s.date;
  const planned = new Set((routine?.days ?? []).flatMap(d => d.exercises ?? []).map(e => e.name));
  const to = {};
  for (const [a, b] of RENAMED) {
    if (!last[a] || !last[b] || (planned.has(a) && planned.has(b))) continue;
    if (last[a] > last[b]) to[b] = a; else to[a] = b;
  }
  if (!Object.keys(to).length) return sessions;
  return sessions.map(s => ({ ...s, exercises: (s.exercises ?? []).map(e => (to[e.name] ? { ...e, name: to[e.name] } : e)) }));
}

/** Una sesión: peso de trabajo, series, reps por serie y nota combinada. */
export function sessionPoint(h, bodyWeight = 0) {
  const { w, work } = workingSets(h.sets);
  if (w === null || !work.length) return null;
  const reps = work.reduce((a, s) => a + s.repsN, 0) / work.length;
  if (!(reps > 0)) return null;
  const load = w + (usesBodyweight(h.name) ? bodyWeight : 0);
  // Sin lastre ni peso corporal apuntado solo se pueden comparar las reps.
  return { date: h.date, workoutId: h.workoutId, kg: w, load, reps, sets: work.length, each: work.map(s => s.repsN), score: (load || 1) * (1 + reps / 30) };
}

/** Sesiones de un ejercicio, de la más antigua a la más reciente. */
export function exercisePoints(sessions, name, { dayIndex = null, bodyWeight = 0 } = {}) {
  const out = [];
  for (const s of sessions ?? []) {
    if (s.isDeload || (dayIndex !== null && (s.workoutId !== dayIndex || isFree(s)))) continue;
    for (const ex of s.exercises ?? []) {
      if (ex.name !== name || ex.cut) continue;
      const p = sessionPoint({ name, date: s.date, workoutId: s.workoutId, sets: ex.sets }, bodyWeight);
      if (p) out.push(p);
    }
  }
  return routineOnly(out).sort((a, b) => a.date.localeCompare(b.date));
}

// Un cambio de más del 25 % (y de más de 3 kg) de una sesión a la siguiente es
// otra máquina, no progreso.
export const otherMachine = (a, b) => Math.abs(b.load - a.load) > 3 && (b.load > a.load * 1.25 || b.load < a.load * 0.8);

/** Solo cuenta lo de después del último cambio de máquina. */
export function sameMachine(points) {
  let i = points.length - 1;
  while (i > 0 && !otherMachine(points[i - 1], points[i])) i--;
  return points.slice(Math.max(0, i));
}

/** La mejor sesión con la máquina de ahora (si se repite, la primera), o null si no hay con qué comparar. */
export function bestPoint(points) {
  const mine = sameMachine(points);
  return mine.length < 2 ? null : mine.reduce((best, p) => (p.score > best.score ? p : best));
}

const middle = (points) => [...points].sort((a, b) => a.score - b.score)[Math.floor((points.length - 1) / 2)];

// Las 3 últimas, si cada una mejora la anterior y no es solo recuperar lo perdido.
function climbing(points) {
  const [a, b, c] = points.slice(-WINDOW);
  const best = Math.max(...points.slice(-2 * WINDOW, -WINDOW).map(p => p.score));
  return a.score < b.score && b.score < c.score && c.score > best ? { before: a, now: c } : null;
}

const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

/**
 * Estado de un ejercicio: 'up' | 'same' | 'down', o 'new' si aún no hay
 * sesiones suficientes o hace más de 28 días que no se hace.
 */
export function exerciseTrend(allPoints, today = new Date().toISOString().slice(0, 10)) {
  const points = sameMachine(allPoints);
  const last = points[points.length - 1];
  const old = Boolean(last) && days(last.date, today) > OLD_DAYS;
  if (!last || points.length < MIN_SESSIONS || old) {
    return { status: 'new', old, points, sessions: points.length };
  }
  const change = ({ before, now }) => (now.score / before.score - 1) * 100;
  const middles = { before: middle(points.slice(-2 * WINDOW, -WINDOW)), now: middle(points.slice(-WINDOW)) };
  const climb = change(middles) >= UP_PCT ? null : climbing(points);
  const { before, now } = climb ?? middles;
  const pct = change({ before, now });
  let streak = 1;
  while (streak < points.length && points[points.length - 1 - streak].kg === last.kg) streak++;
  return {
    status: climb || pct >= UP_PCT ? 'up' : pct <= DOWN_PCT ? 'down' : 'same',
    pct, now, before, streak, points, sessions: points.length,
  };
}

/** Todos los ejercicios de la rutina activa, con su estado. Uno por ejercicio y día. */
export function routineTrends(sessions, routine, { bodyWeight = 0, today } = {}) {
  const rows = [];
  const seenDays = new Map();
  (routine?.days ?? []).forEach((d, dayIndex) => (d.exercises ?? []).forEach(ex => {
    seenDays.set(ex.name, (seenDays.get(ex.name) ?? 0) + 1);
    const points = exercisePoints(sessions, ex.name, { dayIndex, bodyWeight });
    rows.push({ name: ex.name, dayIndex, dayName: d.name, ...exerciseTrend(points, today) });
  }));
  return rows.map(r => ({ ...r, repeated: seenDays.get(r.name) > 1 }));
}

/** Los que están así, primero los que más cambian; si están igual, los que más sesiones llevan con el mismo peso. */
export const trendsBy = (rows, status) => rows.filter(r => r.status === status)
  .sort((a, b) => (status === 'same' ? b.streak - a.streak : Math.abs(b.pct) - Math.abs(a.pct)));

// Subir de peso y pasar del tope de reps al mínimo, que es lo que pide la app, baja
// la nota hasta un 6 %. Más que eso, el peso se le ha quedado grande.
const HEAVIER_PCT = -8;

/**
 * Una sesión frente a la anterior. Con el mismo peso cuentan las reps en total de las
 * series que hizo las dos veces: 1 más ya es mejor (es lo que pide la app cada día) y
 * 1 menos no es peor (Rodrigo, 29/12/2026; antes hacía falta casi 1 más por serie).
 */
function stepStatus(before, now) {
  const pct = (now.score / before.score - 1) * 100;
  if (now.kg > before.kg) return pct > HEAVIER_PCT ? 'up' : 'down';
  if (now.kg < before.kg) return pct >= UP_PCT ? 'up' : pct <= DOWN_PCT ? 'down' : 'same';
  const n = Math.min(before.each.length, now.each.length);
  const total = (p) => p.each.slice(0, n).reduce((a, r) => a + r, 0);
  const reps = total(now) - total(before);
  return reps >= 1 ? 'up' : reps <= -2 ? 'down' : 'same';
}

/**
 * Una sesión frente a las de antes (hasta 3): mejor solo si supera a todas, para que
 * recuperar lo perdido no cuente como subir; peor si queda por debajo de la mayoría,
 * para que volver a lo normal tras un día muy bueno no cuente como bajar.
 */
function sessionStatus(points, now) {
  const steps = points.map(p => stepStatus(p, now));
  if (steps.every(s => s === 'up')) return 'up';
  return steps.filter(s => s === 'down').length > steps.length / 2 ? 'down' : 'same';
}

/**
 * Cada ejercicio de un entreno frente a las 3 últimas veces que se hizo ese día de la
 * rutina, con la misma máquina. `before`: la mejor de ellas. `status`: 'up' | 'same' |
 * 'down', o null si no se puede comparar (la primera vez, otra máquina o una descarga).
 */
export function sessionChanges(session, sessions, { bodyWeight = 0 } = {}) {
  return (session.exercises ?? []).map(({ name, sets }) => {
    const { date, workoutId } = session;
    const now = sessionPoint({ name, date, workoutId, sets }, bodyWeight);
    const points = session.isDeload ? [] : exercisePoints(sessions, name, { dayIndex: workoutId, bodyWeight });
    const past = now ? sameMachine([...points.slice(0, Math.max(0, points.findIndex(p => p.date === date))), now]).slice(0, -1).slice(-WINDOW) : [];
    if (!past.length) return { name, status: null, now };
    const before = past.reduce((best, p) => (p.score >= best.score ? p : best));
    return { name, status: sessionStatus(past, now), pct: (now.score / before.score - 1) * 100, before, now };
  });
}

// Con 6 o 7 ejercicios, uno suelto no da color: hacen falta unos dos de diferencia.
const CLEAR = 0.25;

/** Varios ejercicios en una palabra: si suben claramente más de los que bajan, o al revés. null si no hay ninguno que comparar. */
export function verdict(statuses) {
  const n = (st) => statuses.filter(s => s === st).length;
  const all = n('up') + n('same') + n('down');
  if (!all) return null;
  const lead = (n('up') - n('down')) / all;
  return lead >= CLEAR ? 'up' : lead <= -CLEAR ? 'down' : 'same';
}

/** Los que ha hecho y no están en su rutina, del más reciente al más antiguo. */
export function formerExercises(sessions, routine) {
  const planned = new Set((routine?.days ?? []).flatMap(d => d.exercises ?? []).map(e => e.name));
  const names = new Set(sessions.flatMap(s => s.exercises ?? []).map(e => e.name));
  return [...names].filter(n => !planned.has(n))
    .map(name => ({ name, points: exercisePoints(sessions, name) }))
    .filter(e => e.points.length)
    .sort((a, b) => b.points[b.points.length - 1].date.localeCompare(a.points[a.points.length - 1].date));
}
