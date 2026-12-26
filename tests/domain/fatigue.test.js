// Los casos de scripts/auditoria/descarga/9_casos.py (repo entrenador): 5 días, 25 ejercicios
// inventados, 12 semanas estables y lo que se cambie. Reglas: reglas-entrenador.md §5.
import { describe, expect, it } from 'vitest';
import { fatigue, fatigueWeeks, routineSince } from '../../src/domain/fatigue';
import { ROUTINE, same, session } from '../fakes/training';

const day = (w, d = 0) => new Date(Date.UTC(2026, 0, 5 + 7 * w + d)).toISOString().slice(0, 10);
function weeks(f, { n = 12, days = () => 5, deload = [], changes = [], goal = 5 } = {}) {
  const points = [], dates = [];
  for (let w = 0; w < n; w++) for (let d = 0; d < days(w); d++) {
    dates.push(day(w, d));
    if (deload.includes(w)) continue;
    for (let k = 0; k < 5; k++) {
      const [score, load, reps] = f(w, d * 5 + k);
      points.push({ date: day(w, d), key: `e${d}${k}`, score, load, reps, main: k === 0 });
    }
  }
  return fatigueWeeks(points, dates, day(n), { changes, goal });
}
const colors = (r) => r.map(x => x.color);
const drop = (from, to, { pct = 8, part = 1 } = {}) => (w, i) => {
  const low = w >= from && w < to && i < 25 * part;
  return [low ? 100 - pct : 100, 80, low ? 8 : 10];
};
const flat = () => [100, 80, 10];

describe('semáforo de descarga', () => {
  it('estable: verde, menos las dos primeras semanas', () => {
    expect(colors(weeks(flat))).toEqual([...Array(2).fill('sin datos'), ...Array(10).fill('verde')]);
  });
  it('una semana mala es ámbar; dos seguidas, rojo, y no se acostumbra a la caída', () => {
    expect(colors(weeks(drop(8, 9))).slice(8)).toEqual(['ámbar', 'verde', 'verde', 'verde']);
    expect(colors(weeks(drop(8, 12))).slice(8)).toEqual(['ámbar', 'rojo', 'rojo', 'rojo']);
  });
  it('después de descargar: verde si se recupera, rojo si no', () => {
    expect(colors(weeks(drop(8, 10), { deload: [10] })).slice(8)).toEqual(['ámbar', 'rojo', 'sin datos', 'verde']);
    expect(colors(weeks(drop(8, 13), { n: 13, deload: [10] })).slice(8)).toEqual(['ámbar', 'rojo', 'sin datos', 'rojo', 'rojo']);
  });
  it('si baja 1 de cada 5 ejercicios, verde', () => {
    expect(colors(weeks(drop(8, 12, { part: 0.2 }))).slice(8, 10)).toEqual(['verde', 'verde']);
  });
  it('si viene de semanas cortas, primero retomar; corta es menos de la mitad de lo suyo', () => {
    expect(weeks(drop(8, 12), { days: w => (w === 7 ? 2 : 5) })[9]).toMatchObject({ color: 'rojo', short: true });
    expect(weeks(drop(8, 12))[9].short).toBe(false);
    expect(weeks(drop(8, 12), { days: () => 2, goal: 2 })[9]).toMatchObject({ color: 'rojo', short: false });
  });
  it('mismas reps con menos peso en la mitad o más: puede que lo decidiera', () => {
    const chosen = (w) => (w >= 8 ? [91, 72.8, 10] : flat());
    expect(weeks(chosen)[8].chosen).toBe(true);
    expect(colors(weeks(chosen, { changes: [day(8)] })).slice(8)).toEqual(['sin datos', 'sin datos', 'verde', 'verde']);
  });
  it('al cambiar de rutina o de máquinas, empieza de cero', () => {
    expect(colors(weeks(drop(8, 12), { changes: [day(9)] })).slice(8)).toEqual(['ámbar', 'sin datos', 'sin datos', 'verde']);
    expect(colors(weeks(w => (w >= 8 ? [50, 40, 10] : flat())))).not.toContain('rojo');
  });
  it('a la vuelta de vacaciones no juzga la primera semana; ni con un solo día', () => {
    const back = colors(weeks(drop(9, 10), { days: w => ([7, 8].includes(w) ? 0 : 5) }));
    expect(back.slice(9, 11)).toEqual(['sin datos', 'verde']);
    expect(weeks(drop(8, 12), { days: w => (w === 9 ? 1 : 5) })[9].color).toBe('sin datos');
  });
});

describe('desde los entrenos', () => {
  const list = ['A', 'B', 'C', 'D'];
  const routine = { days: [0, 1].map(d => ({ name: `Día ${d}`, exercises: list.map(x => ({ name: `${x}${d}`, type: 'compound', sets: 3, reps: [8, 10] })) })) };
  const make = (w, d, reps, extra) => session(day(w, d * 2), d, Object.fromEntries(list.map(x => [`${x}${d}`, same(3, 60, reps)])), extra);
  const train = (reps, n = 8) => Array.from({ length: n }, (_, w) => [0, 1].map(d => make(w, d, reps(w)))).flat();

  it('da el color de la última semana completa y qué ejercicios bajan', () => {
    const r = fatigue(train(w => (w >= 6 ? 6 : 10)), routine, { today: day(8, 2), goal: 2 });
    expect(r).toMatchObject({ color: 'rojo', compared: 8 });
    expect(r.down).toHaveLength(8);
    expect(r.sustained).toEqual([]); // dos sesiones por debajo: aún no son tres
  });
  it('los entrenos de descarga no cuentan; sin entrenos, null', () => {
    const last = [make(7, 0, 4, { isDeload: true }), make(7, 1, 4, { isDeload: true })];
    expect(fatigue([...train(() => 10, 7), ...last], routine, { today: day(8), goal: 2 }).color).toBe('sin datos');
    expect(fatigue([], routine, { today: day(8), goal: 2 })).toBeNull();
  });
  it('desde cuándo hace esta rutina: desde el primer entreno que ya se parece', () => {
    expect(routineSince([session('2026-01-05', 0, { Otro: [[1, 1]], 'Otro más': [[1, 1]] }), session('2026-01-12', 0, { 'Press inclinado': [[60, 9]], 'Curl polea': [[20, 9]] })], ROUTINE)).toBe('2026-01-12');
    expect(routineSince([session('2026-01-12', 0, { 'Press inclinado': [[60, 9]] })], ROUTINE)).toBeNull();
  });
});
