import { describe, expect, it } from 'vitest';
import { applyTip, buildEmptySession, buildWatchMenu, dayContext, extraHistories, importWatchActions, isDiscard, mergeSaved, retip, runClosed, savedSession, snapshotOf, watchSid } from '../../src/domain/watchBrain';
import { nextAfterSet, restAfter, supersetGroup } from '../../src/domain/watchSteps';
import { isoDaysAgo, PRESS, ROUTINE, same, session, sets } from '../fakes/training';

const TODAY = isoDaysAgo(0);
const opts = { phase: 'cut', bodyWeight: 80, targets: true, live: true, warmup: true };
const history = [1, 2, 3].map(n => session(isoDaysAgo(7 * n), 0, { 'Press inclinado': same(3, 60, 9, 'hard'), 'Curl polea': same(3, 20.4, 11, 'hard') }));
const ctx = (i = 0) => dayContext({ day: ROUTINE.days[i], dayIndex: i, sessions: history, opts });
const menu = (over = {}) => buildWatchMenu({ routine: ROUTINE, sessions: history, opts, weeklyGoal: 3, ...over });

const T = Date.now() - 3600000;
const start = (day, id = T, at = id) => ({ id, type: 'start', sid: watchSid(day, TODAY), day, date: TODAY, at, session: menu().menu.days[day].session });
const set = (day, id, n, kg, reps, effort, at = id) => ({ id, type: 'set', sid: watchSid(day, TODAY), ex: 0, set: n, kg: String(kg), reps: String(reps), effort, at, rest: 180, endAt: at + 180000 });
const end = (day, id, over = {}) => ({ id, type: 'finish', sid: watchSid(day, TODAY), at: id, ...over });
const run = (...actions) => importWatchActions(actions, ctx);

describe('menú del reloj', () => {
  it('lleva los días preparados, el que toca, la semana y el color', () => {
    const m = menu({ accent: '#2f6bff' }).menu;
    expect(m).toMatchObject({ next: 1, count: 3, goal: 3, accent: '#2f6bff', deload: false });
    expect(m.days.map(d => d.name)).toEqual(['Empuje', 'Pierna', 'Tirón']);
    expect(m.recent).toEqual([{ date: isoDaysAgo(7), day: 0 }]);
    expect(m.days[0].plan.steps[0]).toMatchObject({ name: 'Press inclinado', kg: '60', reps: '10', rest: 180 });
  });
  it('sin color elegido no lo manda, y sin rutina no hay menú', () => {
    expect(menu().menu).not.toHaveProperty('accent');
    expect(menu({ routine: null })).toEqual({ menu: null, brain: null });
  });
  it('en descarga, la mitad de series', () => {
    expect(menu({ deload: true }).menu.days[0].session.exercises.map(e => e.sets.length)).toEqual([2, 1]);
  });
});

describe('un ejercicio en dos días de la rutina', () => {
  it('sin objetivo, el reloj enseña la última vez de ese día', () => {
    const press = (ago, day, reps) => session(isoDaysAgo(ago), day, { 'Press inclinado': reps.map(r => [60 + day, r, 'hard']) });
    const c = dayContext({ day: ROUTINE.days[0], dayIndex: 0, sessions: [press(3, 2, [8, 8, 8]), press(7, 0, [10, 10, 9])], opts: { ...opts, targets: false } });
    const [step] = snapshotOf(c, buildEmptySession(ROUTINE.days[0], 0), { sid: 'x', startIdx: 0, ack: 0 }).steps;
    expect(step).toMatchObject({ kg: '60', reps: '10' });
  });
});

describe('entreno hecho en el reloj', () => {
  it('terminado: se guarda con sus series y su duración, sin marcas internas', () => {
    const { finished, active } = run(start(0), set(0, T + 1, 0, 60, 10, 'hard'), end(0, T + 1800000));
    expect(active).toBeNull();
    expect(finished).toHaveLength(1);
    expect(finished[0]).toMatchObject({ date: TODAY, workoutId: 0, durationSeconds: 1800 });
    expect(finished[0].exercises).toHaveLength(1);
    expect(JSON.stringify(finished)).not.toMatch(/fromWatch|warmupDone/);
  });
  it('descartado: no queda nada, lo mande un reloj nuevo o uno antiguo', () => {
    for (const bye of [end(0, T + 2, { type: 'discard' }), end(0, T + 2, { discard: true })]) {
      expect(isDiscard(bye)).toBe(true);
      expect(run(start(0), set(0, T + 1, 0, 60, 10, 'hard'), bye)).toEqual({ finished: [], active: null });
    }
    expect(isDiscard(end(0, T))).toBe(false);
  });
  it('descartar en el reloj no se lleva lo que ya había hecho en el móvil', () => {
    const phone = { dayIndex: 0, session: buildEmptySession(ROUTINE.days[0], 0), elapsed: 60, savedAt: T };
    Object.assign(phone.session.exercises[0].sets[0], { kg: '60', reps: '9' });
    const { active } = importWatchActions([start(0, T + 1), set(0, T + 2, 1, 60, 9, 'hard'), end(0, T + 3, { type: 'discard' })], ctx, phone);
    expect(active.session.exercises[0].sets.map(s => s.reps)).toEqual(['9', '', '']);
  });
  it('terminado sin ninguna serie: no se guarda', () => {
    expect(run(start(0), end(0, T + 1)).finished).toEqual([]);
  });
  it('a medias: sigue abierto donde iba, con su descanso', () => {
    const { active } = run(start(0), set(0, T + 1, 0, 60, 10, 'hard'));
    expect(active).toMatchObject({ dayIndex: 0, startedAt: T, expandedIdx: 0, timer: { seconds: 180 } });
  });
  it('empezar otro día guarda el que estaba a medias', () => {
    const { finished, active } = run(start(0), set(0, T + 1, 0, 60, 10, 'hard'), start(1, T + 5));
    expect(finished.map(s => s.workoutId)).toEqual([0]);
    expect(active.dayIndex).toBe(1);
  });
  it('ignora lo que venga de otro entreno', () => {
    expect(run(start(0), set(1, T + 1, 0, 60, 10, 'hard')).active.session.exercises[0].sets[0].kg).toBe('');
  });
  it('dos partes del mismo entreno se juntan sin perder series', () => {
    const a = session(TODAY, 0, { A: [[1, 1]] }, { durationSeconds: 60 }), b = session(TODAY, 0, { A: [[2, 2]], B: [[3, 3]] }, { durationSeconds: 30 });
    const m = mergeSaved(a, b);
    expect(m.durationSeconds).toBe(90);
    expect(m.exercises.map(e => e.sets.length)).toEqual([2, 1]);
  });
});

describe('mover el peso en el reloj', () => {
  it('va como el dedo en el móvil: en las pilas, de 1 en 1', () => {
    const c = dayContext({ day: ROUTINE.days[0], dayIndex: 0, sessions: [], opts });
    const { steps } = snapshotOf(c, buildEmptySession(ROUTINE.days[0], 0), { sid: 'x', startIdx: 0, ack: 0 });
    expect(steps.find(s => s.name === 'Curl polea').kgStep).toBe(1);
    expect(steps.find(s => s.name === 'Press inclinado').kgStep).toBe(2.5);
  });
});

describe('ejercicio cambiado en el móvil', () => {
  const swapped = () => {
    const s = buildEmptySession(ROUTINE.days[0], 0);
    const def = { name: 'Press inclinado mancuernas', type: 'compound', loadType: 'dumbbell', sets: 3, reps: [8, 10], restBetweenSets: 180 };
    s.exercises[0] = { ...s.exercises[0], name: def.name, def, insteadOf: 'Press inclinado' };
    return s;
  };
  const past = [session(isoDaysAgo(9), 3, { 'Press inclinado mancuernas': same(3, 26, 9, 'hard') })];
  const names = swapped().exercises.map(e => e.name);
  it('el reloj propone el peso del nuevo', () => {
    const c = dayContext({ day: ROUTINE.days[0], dayIndex: 0, sessions: past, opts, names });
    expect(snapshotOf(c, swapped(), { sid: 'x', startIdx: 0, ack: 0 }).steps[0]).toMatchObject({ name: 'Press inclinado mancuernas', kg: '26', reps: '10', kgStep: 2 });
  });
  it('con la app cerrada también: su historial va con el entreno', () => {
    const c = dayContext({ day: ROUTINE.days[0], dayIndex: 0, sessions: past, opts, names });
    const base = { dayIndex: 0, session: swapped(), elapsed: 60, savedAt: T, histories: extraHistories(c, swapped()) };
    expect(Object.keys(base.histories)).toEqual(['Press inclinado mancuernas']);
    const { snapshot } = runClosed(menu().brain, [set(0, T + 1, 0, 26, 10, 'hard')], base);
    expect(snapshot.steps[0]).toMatchObject({ set: 1, name: 'Press inclinado mancuernas', kg: '26', reps: '9', info: 'Objetivo: 26 kg × 9' });
  });
});

describe('ajustes en directo', () => {
  it('«Fallo» en el mínimo baja el peso de las que quedan, también con la app cerrada', () => {
    const actions = [start(0), set(0, T + 1, 0, 60, 8, 'fail')];
    const { snapshot } = runClosed(menu().brain, actions);
    expect(snapshot.steps[0]).toMatchObject({ set: 1, kg: '57.5' });
    expect(snapshot).toMatchObject({ done: 1, ack: T + 1 });
    expect(runClosed(null, actions)).toEqual({ snapshot: null });
  });
  it('las series con el peso bajado se marcan y suma 30 s de descanso', () => {
    const s = buildEmptySession(ROUTINE.days[0], 0);
    Object.assign(s.exercises[0].sets[0], { kg: '60', reps: '8', effort: 'fail' });
    const first = applyTip(ctx(), s, 0, 0);
    expect(first.extra).toBe(30);
    Object.assign(first.session.exercises[0].sets[1], { kg: '57.5', reps: '8', effort: 'hard' });
    expect(applyTip(ctx(), first.session, 0, 1).session.exercises[0].sets[1].live).toBe(true);
  });
  it('al corregir una serie, los avisos se rehacen desde el principio', () => {
    const s = buildEmptySession(ROUTINE.days[0], 0);
    Object.assign(s.exercises[0].sets[0], { kg: '60', reps: '8', effort: 'fail' });
    let now = applyTip(ctx(), s, 0, 0).session;
    Object.assign(now.exercises[0].sets[1], { kg: '57.5', reps: '8', effort: 'hard' });
    now = applyTip(ctx(), now, 0, 1).session;
    expect(retip(ctx(), now, 0, 2).exercises).toEqual(now.exercises); // sin cambiar nada, igual que estaba
    now.exercises[0].sets[0] = { ...now.exercises[0].sets[0], reps: '10', effort: 'hard' };
    const [ex] = retip(ctx(), now, 0, 2).exercises;
    expect(ex.sets).toEqual([{ kg: '60', reps: '10', effort: 'hard' }, { kg: '57.5', reps: '8', effort: 'hard' }, { kg: '', reps: '', effort: null }]);
    expect(ex.liveFrom).toBeUndefined();
    expect(retip({ ...ctx(), opts: { ...opts, live: false } }, now, 0, 2)).toBe(now);
  });
  it('apagados o en descarga, nada', () => {
    const s = buildEmptySession(ROUTINE.days[0], 0);
    Object.assign(s.exercises[0].sets[0], { kg: '60', reps: '8', effort: 'fail' });
    expect(applyTip({ ...ctx(), opts: { ...opts, live: false } }, s, 0, 0)).toEqual({ session: null, extra: 0 });
    expect(applyTip(ctx(), { ...s, isDeload: true }, 0, 0)).toEqual({ session: null, extra: 0 });
  });
});

describe('el esfuerzo puesto en cada serie', () => {
  // Curl polea: máquina, 3 series: en la primera valen Regular o Justo; en las demás, Justo.
  const day = { name: 'X', exercises: [{ name: 'Curl polea', type: 'iso', loadType: 'machine', increment: 2, sets: 3, reps: [10, 12] }] };
  const steps = (past, over = {}, extra = {}) => {
    const c = dayContext({ day, dayIndex: 0, sessions: past, opts: { ...opts, ...extra } });
    return snapshotOf(c, { ...buildEmptySession(day, 0), ...over }, { sid: 'x', startIdx: 0, ack: 0 }).steps;
  };
  const curl = (days, d, ...list) => session(isoDaysAgo(days), d, { 'Curl polea': list });
  it('repite: como salió; pide más: Justo', () => {
    expect(steps([curl(7, 0, [20, 12, 'good'], [20, 11, 'hard'], [20, 11, 'hard'])]).map(s => s.pick)).toEqual(['good', 'hard', 'hard']);
    expect(steps([curl(7, 0, [20, 12, 'hard'], [20, 11, 'hard'], [20, 11, 'hard'])])[0]).toMatchObject({ reps: '12', pick: 'hard' });
    expect(steps([curl(7, 0, [20, 11, 'good'], [20, 11, 'hard'], [20, 11, 'hard'])])[0]).toMatchObject({ reps: '12', pick: 'hard' });
  });
  it('se mira la última vez de ese día de la rutina, como el objetivo', () => {
    const other = curl(2, 3, [30, 12, 'hard'], [30, 12, 'hard'], [30, 11, 'hard']);
    expect(steps([other, curl(7, 0, [20, 12, 'good'], [20, 11, 'hard'], [20, 11, 'hard'])])[0]).toMatchObject({ kg: '20', pick: 'good' });
  });
  it('sin saber el salto de la máquina, «sube peso» también es pedir más', () => {
    const noStep = { ...day, exercises: [{ ...day.exercises[0], increment: undefined }] };
    const c = dayContext({ day: noStep, dayIndex: 0, sessions: [curl(7, 0, [20, 12, 'good'], [20, 12, 'good'], [20, 12, 'hard'])], opts });
    expect(snapshotOf(c, buildEmptySession(noStep, 0), { sid: 'x', startIdx: 0, ack: 0 }).steps[0]).toMatchObject({ info: 'Objetivo: sube peso × 10', pick: 'hard' });
  });
  it('la primera vez, Regular; en descarga, ninguno', () => {
    expect(steps([]).map(s => s.pick)).toEqual(['good', 'hard', 'hard']);
    expect(steps([], { isDeload: true })[0].pick).toBeUndefined();
  });
});

describe('orden de las series', () => {
  const ex = (...list) => ({ type: 'compound', sets: sets(list) });
  it('normal: la siguiente serie con descanso; en la última, el siguiente ejercicio', () => {
    const day = [ex([1, 1], ['', '']), ex(['', ''])];
    expect(nextAfterSet(day, () => ({}), 0, false)).toEqual({ target: 0, rest: true });
    expect(nextAfterSet(day, () => ({}), 0, true)).toEqual({ target: 1, rest: true });
  });
  it('superserie: al otro sin descanso, y al acabar la vuelta se descansa', () => {
    const day = [ex([1, 1], ['', '']), ex(['', ''], ['', ''])], def = (i) => ({ supersetNext: i === 0 });
    expect(supersetGroup(day, def, 1)).toEqual([0, 1]);
    expect(nextAfterSet(day, def, 0, false)).toEqual({ target: 1, rest: false });
    expect(nextAfterSet(day, def, 1, false)).toEqual({ target: 0, rest: true });
  });
  it('descanso de la rutina o el de por defecto', () => {
    expect(restAfter(PRESS, { type: 'compound' }, {})).toBe(180);
    expect(restAfter({}, { type: 'iso' }, {})).toBe(120);
    expect(restAfter({}, { type: 'compound' }, { isTopSet: true })).toBe(240);
  });
  it('la aproximación va antes de la primera serie', () => {
    const snap = snapshotOf(ctx(), buildEmptySession(ROUTINE.days[0], 0), { sid: 'x', startIdx: 0, ack: 0 });
    expect(snap.steps[0].warmup.map(w => w.kg)).toEqual(['35 kg', '45 kg']);
    expect(snap.steps[1].warmup).toBeUndefined();
    expect(snap.total).toBe(6);
  });
  it('lo que se guarda no lleva series vacías', () => {
    expect(savedSession(buildEmptySession(ROUTINE.days[0], 0), 10)).toBeNull();
  });
});
