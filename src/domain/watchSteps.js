// Lo que enseña el reloj, calculado: orden de las series, descansos y pesos.
// Sin nada de Android ni del navegador: también se ejecuta con la app cerrada
// (watchBrain.js → WatchBrain.java).

import { moveStep } from './machine';
import { fmtKg } from './target';
import { liveGoal } from './live';
import { warmupText } from './warmup';

// ─── Orden de las series ─────────────────────────────────────────────────
// Misma regla que la pantalla del entreno: en una superserie se pasa al
// siguiente ejercicio sin descanso; al acabar la vuelta se descansa y se
// vuelve al primero del grupo que tenga series pendientes.

const isDone = (s) => s.kg !== '' && s.reps !== '';

/** La definición de un ejercicio del entreno: la suya si se cambió hoy (swap.js) o la de la rutina. */
export const defOf = (defs, ex, i) => ex?.def ?? defs?.find(d => d.name === ex?.name) ?? defs?.[i] ?? {};

export function supersetGroup(exercises, defAt, i) {
  const n = exercises.length;
  let start = i, end = i;
  while (start > 0 && defAt(start - 1).supersetNext) start--;
  while (end < n - 1 && defAt(end).supersetNext) end++;
  return [start, end];
}

/** Tras la serie del ejercicio exIdx: a qué ejercicio se pasa y si se descansa. */
export function nextAfterSet(exercises, defAt, exIdx, isLast) {
  const [gStart, gEnd] = supersetGroup(exercises, defAt, exIdx);
  const pending = (i) => (i === exIdx ? !isLast : exercises[i].sets.some(s => !isDone(s)));
  let target = null;
  let rest = true;
  for (let i = exIdx + 1; i <= gEnd; i++) {
    if (pending(i)) { target = i; rest = false; break; }
  }
  if (target === null) {
    for (let i = gStart; i <= gEnd; i++) {
      if (pending(i)) { target = i; break; }
    }
  }
  // El siguiente de la lista, sin contar los saltados.
  for (let i = gEnd + 1; target === null && i < exercises.length; i++) if (!exercises[i].skipped) target = i;
  return { target, rest };
}

export function restAfter(exDef, exercise, set) {
  return set.isTopSet
    ? (exDef.restTopToBackoff ?? 240)
    : (exDef.restBetweenSets ?? (exercise.type === 'iso' ? 120 : 150));
}

export function setLabel(sets, si) {
  const s = sets[si];
  if (s.isTopSet) return 'TOP';
  if (s.isBackOff) return 'B' + sets.filter((x, idx) => x.isBackOff && idx <= si).length;
  return String(si + 1);
}

const str = (v) => (v === null || v === undefined ? '' : String(v));

/**
 * Lo que enseña el reloj: las series que faltan en el orden en que tocan,
 * con el peso y las reps propuestos y el descanso de después.
 *   exercises: los de la sesión en curso; defAt(i): su definición en la rutina;
 *   historyAt(i): historial del ejercicio (más reciente primero);
 *   lastAt(i): su última vez ese día de la rutina (sameDay, target.js);
 *   targetAt(i): objetivo del programa o null; startIdx: ejercicio actual;
 *   warmupAt(i): series de aproximación que faltan antes del ejercicio ([] si no toca);
 *   failRestAt(i, si): descanso extra si la serie acaba en Fallo (live.js) o null.
 *   aimAt(i, si): el esfuerzo que toca (effort.js), o null en descarga;
 *   pickAt(i, si, { kg, reps }): de esos, el que sale puesto.
 */
export function buildWatchSnapshot({ sid, title, exercises, defAt, historyAt, lastAt, targetAt, tipAt, failRestAt, aimAt, pickAt, warmupAt, startIdx, ack }) {
  const sim = exercises.map(ex => ({ ...ex, sets: ex.sets.map(s => ({ ...s })) }));
  let done = 0, total = 0;
  for (const ex of exercises) for (const s of ex.sets) { total++; if (isDone(s)) done++; }

  const hasPending = (i) => sim[i]?.sets.some(s => !isDone(s));
  const firstPendingFrom = (from) => {
    for (let k = 0; k < sim.length; k++) {
      const i = (from + k) % sim.length;
      if (hasPending(i)) return i;
    }
    return null;
  };

  const steps = [];
  let cur = Number.isInteger(startIdx) && startIdx >= 0 && startIdx < sim.length ? startIdx : 0;
  for (let guard = 0; guard < 200; guard++) {
    if (cur === null || !hasPending(cur)) cur = firstPendingFrom(cur ?? 0);
    if (cur === null) break;
    const ex = sim[cur];
    const si = ex.sets.findIndex(s => !isDone(s));
    const set = ex.sets[si];
    const def = defAt(cur) ?? {};
    const history = historyAt(cur) ?? [];
    const prev = lastAt(cur)?.sets?.[si];
    // Aviso en directo (src/domain/live.js): su peso manda en las series que quedan.
    const tip = tipAt?.(cur) ?? null;
    const tipOn = !!tip && si > tip.at;
    const baseGoal = targetAt(cur)?.sets?.[si];
    const goal = liveGoal({ exDef: def, base: baseGoal, prevReps: str(prev?.reps), tip, sets: exercises[cur].sets, si, live: !!tipAt });

    // Peso propuesto: el ya escrito, el objetivo, el de la serie anterior de
    // hoy con el mismo papel (top / back-off / normal) o el de la última vez.
    const real = exercises[cur].sets;
    // Si no hay nada, la última serie hecha hoy en este ejercicio (sea cual sea).
    let earlier = '';
    let anyEarlier = null;
    for (let k = si - 1; k >= 0; k--) {
      const r = real[k];
      if (!isDone(r)) continue;
      if (!anyEarlier) anyEarlier = r;
      if (!!r.isTopSet === !!set.isTopSet && !!r.isBackOff === !!set.isBackOff) { earlier = r.kg; break; }
    }
    const kg = set.kg !== '' ? set.kg
      : goal?.kg != null ? str(goal.kg)
      : earlier !== '' ? earlier
      : str(prev?.kg) !== '' ? str(prev.kg)
      : str(anyEarlier?.kg);
    const reps = set.reps !== '' ? set.reps
      : goal ? str(goal.reps)
      : str(prev?.reps) !== '' ? str(prev.reps)
      : str(anyEarlier?.reps);

    let info = '';
    if (tipOn) info = tip.short;
    else if (goal) info = goal.kg != null ? `Objetivo: ${fmtKg(goal.kg)} kg × ${goal.reps}` : `Objetivo: sube peso × ${goal.reps}`;
    else if (prev && str(prev.kg) !== '' && str(prev.reps) !== '') info = `Última vez: ${str(prev.kg).replace('.', ',')} kg × ${prev.reps}`;


    // Antes de la primera serie: el reloj enseña esto y, al tocar Hecha, la serie.
    const warm = ex.sets.some(isDone) ? [] : warmupAt?.(cur) ?? [];

    const isLast = si === ex.sets.length - 1;
    set.kg = set.kg !== '' ? set.kg : 'x';
    set.reps = set.reps !== '' ? set.reps : 'x';
    const { target, rest } = nextAfterSet(sim, defAt, cur, isLast);

    const plus = rest ? failRestAt?.(cur, si) ?? null : null;

    steps.push({
      ex: cur,
      set: si,
      name: ex.name,
      label: setLabel(ex.sets, si),
      setText: `Serie ${si + 1} de ${ex.sets.length}`,
      kg: str(kg),
      reps: str(reps),
      kgStep: moveStep(def, history),
      effort: !set.isBackOff,
      ...(set.isBackOff || !aimAt ? {} : {
        aim: aimAt(cur, si),
        // «Sube peso» sin saber el salto: enseña el de antes, pero pide más.
        pick: pickAt(cur, si, { kg: goal && goal.kg == null ? Infinity : kg, reps }),
      }),
      rest: rest ? restAfter(def, ex, set) : 0,
      ...(plus ? { failRest: plus } : {}),
      ...(warm.length ? {
        warmup: warm.map(w => ({ kg: w.kg > 0 ? `${fmtKg(w.kg)} kg` : 'Sin lastre', reps: str(w.reps) })),
        warmupText: warmupText(warm),
      } : {}),
      info,
    });
    cur = target;
  }
  return { v: 1, sid, title, ack: ack ?? 0, done, total, steps };
}
