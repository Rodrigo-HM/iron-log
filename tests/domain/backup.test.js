import { describe, expect, it } from 'vitest';
import { importQuestion, planSessions, readBackup } from '../../src/domain/backup';
import { session } from '../fakes/training';

const press = (date, kg, over) => session(date, 0, { 'Press inclinado': [[kg, 8]] }, over);
const saved = (s, id) => ({ id, durationSeconds: null, isDeload: false, checkin: null, ...s });
const dates = (list) => list.map(s => s.date);

describe('qué archivo vale', () => {
  it('una copia entera o una para añadir', () => {
    expect(readBackup({ sessions: [press('2026-06-08', 60)] })).toMatchObject({ merge: false, routines: [], settings: {} });
    expect(readBackup({ mode: 'merge', routines: [{ name: 'A', days: [] }] })).toMatchObject({ merge: true, sessions: [] });
  });
  it.each([
    ['nada', null], ['otra cosa', {}], ['entrenos que no son una lista', { sessions: 'x' }],
    ['un entreno sin fecha', { sessions: [{ exercises: [] }] }],
    ['un entreno sin ejercicios', { sessions: [{ date: '2026-06-08' }] }],
    ['una rutina sin días', { sessions: [], routines: [{ name: 'A' }] }],
    ['una copia vacía', { sessions: [], routines: [] }],
  ])('no vale: %s', (_, data) => expect(() => readBackup(data)).toThrow(/Formato inválido/));
});

describe('la pregunta antes de importar dice qué se va a perder', () => {
  const have = { sessions: 40, routines: 2 };
  it('copia entera', () => {
    const b = readBackup({ exportedAt: '2026-06-09T10:00:00Z', sessions: [press('2026-06-08', 60)], routines: [{ name: 'A', days: [] }] });
    expect(importQuestion(b, have)).toBe('Esta copia es del 9/6/2026: 1 entreno y 1 rutina. SUSTITUIRÁ todo lo que tienes ahora (40 entrenos y 2 rutinas). ¿Continuar?');
  });
  it('copia sin rutinas: las tuyas se quedan', () => {
    const b = readBackup({ sessions: [press('2026-06-08', 60)] });
    expect(importQuestion(b, have)).toBe('Esta copia tiene 1 entreno. SUSTITUIRÁ todos los entrenos que tienes ahora (40 entrenos). ¿Continuar?');
  });
  it('añadir', () => {
    const b = readBackup({ mode: 'merge', routines: [{ name: 'A', days: [], isActive: true }], sessions: [press('2026-06-08', 60)] });
    expect(importQuestion(b, have)).toBe('Se añadirá la rutina "A" (quedará activa) y 1 entreno; los de esas fechas se sustituyen. Lo demás no se toca. ¿Continuar?');
  });
});

describe('qué se añade, se cambia y se borra', () => {
  const now = [saved(press('2026-06-08', 60), 'a'), saved(press('2026-06-10', 60), 'b'), saved(session('2026-06-10', 1, {}), 'c')];
  const file = [press('2026-06-10', 70), press('2026-06-12', 60)];
  const plan = (mode) => {
    const p = planSessions(now, file, mode);
    return { add: dates(p.add), change: p.change.map(c => c.id), remove: p.remove };
  };
  it('copia entera: queda solo lo de la copia', () => expect(plan('all')).toEqual({ add: ['2026-06-12'], change: ['b'], remove: ['a', 'c'] }));
  it('añadir: se sustituyen solo esas fechas', () => expect(plan('dates')).toEqual({ add: ['2026-06-12'], change: ['b'], remove: ['c'] }));
  it('JEFIT: solo lo que falta', () => expect(plan('missing')).toEqual({ add: ['2026-06-12'], change: [], remove: [] }));
  it('lo que ya está igual no se toca', () => expect(planSessions(now, now, 'all')).toEqual({ add: [], change: [], remove: [] }));
  it('un archivo sin diario no borra el que había', () => {
    const p = planSessions([saved(press('2026-06-08', 60, { checkin: { sueno: 'bien' } }), 'a')], [press('2026-06-08', 60)], 'dates');
    expect(p).toEqual({ add: [], change: [], remove: [] });
  });
  it('dos entrenos sueltos el mismo día no se pisan', () => {
    const loose = [session('2026-06-08', null, { A: [[1, 1]] }), session('2026-06-08', null, { B: [[1, 1]] })];
    expect(planSessions([], loose, 'missing').add).toHaveLength(2);
    expect(planSessions(loose.map((s, i) => saved(s, `x${i}`)), loose, 'all')).toEqual({ add: [], change: [], remove: [] });
  });
});
