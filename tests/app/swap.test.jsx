import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../../src/App';
import { SessionView } from '../../src/views/SessionView';
import { cancelRest } from '../../src/adapters/restTimer';
import { saveActiveSession } from '../../src/adapters/storage';
import { db, resetDb } from '../fakes/supabase';
import { pressBack, resetPhone } from '../fakes/capacitor';
import { CURL, isoDaysAgo, PRESS, ROUTINE, ROW, same, session } from '../fakes/training';

// Cambiar, dejar para luego, saltar y añadir ejercicios con el entreno en marcha.
vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('@capacitor/app', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
vi.mock('../../src/components/SpotifyMiniPlayer', () => ({ SpotifyMiniPlayer: () => null }));
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const DB = 'Press inclinado mancuernas';
const DAY = { name: 'Torso', exercises: [PRESS, ROW, CURL] };
const HISTORY = [
  session(isoDaysAgo(7), 0, { [PRESS.name]: same(3, 60, 9, 'hard'), [ROW.name]: same(3, 50, 9, 'hard'), [CURL.name]: same(3, 20, 11, 'hard') }),
  session(isoDaysAgo(20), 2, { [DB]: same(3, 26, 9, 'hard') }),
];

let onSave, onKeep;
beforeEach(() => {
  resetPhone({ native: false }); resetDb(); onSave = vi.fn(); onKeep = vi.fn();
  window.scrollTo = () => {}; Element.prototype.scrollIntoView = () => {};
});
afterEach(async () => { await cancelRest(); vi.unstubAllGlobals(); });

const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
const open = (props = {}) => render(
  <SessionView day={DAY} days={[DAY]} dayIndex={0} sessions={HISTORY} settings={{ phase: 'cut', bodyWeight: 80 }} onSave={onSave} onKeepChanges={onKeep} onBack={() => {}} {...props} />,
);
const start = (props) => { const v = open(props); click('Iniciar entrenamiento'); return v; };
const cards = () => [...document.querySelectorAll('.exercise-card')];
const names = () => cards().map(c => c.querySelector('.exercise-name').textContent);
const openAt = () => cards().findIndex(c => c.classList.contains('expanded'));
const row = (ex, si) => cards()[ex].querySelectorAll('.set-block')[si];
const shown = (ex, si) => [...row(ex, si).querySelectorAll('.set-input')].map(x => x.textContent);
const doSet = (ex, si, how = 'Justo') => { fireEvent.click(within(row(ex, si)).getByText(new RegExp(how))); fireEvent.click(row(ex, si).querySelector('.set-done-btn')); };
const saved = () => JSON.parse(localStorage.getItem('iron_log_active_session'));
const pick = (name) => fireEvent.click([...document.querySelectorAll('.picker-item')].find(b => b.querySelector('.picker-item-name').firstChild.textContent === name));
const swapFor = (name) => { click('Cambiar'); click(/Hacer otro en su lugar/); pick(name); };
const finish = () => { click('Guardar sesión'); click('Terminar y guardar'); return onSave.mock.calls[0][0]; };

describe('hacer otro en su lugar', () => {
  it('ofrece primero lo ya hecho de ese músculo, con su última vez, y no lo de hoy', () => {
    start();
    click('Cambiar');
    click(/Hacer otro en su lugar/);
    const items = [...document.querySelectorAll('.picker-item-name')].map(x => x.textContent);
    expect(items[0]).toBe(`${DB}Última vez: 26 kg × 9 · 9 · 9`);
    expect(items).not.toContain(PRESS.name);
    click('Ver todos los ejercicios');
    expect(document.querySelectorAll('.picker-item').length).toBeGreaterThan(50);
  });

  it('sale con su propio peso y se apunta igual', () => {
    start();
    swapFor(DB);
    expect(names()).toEqual([DB, ROW.name, CURL.name]);
    expect(cards()[0].textContent).toContain('Hoy, en vez de Press inclinado');
    expect(shown(0, 0)).toEqual(['26', '10']);
    doSet(0, 0);
    expect(saved().session.exercises[0].sets[0]).toEqual({ kg: '26', reps: '10', effort: 'hard' });
    expect(saved().timer).toMatchObject({ seconds: 180, exIdx: 0 });
  });

  it('a mitad: lo hecho se queda en el suyo y el descanso pasa al nuevo', () => {
    start();
    doSet(0, 0);
    swapFor(DB);
    expect(names()).toEqual([PRESS.name, DB, ROW.name, CURL.name]);
    expect(cards()[0].textContent).toContain('1 serie hecha');
    expect(cards()[0].classList.contains('skipped')).toBe(false); // tachado, solo si no ha hecho nada
    expect([openAt(), saved().timer.exIdx, saved().expandedIdx]).toEqual([1, 1, 1]);
    expect(cards()[1].querySelector('.rest-timer')).toBeTruthy();
    expect(cards()[1].querySelectorAll('.set-block')).toHaveLength(2);
  });

  it('al volver a la app sigue cambiado, con su peso', () => {
    const v = start();
    swapFor(DB);
    v.unmount();
    open();
    expect(names()[0]).toBe(DB);
    expect(shown(0, 0)).toEqual(['26', '10']);
  });

  it('se puede volver al de la rutina', () => {
    start();
    swapFor(DB);
    click('Cambiar');
    click(/Hacer otro en su lugar/);
    expect(document.querySelector('.picker-section-label').textContent).toBe('El de tu rutina');
    pick(PRESS.name);
    expect(names()[0]).toBe(PRESS.name);
    expect(cards()[0].textContent).not.toContain('Hoy, en vez de');
    expect(shown(0, 0)).toEqual(['60', '10']);
  });

  it('buscar encuentra cualquiera, y uno propio', () => {
    start();
    click('Cambiar');
    click(/Hacer otro en su lugar/);
    fireEvent.change(screen.getByPlaceholderText('Buscar ejercicio...'), { target: { value: 'Mi press raro' } });
    click('Crear «Mi press raro»');
    click('Barra');
    fireEvent.click(within(screen.getByRole('group', { name: 'Músculos principales' })).getByRole('button', { name: 'Pecho' }));
    click('Crear');
    expect(names()[0]).toBe('Mi press raro');
    expect(cards()[0].querySelectorAll('.set-block')).toHaveLength(3);
  });
});

describe('dejarlo para luego y saltarlo', () => {
  it('pasa al final y se abre el siguiente', () => {
    start();
    click('Cambiar');
    click(/Dejarlo para luego/);
    expect(names()).toEqual([ROW.name, CURL.name, PRESS.name]);
    expect(openAt()).toBe(0);
    expect(cards()[2].textContent).toContain('dejado para luego');
    expect(shown(0, 0)).toEqual(['50', '10']);
  });

  it('descansando: el descanso sigue, en el que toca ahora', () => {
    start();
    doSet(0, 0);
    const { endAt } = saved().timer;
    click('Cambiar');
    click(/Dejarlo para luego/);
    expect(saved().timer).toMatchObject({ exIdx: 0, endAt });
    expect(cards()[0].querySelector('.rest-timer')).toBeTruthy();
    fireEvent.click(cards()[2].querySelector('.exercise-header'));
    expect(row(2, 1).classList.contains('set-active')).toBe(true);
  });

  it('el último no se puede dejar para luego', () => {
    start();
    fireEvent.click(cards()[2].querySelector('.exercise-header'));
    click('Cambiar');
    expect(screen.queryByRole('button', { name: /Dejarlo para luego/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Saltarlo hoy/ })).toBeTruthy();
  });

  it('saltado se ve, no se guarda y se recupera', () => {
    start();
    click('Cambiar');
    click(/Saltarlo hoy/);
    expect(openAt()).toBe(1);
    expect(cards()[0].textContent).toContain('Saltado hoy');
    click('Hacerlo');
    expect([openAt(), shown(0, 0)]).toEqual([0, ['60', '10']]);
    click('Cambiar');
    click(/Saltarlo hoy/);
    doSet(1, 0);
    expect(finish().exercises.map(e => e.name)).toEqual([ROW.name]);
    // El diario pregunta por el principal que ha hecho, no por el saltado.
    expect(JSON.parse(localStorage.getItem('iron_log_diary_todo'))[0].mainExercise).toBe(ROW.name);
  });
});

describe('cuándo se puede', () => {
  it('no antes de empezar, ni con el ejercicio acabado, ni corrigiendo uno guardado', () => {
    const v = open();
    expect(screen.queryByRole('button', { name: 'Cambiar' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Añadir un ejercicio/ })).toBeNull();
    click('Iniciar entrenamiento');
    [0, 1, 2].forEach(si => doSet(0, si));
    fireEvent.click(cards()[0].querySelector('.exercise-header'));
    expect(screen.queryByRole('button', { name: 'Cambiar' })).toBeNull();
    v.unmount();
    localStorage.clear();
    start({ existingSession: HISTORY[0] });
    expect(screen.queryByRole('button', { name: 'Cambiar' })).toBeNull();
  });
  it('cerrar el panel no cambia nada', () => {
    start();
    click('Cambiar');
    click('Cancelar');
    expect(document.querySelector('.picker-overlay')).toBeNull();
    expect(names()).toEqual([PRESS.name, ROW.name, CURL.name]);
  });
});

describe('al terminar', () => {
  it('por defecto, solo hoy: la rutina no se toca', () => {
    start();
    swapFor(DB);
    doSet(0, 0);
    click('Guardar sesión');
    expect(document.querySelector('.deload-modal').textContent).toContain(`Hoy has hecho ${DB} en vez de ${PRESS.name}`);
    expect(screen.getByRole('button', { name: 'Solo hoy' }).getAttribute('aria-pressed')).toBe('true');
    click('Terminar y guardar');
    expect(onSave.mock.calls[0][0].exercises[0]).toMatchObject({ name: DB, insteadOf: PRESS.name });
    expect(onKeep).not.toHaveBeenCalled();
  });
  it('«Siempre» lo deja en la rutina', () => {
    start();
    swapFor(DB);
    doSet(0, 0);
    click('Guardar sesión');
    click('Siempre');
    click('Terminar y guardar');
    expect(onKeep).toHaveBeenCalledTimes(1);
    expect(onKeep.mock.calls[0][0]).toBe(0);
    expect(onKeep.mock.calls[0][1]).toMatchObject([{ insteadOf: PRESS.name, def: { name: DB, sets: 3, reps: [8, 10] } }]);
  });
  it('uno añadido también pregunta; sin cambios, no', () => {
    start();
    doSet(0, 0);
    click('Guardar sesión');
    expect(screen.queryByRole('button', { name: 'Siempre' })).toBeNull();
    click('Seguir entrenando');
    click('+ Añadir un ejercicio');
    fireEvent.change(screen.getByPlaceholderText('Buscar ejercicio...'), { target: { value: 'cruce de poleas' } });
    pick('Cruce de poleas');
    expect([names().at(-1), openAt()]).toEqual(['Cruce de poleas', 0]);
    expect(cards()[3].textContent).toContain('Añadido hoy');
    fireEvent.click(cards()[3].querySelector('.exercise-header'));
    const cell = (k) => row(3, 0).querySelectorAll('.set-input')[k];
    [15, 12].forEach((v, k) => { fireEvent.click(cell(k)); fireEvent.change(cell(k), { target: { value: String(v) } }); fireEvent.blur(cell(k)); });
    doSet(3, 0);
    click('Guardar sesión');
    expect(document.querySelector('.deload-modal').textContent).toContain('Hoy has añadido Cruce de poleas');
  });
});

describe('en la app entera', () => {
  const soon = { timeout: 4000 };
  const run = async ({ offline = false } = {}) => {
    resetPhone();
    resetDb({
      routines: [{ name: ROUTINE.name, days: ROUTINE.days, is_active: true, created_at: '1' }],
      sessions: HISTORY.map(s => ({ date: s.date, workout_id: s.workoutId, exercises: s.exercises })),
      settings: [{ phase: 'cut', body_weight: 80, weekly_goal: 3 }],
    });
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] }));
    const { buildEmptySession } = await import('../../src/domain/watchBrain');
    saveActiveSession({ dayIndex: 0, session: buildEmptySession(ROUTINE.days[0], 0), elapsed: 60, expandedIdx: 0, timer: null, lastInteractionAt: Date.now() });
    render(<App />);
    const disc = await waitFor(() => { const d = document.querySelector('.tab-disc'); expect(d).toBeTruthy(); return d; }, soon);
    await waitFor(() => { fireEvent.click(disc); expect(document.querySelector('.session-title')).toBeTruthy(); }, soon);
    if (offline) db.fail = (table, action) => table === 'routines' && action === 'update';
  };
  const always = () => { swapFor(DB); doSet(0, 0); click('Guardar sesión'); click('Siempre'); click('Terminar y guardar'); };
  const inRoutine = () => db.tables.routines[0].days.map(d => d.exercises.map(e => e.name));

  it('«Siempre» cambia ese día de la rutina y deja los demás igual', async () => {
    await run();
    always();
    await waitFor(() => expect(inRoutine()[0]).toEqual([DB, CURL.name]), soon);
    expect(inRoutine().slice(1)).toEqual([['Sentadilla'], [ROW.name]]);
  });
  it('sin conexión, el entreno se guarda y avisa de que la rutina no ha cambiado', async () => {
    await run({ offline: true });
    always();
    expect(await screen.findByText(/la rutina no ha cambiado/, {}, soon)).toBeTruthy();
    expect(inRoutine()[0]).toEqual([PRESS.name, CURL.name]);
  });
  it('el atrás del móvil cierra el panel sin salir del entreno', async () => {
    await run();
    click('Cambiar');
    await pressBack();
    await waitFor(() => expect(document.querySelector('.picker-overlay')).toBeNull());
    expect(document.querySelector('.session-title')).toBeTruthy();
  });
});
