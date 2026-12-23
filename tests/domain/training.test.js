import { describe, expect, it } from 'vitest';
import { needsWarmup, pendingWarmup, warmupSets, warmupText } from '../../src/domain/warmup';
import { muscleOf, restWarnings, shortRest } from '../../src/domain/recovery';
import { deloadKg, deloadSetCount, deloadTarget, deloadWeek } from '../../src/domain/deload';
import { kgMover, lastSetup } from '../../src/domain/machine';
import { CURL, isoDaysAgo, past, PRESS, same, session, sets, SQUAT } from '../fakes/training';

const kgs = (list) => list.map(s => `${s.kg}x${s.reps}`).join(' ');

describe('aproximación', () => {
  it('55 % × 4 y 75 % × 3; desde 100 kg, una más al principio', () => {
    expect(kgs(warmupSets(PRESS, [], 60))).toBe('35x4 45x3');
    expect(kgs(warmupSets(SQUAT, [], 100))).toBe('40x5 55x4 75x3');
  });
  it('dominadas: una serie sin lastre', () => {
    expect(warmupSets({ name: 'Dominadas lastradas' }, [], 10)).toEqual([{ kg: 0, reps: 4 }]);
  });
  it('sin peso no propone nada', () => {
    expect(warmupSets(PRESS, [], 0)).toEqual([]);
    expect(warmupSets(PRESS, [], '')).toEqual([]);
  });
  it('en una línea', () => {
    expect(warmupText([{ kg: 32.5, reps: 4 }, { kg: 0, reps: 4 }])).toBe('Aproxima: 32,5×4 · 4 sin lastre');
    expect(warmupText([])).toBe('');
  });
  it('solo en el primer ejercicio grande de cada músculo, antes de empezarlo', () => {
    const ex = (name, type = 'compound', done = false) => ({ name, type, sets: sets([done ? [60, 8] : ['', '']]) });
    const day = [ex('Press inclinado'), ex('Fondos'), ex('Curl polea', 'iso'), ex('Remo con barra')];
    expect(day.map((_, i) => needsWarmup(day, i))).toEqual([true, false, false, true]);
    expect(needsWarmup([ex('Press inclinado', 'compound', true)], 0)).toBe(false);
  });
  it('marcada como hecha, deja de salir', () => {
    const day = [{ name: 'Press inclinado', type: 'compound', sets: sets([['', '']]) }];
    expect(pendingWarmup(day, 0, PRESS, [], { sets: [{ kg: 60 }] })).toHaveLength(2);
    expect(pendingWarmup([{ ...day[0], warmupDone: true }], 0, PRESS, [], { sets: [{ kg: 60 }] })).toEqual([]);
  });
});

describe('poco descanso de un músculo', () => {
  const week = (n) => session(isoDaysAgo(7 * n, Date.parse('2026-06-15')), 0, { 'Press inclinado': same(3, 60, 8) });
  const usual = [1, 2, 3, 4, 5, 6].map(week);
  it('avisa con 3 días o menos y 2 menos de lo habitual', () => {
    const now = [session('2026-06-13', 3, { 'Press banca': same(3, 80, 8) }), ...usual];
    expect(shortRest(now, { date: '2026-06-15', dayIndex: 0, muscle: 'pecho' })).toEqual({ days: 2, usual: 7 });
    expect(restWarnings(now, { date: '2026-06-15', dayIndex: 0, exercises: [PRESS, { ...PRESS, name: 'Fondos' }] })).toHaveLength(1);
  });
  it('no avisa con el descanso de siempre ni sin historial suficiente', () => {
    expect(shortRest(usual, { date: '2026-06-15', dayIndex: 0, muscle: 'pecho' })).toBeNull();
    expect(shortRest(usual.slice(0, 3), { date: '2026-06-10', dayIndex: 0, muscle: 'pecho' })).toBeNull();
  });
  it('sabe de qué músculo es cada ejercicio', () => {
    expect(['Hack squat', 'Curl femoral', 'Curl polea', 'Jalón al pecho', 'Yoga'].map(muscleOf)).toEqual(['cuádriceps', 'femoral', 'bíceps', 'espalda', null]);
  });
});

describe('semana de descarga', () => {
  const msg = (over) => ({ kind: 'proposal', proposal_ref: 'descarga-2026-06-15', status: 'accepted', responded_at: '2026-06-14T10:00:00Z', ...over });
  it('7 días desde la fecha propuesta, o desde que la acepta si es más tarde', () => {
    expect(deloadWeek([msg()], '2026-06-21')).toEqual({ from: '2026-06-15', to: '2026-06-21' });
    expect(deloadWeek([msg()], '2026-06-22')).toBeNull();
    expect(deloadWeek([msg({ responded_at: '2026-06-17T10:00:00Z' })], '2026-06-16')).toBeNull();
    expect(deloadWeek([msg({ responded_at: '2026-06-17T10:00:00Z' })], '2026-06-23')).toEqual({ from: '2026-06-17', to: '2026-06-23' });
  });
  it('sin aceptar, rechazada u otra propuesta: no hay', () => {
    expect(deloadWeek([msg({ status: 'pending' }), msg({ status: 'rejected' }), msg({ proposal_ref: 'otra-2026-06-15' })], '2026-06-16')).toBeNull();
    expect(deloadWeek(undefined, '2026-06-16')).toBeNull();
  });
  it('mitad de series', () => {
    expect([4, 3, 1].map(n => deloadSetCount(n, 'compound'))).toEqual([2, 2, 1]);
    expect([4, 3, 1].map(n => deloadSetCount(n, 'iso'))).toEqual([2, 1, 1]);
  });
  it('90 % redondeado abajo a un peso que se pueda poner', () => {
    expect(deloadKg(PRESS, [], 60)).toBe(52.5);
    expect(deloadKg({ ...SQUAT, increment: 5 }, [], 100)).toBe(90);
    expect(deloadKg({ name: 'Dominadas lastradas', loadType: 'bar' }, [], 10, 80)).toBe(0);
  });
  it('objetivo del día', () => {
    const t = deloadTarget(PRESS, [past('2026-06-08', [[60, 9], [60, 8], [60, 8]])], { dayIndex: 0 });
    expect(t).toMatchObject({ deload: true, text: 'Descarga: 52,5 kg × 8 · 8' });
    expect(deloadTarget(PRESS, [])).toBeNull();
  });
});

describe('máquina de cada ejercicio', () => {
  it('deslizar mueve el peso de salto en salto, sin bajar de 0', () => {
    const move = kgMover(PRESS, []);
    expect([move(60, 1), move(60, -2), move(2.5, -3)]).toEqual([62.5, 55, 0]);
  });
  it('en pilas en libras cae en pesos que existen', () => {
    const move = kgMover(CURL, []);
    expect([move(9, 0), move(9, 1), move(9, 2)]).toEqual([9, 11.3, 13.6]);
  });
  it('los ajustes son los últimos que guardó, en cualquier día', () => {
    const s = (date, setup) => ({ date, exercises: [{ name: 'Press', setup }] });
    expect(lastSetup([s('2026-06-01', 'asiento 3'), s('2026-06-08', 'asiento 4'), s('2026-05-01', 'asiento 2')], 'Press')).toBe('asiento 4');
    expect(lastSetup([], 'Press')).toBe('');
  });
});
