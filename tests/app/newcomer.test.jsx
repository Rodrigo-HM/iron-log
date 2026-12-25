import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../../src/App';
import { resetDb } from '../fakes/supabase';
import { resetPhone } from '../fakes/capacitor';
import { ROUTINE, session } from '../fakes/training';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const routine = { name: 'La mía', days: ROUTINE.days, is_active: true, created_at: '1' };
const HOW = /Cómo te dice el peso/;

beforeEach(() => {
  resetPhone({ native: false });
  resetDb();
  localStorage.clear();
  vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => [], text: async () => '' }));
  window.scrollTo = () => {};
  return () => vi.unstubAllGlobals();
});

describe('quien entra por primera vez', () => {
  it('sin rutina ni entrenos, Inicio explica cómo funciona', async () => {
    render(<App />);
    expect(await screen.findByText(HOW)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ir a Rutinas' })).toBeTruthy();
  });
  it('desde Inicio va directo al cuestionario, y al usar la rutina ya puede entrenar', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /^Recomiéndame una/ }));
    const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
    for (const name of [/^Nunca/, 'Siguiente', '2', 'Todo por igual', 'Ver mi rutina', 'Usar esta']) click(name);
    await waitFor(() => expect(screen.getByRole('button', { name: /^Entrenar/ }).textContent).toContain('Cuerpo'));
  });
  it('si ya tiene la suya, entra a apuntarla', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /^Ya tengo la mía/ }));
    screen.getByText('Nueva rutina');
  });
  it('sigue ahí con la rutina puesta, y se va con el primer entreno', async () => {
    resetDb({ routines: [routine] });
    const { unmount } = render(<App />);
    expect(await screen.findByText(HOW)).toBeTruthy();
    unmount();
    localStorage.clear();
    resetDb({ routines: [routine], sessions: [{ date: '2026-06-08', workout_id: 0, exercises: session('2026-06-08', 0, { 'Press inclinado': [[60, 8, 'hard']] }).exercises }] });
    render(<App />);
    await screen.findByText('Tu semana');
    await waitFor(() => expect(screen.queryByText(HOW)).toBeNull());
  });
});

describe('Spotify en el entreno', () => {
  const train = async () => {
    resetDb({ routines: [routine] });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /^Entrenar/ }));
    await screen.findByRole('button', { name: /Iniciar entrenamiento/i });
  };
  it('sin conectar no ocupa sitio: se conecta en Ajustes', async () => {
    await train();
    expect(document.querySelector('.spotify-mini')).toBeNull();
  });
  it('conectado, sale el reproductor', async () => {
    localStorage.setItem('spotify_token', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 3600000 }));
    await train();
    expect(document.querySelector('[class^="spotify-mini"]')).toBeTruthy();
  });
});
