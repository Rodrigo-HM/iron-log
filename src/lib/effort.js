// Botones de esfuerzo de cada serie, con las reps que quedaban en reserva
// (RIR). En el repo del entrenador pasan como @7, @8, @9 y @10.
export const EFFORT_LEVELS = [
  { value: 'easy',  label: '💪 Fácil',     rir: '3+ en reserva', desc: 'Te quedaban 3 o más reps' },
  { value: 'good',  label: '😐 Regular',   rir: '2 en reserva',  desc: 'Te quedaban 2 reps' },
  { value: 'hard',  label: '😤 Justo',     rir: '1 en reserva',  desc: 'Te quedaba 1 rep' },
  { value: 'limit', label: '💀 Al límite', rir: '0: no salía otra', desc: 'No salía ni una más' }
];

export const EFFORT_RANK = { easy: 1, good: 2, hard: 3, limit: 4 };

/**
 * Esfuerzo objetivo del ejercicio [mín, máx] en la escala @: el de la rutina
 * (copiado de la columna Target RPE de program.md) o, si no está, 8-9 en
 * básicos y compuestos y 9-10 en aislamientos.
 */
export function targetRpe(exDef) {
  const t = exDef?.targetRpe;
  if (Array.isArray(t) && t.length && Number.isFinite(+t[0])) return [+t[0], +(t[1] ?? t[0])];
  if (Number.isFinite(+t) && t !== null && t !== '') return [+t, +t];
  return exDef?.type === 'iso' ? [9, 10] : [8, 9];
}

/** ¿Se permite "Al límite" en la última serie? Sí con objetivo @9 o más (§2b). */
export const limitOkOnLast = (exDef) => targetRpe(exDef)[0] >= 9;
