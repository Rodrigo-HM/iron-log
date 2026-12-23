// ─── SERIES DE APROXIMACIÓN ────────────────────────────────────────────────
//
// Solo en el primer ejercicio grande de cada músculo del día: 2 series cortas
// (55 % × 4 y 75 % × 3 del peso de hoy) y una más al principio (40 % × 5) si
// el peso es de 100 kg o más. Reglas y fuentes: repo entrenador, conocimiento/
// reglas-entrenador.md §2e. No se apuntan: si se guardaran como series,
// cambiarían el objetivo y el progreso.

import { snapKg, weightStep } from './target';
import { muscleOf } from './recovery';

const LB = 0.45359237;
const HEAVY = 100;
const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const isDone = (st) => num(st?.kg) !== null && num(st?.reps) !== null;
export const usesBodyweight = (name) => /lastrad|dominada/i.test(name ?? '');

/** Series de aproximación para `kg` de trabajo: [{ kg, reps }]. */
export function warmupSets(exDef, history, kg) {
  const w = num(kg);
  if (w === null || w <= 0) return [];
  // Con el peso corporal ya se mueve casi toda la carga: una serie corta sin lastre.
  if (usesBodyweight(exDef?.name)) return [{ kg: 0, reps: 4 }];

  const plan = [[0.55, 4], [0.75, 3]];
  if (w >= HEAVY) plan.unshift([0.4, 5]);

  let toReal;
  if (exDef?.stack === 'lb') {
    // Pila: se baja un número entero de saltos desde el peso de hoy.
    const { stepLb } = weightStep(exDef, history);
    const top = Math.round(w / LB / 5) * 5;
    toReal = (x) => snapKg(exDef, history, (top - Math.round((top - x / LB) / stepLb) * stepLb) * LB);
  } else {
    // Discos: de 5 en 5 kg para no andar con discos pequeños (2,5 si se mueve poco peso).
    const step = exDef?.loadType === 'dumbbell' ? (num(exDef.increment) || 2) : w < 40 ? 2.5 : 5;
    // Si cae justo en medio, la última hacia arriba y las demás hacia abajo: así no quedan pegadas.
    toReal = (x, last) => Math.round(x / step + (last ? 1e-6 : -1e-6)) * step;
  }

  const out = [];
  for (const [pct, reps] of plan) {
    const real = toReal(w * pct, pct === 0.75);
    if (real > 0 && real <= w * 0.85 && !out.some(s => s.kg === real)) out.push({ kg: real, reps });
  }
  return out;
}

/**
 * ¿Toca aproximar en el ejercicio `i`? Es grande, no lleva ninguna serie hecha
 * y su músculo aún no ha trabajado hoy. Antes de empezar solo sale en el primero
 * de cada músculo; con el entreno en marcha, también en otro si se hace antes.
 */
export function needsWarmup(exercises, i, started) {
  const ex = exercises[i];
  const muscle = muscleOf(ex?.name);
  if (!muscle || ex.type === 'iso' || (ex.sets ?? []).some(isDone)) return false;
  const big = exercises.filter(o => o.type !== 'iso' && muscleOf(o.name) === muscle);
  if (big.some(o => o !== ex && (o.sets ?? []).some(isDone))) return false;
  return started || big[0] === ex;
}
