// ─── OBJETIVO DEL DÍA (regla del programa del entrenador) ──────────────────
//
// Doble progresión: primero repeticiones hasta el tope del rango en todas las
// series; cuando se consigue, se sube el peso un salto y se vuelve al mínimo
// del rango. Mientras tanto, mismo peso y una repetición más en la primera
// serie que no llegó al tope (en definición, igualar la marca también vale).
//
// No decide descargas ni detecta estancamientos: eso lo valora el entrenador
// en la revisión semanal.

import { DEFAULT_INCREMENT } from './workouts';

const STALE_DAYS = 28;

const num = (v) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

const round = (x) => Math.round(x * 100) / 100;

export function fmtKg(x) {
  if (x === null || x === undefined) return '';
  return String(round(x)).replace('.', ',');
}

function doneSets(sets) {
  return (sets ?? [])
    .map(s => ({ ...s, kgN: num(s.kg), repsN: num(s.reps) }))
    .filter(s => s.kgN !== null && s.repsN !== null);
}

/**
 * Salto de peso del ejercicio: el de Rutinas si está puesto; si no, barra 2,5
 * y mancuernas 2; en máquinas y poleas, el salto más habitual del historial
 * (null si no se puede saber: entonces se dice "sube al siguiente peso").
 */
export function weightStep(exDef, history) {
  const explicit = num(exDef?.increment);
  if (explicit && explicit > 0) return { step: explicit, source: 'rutina' };
  const loadType = exDef?.loadType ?? 'bar';
  if (loadType !== 'machine') return { step: DEFAULT_INCREMENT[loadType] ?? 2.5, source: 'defecto' };
  // Saltos reales que has hecho de una sesión a la siguiente (peso de trabajo).
  const ws = (history ?? []).slice(0, 40)
    .map(h => doneSets(h.sets).map(x => x.kgN))
    .filter(a => a.length)
    .map(a => Math.max(...a))
    .reverse();
  const counts = new Map();
  for (let i = 1; i < ws.length; i++) {
    const d = round(ws[i] - ws[i - 1]);
    if (d >= 1 && d <= 10) counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  // Hace falta haberlo visto al menos dos veces; si no, "siguiente peso".
  const seen = [...counts.entries()].filter(([, c]) => c >= 2);
  if (!seen.length) return { step: null, source: 'desconocido' };
  // El más frecuente; a igualdad, el más pequeño.
  const [best] = seen.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return { step: best[0], source: 'historial' };
}

const kgLabel = (kg) => (kg != null ? `${fmtKg(kg)} kg` : 'siguiente peso');

function daysBetween(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 86400000);
}

// Progresión de un bloque de series rectas (mismo rango de repeticiones).
function progressBlock(sets, n, lo, hi, step) {
  const w = Math.max(...sets.map(s => s.kgN));
  const work = sets.filter(s => s.kgN === w);
  const allTop = work.length >= n && work.slice(0, n).every(s => s.repsN >= hi);
  if (allTop) {
    return {
      up: true,
      sets: Array.from({ length: n }, () => ({ kg: step ? round(w + step) : null, reps: lo })),
      weight: step ? round(w + step) : null,
      from: w,
    };
  }
  // Mismo peso: repetir las reps de la última vez y +1 en la primera serie
  // que no llegó al tope.
  const reps = Array.from({ length: n }, (_, i) => Math.min(hi, work[i]?.repsN ?? work[work.length - 1]?.repsN ?? lo));
  const k = reps.findIndex(r => r < hi);
  if (k !== -1) reps[k] = Math.min(hi, reps[k] + 1);
  return { up: false, sets: reps.map(r => ({ kg: w, reps: r })), weight: w, plusSet: k };
}

/**
 * Objetivo de hoy para un ejercicio.
 * Devuelve null si no hay historial. Si no, { sets: [{kg, reps}], text, reason, stale }.
 * `sets` va en el mismo orden que las series de la sesión (top set primero).
 */
export function computeTarget(exDef, history, { today = new Date().toISOString().slice(0, 10) } = {}) {
  if (!exDef) return null;
  const last = (history ?? []).find(h => doneSets(h.sets).length > 0);
  if (!last) return null;
  const sets = doneSets(last.sets);
  const { step } = weightStep(exDef, history);
  const age = daysBetween(last.date, today);

  // Mucho tiempo sin hacerlo: retomar con la última referencia, sin subir.
  if (age > STALE_DAYS) {
    const weeks = Math.round(age / 7);
    return {
      stale: true,
      sets: sets.map(s => ({ kg: s.kgN, reps: s.repsN })),
      text: `Retoma: ${fmtKg(sets[0].kgN)} kg × ${sets.map(s => s.repsN).join(' · ')}`,
      reason: `hace ${weeks} semanas que no lo haces: sin subir hasta ver cómo responde`,
    };
  }

  if (exDef.scheme === 'topback') {
    const [tLo, tHi] = exDef.topReps ?? [4, 6];
    const [bLo, bHi] = exDef.backReps ?? [8, 10];
    const nBack = exDef.backSets ?? 3;
    const top = sets.filter(s => s.isTopSet);
    const back = sets.filter(s => s.isBackOff);
    const topSets = top.length ? top : sets.slice(0, 1);
    const backSets = back.length ? back : sets.slice(1);
    const t = progressBlock(topSets, 1, tLo, tHi, step);
    const b = backSets.length ? progressBlock(backSets, nBack, bLo, bHi, step) : null;
    const parts = [];
    const reasons = [];
    parts.push(`Top ${kgLabel(t.sets[0].kg)} × ${t.up ? `${tLo}-${tHi}` : t.sets[0].reps}`);
    if (t.up) reasons.push(step ? `top: sube ${fmtKg(step)} kg` : 'top: toca subir al siguiente peso');
    if (b) {
      parts.push(`back ${kgLabel(b.sets[0].kg)} × ${b.up ? `${bLo}-${bHi}` : b.sets.map(s => s.reps).join(' · ')}`);
      if (b.up) reasons.push(step ? `back-offs: sube ${fmtKg(step)} kg` : 'back-offs: toca subir al siguiente peso');
      else if (b.plusSet !== -1) reasons.push(`back-offs: +1 rep en la ${b.plusSet + 1}ª`);
    }
    if (!t.up) reasons.unshift(t.sets[0].reps > topSets[0].repsN ? 'top: +1 rep' : 'top: mantén');
    return {
      stale: false,
      sets: [...t.sets, ...(b ? b.sets : [])],
      text: parts.join(' · '),
      reason: reasons.join(' · ') + ' (igualar también vale)',
      needsStep: (t.up || b?.up) && !step,
    };
  }

  const n = exDef.sets ?? sets.length;
  const [lo, hi] = exDef.reps ?? [8, 10];
  const r = progressBlock(sets, n, lo, hi, step);
  if (r.up) {
    return {
      stale: false,
      sets: r.sets,
      text: step ? `Sube a ${fmtKg(r.weight)} kg × ${lo}-${hi}` : `Sube al siguiente peso × ${lo}-${hi}`,
      reason: step
        ? `llegaste a ${hi} en todas con ${fmtKg(r.from)} kg: +${fmtKg(step)} kg`
        : `llegaste a ${hi} en todas con ${fmtKg(r.from)} kg (pon el salto de esta máquina en Rutinas)`,
      needsStep: !step,
    };
  }
  return {
    stale: false,
    sets: r.sets,
    text: `Hoy: ${fmtKg(r.weight)} kg × ${r.sets.map(s => s.reps).join(' · ')}`,
    reason: r.plusSet !== -1
      ? `+1 rep en la serie ${r.plusSet + 1} (igualar también vale)`
      : `completa las ${n} series en ${hi} para subir`,
  };
}
