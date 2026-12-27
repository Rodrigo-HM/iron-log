import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../../src/App';
import { cancelRest } from '../../src/adapters/restTimer';
import { FREE_DAY } from '../../src/domain/workouts';
import { aSecond } from '../fakes/clock';
import { db, resetDb } from '../fakes/supabase';
import { resetPhone } from '../fakes/capacitor';
import { CURL, isoDaysAgo, PRESS, ROUTINE, ROW, same, session } from '../fakes/training';

// Entreno libre, de punta a punta: se elige en la lista de días, se añaden ejercicios y se guarda.
vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('@capacitor/app', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
vi.mock('../../src/components/SpotifyMiniPlayer', () => ({ SpotifyMiniPlayer: () => null }));
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const soon = { timeout: 5000 };
const SEEDED = [
  session(isoDaysAgo(3), 0, { [PRESS.name]: same(3, 60, 10, 'hard'), [CURL.name]: same(3, 20, 12, 'hard') }),
  session(isoDaysAgo(9), 2, { [ROW.name]: same(3, 50, 9, 'hard') }),
];

beforeEach(() => {
  resetPhone({ native: false });
  resetDb({
    routines: [{ name: ROUTINE.name, days: ROUTINE.days, is_active: true, created_at: '1' }],
    sessions: SEEDED.map(s => ({ date: s.date, workout_id: s.workoutId, exercises: s.exercises })),
    settings: [{ phase: 'cut', body_weight: 80, weekly_goal: 3 }],
  });
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] }));
  window.scrollTo = () => {}; Element.prototype.scrollIntoView = () => {};
});
afterEach(async () => { await cancelRest(); vi.unstubAllGlobals(); });

const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
const title = () => document.querySelector('.session-title')?.textContent;
const labels = () => [...document.querySelectorAll('.picker-section-label')].map(x => x.textContent);
const items = () => [...document.querySelectorAll('.picker-item-name')].map(x => x.firstChild.textContent);
const pick = (name) => fireEvent.click([...document.querySelectorAll('.picker-item')].find(b => b.querySelector('.picker-item-name').firstChild.textContent === name));
const cards = () => [...document.querySelectorAll('.exercise-card')];
const names = () => cards().map(c => c.querySelector('.exercise-name').textContent);
const running = () => JSON.parse(localStorage.getItem('iron_log_active_session'));
const filter = () => within(screen.getByRole('group', { name: 'Filtrar por músculo' }));
const doSet = (ex, si) => {
  const row = cards()[ex].querySelectorAll('.set-block')[si];
  aSecond();
  fireEvent.click(within(row).getByText(/Justo/));
};
const openFree = async () => {
  const v = render(<App />);
  await waitFor(() => expect(document.querySelector('.tab-disc')).toBeTruthy(), soon);
  await waitFor(() => expect(document.querySelector('.tab-disc').getAttribute('aria-label')).toBe('Entrenar: Pierna'), soon);
  fireEvent.click(document.querySelector('.tab-disc'));
  click(/cambiar de entreno/);
  fireEvent.click(screen.getByRole('radio', { name: /Entreno libre/ }));
  return v;
};

describe('entreno libre', () => {
  it('sale al final de los días y abre la lista entera, con lo ya hecho arriba', async () => {
    await openFree();
    expect(title()).toBe('Entreno libre');
    expect(labels()[0]).toBe('Ya los has hecho');
    expect(items().slice(0, 3)).toEqual([PRESS.name, CURL.name, ROW.name]);
    expect(document.querySelector('.picker-item-last').textContent).toBe('Última vez: 60 kg × 10 · 10 · 10');
    expect(items().length).toBeGreaterThan(50);
    expect(document.activeElement).not.toBe(screen.getByPlaceholderText('Buscar ejercicio...')); // el teclado taparía la lista
  });

  it('se filtra por músculo, se combina con la búsqueda y se quita', async () => {
    await openFree();
    const all = items().length;
    fireEvent.click(filter().getByRole('button', { name: 'Bíceps' }));
    expect(items()[0]).toBe(CURL.name);
    expect(items()).not.toContain(PRESS.name);
    fireEvent.change(screen.getByPlaceholderText('Buscar ejercicio...'), { target: { value: 'banca' } });
    expect(items()).toEqual([]);
    expect(document.querySelector('.picker-list').textContent).toMatch(/Ninguno de Bíceps/);
    fireEvent.change(screen.getByPlaceholderText('Buscar ejercicio...'), { target: { value: '' } });
    fireEvent.click(filter().getByRole('button', { name: 'Todos' }));
    expect(items()).toHaveLength(all);
  });

  it('al elegir el primero empieza, y se siguen añadiendo sobre la marcha', async () => {
    await openFree();
    expect(running()).toBeNull();
    pick(PRESS.name);
    expect(names()).toEqual([PRESS.name]);
    expect(cards()[0].textContent).not.toContain('Añadido hoy'); // aquí todos lo son
    expect(document.querySelector('.session-chrono')).toBeTruthy();
    expect(running()).toMatchObject({ dayIndex: FREE_DAY, session: { workoutId: FREE_DAY } });
    expect(cards()[0].querySelectorAll('.set-block')).toHaveLength(3); // como en su rutina
    [0, 1, 2].forEach(si => doSet(0, si));
    click('+ Añadir un ejercicio');
    expect(items()).not.toContain(PRESS.name);
    pick(ROW.name);
    expect(names()).toEqual([PRESS.name, ROW.name]);
    expect(cards()[1].classList.contains('expanded')).toBe(true);
  });

  it('se guarda sin preguntar por la rutina, y sigue tocando lo mismo', async () => {
    await openFree();
    pick(PRESS.name);
    [0, 1, 2].forEach(si => doSet(0, si));
    click('Guardar sesión');
    expect(document.querySelector('.keep-change')).toBeNull();
    click('Terminar y guardar');
    await waitFor(() => expect(db.tables.sessions).toHaveLength(3), soon);
    expect(db.tables.sessions[2]).toMatchObject({ workout_id: FREE_DAY, date: isoDaysAgo(0) });
    expect(document.querySelector('.done-sub').textContent).toBe('Entreno libre');
    click('Más tarde');
    await waitFor(() => expect(document.querySelector('.tab-disc')?.getAttribute('aria-label')).toBe('Entrenar: Pierna'), soon);
    expect(db.tables.routines[0].days).toEqual(ROUTINE.days);
  });

  it('al salir y volver a la app sigue donde estaba, sin la lista encima', async () => {
    const v = await openFree();
    pick(PRESS.name);
    doSet(0, 0);
    v.unmount();
    render(<App />);
    await waitFor(() => expect(names()).toEqual([PRESS.name]), soon);
    expect(title()).toBe('Entreno libre');
    expect(document.querySelector('.picker-overlay')).toBeNull();
    expect(cards()[0].querySelectorAll('.set-completed')).toHaveLength(1);
  });

  it('si se cierra la lista sin elegir, queda el botón, y nada empezado', async () => {
    await openFree();
    click('Cancelar');
    expect(cards()).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Guardar sesión' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Iniciar entrenamiento' })).toBeNull();
    click('+ Añadir un ejercicio');
    expect(labels()[0]).toBe('Ya los has hecho');
    expect(running()).toBeNull();
  });
});
