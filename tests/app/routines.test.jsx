import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMemo, useState } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { RoutinesView } from '../../src/views/RoutinesView';
import { SessionView } from '../../src/views/SessionView';
import { OwnExercises } from '../../src/components/ownExercises';
import { hideOwn, putOwn } from '../../src/domain/own';
import { getAllRoutines } from '../../src/adapters/storage';
import { db, resetDb } from '../fakes/supabase';
import { resetPhone } from '../fakes/capacitor';
import { PRESS, ROUTINE } from '../fakes/training';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));

const DIPS = { name: 'Fondos lastrados', type: 'basic', loadType: 'bar', scheme: null, sets: 4, reps: [6, 8] };
const HACK = { name: 'Hack squat', type: 'compound', loadType: 'machine', sets: 4, reps: [6, 8], increment: 5, stack: 'lb', targetRpe: [8, 9], restBetweenSets: 240, supersetNext: true };
let toast;

beforeEach(() => { resetPhone({ native: false }); toast = vi.fn(); });

let settings;
function Screen({ start, from }) {
  const [routines, setRoutines] = useState(start);
  const [own, setOwn] = useState([]);
  const exercises = useMemo(() => ({ own, onSave: async (ex, before, { off } = {}) => { setOwn(off ? hideOwn(own, before) : putOwn(own, ex, before)); return true; } }), [own]);
  return <OwnExercises.Provider value={exercises}><RoutinesView routines={routines} activeRoutineId={routines.find(r => r.isActive)?.id ?? null} showToast={toast} start={from}
    settings={{ phase: 'bulk', weeklyGoal: 4 }} onSettingsChange={settings} onRoutinesChange={async () => setRoutines(await getAllRoutines())} /></OwnExercises.Provider>;
}
async function open(...routines) {
  settings = vi.fn();
  resetDb({ routines: routines.map((r, i) => ({ name: r.name, days: r.days, is_active: !!r.isActive, created_at: String(i) })) });
  return render(<Screen start={await getAllRoutines()} />);
}
const one = (...exercises) => ({ name: 'La mía', isActive: true, days: [{ name: 'Lunes', focus: '', exercises }] });
const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
const rows = () => [...document.querySelectorAll('.ex-list .ex-row')];
const openEx = (i = 0) => fireEvent.click(rows()[i]);
const more = () => click(/^Más opciones/);
/** Abre el editor y el panel del primer ejercicio, con «Más opciones» desplegado. */
const edit = async (...exercises) => { await open(one(...exercises)); click('Editar'); openEx(); more(); };
const field = (label) => screen.getByLabelText(label);
const flip = (name) => fireEvent.click(screen.getByRole('switch', { name }));
const set = (el, value) => fireEvent.change(el, { target: { value } });
/** Escribir como en el teclado: borra todo y va letra a letra sobre lo que quede. */
const type = (el, text) => { fireEvent.focus(el); set(el, ''); for (const c of text) set(el, el.value + c); fireEvent.blur(el); };
const drag = (el, px) => {
  fireEvent.touchStart(el, { touches: [{ clientY: 300 }] });
  fireEvent.touchMove(el, { touches: [{ clientY: 300 - px }] });
  fireEvent.touchEnd(el);
};
/** Responde a la pregunta de la app. */
const answer = (name) => act(async () => { fireEvent.click(within(document.querySelector('.deload-modal')).getByRole('button', { name })); });
const asking = () => document.querySelector('.deload-modal')?.textContent ?? null;
/** Dentro del panel de un ejercicio tuyo: cambia el material, el tipo… */
const change = async (...names) => { click(/^Editar ejercicio/); names.forEach(n => click(n)); await act(async () => click('Guardar')); };
const save = async () => { click('Guardar rutina'); await waitFor(() => expect(toast).toHaveBeenCalledWith('Rutina guardada ✓')); };
const stored = (i = 0) => db.tables.routines[i];
const storedEx = (i = 0) => stored().days[0].exercises[i];
/** Mis rutinas: la que usas, y las otras. */
const active = () => document.querySelector('.using h2')?.textContent ?? null;
const others = () => [...document.querySelectorAll('.routines .line-label')].map(l => l.firstChild.textContent);
const tab = (name) => fireEvent.click(screen.getByRole('tab', { name }));
const plans = () => [...document.querySelectorAll('.home-card.plan')].map(c => c.querySelector('b').textContent);
const find = (text) => set(screen.getByPlaceholderText('Buscar ejercicio...'), text);

describe('mis rutinas', () => {
  const TWO = [{ ...ROUTINE, name: 'Verano' }, { ...ROUTINE, name: 'Invierno', isActive: false }];

  it('la que usas, arriba con sus días; las otras, debajo', async () => {
    await open(...TWO);
    expect(active()).toBe('Verano');
    expect(document.querySelector('.using').textContent).toContain(ROUTINE.days[0].name);
    expect(others()).toEqual(['Invierno']);
    expect(document.querySelector('.routines .line-label').textContent).toContain('La creaste tú');
  });

  it('la primera que te creas queda activa; las siguientes no quitan la que usas', async () => {
    const create = async (name) => {
      click('Crear una desde cero');
      set(field('Nombre de la rutina'), name);
      set(field('Nombre del día'), 'Lunes');
      click('Añadir ejercicio');
      find('sentadilla');
      fireEvent.click(document.querySelector('.picker-item'));
      await save();
    };
    await open();
    await create('La mía');
    await waitFor(() => expect(active()).toBe('La mía'));
    await create('Otra');
    await waitFor(() => expect(others()).toEqual(['Otra']));
    expect(active()).toBe('La mía');
  });

  it('cambiar de rutina deja activa solo la nueva', async () => {
    await open(...TWO);
    click(/^Invierno/);
    click('Usar esta');
    await waitFor(() => expect(active()).toBe('Invierno'));
    expect(others()).toEqual(['Verano']);
    expect(db.tables.routines.map(r => r.is_active)).toEqual([false, true]);
    expect(settings).not.toHaveBeenCalled();
  });

  it('si la red falla al cambiar, no te quedas sin rutina', async () => {
    await open(...TWO);
    db.fail = (_, action, row) => action === 'update' && row.is_active === true;
    click(/^Invierno/);
    click('Usar esta');
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('Error')));
    expect(db.tables.routines.map(r => r.is_active)).toEqual([true, false]);
  });

  it('borrar pregunta antes', async () => {
    await open(...TWO);
    click(/^Invierno/);
    click('Borrar rutina');
    await answer('Cancelar');
    expect(db.tables.routines).toHaveLength(2);
    click('Borrar rutina');
    await answer('Borrar');
    await waitFor(() => expect(others()).toEqual([]));
    expect(active()).toBe('Verano');
  });
});

describe('catálogo', () => {
  it('se filtra por días', async () => {
    await open();
    tab('Catálogo');
    expect(new Set(plans()).size).toBe(plans().length); // un tipo, una tarjeta
    click('4 días');
    expect(plans()).toEqual(['Torso y pierna', 'Glúteo y pierna']);
    click(/^Glúteo y pierna/);
    expect(document.querySelector('.full').textContent).toContain('Glúteo y pierna · 4 días');
  });

  it('los días se eligen dentro de la tarjeta, y esa es la que se abre', async () => {
    await open();
    tab('Catálogo');
    const card = within([...document.querySelectorAll('.home-card.plan')].find(c => c.querySelector('b').textContent === 'Glúteo y pierna'));
    expect(card.getAllByRole('button', { name: /^\d días por semana$/ }).map(b => b.textContent)).toEqual(['3', '4', '5']);
    fireEvent.click(card.getByRole('button', { name: '5 días por semana' }));
    fireEvent.click(card.getByRole('button', { name: /^Glúteo y pierna/ }));
    expect(document.querySelector('.full').textContent).toContain('Glúteo y pierna · 5 días');
  });

  it('la pantalla lleva su título, como Progreso y Perfil', async () => {
    await open();
    screen.getByRole('heading', { level: 1, name: 'Rutinas' });
  });

  it('usar una guarda tu copia y la deja activa; al volver a elegirla no se repite', async () => {
    await open(one(PRESS));
    const useIt = async () => { tab('Catálogo'); click(/^Torso y pierna/); click('Usar esta'); await waitFor(() => expect(active()).toBe('Torso y pierna · 4 días')); };
    await useIt();
    expect(others()).toEqual(['La mía']);
    click(/^La mía/);
    click('Usar esta');
    await waitFor(() => expect(active()).toBe('La mía'));
    expect(document.querySelector('.routines .line-label').textContent).toContain('Del catálogo');
    await useIt();
    expect(db.tables.routines).toHaveLength(2);
  });

  it('si falla a medias, al repetir no se guarda dos veces', async () => {
    await open(one(PRESS));
    db.fail = (_, action, row) => action === 'update' && row.is_active === true;
    tab('Catálogo');
    click(/^Torso y pierna/);
    click('Usar esta');
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('Error')));
    db.fail = null;
    click('Usar esta');
    await waitFor(() => expect(active()).toBe('Torso y pierna · 4 días'));
    expect(db.tables.routines).toHaveLength(2);
  });

  it('se puede cambiar antes de usarla, también la de ejemplo', async () => {
    await open();
    tab('Catálogo');
    click(/^Push, pull, pierna y máquinas/);
    click('Editar');
    expect(rows().length).toBeGreaterThan(3);
    set(field('Nombre de la rutina'), 'Mi rutina');
    await save();
    await waitFor(() => expect(active()).toBe('Mi rutina'));
  });

  it('dentro se ve cada día y cómo se hace cada ejercicio', async () => {
    await open();
    tab('Catálogo');
    click(/^Torso y pierna/);
    const first = rows()[0].textContent;
    click('Pierna A');
    expect(rows()[0].textContent).not.toBe(first);
    click('Cómo se hace Sentadilla');
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe('Sentadilla');
  });
});

describe('cuestionario', () => {
  const next = () => click('Siguiente');
  const off = (name) => screen.getByRole('button', { name }).disabled;
  const start = async () => { await open(); click('Recomiéndame una'); };

  it('la X sale de golpe, a media pregunta o con la rutina ya recomendada; la flecha va una a una', async () => {
    const quiz = () => document.querySelector('.quiz, .reasons');
    await open();
    tab('Catálogo');
    click(/^Recomiéndame una/);
    click(/^Nunca/);
    next();
    click('Salir del cuestionario');
    expect(quiz()).toBeNull();
    expect(plans().length).toBeGreaterThan(0); // donde estabas
    click(/^Recomiéndame una/);
    click(/^Nunca/);
    next();
    click('3');
    click('Todo por igual');
    click('Ver mi rutina');
    click('Volver');
    screen.getByText('¿Cuántos días puedes ir de verdad?');
    click('Ver mi rutina');
    expect(document.querySelector('.reasons')).toBeTruthy();
    expect(document.querySelectorAll('.reasons .week-strip .on')).toHaveLength(3); // cómo queda la semana
    click('Salir del cuestionario');
    expect(quiz()).toBeNull();
    expect(db.tables.routines).toEqual([]);
  });

  it('quien nunca ha entrenado: aviso de salud, dos pasos y su rutina con el porqué', async () => {
    await start();
    expect(off('Siguiente')).toBe(true);
    click(/^Nunca/);
    expect(document.body.textContent).toMatch(/lesión, dolor en el pecho/);
    next();
    click('5');
    expect(off('Ver mi rutina')).toBe(true);
    click('Glúteo y pierna');
    click('Ver mi rutina');
    expect(document.querySelector('.reasons').textContent).toMatch(/Dos días de glúteo.*con 3 días basta/);
    click('Usar esta');
    await waitFor(() => expect(active()).toMatch(/3 días/));
    expect(settings).toHaveBeenCalledWith({ phase: 'bulk', weeklyGoal: 3 });
  });

  it('con experiencia: varias prioridades y débiles, etapa y lo que no quiere hacer', async () => {
    await start();
    click(/^Más de un año/);
    next();
    click('4');
    click('Pecho');
    click('Hombro');
    expect(off('Brazos')).toBe(true);
    next();
    expect(screen.queryByRole('button', { name: 'Pecho' })).toBeNull(); // ya tiene prioridad
    click('Bíceps');
    click('Gemelo');
    expect(off('Femoral')).toBe(true);
    click('Definición');
    next();
    click('Sentadilla');
    set(field('Buscar un ejercicio'), 'dominadas');
    click('Dominadas');
    click('Ver mi rutina');
    const why = document.querySelector('.reasons').textContent;
    expect(why).toContain('Hack squat en vez de Sentadilla');
    expect(why).toContain('Bíceps');
    click('Usar esta');
    await waitFor(() => expect(active()).toBe('Torso y pierna · 4 días'));
    const all = stored().days.flatMap(d => d.exercises.map(e => e.name));
    expect(all).not.toContain('Sentadilla');
    expect(all).not.toContain('Dominadas');
    expect(settings).toHaveBeenCalledWith({ phase: 'cut', weeklyGoal: 4 });
  });

  it('«Todo por igual» quita las demás, y «No lo sé» no toca tu etapa', async () => {
    await start();
    click(/^Menos de un año/);
    next();
    click('3');
    click('Pecho');
    click('Todo por igual');
    expect(screen.getByRole('button', { name: 'Pecho' }).getAttribute('aria-pressed')).toBe('false');
    next();
    expect(document.body.textContent).not.toMatch(/se te quedan atrás/);
    click('No lo sé');
    click('Ver mi rutina');
    click('Usar esta');
    await waitFor(() => expect(settings).toHaveBeenCalledWith({ phase: 'bulk', weeklyGoal: 3 }));
  });

  it('se puede volver a las preguntas sin perder lo marcado', async () => {
    await start();
    click(/^Nunca/);
    next();
    click('2');
    click('Todo por igual');
    click('Ver mi rutina');
    fireEvent.click(document.querySelector('.full:not([hidden]) [aria-label="Volver"]'));
    expect(screen.getByRole('button', { name: '2' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('editar un ejercicio', () => {
  it('guardar sin tocar nada no cambia nada', async () => {
    await edit(HACK, DIPS, PRESS);
    click('Listo');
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

  it('un básico recién añadido va en series iguales, con la serie principal apagada', async () => {
    await edit(PRESS);
    click('Listo');
    click('Añadir ejercicio');
    find('press militar');
    fireEvent.click(document.querySelector('.picker-item'));
    expect(rows()[1].textContent).toContain('3 × 6-8');
    openEx(1);
    more();
    expect(screen.getByRole('switch', { name: 'Serie principal y back offs' }).getAttribute('aria-checked')).toBe('false');
  });

  it('pasarlo a Básico no pone la serie principal; al ponerla sale con sus reps, y el entreno se abre', async () => {
    await edit(PRESS);
    await change('Básico');
    expect(field('Series').value).toBe(String(PRESS.sets));
    flip('Serie principal y back offs');
    await save();
    expect(storedEx()).toMatchObject({ type: 'basic', scheme: 'topback', topReps: [4, 6], backReps: [6, 8], backSets: 3 });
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
    click(/^Cambiar por otro/);
    find('press inclinado manc');
    fireEvent.click(document.querySelector('.picker-item'));
    await save();
    expect(storedEx()).toMatchObject({ name: 'Press inclinado mancuernas', loadType: 'dumbbell', sets: 4, reps: [6, 8], supersetNext: true });
    for (const k of ['increment', 'stack', 'targetRpe', 'restBetweenSets']) expect(storedEx()).not.toHaveProperty(k);
  });

  it('un ejercicio que no está en la biblioteca se añade con su nombre', async () => {
    await edit(PRESS);
    click('Listo');
    click('Añadir ejercicio');
    find('Paseo del oso');
    click('Crear «Paseo del oso»');
    expect(field('Nombre del ejercicio').value).toBe('Paseo del oso');
    click('Crear');
    expect(screen.getByRole('alert').textContent).toMatch(/con qué se hace/);
    click('Mancuernas');
    click('Crear');
    expect(screen.getByRole('alert').textContent).toMatch(/músculo principal/);
    const main = within(screen.getByRole('group', { name: 'Músculos principales' })), help = within(screen.getByRole('group', { name: 'También ayudan' }));
    fireEvent.click(main.getByRole('button', { name: 'Hombro' }));
    expect(help.queryByRole('button', { name: 'Hombro' })).toBeNull(); // el principal no se ayuda a sí mismo
    expect(screen.getByRole('button', { name: 'Aislamiento' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(help.getByRole('button', { name: 'Tríceps' }));
    expect(screen.getByRole('button', { name: 'Compuesto' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(help.getByRole('button', { name: 'Espalda' }));
    fireEvent.click(main.getByRole('button', { name: 'Espalda' })); // de ayudar a principal: deja de ayudar
    expect(help.queryByRole('button', { name: 'Espalda' })).toBeNull();
    await act(async () => click('Crear'));
    expect(document.querySelector('.day-note').textContent).toMatch(/Hombro · Espalda · Tríceps/);
    await save();
    expect(storedEx(1)).toMatchObject({ name: 'Paseo del oso', type: 'compound', loadType: 'dumbbell', main: ['Hombro', 'Espalda'], muscles: ['Tríceps'], sets: 3, reps: [8, 10] });
  });

  it('las reps se pueden escribir', async () => {
    await edit(PRESS);
    type(field('Repeticiones'), '10-14');
    expect(field('Repeticiones').value).toBe('10-14');
    await save();
    expect(storedEx().reps).toEqual([10, 14]);
  });

  it('unas reps sin sentido no se guardan: vuelve lo que había', async () => {
    await edit(PRESS);
    for (const bad of ['8', '12-8', '0-5', 'hola']) {
      type(field('Repeticiones'), bad);
      expect(field('Repeticiones').value, bad).toBe('8-10');
    }
    await save();
    expect(storedEx().reps).toEqual([8, 10]);
  });

  it('arrastrar las reps parte de las que tienes, aunque no estén en la lista', async () => {
    await edit({ ...PRESS, reps: [10, 14] });
    drag(field('Repeticiones'), 20);
    expect(field('Repeticiones').value).toBe('12-15');
    drag(field('Repeticiones'), -40);
    expect(field('Repeticiones').value).toBe('8-10');
  });

  it('series, descanso y salto se pueden borrar y volver a escribir', async () => {
    await edit(PRESS);
    type(field('Series'), '4');
    type(field('Descanso'), '200');
    expect(field('Descanso').value).toBe('3:20');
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
    flip('Superserie con el siguiente');
    flip('Pila en libras');
    await save();
    expect(storedEx()).toMatchObject({ targetRpe: [9, 10], supersetNext: true, stack: 'lb' });
    await waitFor(() => expect(active()).toBe('La mía'));
    click('Editar');
    openEx();
    more();
    set(field('Esfuerzo objetivo'), '');
    flip('Pila en libras');
    click('Guardar rutina');
    await waitFor(() => expect(storedEx()).not.toHaveProperty('stack'));
    expect(storedEx()).not.toHaveProperty('targetRpe');
  });

  it('serie principal y back offs: reps, series y los dos descansos', async () => {
    await edit(DIPS);
    flip('Serie principal y back offs');
    type(field('Reps de la principal'), '3-5');
    type(field('Reps back off'), '6-9');
    type(field('Series back off'), '2');
    type(field('Descanso tras la principal'), '4:30');
    type(field('Descanso'), '2:15');
    await save();
    expect(storedEx()).toMatchObject({ scheme: 'topback', topReps: [3, 5], backReps: [6, 9], backSets: 2, restTopToBackoff: 270, restBetweenSets: 135 });
  });

  it('la serie principal solo se ofrece en los básicos, y las libras, en las máquinas', async () => {
    await edit(PRESS);
    expect(screen.queryByRole('switch', { name: 'Serie principal y back offs' })).toBeNull();
    expect(screen.queryByRole('switch', { name: 'Pila en libras' })).toBeNull();
    await change('Máquina o polea');
    flip('Pila en libras');
    await save();
    expect(storedEx()).toMatchObject({ loadType: 'machine', stack: 'lb' });
  });

  it('con − y +, sin teclado', async () => {
    await edit(PRESS);
    click('Más: Series');
    click('Más: Repeticiones');
    click('Menos: Descanso');
    await save();
    expect(storedEx()).toMatchObject({ sets: 4, reps: [10, 12], restBetweenSets: PRESS.restBetweenSets - 15 });
  });

  it('uno de la app: se ve qué es, y nombre, material, tipo y músculos no se tocan', async () => {
    await edit(HACK);
    expect(document.querySelector('.sheet-sub').textContent).toBe('Máquina o polea · Compuesto · Cuádriceps, con ayuda de Glúteo');
    for (const label of ['Nombre del ejercicio', 'Tipo', 'Carga']) expect(screen.queryByLabelText(label)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Editar ejercicio/ })).toBeNull();
    click('Más: Series');
    await save();
    expect(storedEx()).toEqual({ ...HACK, sets: 5 });
  });

  it('uno tuyo se puede cambiar de nombre, y cambia en todos los días', async () => {
    await open({ ...one(PRESS), days: [{ name: 'Lunes', focus: '', exercises: [PRESS] }, { name: 'Jueves', focus: '', exercises: [DIPS, PRESS] }] });
    click('Editar');
    openEx();
    click(/^Editar ejercicio/);
    set(field('Nombre del ejercicio'), 'sentadilla');
    click('Guardar');
    expect(screen.getByRole('alert').textContent).toMatch(/Ya hay/);
    set(field('Nombre del ejercicio'), 'Press de mi gimnasio');
    await act(async () => click('Guardar'));
    expect(screen.getByRole('dialog', { name: 'Press de mi gimnasio' })).toBeTruthy();
    await save();
    expect(stored().days.map(d => d.exercises.map(e => e.name))).toEqual([['Press de mi gimnasio'], ['Fondos lastrados', 'Press de mi gimnasio']]);
    expect(storedEx()).toMatchObject({ sets: PRESS.sets, reps: PRESS.reps, targetRpe: PRESS.targetRpe });
  });

  it('los tuyos salen los primeros al buscar; se cambian y se quitan de la lista desde ahí', async () => {
    await edit(PRESS);
    await change('Compuesto');
    click('Listo');
    click('Añadir ejercicio');
    expect(document.querySelector('.picker-section-label').textContent).toBe('Tuyos');
    expect(document.querySelector('.picker-item-name').textContent).toBe('Press inclinado');
    click('Editar Press inclinado');
    click(/^Quitar de tus ejercicios/);
    await answer('Quitar');
    expect(document.querySelector('.picker-section-label').textContent).not.toBe('Tuyos');
    click('Cancelar');
    expect(rows()[0].textContent).toContain('Press inclinado'); // en la rutina sigue
  });

  it('quitarlo de la rutina', async () => {
    await edit(PRESS, DIPS);
    click('Quitar de la rutina');
    expect(rows()).toHaveLength(1);
    await save();
    expect(stored().days[0].exercises).toEqual([DIPS]);
  });

  it('quitado sin querer: «Deshacer» lo devuelve a su sitio', async () => {
    await edit(PRESS, DIPS);
    click('Quitar de la rutina');
    const [text, undo] = toast.mock.lastCall;
    expect([text, undo.label]).toEqual(['Press inclinado, fuera de Lunes', 'Deshacer']);
    act(() => undo.onClick());
    expect(rows().map(r => r.textContent)).toEqual([expect.stringContaining('Press inclinado'), expect.stringContaining(DIPS.name)]);
    await save();
    expect(stored().days[0].exercises.map(e => e.name)).toEqual([PRESS.name, DIPS.name]);
  });

  it('al cambiarlo, primero los del mismo músculo', async () => {
    await edit(HACK);
    click(/^Cambiar por otro/);
    expect(document.querySelector('.picker-section-label').textContent).toBe('Parecidos');
    expect(document.querySelector('.picker-item-name').textContent).toBe('Prensa');
  });
});

describe('días', () => {
  it('un ejercicio sin nombre no se guarda', async () => {
    await open(one({ ...PRESS, name: '' }, DIPS));
    click('Editar');
    await save();
    expect(stored().days[0].exercises.map(e => e.name)).toEqual(['Fondos lastrados']);
  });

  it('no deja guardar una rutina sin nombre, con un día sin nombre o sin ejercicios', async () => {
    await open();
    click('Crear una desde cero');
    const can = () => !screen.getByRole('button', { name: 'Guardar rutina' }).disabled;
    expect(can()).toBe(false);
    set(field('Nombre de la rutina'), 'Nueva');
    set(field('Nombre del día'), 'Lunes');
    expect(can()).toBe(false);
    click('Añadir ejercicio');
    find('sentadilla');
    fireEvent.click(document.querySelector('.picker-item'));
    expect(can()).toBe(true);
    click('Añadir un día');
    expect(can()).toBe(false);
  });

  it('quitar un día con ejercicios pregunta antes; el último no se puede quitar', async () => {
    await open(ROUTINE);
    click('Editar');
    const n = ROUTINE.days.length;
    click('Quitar este día');
    await answer('Cancelar');
    expect(document.querySelectorAll('.day-chips [aria-pressed]')).toHaveLength(n);
    for (let i = 1; i < n; i++) { click('Quitar este día'); await answer('Quitar'); }
    expect(screen.queryByRole('button', { name: 'Quitar este día' })).toBeNull();
    await save();
    expect(stored().days).toEqual([ROUTINE.days.at(-1)]);
  });

  it('el foco del día sale de sus ejercicios', async () => {
    await edit(PRESS);
    click(/^Cambiar por otro/);
    find('curl barra');
    fireEvent.click(document.querySelector('.picker-item'));
    await save();
    expect(stored().days[0].focus).toBe('Bíceps');
  });

  it('salir con cambios sin guardar pregunta; sin cambios, no', async () => {
    await edit(PRESS);
    click('Listo');
    click('Volver');
    expect(asking()).toBeNull();
    click('Editar');
    openEx();
    type(field('Series'), '5');
    click('Listo');
    click('Volver');
    expect(asking()).toMatch(/¿Salir sin guardar\?/);
    await answer('Seguir editando');
    expect(asking()).toBeNull();
    expect(rows()[0].textContent).toContain('5 × 8-10');
    click('Volver');
    await answer('Salir');
    expect(active()).toBe('La mía');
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
    click(/^Cambiar por otro/);
    find(text);
  };

  it('se puede ver cómo se hace antes de elegirlo, y elegirlo desde la ficha', async () => {
    await search('hack');
    click('Cómo se hace Hack squat');
    click('Elegir');
    expect(document.querySelector('.picker-overlay')).toBeNull();
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe('Hack squat');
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
    click('Crear «hack»');
    click('Barra');
    fireEvent.click(within(screen.getByRole('group', { name: 'Músculos principales' })).getByRole('button', { name: 'Cuádriceps' }));
    await act(async () => click('Crear'));
    await save();
    expect(storedEx().name).toBe('hack');
  });

  it('no ofrece crear uno que ya está', async () => {
    await search('HACK SQUAT');
    expect(screen.queryByText(/Crear «/)).toBeNull();
  });
});
