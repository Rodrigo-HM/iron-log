// ─── DATOS DEL INFORME SEMANAL ──────────────────────────────────────────────
//
// Los gráficos del informe del lunes salen de los entrenos guardados en la app;
// el entrenador solo escribe el texto. Los músculos, igual que en el repo
// entrenador (scripts/config.json, "musculos"): cada serie cuenta para uno.

import { fmtKg, workingSets } from './target';
import { exercisePoints, UP_PCT, DOWN_PCT } from './progress';
import { getNextWorkoutDayIndex } from './workouts';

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

const pad = (n) => String(n).padStart(2, '0');
const at = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (iso, n) => {
  const d = at(iso);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const mondayOf = (iso) => addDays(iso, -((at(iso).getDay() + 6) % 7));
const isDone = (s) => [s?.kg, s?.reps].every(v => v !== '' && v != null && Number.isFinite(parseFloat(String(v).replace(',', '.'))));
const doneSets = (session) => (session.exercises ?? []).flatMap(e => (e.sets ?? []).filter(isDone).map(s => ({ ...s, group: groupOf(e.name) })));

function changeText(a, b, setsA, setsB) {
  if (a.kg !== b.kg) return `${fmtKg(a.kg)} → ${fmtKg(b.kg)} kg`;
  // Mismo peso: diferencia de reps en las series que hizo las dos veces.
  const n = Math.min(setsA.length, setsB.length);
  const sum = (x) => x.slice(0, n).reduce((t, s) => t + s.repsN, 0);
  const d = sum(setsB) - sum(setsA);
  return d === 0 ? 'mismas reps' : `${d > 0 ? '+' : '−'}${Math.abs(d)} ${Math.abs(d) === 1 ? 'rep' : 'reps'}`;
}

const nameIn = (routine) => (s) => routine?.days?.[s.workoutId]?.name ?? 'Entreno';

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

  // Cada ejercicio frente a la última vez en ese mismo día de la rutina.
  const rows = [];
  for (const s of inWeek) {
    if (s.isDeload) continue;
    for (const ex of s.exercises ?? []) {
      const points = exercisePoints(sessions, ex.name, { dayIndex: s.workoutId, bodyWeight });
      const i = points.findIndex(p => p.date === s.date);
      const b = points[i], a = points[i - 1];
      if (!a || !b) continue;
      // Más de un 25 % de golpe es otra máquina, no progreso (como en progress.js).
      if (Math.abs(b.load - a.load) > 3 && (b.load > a.load * 1.25 || b.load < a.load * 0.8)) continue;
      const pct = (b.score / a.score - 1) * 100;
      const before = sessions.find(x => x.date === a.date && x.workoutId === s.workoutId && !x.isDeload)
        ?.exercises.find(e => e.name === ex.name);
      rows.push({
        name: ex.name, day: dayName(s), pct,
        status: pct >= UP_PCT ? 'up' : pct <= DOWN_PCT ? 'down' : 'same',
        text: changeText(a, b, workingSets(before?.sets).work, workingSets(ex.sets).work),
      });
    }
  }
  const by = (st) => rows.filter(r => r.status === st).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));

  // Series por músculo, y la media de las 4 semanas anteriores con entrenos.
  const count = (list) => {
    const n = {};
    for (const s of list) for (const x of doneSets(s)) n[x.group] = (n[x.group] ?? 0) + 1;
    return n;
  };
  const now = count(inWeek);
  const prev = [];
  for (let w = 1; w <= 4; w++) {
    const f = addDays(from, -7 * w), t = addDays(f, 6);
    const list = (sessions ?? []).filter(s => s.date >= f && s.date <= t);
    if (list.length) prev.push(count(list));
  }
  const planned = (routine?.days ?? []).flatMap(d => d.exercises ?? []).map(e => groupOf(e.name));
  const muscles = [...new Set([...planned, ...Object.keys(now)])]
    .map(name => ({
      name, sets: now[name] ?? 0,
      usual: prev.length >= 2 ? prev.reduce((t, c) => t + (c[name] ?? 0), 0) / prev.length : null,
    }))
    .sort((a, b) => b.sets - a.sets || (b.usual ?? 0) - (a.usual ?? 0));

  const all = inWeek.flatMap(doneSets);
  const effort = { easy: 0, good: 0, hard: 0, limit: 0 };
  for (const s of all) if (s.effort in effort) effort[s.effort]++;

  return {
    from, to, days, trainings: inWeek.length, planned: routine?.days?.length ?? 0,
    sets: all.length, up: by('up'), down: by('down'), same: by('same'),
    muscles, effort, marked: Object.values(effort).reduce((a, b) => a + b, 0),
  };
}
