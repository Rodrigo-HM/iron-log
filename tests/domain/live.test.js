import { describe, expect, it } from 'vitest';
import { extraLabel, limitRest, liveAdvice, liveGoal, restExtra } from '../../src/domain/live';
import { limitOkOnLast, targetRpe } from '../../src/domain/effort';
import { CURL, past, PRESS, same, sets } from '../fakes/training';

const TODAY = '2026-06-15';
const mastered = [past('2026-06-08', same(3, 60, 9, 'hard')), past('2026-06-01', same(3, 60, 8, 'hard'))];
const justRaised = [past('2026-06-08', same(3, 57.5, 10))];
const goal = { sets: [{ kg: 60, reps: 10 }, { kg: 60, reps: 9 }, { kg: 60, reps: 9 }] };
const EMPTY = ['', ''];

/** Aviso tras la última serie hecha de `done` (3 series previstas). */
const after = (done, { ex = PRESS, history = mastered, target = goal, ...rest } = {}) => liveAdvice({
  exDef: ex, sets: sets([...done, ...Array(Math.max(0, 3 - done.length)).fill(EMPTY)]), si: done.length - 1,
  target, history, dayIndex: 0, today: TODAY, ...rest,
});

describe('esfuerzo objetivo', () => {
  it('el de la rutina; si falta, 8-9 en grandes y 9-10 en aislamientos', () => {
    expect(targetRpe({ targetRpe: [8] })).toEqual([8, 8]);
    expect(targetRpe({ type: 'compound' })).toEqual([8, 9]);
    expect(targetRpe({ type: 'iso' })).toEqual([9, 10]);
    expect(limitOkOnLast({ type: 'iso' })).toBe(true);
    expect(limitOkOnLast(PRESS)).toBe(false);
  });
});

describe('avisos: «Al límite»', () => {
  it('dentro del rango: mismo peso con 1 rep menos', () => {
    expect(after([[60, 10, 'limit']])).toMatchObject({ code: 'D2', kg: 60, reps: 9, drop: false });
  });
  it('en el mínimo o por debajo con un peso dominado: baja un salto', () => {
    expect(after([[60, 8, 'limit']])).toMatchObject({ code: 'D2-baja', kg: 57.5, drop: true });
  });
  it('con un peso recién subido hay margen: solo baja con 2 por debajo', () => {
    expect(after([[60, 7, 'limit']], { history: justRaised }).code).toBe('D2');
    expect(after([[60, 6, 'limit']], { history: justRaised }).code).toBe('D2-baja');
  });
  it('segunda vez con el mismo peso sin llegar al tope: baja', () => {
    expect(after([[60, 9, 'limit'], [60, 9, 'limit']]).code).toBe('D2-baja');
    expect(after([[60, 10, 'limit'], [60, 10, 'limit']]).code).toBe('D2'); // en el tope, el peso está bien
  });
  it('si llevaba más peso que el objetivo, vuelve a él', () => {
    expect(after([[65, 8, 'limit']])).toMatchObject({ code: 'D2-vuelve', kg: 60, drop: false });
  });
  it('objetivo @9-10: en la última, Al límite vale', () => {
    const t = after([[20, 12, 'limit'], [20, 11, 'limit']], { ex: { ...CURL, stack: undefined, increment: 1 }, history: [], target: null });
    expect(t.code).toBe('D3');
    expect(t.text).toMatch(/Es la última: Al límite también vale/);
  });
  it('en la última serie prevista no dice nada', () => {
    expect(after([...same(2, 60, 9, 'hard'), [60, 8, 'limit']])).toBeNull();
  });
});

describe('avisos: Regular, Justo y Fácil', () => {
  it('Regular o Justo dentro del rango: nada', () => {
    expect(after([[60, 9, 'good']])).toBeNull();
    expect(after([[60, 9, 'hard']])).toBeNull();
  });
  it('muy por debajo del mínimo: baja', () => {
    expect(after([[60, 6, 'good']])).toMatchObject({ code: 'D9', drop: true });
  });
  it('primera serie 2 reps peor que la última vez: día flojo, sin cambiar el peso', () => {
    expect(after([[60, 8, 'hard']], { history: [past('2026-06-08', same(3, 60, 10, 'good'))] })).toMatchObject({ code: 'D8', kg: null });
  });
  it('Fácil: sube si se pasa 2 del tope, apura en el tope y pide más dentro del rango', () => {
    expect(after([[60, 12, 'easy']])).toMatchObject({ code: 'D4', kg: 62.5 });
    expect(after([[60, 10, 'easy']])).toMatchObject({ code: 'D5', kg: 60 });
    expect(after([[60, 9, 'easy']])).toMatchObject({ code: 'D6', kg: 60 });
  });
  it('si bajó por un aviso y le sale Fácil, vuelve al peso de antes', () => {
    expect(after([[60, 7, 'limit'], [57.5, 10, 'easy', { live: true }]], { from: 60 })).toMatchObject({ code: 'D4-vuelve', kg: 60, reps: 8 });
  });
  it('en lastrados nunca sube en directo (no se sabe el peso total)', () => {
    expect(after([[60, 13, 'easy']], { ex: { ...PRESS, name: 'Dominadas lastradas' } }).code).toBe('D5');
  });
  it('sin esfuerzo marcado, con la serie a medias o en top/back-off: nada', () => {
    expect(after([[60, 9]])).toBeNull();
    expect(after([['', '', 'limit']])).toBeNull();
    expect(after([[60, 9, 'limit']], { ex: { ...PRESS, scheme: 'topback' } })).toBeNull();
  });
});

describe('descanso de más tras «Al límite»', () => {
  it('30 s siempre que queden series, baje el peso o no', () => {
    for (const code of ['D2', 'D2-baja', 'D2-vuelve', 'D3', 'D3-baja']) expect(restExtra({ code })).toBe(30);
    for (const code of ['D4', 'D5', 'D8', 'D9']) expect(restExtra({ code })).toBe(0);
    expect(restExtra(null)).toBe(0);
    expect(extraLabel(30)).toBe('+30 s: al límite');
    expect(extraLabel(0)).toBe('');
  });
  it('el reloj sabe cuánto sumar salvo en la última', () => {
    const s = sets(Array(3).fill(EMPTY));
    expect(limitRest({ exDef: PRESS, sets: s, si: 0, kg: 60 })).toEqual({ sec: 30, kg: '60', minReps: 0 });
    expect(limitRest({ exDef: PRESS, sets: s, si: 2, kg: 60 })).toBeNull();
  });
});

describe('lo que se pide en la serie siguiente', () => {
  const next = (done, tip = null) => liveGoal({ exDef: PRESS, base: { kg: 60, reps: 9 }, tip, sets: sets([...done, EMPTY]), si: done.length });
  it('según cómo fue la anterior', () => {
    expect(next([[60, 9, 'limit']]).reps).toBe(8);   // como mucho 1 menos
    expect(next([[60, 8, 'hard']]).reps).toBe(8);    // como mucho las mismas
    expect(next([[60, 7, 'good']]).reps).toBe(8);    // como mucho 1 más
    expect(next([[60, 10, 'easy']]).reps).toBe(11);  // al menos 1 más
  });
  it('el peso del aviso manda sobre el del día', () => {
    expect(next([[60, 7, 'limit']], { at: 0, kg: 57.5, reps: 8, drop: true })).toEqual({ kg: 57.5, reps: 8 });
  });
  it('bajada sin saber el salto: el peso lo pone él', () => {
    expect(next([[60, 6, 'limit']], { at: 0, kg: null, reps: 8, drop: true })).toMatchObject({ kg: null, down: true });
  });
  it('con los avisos apagados, lo del día sin tocar', () => {
    expect(liveGoal({ exDef: PRESS, base: { kg: 60, reps: 9 }, sets: sets([[60, 5, 'limit'], EMPTY]), si: 1, live: false })).toEqual({ kg: 60, reps: 9 });
  });
});
