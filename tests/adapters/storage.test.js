import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as storage from '../../src/adapters/storage';
import { db, resetDb } from '../fakes/supabase';
import { ROUTINE, session } from '../fakes/training';

vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
beforeEach(() => resetDb());

const one = (over) => session('2026-06-08', 0, { 'Press inclinado': [[60, 8, 'hard']] }, { durationSeconds: 1800, ...over });
const rows = () => db.tables.sessions;

describe('guardar entrenos', () => {
  it('lo que se guarda es lo que se lee', async () => {
    await storage.saveSession(one({ isDeload: true }));
    const [s] = await storage.getAllSessions();
    expect(s).toMatchObject({ date: '2026-06-08', workoutId: 0, durationSeconds: 1800, isDeload: true });
    expect(s.exercises[0].sets[0]).toMatchObject({ kg: '60', reps: '8', effort: 'hard' });
  });
  it('guardar dos veces el mismo día no lo duplica', async () => {
    await storage.saveSession(one());
    await storage.saveSession(one({ durationSeconds: 60 }));
    expect(rows()).toHaveLength(1);
    expect(rows()[0].duration_seconds).toBe(60);
  });
  it('sin red se queda en el móvil, se ve igual y se sube solo después', async () => {
    db.offline = true;
    storage.queuePendingSession(one());
    expect(await storage.flushPendingSessions()).toBe(1);
    expect(storage.withPendingSessions([])).toMatchObject([{ date: '2026-06-08', pending: true }]);
    db.offline = false;
    expect(await storage.flushPendingSessions()).toBe(0);
    expect(storage.loadPendingSessions()).toEqual([]);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).not.toHaveProperty('pending');
  });
  it('la versión del móvil manda sobre la del servidor mientras no se suba', () => {
    storage.queuePendingSession(one({ durationSeconds: 5 }));
    const merged = storage.withPendingSessions([one(), session('2026-06-10', 1, {})]);
    expect(merged.map(s => [s.date, s.durationSeconds])).toEqual([['2026-06-10', undefined], ['2026-06-08', 5]]);
  });
});

describe('diario', () => {
  const answers = { sueno: 'bien' };
  it('se guarda en su sesión y deja de estar pendiente', async () => {
    await storage.saveSession(one());
    storage.addDiaryTodo({ date: '2026-06-08', workoutId: 0 });
    expect(await storage.saveDiary('2026-06-08', 0, answers)).toBe(true);
    expect(rows()[0].checkin).toEqual(answers);
    expect(storage.loadDiaryTodos()).toEqual([]);
  });
  it('sin red no se pierde: se sube luego con la sesión', async () => {
    db.offline = true;
    storage.queuePendingSession(one());
    expect(await storage.saveDiary('2026-06-08', 0, answers)).toBe(false);
    db.offline = false;
    await storage.flushPendingSessions();
    expect(await storage.flushPendingCheckins()).toBe(0);
    expect(rows()[0].checkin).toEqual(answers);
  });
});

describe('entreno en curso', () => {
  it('sobrevive a cerrar la app y se borra al terminar', () => {
    expect(storage.loadActiveSession()).toBeNull();
    storage.saveActiveSession({ dayIndex: 1, session: one(), elapsed: 60 });
    expect(storage.loadActiveSession()).toMatchObject({ dayIndex: 1, elapsed: 60 });
    storage.clearActiveSession();
    expect(storage.loadActiveSession()).toBeNull();
  });
  it('si lo guardado está roto, como si no hubiera nada', () => {
    localStorage.setItem('iron_log_active_session', '{roto');
    localStorage.setItem('iron_log_pending_sessions', '{roto');
    expect(storage.loadActiveSession()).toBeNull();
    expect(storage.loadPendingSessions()).toEqual([]);
  });
});

describe('rutinas y ajustes', () => {
  it('solo hay una rutina activa', async () => {
    const a = await storage.saveRoutine({ name: 'A', days: [] }), b = await storage.saveRoutine({ name: 'B', days: [] });
    await storage.setActiveRoutine(a);
    await storage.setActiveRoutine(b);
    expect((await storage.getAllRoutines()).map(r => [r.name, r.isActive])).toEqual([['A', false], ['B', true]]);
  });
  it('ajuste sin guardar: el de por defecto; guardar uno no toca los demás', async () => {
    expect(await storage.getSettings()).toEqual(storage.DEFAULT_SETTINGS);
    await storage.saveSettings({ phase: 'cut', height: 170 });
    await storage.saveSettings({ weeklyGoal: 5 });
    expect(await storage.getSettings()).toEqual({ ...storage.DEFAULT_SETTINGS, phase: 'cut', height: 170, weeklyGoal: 5 });
    expect(db.tables.settings).toHaveLength(1);
  });
  it('pesos, marcas y objetivos van a la cuenta', async () => {
    const profile = { weights: [{ date: '2026-06-01', kg: 70 }], weightGoal: 72, marks: [{ name: 'Press inclinado', goal: 80 }] };
    await storage.saveSettings({ profile });
    expect((await storage.getSettings()).profile).toEqual(profile);
  });
});

describe('corregir y borrar un entreno de otro día', () => {
  it('uno que ya está en la nube se corrige por su número, aunque ese día haya dos', async () => {
    resetDb({ sessions: [
      { date: '2026-06-08', workout_id: null, exercises: [], checkin: null },
      { date: '2026-06-08', workout_id: null, exercises: [], checkin: { sueno: 'mal' } },
    ] });
    const [, second] = await storage.readSessions();
    storage.queuePendingSession({ ...second, exercises: one().exercises });
    expect(storage.withPendingSessions(await storage.readSessions())).toHaveLength(2);
    expect(await storage.flushPendingSessions()).toBe(0);
    expect(rows().map(r => r.exercises.length)).toEqual([0, 1]);
    expect(rows()[1].checkin).toEqual({ sueno: 'mal' });
  });
  it('borrar se lleva el entreno, y lo que esperaba en el móvil no lo devuelve', async () => {
    await storage.saveSession(one());
    await storage.saveSession(session('2026-06-10', 1, { Curl: [[20, 10, 'hard']] }));
    const target = (await storage.readSessions()).find(s => s.date === '2026-06-08');
    storage.addDiaryTodo({ date: '2026-06-08', workoutId: 0 });
    db.offline = true;
    storage.queuePendingSession({ ...target, durationSeconds: 5 });
    await expect(storage.deleteSession(target)).rejects.toThrow();
    expect(storage.loadPendingSessions()).toHaveLength(1); // sin red no se pierde nada
    db.offline = false;
    await storage.deleteSession(target);
    expect(rows().map(r => r.date)).toEqual(['2026-06-10']);
    expect([storage.loadPendingSessions(), storage.loadDiaryTodos()]).toEqual([[], []]);
    await storage.flushPendingSessions();
    expect(rows()).toHaveLength(1);
  });
  it('uno que aún no se había subido también se borra', async () => {
    storage.queuePendingSession(one());
    await storage.deleteSession(storage.loadPendingSessions()[0]);
    expect([rows(), storage.loadPendingSessions()]).toEqual([[], []]);
  });
});
