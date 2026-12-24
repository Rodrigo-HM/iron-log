import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../../src/App';
import { startTheme } from '../../src/adapters/theme';
import { db, resetDb } from '../fakes/supabase';
import { phone, resetPhone, watchSends } from '../fakes/capacitor';
import { isoDaysAgo, ROUTINE, same, session } from '../fakes/training';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
// La canción y las gráficas no se prueban aquí (jsdom no dibuja).
vi.mock('../../src/components/SpotifyMiniPlayer', () => ({ SpotifyMiniPlayer: () => null }));
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const TODAY = isoDaysAgo(0);
const HISTORY = [
  session(isoDaysAgo(7), 0, { 'Press inclinado': same(3, 60, 9, 'hard') }),
  session(isoDaysAgo(8), 1, { Sentadilla: same(3, 100, 7, 'hard') }),
];

beforeEach(() => {
  resetPhone();
  resetDb({
    routines: [{ name: ROUTINE.name, days: ROUTINE.days, is_active: true, created_at: '1' }],
    sessions: HISTORY.map(s => ({ date: s.date, workout_id: s.workoutId, exercises: s.exercises })),
    settings: [{ phase: 'cut', body_weight: 80, weekly_goal: 3 }],
  });
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] }));
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  return () => vi.unstubAllGlobals();
});

const soon = { timeout: 4000 };
async function open() {
  startTheme();
  const app = render(<App />);
  await screen.findByText('IRON LOG', {}, soon).catch(() => {});
  await waitFor(() => expect(phone.cleared + (phone.snapshot ? 1 : 0)).toBeGreaterThan(0), soon);
  return app;
}
const title = () => document.querySelector('.session-title')?.textContent ?? null;
const savedToday = () => db.tables.sessions.filter(s => s.date === TODAY);
const button = (name) => screen.getByRole('button', { name });
const tab = (name) => fireEvent.click([...document.querySelectorAll('nav button, .tabbar button, .tab-bar button')].find(b => b.textContent.includes(name)));

const sid = (day) => `${day}-${TODAY}`;
const empty = (day) => ({ exercises: ROUTINE.days[day].exercises.map(e => ({ name: e.name, type: e.type, scheme: null, sets: Array.from({ length: e.sets }, () => ({ kg: '', reps: '', effort: null })) })) });
const start = (day, id) => ({ id, type: 'start', sid: sid(day), day, date: TODAY, at: id, session: empty(day) });
const set = (day, id, n, kg, reps, effort) => ({ id, type: 'set', sid: sid(day), ex: 0, set: n, kg: String(kg), reps: String(reps), effort, at: id, rest: 180, endAt: id + 180000 });
const end = (day, id, type = 'finish', over = {}) => ({ id, type, sid: sid(day), at: id, watch: true, ...over });
const send = (...actions) => act(async () => { watchSends(...actions); });
const T = Date.now() - 600000;

const goHome = () => waitFor(() => expect(title()).toBeNull(), soon);
const nothingLeft = () => {
  expect(savedToday()).toEqual([]);
  expect(localStorage.getItem('iron_log_active_session')).toBeNull();
  expect(localStorage.getItem('iron_log_pending_sessions')).toBeNull();
  expect(localStorage.getItem('iron_log_diary_todo')).toBeNull();
};

describe('entreno empezado en el reloj', () => {
  it('con la app abierta: se abre en el móvil, apunta las series y al terminar se guarda una vez', async () => {
    await open();
    await send(start(0, T));
    await waitFor(() => expect(title()).toBe('Empuje'), soon);
    await send(set(0, T + 1, 0, 60, 8, 'limit'));
    await waitFor(() => expect(phone.snapshot).toMatchObject({ done: 1, ack: T + 1 }), soon);
    expect(phone.snapshot.steps[0]).toMatchObject({ set: 1, kg: '57.5' }); // aviso en directo
    await send(end(0, T + 2));
    await goHome();
    await waitFor(() => expect(savedToday()).toHaveLength(1), soon);
    expect(savedToday()[0].exercises[0].sets).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem('iron_log_diary_todo'))).toHaveLength(1);
  });

  it('entero con la app cerrada: al abrirla ya está guardado', async () => {
    phone.queue = [start(0, T), set(0, T + 1, 0, 60, 9, 'hard'), end(0, T + 300000)];
    await open();
    await waitFor(() => expect(savedToday()).toHaveLength(1), soon);
    expect(savedToday()[0]).toMatchObject({ workout_id: 0, duration_seconds: 300 });
    expect(title()).toBeNull();
  });
});

describe('descartar no cuenta en absoluto', () => {
  for (const [how, bye] of [['reloj nuevo', end(0, T + 5, 'discard')], ['reloj antiguo', end(0, T + 5, 'finish', { discard: true })]]) {
    it(`con la app abierta (${how})`, async () => {
      await open();
      await send(start(0, T), set(0, T + 1, 0, 60, 9, 'hard'));
      await waitFor(() => expect(phone.snapshot?.done).toBe(1), soon);
      await send(bye);
      await goHome();
      nothingLeft();
    });
    it(`con la app cerrada (${how})`, async () => {
      phone.queue = [start(0, T), set(0, T + 1, 0, 60, 9, 'hard'), bye];
      await open();
      expect(title()).toBeNull();
      nothingLeft();
    });
  }

  it('empezado en el móvil y descartado en el reloj', async () => {
    await open();
    fireEvent.click(await screen.findByText('Empuje', {}, soon));
    const go = document.querySelector('.start-session-btn');
    if (go) fireEvent.click(go);
    await waitFor(() => expect(phone.snapshot?.sid).toBe(sid(0)), soon);
    await send(end(0, T + 5, 'discard'));
    await goHome();
    nothingLeft();
  });
});

describe('Ajustes → Personalización', () => {
  it('elegir un color cambia la app, el reloj y la notificación, y se recuerda', async () => {
    const app = await open();
    await waitFor(() => expect(phone.menu?.accent).toBe('#ff4500'), soon);
    tab('Perfil');
    fireEvent.click(button('Ajustes'));
    fireEvent.click(button(/^Color/));
    expect(screen.getAllByRole('radio')).toHaveLength(6);
    expect(screen.getByRole('radio', { name: /Naranja/ }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: /Turquesa/ }));
    expect(screen.getByRole('radio', { name: /Turquesa/ }).getAttribute('aria-checked')).toBe('true');
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#0e9aa0');
    expect(phone.notificationColor).toBe('#0e9aa0');
    await waitFor(() => expect(phone.menu.accent).toBe('#0e9aa0'), soon); // sin salir de Ajustes
    app.unmount();
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ajustes' }, soon));
    expect(button(/^Color/).textContent).toMatch(/Turquesa/);
  });
});

describe('pantallas', () => {
  it('se abren todas sin fallar', async () => {
    await open();
    expect(await screen.findByText('Empuje', {}, soon)).toBeTruthy();
    for (const name of ['Progreso', 'Rutinas', 'Perfil', 'Inicio', 'Hoy']) {
      tab(name);
      expect(document.body.textContent.length, name).toBeGreaterThan(100);
    }
    expect(title()).toBe('Pierna'); // el último fue Empuje
  });

  it('sin cuenta, la pantalla de entrar', async () => {
    db.user = null;
    render(<App />);
    expect(await screen.findByPlaceholderText('Email', {}, soon)).toBeTruthy();
    expect(button('Entrar')).toBeTruthy();
  });
});
