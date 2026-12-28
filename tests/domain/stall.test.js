// Aviso de atasco (repo entrenador: conocimiento/reglas-entrenador.md §2b, «Parado con el mismo peso»).
import { describe, expect, it } from 'vitest';
import { computeTarget } from '../../src/domain/target';
import { mondayReport } from '../../src/domain/monday';
import { past, PRESS, ROUTINE, session } from '../fakes/training';

const TODAY = '2026-06-15';
const DAY = 86400000;
const week = (n) => new Date(Date.parse('2026-06-08') - n * 7 * DAY).toISOString().slice(0, 10);
/** Una sesión por semana, de la más antigua a la última: [reps, extra?, esfuerzos?, kg?]. */
const weeks = (list) => list.map(([reps, extra = {}, effort = [], kg = 60], i) =>
  past(week(list.length - 1 - i), reps.map((r, k) => [kg, r, effort[k] ?? null]), extra)).reverse();
const target = (list, opts = {}, ex = PRESS) => computeTarget(ex, weeks(list), { today: TODAY, dayIndex: 0, phase: 'cut', ...opts });
const best = [[9, 9, 9]], same = [[9, 9, 8]];
const flat = (n, extra, effort) => [best, ...Array(n).fill([[9, 9, 8], extra, effort])];
const HEAD = /^Llevas (\d+) sesiones sin pasar de 9 · 9 · 9\. /;

describe('aviso de atasco: cuándo sale', () => {
  it('a las 4 sesiones con el mismo peso sin superar su mejor total; a las 3, no', () => {
    expect(target(flat(3)).reason).not.toMatch(HEAD);
    expect(target(flat(4)).reason).toMatch(/^Llevas 4 /);
    expect(target(flat(5)).reason).toMatch(/^Llevas 5 /);
  });
  it('no cambia el objetivo', () => {
    expect(target(flat(4)).text).toBe('Hoy: 60 kg × 9 · 9 · 9');
    expect(target(flat(4)).sets).toEqual(target(flat(3)).sets);
  });
  it('igualar su mejor total no lo quita; superarlo o cambiar de peso, sí', () => {
    expect(target([...flat(4), best]).reason).toMatch(/^Llevas 5 /);
    expect(target([...flat(4), [[10, 9, 9]]]).reason).not.toMatch(/^Llevas/);
    expect(target([...flat(4), [[8, 8, 8], {}, [], 62.5]]).reason).not.toMatch(/^Llevas/);
  });
  it('con el tope en todas no sale: ya toca subir', () => {
    expect(target([[[10, 10, 10]], ...Array(5).fill([[10, 10, 10]])]).text).toMatch(/^Sube a 62,5 kg/);
  });
  it('un mal día o una sesión con series de menos no cuentan en contra', () => {
    expect(target([...flat(3), [[9, 8, 8], { checkin: { sueno: 'mal' } }]]).reason).not.toMatch(HEAD);
    expect(target([...flat(3), [[9, 8, 8], { checkin: { energia: 'baja' } }]]).reason).not.toMatch(HEAD);
    expect(target([...flat(3), [[9, 9]]]).reason).not.toMatch(HEAD);
    expect(target([...flat(3), [[9, 8, 8], { checkin: { sueno: 'mal' } }], same]).reason).toMatch(/^Llevas 4 /);
  });
  it('pero si en un mal día mejora, sí cuenta', () => {
    expect(target([...flat(4), [[10, 9, 9], { checkin: { sueno: 'mal' } }], same]).reason).not.toMatch(/^Llevas/);
  });
  it('una semana saltada entre medias no la esconde', () => {
    const list = weeks(flat(4)).map((h, i) => (i < 1 ? h : { ...h, date: new Date(Date.parse(h.date) - 7 * DAY).toISOString().slice(0, 10) }));
    expect(computeTarget(PRESS, list, { today: TODAY, dayIndex: 0, phase: 'cut' }).reason).toMatch(/^Llevas 4 /);
  });
  it('tras cambiarle el rango se empieza a contar de nuevo', () => {
    expect(target(flat(4), {}, { ...PRESS, fresh: week(2) }).reason).not.toMatch(HEAD);
  });
});

describe('aviso de atasco: qué dice', () => {
  const says = (list, opts) => target(list, opts).reason.replace(HEAD, '');
  const bad = { checkin: { sueno: 'mal' } };
  it('sin causa clara: en definición, mantener vale; y se mira en el informe semanal', () => {
    expect(says(flat(4))).toBe('En definición, mantenerlo ya es buen resultado: sigue igual y lo vemos en el informe semanal.');
    expect(says(flat(4), { phase: 'bulk' })).toBe('Sigue igual y lo vemos en el informe semanal.');
  });
  it('mal sueño o poca energía en 2 de las 3 últimas: es eso', () => {
    const tired = 'En 2 de las 3 últimas dormiste mal o ibas sin energía: es eso, no cambies nada.';
    expect(says([...flat(4), [[9, 8, 8], bad], [[9, 8, 8], { checkin: { energia: 'baja' } }]])).toBe(tired);
    expect(says([...flat(4), [[9, 8, 8], bad]])).not.toBe(tired);
    expect(says([...flat(4, {}, ['fail', 'fail', 'fail']), [[9, 8, 8], bad], [[9, 8, 8], bad]])).toBe(tired); // va antes que el esfuerzo
  });
  it('acaba por debajo de su esfuerzo objetivo las 2 últimas: apura', () => {
    const push = 'Las 2 últimas veces acabaste con reps de sobra: apura la última serie.';
    expect(says(flat(4, {}, ['easy', 'easy', 'easy']))).toBe(push);
    expect(says(flat(4, {}, ['good', 'good', 'good']))).toBe(push); // la última, hasta Justo
    expect(says(flat(4, {}, ['good', 'good', 'hard']))).not.toBe(push);
    expect(target(flat(4, {}, ['good', 'good', 'good']), {}, { ...PRESS, targetRpe: [8] }).reason).not.toContain(push); // con @8, Regular es lo que toca
  });
  it('fallar antes de la última en 2 de las 3 últimas: guarda una en la primera', () => {
    const save = 'En 2 de las 3 últimas fallaste antes de la última: para una rep antes.';
    expect(says([...flat(4), [[9, 9, 8], {}, ['fail', 'hard', 'hard']], [[9, 9, 8], {}, ['hard', 'fail', 'hard']]])).toBe(save);
    expect(says(flat(4, {}, ['hard', 'hard', 'fail']))).not.toMatch(/fallaste/);
    expect(says(flat(4, {}, ['fail', 'hard', 'hard']))).toMatch(/^En 3 de las 3 últimas fallaste/);
  });
  it('si alguna serie quedó bajo el mínimo, sigue diciendo por qué pide menos en la primera', () => {
    expect(says([best, ...Array(4).fill([[10, 7, 7]])])).toBe('2 reps menos que la última vez en la 1.ª: guarda fuerzas para llegar a 8 en todas.');
  });
});

describe('el informe semanal sin entrenador lo recoge', () => {
  const sessions = weeks(flat(4)).map(h => session(h.date, 0, { [PRESS.name]: h.sets.map(s => [s.kg, s.reps]) }));
  const body = (phase, list = sessions) => mondayReport({ sessions: list, routine: ROUTINE, today: TODAY, goal: 3, phase, answers: [] }).body;
  it('en definición: lo nombra y dice que mantener vale', () => {
    expect(body('cut')).toContain('- Press inclinado: 4 sesiones o más sin mejorar con el mismo peso. En definición, mantenerlo ya es buen resultado: no cambies nada.');
    expect(body('cut', sessions.slice(0, -1))).not.toMatch(/sin mejorar con el mismo peso/);
  });
  it('fuera de definición ya tiene su propuesta: no se repite', () => {
    expect(body('bulk')).not.toMatch(/sin mejorar con el mismo peso/);
  });
});
