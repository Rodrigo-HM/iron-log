// ─── TUS MARCAS ─────────────────────────────────────────────────────────────
//
// Lo que levantarías a UNA repetición, calculado desde tus series. Fórmula de
// Epley: peso × (1 + reps / 30), la misma de Progreso. Con más de 12 reps deja
// de ser fiable y esa serie no cuenta. No suma las reps que te quedaban en
// reserva: si paraste antes del fallo, tu marca real es algo mayor.
//
// Solo informa: el objetivo de una marca no cambia el peso del día (target.js).

import { EXERCISE_LIBRARY } from './exercise-library';
import { exercisePoints, sameMachine, usesBodyweight } from './progress';

export const MAX_REPS = 12;
const LEFT_BEHIND_DAYS = 90;

const num = (v) => parseFloat(String(v ?? '').replace(',', '.'));
const round = (x, step = 0.01) => Math.round(Math.round(x / step) * step * 100) / 100;
const days = (a, b) => (new Date(b) - new Date(a)) / 86400000;

export function oneRepMax(kg, reps) {
  if (!(reps >= 1 && reps <= MAX_REPS)) return null;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

/**
 * Mejor marca de un ejercicio, { kg, set, date }, o null. En lastrados cuenta
 * el peso del cuerpo y `kg` es el lastre. Cada día de la rutina va aparte: se
 * deja fuera lo de antes de cambiar de máquina y los días en que ya no se hace.
 */
export function bestMark(sessions, name, { bodyWeight = 0 } = {}) {
  const body = usesBodyweight(name) ? bodyWeight : 0;
  const all = exercisePoints(sessions, name, { bodyWeight });
  if (!all.length) return null;
  const last = all[all.length - 1].date;
  let best = null;
  for (const day of new Set(all.map(p => p.workoutId))) {
    const points = sameMachine(all.filter(p => p.workoutId === day));
    if (days(points[points.length - 1].date, last) > LEFT_BEHIND_DAYS) continue;
    const dates = new Set(points.map(p => p.date));
    for (const s of sessions) {
      if (s.isDeload || s.workoutId !== day || !dates.has(s.date)) continue;
      for (const x of s.exercises.filter(e => e.name === name).flatMap(e => e.sets ?? [])) {
        const set = { kg: num(x.kg), reps: num(x.reps) };
        const max = oneRepMax(set.kg + body, set.reps);
        if (max > 0 && (!best || max - body > best.kg)) best = { kg: max - body, set, date: s.date };
      }
    }
  }
  return best && { ...best, kg: round(best.kg) };
}

/**
 * Ejercicios que se pueden elegir: primero los compuestos (los básicos también)
 * y luego los aislados; dentro, los que más entrenos llevan (`times`). A igual
 * número, antes los de la rutina y los más recientes.
 */
export function markOptions(sessions, routine, opts) {
  const planned = (routine?.days ?? []).flatMap(d => d.exercises ?? []);
  const recent = [...(sessions ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const done = recent.flatMap(s => s.exercises ?? []);
  const known = [...planned, ...done, ...EXERCISE_LIBRARY];
  return [...new Set([...planned, ...done].map(e => e.name))]
    .map(name => ({
      name,
      ...bestMark(sessions, name, opts),
      compound: ['basic', 'compound'].includes(known.find(e => e.name === name && e.type)?.type),
      times: recent.filter(s => s.exercises?.some(e => e.name === name)).length,
    }))
    .filter(m => m.date)
    .sort((a, b) => b.compound - a.compound || b.times - a.times);
}

const shownKg = (kg) => round(kg, kg < 20 ? 0.5 : 1);

/** Primer objetivo que se propone: el siguiente número redondo por encima de lo que se enseña. */
export function suggestGoal(kg) {
  const step = kg < 60 ? 5 : 10;
  return (Math.floor(shownKg(kg) / step) + 1) * step;
}

/** Lo que se enseña de una marca: kg redondeados, parte del objetivo (0-1) y si está conseguido. */
export function markView({ kg }, goal) {
  const shown = shownKg(kg);
  const done = shown >= goal;
  return { shown, share: done ? 1 : Math.max(0, kg / goal), done };
}
