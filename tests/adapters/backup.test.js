import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as storage from '../../src/adapters/storage';
import { addMissingSessions, exportAllData, importAllData } from '../../src/adapters/backup';
import { db, resetDb } from '../fakes/supabase';
import { ROUTINE, session } from '../fakes/training';

vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
beforeEach(() => resetDb());

const one = (date = '2026-06-08', over) => session(date, 0, { 'Press inclinado': [[60, 8, 'hard']] }, { durationSeconds: 1800, ...over });
const rows = () => db.tables.sessions;
const dates = () => rows().map(r => r.date).sort();
const FULL = one('2026-06-08', { isDeload: true, checkin: { sueno: 'bien' } });
const strip = ({ id, ...s }) => s;

async function account() {
  await storage.saveSession(FULL);
  await storage.saveSession(one('2026-06-10'));
  await storage.setActiveRoutine(await storage.saveRoutine({ name: ROUTINE.name, days: ROUTINE.days }));
  await storage.saveSettings({ bodyWeight: 70, height: 170, phase: 'cut', weeklyGoal: 5, profile: { weights: [{ date: '2026-01-01', kg: 70 }] } });
  return exportAllData();
}

describe('copia entera', () => {
  it('en una cuenta vacía deja lo mismo: diario, duración, descarga, rutina activa y ajustes', async () => {
    const copy = await account();
    resetDb();
    await importAllData(copy);
    const back = await exportAllData();
    expect(back.sessions.map(strip)).toEqual(copy.sessions.map(strip));
    expect(back.routines.map(strip)).toEqual(copy.routines.map(strip));
    expect(back.settings).toEqual(copy.settings);
    expect(back.sessions[1]).toMatchObject({ date: '2026-06-08', isDeload: true, durationSeconds: 1800, checkin: { sueno: 'bien' } });
  });
  it('quita lo que no está en la copia, también lo que esperaba en el móvil', async () => {
    const copy = await account();
    await storage.saveSession(one('2026-06-15'));
    await storage.saveRoutine({ name: 'Otra', days: [] });
    storage.queuePendingSession(one('2026-06-16'));
    await importAllData(copy);
    expect(dates()).toEqual(['2026-06-08', '2026-06-10']);
    expect(db.tables.routines.map(r => [r.name, r.is_active])).toEqual([[ROUTINE.name, true]]);
    expect(storage.loadPendingSessions()).toEqual([]);
  });
  it.each([['sessions', 'insert'], ['routines', 'insert'], ['settings', 'upsert']])('si falla al guardar (%s), no se ha borrado nada', async (table, action) => {
    const copy = await account();
    copy.sessions.push(one('2026-06-20'));
    copy.sessions = copy.sessions.filter(s => s.date !== '2026-06-10');
    storage.queuePendingSession(one('2026-06-16'));
    db.fail = (t, a) => t === table && a === action;
    await expect(importAllData(copy)).rejects.toThrow();
    expect(dates()).toEqual(expect.arrayContaining(['2026-06-08', '2026-06-10']));
    expect(db.tables.routines.length).toBeGreaterThan(0);
    expect(storage.loadPendingSessions()).toHaveLength(1);
    db.fail = null;
    await importAllData(copy); // y se puede repetir
    expect(dates()).toEqual(['2026-06-08', '2026-06-20']);
    expect(db.tables.routines).toHaveLength(1);
  });
  it('un archivo que no es una copia no toca nada', async () => {
    await storage.saveSession(one());
    await expect(importAllData({})).rejects.toThrow(/Formato inválido/);
    expect(rows()).toHaveLength(1);
  });
  it('una copia grande se sube por partes', async () => {
    const many = Array.from({ length: 230 }, (_, i) => one(new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10)));
    const sizes = [];
    db.fail = (t, a, p) => { if (t === 'sessions' && a === 'insert') sizes.push(p.length); return false; };
    await importAllData({ sessions: many });
    expect(sizes).toEqual([100, 100, 30]);
    expect(rows()).toHaveLength(230);
  });
});

describe('añadir (archivo del entrenador)', () => {
  it('sustituye esas fechas sin perder su diario, y la rutina queda activa', async () => {
    await account();
    const res = await importAllData({ mode: 'merge', routines: [{ name: 'Nueva', days: ROUTINE.days, isActive: true }], sessions: [session('2026-06-08', 0, { 'Press inclinado': [[65, 8]] })] });
    expect(res).toEqual({ sessions: 1, routines: 1 });
    expect(dates()).toEqual(['2026-06-08', '2026-06-10']);
    expect(rows().find(r => r.date === '2026-06-08')).toMatchObject({ checkin: { sueno: 'bien' }, exercises: [{ sets: [{ kg: '65' }] }] });
    expect(db.tables.routines.map(r => [r.name, r.is_active])).toEqual([[ROUTINE.name, false], ['Nueva', true]]);
  });
  it('una rutina con el mismo nombre se actualiza', async () => {
    await account();
    await importAllData({ mode: 'merge', routines: [{ name: ROUTINE.name, days: [ROUTINE.days[0]] }] });
    expect(db.tables.routines.map(r => r.days.length)).toEqual([1]);
  });
});

describe('JEFIT', () => {
  it('añade solo los que faltan', async () => {
    await storage.saveSession(one());
    expect(await addMissingSessions([one(), one('2026-06-09')])).toBe(1);
    expect(dates()).toEqual(['2026-06-08', '2026-06-09']);
  });
  it('sin red lo dice, no «0 importadas»', async () => {
    db.fail = (t, a) => a === 'insert';
    await expect(addMissingSessions([one()])).rejects.toThrow();
  });
});

describe('borrar todos los entrenos', () => {
  it('también los que esperaban en el móvil: no vuelven al tener red', async () => {
    await storage.saveSession(one());
    storage.queuePendingSession(one('2026-06-16'));
    storage.addDiaryTodo({ date: '2026-06-08', workoutId: 0 });
    await storage.clearAllSessions();
    await storage.flushPendingSessions();
    expect(await storage.getAllSessions()).toEqual([]);
    expect(storage.loadDiaryTodos()).toEqual([]);
  });
  it('si falla, no se pierde lo del móvil', async () => {
    storage.queuePendingSession(one());
    db.offline = true;
    await expect(storage.clearAllSessions()).rejects.toThrow();
    expect(storage.loadPendingSessions()).toHaveLength(1);
  });
});
