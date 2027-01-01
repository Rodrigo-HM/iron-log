// ─── ENTRENO DESDE EL RELOJ: LAS CUENTAS ───────────────────────────────────
//
// Una sola versión de las cuentas del entreno en curso, sin React, sin Android
// y sin navegador. La usan:
//   - la pantalla del entreno (SessionView): avisos en directo y lo que ve el reloj;
//   - App: pasar aquí un entreno empezado en el reloj (importWatchActions);
//   - el menú del reloj: los días de la rutina ya preparados (buildWatchMenu);
//   - Android con la app cerrada (WatchBrain.java, runClosed): se empaqueta
//     aparte en dist/watch-brain.js.
//
// "Contexto" de un día (dayContext): la rutina de ese día, el historial de sus
// ejercicios y los ajustes. Son datos sueltos, para poder guardarlos en Android.

import { FREE_DAY, dayOf, getExerciseHistory, getNextWorkoutDayIndex } from './workouts';
import { computeTarget, sameDay } from './target';
import { aimEffort, pickEffort } from './effort';
import { failRest, liveAdvice, restExtra } from './live';
import { pendingWarmup } from './warmup';
import { deloadSetCount, deloadTarget } from './deload';
import { nextAfterSet, buildWatchSnapshot, defOf } from './watchSteps';

const isDone = (s) => s.kg !== '' && s.reps !== '';
const clone = (x) => JSON.parse(JSON.stringify(x));
/** Fecha de las sesiones: la misma cuenta (UTC) que usa toda la app. */
const today = (at = Date.now()) => new Date(at).toISOString().split('T')[0];
export const watchSid = (dayIndex, date) => `${dayIndex}-${date}`;

// ─── Entreno vacío ───────────────────────────────────────────────────────

export function initialSets(exDef, isDeload = false) {
  const sets = [];
  const count = (n) => (isDeload ? deloadSetCount(n, exDef.type) : n);
  if (exDef.scheme === 'topback') {
    sets.push({ kg: '', reps: '', effort: null, isTopSet: true });
    for (let i = 0; i < count(exDef.backSets); i++) {
      sets.push({ kg: '', reps: '', effort: null, isBackOff: true });
    }
  } else {
    for (let i = 0; i < count(exDef.sets); i++) {
      sets.push({ kg: '', reps: '', effort: null });
    }
  }
  return sets;
}

export function buildEmptySession(day, dayIndex, isDeload = false) {
  return {
    date: today(),
    workoutId: dayIndex,
    ...(isDeload ? { isDeload: true } : {}),
    exercises: (day.exercises ?? []).map(ex => ({
      name: ex.name,
      type: ex.type,
      scheme: ex.scheme || null,
      sets: initialSets(ex, isDeload)
    }))
  };
}

// ─── Contexto ────────────────────────────────────────────────────────────

/** opts: { phase, bodyWeight, targets, live, warmup } (los tres últimos, los interruptores de Ajustes). */
export function dayContext({ day, dayIndex, sessions, opts, names }) {
  const histories = {};
  for (const n of names ?? (day.exercises ?? []).map(e => e.name)) histories[n] = getExerciseHistory(sessions ?? [], n);
  return {
    dayIndex,
    title: day.name,
    defs: day.exercises ?? [],
    histories,
    trainingDates: [...new Set((sessions ?? []).map(s => s.date).filter(Boolean))].sort(),
    opts,
  };
}

const defFor = (ctx, session, i) => defOf(ctx.defs, session.exercises[i], i);

/** Historial de los ejercicios que no son de la rutina de ese día: va con el entreno, para seguir con la app cerrada. */
export const extraHistories = (ctx, session) => Object.fromEntries(
  session.exercises.filter(ex => ex.def).map(ex => [ex.name, ctx.histories[ex.name] ?? []]));

const historyFor = (ctx, session, i) => ctx.histories[session.exercises[i]?.name] ?? [];

/** Su última vez ese día de la rutina: la misma de la que sale el objetivo. */
const lastFor = (ctx, session, i) => sameDay(historyFor(ctx, session, i), ctx.dayIndex)[0];

/** Objetivo de hoy del ejercicio `i` según el programa (sin descarga) o null. */
function programTarget(ctx, session, i) {
  if (!ctx.opts.targets) return null;
  try {
    return computeTarget(defFor(ctx, session, i), historyFor(ctx, session, i), {
      dayIndex: ctx.dayIndex, phase: ctx.opts.phase, trainingDates: ctx.trainingDates,
    });
  } catch { return null; }
}

function targetFor(ctx, session, i) {
  if (!session.isDeload) return programTarget(ctx, session, i);
  try {
    return deloadTarget(defFor(ctx, session, i), historyFor(ctx, session, i), {
      dayIndex: ctx.dayIndex, nSets: session.exercises[i].sets.length, bodyWeight: ctx.opts.bodyWeight,
    });
  } catch { return null; }
}

/** Lo que debe enseñar el reloj ahora mismo. */
export function snapshotOf(ctx, session, { sid, startIdx, ack }) {
  const { live, warmup } = ctx.opts;
  const tipAt = live && !session.isDeload ? (i) => session.exercises[i]?.liveTip ?? null : null;
  // Descanso extra si la serie acaba en Fallo: lo suma el reloj al momento.
  const failRestAt = tipAt ? (i, si) => {
    try {
      return failRest({ exDef: defFor(ctx, session, i), sets: session.exercises[i].sets, si });
    } catch { return null; }
  } : null;
  const warmupAt = warmup && !session.isDeload
    ? (i) => pendingWarmup(session.exercises.map((e, k) => ({ ...e, main: defFor(ctx, session, k).main })), i, defFor(ctx, session, i), historyFor(ctx, session, i), targetFor(ctx, session, i), lastFor(ctx, session, i))
    : null;
  const aimAt = (i, si) => aimEffort(defFor(ctx, session, i), si, session.exercises[i].sets.length);
  return buildWatchSnapshot({
    sid,
    title: ctx.title,
    exercises: session.exercises,
    defAt: (i) => defFor(ctx, session, i),
    historyAt: (i) => historyFor(ctx, session, i),
    lastAt: (i) => lastFor(ctx, session, i),
    targetAt: (i) => targetFor(ctx, session, i),
    tipAt,
    failRestAt,
    aimAt: session.isDeload ? null : aimAt,
    pickAt: (i, si, now) => pickEffort(aimAt(i, si), now, lastFor(ctx, session, i)?.sets[si]),
    warmupAt,
    startIdx,
    ack,
  });
}

// ─── Una serie hecha ─────────────────────────────────────────────────────

/**
 * Avisos en directo (live.js) tras la serie `si` del ejercicio `exIdx`. Marca
 * `live` las series hechas con el peso bajado por un aviso (no cuentan para el
 * peso de trabajo) y guarda el aviso en la serie (`tip`) y en el ejercicio
 * (`liveTip`). Devuelve { session, extra }: la sesión nueva (null si no cambia)
 * y los segundos extra de descanso.
 */
export function applyTip(ctx, session, exIdx, si) {
  if (!ctx.opts.live || session.isDeload) return { session: null, extra: 0 };
  const copy = clone(session);
  const ex = copy.exercises[exIdx];
  const set = ex?.sets?.[si];
  if (!set) return { session: null, extra: 0 };
  const def = defFor(ctx, session, exIdx);
  const history = historyFor(ctx, session, exIdx);
  const target = programTarget(ctx, session, exIdx);
  const kgNow = parseFloat(String(set.kg).replace(',', '.'));
  const prevTip = ex.liveTip;
  let changed = false;
  // `liveFrom`: peso desde el que un aviso le hizo bajar. Lo que venga después
  // con menos peso no cuenta, aunque no sea justo el que decía el aviso.
  if (ex.liveFrom != null && kgNow < ex.liveFrom) { set.live = true; changed = true; }
  let tip = null;
  try { tip = liveAdvice({ exDef: def, sets: ex.sets, si, target, history, dayIndex: ctx.dayIndex, from: ex.liveFrom ?? null }); } catch {}
  if (tip) {
    set.tip = tip.code;
    if (tip.drop && ex.liveFrom == null) ex.liveFrom = kgNow;
    ex.liveTip = { ...tip, kg: tip.kg ?? (prevTip?.kg != null ? kgNow : null) };
    changed = true;
  }
  return { session: changed ? copy : null, extra: restExtra(tip) };
}

/**
 * Tras corregir una serie ya hecha: los avisos de ese ejercicio, otra vez desde el
 * principio con lo que pone ahora. `count`: cuántas van marcadas.
 */
export function retip(ctx, session, exIdx, count) {
  if (!ctx.opts.live || session.isDeload) return session;
  const next = clone(session);
  const ex = next.exercises[exIdx];
  delete ex.liveTip;
  delete ex.liveFrom;
  ex.sets.forEach(s => { delete s.tip; delete s.live; });
  return ex.sets.slice(0, count).reduce((s, _, si) => applyTip(ctx, s, exIdx, si).session ?? s, next);
}

/** Dejado (saltado o cambiado por otro) con menos de la mitad hecha: no dice cómo va ese ejercicio. */
const isCut = ({ sets, skipped }) => !!skipped?.length && sets.filter(isDone).length < skipped.length;

/**
 * Lo que se guarda: solo las series con peso y reps. null si no hay ninguna.
 * `cut`: las series cuentan para el músculo, pero no para su próximo objetivo.
 */
export function savedSession(session, durationSeconds) {
  const { fromWatch: _r, ...rest } = clone(session);
  rest.exercises = rest.exercises
    .map(({ warmupDone: _hecha, later: _luego, skipped, ...ex }) => ({
      ...ex, sets: ex.sets.filter(isDone), ...(isCut({ ...ex, skipped }) ? { cut: true } : {}),
    }))
    .filter(ex => ex.sets.length > 0);
  if (!rest.exercises.length) return null;
  rest.durationSeconds = durationSeconds;
  return rest;
}

/** Dos partes del mismo entreno (mismo día y fecha): se juntan, sin perder series. */
export function mergeSaved(a, b) {
  const out = clone(a);
  for (const ex of b.exercises) {
    const same = out.exercises.find(e => e.name === ex.name);
    if (same) same.sets = [...same.sets, ...clone(ex.sets)];
    else out.exercises.push(clone(ex));
  }
  out.durationSeconds = (a.durationSeconds ?? 0) + (b.durationSeconds ?? 0);
  return out;
}

// ─── Entrenos empezados en el reloj ──────────────────────────────────────

function begin(a) {
  return {
    dayIndex: a.day,
    session: { ...clone(a.session), date: a.date, workoutId: a.day, fromWatch: true },
    startedAt: a.at,
    lastAt: a.at,
    expandedIdx: 0,
    timer: null,
  };
}

/** Aplica una serie o una aproximación del reloj al entreno en curso. */
function step(ctx, st, a) {
  const ex = st.session.exercises[a.ex];
  if (!ex) return st;
  let session = clone(st.session);
  if (a.type === 'warmup') {
    session.exercises[a.ex].warmupDone = true;
    return { ...st, session, lastAt: a.at };
  }
  const set = session.exercises[a.ex].sets[a.set];
  if (!set) return st;
  set.kg = String(a.kg ?? '');
  set.reps = String(a.reps ?? '');
  if (a.effort) set.effort = a.effort;
  if (ctx) session = applyTip(ctx, session, a.ex, a.set).session ?? session;
  const defAt = (i) => (ctx ? defFor(ctx, session, i) : {});
  const { target, rest } = nextAfterSet(session.exercises, defAt, a.ex, a.set === session.exercises[a.ex].sets.length - 1);
  return {
    ...st,
    session,
    lastAt: a.at,
    expandedIdx: target ?? st.expandedIdx,
    timer: rest && target !== null && a.rest > 0 && a.endAt
      ? { seconds: a.rest, exIdx: target, endAt: a.endAt, extra: a.extra || 0 }
      : null,
  };
}

const seconds = (st, at) => Math.max(0, Math.floor((at - st.startedAt) / 1000));

/** Descartado en el reloj: no se guarda nada (la 63 lo mandaba como 'finish' + discard). */
export const isDiscard = (a) => a?.type === 'discard' || (a?.type === 'finish' && !!a.discard);

/**
 * Recorre lo que hizo el reloj desde el primer "empezar" (puede haber más de un
 * entreno si el móvil ha tardado días en enterarse).
 *   contextAt(dayIndex): contexto de ese día o null.
 *   active: el entreno que hubiera en curso en el móvil ({ dayIndex, session,
 *     elapsed, … }) o null. Si es el mismo día, se sigue con él; si es otro, se
 *     guarda con las series hechas: no se pierde nada.
 * Devuelve { finished: [sesiones ya terminadas], active: entreno en curso o null }.
 */
export function importWatchActions(actions, contextAt, active = null) {
  const finished = [];
  let st = active?.session?.exercises?.length ? {
    ...active,
    startedAt: (active.savedAt ?? Date.now()) - (active.elapsed ?? 0) * 1000,
    lastAt: active.lastInteractionAt ?? active.savedAt ?? Date.now(),
  } : null;
  const close = (at) => {
    const s = st && savedSession(st.session, seconds(st, at));
    if (s) finished.push(s);
    st = null;
  };
  for (const a of actions) {
    if (a?.type === 'start') {
      if (!a.session?.exercises) continue;
      const same = st && watchSid(st.dayIndex, st.session.date) === a.sid;
      if (same && st.session.exercises.some(ex => ex.sets.some(isDone))) {
        st = { ...st, before: st }; // descartar en el reloj no se lleva lo hecho en el móvil
        continue;
      }
      close(st?.lastAt);
      st = begin(a);
      continue;
    }
    if (!st || a?.sid !== watchSid(st.dayIndex, st.session.date)) continue;
    if (isDiscard(a)) st = st.before ?? null;
    else if (a.type === 'finish') close(a.at);
    else if (a.type === 'set' || a.type === 'warmup') st = step(contextAt(st.dayIndex), st, a);
  }
  return { finished, active: st };
}

// ─── Menú del reloj ──────────────────────────────────────────────────────

const addDays = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/**
 * Los días de la rutina, preparados para empezar sin el móvil delante.
 * Devuelve { menu, brain }: lo que se manda al reloj y lo que se queda en
 * Android para seguir ajustando los pesos con la app cerrada.
 */
export function buildWatchMenu({ routine, sessions, opts, weeklyGoal, deload, accent, colors }) {
  const days = routine?.days ?? [];
  if (!days.length) return { menu: null, brain: null };
  const ctxs = [];
  const out = [];
  days.forEach((day, i) => {
    const ctx = dayContext({ day, dayIndex: i, sessions, opts });
    ctxs.push(ctx);
    if (!ctx.defs.length) return;
    const session = buildEmptySession(day, i, !!deload);
    const { sid: _s, ack: _a, ...plan } = snapshotOf(ctx, session, { sid: '', startIdx: 0, ack: 0 });
    delete session.date;
    out.push({ day: i, name: day.name, plan, session });
  });
  if (!out.length) return { menu: null, brain: null };
  const since = addDays(today(), -8);
  const sorted = [...(sessions ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  return {
    menu: {
      v: 1,
      next: getNextWorkoutDayIndex(sessions, days.length),
      count: days.length,
      goal: weeklyGoal || 4,
      deload: !!deload,
      ...(accent ? { accent, colors } : {}), // color elegido en Ajustes; `accent` es para el reloj de antes de `colors` (25/12/2026)
      // Últimos entrenos: el reloj cuenta la semana y sabe si ya ha entrenado hoy.
      recent: sorted.filter(s => s.date >= since).map(s => ({ date: s.date, day: s.workoutId })),
      days: out,
    },
    brain: { days: ctxs },
  };
}

// ─── Con la app del móvil cerrada ────────────────────────────────────────

/**
 * Lo llama WatchBrain.java tras cada serie del reloj si la app está cerrada.
 * `queue`: todo lo que el reloj ha mandado y la app aún no ha recogido.
 * `base`: el entreno tal y como lo dejó la app la última vez que habló con el
 *   reloj (o null si se ha empezado en el reloj con la app cerrada).
 * Devuelve { snapshot } para el reloj (null si no hay entreno en curso).
 */
export function runClosed(brain, queue, base = null) {
  const at = (i) => {
    // El libre no está en el menú: vale lo de cualquier día menos sus ejercicios, que van con el entreno.
    const day = (i === FREE_DAY ? brain?.days?.[0] && { ...brain.days[0], dayIndex: i, title: dayOf([], i).name, defs: [], histories: {} } : brain?.days?.[i]) ?? null;
    return day && base?.histories && base.dayIndex === i ? { ...day, histories: { ...day.histories, ...base.histories } } : day;
  };
  const { active } = importWatchActions(queue, at, base);
  const ctx = active && at(active.dayIndex);
  if (!ctx) return { snapshot: null };
  return {
    snapshot: snapshotOf(ctx, active.session, {
      sid: watchSid(active.dayIndex, active.session.date),
      startIdx: active.timer?.exIdx ?? active.expandedIdx,
      ack: queue.reduce((m, a) => Math.max(m, a?.id ?? 0), 0),
    }),
  };
}
