// ─── OBJETIVO DEL DÍA (regla del programa del entrenador) ──────────────────
//
// Doble progresión con las reglas del entrenador (program.md y
// conocimiento/reglas-entrenador.md §2b del repo entrenador, 17/12/2026):
//
// - Peso de trabajo: el peso con más series en la sesión (a igualdad, el
//   mayor). Una serie suelta más pesada no es una subida.
// - Se compara con la última vez de ese ejercicio en ese día de la rutina.
// - Subir: tope del rango en todas las series con el peso de trabajo y sin
//   fallar (con objetivo @9 o más, en la última vale; con @8 en todas, tampoco
//   "Justo"; ver effort.js). Si no, se repite el peso y se sube la próxima vez
//   que llegue al tope con ese peso.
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
//   vuelve a proponer: se decide en el informe semanal.
//
// - Parado: 4 sesiones con el mismo peso sin superar su mejor total de reps. Se
//   dice en lugar del motivo, con la causa si se ve; el objetivo no cambia.
//
// No decide descargas ni cambia la rutina: eso se valora en el informe semanal.

import { DEFAULT_INCREMENT } from './workouts';
import { EFFORT_RANK, failOkOnLast, fellShort, targetRpe } from './effort';

const STALE_DAYS = 28;
const GAP_DAYS = 14;
const STALL = 4; // sesiones sin mejorar con el mismo peso para avisar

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
  if (exDef?.stack === 'lb') return lbStep(history);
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

// ─── Pilas en libras (stack: 'lb' en la rutina) ─────────────────────────────
// Las placas van de 5 en 5 lb y la máquina muestra los kg al lado (2,3 · 4,5 ·
// 6,8 · 9 · 11,3…), a veces redondeados (59, 66, 73…). El salto sale de los
// saltos de su historial pasados a libras (múltiplos de 5 lb); si no se ve
// ninguno dos veces, el menor visto; sin ninguno, 5 lb. El peso propuesto se ajusta a la pila (ver snapKg).
const LB = 0.45359237;
function lbStep(history) {
  const ws = (history ?? []).slice(0, 40)
    .map(h => workingSets(h.sets).w)
    .filter(w => w != null)
    .reverse();
  // Solo saltos cerca del peso de ahora (±30 %): el historial antiguo puede ser de otra máquina.
  const cur = ws[ws.length - 1];
  const near = (x) => cur != null && Math.abs(x - cur) <= cur * 0.3;
  const counts = new Map();
  for (let i = 1; i < ws.length; i++) {
    if (!near(ws[i]) || !near(ws[i - 1])) continue;
    const lb = Math.round((ws[i] - ws[i - 1]) / LB / 5) * 5;
    if (lb >= 5 && lb <= 25) counts.set(lb, (counts.get(lb) ?? 0) + 1);
  }
  // Visto dos veces o más: el más frecuente. Visto solo una vez: el menor salto visto.
  const seen = [...counts.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  const once = [...counts.keys()].sort((a, b) => a - b);
  const lb = seen.length ? seen[0][0] : once.length ? once[0] : 5;
  return { step: round(lb * LB), stepLb: lb, source: seen.length || once.length ? 'historial' : 'pila de 5 lb' };
}

/**
 * Peso real más cercano a `kg` en ese ejercicio. En pilas en libras: el múltiplo
 * de 5 lb más cercano y, si ya ha apuntado un peso a menos de 0,7 kg de ese, el
 * suyo (como lo lee él en la máquina); si no, con un decimal (o entero si casi
 * todo lo que apunta en esa máquina es entero).
 */
export function snapKg(exDef, history, kg) {
  if (kg == null) return null;
  if (exDef?.stack !== 'lb') return round(kg);
  const counts = new Map();
  for (const h of (history ?? []).slice(0, 60)) for (const x of doneSets(h.sets)) counts.set(x.kgN, (counts.get(x.kgN) ?? 0) + 1);
  // Primero a la pila (múltiplo de 5 lb); luego, el peso como lo apunta él si está a menos de 0,7 kg.
  const exact = Math.round(kg / LB / 5) * 5 * LB;
  const near = [...counts.entries()].filter(([k]) => Math.abs(k - exact) <= 0.7).sort((a, b) => b[1] - a[1] || Math.abs(a[0] - exact) - Math.abs(b[0] - exact));
  if (near.length) return near[0][0];
  // Si apunta la pila redondeada a kilos enteros (73, 79, 86…), igual.
  const ks = [...counts.keys()];
  const enteros = ks.length >= 2 && ks.filter(k => Number.isInteger(k)).length / ks.length >= 0.8;
  return enteros ? Math.round(exact) : Math.round(exact * 10) / 10;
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

/**
 * En qué serie va la rep de más: primero se igualan las series y luego sube la
 * primera (9·8·8 → 9·9·8; 9·9·9 → 10·9·9). -1 si todas están en el tope.
 */
function nextRepSet(reps, hi) {
  const best = Math.max(...reps);
  const k = reps.findIndex(r => r < best);
  return k !== -1 || best >= hi ? k : 0;
}

// Progresión de un bloque de series rectas (mismo rango de repeticiones).
function progressBlock(sets, n, lo, hi, step, snap = round) {
  const w = Math.max(...sets.map(s => s.kgN));
  const work = sets.filter(s => s.kgN === w);
  const allTop = work.length >= n && work.slice(0, n).every(s => s.repsN >= hi);
  if (allTop) {
    return {
      up: true,
      sets: Array.from({ length: n }, () => ({ kg: step ? snap(w + step) : null, reps: lo })),
      weight: step ? snap(w + step) : null,
      from: w,
    };
  }
  // Mismo peso: repetir las reps de la última vez y +1 en una serie.
  const reps = Array.from({ length: n }, (_, i) => Math.min(hi, work[i]?.repsN ?? work[work.length - 1]?.repsN ?? lo));
  const k = nextRepSet(reps, hi);
  if (k !== -1) reps[k] += 1;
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
  const snap = (kg) => snapKg(exDef, history, kg);
  const age = daysBetween(last.date, today);

  // Mucho tiempo sin hacerlo: retomar con la última referencia, sin subir.
  if (age > STALE_DAYS) {
    const weeks = Math.round(age / 7);
    // Con el peso de trabajo (§2b), no con la primera serie.
    const { w: wW, work } = workingSets(last.sets);
    const ref = work.length ? work : sets;
    const refKg = wW ?? sets[0].kgN;
    const nR = exDef.scheme === 'topback' ? ref.length : (exDef.sets ?? ref.length);
    const rR = Array.from({ length: nR }, (_, i) => (ref[i] ?? ref[ref.length - 1]).repsN);
    return {
      stale: true,
      sets: rR.map(reps => ({ kg: refKg, reps })),
      text: `Retoma: ${fmtKg(refKg)} kg × ${rR.join(' · ')}`,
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
    const t = progressBlock(topSets, 1, tLo, tHi, step, snap);
    const b = backSets.length ? progressBlock(backSets, nBack, bLo, bHi, step, snap) : null;
    const parts = [];
    const reasons = [];
    parts.push(`Top ${kgLabel(t.sets[0].kg)} × ${t.up ? `${tLo}-${tHi}` : t.sets[0].reps}`);
    if (t.up) reasons.push(step ? `top: sube ${fmtKg(step)} kg` : 'top: toca subir al siguiente peso');
    if (b) {
      parts.push(`back ${kgLabel(b.sets[0].kg)} × ${b.up ? `${bLo}-${bHi}` : b.sets.map(s => s.reps).join(' · ')}`);
      if (b.up) reasons.push(step ? `back-offs: sube ${fmtKg(step)} kg` : 'back-offs: toca subir al siguiente peso');
      else if (b.plusSet !== -1) reasons.push(`back-offs: +1 rep en la ${b.plusSet + 1}.ª`);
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

  return straightTarget(exDef, hist, step, { phase, pauseDays: pauseSince(last.date, trainingDates, today), snap });
}

/**
 * Las reps que se piden de más a las series flojas (`asked` frente a `had`) se
 * quitan de las que iban sobradas, sin bajarlas de `lo`: una primera serie a tope
 * es lo que deja sin fuerzas a las siguientes. Devuelve { r, less, first }.
 */
function share(had, asked, lo) {
  const r = [...asked];
  const extra = asked.reduce((t, x, i) => t + x - had[i], 0);
  let less = 0;
  for (; less < extra; less++) {
    const top = Math.max(...r);
    if (top <= lo) break;
    r[r.lastIndexOf(top)] -= 1;
  }
  return { r, less, first: r.every((x, i) => i === 0 || x >= asked[i]) };
}

/**
 * Parado con el peso de ahora: { n, best }, o null. `streak`: sesiones con ese
 * peso, la más reciente primero. No cuentan en contra los días malos ni si faltan series.
 */
function stall(streak, n) {
  const total = (x) => x.work.slice(0, n).reduce((a, s) => a + s.repsN, 0);
  let best = null, flat = 0;
  for (const x of [...streak].reverse()) {
    if (!best || total(x) > total(best)) { best = x; flat = 0; }
    else if (!badDay(x.h) && x.work.length >= n) flat++;
  }
  return flat >= STALL ? { n: flat, best: best.work.slice(0, n).map(s => s.repsN) } : null;
}

/** Qué hacer si está parado: la causa que se vea en las 3 últimas o, si no hay ninguna clara, esperar al informe semanal. */
function stallAdvice(exDef, streak, n, phase) {
  const last = streak.slice(0, 3);
  if (last.filter(x => badDay(x.h)).length >= 2) return 'En 2 de las 3 últimas dormiste mal o ibas sin energía: es eso, no cambies nada.';
  const spare = (x) => fellShort(exDef, x.work.at(-1).effort);
  if (last.slice(0, 2).every(spare)) return 'Las 2 últimas veces acabaste con reps de sobra: apura la última serie.';
  const early = last.filter(x => x.work.slice(0, n - 1).some(s => s.effort === 'fail')).length;
  if (early >= 2) return `En ${early} de las 3 últimas fallaste antes de la última: para una rep antes.`;
  return phase === 'cut' ? 'En definición, mantenerlo ya es buen resultado: sigue igual y lo vemos en el informe semanal.' : 'Sigue igual y lo vemos en el informe semanal.';
}

function straightTarget(exDef, hist, step, { phase, pauseDays = 0, snap = round } = {}) {
  const [lo, hi] = exDef.reps ?? [8, 10];
  const seq = hist.map(h => ({ h, ...workingSets(h.sets) })); // más reciente primero
  const last = seq[0];
  const n = exDef.sets ?? last.work.length;
  const W = last.w;
  const reps = (x) => Array.from({ length: n }, (_, i) => x.work[i]?.repsN ?? x.work[x.work.length - 1]?.repsN ?? lo);
  const lastReps = reps(last);
  const topped = (x) => x.work.length >= n && reps(x).every(r => r >= hi);
  // Esfuerzo dentro del objetivo (§2b): sin fallar, salvo en la última con @9 o más;
  // con @8 en todas (rumano), tampoco más duro que Regular.
  const lastOk = failOkOnLast(exDef), top = targetRpe(exDef)[1] < 9 ? EFFORT_RANK.good : EFFORT_RANK.hard;
  const effortOk = (x) => x.work.slice(0, n).every((st, i) => (EFFORT_RANK[st.effort] ?? 0) <= top || (lastOk && i === n - 1));
  const ok = phase === 'cut' ? ' (igualar también vale)' : '';
  const plusOne = (arr) => {
    const r = arr.map(x => Math.min(hi, x));
    if (r.some(x => x < lo)) {
      const spread = share(r, r.map(x => (x < lo ? x + 1 : x)), lo);
      if (!spread.less) return { r: spread.r, why: `primero el mínimo en las series que quedaron por debajo${ok}` };
      const { less, first } = spread;
      return { r: spread.r, why: `${less} rep${less > 1 ? 's' : ''} menos que la última vez ${first ? 'en la 1.ª' : 'en las primeras'}: guarda fuerzas para llegar a ${lo} en todas` };
    }
    const k = nextRepSet(r, hi);
    if (k !== -1) r[k] += 1;
    return { r, why: (k !== -1 ? `+1 rep en la ${k + 1}.ª o en otra` : `completa las ${n} series en ${hi} para subir`) + ok };
  };
  const same = (repsArr, w) => repsArr.map(r => ({ kg: w, reps: r }));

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
        reason: `llegaste al tope${top < EFFORT_RANK.hard ? ', pero más duro de lo que toca' : ' fallando alguna serie'}: repite el peso y, si vuelves a llegar, sube`,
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
    const next = step ? snap(W + step) : null;
    // De más antiguo a más reciente. `fresh`: al ensanchar el rango, los intentos de antes ya no cuentan.
    const ws = seq.filter(x => !(exDef.fresh > x.h.date)).map(x => x.w).reverse();
    if (next !== null && timesBackedOff(ws, W, next) >= 2) {
      return {
        stale: false,
        sets: same(lastReps, W),
        text: `Hoy: ${fmtKg(W)} kg × ${lastReps.join(' · ')}`,
        reason: `ya volviste dos veces de ${fmtKg(next)} kg: el siguiente paso, en el informe semanal`,
        blocked: next,
      };
    }
    return {
      stale: false,
      sets: Array.from({ length: n }, () => ({ kg: next, reps: lo })),
      text: next !== null ? `Sube a ${fmtKg(next)} kg × ${lo}-${hi}` : `Sube al siguiente peso × ${lo}-${hi}`,
      reason: next !== null
        ? `llegaste a ${hi} en todas con ${fmtKg(W)} kg: +${fmtKg(round(next - W))} kg`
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

  // La última vez un aviso le hizo bajar de peso: completar antes de pedir más.
  if (last.work.length < n && (last.h.sets ?? []).some(x => x?.live)) {
    const had = lastReps.map(x => Math.min(hi, x));
    const { r } = share(had, had.map(x => Math.max(lo, x)), lo);
    return {
      stale: false,
      sets: same(r, W),
      text: `Hoy: ${fmtKg(W)} kg × ${r.join(' · ')}`,
      reason: `la última vez tocó bajar de peso: primero, las ${n} series con ${fmtKg(W)} kg`,
    };
  }

  // 3. Mismo peso: primero el mínimo; después +1 rep, igualando primero las series.
  const { r, why } = plusOne(lastReps);
  const stalled = stall(streak.filter(x => !(exDef.fresh > x.h.date)), n);
  // Con series bajo el mínimo, el motivo explica por qué pide menos en la primera: se queda.
  const advice = stalled && (lastReps.some(x => x < lo) ? `${why[0].toUpperCase()}${why.slice(1)}.` : stallAdvice(exDef, streak, n, phase));
  return {
    stale: false,
    sets: same(r, W),
    text: `Hoy: ${fmtKg(W)} kg × ${r.join(' · ')}`,
    reason: stalled ? `Llevas ${stalled.n} sesiones sin pasar de ${stalled.best.join(' · ')}. ${advice}` : why,
    ...(stalled ? { stalled } : {}),
  };
}
