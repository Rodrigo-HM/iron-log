import { describe, expect, it } from 'vitest';
import { aims, dayCases, deloadCase, liveCases, plateCase, RANGE, stallCase, warmupCase } from '../../src/domain/rules-examples';
import { STALL } from '../../src/domain/target';

// Los dibujos de «Cómo decide la app los pesos» salen de pasar cada caso por las
// reglas. Si una regla cambia, falla aquí: hay que repasar el texto de su dibujo.
describe('ejemplos de las reglas', () => {
  const [lo, hi] = RANGE;
  const day = dayCases();
  const live = liveCases();

  it('lo normal: mismo peso y una rep más en una serie', () => {
    expect(day.normal.after).toEqual({ kg: 60, reps: [9, 9, 8] });
  });
  it('todas al tope: sube y empieza por el mínimo', () => {
    expect(day.top.before.reps.every(r => r === hi)).toBe(true);
    expect(day.top.after).toEqual({ kg: 62.5, reps: [lo, lo, lo] });
  });
  it('al tope pero fallando: repite igual', () => {
    expect(day.failed.before.fail).toBe(1);
    expect(day.failed.after).toEqual({ kg: 60, reps: [hi, hi, hi] });
  });
  it('alguna bajo el mínimo: reparte con el mismo peso', () => {
    expect(day.under.before.reps.some(r => r < lo)).toBe(true);
    expect(day.under.after).toEqual({ kg: 60, reps: [8, 8, 8] });
  });
  it('subió y no llega: vuelve al peso de antes', () => {
    expect(day.back.after.kg).toBeLessThan(day.back.before.kg);
  });
  it('4 sesiones parado: avisa justo entonces, sin cambiar el peso', () => {
    const s = stallCase();
    expect(s.totals.slice(-STALL).every(t => t === s.totals.at(-STALL - 1))).toBe(true);
    expect(s).toMatchObject({ warns: true, before: false, sameKg: true });
  });

  it('tras cada serie: sube, igual o baja según el esfuerzo', () => {
    expect(live.easy.next).toEqual({ kg: 60, reps: 10 });
    expect(live.over.next.kg).toBe(62.5);
    expect(live.good.next).toEqual({ kg: 60, reps: live.good.reps + 1 }); // el objetivo del día pedía 10
    expect(live.hard.next).toEqual({ kg: 60, reps: live.hard.reps });
    expect(live.short.next).toEqual({ kg: 55, reps: lo });
    expect(live.fail.next).toEqual({ kg: 60, reps: live.fail.reps - 1 });
    expect(live.failLow.next).toEqual({ kg: 57.5, reps: lo });
    expect(Object.entries(live).filter(([, c]) => c.rest > 0).map(([k]) => k)).toEqual(['fail', 'failLow']);
  });
  it('día flojo: 2 reps menos en la primera, mismo peso y sin récord', () => {
    expect(live.weak).toMatchObject({ last: 10, reps: 8, code: 'D8', next: { kg: 60 } });
  });
  it('lo que se busca: Justo en la última y nunca Fallo; con peso libre, más margen antes', () => {
    expect(aims()).toEqual({ free: [['good'], ['good', 'hard'], ['hard']], machine: [['good', 'hard'], ['hard'], ['hard']] });
  });

  it('placas: el siguiente peso es un kilo entero', () => {
    const { from, to } = plateCase();
    expect(Number.isInteger(to)).toBe(true);
    expect(to).toBeGreaterThan(from);
  });
  it('aproximación en porcentaje, de menos a más', () => {
    expect(warmupCase()).toEqual([{ pct: 40, reps: 5 }, { pct: 55, reps: 4 }, { pct: 75, reps: 3 }]);
  });
  it('descarga: menos series y menos peso', () => {
    const { before, after } = deloadCase();
    expect(after.reps.length).toBeLessThan(before.reps.length);
    expect(after.kg).toBeLessThan(before.kg);
  });
});
