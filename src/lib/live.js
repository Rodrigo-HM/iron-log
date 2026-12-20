// ─── AVISOS EN DIRECTO (después de cada serie) ─────────────────────────────
//
// Reglas del entrenador (repo entrenador: conocimiento/reglas-entrenador.md §2c
// e investigacion/2026-12-18-reglas-en-directo-propuesta.md, versión final).
// Informan y sugieren: nunca cambian la rutina ni el programa.
//
// - "Fácil" y "Al límite" generan aviso; Regular o Justo, solo D9 y D8; sin botón, nada.
// - Una sugerencia por serie y ninguna en la última serie prevista.
// - D2 (objetivo @8 u @8-9) / D3 (@9 u @9-10): "Al límite" antes de la última →
//   mismo peso y parar en Justo; volver al peso del objetivo si se pasó; bajar un
//   salto solo si quedó 2 (D2) o 3 (D3) o más reps por debajo del mínimo.
// - D9 (desde el 20/12/2026): Regular o Justo antes de la última y 2 (objetivo
//   @8 u @8-9) o 3 (@9 u @9-10) o más reps por debajo del mínimo → bajar un salto
//   (o volver al peso del objetivo si llevaba más).
// - D8: primera serie con el peso del objetivo 2 o más reps por debajo de la
//   última vez (mismo día de la rutina, <14 días) con esfuerzo igual o mayor →
//   "hoy rindes menos". Solo aviso: no cambia las reglas de progresión.
// - D4-D6: "Fácil" → subir un salto (2+ reps por encima del tope y salto ≤10 %,
//   no en lastrados), apurar más con el mismo peso (en el tope), buscar 1-2 reps
//   más (dentro del rango) o llegar al mínimo (por debajo).
// Prioridad: bajar (D2/D3/D9) > mantener (D2/D3, con la nota de D8 si toca) > D8 > D4-D6.
// Umbrales provisionales hasta mediados de febrero de 2027.

import { EFFORT_RANK, targetRpe } from './effort';
import { workingSets, weightStep, snapKg, fmtKg } from './target';

const GAP_DAYS = 14;

const num = (v) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const round = (x) => Math.round(x * 100) / 100;
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const isWeighted = (exDef) => /lastrad/i.test(exDef?.name ?? '');

/**
 * Aviso tras completar la serie `si`.
 *   exDef: ejercicio de la rutina; sets: series de hoy (con la `si` ya hecha);
 *   target: objetivo del día (computeTarget) o null; history: historial del
 *   ejercicio, más reciente primero, sin la sesión de hoy; dayIndex: día de la rutina.
 * Devuelve null o { code, text, short, why, kg, drop, at }.
 *   kg: peso sugerido para las series que quedan (o null: el mismo).
 *   drop: true si es una bajada (esas series se marcarán `live`).
 */
export function liveAdvice({ exDef, sets, si, target, history = [], dayIndex = null, today = new Date().toISOString().slice(0, 10) }) {
  if (!exDef || exDef.scheme === 'topback') return null;
  const s = sets?.[si];
  const w = num(s?.kg), r = num(s?.reps), e = s?.effort;
  if (w === null || r === null) return null;
  const n = exDef.sets ?? sets.length;
  const isLast = si >= n - 1;
  const [lo, hi] = exDef.reps ?? [8, 10];
  const [tLo] = targetRpe(exDef);
  const groupA = tLo < 9;
  const ref = num(target?.sets?.[si]?.kg ?? target?.sets?.[0]?.kg);
  let step = null;
  try { step = weightStep(exDef, history)?.step ?? null; } catch {}
  const at = si;

  // ── D2 / D3: "Al límite" antes de la última ──
  let limitTip = null;
  if (e === 'limit' && !isLast) {
    const below = groupA ? 2 : 3;
    if (r <= lo - below) {
      const kg = step ? snapKg(exDef, history, w - step) : null;
      return {
        code: groupA ? 'D2-baja' : 'D3-baja', at, drop: true, kg,
        text: kg !== null
          ? `Baja a ${fmtKg(kg)} kg para las que quedan y para en Justo.`
          : 'Baja al peso anterior de la máquina para las que quedan y para en Justo.',
        short: kg !== null ? `Baja a ${fmtKg(kg)} kg · para en Justo` : 'Baja un peso · para en Justo',
        why: `Al límite antes de la última y ${lo - r} por debajo del mínimo (${lo}). Ir al fallo pronto cuesta reps en las siguientes sin más músculo [EVIDENCIA moderada]; bajar la carga da la misma hipertrofia [EVIDENCIA débil-moderada]. Umbral provisional [OPINIÓN].`,
      };
    }
    if (ref !== null && w > ref) {
      limitTip = {
        code: groupA ? 'D2-vuelve' : 'D3-vuelve', at, drop: false, kg: ref,
        text: `Vuelve a ${fmtKg(ref)} kg (el objetivo) y para en Justo hasta la última.`,
        short: `Vuelve a ${fmtKg(ref)} kg · para en Justo`,
        why: `Esta serie llevaba más peso que el objetivo (${fmtKg(ref)} kg) y fue Al límite. El resto, con el peso de trabajo [OPINIÓN].`,
      };
    } else {
      limitTip = groupA
        ? {
            code: 'D2', at, drop: false, kg: null,
            text: 'Mismo peso. Descansa 30 s más y para en Justo en las siguientes.',
            short: 'Mismo peso · +30 s · para en Justo',
            why: 'En los principales (objetivo @8-9) el fallo antes de la última quita reps en las siguientes sin más músculo [EVIDENCIA moderada]; más descanso conserva reps [EVIDENCIA débil + CONSENSO].',
          }
        : {
            code: 'D3', at, drop: false, kg: null,
            text: 'Mismo peso. Para en Justo hasta la última; en la última, Al límite vale.',
            short: 'Mismo peso · para en Justo',
            why: 'Objetivo @9-10: Al límite solo en la última serie (§2b). Fallar antes resta reps en las siguientes [EVIDENCIA moderada].',
          };
    }
  }

  // ── D9: Regular o Justo muy por debajo del mínimo ──
  if ((e === 'good' || e === 'hard') && !isLast) {
    const below = groupA ? 2 : 3;
    if (r <= lo - below) {
      const back = ref !== null && w > ref;
      const kg = back ? ref : step ? snapKg(exDef, history, w - step) : null;
      return {
        code: 'D9', at, drop: true, kg,
        text: kg !== null
          ? `Baja a ${fmtKg(kg)} kg para las que quedan: con este peso hoy no llegas a ${lo}.`
          : `Baja al peso anterior de la máquina para las que quedan: con este peso hoy no llegas a ${lo}.`,
        short: kg !== null ? `Baja a ${fmtKg(kg)} kg` : 'Baja un peso',
        why: `${e === 'good' ? 'Regular' : 'Justo'} deja ${e === 'good' ? '2' : '1'} en reserva: ni apurando llegarías al mínimo (${lo}). Con un peso que te deje entrar en el rango cerca del fallo, la hipertrofia es parecida [EVIDENCIA débil-moderada: cargas distintas dan un músculo parecido cerca del fallo]. Umbral provisional, el mismo que con Al límite [OPINIÓN].`,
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
  // Al límite: manda el aviso de mantener (+30 s en D2) y, si toca, la nota del día flojo.
  if (limitTip) {
    if (d8) return { ...limitTip, text: `${limitTip.text} Hoy rindes menos que la última vez (${r} frente a ${d8.repsLast}): sin buscar récord.`, why: `${limitTip.why} ${d8.why}` };
    return limitTip;
  }
  if (d8) { const { repsLast, ...tip } = d8; return tip; }

  // ── D4-D6: "Fácil" ──
  if (e === 'easy' && !isLast) {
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
        code: 'D5', at, drop: false, kg: null,
        text: `Mismo peso. En la siguiente apura hasta Regular o Justo aunque pases de ${hi}. La próxima vez sube.`,
        short: 'Mismo peso · apura más',
        why: 'Pasar del tope no estropea nada: el músculo depende del esfuerzo, no de quedarse en el rango [EVIDENCIA]. La subida llega la próxima sesión por la doble progresión.',
      };
    }
    if (r < lo) {
      return {
        code: 'D6', at, drop: false, kg: null,
        text: `Te sobraba: con el mismo peso, llega al menos a ${lo}.`,
        short: `Llega a ${lo}`,
        why: 'Fácil = 3 o más en reserva: con este peso puedes entrar en el rango. Más cerca del fallo, algo más de músculo [EVIDENCIA moderada].',
      };
    }
    return {
      code: 'D6', at, drop: false, kg: null,
      text: 'Te sobraba: busca 1-2 reps más con el mismo peso.',
      short: 'Busca 1-2 reps más',
      why: 'Fácil = 3 o más en reserva. Más cerca del fallo, algo más de músculo [EVIDENCIA moderada].',
    };
  }
  return null;
}
