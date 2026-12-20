// ─── OBJETIVO DEL DÍA (regla del programa del entrenador) ──────────────────
//
// Doble progresión con las reglas del entrenador (program.md y
// conocimiento/reglas-entrenador.md §2b del repo entrenador, 17/12/2026):
//
// - Peso de trabajo: el peso con más series en la sesión (a igualdad, el
//   mayor). Una serie suelta más pesada no es una subida.
// - Se compara con la última vez de ese ejercicio en ese día de la rutina.
// - Subir: tope del rango en todas las series con el peso de trabajo y sin
//   "Al límite" (con objetivo @9 o más, solo en la última; ver effort.js). Si no, se repite el peso
//   y se sube la próxima vez que llegue al tope con ese peso.
// - Pausa general (14 días o más seguidos sin entrenar nada desde la última vez
//   del ejercicio): la primera vez no se sube aunque llegara al tope; se repite.
//   Sin bajar peso (repo entrenador: investigacion/2026-12-20-cerebro-propuesta.md).
//   Tras más de 28 días sin el ejercicio, "Retoma" con el peso de trabajo.
// - Tras subir: primero llegar al mínimo en todas las series. Volver al peso
//   anterior si la primera serie queda 2 o más por debajo del mínimo, o si tras
//   4 sesiones (3 fuera de definición) todavía no ha llegado al mínimo en todas
//   ninguna vez con ese peso. No cuentan las
//   sesiones con sueño "mal" o energía "baja", ni la primera tras 14 días o más
//   sin el ejercicio. Si ya se volvió atrás dos veces desde un peso, no se
//   vuelve a proponer: lo decide el entrenador el lunes.
//
// No decide descargas ni detecta estancamientos: eso lo valora el entrenador
// en la revisión semanal.

import { DEFAULT_INCREMENT } from './workouts';
import { limitOkOnLast } from './effort';

const STALE_DAYS = 28;
const GAP_DAYS = 14;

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

/**
 * Peso de trabajo: el peso con más series (a igualdad, el mayor) y sus series en orden.
 * Las series bajadas en directo por un aviso de la app (`live`) no cuentan.
 */
export function workingSets(sets) {
  const all = doneSets(sets);
  const kept = all.filter(s => !s.live);
  const done = kept.length ? kept : all;
  if (!done.length) return { w: null, work: [] };
  const counts = new Map();
  for (const s of done) counts.set(s.kgN, (counts.get(s.kgN) ?? 0) + 1);
  const [w] = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
  return { w, work: done.filter(s => s.kgN === w) };
}

const badDay = (h) => h?.checkin?.sueno === 'mal' || h?.checkin?.energia === 'baja';

// Historial del mismo día de la rutina si lo hay; si no, todo el del ejercicio.
function sameDay(history, dayIndex) {
  const all = (history ?? []).filter(h => doneSets(h.sets).length > 0);
  if (dayIndex === undefined || dayIndex === null) return all;
  const mine = all.filter(h => h.workoutId === dayIndex);
  return mine.length ? mine : all;
}

// ¿Cuántas veces se volvió de `hi` a `lo`? `ws`: pesos de trabajo, del más antiguo al más reciente.
function timesBackedOff(ws, lo, hi) {
  let n = 0;
  for (let i = 1; i < ws.length; i++) if (ws[i - 1] === hi && ws[i] === lo) n++;
  return n;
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
// Pausa general: días seguidos sin entrenar NADA desde la última vez de este
// ejercicio (`trainingDates`: fechas de todas las sesiones). 0 si no la hubo.
function pauseSince(lastDate, trainingDates, today) {
  if (!trainingDates?.length) return 0;
  const seq = [lastDate, ...trainingDates.filter(d => d > lastDate && d < today).sort(), today];
  let max = 0;
  for (let i = 1; i < seq.length; i++) max = Math.max(max, daysBetween(seq[i - 1], seq[i]));
  return max >= GAP_DAYS ? max : 0;
}

export function computeTarget(exDef, history, { today = new Date().toISOString().slice(0, 10), dayIndex = null, phase = null, trainingDates = null } = {}) {
  if (!exDef) return null;
  const hist = sameDay(history, dayIndex);
  const last = hist[0];
  if (!last) return null;
  const sets = doneSets(last.sets);
  const { step } = weightStep(exDef, history);
  const age = daysBetween(last.date, today);

  // Mucho tiempo sin hacerlo: retomar con la última referencia, sin subir.
  if (age > STALE_DAYS) {
    const weeks = Math.round(age / 7);
    // Con el peso de trabajo (§2b), no con la primera serie.
    const { w: wW, work } = workingSets(last.sets);
    const ref = work.length ? work : sets;
    const refKg = wW ?? sets[0].kgN;
    return {
      stale: true,
      sets: ref.map(s => ({ kg: refKg, reps: s.repsN })),
      text: `Retoma: ${fmtKg(refKg)} kg × ${ref.map(s => s.repsN).join(' · ')}`,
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

  return straightTarget(exDef, hist, step, { phase, pauseDays: pauseSince(last.date, trainingDates, today) });
}

function straightTarget(exDef, hist, step, { phase, pauseDays = 0 } = {}) {
  const [lo, hi] = exDef.reps ?? [8, 10];
  const seq = hist.map(h => ({ h, ...workingSets(h.sets) })); // más reciente primero
  const last = seq[0];
  const n = exDef.sets ?? last.work.length;
  const W = last.w;
  const reps = (x) => Array.from({ length: n }, (_, i) => x.work[i]?.repsN ?? x.work[x.work.length - 1]?.repsN ?? lo);
  const lastReps = reps(last);
  const topped = (x) => x.work.length >= n && reps(x).every(r => r >= hi);
  // Esfuerzo dentro del objetivo (§2b): con @8 u @8-9, ningún "Al límite";
  // con @9 u @9-10, "Al límite" solo en la última.
  const lastOk = limitOkOnLast(exDef);
  const effortOk = (x) => x.work.slice(0, n).every((st, i) => st.effort !== 'limit' || (lastOk && i === n - 1));
  const plusOne = (arr) => {
    const r = arr.map(x => Math.min(hi, x));
    if (r.some(x => x < lo)) return { r: r.map(x => (x < lo ? x + 1 : x)), why: 'primero el mínimo en las series que quedaron por debajo' };
    const k = r.findIndex(x => x < hi);
    if (k !== -1) r[k] += 1;
    return { r, why: k !== -1 ? `+1 rep en la serie ${k + 1}` : `completa las ${n} series en ${hi} para subir` };
  };
  const same = (repsArr, w) => repsArr.map(r => ({ kg: w, reps: r }));
  const ok = phase === 'cut' ? ' (igualar también vale)' : '';

  // Racha con el peso actual y peso anterior (si hubo subida).
  let k = 0;
  while (k < seq.length && seq[k].w === W) k++;
  const streak = seq.slice(0, k);              // sesiones con W, más reciente primero
  const prev = seq[k] ?? null;                 // última sesión con otro peso
  const P = prev && prev.w < W ? prev.w : null;
  const counts = streak.filter((x, i) => {
    if (badDay(x.h)) return false;
    const older = seq[i + 1];
    return !(older && daysBetween(older.h.date, x.h.date) >= GAP_DAYS);
  });

  // 1. Llegó al tope en todas.
  if (topped(last)) {
    const confirmed = effortOk(last) || (seq[1] && seq[1].w === W && topped(seq[1]));
    if (!confirmed) {
      return {
        stale: false,
        sets: same(lastReps, W),
        text: `Hoy: repite ${fmtKg(W)} kg × ${lastReps.join(' · ')}`,
        reason: 'llegaste al tope con alguna serie "Al límite": repite el peso y, si vuelves a llegar, sube',
      };
    }
    // Primera vez tras una pausa general de 14 días o más: repetir, no subir.
    if (pauseDays) {
      return {
        stale: false,
        sets: same(lastReps, W),
        text: `Hoy: repite ${fmtKg(W)} kg × ${lastReps.join(' · ')}`,
        reason: `vuelves de ${pauseDays} días sin entrenar: repite el peso y, si sale bien, sube la próxima vez`,
      };
    }
    const next = step ? round(W + step) : null;
    const ws = seq.map(x => x.w).reverse();     // de más antiguo a más reciente
    if (next !== null && timesBackedOff(ws, W, next) >= 2) {
      return {
        stale: false,
        sets: same(lastReps, W),
        text: `Hoy: ${fmtKg(W)} kg × ${lastReps.join(' · ')}`,
        reason: `ya volviste dos veces de ${fmtKg(next)} kg: el siguiente paso lo decide el entrenador el lunes`,
      };
    }
    return {
      stale: false,
      sets: Array.from({ length: n }, () => ({ kg: next, reps: lo })),
      text: next !== null ? `Sube a ${fmtKg(next)} kg × ${lo}-${hi}` : `Sube al siguiente peso × ${lo}-${hi}`,
      reason: next !== null
        ? `llegaste a ${hi} en todas con ${fmtKg(W)} kg: +${fmtKg(step)} kg`
        : `llegaste a ${hi} en todas con ${fmtKg(W)} kg (pon el salto de esta máquina en Rutinas)`,
      needsStep: next === null,
    };
  }

  // 2. Después de una subida: ¿volver al peso anterior?
  if (P !== null) {
    const limit = phase === 'cut' ? 4 : 3;
    const jumpSession = streak[streak.length - 1];
    const firstFell = streak.length === 1 && counts.includes(jumpSession)
      && (jumpSession.work[0]?.repsN ?? lo) <= lo - 2;
    // "Sigue bajo el mínimo" (§2b): solo si con este peso nunca llegó al mínimo
    // en todas las series. Si ya llegó alguna vez, una sesión floja no es volver.
    const reachedMin = streak.some(x => x.work.length >= n && reps(x).every(r => r >= lo));
    const stuck = !reachedMin && counts.length >= limit && lastReps.some(r => r < lo);
    if (firstFell || stuck) {
      const back = reps(prev);
      return {
        stale: false,
        sets: same(back, P),
        text: `Vuelve a ${fmtKg(P)} kg × ${back.join(' · ')}`,
        reason: firstFell
          ? `con ${fmtKg(W)} kg la primera serie quedó 2 o más por debajo de ${lo}: el salto fue grande`
          : `${counts.length} sesiones con ${fmtKg(W)} kg sin llegar a ${lo} en todas`,
      };
    }
  }

  // 3. Mismo peso: primero el mínimo; después +1 rep en la primera que no llegó al tope.
  const { r, why } = plusOne(lastReps);
  return {
    stale: false,
    sets: same(r, W),
    text: `Hoy: ${fmtKg(W)} kg × ${r.join(' · ')}`,
    reason: why + ok,
  };
}
