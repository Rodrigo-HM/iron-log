// ─── AVISOS EN DIRECTO (después de cada serie) ─────────────────────────────
//
// Reglas del entrenador (repo entrenador: conocimiento/reglas-entrenador.md §2c
// e investigacion/2026-12-18-reglas-en-directo-propuesta.md, versión final).
// Informan y sugieren: nunca cambian la rutina ni el programa.
//
// - "Fácil" y "Fallo" generan aviso; Regular o Justo, solo D9 y D8; sin botón, nada.
// - Una sugerencia por serie y ninguna en la última serie prevista.
// - D2 (objetivo @8 u @8-9) / D3 (@9): "Fallo" antes de la última → en la siguiente se
//   espera 1 rep menos. Si sigue en el rango, mismo peso con 1 rep menos; si se
//   sale (r <= mínimo) o es el segundo "Fallo", bajar un salto. Hasta el 27/12/2026
//   saltaba ya con 0 en reserva ("Al límite"), que ahora es Justo.
//   Con un peso recién subido o un salto de más del 10 %, los umbrales de antes:
//   bajar solo con 2 (D2) o 3 (D3) o más reps por debajo del mínimo. Dos veces en
//   el tope del rango no baja: el peso está bien.
//   Volver al peso del objetivo si se pasó.
// - Tras una bajada, "Fácil" → volver al peso de antes (D4-vuelve).
// - D9 (desde el 20/12/2026): Regular o Justo antes de la última y 2 (objetivo
//   @8 u @8-9) o 3 (@9) o más reps por debajo del mínimo → bajar un salto
//   (o volver al peso del objetivo si llevaba más). Desde el 22/12/2026, también
//   Justo con 1 por debajo si el peso ya estaba dominado.
// - D8: primera serie con el peso del objetivo 2 o más reps por debajo de la
//   última vez (mismo día de la rutina, <14 días) con esfuerzo igual o mayor →
//   "hoy rindes menos". Solo aviso: no cambia las reglas de progresión.
// - D4-D6: "Fácil" → subir un salto (2+ reps por encima del tope y salto ≤10 %,
//   no en lastrados), quedarse en el tope y apurar solo en la última (en el tope),
//   buscar 1-2 reps más sin pasar del tope (dentro del rango) o llegar al mínimo (por
//   debajo). Hasta la última mandan las reps; en la última, el esfuerzo (28/12/2026).
// Prioridad: bajar (D2/D3/D9) > mantener (D2/D3, con la nota de D8 si toca) > D8 > D4-D6.
// Umbrales provisionales hasta mediados de febrero de 2027.

import { EFFORT_RANK, targetRpe } from './effort';
import { workingSets, weightStep, snapKg, fmtKg } from './target';

const GAP_DAYS = 14;
export const FAIL_REST = 30; // segundos de más tras una serie al fallo

// «Al límite» (lo de antes y el reloj sin actualizar) es un Justo; ver effort.js.
const effortOf = (s) => (s?.effort === 'limit' ? 'hard' : s?.effort);

const num = (v) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const round = (x) => Math.round(x * 100) / 100;
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const isWeighted = (exDef) => /lastrad/i.test(exDef?.name ?? '');

const EPLEY = 30;
const DOMINATED_DAYS = 120;

// ¿Ya ha llegado al mínimo en todas con este peso (o más), ese día de la rutina y
// sin haber bajado de él después? Si no, está recién subido y §2b le da margen.
function isDominated(history, dayIndex, w, lo, n, today) {
  for (const h of history) {
    if (dayIndex !== null && dayIndex !== undefined && h.workoutId !== dayIndex) continue;
    if (days(h.date, today) > DOMINATED_DAYS) return false;
    const { w: W, work } = workingSets(h.sets);
    if (W === null) continue;
    if (W < w) return false;
    if (work.length >= Math.max(2, n - 1) && work.every(x => x.repsN >= lo)) return true;
  }
  return false;
}

// Reps que saldrían en la siguiente parando en Justo con `kg`, tras hacer `cap`
// reps de capacidad (hechas + reserva) con `w`: Epley, con 1 menos por la fatiga.
const estReps = (w, kg, cap) => (w / kg) * (EPLEY + cap - 1) - EPLEY - 1;

// Peso para bajar: un salto, o los que hagan falta (3 y un 10 % como mucho) para
// volver al mínimo. En lastrados, siempre un salto (no sabemos el peso total).
function dropKg(exDef, history, w, step, cap, lo) {
  if (!step) return null;
  let kg = snapKg(exDef, history, w - step);
  for (let k = 2; k <= 3 && !isWeighted(exDef) && kg > 0 && estReps(w, kg, cap) < lo - 0.65; k++) {
    const next = snapKg(exDef, history, w - k * step);
    if (!(next > 0) || (w - next) / w > 0.101) break;
    kg = next;
  }
  return kg < w && kg >= 0 ? kg : null;
}

// Reps que pedir con el peso bajado: dentro del rango y sin pasar de 1 más que las hechas.
const dropReps = (exDef, w, kg, r, cap, lo, hi) => Math.max(lo, Math.min(hi, r + 1,
  kg && !isWeighted(exDef) ? Math.floor(estReps(w, kg, cap) + 1e-6) : r - 1));

// Tras hacer `r` reps "Fácil" con `w`, ¿le saldría al menos el mínimo con `up` kg?
const canReturn = (exDef, w, r, up, lo) => isWeighted(exDef) || (w / up) * (EPLEY + r + 3) - EPLEY >= lo + 0.5;

/**
 * Aviso tras completar la serie `si`.
 *   exDef: ejercicio de la rutina; sets: series de hoy (con la `si` ya hecha);
 *   target: objetivo del día (computeTarget) o null; history: historial del
 *   ejercicio, más reciente primero, sin la sesión de hoy; dayIndex: día de la rutina;
 *   from: peso desde el que un aviso le hizo bajar hoy (exercise.liveFrom).
 * Devuelve null o { code, text, short, why, kg, reps, drop, at }.
 *   kg: peso sugerido para las series que quedan (o null: el mismo).
 *   reps: reps que pedir en las que quedan (o ausente: las del objetivo; ver liveGoal).
 *   drop: true si es una bajada (esas series se marcarán `live`).
 */
export function liveAdvice({ exDef, sets, si, target, history = [], dayIndex = null, from = null, today = new Date().toISOString().slice(0, 10) }) {
  if (!exDef || exDef.scheme === 'topback') return null;
  const s = sets?.[si];
  const w = num(s?.kg), r = num(s?.reps), e = effortOf(s);
  if (w === null || r === null) return null;
  const n = sets.length; // las de hoy: puede haber añadido o quitado series
  const isLast = si >= n - 1;
  const [lo, hi] = exDef.reps ?? [8, 10];
  const [tLo] = targetRpe(exDef);
  const groupA = tLo < 9;
  const ref = num(target?.sets?.[si]?.kg ?? target?.sets?.[0]?.kg);
  let step = null;
  try { step = weightStep(exDef, history)?.step ?? null; } catch {}
  const at = si;
  const bigStep = !isWeighted(exDef) && !!step && step > 0.101 * w;
  const dropped = sets.slice(0, si + 1).some(x => x?.live);
  const over = ref !== null && w > ref;
  const cap = r + (e === 'good' ? 2 : e === 'hard' ? 1 : 0); // reps hechas + las que quedaban (Justo, 1 como mucho: así solo baja un salto)
  const lower = dropKg(exDef, history, w, step, cap, lo);
  const canDrop = lower !== null || !step; // con lastre 0 no hay de dónde bajar
  // Umbral estricto: peso ya dominado, salto razonable y sin haber bajado ya hoy.
  const fresh = !isDominated(history, dayIndex, w, lo, exDef.sets ?? n, today);
  const strict = !!step && !bigStep && !dropped && !fresh;

  // ── D2 / D3: "Fallo" antes de la última ──
  let failTip = null;
  if (e === 'fail' && !isLast) {
    const below = groupA ? 2 : 3;
    const again = r < hi && sets.slice(0, si).some(x => x?.effort === 'fail' && num(x.kg) === w);
    if (!over && canDrop && (r <= lo - below || (strict && (r <= lo || again)))) {
      const kg = lower;
      const reps = dropReps(exDef, w, kg, r, cap, lo, hi);
      const motive = r < lo ? `${lo - r} por debajo del mínimo (${lo})`
        : r === lo ? `justo en el mínimo (${lo}): la siguiente se quedaría por debajo`
        : 'por segunda vez con este peso';
      const cold = si === 0 && r >= lo - 1 && kg !== null && canReturn(exDef, kg, reps, w, lo) ? ` Si te sale Fácil, vuelve a ${fmtKg(w)} kg.` : '';
      return {
        code: groupA ? 'D2-baja' : 'D3-baja', at, drop: true, kg, reps,
        text: kg !== null
          ? `Baja a ${fmtKg(kg)} kg: ${reps} reps en la siguiente, parando en Justo.${cold}`
          : `Baja al peso anterior de la máquina: ${reps} reps en la siguiente, parando en Justo.`,
        short: kg !== null ? `Baja a ${fmtKg(kg)} kg · para en Justo` : 'Baja un peso · para en Justo',
        why: `Fallo antes de la última y ${motive}. Fallar pronto cuesta reps en las siguientes sin más músculo [EVIDENCIA moderada]. Bajar el peso o dejar caer las reps da un músculo parecido [EVIDENCIA débil-moderada]: se baja para seguir en tu rango. No cuenta para la próxima vez. Umbral provisional [OPINIÓN].`,
      };
    }
    if (over) {
      failTip = {
        code: groupA ? 'D2-vuelve' : 'D3-vuelve', at, drop: false, kg: ref,
        text: `Vuelve a ${fmtKg(ref)} kg (el objetivo) y para en Justo hasta la última.`,
        short: `Vuelve a ${fmtKg(ref)} kg · para en Justo`,
        why: `Esta serie llevaba más peso que el objetivo (${fmtKg(ref)} kg) y fallaste. El resto, con el peso de trabajo [OPINIÓN].`,
      };
    } else {
      const max = Math.max(1, r - 1);
      const base = target?.sets?.[si + 1];
      const next = base && num(base.kg) === w ? Math.min(num(base.reps) ?? max, max) : max;
      const out = next < lo
        ? (bigStep && !dropped ? ` Aunque te quedes por debajo de ${lo}: el siguiente peso de abajo es mucha bajada.`
          : fresh && !dropped && step ? ` Peso recién subido: tienes margen para llegar a ${lo}.`
          : ` Aunque te quedes por debajo de ${lo}.`)
        : '';
      const whyReps = 'Tras fallar sueles perder al menos 1 rep en la siguiente [OPINIÓN sobre EVIDENCIA y 6 casos tuyos].';
      failTip = groupA
        ? {
            code: 'D2', at, drop: false, kg: w, reps: max,
            text: `Mismo peso: ${next} reps en la siguiente, parando en Justo.${out}`,
            short: 'Mismo peso · para en Justo',
            why: `Fallar antes de la última quita reps en las siguientes sin más músculo [EVIDENCIA moderada]; más descanso conserva reps [EVIDENCIA débil + CONSENSO]. ${whyReps}`,
          }
        : {
            code: 'D3', at, drop: false, kg: w, reps: max,
            text: `Mismo peso: ${next} reps en la siguiente, parando en Justo.${out}`,
            short: 'Mismo peso · para en Justo',
            why: `Fallar antes de la última resta reps en las siguientes [EVIDENCIA moderada]. ${whyReps}`,
          };
    }
  }

  // ── D9: Regular o Justo muy por debajo del mínimo ──
  if ((e === 'good' || e === 'hard') && !isLast) {
    const below = groupA ? 2 : 3;
    if ((over || canDrop) && (r <= lo - below || (strict && !over && e === 'hard' && r < lo))) {
      const back = over;
      const kg = back ? ref : lower;
      return {
        code: 'D9', at, drop: !back, kg, reps: back ? undefined : dropReps(exDef, w, kg, r, cap, lo, hi),
        text: back ? `Vuelve a ${fmtKg(kg)} kg (el objetivo): con este peso hoy no llegas a ${lo}.`
          : `${kg !== null ? `Baja a ${fmtKg(kg)} kg` : 'Baja al peso anterior de la máquina'}: ${dropReps(exDef, w, kg, r, cap, lo, hi)} reps en la siguiente. Con este peso te quedas por debajo de ${lo}.`,
        short: kg !== null ? `${back ? 'Vuelve' : 'Baja'} a ${fmtKg(kg)} kg` : 'Baja un peso',
        why: `${e === 'good' ? 'Regular deja 2' : 'Justo deja 1 o ninguna'} en reserva: ${cap < lo ? 'ni apurando llegarías' : 'solo sin dejarte ninguna llegarías'} al mínimo (${lo}). Con un peso que te deje entrar en el rango cerca del fallo, la hipertrofia es parecida [EVIDENCIA débil-moderada: cargas distintas dan un músculo parecido cerca del fallo]. Umbral provisional, el mismo que con Fallo [OPINIÓN].`,
      };
    }
  }

  // ── D8: primera serie peor que la última vez ──
  let d8 = null;
  if (si === 0 && ref !== null && w === ref) {
    const same = history.filter(h => h.workoutId === dayIndex && dayIndex !== null && dayIndex !== undefined);
    const last = same[0];
    if (last && days(last.date, today) < GAP_DAYS) {
      const { w: W, work } = workingSets(last.sets);
      const first = work[0];
      const lastEffort = EFFORT_RANK[first?.effort] ?? 0;
      const nowEffort = EFFORT_RANK[e] ?? 0;
      if (W === w && first && r <= first.repsN - 2 && (!lastEffort || !nowEffort || nowEffort >= lastEffort)) {
        d8 = {
          code: 'D8', at, drop: false, kg: null,
          text: `Hoy rindes menos (${r} frente a ${first.repsN} la última vez). Mismo peso, sin buscar récord; termina las series en Justo.`,
          short: 'Día flojo · mismo peso · sin récord',
          repsLast: first.repsN,
          why: 'Las reps a un mismo peso varían de un día a otro: en un estudio, cambios de menos de ~2 reps eran ruido [EVIDENCIA débil, un estudio]. A ti, 2 reps menos con el mismo peso te pasa poco (3 % de tus primeras series) y suele ser un día flojo. Un mal día no cambia el programa [CONSENSO]. Umbral provisional [OPINIÓN].',
        };
      }
    }
  }
  // Fallo: manda el aviso de mantener y, si toca, la nota del día flojo.
  if (failTip) {
    if (d8) return { ...failTip, text: `${failTip.text} Hoy rindes menos que la última vez (${r} frente a ${d8.repsLast}): sin buscar récord.`, why: `${failTip.why} ${d8.why}` };
    return failTip;
  }
  if (d8) { const { repsLast, ...tip } = d8; return tip; }

  // ── D4-D6: "Fácil" ──
  if (e === 'easy' && !isLast) {
    // Bajó por un aviso y le sobra (la 1.ª pudo ser en frío): volver al peso de antes,
    // si con él le saldría al menos el mínimo.
    const up = from ?? ref;
    if (s.live && up !== null && up > w && r >= lo && canReturn(exDef, w, r, up, lo)) {
      return {
        code: 'D4-vuelve', at, drop: false, kg: up, reps: lo,
        text: `Te sobraba: vuelve a ${fmtKg(up)} kg, ${lo} reps parando en Justo.`,
        short: `Vuelve a ${fmtKg(up)} kg · para en Justo`,
        why: `Fácil (3 o más en reserva) con ${fmtKg(w)} kg: la serie que te hizo bajar pudo pillarte en frío. Umbral provisional [OPINIÓN].`,
      };
    }
    if (r >= hi + 2 && step && step <= 0.1 * w && !isWeighted(exDef)) {
      const kg = snapKg(exDef, history, w + step);
      return {
        code: 'D4', at, drop: false, kg,
        text: `Te sobraba: sube a ${fmtKg(kg)} kg para las que quedan.`,
        short: `Sube a ${fmtKg(kg)} kg`,
        why: `Fácil (3 o más en reserva) y ${r - hi} por encima del tope. Más cerca del fallo, algo más de músculo [EVIDENCIA moderada]; subir un salto en directo [CONSENSO]. Umbral provisional [OPINIÓN].`,
      };
    }
    if (r >= hi) {
      return {
        code: 'D5', at, drop: false, kg: w,
        text: si + 1 >= n - 1
          ? `Mismo peso. Es la última: si llegas a ${hi} y te sobran, sigue hasta Justo aunque pases de ${hi}.`
          : `Mismo peso: quédate en ${hi}. En la última, si te sobran, sigue hasta Justo.`,
        short: si + 1 >= n - 1 ? 'Mismo peso · última hasta Justo' : `Mismo peso · quédate en ${hi}`,
        why: `Primero, el tope en todas: con eso sube el peso la próxima vez. Pasar del tope solo tiene sentido en la última, donde ya no quita reps a las siguientes [CONSENSO]; no estropea nada: el músculo depende del esfuerzo, no de quedarse en el rango [EVIDENCIA].`,
      };
    }
    if (r < lo) {
      return {
        code: 'D6', at, drop: false, kg: w,
        text: `Te sobraba: con el mismo peso, llega al menos a ${lo}.`,
        short: `Llega a ${lo}`,
        why: 'Fácil = 3 o más en reserva: con este peso puedes entrar en el rango. Más cerca del fallo, algo más de músculo [EVIDENCIA moderada].',
      };
    }
    return {
      code: 'D6', at, drop: false, kg: w,
      text: `Te sobraba: busca ${r + 1 === hi ? `${hi} reps` : '1-2 reps más'} con el mismo peso.`,
      short: r + 1 === hi ? `Busca ${hi} reps` : 'Busca 1-2 reps más',
      why: 'Fácil = 3 o más en reserva. Más cerca del fallo, algo más de músculo [EVIDENCIA moderada].',
    };
  }
  return null;
}

/**
 * Segundos que la app suma sola al descanso tras ese aviso: 30 siempre que la serie
 * acabe en Fallo y queden más (D2*, D3*), también si toca bajar el peso y en los
 * de objetivo @9 (lo decidió Rodrigo). Hasta el 27/12/2026 también con 0 en reserva.
 */
export const restExtra = (tip) => (/^D[23](-|$)/.test(tip?.code ?? '') ? FAIL_REST : 0);

/** Texto corto del descanso alargado (notificación y reloj; el mismo en Store.java). */
export const extraLabel = (sec) => (sec > 0 ? `+${sec} s: fallo` : '');

/**
 * Para que el reloj sume los segundos él solo, sin esperar al móvil: cuántos si la
 * serie `si` acaba en Fallo. Null si es la última o el ejercicio no lleva avisos.
 * El reloj sin actualizar no lo lee: su «Al límite» es un Justo y no suma nada.
 */
export function failRest({ exDef, sets, si }) {
  if (!exDef || exDef.scheme === 'topback' || si >= sets.length - 1) return null;
  return FAIL_REST;
}

/**
 * Objetivo de la serie `si` según cómo van las de hoy: { kg, reps } o undefined.
 * Lo usan la pantalla, la notificación del descanso y el reloj, para que digan lo mismo.
 *   base: el del día (target.sets[si]); prevReps: las de la última vez, si no hay objetivo;
 *   tip: aviso vigente (exercise.liveTip); sets: las de hoy.
 * Última serie hecha con ese peso: Fallo → como mucho 1 menos; Justo → como mucho
 * las mismas; Regular → como mucho 1 más; Fácil → al menos 1 más, sin pasar del tope.
 * La primera vez con un ejercicio no hay `base` ni `prevReps`: se parte de la última
 * serie de hoy (Rodrigo, 30/12/2026: salían los kilos y las reps en blanco).
 */
export function liveGoal({ exDef, base, prevReps = '', tip, sets, si, live = true }) {
  if (!live || exDef?.scheme === 'topback') return base ?? undefined;
  const on = !!tip && si > tip.at;
  const [lo, hi] = exDef?.reps ?? [8, 10];
  // Bajada sin saber el salto de la máquina: peso en blanco, lo pone él.
  if (on && tip.drop && tip.kg == null) return { kg: null, reps: tip.reps ?? num(base?.reps ?? prevReps) ?? lo, down: true };
  let k = si - 1;
  while (k >= 0 && (num(sets?.[k]?.kg) === null || num(sets?.[k]?.reps) === null)) k--;
  const w = k >= 0 ? num(sets[k].kg) : null;
  const r = k >= 0 ? num(sets[k].reps) : null;
  const first = !base && num(prevReps) === null && r !== null;
  if (!base && !first && !(on && (tip.kg != null || tip.reps != null))) return undefined;
  const kg = (on ? tip.kg : null) ?? (base ? base.kg : w);
  let reps = num(base?.reps ?? prevReps);
  // Mismo peso que el objetivo: nunca más de lo que pedía. Con otro peso, las del aviso.
  if (on && tip.reps != null) reps = !base || reps === null || num(base.kg) !== num(kg) ? tip.reps : Math.min(reps, tip.reps);
  if (reps === null && first) reps = num(kg) === w ? Math.min(r, hi) : lo;
  if (reps === null) return { kg, reps: '' };
  if (r !== null && w !== null && num(kg) === w) {
    const e = effortOf(sets[k]);
    if (e === 'fail') reps = Math.min(reps, Math.max(1, r - 1));
    else if (e === 'hard') reps = Math.min(reps, r);
    else if (e === 'good') reps = Math.min(reps, r + 1);
    else if (e === 'easy') reps = Math.max(reps, Math.min(r + 1, hi), lo);
  }
  return { kg, reps };
}
