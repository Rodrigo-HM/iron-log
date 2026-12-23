import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../../src/App';
import { isOn } from '../../src/adapters/preferences';
import { db, resetDb } from '../fakes/supabase';
import { phone, resetPhone } from '../fakes/capacitor';
import { ROUTINE, session } from '../fakes/training';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const day = (date, kg = 60) => session(date, 0, { 'Press inclinado': [[kg, 8, 'hard']] });
const row = (s) => ({ date: s.date, workout_id: s.workoutId, exercises: s.exercises });

beforeEach(() => {
  resetPhone();
  resetDb({
    routines: [{ name: ROUTINE.name, days: ROUTINE.days, is_active: true, created_at: '1' }],
    sessions: [day('2026-06-08'), day('2026-06-10')].map(row),
    settings: [{ phase: 'cut', body_weight: 80, height: 170, weekly_goal: 3 }],
  });
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] }));
  vi.stubGlobal('confirm', vi.fn(() => true));
  window.scrollTo = () => {};
  return () => vi.unstubAllGlobals();
});

const button = (name) => screen.getByRole('button', { name });
const value = (label) => screen.getByText(label).closest('.setting-row').querySelector('.setting-value, input, select');
const toast = (text) => waitFor(() => expect(document.querySelector('.toast').textContent).toMatch(text));
const count = () => value('Sesiones registradas').textContent;
async function open() {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Más' }));
  await waitFor(() => { expect(count()).toBe('2'); expect(value('Peso corporal').value).toBe('80'); });
}
const choose = (name, content) => act(async () => {
  const file = new File([typeof content === 'string' ? content : JSON.stringify(content)], name);
  file.text ??= async () => (typeof content === 'string' ? content : JSON.stringify(content));
  fireEvent.change(document.querySelector('input[type=file]'), { target: { files: [file] } });
});

describe('perfil', () => {
  it('lo que se cambia queda guardado', async () => {
    await open();
    fireEvent.change(value('Peso corporal'), { target: { value: '81.5' } });
    fireEvent.change(value('Fase actual'), { target: { value: 'maintenance' } });
    fireEvent.change(value('Objetivo semanal'), { target: { value: '9' } });
    await waitFor(() => expect(db.tables.settings[0]).toMatchObject({ body_weight: 81.5, phase: 'maintenance', weekly_goal: 7, height: 170 }));
  });
  it('sin red avisa de que no se ha guardado', async () => {
    await open();
    db.offline = true;
    fireEvent.change(value('Fase actual'), { target: { value: 'bulk' } });
    await toast(/no se ha guardado/);
    fireEvent.click(button('Guardar'));
    await act(async () => {});
    await toast(/no se ha guardado/);
    db.offline = false;
    fireEvent.click(button('Guardar'));
    await toast(/Ajustes guardados/);
    expect(db.tables.settings[0].phase).toBe('bulk');
  });
});

describe('durante el entreno', () => {
  it.each([['objetivo del programa', 'targets'], ['avisos en directo', 'live'], ['series de aproximación', 'warmup'], ['mini-player', 'spotify']])('activar %s se apaga, se enciende y se recuerda', async (label, key) => {
    await open();
    const toggle = button(`Activar ${label}`), before = isOn(key);
    fireEvent.click(toggle);
    expect([isOn(key), toggle.classList.contains('on')]).toEqual([!before, !before]);
    fireEvent.click(toggle);
    expect([isOn(key), toggle.classList.contains('on')]).toEqual([before, before]);
  });
});

describe('copia de seguridad', () => {
  it('en Android se guarda en Descargas y dice dónde', async () => {
    await open();
    fireEvent.click(button('Exportar datos (JSON)'));
    await toast(/Descargas/);
    expect(phone.files).toHaveLength(1);
    expect(phone.files[0].name).toMatch(/^iron-log-\d{4}-\d\d-\d\d\.json$/);
    expect(JSON.parse(phone.files[0].text).sessions).toHaveLength(2);
  });
  it('si no se puede exportar, lo dice', async () => {
    await open();
    db.offline = true;
    fireEvent.click(button('Exportar datos (JSON)'));
    await toast(/No se ha podido exportar/);
    expect(phone.files).toEqual([]);
  });
  it('restaurar pregunta con números, y entrenos, rutinas y ajustes se ven en el acto', async () => {
    await open();
    await choose('copia.json', { sessions: [day('2026-05-01')], routines: [{ name: 'Vieja', days: ROUTINE.days, isActive: true }], settings: { bodyWeight: 75 } });
    await toast(/Copia restaurada/);
    expect(confirm.mock.calls[0][0]).toMatch(/1 entreno y 1 rutina.*2 entrenos y 1 rutina/);
    expect(count()).toBe('1');
    expect(value('Peso corporal').value).toBe('75');
    expect(db.tables.routines.map(r => r.name)).toEqual(['Vieja']);
  });
  it('decir que no lo deja todo igual', async () => {
    confirm.mockReturnValue(false);
    await open();
    await choose('copia.json', { sessions: [day('2026-05-01')] });
    expect(count()).toBe('2');
    expect(button('Importar datos (CSV Jefit o JSON)').disabled).toBe(false);
  });
  it('un archivo que no es una copia ni siquiera pregunta', async () => {
    await open();
    await choose('otro.json', { hola: 1 });
    await toast(/Formato inválido/);
    await choose('roto.json', '{roto');
    await toast(/no es una copia/);
    expect(confirm).not.toHaveBeenCalled();
    expect(count()).toBe('2');
  });
  it('si la red falla a medias, avisa y tus entrenos siguen', async () => {
    await open();
    db.fail = (t, a) => a === 'insert';
    await choose('copia.json', { sessions: [day('2026-05-01')] });
    await toast(/No has perdido nada/);
    expect(db.tables.sessions).toHaveLength(2);
  });
});

describe('borrar los entrenos', () => {
  const ask = () => fireEvent.click(button('Borrar todos los entrenos'));
  it('pide confirmación; cancelar no borra', async () => {
    await open();
    ask();
    fireEvent.click(button('Cancelar'));
    expect(db.tables.sessions).toHaveLength(2);
    ask();
    fireEvent.click(button('Borrar'));
    await toast(/Entrenos borrados/);
    expect(count()).toBe('0');
    expect(db.tables.routines).toHaveLength(1);
  });
  it('sin red avisa y no cambia nada', async () => {
    await open();
    ask();
    db.offline = true;
    fireEvent.click(button('Borrar'));
    await toast(/No se han podido borrar/);
    expect(count()).toBe('2');
  });
});
