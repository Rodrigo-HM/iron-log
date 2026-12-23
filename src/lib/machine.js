// ─── LA MÁQUINA DE CADA EJERCICIO ───────────────────────────────────────────
// Sirve para cualquier gimnasio: los saltos salen de la rutina o del historial
// de cada persona, y los ajustes fijos los escribe ella.

import { snapKg, weightStep } from './target';

const LB = 0.45359237;
const round = (x) => Math.round(x * 100) / 100;

/**
 * Cómo se mueve el peso al deslizar el dedo: (base, n) => peso `n` saltos más
 * arriba (o más abajo). Con el salto de la máquina si se sabe (puesto en la
 * rutina o visto en su historial); si no, de 1 en 1. Siempre desde el peso que
 * hay, como el reloj: así vale aunque la máquina no empiece en un múltiplo.
 */
export function kgMover(exDef, history) {
  let s = {};
  try { s = weightStep(exDef, history); } catch {}
  if (exDef?.stack === 'lb') {
    const stepLb = s.stepLb || 5;
    return (base, n) => {
      if (!n) return base;
      const lb = Math.round(base / LB / 5) * 5 + n * stepLb;
      return lb <= 0 ? 0 : snapKg(exDef, history, lb * LB);
    };
  }
  const step = s.step || 1;
  return (base, n) => Math.max(0, round(base + n * step));
}

/** Ajustes fijos del ejercicio (asiento, agarre…): los últimos que guardó, en cualquier día. */
export function lastSetup(sessions, name) {
  let found = null;
  for (const s of sessions ?? []) {
    for (const ex of s.exercises ?? []) {
      if (ex.name === name && typeof ex.setup === 'string' && (!found || s.date >= found.date)) {
        found = { date: s.date, setup: ex.setup };
      }
    }
  }
  return found?.setup ?? '';
}
