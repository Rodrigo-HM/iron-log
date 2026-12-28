// ─── SEMÁFORO DE DESCARGA ───────────────────────────────────────────────────
//
// ¿Rinde menos en muchos ejercicios a la vez? Es el semáforo del entrenador (repo
// entrenador: scripts/descarga.py y conocimiento/reglas-entrenador.md §5). Si cambia
// uno, cambia el otro. Lo usa el informe semanal de quien no tiene entrenador.
// Todo mira solo hacia atrás. Los umbrales son criterio propio.

import { mainExerciseName } from './checkin';
import { sessionPoint } from './progress';
import { addDays as add, mondayOf } from './week';
import { isFree } from './workouts';

const DROP = -3;          // % por debajo de su referencia para contar que un ejercicio baja
const PART = 1 / 3;       // parte de los ejercicios de la semana que tiene que bajar
const MIN_COMPARED = 8;   // ejercicios comparables para poder dar color
const WINDOW = 35;        // días de la referencia
const PAUSE = 10;         // días sin entrenar nada: una semana entera parado
const GONE = 28;          // días sin hacer ese ejercicio
const EXPIRES = 8;        // semanas que se mantiene una referencia fija
const SUSTAINED = -4;     // % de media en 3 sesiones seguidas

const DAY = 86400000;
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / DAY);

function median(list) {
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const sameLoad = (a, b) => (a / b >= 0.8 && a / b <= 1.25) || Math.abs(a - b) <= 3;

/** En orden y cada una con sus anteriores (`before`): misma rutina y misma máquina. Marca la vuelta de una pausa. */
function prepare(points, dates, changes) {
  const tracks = {};
  return [...points].sort((a, b) => a.date.localeCompare(b.date)).map(p => {
    const all = (tracks[`${p.key}#${changes.filter(c => p.date >= c).length}`] ??= []);
    // Otra máquina: la carga salta más del 25 % (y más de 3 kg). Si coincide con una anterior, sigue esa.
    let track = [...all].sort((a, b) => b.at(-1).date.localeCompare(a.at(-1).date)).find(t => sameLoad(p.load, t.at(-1).load));
    if (!track) all.push(track = []);
    const last = track.at(-1);
    const between = last ? dates.filter(d => d >= last.date && d <= p.date) : [];
    const gap = Math.max(0, ...between.slice(1).map((d, i) => days(between[i], d)));
    const out = { ...p, week: mondayOf(p.date), before: [...track], pause: !!last && (gap >= PAUSE || days(last.date, p.date) > GONE) };
    track.push(out);
    return out;
  });
}

/** % frente a la mediana de los 35 días anteriores a `cut`; null si no hay 2 sesiones. */
function deviation(p, cut, before = p.before) {
  const ref = before.filter(x => x.date >= add(cut, -WINDOW) && x.date < cut).map(x => x.score);
  return ref.length >= 2 ? 100 * (p.score / median(ref) - 1) : null;
}

/** Media de las 3 últimas, si son 3 seguidas por debajo de lo suyo y un 4 % o más; si no, null. */
function sustained(points) {
  const last = points.slice(-3);
  if (last.length < 3 || last.some(p => p.pause)) return null;
  const dev = last.map(p => deviation(p, last[0].week, last[0].before));
  const mean = dev.reduce((a, b) => a + b, 0) / 3;
  return dev.every(d => d !== null && d < 0) && mean <= SUSTAINED ? mean : null;
}

/**
 * El color de cada semana completa anterior al lunes `until`.
 * `points`: { date, key, score, load, reps, main }, sin las descargas (sus fechas sí, en `dates`).
 * `changes`: días en que cambió de rutina · `goal`: entrenos por semana que busca.
 */
export function fatigueWeeks(points, dates, until, { changes = [], goal = 5 } = {}) {
  const all = [...new Set(dates)].sort();
  if (!all.length) return [];
  const prepared = prepare(points, all, changes);
  const trained = (monday) => all.filter(d => mondayOf(d) === monday).length;
  const latest = new Map();
  const out = [];
  let since = null; // semana en que empezó la bajada: su referencia queda fija
  for (let week = mondayOf(all[0]); week < until; week = add(week, 7)) {
    const mine = prepared.filter(p => p.week === week);
    const change = changes.filter(c => c < add(week, 7)).sort().at(-1) ?? null;
    if (since && (days(since, week) / 7 >= EXPIRES || (change && since < change))) since = null;
    const compared = mine.filter(p => !p.pause).map(p => ({ key: p.key, dev: deviation(p, since ?? week) })).filter(x => x.dev !== null);
    const down = compared.filter(x => x.dev <= DROP).map(x => x.key);
    const part = compared.length >= MIN_COMPARED ? down.length / compared.length : null;

    // Respaldo, ejercicio a ejercicio: los hechos en las 3 últimas semanas.
    mine.forEach(p => latest.set(p.key, p));
    const alive = [...latest.values()].filter(p => days(p.week, week) <= 14 && (!change || p.date >= change));
    const low = alive.map(p => ({ key: p.key, main: p.main, pct: sustained([...p.before, p]) })).filter(x => x.pct !== null);
    const minor = alive.filter(p => !p.main).length;
    const backup = low.filter(x => x.main).length >= 2 || (minor > 0 && low.filter(x => !x.main).length > minor / 2);

    let color;
    if (part === null) color = backup ? 'rojo' : 'sin datos';
    else if (part >= PART) { color = since || backup ? 'rojo' : 'ámbar'; since ??= week; }
    else { color = backup ? 'rojo' : 'verde'; since = null; }

    const pairs = mine.filter(p => p.before.length).map(p => [p, p.before.at(-1)]);
    const lighter = pairs.filter(([p, b]) => p.load < b.load && Math.abs(p.reps - b.reps) <= 1).length;
    let short = false; // semanas de menos de la mitad de lo suyo, durante la bajada o en las 3 anteriores
    for (let w = add(since ?? week, -21); w <= week; w = add(w, 7)) if (trained(w) < goal / 2) short = true;
    out.push({
      week, color, compared: compared.length, down, sustained: low, short,
      chosen: pairs.length >= MIN_COMPARED && lighter / pairs.length >= 0.5,
    });
  }
  return out;
}

/** El primer entreno de la rutina de ahora, o null si no se ve ninguno de otra. */
export function routineSince(sessions, routine) {
  const fits = (s) => {
    const names = (s.exercises ?? []).map(e => e.insteadOf ?? e.name);
    const planned = (routine?.days?.[s.workoutId]?.exercises ?? []).map(e => e.name);
    return names.filter(n => planned.includes(n)).length >= names.length / 2;
  };
  const sorted = sessions.filter(s => !isFree(s)).sort((a, b) => a.date.localeCompare(b.date));
  const last = sorted.findLastIndex(s => !fits(s));
  return last < 0 ? null : sorted[last + 1]?.date ?? null;
}

/** Con qué nombre se sigue un ejercicio: si está en varios días de la rutina, cada día aparte. */
export const trackKey = (routine, name, dayIndex) => (
  (routine?.days ?? []).filter(d => d.exercises.some(e => e.name === name)).length > 1 ? `${name}|${dayIndex}` : name);

/** El semáforo de la última semana acabada antes del lunes de `today`, o null si no hay entrenos. */
export function fatigue(sessions, routine, { today, goal, bodyWeight = 0 }) {
  const until = mondayOf(today);
  const past = (sessions ?? []).filter(s => s.date < until);
  const since = routineSince(past, routine);
  const mains = (routine?.days ?? []).map(d => mainExerciseName(d.exercises));
  const points = past.filter(s => !s.isDeload).flatMap(s => (s.exercises ?? [])
    .filter(e => !e.cut && !e.def) // lo cambiado solo ese día no entra en las tendencias
    .map(e => ({ p: sessionPoint({ name: e.name, date: s.date, workoutId: s.workoutId, sets: e.sets }, bodyWeight), e, s }))
    .filter(({ p }) => p && p.reps <= 15)
    .map(({ p, e, s }) => ({ date: s.date, key: trackKey(routine, e.name, s.workoutId), score: p.score, load: p.load || 1, reps: p.reps, main: mains.includes(e.name) })));
  return fatigueWeeks(points, past.map(s => s.date), until, { changes: since ? [since] : [], goal }).at(-1) ?? null;
}
