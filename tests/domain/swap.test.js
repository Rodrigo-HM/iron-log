import { describe, expect, it } from 'vitest';
import { addExercise, alternatives, canLeaveForLater, exerciseDef, keepInRoutine, leaveForLater, resumeExercise, routineChanges, skipExercise, swapInSession } from '../../src/domain/swap';
import { buildEmptySession, savedSession } from '../../src/domain/watchBrain';
import { computeTarget } from '../../src/domain/target';
import { exercisePoints } from '../../src/domain/progress';
import { getExerciseHistory } from '../../src/domain/workouts';
import { needsWarmup } from '../../src/domain/warmup';
import { defOf, nextAfterSet } from '../../src/domain/watchSteps';
import { EXERCISE_LIBRARY } from '../../src/domain/exercise-library';
import { CURL, isoDaysAgo, PRESS, ROW, same, session } from '../fakes/training';

const DAY = { name: 'Torso', focus: '', exercises: [PRESS, ROW, CURL] };
const lib = (name) => EXERCISE_LIBRARY.find(e => e.name === name);
const DB = lib('Press inclinado mancuernas');
const empty = (day = DAY, deload = false) => buildEmptySession(day, 0, deload);
const defAt = (s, day = DAY) => (i) => defOf(day.exercises, s.exercises[i], i);
const did = (s, i, ...reps) => { reps.forEach((r, k) => Object.assign(s.exercises[i].sets[k], { kg: '60', reps: String(r), effort: 'hard' })); return s; };
const names = (s) => s.exercises.map(e => e.name);
const swap = (s, i, picked, day = DAY) => swapInSession(s, i, exerciseDef(picked, { days: [day], day, old: defOf(day.exercises, s.exercises[i], i), insteadOf: s.exercises[i].insteadOf }), defAt(s, day));

describe('cómo sale el ejercicio nuevo', () => {
  it('lleva las series, reps, esfuerzo y descanso del que sustituye; la carga es la suya', () => {
    const def = exerciseDef(DB, { days: [DAY], old: { ...PRESS, sets: 4, increment: 5, supersetNext: true } });
    expect(def).toMatchObject({ name: DB.name, loadType: 'dumbbell', sets: 4, reps: [8, 10], targetRpe: [8, 9], restBetweenSets: 180, supersetNext: true });
    expect(def.increment).toBeUndefined();
  });
  it('si está otro día en la rutina, con su pila y su salto de peso', () => {
    const other = { name: 'Otro', exercises: [{ ...lib('Press inclinado máquina'), stack: 'lb', increment: 2.5, reps: [12, 15], supersetNext: true }] };
    const def = exerciseDef(lib('Press inclinado máquina'), { days: [DAY, other], old: PRESS });
    expect(def).toMatchObject({ stack: 'lb', increment: 2.5, reps: [8, 10] });
    expect(def.supersetNext).toBeUndefined();
  });
  it('en vez de un top set con back offs: las mismas series, rectas, con las reps de las back off', () => {
    const def = exerciseDef(DB, { old: { ...PRESS, scheme: 'topback', topReps: [4, 6], backReps: [6, 8], backSets: 3 } });
    expect(def).toMatchObject({ scheme: null, sets: 4, reps: [6, 8] });
  });
  it('uno propio y uno añadido: con lo normal', () => {
    expect(exerciseDef({ name: 'Mi máquina', type: 'compound', loadType: 'machine', main: ['Espalda'], muscles: [] }, {})).toMatchObject({ name: 'Mi máquina', loadType: 'machine', main: ['Espalda'], sets: 3, reps: [8, 10] });
    expect(exerciseDef(lib('Cruce de poleas'), {})).toMatchObject({ sets: 2, reps: [10, 12] });
  });
});

describe('hacer otro en su lugar', () => {
  it('sin series hechas ocupa su sitio, sin tocar la sesión original', () => {
    const s = empty();
    const { session: next, focus } = swap(s, 0, DB);
    expect(names(next)).toEqual([DB.name, ROW.name, CURL.name]);
    expect(next.exercises[0]).toMatchObject({ insteadOf: PRESS.name, sets: [{ kg: '' }, { kg: '' }, { kg: '' }] });
    expect(focus).toBe(0);
    expect(names(s)[0]).toBe(PRESS.name);
  });
  it('con una serie hecha: se queda en el suyo y el nuevo sale con las que faltan', () => {
    const { session: next, focus } = swap(did(empty(), 0, 9), 0, DB);
    expect(names(next)).toEqual([PRESS.name, DB.name, ROW.name, CURL.name]);
    expect(next.exercises.slice(0, 2).map(e => e.sets.length)).toEqual([1, 2]);
    expect(focus).toBe(1);
  });
  it('en una superserie sigue en el grupo, y lo hecho queda fuera', () => {
    const day = { ...DAY, exercises: [{ ...PRESS, supersetNext: true }, ROW, CURL] };
    const s = did(did(empty(day), 0, 9), 1, 9);
    const { session: next, focus } = swap(s, 1, lib('Remo en T'), day);
    expect(names(next).slice(0, 2)).toEqual([ROW.name, PRESS.name]);
    expect(focus).toBe(2);
    expect(nextAfterSet(next.exercises, defAt(next, day), 1, false)).toEqual({ target: 2, rest: false });
    expect(nextAfterSet(next.exercises, defAt(next, day), 2, false)).toEqual({ target: 1, rest: true });
  });
  it('volver al de la rutina lo deja como estaba', () => {
    const s = empty();
    const back = swap(swap(s, 0, DB).session, 0, PRESS).session;
    expect(back).toEqual(s);
  });
  it('en descarga, las series de la descarga', () => {
    expect(swap(empty(DAY, true), 0, DB).session.exercises[0].sets).toHaveLength(2);
  });
});

describe('dejarlo para luego y saltarlo', () => {
  it('pasa al final y se sigue con el siguiente', () => {
    const s = empty();
    const { session: next, focus } = leaveForLater(s, 0, defAt(s));
    expect(names(next)).toEqual([ROW.name, CURL.name, PRESS.name]);
    expect([focus, next.exercises[2].later]).toEqual([0, true]);
  });
  it('una superserie se mueve entera', () => {
    const day = { ...DAY, exercises: [{ ...PRESS, supersetNext: true }, ROW, CURL] };
    const s = empty(day);
    expect(names(leaveForLater(s, 1, defAt(s, day)).session)).toEqual([CURL.name, PRESS.name, ROW.name]);
    expect(canLeaveForLater(s, 1, defAt(s, day))).toBe(true);
  });
  it('no se ofrece si detrás no queda nada por hacer', () => {
    const s = empty();
    expect(canLeaveForLater(s, 2, defAt(s))).toBe(false);
    expect(canLeaveForLater(skipExercise(s, 2).session, 1, defAt(s))).toBe(false);
  });
  it('saltado: no pide series, no se pasa a él y se puede recuperar igual que estaba', () => {
    const s = did(empty(), 1, 9);
    const { session: next, focus } = skipExercise(s, 1);
    expect(next.exercises[1].sets).toHaveLength(1);
    expect(focus).toBe(2);
    expect(nextAfterSet(next.exercises, () => ({}), 0, true).target).toBe(2);
    expect(resumeExercise(next, 1)).toEqual({ session: s, focus: 1 });
  });
  it('saltado el último, se vuelve a lo que quede antes', () => {
    expect(skipExercise(empty(), 2).focus).toBe(0);
  });
  it('saltado el principal, el siguiente grande del músculo lleva la aproximación', () => {
    const day = { name: 'P', exercises: [PRESS, DB] };
    expect(needsWarmup(empty(day).exercises, 1)).toBe(false);
    expect(needsWarmup(skipExercise(empty(day), 0).session.exercises, 1)).toBe(true);
  });
});

describe('qué se guarda y qué cuenta', () => {
  const old = session(isoDaysAgo(7), 0, { [PRESS.name]: same(3, 60, 9, 'hard') });
  const goal = (sessions) => computeTarget(PRESS, getExerciseHistory(sessions, PRESS.name), { dayIndex: 0 }).sets.map(x => `${x.kg}x${x.reps}`);

  it('sin marcas internas, con el motivo del cambio', () => {
    const s = did(swap(empty(), 0, DB).session, 0, 9, 9, 9);
    const saved = savedSession(skipExercise(leaveForLater(s, 1, defAt(s)).session, 1).session, 60);
    expect(saved.exercises).toHaveLength(1);
    expect(saved.exercises[0]).toMatchObject({ name: DB.name, insteadOf: PRESS.name });
    expect(JSON.stringify(saved)).not.toMatch(/skipped|later|"cut"/);
  });
  it('dejado con menos de la mitad: las series se guardan, pero su próximo objetivo no cambia', () => {
    const saved = savedSession(swap(did(empty(), 0, 6), 0, DB).session, 60);
    expect(saved.exercises.map(e => [e.name, e.sets.length, e.cut])).toEqual([[PRESS.name, 1, true]]);
    expect(goal([saved, old])).toEqual(goal([old]));
    expect(exercisePoints([saved, old], PRESS.name)).toHaveLength(1);
  });
  it('con la mitad o más cuenta como siempre', () => {
    expect(savedSession(skipExercise(did(empty(), 0, 9, 9), 0).session, 60).exercises[0].cut).toBeUndefined();
  });
  it('hacer aquí un ejercicio de otro día no mueve el objetivo de ese día', () => {
    const friday = session(isoDaysAgo(3), 4, { [DB.name]: same(3, 30, 9, 'hard') });
    const today = session(isoDaysAgo(0), 0, { [DB.name]: same(3, 22, 6, 'limit') });
    const target = (list) => computeTarget(DB, getExerciseHistory(list, DB.name), { dayIndex: 4 });
    expect(target([today, friday])).toEqual(target([friday]));
  });
});

describe('qué se ofrece', () => {
  const sessions = [session(isoDaysAgo(20), 3, { [DB.name]: same(3, 26, 9, 'hard'), 'Aperturas máquina': same(3, 40, 12) }), session(isoDaysAgo(9), 3, { 'Press inclinado': same(3, 60, 9) })];
  const found = alternatives({ name: 'Press inclinado' }, { sessions, exclude: ['Press inclinado', 'Press inclinado barra'] });
  it('primero los del mismo músculo que ya ha hecho, con su última vez', () => {
    expect(found.done.map(x => [x.ex.name, x.last])).toEqual([[DB.name, '26 kg × 9 · 9 · 9'], ['Aperturas máquina', '40 kg × 12 · 12 · 12']]);
  });
  it('luego los más parecidos, sin repetir ni ofrecer los de hoy', () => {
    const list = found.similar.map(x => x.ex.name);
    expect(list.slice(0, 2).every(n => n.startsWith('Press inclinado'))).toBe(true);
    expect(list).not.toContain('Press inclinado barra');
    expect(list).not.toContain(DB.name);
    expect(found.similar.every(x => x.ex.muscle === 'Pecho')).toBe(true);
  });
  it('manda el movimiento, no el aparato: si la Smith está ocupada, otro inclinado antes que otra Smith', () => {
    const list = alternatives({ name: 'Press inclinado Smith' }, { sessions: [], exclude: ['Press inclinado Smith'] }).similar.map(x => x.ex.name);
    expect(list.slice(0, 3).every(n => n.startsWith('Press inclinado'))).toBe(true);
  });
  it('hip thrust y los propios también tienen parecidos', () => {
    const names = (ex) => alternatives(ex, { sessions: [], exclude: [ex.name] }).similar.map(x => x.ex.name);
    expect(names({ name: 'Hip Thrust' })).toContain('Hip Thrust máquina');
    expect(names({ name: 'Máquina azul', main: ['Pecho'] })).toHaveLength(6);
  });
  it('de un músculo que no conoce, nada', () => {
    expect(alternatives({ name: 'Mi máquina rara' }, { sessions, exclude: [] })).toEqual({ done: [], similar: [] });
  });
});

describe('añadir y dejarlo para siempre', () => {
  it('añadido al final; se abre si ya no queda nada', () => {
    const def = exerciseDef(lib('Cruce de poleas'), {});
    const some = addExercise(empty(), def, 0);
    expect([names(some.session).at(-1), some.session.exercises.at(-1).sets.length, some.focus]).toEqual(['Cruce de poleas', 2, 0]);
    const one = { name: 'P', exercises: [CURL] };
    expect(addExercise(did(empty(one), 0, 9, 9, 9), def, 0).focus).toBe(1);
  });
  it('solo pregunta por lo cambiado o añadido que se ha hecho de verdad', () => {
    let s = did(swap(empty(), 0, DB).session, 0, 9, 9);
    s = addExercise(s, exerciseDef(lib('Cruce de poleas'), {}), 0).session;
    expect(routineChanges(s).map(c => [c.def.name, c.insteadOf])).toEqual([[DB.name, PRESS.name]]);
    did(s, 3, 9);
    expect(routineChanges(s).map(c => [c.def.name, c.insteadOf])).toEqual([[DB.name, PRESS.name], ['Cruce de poleas', undefined]]);
    expect(routineChanges(empty())).toEqual([]);
  });
  it('cambiado dos veces: cuenta el último, en el sitio del de la rutina', () => {
    let s = did(swap(empty(), 0, DB).session, 0, 9);
    s = swap(s, 0, lib('Press inclinado máquina')).session;
    did(s, 1, 9);
    expect(routineChanges(s).map(c => [c.def.name, c.insteadOf])).toEqual([['Press inclinado máquina', PRESS.name]]);
  });
  it('en la rutina: en el mismo sitio y superserie, o al final', () => {
    const day = { ...DAY, exercises: [{ ...PRESS, supersetNext: true }, ROW] };
    const next = keepInRoutine(day, [{ def: exerciseDef(DB, { old: PRESS }), insteadOf: PRESS.name }, { def: exerciseDef(CURL, {}) }]);
    expect(next.exercises.map(e => [e.name, !!e.supersetNext])).toEqual([[DB.name, true], [ROW.name, false], [CURL.name, false]]);
    expect(day.exercises[0].name).toBe(PRESS.name);
  });
  it('si el de la rutina ya no está, no hace nada; y no duplica', () => {
    expect(keepInRoutine(DAY, [{ def: DB, insteadOf: 'Ya no está' }, { def: ROW }]).exercises).toEqual(DAY.exercises);
  });
});
