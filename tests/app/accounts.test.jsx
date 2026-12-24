import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../../src/App';
import { addDiaryTodo, queuePendingSession, saveActiveSession } from '../../src/adapters/storage';
import { db, enter, OTHER, resetDb, USER } from '../fakes/supabase';
import { phone, resetPhone } from '../fakes/capacitor';
import { ROUTINE, session } from '../fakes/training';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const WAITING = session('2026-06-10', 0, { 'Press inclinado': [[62.5, 8, 'hard']] });
const of = (user) => db.tables.sessions.filter(s => s.user_id === user.id).map(s => s.date).sort();
const button = (name) => screen.getByRole('button', { name });
const toast = (text) => waitFor(() => expect(document.querySelector('.toast').textContent).toMatch(text));
const stored = () => Object.values({ ...localStorage }).join('\n');

beforeEach(() => {
  resetPhone();
  resetDb({
    routines: [{ name: 'Rutina de la primera', days: ROUTINE.days.map(d => ({ ...d, name: `${d.name} de la primera` })), is_active: true, created_at: '1' }],
    sessions: [{ date: '2026-06-08', workout_id: 0, exercises: session('2026-06-08', 0, { 'Press inclinado': [[60, 8, 'hard']] }).exercises }],
    settings: [{ phase: 'cut', body_weight: 80, weekly_goal: 3 }],
    coach_messages: [{ kind: 'info', title: 'Mensaje de la primera', body: 'x', created_at: '2026-06-08', read_at: null }],
  });
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] }));
  vi.stubGlobal('confirm', vi.fn(() => true));
  window.scrollTo = () => {};
  return () => vi.unstubAllGlobals();
});

/** Abre la app y, con todo leído, va a Ajustes. */
async function settings() {
  render(<App />);
  await screen.findByText('Pierna de la primera'); // lo que toca hoy, en Inicio
  await screen.findByText('Mensaje de la primera');
  fireEvent.click(button('Perfil'));
  await screen.findByRole('button', { name: 'Apuntar peso' });
  fireEvent.click(button('Ajustes'));
}
const leave = async () => { await act(async () => { fireEvent.click(button('Cerrar sesión')); }); };
const loginScreen = () => screen.findByRole('button', { name: 'Entrar' });
/** Las subidas de entrenos fallan (sin cobertura), pero la cuenta responde. */
const noUploads = (on) => { db.fail = on ? (name, action) => name === 'sessions' && action !== 'select' : null; };

describe('cerrar sesión', () => {
  it('no deja en el móvil nada de esa cuenta', async () => {
    await settings();
    await waitFor(() => expect(phone.menu).toBeTruthy(), { timeout: 3000 }); // el menú del reloj
    await leave();
    await loginScreen();
    expect(confirm).not.toHaveBeenCalled();
    expect(stored()).not.toMatch(/primera|Press inclinado/);
    await waitFor(() => expect(phone.menu).toBeNull());
  });

  it('la siguiente persona empieza de cero', async () => {
    await settings();
    await leave();
    await loginScreen();
    await act(async () => enter(OTHER));
    await screen.findByText(/No hay ninguna rutina activa/);
    expect(document.body.textContent).not.toMatch(/primera/);
    fireEvent.click(button('Perfil'));
    expect((await screen.findByText('entrenos en 12 meses')).parentElement.textContent).toMatch(/^0 /);
  });

  it('un entreno sin subir se sube antes de salir', async () => {
    await settings();
    queuePendingSession(WAITING);
    await leave();
    await loginScreen();
    expect(confirm).not.toHaveBeenCalled();
    expect(of(USER)).toEqual(['2026-06-08', '2026-06-10']);
  });

  it('si no se puede subir, avisa; espera en el móvil y solo se sube a su cuenta', async () => {
    await settings();
    queuePendingSession(WAITING);
    noUploads(true);
    await leave();
    await loginScreen();
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/sin subir/));
    noUploads(false);
    await act(async () => enter(OTHER));
    await screen.findByText(/No hay ninguna rutina activa/);
    await act(async () => { window.dispatchEvent(new Event('online')); });
    expect(of(OTHER)).toEqual([]);
    await act(async () => enter(null));
    await act(async () => enter(USER));
    await waitFor(() => expect(of(USER)).toEqual(['2026-06-08', '2026-06-10']));
    expect(of(OTHER)).toEqual([]);
  });

  it('con un entreno a medias también avisa, y al volver sigue donde estaba', async () => {
    await settings();
    saveActiveSession({ dayIndex: 0, session: { exercises: WAITING.exercises }, elapsed: 60 });
    await leave();
    await loginScreen();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('iron_log_active_session')).toBeNull();
    await act(async () => enter(USER));
    await screen.findByText('Pierna de la primera'); // lo que toca hoy, en Inicio
    expect(JSON.parse(localStorage.getItem('iron_log_active_session')).session.exercises[0].sets[0].kg).toBe('62.5');
  });

  it('si dices que no, sigues dentro y no se pierde nada', async () => {
    await settings();
    queuePendingSession(WAITING);
    noUploads(true);
    confirm.mockReturnValue(false);
    await leave();
    expect(button('Cerrar sesión')).toBeTruthy();
    expect(db.user).toBe(USER);
    expect(JSON.parse(localStorage.getItem('iron_log_pending_sessions'))).toHaveLength(1);
  });

  it('sin red no se puede cerrar: lo dice y no borra nada', async () => {
    await settings();
    db.offline = true;
    await leave();
    await toast(/Sin conexión/);
    expect(button('Cerrar sesión')).toBeTruthy();
    expect(stored()).toMatch(/Rutina de la primera/);
  });
});

describe('cambia la cuenta sin haber cerrado sesión', () => {
  it('no se mezclan: lo de la primera espera a que vuelva', async () => {
    noUploads(true);
    await settings();
    queuePendingSession(WAITING);
    addDiaryTodo({ date: '2026-06-10', workoutId: 0, dayName: 'Día de la primera', mainExercise: 'Press inclinado' });
    await act(async () => enter(OTHER));
    noUploads(false);
    fireEvent.click(await screen.findByRole('button', { name: 'Inicio' }));
    await screen.findByText(/No hay ninguna rutina activa/);
    await act(async () => { window.dispatchEvent(new Event('online')); });
    expect(of(OTHER)).toEqual([]);
    expect(document.body.textContent).not.toMatch(/primera/);
    await act(async () => enter(USER));
    await waitFor(() => expect(of(USER)).toEqual(['2026-06-08', '2026-06-10']));
  });
});

it('en un móvil que ya tenía la app, lo que esperaba se sube igual', async () => {
  queuePendingSession(WAITING); // guardado por una versión anterior, sin cuenta apuntada
  render(<App />);
  await waitFor(() => expect(of(USER)).toEqual(['2026-06-08', '2026-06-10']));
});

it('una cuenta nueva empieza sin peso, no con uno inventado', async () => {
  resetDb();
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Perfil' }));
  await screen.findByText('Tu peso');
  expect(document.querySelector('.weight-now').textContent).toBe('Sin apuntarApuntar peso');
  // Cambiar otro ajuste no guarda ningún peso.
  fireEvent.click(button('Ajustes'));
  fireEvent.click(button(/^Fase/));
  fireEvent.click(screen.getByRole('radio', { name: /Definición/ }));
  await waitFor(() => expect(db.tables.settings[0]).toMatchObject({ phase: 'cut' }));
  expect(db.tables.settings[0]).not.toHaveProperty('body_weight');
  fireEvent.click(screen.getByRole('button', { name: /^(Listo|Cerrar)$/ }));
  // Al apuntarlo, ya sale.
  fireEvent.click(button('Volver al perfil'));
  fireEvent.click(button('Apuntar peso'));
  fireEvent.click(button('Listo'));
  await waitFor(() => expect(db.tables.settings[0].body_weight).toBeGreaterThan(0));
  expect(document.querySelector('.weight-now').textContent).toMatch(/kg hoy/);
});
