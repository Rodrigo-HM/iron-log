// ─── LA MÁQUINA DE CADA EJERCICIO ───────────────────────────────────────────
// Sirve para cualquier gimnasio: los saltos salen de la rutina o del historial
// de cada persona, y los ajustes fijos los escribe ella.

import { weightStep } from './target';

const round = (x) => Math.round(x * 100) / 100;

/**
 * Lo que cambia el peso al moverlo a mano, en el móvil y en el reloj: el salto de la
 * rutina; en las pilas en libras, de 1 en 1 (Rodrigo, 28/12/2026); si no, el que usa
 * en esa máquina, o 1 si no se sabe.
 */
export function moveStep(exDef, history) {
  if (exDef?.stack === 'lb' && !(Number(exDef.increment) > 0)) return 1;
  try { return weightStep(exDef, history).step || 1; } catch { return 1; }
}

/**
 * Cómo se mueve el peso al deslizar el dedo: (base, n) => peso `n` saltos más
 * arriba (o más abajo), desde el que hay. De 1 en 1 cae en kilos enteros: de 81,3
 * a 82 o a 81. En el reloj hace lo mismo `moveKg` (MainActivity.java).
 */
export function kgMover(exDef, history) {
  const step = moveStep(exDef, history);
  return (base, n) => {
    if (!n) return base;
    const from = step !== 1 ? base : n > 0 ? Math.floor(base) : Math.ceil(base);
    return Math.max(0, round(from + n * step));
  };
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
