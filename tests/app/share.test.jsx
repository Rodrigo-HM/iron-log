import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../../src/App';
import { ask } from '../../src/components/ask';
import { packRoutine } from '../../src/domain/share';
import { OTHER, USER, db, enter, resetDb } from '../fakes/supabase';
import { resetPhone } from '../fakes/capacitor';
import { CURL, PRESS, ROUTINE } from '../fakes/training';

vi.mock('../../src/components/ask', () => ({ ask: vi.fn(async () => true) }));
vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const TOKEN = 'cd'.repeat(32);
const LINK = `https://iron-log-peach.vercel.app/#rutina=${TOKEN}`;
const button = (name) => screen.getByRole('button', { name });
const press = (el) => act(async () => { fireEvent.click(el); });
const toast = () => document.querySelector('.toast')?.textContent ?? '';
const sheet = () => within(screen.getByRole('dialog'));
const MINE = { name: ROUTINE.name, days: ROUTINE.days, is_active: true, created_at: '0' };
const GIFT = packRoutine({ name: 'Fuerza en casa', days: [{ name: 'Único', exercises: [PRESS, CURL] }] });
const TITLE = 'Te han pasado una rutina';

beforeEach(() => {
  resetPhone({ native: false });
  resetDb({ routines: [MINE] });
  sessionStorage.clear();
  history.replaceState(null, '', '/');
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] }));
  ask.mockReset();
  window.scrollTo = () => {};
  return () => { vi.unstubAllGlobals(); delete navigator.clipboard; delete navigator.share; };
});

describe('mandar una rutina', () => {
  let writeText;
  beforeEach(() => {
    writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    db.rpc.share_routine = vi.fn(({ p_routine_id }) => {
      (db.tables.shared_routines ??= []).push({ user_id: db.user.id, routine_id: p_routine_id });
      return TOKEN;
    });
  });
  async function open() {
    render(<App />);
    await press(await screen.findByRole('button', { name: 'Rutinas' }));
    await press(document.querySelector('.using-open'));
    await press(button('Compartir rutina'));
  }

  it('dice qué se ve y qué no, y manda el enlace solo con lo que se puede compartir', async () => {
    await open();
    expect(sheet().getByText(/pesos.*historial/).parentElement.textContent).toMatch(/^No se ven/);
    expect(sheet().queryByRole('button', { name: 'Cerrar' })).toBeNull(); // un solo botón grande
    expect(db.rpc.share_routine).not.toHaveBeenCalled();
    await press(sheet().getByRole('button', { name: 'Mandar el enlace' }));
    expect(writeText).toHaveBeenCalledWith(LINK);
    const { p_routine_id, p_name, p_days } = db.rpc.share_routine.mock.calls[0][0];
    expect([p_routine_id, p_name]).toEqual([db.tables.routines[0].id, 'Rutina de prueba']);
    expect(JSON.stringify(p_days)).not.toMatch(/stack|increment/);
    expect(sheet().getByText(LINK)).toBeTruthy();
    expect(toast()).toMatch(/copiado/);
  });

  it('mandarlo otra vez sin cerrar no crea otro enlace', async () => {
    await open();
    await press(sheet().getByRole('button', { name: 'Mandar el enlace' }));
    await press(sheet().getByRole('button', { name: 'Mandar el enlace' }));
    expect(db.rpc.share_routine).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledTimes(2);
  });

  it('dos toques seguidos no crean dos enlaces', async () => {
    await open();
    const send = sheet().getByRole('button', { name: 'Mandar el enlace' });
    await act(async () => { fireEvent.click(send); fireEvent.click(send); });
    expect(db.rpc.share_routine).toHaveBeenCalledTimes(1);
  });

  it('con el menú del móvil, el texto habla de la rutina y no de una invitación', async () => {
    navigator.share = vi.fn(async () => {});
    await open();
    await press(sheet().getByRole('button', { name: 'Mandar el enlace' }));
    expect(navigator.share.mock.calls[0][0]).toMatchObject({ url: LINK, text: expect.stringContaining('«Rutina de prueba»') });
    expect(navigator.share.mock.calls[0][0].text).not.toMatch(/invit/i);
  });

  it('si el móvil no deja compartir ni copiar, el enlace queda a la vista', async () => {
    writeText.mockRejectedValue(new Error('no'));
    await open();
    await press(sheet().getByRole('button', { name: 'Mandar el enlace' }));
    expect(sheet().getByText(LINK)).toBeTruthy();
    expect(toast()).toMatch(/mantén pulsado/);
  });

  it('«Dejar de compartir» solo sale si hay enlace, pregunta y apaga los de esa rutina', async () => {
    await open();
    expect(sheet().queryByRole('button', { name: /Dejar de compartir/ })).toBeNull();
    db.tables.shared_routines = [{ user_id: USER.id, routine_id: 'otra' }];
    await press(sheet().getByRole('button', { name: 'Mandar el enlace' }));
    ask.mockResolvedValueOnce(false);
    await press(sheet().getByRole('button', { name: /Dejar de compartir/ }));
    expect(db.tables.shared_routines).toHaveLength(2);
    await press(sheet().getByRole('button', { name: /Dejar de compartir/ }));
    expect(db.tables.shared_routines.map(r => r.routine_id)).toEqual(['otra']);
    expect(sheet().queryByText(LINK)).toBeNull();
    expect(sheet().queryByRole('button', { name: /Dejar de compartir/ })).toBeNull();
  });

  it('al volver otro día se puede apagar', async () => {
    db.tables.shared_routines = [{ user_id: USER.id, routine_id: db.tables.routines[0].id }];
    await open();
    expect(await sheet().findByRole('button', { name: /Dejar de compartir/ })).toBeTruthy();
  });

  it('sin red lo dice y no enseña ningún enlace', async () => {
    await open();
    db.offline = true;
    await press(sheet().getByRole('button', { name: 'Mandar el enlace' }));
    expect(toast()).toMatch(/No se ha podido crear/);
    expect(sheet().queryByText(LINK)).toBeNull();
  });

  it('una del catálogo sin guardar no se comparte', async () => {
    render(<App />);
    await press(await screen.findByRole('button', { name: 'Rutinas' }));
    await press(screen.getByRole('tab', { name: 'Catálogo' }));
    await press(button(/^Torso y pierna/));
    expect(screen.queryByRole('button', { name: 'Compartir rutina' })).toBeNull();
  });
});

describe('abrir el enlace', () => {
  const arrive = () => { history.replaceState(null, '', `/#rutina=${TOKEN}`); };
  beforeEach(() => { db.rpc.shared_routine = vi.fn(({ p_token }) => (p_token === TOKEN ? structuredClone(GIFT) : null)); });

  it('enseña la rutina y la copia sin activar: la que usas no cambia', async () => {
    arrive();
    render(<App />);
    await screen.findByText('Fuerza en casa');
    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(location.hash).toBe('');
    expect(document.querySelector('.full .ex-list').textContent).toMatch(/Press inclinado3 × 8-10/);
    await press(button('Copiar a mis rutinas'));
    expect(db.tables.routines.map(r => [r.name, r.is_active])).toEqual([['Rutina de prueba', true], ['Fuerza en casa', false]]);
    expect(toast()).toMatch(/Copiada/);
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(document.querySelector('.using h2').textContent).toBe('Rutina de prueba');
    expect(button(/^Fuerza en casa/).textContent).toMatch(/Te la pasaron/);
  });

  it('sin haber entrado: lo dice, y al entrar sale la rutina aunque se haya ido a Google y vuelto', async () => {
    db.user = null;
    arrive();
    const { unmount } = render(<App />);
    await screen.findByText(new RegExp(TITLE));
    expect(db.rpc.shared_routine).not.toHaveBeenCalled();
    unmount();
    history.replaceState(null, '', '/?code=abc');
    render(<App />);
    await screen.findByRole('button', { name: 'Entrar' });
    await act(async () => enter(USER));
    await screen.findByText('Fuerza en casa');
  });

  it('al cerrarla no vuelve a salir', async () => {
    arrive();
    const { unmount } = render(<App />);
    await screen.findByText('Fuerza en casa');
    await press(button('Volver'));
    expect(screen.queryByText(TITLE)).toBeNull();
    unmount();
    render(<App />);
    await screen.findByRole('button', { name: 'Rutinas' });
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(db.tables.routines).toHaveLength(1);
  });

  it('con la app ya abierta también', async () => {
    render(<App />);
    await screen.findByRole('button', { name: 'Rutinas' });
    await act(async () => { arrive(); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    await screen.findByText('Fuerza en casa');
  });

  it('un enlace apagado o falso lo dice y no enseña nada', async () => {
    db.rpc.shared_routine = () => null;
    arrive();
    render(<App />);
    expect(await screen.findByText(/ya no vale/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copiar a mis rutinas' })).toBeNull();
  });

  it('una rutina manipulada no rompe la app', async () => {
    db.rpc.shared_routine = () => ({ name: 'X', days: [{ name: 'A', exercises: [{ ...PRESS, reps: 'x' }] }] });
    arrive();
    render(<App />);
    expect(await screen.findByText(/ya no vale/)).toBeTruthy();
  });

  it('sin red no dice que el enlace esté mal, y deja reintentar', async () => {
    const ok = db.rpc.shared_routine;
    delete db.rpc.shared_routine;
    arrive();
    render(<App />);
    await screen.findByText(/Sin conexión/);
    db.rpc.shared_routine = ok;
    await press(button('Reintentar'));
    await screen.findByText('Fuerza en casa');
  });

  it('si falla al copiar, la rutina sigue ahí', async () => {
    arrive();
    render(<App />);
    await screen.findByText('Fuerza en casa');
    db.fail = (_, action) => action === 'insert';
    await press(button('Copiar a mis rutinas'));
    expect(toast()).toMatch(/no se ha copiado/i);
    db.fail = null;
    await press(button('Copiar a mis rutinas'));
    expect(db.tables.routines).toHaveLength(2);
  });

  it('si ya la tienes, lo dice en vez de duplicarla', async () => {
    db.tables.routines.push({ ...MINE, id: 'r7', user_id: USER.id, name: 'Mi versión', days: GIFT.days, is_active: false, created_at: '1' });
    arrive();
    render(<App />);
    await screen.findByText(/Ya la tienes.*«Mi versión»/);
    expect(screen.queryByRole('button', { name: 'Copiar a mis rutinas' })).toBeNull();
  });

  it('las rutinas de otra cuenta del mismo móvil no cuentan', async () => {
    db.tables.routines.push({ ...MINE, id: 'r8', user_id: OTHER.id, days: GIFT.days });
    arrive();
    render(<App />);
    await screen.findByRole('button', { name: 'Copiar a mis rutinas' });
  });

  it('sin rutina ninguna también se puede copiar', async () => {
    db.tables.routines = [];
    arrive();
    render(<App />);
    await press(await screen.findByRole('button', { name: 'Copiar a mis rutinas' }));
    await waitFor(() => expect(button(/^Fuerza en casa/)).toBeTruthy());
    expect(db.tables.routines[0].is_active).toBe(false);
  });

  it('entrenando: al cerrarla sigues en tu entreno', async () => {
    render(<App />);
    await press(await screen.findByRole('button', { name: /Empezar|Empuje/ }));
    const here = document.body.textContent;
    expect(here).toContain('Press inclinado');
    await act(async () => { arrive(); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    await screen.findByText('Fuerza en casa');
    await press(within(screen.getByText(TITLE).closest('.full')).getByRole('button', { name: 'Volver' }));
    expect(document.body.textContent).toContain('Press inclinado');
    expect(screen.queryByRole('button', { name: 'Rutinas' })).toBeNull();
  });
});
