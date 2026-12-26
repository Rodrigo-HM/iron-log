import { describe, expect, it } from 'vitest';
import {
  addForgotten, blankSession, copyLastSet, deleteInfo, draftOf, fixedSession, isChanged, nextChanges, otherWithKg,
  removeExercise, removeSetAt, renameExercise, setChanged, setKgEverywhere,
} from '../../src/domain/correct';
import { setField } from '../../src/domain/session';
import { CURL, PRESS, ROUTINE, same, session } from '../fakes/training';

const DAY = ROUTINE.days[0];
const DB = { name: 'Press inclinado mancuernas', type: 'compound', loadType: 'dumbbell' };
const wrong = session('2026-06-08', 0, { [PRESS.name]: same(3, 70, 9, 'hard'), [CURL.name]: same(2, 20, 11, 'hard') }, { id: 's1', checkin: { sueno: 'bien' } });
const before = session('2026-06-01', 0, { [PRESS.name]: same(3, 60, 8, 'hard'), [CURL.name]: same(3, 20, 10, 'hard') }, { id: 's0' });
const legs = session('2026-06-05', 1, { Sentadilla: same(3, 80, 7, 'hard') }, { id: 's2' });
const ALL = [wrong, legs, before];
const kgs = (s, i = 0) => s.exercises[i].sets.map(x => x.kg);

describe('apuntar uno que no se apuntó', () => {
  it('sale vacío, con su fecha; rellenarlo cambia la próxima vez', () => {
    const blank = blankSession(DAY, 0, '2026-06-10');
    expect([blank.date, blank.workoutId, blank.exercises.map(e => e.name)]).toEqual(['2026-06-10', 0, [PRESS.name, CURL.name]]);
    let draft = draftOf(blank);
    expect([isChanged(draft, blank), fixedSession(draft)]).toEqual([false, null]);
    [0, 1, 2].forEach(si => { draft = setField(setField(draft, 0, si, 'kg', '72.5'), 0, si, 'reps', '10'); });
    expect(isChanged(draft, blank)).toBe(true);
    const [change] = nextChanges(draft, blank, { sessions: ALL, day: DAY, today: '2026-06-12' });
    expect(change).toMatchObject({ name: PRESS.name, before: expect.stringContaining('70 kg') });
    expect(change.after).not.toBe(change.before);
  });
});

describe('corregir una serie', () => {
  it('sin tocar nada no hay cambios; al corregir, sí, y se sabe cuál', () => {
    const draft = draftOf(wrong);
    expect(isChanged(draft, wrong)).toBe(false);
    const next = setField(draft, 0, 1, 'kg', '60');
    expect(isChanged(next, wrong)).toBe(true);
    expect([0, 1, 2].map(i => setChanged(next, wrong, 0, i))).toEqual([false, true, false]);
    expect(isChanged(setField(next, 0, 1, 'kg', '70'), wrong)).toBe(false);
    expect(wrong.exercises[0].sets[1].kg).toBe('70');
  });
  it('el mismo peso equivocado en las demás se arregla de una vez, sin tocar las otras', () => {
    const mixed = session('2026-06-08', 0, { [PRESS.name]: [[70, 9], [70, 9], [50, 12], [70, 8]] });
    const next = setField(draftOf(mixed), 0, 0, 'kg', '60');
    expect(otherWithKg(next, 0, 0, '70')).toBe(2);
    expect(kgs(setKgEverywhere(next, 0, '70', '60'))).toEqual(['60', '60', '50', '60']);
  });
  it('quitar una serie: las demás no salen como cambiadas', () => {
    const next = removeSetAt(draftOf(wrong), 0, 0);
    expect(next.exercises[0].sets).toHaveLength(2);
    expect(setChanged(next, wrong, 0, 0)).toBe(false);
    expect(isChanged(next, wrong)).toBe(true);
  });
  it('añadir una serie: igual que la última, y el ejercicio ya no cuenta como dejado a medias', () => {
    const cut = { ...wrong, exercises: [{ ...wrong.exercises[0], cut: true }] };
    const next = copyLastSet(draftOf(cut), 0);
    expect(kgs(next)).toEqual(['70', '70', '70', '70']);
    expect(setChanged(next, cut, 0, 3)).toBe(true);
    expect(fixedSession(next).exercises[0]).not.toHaveProperty('cut');
  });
});

describe('lo que se guarda', () => {
  it('conserva lo demás del entreno y no deja marcas ni series a medias', () => {
    let next = setField(draftOf({ ...wrong, pending: true }), 0, 0, 'kg', '60');
    next = setField(next, 0, 1, 'reps', '');
    next = setField(next, 0, 2, 'reps', '0');
    const saved = fixedSession(next);
    expect(saved).toEqual({ ...wrong, exercises: [{ ...wrong.exercises[0], sets: [{ kg: '60', reps: '9', effort: 'hard' }] }, wrong.exercises[1]] });
  });
  it('null si no queda ninguna serie', () => {
    expect(fixedSession(removeExercise(removeExercise(draftOf(wrong), 0), 0))).toBeNull();
  });
  it('quitar un ejercicio deja los demás', () => {
    expect(fixedSession(removeExercise(draftOf(wrong), 0)).exercises.map(e => e.name)).toEqual([CURL.name]);
  });
});

describe('era otro ejercicio', () => {
  const rename = (s, i, picked) => fixedSession(renameExercise(draftOf(s), i, picked, { day: DAY, days: ROUTINE.days })).exercises[i];

  it('se queda con las series y consta en vez de cuál se hizo, como al cambiarlo entrenando', () => {
    expect(rename(wrong, 0, DB)).toMatchObject({ name: DB.name, type: 'compound', insteadOf: PRESS.name, def: { name: DB.name, reps: [8, 10] }, sets: wrong.exercises[0].sets });
  });
  it('si en realidad hizo el de la rutina, se quitan las marcas', () => {
    const swapped = { ...wrong, exercises: [{ ...wrong.exercises[0], name: DB.name, def: DB, insteadOf: PRESS.name }] };
    const back = rename(swapped, 0, PRESS);
    expect(back.name).toBe(PRESS.name);
    expect(back).not.toHaveProperty('def');
    expect(back).not.toHaveProperty('insteadOf');
  });
  it('de uno que no es de la rutina solo cambia el nombre', () => {
    const old = session('2026-06-08', 0, { 'Mi máquina': same(3, 40, 10) });
    expect(rename(old, 0, DB)).toEqual({ ...old.exercises[0], name: DB.name });
  });
  it('sin rutina también se puede', () => {
    expect(renameExercise(draftOf(wrong), 0, DB, {}).exercises[0].name).toBe(DB.name);
  });
});

describe('uno que faltaba', () => {
  const add = (s, picked) => addForgotten(draftOf(s), picked, { day: DAY, days: ROUTINE.days });
  it('sale al final con una serie por rellenar; hasta que se rellena no cuenta', () => {
    const next = add(wrong, DB);
    expect(next.exercises[2]).toMatchObject({ name: DB.name, sets: [{ kg: '', reps: '' }], def: { name: DB.name } });
    expect(isChanged(next, wrong)).toBe(false);
  });
  it('si es de la rutina de ese día, uno más', () => {
    const only = { ...wrong, exercises: [wrong.exercises[0]] };
    expect(add(only, { name: CURL.name, type: 'iso', loadType: 'machine' }).exercises[1]).not.toHaveProperty('def');
  });
});

describe('cómo cambia la próxima vez', () => {
  const opts = { sessions: ALL, day: DAY, phase: 'maintenance', today: '2026-06-10' };
  it('solo los ejercicios a los que les cambia el objetivo', () => {
    const fixed = setKgEverywhere(draftOf(wrong), 0, '70', '60');
    expect(nextChanges(fixed, wrong, opts)).toEqual([{ name: PRESS.name, before: '70 kg × 10 · 9 · 9', after: '60 kg × 10 · 9 · 9' }]);
    expect(nextChanges(draftOf(wrong), wrong, opts)).toEqual([]);
  });
  it('si era otro ejercicio, el de la rutina vuelve a lo de la vez anterior', () => {
    const next = renameExercise(draftOf(wrong), 0, DB, { day: DAY, days: ROUTINE.days });
    expect(nextChanges(next, wrong, opts)).toEqual([{ name: PRESS.name, before: '70 kg × 10 · 9 · 9', after: '60 kg × 9 · 8 · 8' }]);
  });
  it('sin ninguna otra vez, se queda sin objetivo', () => {
    const [c] = nextChanges(removeExercise(draftOf(wrong), 0), wrong, { ...opts, sessions: [wrong] });
    expect(c).toMatchObject({ name: PRESS.name, after: null });
  });
  it('un entreno antiguo no cambia nada', () => {
    expect(nextChanges(setKgEverywhere(draftOf(before), 0, '60', '40'), before, opts)).toEqual([]);
  });
});

describe('borrar el entreno', () => {
  it('cuenta lo que se pierde, de dónde saldrán los pesos y qué día vuelve a tocar', () => {
    expect(deleteInfo(wrong, ALL, ROUTINE.days)).toEqual({ sets: 5, diary: true, previous: '2026-06-01', next: 'Tirón' });
  });
  it('de uno antiguo, solo lo que se pierde', () => {
    expect(deleteInfo(before, ALL, ROUTINE.days)).toEqual({ sets: 6, diary: false, previous: null, next: null });
  });
});
