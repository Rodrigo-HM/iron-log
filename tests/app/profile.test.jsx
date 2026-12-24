import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../../src/App';
import { db, resetDb } from '../fakes/supabase';
import { resetPhone } from '../fakes/capacitor';
import { ROUTINE, isoDaysAgo, session } from '../fakes/training';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const today = isoDaysAgo(0);
const row = (s) => ({ date: s.date, workout_id: s.workoutId, exercises: s.exercises });
const list = [
  session(isoDaysAgo(8), 0, { 'Press inclinado': [[70, 8]], 'Curl polea': [[30, 10]] }),
  session(isoDaysAgo(1), 0, { 'Press inclinado': [[75, 6]] }),
];
const saved = () => db.tables.settings[0].profile;
const button = (name) => screen.getByRole('button', { name });
const sheet = () => within(screen.getByRole('dialog'));
const done = () => fireEvent.click(sheet().getByRole('button', { name: 'Listo' }));

async function open(profile, sessions = list) {
  resetDb({
    routines: [{ name: ROUTINE.name, days: ROUTINE.days, is_active: true, created_at: '1' }],
    sessions: sessions.map(row),
    settings: [{ phase: 'cut', body_weight: 80, height: 170, weekly_goal: 3, ...(profile && { profile }) }],
  });
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Perfil' }));
  await screen.findByRole('button', { name: 'Apuntar peso' });
}

beforeEach(() => {
  resetPhone();
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] }));
  window.scrollTo = () => {};
  return () => vi.unstubAllGlobals();
});

describe('perfil: tu año', () => {
  it('entrenos y semanas seguidas, con un cuadro por semana', async () => {
    await open();
    expect(screen.getByText('entrenos en 12 meses').parentElement.textContent).toMatch(/^2 /);
    expect(screen.getByText('semanas seguidas').parentElement.textContent).toMatch(/^2 /);
    expect(screen.getByRole('img', { name: /Entrenos de cada semana/ }).querySelectorAll('.year-week').length).toBeGreaterThan(50);
  });
});

describe('perfil: tus marcas', () => {
  it('eliges los ejercicios, se propone un objetivo y queda guardado', async () => {
    await open();
    fireEvent.click(button('Elegir'));
    fireEvent.click(sheet().getByRole('checkbox', { name: /Press inclinado/ }));
    done();
    expect(button(/^Press inclinado/).textContent).toMatch(/90 de 100 kg/); // 75 × 6 → 90
    await waitFor(() => expect(saved().marks).toEqual([{ name: 'Press inclinado', goal: 100 }]));
  });
  it('tocarla explica el cálculo y deja cambiar el objetivo o quitarla', async () => {
    await open({ marks: [{ name: 'Press inclinado', goal: 100 }] });
    fireEvent.click(button(/^Press inclinado/));
    expect(sheet().getByText(/75 kg × 6/)).toBeTruthy();
    fireEvent.click(sheet().getByRole('option', { name: '90 kg' }));
    done();
    expect(button(/^Press inclinado/).textContent).toMatch(/90 kg · conseguido/);
    await waitFor(() => expect(saved().marks[0].goal).toBe(90));
    fireEvent.click(button(/^Press inclinado/));
    fireEvent.click(sheet().getByRole('button', { name: 'Quitar de tus marcas' }));
    await waitFor(() => expect(saved().marks).toEqual([]));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('cerrar sin «Listo» no cambia el objetivo', async () => {
    await open({ marks: [{ name: 'Press inclinado', goal: 100 }] });
    fireEvent.click(button(/^Press inclinado/));
    fireEvent.click(sheet().getByRole('option', { name: '90 kg' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(button(/^Press inclinado/).textContent).toMatch(/de 100 kg/);
  });
  it('para elegir, los compuestos van arriba con sus entrenos', async () => {
    await open(undefined, [session(isoDaysAgo(1), 0, { 'Press inclinado': [[75, 6]] }), { ...session(isoDaysAgo(2), 0, { 'Curl polea': [[30, 10]] }) }]);
    fireEvent.click(button('Elegir'));
    expect(screen.getByRole('dialog').textContent).toMatch(/Compuestos.*Press inclinado.*1 entreno.*Aislados.*Curl polea/);
  });
  it('se ven las 5 primeras; las demás, al tocar «Ver las 7»', async () => {
    const names = Array.from({ length: 7 }, (_, i) => `Ejercicio ${i + 1}`);
    await open({ marks: names.map(name => ({ name, goal: 100 })) }, [session(isoDaysAgo(1), 0, Object.fromEntries(names.map(n => [n, [[60, 8]]])))]);
    const shown = () => screen.getAllByRole('button', { name: /^Ejercicio/ }).length;
    expect(shown()).toBe(5);
    fireEvent.click(button('Ver las 7'));
    expect(shown()).toBe(7);
    fireEvent.click(button('Ver menos'));
    expect(shown()).toBe(5);
  });
  it('con 5 o menos no sale el botón', async () => {
    await open({ marks: [{ name: 'Press inclinado', goal: 100 }] });
    expect(screen.queryByRole('button', { name: /^Ver / })).toBeNull();
  });
  it('sin entrenos no hay nada que elegir, y lo dice', async () => {
    await open(undefined, []);
    fireEvent.click(button('Elegir'));
    expect(sheet().getByText(/Cuando guardes un entreno/)).toBeTruthy();
  });
});

describe('perfil: tu peso', () => {
  it('apuntar el peso lo guarda con su fecha y lo usa toda la app', async () => {
    await open();
    fireEvent.click(button('Apuntar peso'));
    fireEvent.click(sheet().getByRole('option', { name: '79' }));
    fireEvent.click(sheet().getByRole('option', { name: ',4' }));
    done();
    await waitFor(() => expect(db.tables.settings[0]).toMatchObject({ body_weight: 79.4, profile: { weights: [{ date: today, kg: 79.4 }] } }));
    expect(document.querySelector('.weight-now').textContent).toMatch(/79,4 kg/);
    expect(screen.getByRole('img', { name: /Peso medio de cada mes.*79,4/ })).toBeTruthy();
  });
  it('uno de otro día no cambia el de ahora; se puede quitar', async () => {
    await open({ weights: [{ date: today, kg: 80 }] });
    const old = isoDaysAgo(40);
    fireEvent.click(button('Apuntar peso'));
    fireEvent.change(sheet().getByLabelText('Día'), { target: { value: old } });
    fireEvent.click(sheet().getByRole('option', { name: '82' }));
    done();
    await waitFor(() => expect(saved().weights).toEqual([{ date: old, kg: 82 }, { date: today, kg: 80 }]));
    expect(db.tables.settings[0].body_weight).toBe(80);
    fireEvent.click(button('Apuntar peso'));
    fireEvent.change(sheet().getByLabelText('Día'), { target: { value: old } });
    fireEvent.click(sheet().getByRole('button', { name: 'Quitar el peso de ese día' }));
    await waitFor(() => expect(saved().weights).toEqual([{ date: today, kg: 80 }]));
  });
  it('solo se apunta con el botón: tocar el número o la gráfica no abre nada', async () => {
    await open({ weights: [{ date: today, kg: 80 }] });
    fireEvent.click(document.querySelector('.weight-now b'));
    fireEvent.click(screen.getByRole('img', { name: /Peso medio de cada mes/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(button('Apuntar peso'));
    expect(screen.getByRole('dialog', { name: 'Apuntar peso' })).toBeTruthy();
  });
  it('la gráfica guarda todos los meses y empieza por los últimos', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(900);
    await open({ weights: [{ date: '2024-11-13', kg: 78 }, { date: today, kg: 80 }] });
    expect(screen.getByRole('img', { name: /Nov 24 78,.*80$/ })).toBeTruthy();
    expect(document.querySelector('.weight-scroll').scrollLeft).toBe(900);
    vi.restoreAllMocks();
  });
  it('altura y objetivo de peso se cambian al tocarlos', async () => {
    await open();
    fireEvent.click(button(/^Altura/));
    fireEvent.click(sheet().getByRole('option', { name: '171 cm' }));
    done();
    fireEvent.click(button(/^Objetivo de peso/));
    fireEvent.click(sheet().getByRole('option', { name: '82 kg' }));
    done();
    await waitFor(() => expect(db.tables.settings[0]).toMatchObject({ height: 171, profile: { weightGoal: 82 } }));
    expect(button(/^Objetivo de peso/).textContent).toMatch(/82 kg/);
  });
});
