import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../../src/App';
import { ask } from '../../src/components/ask';
import { isOn } from '../../src/adapters/preferences';
import { db, resetDb } from '../fakes/supabase';
import { phone, resetPhone } from '../fakes/capacitor';
import { ROUTINE, session } from '../fakes/training';

vi.mock('../../src/components/ask', () => ({ ask: vi.fn(async () => true) }));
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
  ask.mockReset();
  window.scrollTo = () => {};
  return () => vi.unstubAllGlobals();
});

const button = (name) => screen.getByRole('button', { name });
const row_ = (name) => button(new RegExp(`^${name}`));
const sheet = () => within(screen.getByRole('dialog'));
const done = () => fireEvent.click(sheet().getByRole('button', { name: /^(Listo|Cerrar)$/ }));
const inCopies = (name) => { if (!screen.queryByRole('dialog')) fireEvent.click(row_('Copia de seguridad')); return sheet().getByRole('button', { name }); };
const toast = (text) => waitFor(() => expect(document.querySelector('.toast').textContent).toMatch(text));
const count = () => { const n = inCopies(/Guardar una copia/) && sheet().getByText(/entrenos? guardados?/).textContent; done(); return n.match(/^\d+/)[0]; };
async function open() {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Perfil' }));
  await screen.findByRole('button', { name: 'Apuntar peso' });
  fireEvent.click(button('Ajustes'));
  await waitFor(() => expect(count()).toBe('2'));
}
const choose = (name, content) => (inCopies(/Recuperar una copia/), act(async () => {
  const file = new File([typeof content === 'string' ? content : JSON.stringify(content)], name);
  file.text ??= async () => (typeof content === 'string' ? content : JSON.stringify(content));
  fireEvent.change(document.querySelector('input[type=file]'), { target: { files: [file] } });
}));

describe('tu plan', () => {
  it('fase y días por semana se eligen en un panel y quedan guardados', async () => {
    await open();
    expect(row_('Fase').textContent).toMatch(/Definición/);
    fireEvent.click(row_('Fase'));
    fireEvent.click(sheet().getByRole('radio', { name: /Mantenimiento/ }));
    done();
    expect(row_('Fase').textContent).toMatch(/Mantenimiento/);
    fireEvent.click(row_('Días por semana'));
    fireEvent.click(sheet().getByRole('option', { name: '5' }));
    done();
    await waitFor(() => expect(db.tables.settings[0]).toMatchObject({ phase: 'maintenance', weekly_goal: 5, height: 170 }));
    expect(screen.queryByText(/inicio definición/i)).toBeNull();
  });
  it('sin red avisa de que no se ha guardado', async () => {
    await open();
    db.offline = true;
    fireEvent.click(row_('Fase'));
    fireEvent.click(sheet().getByRole('radio', { name: /Volumen/ }));
    await toast(/no se ha guardado/);
  });
  it('se vuelve al perfil', async () => {
    await open();
    fireEvent.click(button('Volver al perfil'));
    expect(screen.getByRole('heading', { name: 'Perfil' })).toBeTruthy();
  });
});

describe('durante el entreno', () => {
  it.each([['Objetivo del programa', 'targets'], ['Avisos en directo', 'live'], ['Series de aproximación', 'warmup'], ['Mini-player Spotify', 'spotify']])('%s se apaga, se enciende y se recuerda', async (label, key) => {
    await open();
    if (key === 'spotify') fireEvent.click(row_('Spotify'));
    const toggle = screen.getByRole('switch', { name: label }), before = isOn(key);
    const state = () => [isOn(key), toggle.getAttribute('aria-checked') === 'true'];
    fireEvent.click(toggle);
    expect(state()).toEqual([!before, !before]);
    fireEvent.click(toggle);
    expect(state()).toEqual([before, before]);
  });
  it('las reglas de los pesos se pueden leer', async () => {
    await open();
    fireEvent.click(row_('Cómo decide la app los pesos'));
    expect(sheet().getByText('Todas al tope')).toBeTruthy();
  });
  it('ya no hay botón para probar los pitidos', async () => {
    await open();
    expect(screen.queryByText('Probar los pitidos')).toBeNull();
  });
});

describe('copia de seguridad', () => {
  it('en Android se guarda en Descargas y dice dónde', async () => {
    await open();
    fireEvent.click(inCopies(/Guardar una copia/));
    await toast(/Descargas/);
    expect(phone.files).toHaveLength(1);
    expect(phone.files[0].name).toMatch(/^iron-log-\d{4}-\d\d-\d\d\.json$/);
    expect(JSON.parse(phone.files[0].text).sessions).toHaveLength(2);
  });
  it('si no se puede exportar, lo dice', async () => {
    await open();
    db.offline = true;
    fireEvent.click(inCopies(/Guardar una copia/));
    await toast(/No se ha podido exportar/);
    expect(phone.files).toEqual([]);
  });
  it('restaurar pregunta con números, y entrenos, rutinas y ajustes se ven en el acto', async () => {
    await open();
    await choose('copia.json', { sessions: [day('2026-05-01')], routines: [{ name: 'Vieja', days: ROUTINE.days, isActive: true }], settings: { bodyWeight: 75 } });
    await toast(/Copia restaurada/);
    expect(ask.mock.calls[0][0].text).toMatch(/1 entreno y 1 rutina.*2 entrenos y 1 rutina/);
    expect(count()).toBe('1');
    fireEvent.click(button('Volver al perfil'));
    expect(document.querySelector('.weight-now').textContent).toMatch(/75 kg/);
    expect(db.tables.routines.map(r => r.name)).toEqual(['Vieja']);
  });
  it('decir que no lo deja todo igual', async () => {
    ask.mockResolvedValue(false);
    await open();
    await choose('copia.json', { sessions: [day('2026-05-01')] });
    expect(count()).toBe('2');
    expect(inCopies(/Recuperar una copia/).disabled).toBe(false);
  });
  it('un archivo que no es una copia ni siquiera pregunta', async () => {
    await open();
    await choose('otro.json', { hola: 1 });
    await toast(/Formato inválido/);
    await choose('roto.json', '{roto');
    await toast(/no es una copia/);
    expect(ask).not.toHaveBeenCalled();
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
  const ask = () => fireEvent.click(inCopies(/Borrar todos los entrenos/));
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

describe('música en el reloj', () => {
  const sentAt = (over) => JSON.stringify({ title: 'Uno', art: true, ok: true, at: new Date(2026, 5, 10, 18, 5).getTime(), ...over });
  const row = () => screen.findByRole('switch', { name: /^Música en el reloj/ });
  const hint = () => screen.getByRole('switch', { name: /^Música en el reloj/ }).parentElement.textContent;
  const at = async (music) => { Object.assign(phone.music, music); await open(); await row(); };

  it('dice qué suena y qué se mandó al reloj', async () => {
    await at({ playing: 'Dos', last: sentAt() });
    expect(hint()).toMatch('Suena ahora: Dos. Mandada al reloj: Uno, a las 18:05');
    expect(hint()).not.toMatch('carátula');
  });

  it('avisa si fue sin carátula', async () => {
    await at({ last: sentAt({ art: false }) });
    expect(hint()).toMatch('Mandada al reloj: Uno, a las 18:05, sin carátula');
  });

  it('avisa si no se pudo mandar', async () => {
    await at({ last: sentAt({ ok: false }) });
    expect(hint()).toMatch('No se pudo mandar al reloj: Uno, a las 18:05');
  });

  it('sin nada mandado, explica cómo se pasa de canción', async () => {
    await at({});
    expect(hint()).toMatch('Desliza a la izquierda en el reloj');
  });
});
