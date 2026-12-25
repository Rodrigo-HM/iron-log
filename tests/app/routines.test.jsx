import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { RoutinesView } from '../../src/views/RoutinesView';
import { SessionView } from '../../src/views/SessionView';
import { getAllRoutines } from '../../src/adapters/storage';
import { db, resetDb } from '../fakes/supabase';
import { resetPhone } from '../fakes/capacitor';
import { PRESS, ROUTINE } from '../fakes/training';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));

const DIPS = { name: 'Fondos lastrados', type: 'basic', loadType: 'bar', scheme: null, sets: 4, reps: [6, 8] };
const HACK = { name: 'Hack squat', type: 'compound', loadType: 'machine', sets: 4, reps: [6, 8], increment: 5, stack: 'lb', targetRpe: [8, 9], restBetweenSets: 240, supersetNext: true };
let toast;

beforeEach(() => { resetPhone({ native: false }); toast = vi.fn(); vi.stubGlobal('confirm', vi.fn(() => true)); return () => vi.unstubAllGlobals(); });

function Screen({ start }) {
  const [routines, setRoutines] = useState(start);
  return <RoutinesView routines={routines} activeRoutineId={routines.find(r => r.isActive)?.id ?? null} showToast={toast}
    onRoutinesChange={async () => setRoutines(await getAllRoutines())} />;
}
async function open(...routines) {
  resetDb({ routines: routines.map((r, i) => ({ name: r.name, days: r.days, is_active: !!r.isActive, created_at: String(i) })) });
  return render(<Screen start={await getAllRoutines()} />);
}
const one = (...exercises) => ({ name: 'La mía', isActive: true, days: [{ name: 'Lunes', focus: '', exercises }] });
const edit = async (...exercises) => { await open(one(...exercises)); click('Editar'); };
const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
const ex = (i = 0) => document.querySelectorAll('.routine-exercise-row')[i];
const field = (label, i = 0) => within(ex(i)).getByText(label).parentElement.querySelector('input, select');
const set = (el, value) => fireEvent.change(el, { target: { value } });
/** Escribir como en el teclado: borra todo y va letra a letra sobre lo que quede. */
const type = (el, text) => { fireEvent.focus(el); set(el, ''); for (const c of text) set(el, el.value + c); fireEvent.blur(el); };
const drag = (el, px) => {
  fireEvent.touchStart(el, { touches: [{ clientY: 300 }] });
  fireEvent.touchMove(el, { touches: [{ clientY: 300 - px }] });
  fireEvent.touchEnd(el);
};
const save = async () => { click('Guardar rutina'); await waitFor(() => expect(toast).toHaveBeenCalledWith('Rutina guardada ✓')); };
const stored = (i = 0) => db.tables.routines[i];
const storedEx = (i = 0) => stored().days[0].exercises[i];
const cards = () => [...document.querySelectorAll('.routine-card')].map(c => `${c.querySelector('.routine-card-name').textContent}${c.classList.contains('active') ? ' (activa)' : ''}`);

describe('lista de rutinas', () => {
  const TWO = [{ ...ROUTINE, name: 'Verano' }, { ...ROUTINE, name: 'Invierno', isActive: false }];

  it('sin ninguna, la de ejemplo se crea ya activa', async () => {
    await open();
    click('Usar rutina de ejemplo');
    await waitFor(() => expect(cards()).toEqual(['Rutina ejemplo PPL (activa)']));
    expect(stored().days[0].exercises.length).toBeGreaterThan(3);
  });

  it('la primera que te creas queda activa; las siguientes no quitan la que usas', async () => {
    const create = async (name) => {
      click('Crear desde plantilla PPL (editable)');
      set(screen.getByDisplayValue('Mi rutina'), name);
      await save();
    };
    await open();
    await create('La mía');
    await waitFor(() => expect(cards()).toEqual(['La mía (activa)']));
    await create('Otra');
    await waitFor(() => expect(cards()).toHaveLength(2));
    expect(cards()).toContain('La mía (activa)');
    expect(cards()).toContain('Otra');
  });

  it('cambiar de rutina deja activa solo la nueva', async () => {
    await open(...TWO);
    click('Usar esta');
    await waitFor(() => expect(cards()).toEqual(['Verano', 'Invierno (activa)']));
    expect(db.tables.routines.map(r => r.is_active)).toEqual([false, true]);
  });

  it('si la red falla al cambiar, no te quedas sin rutina', async () => {
    await open(...TWO);
    db.fail = (_, action, row) => action === 'update' && row.is_active === true;
    click('Usar esta');
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('Error')));
    expect(db.tables.routines.map(r => r.is_active)).toEqual([true, false]);
  });

  it('borrar pregunta antes', async () => {
    await open(...TWO);
    confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getAllByRole('button', { name: '×' })[1]);
    expect(db.tables.routines).toHaveLength(2);
    fireEvent.click(screen.getAllByRole('button', { name: '×' })[1]);
    await waitFor(() => expect(cards()).toEqual(['Verano (activa)']));
  });
});

describe('editar un ejercicio', () => {
  it('guardar sin tocar nada no cambia nada', async () => {
    await edit(HACK, DIPS, PRESS);
    await save();
    expect(stored().days[0].exercises).toEqual([HACK, DIPS, PRESS]);
  });

  it('las series de un básico sin top set se ven y se cambian', async () => {
    await edit(DIPS);
    expect(field('Series').value).toBe('4');
    type(field('Series'), '5');
    await save();
    expect(storedEx()).toMatchObject({ sets: 5, scheme: null });
  });

  it('pasarlo a Básico lo deja con sus reps de top set, y el entreno se abre', async () => {
    await edit(PRESS);
    set(field('Tipo'), 'basic');
    await save();
    expect(storedEx()).toMatchObject({ type: 'basic', scheme: 'topback', topReps: [4, 6], backReps: [6, 8], backSets: 3 });
    screen.getByRole('button', { name: 'Editar' });
    const view = render(<SessionView day={stored().days[0]} dayIndex={0} sessions={[]} settings={{}} onSave={() => {}} onBack={() => {}} />);
    expect(view.container.querySelector('.exercise-target').textContent).toContain('Top 4-6 · Back 6-8 × 3');
  });

  it('un básico guardado antes sin esas reps tampoco rompe el entreno', async () => {
    resetDb({ routines: [one({ ...PRESS, type: 'basic', scheme: 'topback', topReps: null })] });
    const [{ days: [day] }] = await getAllRoutines();
    render(<SessionView day={day} dayIndex={0} sessions={[]} settings={{}} onSave={() => {}} onBack={() => {}} />);
    expect(document.querySelector('.exercise-target').textContent).toContain('Top 4-6 · Back 6-8 × 3');
  });

  it('cambiar de ejercicio no arrastra el salto, las libras, el esfuerzo ni el descanso del anterior', async () => {
    await edit(HACK, PRESS);
    fireEvent.click(within(ex()).getByTitle('Elegir de la biblioteca'));
    fireEvent.change(screen.getByPlaceholderText('Buscar ejercicio...'), { target: { value: 'press inclinado manc' } });
    fireEvent.click(document.querySelector('.picker-item'));
    await save();
    expect(storedEx()).toMatchObject({ name: 'Press inclinado mancuernas', loadType: 'dumbbell', sets: 3, reps: [8, 10], supersetNext: true });
    for (const k of ['increment', 'stack', 'targetRpe', 'restBetweenSets']) expect(storedEx()).not.toHaveProperty(k);
  });

  it('un ejercicio que no está en la biblioteca se añade con su nombre', async () => {
    await edit(PRESS);
    click('+ Ejercicio');
    fireEvent.focus(within(ex(1)).getByPlaceholderText('Nombre del ejercicio'));
    fireEvent.change(screen.getByPlaceholderText('Buscar ejercicio...'), { target: { value: 'Paseo del oso' } });
    click('+ Añadir «Paseo del oso»');
    await save();
    expect(storedEx(1)).toMatchObject({ name: 'Paseo del oso', type: 'compound', sets: 3, reps: [8, 10] });
  });

  it('las reps se pueden escribir', async () => {
    await edit(PRESS);
    type(field('Reps'), '10-14');
    expect(field('Reps').value).toBe('10-14');
    await save();
    expect(storedEx().reps).toEqual([10, 14]);
  });

  it('unas reps sin sentido no se guardan: vuelve lo que había', async () => {
    await edit(PRESS);
    for (const bad of ['8', '12-8', '0-5', 'hola']) {
      type(field('Reps'), bad);
      expect(field('Reps').value, bad).toBe('8-10');
    }
    await save();
    expect(storedEx().reps).toEqual([8, 10]);
  });

  it('arrastrar las reps parte de las que tienes, aunque no estén en la lista', async () => {
    await edit({ ...PRESS, reps: [10, 14] });
    drag(field('Reps'), 20);
    expect(field('Reps').value).toBe('12-15');
    drag(field('Reps'), -40);
    expect(field('Reps').value).toBe('8-10');
  });

  it('series, descanso y salto se pueden borrar y volver a escribir', async () => {
    await edit(PRESS);
    type(field('Series'), '4');
    type(field('Descanso (seg)'), '200');
    type(field('Salto de peso (kg)'), '0,5');
    await save();
    expect(storedEx()).toMatchObject({ sets: 4, restBetweenSets: 200, increment: 0.5 });
  });

  it('dejar el salto vacío vuelve al automático; series vacías, a las que había', async () => {
    await edit(HACK);
    type(field('Salto de peso (kg)'), '');
    type(field('Series'), '');
    await save();
    expect(storedEx()).not.toHaveProperty('increment');
    expect(storedEx().sets).toBe(4);
  });

  it('esfuerzo objetivo, superserie y pila en libras', async () => {
    await edit({ ...PRESS, loadType: 'machine' });
    set(field('Esfuerzo objetivo'), '9-10');
    fireEvent.click(screen.getByLabelText('Superserie con el siguiente ejercicio'));
    fireEvent.click(screen.getByLabelText(/Pila en libras/));
    await save();
    expect(storedEx()).toMatchObject({ targetRpe: [9, 10], supersetNext: true, stack: 'lb' });
    click('Editar');
    set(field('Esfuerzo objetivo'), '');
    fireEvent.click(screen.getByLabelText(/Pila en libras/));
    click('Guardar rutina');
    await waitFor(() => expect(storedEx()).not.toHaveProperty('stack'));
    expect(storedEx()).not.toHaveProperty('targetRpe');
  });
});

describe('días', () => {
  it('un ejercicio sin nombre no se guarda', async () => {
    await edit(PRESS);
    click('+ Ejercicio');
    await save();
    expect(stored().days[0].exercises.map(e => e.name)).toEqual(['Press inclinado']);
  });

  it('no deja guardar una rutina sin nombre, con un día sin nombre o sin ejercicios', async () => {
    await open();
    click('Crear en blanco');
    const can = () => !screen.getByRole('button', { name: 'Guardar rutina' }).disabled;
    expect(can()).toBe(false);
    set(screen.getByPlaceholderText(/PPL Volumen/), 'Nueva');
    set(screen.getByPlaceholderText(/Nombre del día/), 'Lunes');
    expect(can()).toBe(false);
    set(screen.getByPlaceholderText('Nombre del ejercicio'), 'Sentadilla');
    expect(can()).toBe(true);
    click('+ Día');
    expect(can()).toBe(false);
  });

  it('el foco del día sale de sus ejercicios', async () => {
    await edit(PRESS);
    set(within(ex()).getByPlaceholderText('Nombre del ejercicio'), 'Curl barra');
    await save();
    expect(stored().days[0].focus).toBe('Bíceps');
  });

  it('salir con cambios sin guardar pregunta; sin cambios, no', async () => {
    await edit(PRESS);
    click('← Atrás');
    expect(confirm).not.toHaveBeenCalled();
    click('Editar');
    type(field('Series'), '5');
    confirm.mockReturnValueOnce(false);
    click('← Atrás');
    expect(field('Series').value).toBe('5');
    click('← Atrás');
    expect(cards()).toEqual(['La mía (activa)']);
    expect(storedEx().sets).toBe(3);
  });

  it('si no se puede guardar, sigues en el editor con tus cambios', async () => {
    await edit(PRESS);
    type(field('Series'), '5');
    db.offline = true;
    click('Guardar rutina');
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('Error al guardar')));
    expect(field('Series').value).toBe('5');
  });
});

describe('biblioteca', () => {
  const search = async (text) => {
    await edit(PRESS);
    fireEvent.click(within(ex()).getByTitle('Elegir de la biblioteca'));
    set(screen.getByPlaceholderText('Buscar ejercicio...'), text);
  };

  it('se puede ver cómo se hace antes de elegirlo, y elegirlo desde la ficha', async () => {
    await search('hack');
    click('Cómo se hace Hack squat');
    expect(field('Carga').value).toBe('bar');
    click('Elegir');
    expect(screen.queryByRole('dialog')).toBeNull();
    await save();
    expect(storedEx()).toMatchObject({ name: 'Hack squat', loadType: 'machine' });
  });

  it('cerrar la ficha no elige nada y vuelve a la lista', async () => {
    await search('hack');
    click('Cómo se hace Hack squat');
    fireEvent.click(document.querySelector('.sheet-back'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelectorAll('.picker-item')).toHaveLength(1);
  });

  it('deja añadir uno propio aunque salgan parecidos, pero no si ya existe con ese nombre', async () => {
    await search('hack');
    fireEvent.click(screen.getByText('+ Añadir «hack»'));
    await save();
    expect(storedEx().name).toBe('hack');
  });

  it('no ofrece crear uno que ya está', async () => {
    await search('HACK SQUAT');
    expect(screen.queryByText(/Añadir «/)).toBeNull();
  });
});
