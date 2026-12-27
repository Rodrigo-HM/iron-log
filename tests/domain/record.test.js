import { describe, expect, it } from 'vitest';
import { bestRecord, recordText, setRecord } from '../../src/domain/record';
import { CURL, past, PRESS, same, sets } from '../fakes/training';

// Datos inventados. El press va de 8 a 10 reps. El historial, del más reciente al más antiguo.
const days = (...lists) => lists.map((list, i) => past(`2026-09-${20 - i}`, list));
const BEFORE = days(same(3, 60, 9), same(3, 60, 8), same(3, 57.5, 10));
const at = (today, si = today.length - 1, { def = PRESS, history = BEFORE } = {}) => setRecord({ def, name: def.name, history, sets: sets(today), si });
const say = (...args) => { const r = at(...args); return r && recordText(r); };

describe('récord de una serie', () => {
  it('más reps que nunca con ese peso, o un peso nuevo', () => {
    expect(at([[60, 10]])).toMatchObject({ kg: 60, reps: 10 });
    expect(say([[60, 10]])).toBe('tu mejor con 60 kg eran 9 reps');
    expect(say([[62.5, 8]])).toBe('primera vez con 62,5 kg');
  });
  it('igualar no es récord, ni hacer más reps con menos peso del que ya se movió con esas reps', () => {
    expect(at([[60, 9]])).toBeNull();
    expect(at([[57.5, 10]])).toBeNull();
    expect(at([[55, 10]])).toBeNull();
  });
  it('si esas reps solo faltaban con ese peso o más, no parece que antes hiciera más', () => {
    expect(say([[58.5, 10]])).toBe('primeras 10 reps con 58,5 kg');
  });
  it('fuera del rango no cuenta: ni un peso nuevo con pocas reps', () => {
    expect(at([[70, 5]])).toBeNull();
    const top = { ...PRESS, scheme: 'topback', topReps: [4, 6], backReps: [6, 8] };
    const today = [[65, 5, null, { isTopSet: true }], [61, 5, null, { isBackOff: true }]];
    expect(at(today, 0, { def: top })).toMatchObject({ kg: 65 });
    expect(at(today, 1, { def: top })).toBeNull();
  });
  it('cuentan las series de hoy de antes: repetirla no es otro récord, mejorarla sí', () => {
    expect(at([[60, 10], [60, 10]])).toBeNull();
    expect(say([[60, 10], [60, 11]])).toBe('tu mejor con 60 kg eran 10 reps');
  });
  it('hacen falta 3 entrenos antes, y la serie entera', () => {
    expect(at([[60, 10]], 0, { history: BEFORE.slice(0, 2) })).toBeNull();
    expect(at([[60, '']])).toBeNull();
    expect(at([['', '']])).toBeNull();
    expect(at([[60, 10]], 1)).toBeNull(); // la serie se ha quitado
  });
  it('en una máquina cuenta desde que se usa la de ahora; con peso libre, todo', () => {
    const other = days(same(3, 30, 10), same(3, 30, 10), same(3, 30, 10), same(3, 60, 12));
    expect(say([[32.5, 10]], 0, { def: CURL, history: other })).toBe('más que nunca en esta máquina');
    expect(at([[32.5, 10]], 0, { history: other })).toBeNull();
  });
  it('un salto enorme es otra máquina o un número mal puesto', () => {
    expect(at([[600, 9]])).toBeNull();
    expect(at([[80, 9]])).toBeNull();
  });
  it('en lastrados, el salto se mira con el cuerpo: de 10 a 15 kg es normal', () => {
    const def = { ...PRESS, name: 'Fondos lastrados' };
    expect(say([[15, 8]], 0, { def, history: days(same(3, 10, 9), same(3, 10, 9), same(3, 10, 8)) })).toBe('primera vez con 15 kg');
  });
  it('sin peso, solo las reps', () => {
    const def = { name: 'Crunch', reps: [10, 20] };
    expect(say([[0, 16]], 0, { def, history: days(same(3, 0, 15), same(3, 0, 1), same(3, 0, 12)) })).toBe('tu mejor eran 15 reps');
  });
  it('el mejor del día: el de más peso y, a igual peso, el de más reps', () => {
    const best = (list) => bestRecord({ def: PRESS, name: PRESS.name, history: BEFORE, sets: sets(list) });
    expect(best([[60, 10], [60, 11], [57.5, 9]])).toMatchObject({ kg: 60, reps: 11 });
    expect(best([[60, 10], [62.5, 8]])).toMatchObject({ kg: 62.5, reps: 8 });
    expect(best([[60, 9]])).toBeNull();
  });
});
