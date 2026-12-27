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

/**
 * El esfuerzo que toca en la serie `si` de `n`: uno o dos de EFFORT_LEVELS. Con margen
 * al empezar y más cerca del fallo al acabar; «Al límite», solo en la última y con
 * objetivo @9 o más (conocimiento/reglas-entrenador.md §2b, «Esfuerzo orientativo»).
 */
export function aimEffort(exDef, si, n) {
  const [lo, hi] = targetRpe(exDef);
  const last = si >= n - 1, first = si === 0 && !last;
  const [from, to] = exDef?.scheme === 'topback' || hi < 9 ? [lo, hi]
    : lo < 9 ? (last ? [9, 9] : first ? [8, 8] : [8, 9])
    : last ? [9, 10] : first ? [8, 9] : [9, 9];
  return EFFORT_LEVELS.map(l => l.value).filter(v => EFFORT_RANK[v] + 6 >= from && EFFORT_RANK[v] + 6 <= to);
}
