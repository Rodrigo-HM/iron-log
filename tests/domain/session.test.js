import { describe, expect, it } from 'vitest';
import * as S from '../../src/domain/session';
import { buildEmptySession } from '../../src/domain/watchBrain';
import { CURL, past, PRESS, same, session } from '../fakes/training';

const DAY = { name: 'Empuje', exercises: [PRESS, CURL] };
const fresh = () => buildEmptySession(DAY, 0);
const done = (s, si, kg, reps) => S.setField(S.setField(s, 0, si, 'kg', kg), 0, si, 'reps', reps);

describe('cambios en el entreno en curso', () => {
  it('ninguno toca el entreno original', () => {
    const s = Object.freeze(fresh()), before = JSON.stringify(s);
    S.setField(s, 0, 0, 'kg', '60'); S.setNote(s, 0, 'x'); S.setSetup(s, 0, 'x'); S.markWarmup(s, 0);
    S.addSet(s, 0); S.removeSet(s, 0); S.markWatchSet(s, { ex: 0, set: 0, kg: 60, reps: 8 });
    expect(JSON.stringify(s)).toBe(before);
  });
  it('nota vacía se quita; ajuste fijo vacío se guarda (borra el de otros días)', () => {
    expect(S.setNote(S.setNote(fresh(), 0, 'x'), 0, '').exercises[0]).not.toHaveProperty('note');
    expect(S.setSetup(fresh(), 0, '').exercises[0].setup).toBe('');
  });
  it('siempre queda al menos una serie', () => {
    let s = fresh();
    for (let i = 0; i < 5; i++) s = S.removeSet(s, 0);
    expect(s.exercises[0].sets).toHaveLength(1);
    expect(S.addSet(s, 0).exercises[0].sets[1]).toEqual({ kg: '', reps: '', effort: null });
  });
  it('la serie quitada vuelve a su ejercicio aunque haya cambiado de sitio; si ya no está, nada', () => {
    const s = done(fresh(), 2, '60', '9'), set = s.exercises[0].sets[2];
    const moved = S.removeSet(s, 0);
    moved.exercises.reverse();
    expect(S.putSetBack(moved, PRESS.name, set).exercises[1].sets[2]).toEqual(set);
    expect(S.putSetBack(moved, 'Otro', set)).toBe(moved);
  });
  it('cuánto queda: lo saltado no cuenta', () => {
    const s = done(fresh(), 0, '60', '9');
    expect(S.unfinished(s)).toEqual([{ name: PRESS.name, done: 1, total: 3 }, { name: CURL.name, done: 0, total: 3 }]);
    s.exercises[1] = { ...s.exercises[1], skipped: s.exercises[1].sets, sets: [] };
    expect(S.setsProgress(s)).toEqual([{ name: PRESS.name, done: 1, total: 3 }]);
  });
  it('serie del reloj: se apunta como texto; si no existe, null', () => {
    expect(S.markWatchSet(fresh(), { ex: 1, set: 2, kg: 20, reps: 12, effort: 'hard' }).exercises[1].sets[2]).toEqual({ kg: '20', reps: '12', effort: 'hard' });
    expect(S.markWatchSet(fresh(), { ex: 1, set: 9 })).toBeNull();
    expect(S.markWatchSet(fresh(), { ex: 7, set: 0 })).toBeNull();
  });
  it('cambiar entre descarga y normal conserva notas y ajustes', () => {
    const s = S.setSetup(S.setNote(fresh(), 0, 'ojo'), 1, 'asiento 3');
    const next = S.withDeload(s, DAY, 0, true);
    expect(next.isDeload).toBe(true);
    expect([next.exercises[0].note, next.exercises[1].setup]).toEqual(['ojo', 'asiento 3']);
  });
});

describe('descanso de una serie marcada en el reloj', () => {
  const now = 1000000;
  const a = (over) => ({ rest: 180, endAt: now + 170000, ...over });
  it('el del reloj, tal cual', () => {
    expect(S.watchRest(a(), 0, now)).toEqual({ rest: 180, endAt: now + 170000, extra: 0 });
  });
  it('si el reloj ya ha sumado los 30 s, no se suman otra vez', () => {
    expect(S.watchRest(a({ rest: 210, extra: 30 }), 30, now)).toEqual({ rest: 210, endAt: now + 170000, extra: 30 });
  });
  it('si no los ha sumado, se suman aquí', () => {
    expect(S.watchRest(a(), 30, now)).toEqual({ rest: 210, endAt: now + 200000, extra: 30 });
  });
  it('un descanso ya acabado no se reabre', () => {
    expect(S.watchRest(a({ endAt: now + 4000 }), 30, now)).toEqual({ rest: 180, endAt: now + 4000, extra: 0 });
  });
  it('sin descanso (superserie)', () => {
    expect(S.watchRest({ rest: 0 }, 30, now)).toEqual({ rest: 1, endAt: undefined, extra: 0 });
  });
});

describe('resumen al terminar', () => {
  const before = [session('2026-06-01', 0, { 'Press inclinado': same(3, 60, 9) })];
  const sum = (list, sessions = before) => S.sessionSummary(list.reduce((s, [kg, reps], i) => done(s, i, kg, reps), fresh()), 600, sessions, DAY.exercises);
  it('nada hecho: null', () => expect(sum([])).toBeNull());
  it('series, reps y kilos', () => {
    expect(sum([['60', '8'], ['57.5', '8']])).toMatchObject({ totalSets: 2, totalReps: 16, totalVolume: 940, durationSeconds: 600, prs: [] });
  });
  it('los récords, con la regla de record.js: uno por ejercicio', () => {
    const three = ['2026-06-01', '2026-05-25', '2026-05-18'].map(d => session(d, 0, { 'Press inclinado': same(3, 60, 9) }));
    expect(sum([['62.5', '8'], ['60', '10']], three).prs).toMatchObject([{ name: 'Press inclinado', kg: 62.5, reps: 8 }]);
    expect(sum([['60', '9']], three).prs).toEqual([]);
    expect(sum([['62.5', '8']]).prs).toEqual([]); // un solo entreno antes
  });
  it('en un entreno de descarga no hay récords', () => {
    const three = ['2026-06-01', '2026-05-25', '2026-05-18'].map(d => session(d, 0, { 'Press inclinado': same(3, 60, 9) }));
    const s = { ...done(fresh(), 0, '62.5', '8'), isDeload: true };
    expect(S.sessionSummary(s, 600, three, DAY.exercises).prs).toEqual([]);
  });
});

describe('textos', () => {
  it('lo de la última vez, agrupado por peso', () => {
    expect(S.lastSummary(past('2026-06-01', [[62.5, 8], [62.5, 7], [60, 9]]))).toBe('62,5 × 8 · 7 + 60 × 9');
    expect(S.lastSummary(null)).toBe('');
  });
  it('«Ahora te quedan» solo si ha cambiado', () => {
    const target = { sets: same(3, 60, 9).map(() => ({ kg: 60, reps: 9 })) };
    const s = done(fresh(), 0, '60', '8').exercises[0];
    expect(S.adjustedSummary(s, target, () => ({ kg: 60, reps: 9 }))).toBe('');
    expect(S.adjustedSummary(s, target, () => ({ kg: 57.5, reps: 8 }))).toBe('57,5 kg × 8 · 8');
    expect(S.adjustedSummary(fresh().exercises[0], target, () => ({ kg: 57.5, reps: 8 }))).toBe('');
  });
  it('notificación del descanso: aproximación, objetivo o la última vez', () => {
    const ex = done(fresh(), 0, '60', '8').exercises[0];
    const last = past('2026-06-01', same(3, 62.5, 7));
    const goal = () => ({ kg: 60, reps: 9 });
    expect(S.nextSetInfo(ex, last, goal)).toEqual({ exercise: 'Press inclinado', setText: 'Serie 2 de 3', lastText: 'Objetivo: 60 kg × 9' });
    expect(S.nextSetInfo(ex, last, () => null).lastText).toBe('Última vez: 62,5 kg × 7');
    expect(S.nextSetInfo(ex, last, goal, 30).setText).toMatch(/30.* · Serie 2 de 3/);
    const warm = [{ kg: 40, reps: 8 }];
    expect(S.nextSetInfo(ex, last, goal, 0, warm).lastText).not.toContain('Objetivo');
    expect(S.nextSetInfo({ ...ex, warmupDone: true }, last, goal, 0, warm).lastText).toContain('Objetivo');
    expect(S.nextSetBody(S.nextSetInfo(ex, last, () => null))).toBe('Siguiente: Press inclinado · serie 2 de 3 · la última vez 62,5 kg × 7');
    expect(S.nextSetBody(null)).toBe('');
  });
});

describe('volver al entreno', () => {
  const T = 1_800_000_000_000;
  it('el tiempo que se ha estado en otra pantalla también cuenta', () => {
    expect(S.resumedElapsed({ elapsed: 600, savedAt: T - 90_000 }, T)).toBe(690);
  });
  it('sin saber cuándo se salió, o con el reloj del móvil cambiado, se queda como estaba', () => {
    expect(S.resumedElapsed({ elapsed: 600 }, T)).toBe(600);
    expect(S.resumedElapsed({ elapsed: 600, savedAt: T + 5000 }, T)).toBe(600);
    expect(S.resumedElapsed({}, T)).toBe(0);
  });
});

describe('descanso de un ejercicio, escrito', () => {
  it('minutos justos, con segundos o solo segundos', () => {
    expect([180, 135, 150, 90, 45].map(S.restLabel)).toEqual(['3min', '2:15', '2:30', '1:30', '45s']);
  });
});

describe('dar por bueno lo propuesto', () => {
  const empty = { kg: '', reps: '', effort: null };
  it('manda el objetivo de hoy; sin él, lo de la última vez', () => {
    expect(S.proposedSet({ kg: 62.5, reps: 8 }, { kg: '60', reps: '10' })).toEqual({ kg: 62.5, reps: 8 });
    expect(S.proposedSet(null, { kg: '60', reps: '10' })).toEqual({ kg: '60', reps: '10' });
  });
  it('rellena solo lo que falta', () => {
    expect(S.acceptProposed(empty, { kg: 62.5, reps: 8 })).toEqual({ kg: '62.5', reps: '8' });
    expect(S.acceptProposed({ ...empty, kg: '65' }, { kg: 62.5, reps: 8 })).toEqual({ reps: '8' });
    expect(S.acceptProposed({ ...empty, kg: '0' }, { kg: 5, reps: 8 })).toEqual({ reps: '8' }); // sin lastre también es un peso
  });
  it('no inventa nada si no hay propuesta o el objetivo solo dice «sube peso»', () => {
    expect(S.acceptProposed(empty, S.proposedSet(null, undefined))).toEqual({});
    expect(S.acceptProposed(empty, S.proposedSet({ kg: null, reps: 8 }, { kg: '60', reps: '10' }))).toEqual({ reps: '8' });
  });
});
