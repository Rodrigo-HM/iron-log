import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../../src/App';
import { ask } from '../../src/components/ask';
import { addDiaryTodo, queuePendingSession, saveActiveSession } from '../../src/adapters/storage';
import { db, enter, OTHER, resetDb, USER } from '../fakes/supabase';
import { phone, resetPhone } from '../fakes/capacitor';
import { ROUTINE, session } from '../fakes/training';

vi.mock('../../src/components/ask', () => ({ ask: vi.fn(async () => true) }));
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
  ask.mockReset();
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
    expect(ask).not.toHaveBeenCalled();
    expect(stored()).not.toMatch(/primera|Press inclinado/);
    await waitFor(() => expect(phone.menu).toBeNull());
  });

  it('la siguiente persona empieza de cero', async () => {
    await settings();
    await leave();
    await loginScreen();
    await act(async () => enter(OTHER));
    await screen.findByText('¿Con qué rutina empiezas?');
    expect(document.body.textContent).not.toMatch(/primera/);
    fireEvent.click(button('Perfil'));
    expect((await screen.findByText('entrenos en 12 meses')).parentElement.textContent).toMatch(/^0 /);
  });

  it('un entreno sin subir se sube antes de salir', async () => {
    await settings();
    queuePendingSession(WAITING);
    await leave();
    await loginScreen();
    expect(ask).not.toHaveBeenCalled();
    expect(of(USER)).toEqual(['2026-06-08', '2026-06-10']);
  });

  it('si no se puede subir, avisa; espera en el móvil y solo se sube a su cuenta', async () => {
    await settings();
    queuePendingSession(WAITING);
    noUploads(true);
    await leave();
    await loginScreen();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringMatching(/sin subir/) }));
    noUploads(false);
    await act(async () => enter(OTHER));
    await screen.findByText('¿Con qué rutina empiezas?');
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
    expect(ask).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('iron_log_active_session')).toBeNull();
    await act(async () => enter(USER));
    await screen.findByText('Pierna de la primera'); // lo que toca hoy, en Inicio
    expect(JSON.parse(localStorage.getItem('iron_log_active_session')).session.exercises[0].sets[0].kg).toBe('62.5');
  });

  it('si dices que no, sigues dentro y no se pierde nada', async () => {
    await settings();
    queuePendingSession(WAITING);
    noUploads(true);
    ask.mockResolvedValue(false);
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
    await screen.findByText('¿Con qué rutina empiezas?');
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
  expect(document.querySelector('.weight-now').textContent).toMatch(/kg\s*Hoy/);
});

describe('borrar la cuenta', () => {
  beforeEach(() => {
    db.rpc.delete_account = () => {
      for (const name of Object.keys(db.tables)) db.tables[name] = db.tables[name].filter(r => r.user_id !== db.user.id);
      return null;
    };
  });
  const openIt = async () => { await settings(); fireEvent.click(button('Borrar mi cuenta')); };
  const erase = () => button('Borrar mi cuenta para siempre');
  const type = (text) => fireEvent.change(screen.getByLabelText(/Escribe BORRAR/), { target: { value: text } });
  const confirmIt = async () => { type('borrar '); await act(async () => { fireEvent.click(erase()); }); };

  it('dice qué se borra y no deja hasta escribirlo', async () => {
    await openIt();
    expect(document.querySelector('.full').textContent).toMatch(/entrenos.*rutinas.*peso.*diario.*Club/);
    expect(erase().disabled).toBe(true);
    type('sí');
    expect(erase().disabled).toBe(true);
    fireEvent.click(button('Volver'));
    expect(of(USER)).not.toEqual([]);
    expect(button('Cerrar sesión')).toBeTruthy();
  });

  it('borra lo suyo, también lo que esperaba en el móvil, y vuelve a la entrada', async () => {
    db.tables.sessions.push({ id: 'x', user_id: OTHER.id, date: '2026-06-01', workout_id: 0, exercises: [] });
    await openIt();
    queuePendingSession(WAITING);
    await confirmIt();
    await loginScreen();
    expect(of(USER)).toEqual([]);
    expect(screen.getByText(/Tu cuenta y tus datos se han borrado/)).toBeTruthy();
    expect(of(OTHER)).toEqual(['2026-06-01']);
    expect(stored()).not.toMatch(/primera|pending|iron_log_account/);
    await act(async () => enter(OTHER));
    await act(async () => enter(USER));
    await act(async () => { window.dispatchEvent(new Event('online')); });
    expect(of(USER)).toEqual([]);
  });

  it('si no se puede (sin red), no se pierde nada, y lo dice', async () => {
    await openIt();
    queuePendingSession(WAITING);
    db.offline = true;
    await confirmIt();
    await toast(/No se ha podido borrar/);
    expect(db.user).toBe(USER);
    expect(JSON.parse(localStorage.getItem('iron_log_pending_sessions'))).toHaveLength(1);
  });

  it('la cuenta que administra no se puede borrar, y dice por qué', async () => {
    db.rpc.delete_account = () => { throw Object.assign(new Error('no'), { code: 'P0001', hint: 'admin' }); };
    await openIt();
    await confirmIt();
    await toast(/administra/);
    expect(of(USER)).not.toEqual([]);
  });
});

describe('privacidad', () => {
  const page = () => document.querySelector('.full').textContent;

  it('se lee desde Ajustes: qué se guarda, quién lo ve y cómo borrarlo', async () => {
    await settings();
    fireEvent.click(button('Privacidad'));
    for (const text of [/correo/, /peso/, /molestias/, /Supabase/, /Club/, /Borrar mi cuenta/, /Copia de seguridad/]) expect(page()).toMatch(text);
    fireEvent.click(button('Volver'));
    expect(button('Cerrar sesión')).toBeTruthy();
  });

  it('y antes de tener cuenta', async () => {
    db.user = null;
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Privacidad' }));
    expect(page()).toMatch(/quién lo ve/i);
    fireEvent.click(button('Volver'));
    await loginScreen();
  });
});
