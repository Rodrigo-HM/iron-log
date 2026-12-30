// Botones de esfuerzo de cada serie, con las reps que quedaban en reserva (RIR).
// Qué significan y qué toca en cada serie: repo entrenador,
// investigacion/2026-12-27-esfuerzo/0-reglas.md. Allí pasan como @7, @8, @9 y @10.
export const EFFORT_LEVELS = [
  { value: 'easy', label: '💪 Fácil',   rir: 'quedan 3+', desc: 'Te quedaban 3 o más reps' },
  { value: 'good', label: '😐 Regular', rir: 'quedan 2',  desc: 'Te quedaban 2 reps' },
  { value: 'hard', label: '😤 Justo',   rir: 'queda 0-1', desc: 'Te quedaba 1 rep o ninguna' },
  { value: 'fail', label: '💀 Fallo',   rir: 'no salió',  desc: 'Intentaste otra y no salió: apunta solo las completas' }
];

/**
 * El nombre sin dibujo. «Al límite» (`limit`: 0 en reserva) dejó de poderse marcar el
 * 27/12/2026: se enseña en lo de antes y las reglas lo leen como Justo.
 */
export const effortLabel = (value) => ({ easy: 'Fácil', good: 'Regular', hard: 'Justo', limit: 'Al límite', fail: 'Fallo' })[value];

export const EFFORT_RANK = { easy: 1, good: 2, hard: 3, limit: 3, fail: 4 };

/** Máquina, polea o aislamiento: cansa menos y fallar tiene menos riesgo. */
const isLight = (exDef) => exDef?.type === 'iso' || (exDef?.type === 'compound' && exDef.loadType === 'machine');

/**
 * Esfuerzo objetivo del ejercicio [mín, máx] en la escala @: el de la rutina
 * (copiado de la columna Target RPE de program.md) o, si no está, 8-9 en los
 * pesados o libres y 9 en máquinas, poleas y aislamientos.
 */
export function targetRpe(exDef) {
  const t = exDef?.targetRpe;
  if (Array.isArray(t) && t.length && Number.isFinite(+t[0])) return [+t[0], +(t[1] ?? t[0])];
  if (Number.isFinite(+t) && t !== null && t !== '') return [+t, +t];
  return isLight(exDef) ? [9, 9] : [8, 9];
}

/** ¿Fallar en la última se da por bueno? Con objetivo @9 o más. Pedirlo, nunca (`aimEffort`). */
export const failOkOnLast = (exDef) => targetRpe(exDef)[0] >= 9;

/**
 * El esfuerzo que toca en la serie `si` de `n`: uno o dos de EFFORT_LEVELS. Con margen
 * al empezar y Justo al acabar; con objetivo @8 o menos, igual en todas.
 */
export function aimEffort(exDef, si, n) {
  const [lo, hi] = targetRpe(exDef);
  const last = si >= n - 1, first = si === 0 && !last;
  if (hi < 9) return hi < 8 ? ['easy'] : ['good'];
  if (exDef?.scheme === 'topback') return lo < 9 ? ['good', 'hard'] : ['hard'];
  if (last) return ['hard'];
  if (lo < 9) return first ? ['good'] : ['good', 'hard'];
  return first ? ['good', 'hard'] : ['hard'];
}

const toNum = (v) => parseFloat(String(v ?? '').replace(',', '.'));

/**
 * De los que tocan (`aims`), el que sale puesto en el reloj: «Hecha» lo guarda. Si la
 * serie pide más peso o más reps que la última vez (`prev`), el más duro; si no, como
 * salió entonces; sin nada apuntado, el más suave (Rodrigo, 30/12/2026: en 23 series
 * suyas acertó 19). Solo decide lo que se enseña, nunca el objetivo. null en descarga.
 */
export function pickEffort(aims, { kg, reps }, prev) {
  if (!aims?.length) return null;
  const soft = aims[0], hard = aims.at(-1);
  const [k, r, pk, pr] = [kg, reps, prev?.kg, prev?.reps].map(toNum);
  if (Number.isNaN(pk) || Number.isNaN(pr)) return soft;
  if (k > pk || (k === pk && r > pr)) return hard;
  return EFFORT_RANK[prev.effort] >= EFFORT_RANK[hard] ? hard : soft;
}

/** Si acabó la última con más reserva de la que toca. */
export const fellShort = (exDef, effort) => !!EFFORT_RANK[effort] && EFFORT_RANK[effort] < EFFORT_RANK[aimEffort(exDef, 0, 1)[0]];
