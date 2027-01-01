// ─── SERIES DE APROXIMACIÓN ────────────────────────────────────────────────
//
// Solo en el primer ejercicio grande de cada músculo del día: 2 series cortas
// (55 % × 4 y 75 % × 3 del peso de hoy) y una más al principio (40 % × 5) si
// el peso es de 100 kg o más. Reglas y fuentes: repo entrenador, conocimiento/
// reglas-entrenador.md §2e. No se apuntan: si se guardaran como series,
// cambiarían el objetivo y el progreso.

import { snapKg, weightStep, workingSets } from './target';
import { muscleOf } from './recovery';

const LB = 0.45359237;
export const HEAVY = 100;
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

const fmt = (kg) => String(kg).replace('.', ',');
/** En una línea, para el descanso anterior: "Aproxima: 40×5 · 55×4 · 75×3". */
export function warmupText(sets) {
  if (!sets?.length) return '';
  return 'Aproxima: ' + sets.map(s => (s.kg > 0 ? `${fmt(s.kg)}×${s.reps}` : `${s.reps} sin lastre`)).join(' · ');
}

/**
 * Las que faltan en el ejercicio `i` ahora mismo (vacío si no toca o ya están).
 * La misma cuenta para el móvil y el reloj. `target`: objetivo de hoy o null.
 */
export function pendingWarmup(exercises, i, exDef, history, target, last = history?.[0]) {
  if (exercises[i]?.warmupDone || !needsWarmup(exercises, i)) return [];
  const kg = target?.sets?.[0]?.kg ?? workingSets(last?.sets).w;
  return warmupSets(exDef, history, kg);
}

/** Glúteo y hombro llegan calientes del peso muerto o del press que va delante. */
const NO_WARMUP = /^(glúteo|hombro)/;

/**
 * ¿Toca aproximar en el ejercicio `i`? Solo en el principal de cada músculo (el
 * primero grande de la rutina de hoy), si no lleva ninguna serie hecha y su
 * músculo aún no ha trabajado. En los demás no sale nunca, aunque se abran o se
 * hagan antes (Rodrigo, 23/12/2026). `exercises`: uno propio, con su `main`.
 */
export function needsWarmup(exercises, i) {
  const ex = exercises[i];
  const muscle = muscleOf(ex);
  if (!muscle || NO_WARMUP.test(muscle) || ex.type === 'iso' || (ex.sets ?? []).some(isDone)) return false;
  const big = exercises.filter(o => o.type !== 'iso' && muscleOf(o) === muscle);
  return big.find(o => !o.skipped) === ex && !big.some(o => (o.sets ?? []).some(isDone));
}

/** Qué hacer si un músculo llega con poco descanso (`restWarnings`). */
export const restAdvice = ({ muscle, exercise }) => (NO_WARMUP.test(muscle)
  ? `No busques récord en la primera serie de ${exercise}.`
  : `No te saltes la aproximación en ${exercise} ni busques récord en la primera.`);
