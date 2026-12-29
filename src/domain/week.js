// ─── DATOS DEL INFORME SEMANAL ──────────────────────────────────────────────
//
// Los gráficos del informe semanal salen de los entrenos guardados en la app;
// el entrenador solo escribe el texto. Los músculos, igual que en el repo
// entrenador (scripts/config.json, "musculos"): cada serie cuenta para uno
// (en un ejercicio propio, para cada uno de sus principales).

import { fmtKg, workingSets } from './target';
import { sessionChanges, verdict } from './progress';
import { dayOf, getNextWorkoutDayIndex } from './workouts';
import { EXERCISE_LIBRARY } from './exercise-library';

// Solo para los que no están en la lista de la app ni son propios (nombres antiguos o
// de otra app): se saca del nombre.
const GROUPS = [
  [/laterales/i, 'Hombro lateral'],
  [/p[aá]jaros|face pull/i, 'Hombro posterior'],
  [/press (de )?hombro|press militar|press arnold|frontales/i, 'Hombro frontal'],
  [/press franc|tr[ií]ceps/i, 'Tríceps'],
  [/press (inclinado|banca|declinado)|aperturas|fondos|cruce de poleas/i, 'Pecho'],
  [/dominadas|remo|jal[oó]n|pull-?over|encogimientos|peso muerto(?! rumano)/i, 'Espalda'],
  [/femoral|rumano/i, 'Femoral'],
  [/curl/i, 'Bíceps'],
  [/gemelo/i, 'Gemelo'],
  [/hack|cu[aá]driceps|sentadilla|prensa|zancada/i, 'Cuádriceps'],
  [/abductor|hip thrust|gl[uú]teo/i, 'Glúteo'],
  [/aductor/i, 'Aductores'],
  [/crunch|colgado/i, 'Abdomen'],
];
export const groupOf = (name) => GROUPS.find(([re]) => re.test(name ?? ''))?.[1] ?? 'Otros';
const LISTED = new Map(EXERCISE_LIBRARY.map(e => [e.name, e.group ?? e.muscle]));
/**
 * Los de un ejercicio: la lista de la app o, si es propio (own.js), los que dijo quien
 * lo creó. En algunas rutinas `main: true` solo marca el principal del día.
 */
export const muscleGroups = (ex) => (Array.isArray(ex.main) ? ex.main : [LISTED.get(ex.name) ?? groupOf(ex.name)]);

const pad = (n) => String(n).padStart(2, '0');
const at = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (iso, n) => {
  const d = at(iso);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
/** El lunes de esa semana. */
export const mondayOf = (iso) => addDays(iso, -((at(iso).getDay() + 6) % 7));
/** Una serie con su peso y sus reps. */
export const hasBoth = (s) => [s?.kg, s?.reps].every(v => v !== '' && v != null && Number.isFinite(parseFloat(String(v).replace(',', '.'))));
const doneSets = (session) => (session.exercises ?? []).flatMap(e => (e.sets ?? []).filter(hasBoth).map(s => ({ ...s, groups: muscleGroups(e) })));

function changeText(a, b, setsA, setsB) {
  if (a.kg !== b.kg) return `${fmtKg(a.kg)} → ${fmtKg(b.kg)} kg`;
  // Mismo peso: diferencia de reps en las series que hizo las dos veces.
  const n = Math.min(setsA.length, setsB.length);
  const sum = (x) => x.slice(0, n).reduce((t, s) => t + s.repsN, 0);
  const d = sum(setsB) - sum(setsA);
  return d === 0 ? 'mismas reps' : `${d > 0 ? '+' : '−'}${Math.abs(d)} ${Math.abs(d) === 1 ? 'rep' : 'reps'}`;
}

const nameIn = (routine) => (s) => dayOf(routine?.days, s.workoutId)?.name ?? 'Entreno';

/**
 * La semana en curso, para Inicio: los nombres de lo entrenado cada día, cuántos
 * van de `goal`, los que quedan en el orden de la rutina y el que toca hoy
 * (`next`: null si ya se ha entrenado o no queda ninguno).
 */
export function thisWeek(sessions, routine, { goal, today }) {
  const monday = mondayOf(today);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    const done = (sessions ?? []).filter(s => s.date === date);
    return {
      date, number: at(date).getDate(), today: date === today,
      names: done.map(nameIn(routine)), deload: done.length > 0 && done.every(s => s.isDeload),
    };
  });
  const done = days.reduce((n, d) => n + d.names.length, 0);
  const total = routine.days.length;
  const first = getNextWorkoutDayIndex(sessions, total);
  const left = Array.from({ length: Math.max(0, goal - done) }, (_, i) => routine.days[(first + i) % total].name);
  const trained = days.some(d => d.today && d.names.length);
  return { days, done, goal, left, next: trained ? null : left[0] ?? null };
}

/** Las fechas entrenadas de la semana. */
export const trainedDates = (week) => week.days.filter(d => d.names.length).map(d => d.date);

/** Las que no estaban la última vez que se miró (`seen`: null si nunca se ha mirado). */
export const newDays = (week, seen) => (seen ? trainedDates(week).filter(d => !seen.includes(d)) : []);

/**
 * El calendario de Progreso. `month`: 'AAAA-MM'. Semanas enteras, con los días del
 * mes de al lado que hagan falta; cada día, lo entrenado y cómo fue (`verdict`).
 * `done`: entrenos de la semana, o null si aún no ha llegado o es de antes de empezar.
 */
export function monthCalendar(sessions, routine, { month, goal, today, bodyWeight = 0 }) {
  const first = (sessions ?? []).reduce((min, s) => (min && min < s.date ? min : s.date), null);
  const weeks = [];
  for (let monday = mondayOf(`${month}-01`); monday.slice(0, 7) <= month; monday = addDays(monday, 7)) {
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i);
      const done = (sessions ?? []).filter(s => s.date === date);
      return {
        date, number: at(date).getDate(), today: date === today, inMonth: date.startsWith(month),
        sessions: done, names: done.map(nameIn(routine)),
        deload: done.length > 0 && done.every(s => s.isDeload),
        verdict: verdict(done.flatMap(s => sessionChanges(s, sessions, { bodyWeight })).map(c => c.status)),
      };
    });
    const counts = first && monday <= today && days[6].date >= first;
    weeks.push({ days, done: counts ? days.reduce((n, d) => n + d.sessions.length, 0) : null });
  }
  return { weeks, goal, trainings: (sessions ?? []).filter(s => s.date.startsWith(month)).length };
}

/**
 * El lunes que cierra la semana del informe: el que viene, en cuanto están hechos los
 * `goal` entrenos de esta; si no, el de esta semana, que cierra la pasada.
 */
export function reportMonday(sessions, { goal, today }) {
  const monday = mondayOf(today), next = addDays(monday, 7);
  const done = (sessions ?? []).filter(s => s.date >= monday && s.date < next && doneSets(s).length).length;
  return done >= goal ? next : monday;
}

/**
 * Semana que resume un informe con fecha `refDate`: la de lunes a domingo
 * anterior. null si no hay ningún entreno guardado de esa semana.
 */
export function weekReport(sessions, routine, refDate, { bodyWeight = 0 } = {}) {
  if (!refDate) return null;
  const from = addDays(mondayOf(refDate.slice(0, 10)), -7);
  const to = addDays(from, 6);
  const inWeek = (sessions ?? []).filter(s => s.date >= from && s.date <= to && doneSets(s).length)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!inWeek.length) return null;

  const dayName = nameIn(routine);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(from, i);
    const done = inWeek.filter(s => s.date === date);
    return { date, names: done.map(dayName), deload: done.length > 0 && done.every(s => s.isDeload) };
  });

  // Cada ejercicio frente a las 3 últimas veces en ese mismo día de la rutina.
  const rows = [];
  for (const s of inWeek) {
    const work = (x, name) => workingSets(x?.exercises.find(e => e.name === name)?.sets).work;
    for (const { name, status, pct, before: a, now: b } of sessionChanges(s, sessions, { bodyWeight })) {
      if (!status) continue;
      const last = sessions.find(x => x.date === a.date && x.workoutId === s.workoutId && !x.isDeload);
      rows.push({ name, day: dayName(s), pct, status, text: changeText(a, b, work(last, name), work(s, name)) });
    }
  }
  const by = (st) => rows.filter(r => r.status === st).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));

  // Series por músculo, y la media de las 4 semanas anteriores con entrenos.
  const count = (list) => {
    const n = {};
    for (const s of list) for (const g of doneSets(s).flatMap(x => x.groups)) n[g] = (n[g] ?? 0) + 1;
    return n;
  };
  const now = count(inWeek);
  const prev = [];
  for (let w = 1; w <= 4; w++) {
    const f = addDays(from, -7 * w), t = addDays(f, 6);
    const list = (sessions ?? []).filter(s => s.date >= f && s.date <= t);
    if (list.length) prev.push(count(list));
  }
  const planned = (routine?.days ?? []).flatMap(d => d.exercises ?? []).flatMap(muscleGroups);
  const muscles = [...new Set([...planned, ...Object.keys(now)])]
    .map(name => ({
      name, sets: now[name] ?? 0,
      usual: prev.length >= 2 ? prev.reduce((t, c) => t + (c[name] ?? 0), 0) / prev.length : null,
    }))
    .sort((a, b) => b.sets - a.sets || (b.usual ?? 0) - (a.usual ?? 0));

  const all = inWeek.flatMap(doneSets);
  const effort = { easy: 0, good: 0, hard: 0, limit: 0, fail: 0 };
  for (const s of all) if (s.effort in effort) effort[s.effort]++;

  return {
    from, to, days, trainings: inWeek.length, planned: routine?.days?.length ?? 0,
    sets: all.length, up: by('up'), down: by('down'), same: by('same'),
    muscles, effort, marked: Object.values(effort).reduce((a, b) => a + b, 0),
  };
}
