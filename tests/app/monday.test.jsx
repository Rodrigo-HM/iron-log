import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../../src/App';
import { mondayOf } from '../../src/domain/week';
import { db, resetDb } from '../fakes/supabase';
import { pressBack, resetPhone } from '../fakes/capacitor';
import { isoDaysAgo, ROUTINE, session } from '../fakes/training';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('@capacitor/app', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
vi.mock('../../src/components/SpotifyMiniPlayer', () => ({ SpotifyMiniPlayer: () => null }));
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const soon = { timeout: 5000 };
const button = (name) => screen.getByRole('button', { name });
const card = () => document.querySelector('.monday-card');
const press = () => db.tables.routines[0].days[0].exercises[0];
const answers = () => db.tables.settings[0].profile?.answers;
const before = (n) => new Date(Date.parse(mondayOf(isoDaysAgo(0))) - n * 86400000).toISOString().slice(0, 10);
const stuck = Array.from({ length: 7 }, (_, i) => session(before(5 + 7 * i), 0, { 'Press inclinado': [[60, 9, 'hard'], [60, 8, 'hard'], [60, 8, 'hard']] }));
const store = (list) => list.map(s => ({ user_id: 'u1', date: s.date, workout_id: s.workoutId, exercises: s.exercises }));
const open = async () => { render(<App user={{ id: 'u1' }} onLogout={() => {}} />); await waitFor(() => expect(card()).not.toBeNull(), soon); };
const read = () => fireEvent.click(card().querySelector('button'));

beforeEach(() => {
  resetPhone();
  resetDb({
    routines: [{ name: ROUTINE.name, days: ROUTINE.days, is_active: true, created_at: '1' }],
    sessions: store(stuck),
    settings: [{ phase: 'bulk', body_weight: 80, weekly_goal: 3, profile: { weightGoal: 78 } }],
  });
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] }));
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  return () => vi.unstubAllGlobals();
});

describe('informe del lunes sin entrenador', () => {
  it('sale en Inicio en lugar del último entreno, se lee entero y el atrás del móvil lo cierra', async () => {
    await open();
    expect(card().textContent).toMatch(/^Informe semanal.*1 de 3 entrenos.*Más o menos como las últimas veces.*1 propuesta espera tu respuesta/);
    expect(document.body.textContent).not.toMatch(/Tu último entreno/);
    read();
    expect(document.querySelector('.full').textContent).toMatch(/Cómo fue.*En qué fijarte.*de 8-10 a 6-8 reps/);
    act(() => { pressBack(); });
    await waitFor(() => expect(document.querySelector('.full')).toBeNull());
  });

  it('aceptar cambia la rutina en la nube y se guarda la respuesta', async () => {
    await open();
    read();
    await act(async () => { fireEvent.click(button('Aceptar')); });
    await waitFor(() => expect(press().reps).toEqual([6, 8]), soon);
    await waitFor(() => expect(answers()).toMatchObject([{ name: 'Press inclinado', status: 'applied' }]), soon);
    expect(db.tables.settings[0].profile.weightGoal).toBe(78);
    expect(screen.queryByRole('button', { name: 'Aceptar' })).toBeNull();
    expect(document.querySelector('.full').textContent).toMatch(/Hecho/);
    act(() => { pressBack(); });
    expect(card().textContent).not.toMatch(/espera/);
  });

  it('rechazar no cambia nada, y se puede cambiar de idea', async () => {
    await open();
    read();
    await act(async () => { fireEvent.click(button('Rechazar')); });
    await waitFor(() => expect(answers()).toMatchObject([{ status: 'rejected' }]), soon);
    expect(press().reps).toEqual([8, 10]);
    fireEvent.click(button('Cambiar mi respuesta'));
    await act(async () => { fireEvent.click(button('Aceptar')); });
    await waitFor(() => expect(press().reps).toEqual([6, 8]), soon);
    expect(answers()).toHaveLength(1);
  });

  it('sin conexión no se da por aceptada', async () => {
    await open();
    read();
    db.offline = true;
    await act(async () => { fireEvent.click(button('Aceptar')); });
    await waitFor(() => expect(document.querySelector('.toast').textContent).toMatch(/Sin conexión/), soon);
    expect(press().reps).toEqual([8, 10]);
    expect(button('Aceptar')).toBeTruthy();
  });

  it('si ha quitado ese ejercicio en otro móvil, lo dice y no guarda nada', async () => {
    await open();
    read();
    db.tables.routines[0].days = [{ ...ROUTINE.days[0], exercises: [ROUTINE.days[0].exercises[1]] }, ...ROUTINE.days.slice(1)];
    await act(async () => { fireEvent.click(button('Aceptar')); });
    await waitFor(() => expect(document.querySelector('.toast').textContent).toMatch(/ya no está/), soon);
    expect(answers()).toBeUndefined();
  });

  it('una descarga aceptada pone los entrenos en descarga', async () => {
    db.tables.settings[0].profile = { answers: [{ ref: `descarga-${mondayOf(isoDaysAgo(0))}`, title: 'Una semana de descarga', body: 'Texto.', status: 'applied', at: isoDaysAgo(0), week: mondayOf(isoDaysAgo(0)), kind: 'deload' }] };
    await open();
    await waitFor(() => expect(document.querySelector('.deload-banner')?.textContent).toMatch(/[Ss]emana de descarga/), soon);
    read();
    fireEvent.click(button('Cambiar mi respuesta')); // la descarga sí se puede parar
    await act(async () => { fireEvent.click(button('Rechazar')); });
    await waitFor(() => expect(answers()).toMatchObject([{ status: 'rejected' }]), soon);
  });

  it('si ya ha entrenado esta semana, primero ese entreno y el informe debajo, corto', async () => {
    const today = isoDaysAgo(0);
    db.tables.sessions = store([...stuck, session(today, 0, { 'Press inclinado': [[60, 9, 'hard'], [60, 8, 'hard'], [60, 8, 'hard']] })]);
    await open();
    expect([...document.querySelectorAll('.coach-card')].map(c => c.textContent.slice(0, 9))).toEqual(['Tu último', 'Informe s']);
    expect(card().querySelector('.coach-card-text')).toBeNull();
  });

  it('al acabar los entrenos de la semana sale su informe, entero, con el último entreno encima', async () => {
    db.tables.settings[0].weekly_goal = 1;
    db.tables.sessions = store([...stuck, session(isoDaysAgo(0), 0, { 'Press inclinado': [[60, 9, 'hard'], [60, 8, 'hard'], [60, 8, 'hard']] })]);
    await open();
    expect([...document.querySelectorAll('.coach-card')].map(c => c.textContent.slice(0, 9))).toEqual(['Tu último', 'Informe s']);
    const [, m, d] = mondayOf(isoDaysAgo(0)).split('-').map(Number);
    expect(card().textContent).toContain(`Semana del ${d}/${m}: 1 de 1 entreno`);
    expect(card().querySelector('.coach-card-text')).not.toBeNull();
  });

  it('con entrenador, el informe es el suyo', async () => {
    db.tables.coach_messages = [{ id: 1, user_id: 'u1', kind: 'info', title: 'Hola', body: 'Texto.', created_at: '2026-01-05T08:00:00Z', read_at: 'x' }];
    render(<App user={{ id: 'u1' }} onLogout={() => {}} />);
    await screen.findByText('Hola', {}, soon);
    expect(card()).toBeNull();
  });
});
