import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../../src/App';
import { db, resetDb } from '../fakes/supabase';
import { pressBack, resetPhone } from '../fakes/capacitor';
import { CURL, isoDaysAgo, PRESS, ROUTINE, same, session } from '../fakes/training';

// Corregir y borrar un entreno de otro día, en la app entera.
vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('@capacitor/app', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
vi.mock('../../src/components/SpotifyMiniPlayer', () => ({ SpotifyMiniPlayer: () => null }));
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const soon = { timeout: 4000 };
const LAST = isoDaysAgo(2);
const HISTORY = [
  session(LAST, 0, { [PRESS.name]: same(3, 70, 9, 'hard'), [CURL.name]: same(3, 20, 11) }),
  session(isoDaysAgo(9), 0, { [PRESS.name]: same(3, 60, 8, 'hard'), [CURL.name]: same(3, 20, 10) }),
];
const click = (name, within_ = screen) => fireEvent.click(within_.getByRole('button', { name }));
const card = (name) => within(screen.getByRole('region', { name }));
const texts = (name) => [...screen.getByRole('region', { name }).querySelectorAll('.fix-set b')].map(x => x.textContent);
const type = (i, value) => {
  const cell = () => document.querySelectorAll('.fix-open .set-input')[i];
  fireEvent.click(cell());
  fireEvent.change(cell(), { target: { value } });
  fireEvent.blur(cell());
};
const pick = (name) => fireEvent.click([...document.querySelectorAll('.picker-item')].find(b => b.querySelector('.picker-item-name').firstChild.textContent === name));
const row = (date = LAST) => db.tables.sessions.find(s => s.date === date);
const saved = (i) => row().exercises[i];

const enter = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Progreso' }, soon));
  // El día puede caer en el mes anterior.
  const day = () => [...document.querySelectorAll('.month-day.done:not(.other)')].find(b => b.querySelector('b').textContent === String(Number(LAST.slice(8))));
  await waitFor(() => expect(document.querySelector('.month')).toBeTruthy(), soon);
  if (!day()) click('Mes anterior');
  fireEvent.click(day());
  click('Corregir este entreno');
};
beforeEach(async () => {
  window.scrollTo = () => {}; Element.prototype.scrollIntoView = () => {};
  resetPhone();
  resetDb({
    routines: [{ name: ROUTINE.name, days: ROUTINE.days, is_active: true, created_at: '1' }],
    sessions: HISTORY.map((s, i) => ({ date: s.date, workout_id: s.workoutId, exercises: s.exercises, checkin: i ? null : { sueno: 'bien' }, duration_seconds: 3000 })),
    settings: [{ phase: 'maintenance', body_weight: 80, weekly_goal: 3 }],
  });
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] }));
  render(<App />);
  await enter();
});

describe('corregir', () => {
  it('un peso mal puesto en todas las series, y enseña cómo cambia la próxima vez', async () => {
    const save = screen.getByRole('button', { name: 'Guardar cambios' });
    expect(save.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(card(PRESS.name).getAllByRole('button', { name: /70 kg × 9/ })[0]);
    type(0, '60');
    click('Poner 60 kg también en las otras 2');
    expect(texts(PRESS.name)).toEqual(['60 kg × 9', '60 kg × 9', '60 kg × 9']);
    expect(document.querySelector('.fix-next').textContent).toBe('La próxima vez: 60 kg × 10 · 9 · 9Antes de corregir: 70 kg × 10 · 9 · 9');
    fireEvent.click(save);
    await waitFor(() => expect(saved(0).sets.map(s => s.kg)).toEqual(['60', '60', '60']), soon);
    expect(saved(0).sets[0]).toEqual({ kg: '60', reps: '9', effort: 'hard' });
    expect(row()).toMatchObject({ checkin: { sueno: 'bien' }, duration_seconds: 3000 });
    expect(db.tables.sessions).toHaveLength(2);
    expect(document.querySelector('.full')).toBeNull();
    expect(document.querySelector('.month-session').textContent).toContain('60 kg × 9, 9, 9');
  });
  it('sin red se ve corregido y se sube después', async () => {
    db.offline = true;
    fireEvent.click(card(CURL.name).getAllByRole('button', { name: /20 kg × 11/ })[2]);
    type(1, '9');
    click(/^Serie \d+ hecha$/); // sin esfuerzo apuntado también vale
    click('Guardar cambios');
    expect(document.querySelector('.month-session').textContent).toContain('20 kg × 11, 11, 9');
    expect(saved(1).sets[2].reps).toBe('11');
    db.offline = false;
    fireEvent(window, new Event('online'));
    await waitFor(() => expect(saved(1).sets[2].reps).toBe('9'), soon);
  });
  it('era otro ejercicio, una serie más y una nota', async () => {
    click(`Más opciones de ${PRESS.name}`);
    click(/Era otro ejercicio/);
    pick('Press inclinado mancuernas');
    const name = 'Press inclinado mancuernas';
    expect(document.querySelector('.fix-next').textContent).toMatch(new RegExp(`^${PRESS.name}, la próxima vez: 60 kg`));
    click(`Más opciones de ${name}`);
    click(/Añadir una serie/);
    type(1, '7');
    click(`Más opciones de ${name}`);
    click(/Escribir una nota/);
    const note = document.querySelector('.note-input');
    fireEvent.change(note, { target: { value: 'Banco en el 3' } });
    fireEvent.blur(note);
    click('Guardar cambios');
    await waitFor(() => expect(saved(0)).toMatchObject({ name, insteadOf: PRESS.name, note: 'Banco en el 3' }), soon);
    expect(saved(0).sets.map(s => s.reps)).toEqual(['9', '9', '9', '7']);
  });
  it('quitar un ejercicio y añadir el que faltaba', async () => {
    click(`Más opciones de ${CURL.name}`);
    click(/Quitarlo de este entreno/);
    click('+ Añadir un ejercicio que falta');
    fireEvent.change(screen.getByPlaceholderText('Buscar ejercicio...'), { target: { value: 'cruce de poleas' } });
    pick('Cruce de poleas');
    type(0, '15'); type(1, '12');
    click(/^Serie \d+ hecha$/);
    click('Guardar cambios');
    await waitFor(() => expect(row().exercises.map(e => e.name)).toEqual([PRESS.name, 'Cruce de poleas']), soon);
    expect(db.tables.routines[0].days[0].exercises.map(e => e.name)).toEqual([PRESS.name, CURL.name]);
  });
  it('salir con cambios pregunta antes; sin cambios, no', async () => {
    const answer = (name) => act(async () => { fireEvent.click(within(document.querySelector('.deload-modal')).getByRole('button', { name })); });
    fireEvent.click(card(PRESS.name).getAllByRole('button', { name: /70 kg × 9/ })[0]);
    click('Quitar esta serie');
    await act(async () => { pressBack(); });
    await answer('Seguir editando');
    expect(document.querySelector('.full')).toBeTruthy();
    click('Volver');
    await answer('Salir');
    expect(document.querySelector('.full')).toBeNull();
    click('Corregir este entreno');
    click('Volver');
    expect(document.querySelector('.deload-modal, .full')).toBeNull();
    expect(saved(0).sets).toHaveLength(3);
  });
  it('si no queda ninguna serie, no se guarda vacío', () => {
    for (const n of [PRESS.name, CURL.name]) { click(`Más opciones de ${n}`); click(/Quitarlo de este entreno/); }
    expect(screen.getByRole('button', { name: 'Guardar cambios' }).getAttribute('aria-disabled')).toBe('true');
    screen.getByText(/No queda ninguna serie/);
  });
});

describe('borrar', () => {
  it('dice qué pasa, y solo borra ese', async () => {
    click('Borrar este entreno');
    const ask = screen.getByRole('dialog');
    expect(ask.textContent).toMatch(/Se borran 6 series y el diario de ese día\. Tus próximos pesos saldrán de la vez anterior/);
    click('Cancelar');
    expect(db.tables.sessions).toHaveLength(2);
    click('Borrar este entreno');
    click('Borrar');
    await waitFor(() => expect(db.tables.sessions.map(s => s.date)).toEqual([HISTORY[1].date]), soon);
    await waitFor(() => expect(document.querySelector('.full')).toBeNull());
    expect(document.querySelector('.month-session')).toBeNull();
  });
  it('sin conexión avisa y no se pierde nada', async () => {
    db.offline = true;
    click('Borrar este entreno');
    click('Borrar');
    await screen.findByText(/el entreno no se ha borrado/, {}, soon);
    expect(document.querySelector('.full')).toBeTruthy();
    expect(db.tables.sessions).toHaveLength(2);
  });
});

describe('apuntar un entreno de un día vacío', () => {
  const EMPTY = isoDaysAgo(3);
  const pickDay = () => {
    fireEvent.click(document.querySelector('.full-head button'));
    const cell = () => [...document.querySelectorAll('button.month-day:not(.done)')].find(b => b.querySelector('b').textContent === String(Number(EMPTY.slice(8))));
    if (!cell()) click(EMPTY < LAST.slice(0, 8) ? 'Mes anterior' : 'Mes siguiente');
    fireEvent.click(cell());
    expect(document.querySelector('.month-empty').textContent).toContain('sin entreno');
    click('Apuntar un entreno de este día');
    fireEvent.click([...document.querySelectorAll('.change-option')].find(b => b.textContent.startsWith('Empuje')));
  };

  it('se elige el día de la rutina, se rellena y queda en su fecha', async () => {
    pickDay();
    const save = screen.getByRole('button', { name: 'Guardar entreno' });
    expect(save.getAttribute('aria-disabled')).toBe('true');
    expect(screen.queryByText('Borrar este entreno')).toBeNull();
    fireEvent.click(card(PRESS.name).getAllByRole('button', { name: /Sin rellenar/ })[0]);
    fireEvent.click(document.querySelector('.fix-open .set-done-btn')); // en gris, lo de la vez anterior a ese día
    expect(texts(PRESS.name)[0]).toBe('60 kg × 8');
    expect(document.querySelector('.fix-open .set-num').textContent).toBe('2'); // se abre la siguiente
    type(0, '62.5');
    type(1, '7');
    fireEvent.click(document.querySelector('.fix-open .set-done-btn'));
    fireEvent.click(save);
    await waitFor(() => expect(row(EMPTY)).toBeTruthy(), soon);
    expect(row(EMPTY)).toMatchObject({ workout_id: 0, date: EMPTY });
    expect(row(EMPTY).exercises).toEqual([{ name: PRESS.name, type: 'compound', scheme: null, sets: [{ kg: '60', reps: '8', effort: null }, { kg: '62.5', reps: '7', effort: null }] }]);
    expect(db.tables.sessions).toHaveLength(3);
    expect(document.querySelector('.full')).toBeNull();
    await screen.findByText('Entreno apuntado ✓');
    expect(document.querySelector('.month-session').textContent).toContain('Empuje');
  });

  it('los días que aún no han llegado no se tocan', () => {
    fireEvent.click(document.querySelector('.full-head button'));
    const future = [...document.querySelectorAll('.month-day')].filter(d => d.tagName === 'DIV' && !d.classList.contains('other') && Number(d.textContent) <= new Date().getUTCDate());
    if (!document.querySelector('.month-day.today')) return; // se está viendo otro mes
    expect(future).toHaveLength(0);
  });
});
