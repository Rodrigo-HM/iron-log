import { describe, expect, it } from 'vitest';
import { extraLabel, failRest, liveAdvice, liveGoal, restExtra } from '../../src/domain/live';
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

describe('avisos: «Fallo»', () => {
  it('dentro del rango: mismo peso con 1 rep menos', () => {
    expect(after([[60, 10, 'fail']])).toMatchObject({ code: 'D2', kg: 60, reps: 9, drop: false });
  });
  it('en el mínimo o por debajo con un peso dominado: baja un salto', () => {
    expect(after([[60, 8, 'fail']])).toMatchObject({ code: 'D2-baja', kg: 57.5, drop: true });
  });
  it('con un peso recién subido hay margen: solo baja con 2 por debajo', () => {
    expect(after([[60, 7, 'fail']], { history: justRaised }).code).toBe('D2');
    expect(after([[60, 6, 'fail']], { history: justRaised }).code).toBe('D2-baja');
  });
  it('segunda vez con el mismo peso sin llegar al tope: baja', () => {
    expect(after([[60, 9, 'fail'], [60, 9, 'fail']]).code).toBe('D2-baja');
    expect(after([[60, 10, 'fail'], [60, 10, 'fail']]).code).toBe('D2'); // en el tope, el peso está bien
  });
  it('si llevaba más peso que el objetivo, vuelve a él', () => {
    expect(after([[65, 8, 'fail']])).toMatchObject({ code: 'D2-vuelve', kg: 60, drop: false });
  });
  it('máquinas y aislamientos: mismo peso y 1 rep menos, sin animar a fallar en la última', () => {
    const t = after([[20, 12, 'fail'], [20, 11, 'fail']], { ex: { ...CURL, stack: undefined, increment: 1 }, history: [], target: null });
    expect(t.code).toBe('D3');
    expect(t.text).toBe('Mismo peso: 10 reps en la siguiente, parando en Justo.');
  });
  it('un «Al límite» de antes, o del reloj sin actualizar, es un Justo: ni aviso ni bajada', () => {
    expect(after([[60, 9, 'limit']])).toBeNull();
    expect(after([[60, 8, 'limit']])).toBeNull();
    expect(after([[60, 9, 'limit'], [60, 9, 'fail']]).code).toBe('D2'); // un solo fallo
  });
  it('en la última serie prevista no dice nada', () => {
    expect(after([...same(2, 60, 9, 'hard'), [60, 8, 'fail']])).toBeNull();
  });
});

describe('avisos: Regular, Justo y Fácil', () => {
  it('Regular o Justo dentro del rango: nada', () => {
    expect(after([[60, 9, 'good']])).toBeNull();
    expect(after([[60, 9, 'hard']])).toBeNull();
  });
  it('Justo por debajo del mínimo con un peso dominado: baja; en el mínimo, no', () => {
    expect(after([[60, 7, 'hard']])).toMatchObject({ code: 'D9', kg: 57.5, drop: true });
    expect(after([[60, 8, 'hard']])).toBeNull();
  });
  it('no promete reps que no sabe: Justo es 1 o ninguna', () => {
    expect(after([[60, 7, 'hard']]).why).toMatch(/Justo deja 1 o ninguna en reserva/);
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
  it('Fácil en el tope: hasta la última no se pasa del rango, y en la última manda el esfuerzo', () => {
    expect(after([[60, 10, 'easy']]).text).toMatch(/quédate en 10.*En la última/);
    expect(after([[60, 10, 'good'], [60, 10, 'easy']]).text).toMatch(/Es la última.*hasta Justo aunque pases de 10/);
  });
  it('Fácil a una rep del tope: pide el tope, no más', () => {
    expect(after([[60, 9, 'easy']]).text).toBe('Te sobraba: busca 10 reps con el mismo peso.');
    expect(after([[20, 10, 'easy']], { ex: CURL, history: [], target: null }).text).toBe('Te sobraba: busca 1-2 reps más con el mismo peso.');
  });
  it('si bajó por un aviso y le sale Fácil, vuelve al peso de antes', () => {
    expect(after([[60, 7, 'fail'], [57.5, 10, 'easy', { live: true }]], { from: 60 })).toMatchObject({ code: 'D4-vuelve', kg: 60, reps: 8 });
  });
  it('en lastrados nunca sube en directo (no se sabe el peso total)', () => {
    expect(after([[60, 13, 'easy']], { ex: { ...PRESS, name: 'Dominadas lastradas' } }).code).toBe('D5');
  });
  it('sin esfuerzo marcado, con la serie a medias o en top/back-off: nada', () => {
    expect(after([[60, 9]])).toBeNull();
    expect(after([['', '', 'fail']])).toBeNull();
    expect(after([[60, 9, 'fail']], { ex: { ...PRESS, scheme: 'topback' } })).toBeNull();
  });
});

describe('descanso de más tras «Fallo»', () => {
  it('30 s siempre que queden series, baje el peso o no', () => {
    for (const code of ['D2', 'D2-baja', 'D2-vuelve', 'D3', 'D3-baja']) expect(restExtra({ code })).toBe(30);
    for (const code of ['D4', 'D5', 'D8', 'D9']) expect(restExtra({ code })).toBe(0);
    expect(restExtra(null)).toBe(0);
    expect(extraLabel(30)).toBe('+30 s: fallo');
    expect(extraLabel(0)).toBe('');
  });
  it('el reloj sabe cuánto sumar salvo en la última', () => {
    const s = sets(Array(3).fill(EMPTY));
    expect(failRest({ exDef: PRESS, sets: s, si: 0 })).toBe(30);
    expect(failRest({ exDef: PRESS, sets: s, si: 2 })).toBeNull();
  });
});

describe('lo que se pide en la serie siguiente', () => {
  const next = (done, tip = null) => liveGoal({ exDef: PRESS, base: { kg: 60, reps: 9 }, tip, sets: sets([...done, EMPTY]), si: done.length });
  it('según cómo fue la anterior', () => {
    expect(next([[60, 9, 'fail']]).reps).toBe(8);   // como mucho 1 menos
    expect(next([[60, 8, 'hard']]).reps).toBe(8);    // como mucho las mismas
    expect(next([[60, 8, 'limit']]).reps).toBe(8);   // el de antes, igual que Justo
    expect(next([[60, 7, 'good']]).reps).toBe(8);    // como mucho 1 más
    expect(next([[60, 8, 'easy']]).reps).toBe(9);    // al menos 1 más
  });
  it('Fácil no pide más reps que el tope del rango, tampoco en la última', () => {
    expect(next([[60, 9, 'easy']]).reps).toBe(10);
    expect(next([[60, 10, 'easy']]).reps).toBe(10);
    expect(next([[60, 10, 'good'], [60, 10, 'easy']]).reps).toBe(10);
    expect(next([[60, 12, 'easy']]).reps).toBe(10);
  });
  it('si el objetivo del día ya pedía más que el tope, se respeta', () => {
    expect(liveGoal({ exDef: PRESS, base: { kg: 60, reps: 12 }, sets: sets([[60, 11, 'easy'], EMPTY]), si: 1 }).reps).toBe(12);
  });
  it('el peso del aviso manda sobre el del día', () => {
    expect(next([[60, 7, 'fail']], { at: 0, kg: 57.5, reps: 8, drop: true })).toEqual({ kg: 57.5, reps: 8 });
  });
  it('bajada sin saber el salto: el peso lo pone él', () => {
    expect(next([[60, 6, 'fail']], { at: 0, kg: null, reps: 8, drop: true })).toMatchObject({ kg: null, down: true });
  });
  describe('la primera vez con un ejercicio, sin objetivo del día', () => {
    const first = (done, tip = null, over = {}) => liveGoal({ exDef: PRESS, tip, sets: sets([...done, EMPTY]), si: done.length, ...over });
    it('mismo peso y las reps según salió la anterior, sin pasar del tope', () => {
      expect(first([[60, 9, 'hard']])).toEqual({ kg: 60, reps: 9 });
      expect(first([[60, 9, 'easy']])).toEqual({ kg: 60, reps: 10 });
      expect(first([[60, 9, 'fail']])).toEqual({ kg: 60, reps: 8 });
      expect(first([[60, 12, 'hard']])).toEqual({ kg: 60, reps: 10 });
    });
    it('un aviso que solo dice el peso también lleva reps', () => {
      const done = [[60, 11, 'easy']];
      const tip = liveAdvice({ exDef: PRESS, sets: sets([...done, EMPTY, EMPTY]), si: 0 });
      expect(tip.text).toContain('quédate en 10');
      expect(first(done, tip)).toEqual({ kg: 60, reps: 10 });
      expect(first([[60, 12, 'easy']], { at: 0, kg: 62.5 })).toEqual({ kg: 62.5, reps: 8 }); // más peso: desde el mínimo
    });
    it('antes de la primera serie, o si hay una vez anterior que enseñar, nada nuevo', () => {
      expect(first([])).toBeUndefined();
      expect(first([[60, 9, 'hard']], null, { prevReps: '8' })).toBeUndefined();
    });
  });
  it('con los avisos apagados, lo del día sin tocar', () => {
    expect(liveGoal({ exDef: PRESS, base: { kg: 60, reps: 9 }, sets: sets([[60, 5, 'fail'], EMPTY]), si: 1, live: false })).toEqual({ kg: 60, reps: 9 });
  });
});
