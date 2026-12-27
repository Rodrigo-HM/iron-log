// Series por músculo en Progreso: lo que se hace frente a lo que suma la rutina
// entera. Se cuentan igual que en Rutinas (`muscleShares`): media por serie de
// ayuda. El informe semanal (week.js) solo cuenta las directas.

import { muscleShares, totalSets } from './routine';
import { addDays, hasBoth, mondayOf } from './week';

const WEEKS = 4;

/** Filas por músculo. `done` y `plan`: [{ ex, sets }]; lo hecho se reparte entre `weeks` semanas. */
function rowsOf(done, plan, weeks) {
  const rows = new Map();
  const add = (list, key, by) => {
    for (const { ex, sets } of list) {
      for (const share of muscleShares(ex, sets)) {
        if (!rows.has(share.muscle)) rows.set(share.muscle, new Map());
        const from = rows.get(share.muscle);
        if (!from.has(ex.name)) from.set(ex.name, { name: ex.name, helps: share.helps, sets: 0, plan: 0 });
        from.get(ex.name)[key] += share.sets / by;
      }
    }
  };
  add(plan, 'plan', 1);
  add(done.filter(d => d.sets > 0), 'sets', weeks);

  const sum = (list, key) => list.reduce((t, x) => t + x[key], 0);
  return [...rows].map(([muscle, map]) => {
    const from = [...map.values()].sort((a, b) => a.helps - b.helps || b.sets - a.sets);
    const direct = sum(from.filter(x => !x.helps), 'sets'), sets = sum(from, 'sets');
    return { muscle, direct, help: sets - direct, sets, plan: sum(from, 'plan'), from };
  }).sort((a, b) => b.plan - a.plan || b.sets - a.sets);
}

/**
 * `week`: la semana en curso. `usual`: la media de las `weeks` anteriores (4, o las
 * que lleve quien empieza; null si está en la primera). Una semana sin entrenar
 * cuenta como cero. En cada músculo, `from` dice de qué ejercicios salen.
 * null si no hay entrenos.
 */
export function muscleVolume(sessions, routine, today) {
  if (!sessions?.length) return null;
  const monday = mondayOf(today);
  const first = mondayOf(sessions.reduce((min, s) => (s.date < min ? s.date : min), sessions[0].date));
  const starts = Array.from({ length: WEEKS }, (_, i) => addDays(monday, -7 * (i + 1))).filter(d => d >= first);
  const between = (from, to) => sessions.filter(s => s.date >= from && s.date < to)
    .flatMap(s => s.exercises ?? []).map(ex => ({ ex, sets: (ex.sets ?? []).filter(hasBoth).length }));
  const plan = (routine?.days ?? []).flatMap(d => d.exercises ?? []).map(ex => ({ ex, sets: totalSets(ex) }));
  return {
    weeks: starts.length,
    week: rowsOf(between(monday, addDays(monday, 7)), plan, 1),
    usual: starts.length ? rowsOf(between(starts.at(-1), monday), plan, starts.length) : null,
  };
}
