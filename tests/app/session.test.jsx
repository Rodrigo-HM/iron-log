import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SessionView } from '../../src/views/SessionView';
import { cancelRest } from '../../src/adapters/restTimer';
import { isOn, setOn } from '../../src/adapters/preferences';
import { resetDb } from '../fakes/supabase';
import { resetPhone } from '../fakes/capacitor';
import { aSecond } from '../fakes/clock';
import { CURL, isoDaysAgo, PRESS, ROW, same, session } from '../fakes/training';

// La pantalla del entreno usada con el dedo (lo del reloj, en app.test.jsx).
vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));

const DAY = { name: 'Empuje', exercises: [PRESS, CURL] };
const SUPERSET = { name: 'Brazos', exercises: [{ ...PRESS, supersetNext: true }, CURL, ROW] };
const HISTORY = [session(isoDaysAgo(7), 0, { 'Press inclinado': same(3, 60, 9, 'hard'), 'Curl polea': same(3, 20, 11, 'hard') })];

let onSave, onBack;
beforeEach(() => { resetPhone({ native: false }); resetDb(); onSave = vi.fn(); onBack = vi.fn(); });
afterEach(async () => { await cancelRest(); vi.useRealTimers(); });

const open = (props = {}) => render(
  <SessionView day={DAY} dayIndex={0} sessions={HISTORY} settings={{ phase: 'cut', bodyWeight: 80 }} onSave={onSave} onBack={onBack} {...props} />,
);
const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
const begin = () => click('Iniciar entrenamiento');
const start = (props) => { const v = open(props); begin(); return v; };

const card = (i) => document.querySelectorAll('.exercise-card')[i];
const isOpen = (i) => card(i).classList.contains('expanded');
const row = (ex, si) => card(ex).querySelectorAll('.set-block')[si];
const shown = (ex, si) => [...row(ex, si).querySelectorAll('.set-input')].map(x => x.textContent);
const write = (ex, si, field, value) => {
  const cell = () => row(ex, si).querySelectorAll('.set-input')[field];
  fireEvent.click(cell());
  fireEvent.change(cell(), { target: { value: String(value) } });
  fireEvent.blur(cell());
};
const effort = (ex, si, name) => fireEvent.click(within(row(ex, si)).getByText(new RegExp(name)));
const check = (ex, si) => fireEvent.click(row(ex, si).querySelector('.set-done-btn'));
const doSet = (ex, si, kg, reps, how = 'Justo') => { write(ex, si, 0, kg); write(ex, si, 1, reps); aSecond(); effort(ex, si, how); };

const saved = () => JSON.parse(localStorage.getItem('iron_log_active_session'));
const savedEx = (i) => saved().session.exercises[i];
const rest = () => document.querySelector('.rest-timer');
const goal = (ex) => card(ex).querySelector('.exercise-goal');

describe('aviso de atasco', () => {
  it('sale en el recuadro del objetivo, en lugar del motivo', () => {
    const weeks = [1, 2, 3, 4, 5].map(n => session(isoDaysAgo(7 * n), 0, { 'Press inclinado': [[60, 9, 'hard'], [60, 9, 'hard'], [60, 8, 'hard']] }));
    open({ sessions: weeks });
    expect(goal(0).textContent).toContain('Hoy: 60 kg × 9 · 9 · 9');
    expect(goal(0).textContent).toContain('Llevas 4 sesiones sin pasar de 9 · 9 · 8. En definición, mantenerlo ya es buen resultado');
    expect(goal(0).textContent).not.toContain('+1 rep');
  });
});

// Lo vio Rodrigo el 31/12/2026: «llegaste a 12 en todas» y debajo «12 · 12 · 11», que era del otro día.
describe('un ejercicio en dos días de la rutina', () => {
  const press = (ago, day, reps) => session(isoDaysAgo(ago), day, { 'Press inclinado': reps.map(r => [60, r, 'hard']) });

  it('la última vez es la del mismo día que el objetivo, y lo dice', () => {
    open({ sessions: [press(3, 2, [10, 10, 9]), press(14, 0, [10, 10, 10])] });
    expect(goal(0).textContent).toContain('llegaste a 10 en todas con 60 kg');
    expect(goal(0).textContent).toContain('Última vez en Empuje: 60 × 10 · 10 · 10');
    expect(goal(0).textContent).not.toContain('10 · 10 · 9');
  });

  it('si la última fue ese mismo día, no hace falta nombrarlo', () => {
    open({ sessions: [press(3, 0, [10, 10, 9]), press(7, 2, [10, 10, 10])] });
    expect(goal(0).textContent).toContain('Última vez: 60 × 10 · 10 · 9');
  });

  it('sin objetivo, las series en gris también son las de ese día', () => {
    setOn('targets', false);
    open({ sessions: [press(3, 2, [8, 8, 8]), press(7, 0, [10, 10, 9])] });
    expect([0, 1, 2].map(i => shown(0, i)[1])).toEqual(['10', '10', '9']);
    setOn('targets', true);
  });
});

describe('récord al momento', () => {
  const WEEKS = [1, 2, 3].map(n => session(isoDaysAgo(7 * n), 0, { 'Press inclinado': same(3, 60, 9, 'hard'), 'Curl polea': same(3, 20, 11, 'hard'), 'Remo con barra': same(3, 70, 9, 'hard') }));
  const strip = () => document.querySelector('.record')?.textContent;

  it('sale sobre el descanso al marcar la serie y se va con la siguiente que no lo es', () => {
    start({ sessions: WEEKS });
    doSet(0, 0, 60, 10);
    expect(strip()).toBe('Récord · tu mejor con 60 kg eran 9 reps');
    expect(document.querySelector('.rest-timer .record')).not.toBeNull();
    doSet(0, 1, 60, 10);
    expect(strip()).toBeUndefined();
  });

  it('al saltar el descanso se va con él', () => {
    start({ sessions: WEEKS });
    doSet(0, 0, 62.5, 8);
    expect(strip()).toBe('Récord · primera vez con 62,5 kg');
    fireEvent.click(within(rest()).getByText('Saltar'));
    return waitFor(() => expect(strip()).toBeUndefined());
  });

  it('si se corrige la serie, se rehace', () => {
    start({ sessions: WEEKS });
    doSet(0, 0, 60, 10);
    fireEvent.click(row(0, 0).querySelector('.set-row'));
    write(0, 0, 1, 9);
    check(0, 0);
    expect(strip()).toBeUndefined();
  });

  it('sin descanso después (superserie) sale sola unos segundos', () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    start({ sessions: WEEKS, day: SUPERSET });
    doSet(0, 0, 60, 10);
    expect(rest()).toBeNull();
    expect(strip()).toMatch(/^Récord/);
    act(() => { vi.advanceTimersByTime(6000); });
    expect(strip()).toBeUndefined();
  });

  it('en un entreno de descarga no sale', () => {
    start({ sessions: WEEKS, deload: { from: isoDaysAgo(0) } });
    doSet(0, 0, 60, 10);
    expect(strip()).toBeUndefined();
  });
});

describe('ajustes desde el entreno', () => {
  it('solo salen los del entreno y cambian al momento, sin perder lo apuntado', () => {
    start();
    doSet(0, 0, 60, 9);
    expect(goal(0)).toBeTruthy();
    click('Ajustes del entreno');
    const panel = within(screen.getByRole('dialog'));
    expect(panel.getAllByRole('switch').map(x => x.getAttribute('aria-label'))).toEqual(['Objetivo del programa', 'Avisos en directo', 'Series de aproximación', 'Mini-player Spotify']);
    fireEvent.click(panel.getByRole('switch', { name: 'Objetivo del programa' }));
    fireEvent.click(panel.getByRole('button', { name: 'Listo' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect([goal(0), isOn('targets')]).toEqual([null, false]);
    expect(shown(0, 0)).toEqual(['60', '9']);
  });
});

describe('apuntar series', () => {
  it('antes de empezar no se puede escribir; el objetivo sale en gris', () => {
    open();
    expect([0, 1, 2].map(si => shown(0, si))).toEqual([['60', '10'], ['60', '9'], ['60', '9']]);
    fireEvent.click(row(0, 0).querySelectorAll('.set-input')[0]);
    expect(row(0, 0).querySelector('input')).toBeNull();
    expect(goal(0).textContent).toContain('Última vez: 60 × 9 · 9 · 9');
  });

  const ok = (ex, si) => row(ex, si).querySelector('.set-done-btn');

  it('un toque: el esfuerzo da por buenos el peso y las reps propuestos, y la serie queda hecha', () => {
    start();
    expect(ok(0, 0)).toBeNull(); // sin ✓: no hace falta
    effort(0, 0, 'Justo');
    expect(savedEx(0).sets[0]).toEqual({ kg: '60', reps: '10', effort: 'hard' });
    expect(row(0, 1).classList.contains('set-active')).toBe(true);
    expect(rest()).not.toBeNull();
    expect(ok(0, 0).disabled).toBe(false); // hecha: se puede abrir para corregirla
  });

  it('un doble toque no apunta también la siguiente', () => {
    start();
    aSecond();
    effort(0, 0, 'Justo');
    effort(0, 1, 'Justo');
    expect(savedEx(0).sets[1].effort).toBeFalsy();
    aSecond();
    effort(0, 1, 'Justo');
    expect(savedEx(0).sets[1].effort).toBe('hard');
  });

  it('marca el esfuerzo que toca, no el de la última vez, y en una descarga ninguno', () => {
    const aims = (ex, si) => [...row(ex, si).querySelectorAll('.effort-btn.toca')].map(b => b.textContent);
    const easy = [session(isoDaysAgo(7), 0, { 'Press inclinado': same(3, 60, 9, 'easy'), 'Curl polea': same(3, 20, 11, 'easy') })];
    start({ sessions: easy, day: { name: 'Empuje', exercises: [{ ...PRESS, targetRpe: [8, 9] }, CURL] } });
    expect(aims(0, 0)).toEqual([expect.stringMatching(/Toca.*Regular/)]);
    aSecond(); effort(0, 0, 'Regular');
    expect(aims(0, 1)).toEqual([expect.stringMatching(/Regular/), expect.stringMatching(/Justo/)]);
    aSecond(); effort(0, 1, 'Justo');
    expect(aims(0, 2)).toEqual([expect.stringMatching(/Justo/)]);
  });

  it('si cambia el peso o las reps, se guarda lo suyo, y sin esfuerzo no está hecha', () => {
    start();
    write(0, 0, 1, 8);
    expect(row(0, 0).classList.contains('set-active')).toBe(true);
    effort(0, 0, 'Fallo');
    expect(savedEx(0).sets[0]).toMatchObject({ kg: '60', reps: '8', effort: 'fail' });
  });

  it('arrastrar el peso antes de marcar el esfuerzo', () => {
    start();
    const cell = row(0, 0).querySelectorAll('.set-input')[0];
    fireEvent.touchStart(cell, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(cell, { touches: [{ clientY: 58 }] });
    fireEvent.touchEnd(cell);
    effort(0, 0, 'Justo');
    expect(savedEx(0).sets[0]).toEqual({ kg: '65', reps: '10', effort: 'hard' });
  });

  it('sin nada propuesto (primer día), el esfuerzo no inventa el peso: hay que ponerlo y sale ✓', () => {
    start({ sessions: [] });
    effort(0, 0, 'Justo');
    expect(savedEx(0).sets[0]).toMatchObject({ kg: '', effort: 'hard' });
    expect(row(0, 0).querySelectorAll('.set-input.lit')).toHaveLength(2); // señala lo que falta
    expect(ok(0, 0).disabled).toBe(true);
    write(0, 0, 0, 50);
    write(0, 0, 1, 9);
    expect(ok(0, 0).disabled).toBe(false);
  });

  it('primer día: hecha la primera, las demás salen con peso y reps, y el descanso también', () => {
    start({ sessions: [] });
    doSet(0, 0, 60, 11, 'Fácil');
    expect([shown(0, 1), shown(0, 2)]).toEqual([['60', '10'], ['60', '10']]);
    expect(document.body.textContent).toContain('60 kg × 10');
  });
  it('sin número que proponer sale una raya, y el recuadro no encoge', () => {
    setOn('targets', false);
    start({ sessions: [session(isoDaysAgo(7), 0, { 'Press inclinado': [[60, '', null], [60, 9, 'hard']] })] });
    expect(shown(0, 0)).toEqual(['60', '—']);
  });
  it('las back off no piden esfuerzo: con ✓ basta', () => {
    const TOP = { name: 'Press banca', type: 'basic', scheme: 'topback', loadType: 'bar', topReps: [4, 6], backReps: [6, 8], backSets: 2 };
    start({ day: { name: 'Empuje', exercises: [TOP] }, sessions: [session(isoDaysAgo(7), 0, { 'Press banca': [[100, 5, 'hard'], [85, 7], [85, 7]] })] });
    doSet(0, 0, 100, 5);
    const [kg, reps] = shown(0, 1);
    expect(ok(0, 1).disabled).toBe(false);
    check(0, 1);
    expect(savedEx(0).sets[1]).toMatchObject({ kg, reps });
    expect(row(0, 2).classList.contains('set-active')).toBe(true);
  });

  it('arrastrar sube el peso de disco en disco', () => {
    start();
    const cell = row(0, 0).querySelectorAll('.set-input')[0];
    fireEvent.touchStart(cell, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(cell, { touches: [{ clientY: 58 }] });
    fireEvent.touchEnd(cell);
    expect(savedEx(0).sets[0].kg).toBe('65'); // dos saltos de 2,5
  });

  it('✓ pasa a la serie siguiente y arranca su descanso', () => {
    start();
    doSet(0, 0, 60, 10);
    expect(row(0, 1).classList.contains('set-active')).toBe(true);
    expect(saved().timer).toMatchObject({ seconds: 180, exIdx: 0, extra: 0 });
    expect(rest().textContent).toContain('3:00');
  });

  it('al acabar un ejercicio se abre el siguiente, con el descanso en él', () => {
    start();
    [0, 1, 2].forEach(si => doSet(0, si, 60, 9));
    expect([isOpen(0), isOpen(1)]).toEqual([false, true]);
    expect(card(0).textContent).toContain('Hecho');
    expect(saved().timer.exIdx).toBe(1);
  });

  it('«Fallo» en el mínimo: avisa, baja el peso de las que quedan y suma 30 s', () => {
    start();
    doSet(0, 0, 60, 8, 'Fallo');
    expect(card(0).querySelector('.live-tip-label').textContent).toBe('AVISO · SERIE 1');
    expect(shown(0, 1)[0]).toBe('57.5');
    expect(goal(0).textContent).toContain('Ahora te quedan: 57,5 kg');
    expect(saved().timer).toMatchObject({ seconds: 210, extra: 30 });
    expect(rest().textContent).toContain('+30 s: fallo');
    click('¿Por qué?');
    expect(card(0).querySelector('.live-tip-reason').textContent.length).toBeGreaterThan(20);
  });

  it('con los avisos apagados en Ajustes, ni avisa ni suma descanso', () => {
    setOn('live', false);
    start();
    doSet(0, 0, 60, 8, 'Fallo');
    expect(card(0).querySelector('.live-tip')).toBeNull();
    expect(saved().timer).toMatchObject({ seconds: 180, extra: 0 });
  });

  it('añadir y quitar series, sin bajar nunca de una', () => {
    start();
    click('+ Serie');
    expect(savedEx(0).sets).toHaveLength(4);
    for (let i = 0; i < 3; i++) click('− Última');
    expect(savedEx(0).sets).toHaveLength(1);
    expect(screen.queryByRole('button', { name: '− Última' })).toBeNull();
  });
});

describe('corregir una serie ya marcada', () => {
  const fix = (ex, si) => fireEvent.click(row(ex, si).querySelector('.set-done-btn'));
  const active = () => [...document.querySelectorAll('.exercise-card.expanded .set-block')].findIndex(x => x.classList.contains('set-active'));

  it('se abre al tocarla, se corrige y se vuelve a la que tocaba, con el mismo descanso', () => {
    start();
    doSet(0, 0, 60, 10);
    const { endAt } = saved().timer;
    fireEvent.click(row(0, 0).querySelector('.set-row'));
    expect(active()).toBe(0);
    expect(card(0).querySelector('.fixing').textContent).toContain('Corrigiendo la serie 1');
    write(0, 0, 1, 9);
    effort(0, 0, 'Regular');
    check(0, 0);
    expect(savedEx(0).sets[0]).toEqual({ kg: '60', reps: '9', effort: 'good' });
    expect(active()).toBe(1);
    expect(card(0).querySelector('.fixing')).toBeNull();
    expect(saved().timer.endAt).toBe(endAt);
  });

  it('el aviso y lo que queda se calculan con lo corregido', () => {
    start();
    doSet(0, 0, 60, 8, 'Fallo');
    expect(shown(0, 1)[0]).toBe('57.5');
    fix(0, 0);
    write(0, 0, 1, 10);
    effort(0, 0, 'Justo');
    check(0, 0);
    expect(card(0).querySelector('.live-tip')).toBeNull();
    expect(shown(0, 1)[0]).toBe('60');
    expect(savedEx(0).sets[0]).toEqual({ kg: '60', reps: '10', effort: 'hard' });
  });

  it('marcada sin querer: «Aún no la he hecho» la vacía, vuelve a tocar y quita el descanso', () => {
    start();
    doSet(0, 0, 60, 8, 'Fallo');
    expect(shown(0, 1)[0]).toBe('57.5');
    fix(0, 0);
    click('Aún no la he hecho');
    expect(savedEx(0).sets[0]).toMatchObject({ kg: '', reps: '', effort: null });
    expect(active()).toBe(0);
    expect(card(0).querySelector('.live-tip')).toBeNull();
    expect(shown(0, 1)[0]).toBe('60');
    expect(rest()).toBeNull();
    expect(saved().timer).toBeFalsy();
  });

  it('solo se puede decir de la última que ha hecho', () => {
    start();
    doSet(0, 0, 60, 10);
    doSet(0, 1, 60, 9);
    fix(0, 0);
    expect(screen.queryByRole('button', { name: 'Aún no la he hecho' })).toBeNull();
  });

  it('si se deja sin peso o sin esfuerzo, se queda como estaba', () => {
    start();
    doSet(0, 0, 60, 10);
    fix(0, 0);
    write(0, 0, 0, '');
    effort(0, 0, 'Justo'); // lo quita
    fireEvent.click(row(0, 1).querySelector('.set-row')); // vuelve a la que tocaba
    expect(savedEx(0).sets[0]).toEqual({ kg: '60', reps: '10', effort: 'hard' });
    expect(active()).toBe(1);
  });

  it('también en un ejercicio ya terminado', () => {
    start();
    [0, 1, 2].forEach(si => doSet(0, si, 60, 9));
    fireEvent.click(card(0).querySelector('.exercise-header'));
    fix(0, 2);
    write(0, 2, 1, 8);
    check(0, 2);
    expect(savedEx(0).sets.map(x => x.reps)).toEqual(['9', '9', '8']);
    expect(isOpen(0)).toBe(true);
    expect(saved().timer.exIdx).toBe(1);
  });

  it('las que faltan no se abren', () => {
    start();
    fireEvent.click(row(0, 2).querySelector('.set-row'));
    expect(active()).toBe(0);
  });
});

describe('el aviso, donde se mira', () => {
  it('sale encima de la serie que toca y señala el número que ha cambiado', () => {
    start();
    doSet(0, 0, 60, 8, 'Fallo');
    expect(row(0, 1).previousElementSibling.classList.contains('live-tip')).toBe(true);
    const lit = [...row(0, 1).querySelectorAll('.set-input')].map(x => x.classList.contains('lit'));
    expect(lit[0]).toBe(true);
    expect(card(0).querySelectorAll('.live-tip')).toHaveLength(1);
    expect([...row(0, 2).querySelectorAll('.lit')]).toHaveLength(0);
  });
});

describe('deshacer', () => {
  it('«− Última» se puede deshacer, con lo que tenía', () => {
    const showToast = vi.fn();
    start({ showToast });
    [0, 1].forEach(si => doSet(0, si, 60, 9));
    click('− Última');
    click('− Última');
    expect(savedEx(0).sets).toHaveLength(1);
    const [text, undo] = showToast.mock.lastCall;
    expect([text, undo.label]).toEqual(['Serie 2 quitada', 'Deshacer']);
    act(() => undo.onClick());
    expect(savedEx(0).sets[1]).toEqual({ kg: '60', reps: '9', effort: 'hard' });
    click('+ Serie');
    expect(row(0, 2).classList.contains('set-active')).toBe(true); // sigue por la que falta
  });
});

describe('cuánto queda', () => {
  const strip = () => [...document.querySelectorAll('.set-strip > span')].map(g => [...g.children].map(x => (x.className === 'on' ? 1 : 0)));
  it('una raya por serie, juntas las de cada ejercicio', () => {
    open();
    expect(strip()).toEqual([]);
    begin();
    expect(strip()).toEqual([[0, 0, 0], [0, 0, 0]]);
    doSet(0, 0, 60, 10);
    expect(strip()).toEqual([[1, 0, 0], [0, 0, 0]]);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuetext')).toBe('1 de 6 series');
  });

  it('al terminar con series por hacer, dice cuáles; seguir es lo principal', () => {
    start();
    doSet(0, 0, 60, 10);
    click('Guardar sesión');
    screen.getByText('Te quedan 5 series');
    expect([...document.querySelectorAll('.sets-left li')].map(x => x.textContent)).toEqual(['Press inclinado2 de 3', 'Curl polea3']);
    expect(screen.getByRole('button', { name: 'Seguir entrenando' }).className).toBe('primary-btn');
    click('Guardar así');
    expect(onSave.mock.lastCall[0].exercises).toHaveLength(1);
  });

  it('con todo hecho, solo pregunta si terminar', () => {
    start();
    [0, 1, 2].forEach(si => doSet(0, si, 60, 9));
    [0, 1, 2].forEach(si => doSet(1, si, 20, 11));
    click('Guardar sesión');
    screen.getByText('¿Terminar el entreno?');
    expect(document.querySelector('.sets-left')).toBeNull();
    expect(screen.getByRole('button', { name: 'Terminar y guardar' }).className).toBe('primary-btn');
  });
});

describe('descanso', () => {
  it('está siempre a la vista: también mirando otro ejercicio o sin ninguno abierto', () => {
    start();
    doSet(0, 0, 60, 10);
    fireEvent.click(card(1).querySelector('.exercise-header'));
    expect(rest().style.display).toBe('');
    expect(rest().textContent).toContain('Press inclinado');
    expect(rest().textContent).toContain('60 kg × 9');
    expect(document.querySelectorAll('.rest-timer')).toHaveLength(1);
    fireEvent.click(card(1).querySelector('.exercise-header'));
    expect(rest()).toBeTruthy();
  });

  it('±30 s se guarda y Saltar lo quita', async () => {
    start();
    doSet(0, 0, 60, 10);
    const end = saved().timer.endAt;
    await act(async () => click('Sumar 30 segundos'));
    expect(saved().timer.endAt).toBe(end + 30000);
    await act(async () => click('Saltar'));
    expect(saved().timer).toBeNull();
    expect(rest()).toBeNull();
  });

  it('al acabarse, desaparece', async () => {
    vi.useFakeTimers();
    start();
    doSet(0, 0, 60, 10);
    await act(async () => { await vi.advanceTimersByTimeAsync(181000); });
    expect(rest()).toBeNull();
    expect(saved().timer).toBeNull();
  });
});

describe('superseries', () => {
  it('se pasa al otro ejercicio sin descanso; al acabar la vuelta se descansa y se vuelve', () => {
    start({ day: SUPERSET });
    expect(card(0).textContent).toContain('Superserie con Curl polea');
    expect(card(1).textContent).toContain('Superserie con Press inclinado');
    expect(card(2).textContent).not.toContain('Superserie');
    doSet(0, 0, 60, 10);
    expect([isOpen(1), saved().timer]).toEqual([true, null]);
    doSet(1, 0, 20, 12);
    expect(isOpen(0)).toBe(true);
    expect(saved().timer).toMatchObject({ seconds: 90, exIdx: 0 });
  });
});

describe('aproximación, notas y ajustes de la máquina', () => {
  it('el check de la aproximación se recuerda', () => {
    const v = start();
    click('Aproximación hecha');
    expect(savedEx(0).warmupDone).toBe(true);
    v.unmount();
    open();
    expect(screen.queryByRole('button', { name: 'Aproximación hecha' })).toBeNull();
  });

  it('nota de hoy y nota de la última vez, que se puede dejar como ajuste fijo', () => {
    const history = structuredClone(HISTORY);
    history[0].exercises[0].note = 'Asiento 3';
    start({ sessions: history });
    expect(card(0).querySelector('.prev-note').textContent).toContain('Asiento 3');
    click('Dejar como ajuste fijo');
    expect(savedEx(0).setup).toBe('Asiento 3');
    expect(card(0).querySelector('.setup-line').textContent).toContain('Asiento 3');

    click('Añadir nota');
    const note = card(0).querySelector('textarea');
    fireEvent.change(note, { target: { value: ' Bien ' } });
    fireEvent.blur(note);
    expect(savedEx(0).note).toBe('Bien');
    fireEvent.change(note, { target: { value: '' } });
    fireEvent.blur(note);
    expect(savedEx(0)).not.toHaveProperty('note');
  });

  it('borrar un ajuste fijo lo guarda vacío, para que no vuelva', () => {
    const history = structuredClone(HISTORY);
    history[0].exercises[0].setup = 'Agarre neutro';
    start({ sessions: history });
    fireEvent.click(card(0).querySelector('.setup-line'));
    const input = card(0).querySelector('.setup-input');
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(savedEx(0).setup).toBe('');
  });
});

describe('semana de descarga', () => {
  it('sale recortada; se puede elegir normal y volver, sin perder la nota', () => {
    open({ deload: { from: isoDaysAgo(0) } });
    expect(screen.getByText('Entreno de descarga.')).toBeTruthy();
    const few = card(0).querySelectorAll('.set-block').length;
    expect(few).toBeLessThan(3);
    click('Añadir nota');
    fireEvent.change(card(0).querySelector('textarea'), { target: { value: 'Ojo' } });
    fireEvent.blur(card(0).querySelector('textarea'));
    click('Hoy, entreno normal');
    expect(card(0).querySelectorAll('.set-block')).toHaveLength(3);
    expect(card(0).querySelector('textarea').value).toBe('Ojo');
    click('Hacer hoy un entreno de descarga');
    expect(card(0).querySelectorAll('.set-block')).toHaveLength(few);
  });
});

describe('poco descanso de un músculo', () => {
  it('avisa hasta acabar ese ejercicio', () => {
    // Pecho cada 4 días y ayer otra vez.
    const sessions = [1, 5, 9, 13, 17, 21].map(n => session(isoDaysAgo(n), 0, { 'Press inclinado': same(3, 60, 9, 'hard') }));
    start({ sessions });
    expect(document.querySelector('.rest-warning-title').textContent).toContain('Poco descanso de');
    [0, 1, 2].forEach(si => doSet(0, si, 60, 9));
    expect(document.querySelector('.rest-warning')).toBeNull();
  });
});

describe('dejarlo a medias', () => {
  const half = (minutes) => {
    const v = start();
    doSet(0, 0, 60, 10);
    v.unmount();
    const s = saved();
    s.lastInteractionAt = Date.now() - minutes * 60000;
    if (minutes) s.timer.endAt = Date.now() - 1000;
    localStorage.setItem('iron_log_active_session', JSON.stringify(s));
  };

  it('al volver enseguida sigue donde estaba, con su descanso', () => {
    half(0);
    open();
    expect(shown(0, 0)).toEqual(['60', '10']);
    expect(rest()).toBeTruthy();
    expect(row(0, 1).classList.contains('set-active')).toBe(true); // no vuelve a la serie 1
    expect(screen.queryByText('Sesión a medias')).toBeNull();
  });

  it('pasada media hora pregunta: retomar', () => {
    half(40);
    open();
    expect(screen.getByText('Sesión a medias')).toBeTruthy();
    click('Retomar');
    expect(shown(0, 0)).toEqual(['60', '10']);
    expect(row(0, 1).classList.contains('set-active')).toBe(true);
  });

  it('pasada media hora pregunta: empezar de cero', () => {
    half(40);
    open();
    click('Empezar de cero');
    expect(saved()).toBeNull();
    expect(screen.getByRole('button', { name: 'Iniciar entrenamiento' })).toBeTruthy();
  });

  it('un entreno a medias de otro día no se mezcla con este', () => {
    half(0);
    open({ dayIndex: 1 });
    expect(screen.getByRole('button', { name: 'Iniciar entrenamiento' })).toBeTruthy();
  });

  it('si Android esconde la app, queda guardado', () => {
    start();
    localStorage.removeItem('iron_log_active_session');
    window.dispatchEvent(new Event('pagehide'));
    expect(saved()).toMatchObject({ dayIndex: 0 });
  });
});

describe('terminar', () => {
  it('antes de empezar no se ofrece guardar: solo hay una cosa que hacer', () => {
    open();
    expect(screen.queryByRole('button', { name: 'Guardar sesión' })).toBeNull();
    click('Iniciar entrenamiento');
    expect(screen.getByRole('button', { name: 'Guardar sesión' }).className).toBe('secondary-btn');
  });

  it('guardar pasa a ser lo principal cuando no queda nada por hacer', () => {
    start();
    for (const ex of [0, 1]) for (let si = 0, n = card(ex).querySelectorAll('.set-block').length; si < n; si++) doSet(ex, si, 40, 8);
    expect(screen.getByRole('button', { name: 'Guardar sesión' }).className).toBe('primary-btn');
  });

  it('sin series no guarda nada', () => {
    start();
    click('Guardar sesión');
    expect(onSave).toHaveBeenCalledWith(null, 'Añade al menos una serie con datos');
  });

  it('confirma, guarda solo lo hecho, cuenta los récords y deja el diario pendiente', () => {
    start({ sessions: [1, 2, 3].map(n => ({ ...HISTORY[0], date: isoDaysAgo(7 * n) })) });
    doSet(0, 0, 62.5, 8);
    doSet(0, 1, 60, 9);
    click('Guardar sesión');
    expect(screen.getByText(/2 series apuntadas/)).toBeTruthy();
    click('Seguir entrenando');
    expect(onSave).not.toHaveBeenCalled();
    click('Guardar sesión');
    click('Guardar así');
    expect(onSave).toHaveBeenCalledTimes(1);
    const [done, error, opts] = onSave.mock.calls[0];
    expect(done.exercises.map(e => [e.name, e.sets.length])).toEqual([['Press inclinado', 2]]);
    expect([error, opts]).toEqual([null, { stay: true }]);
    expect(saved()).toBeNull();
    expect(JSON.parse(localStorage.getItem('iron_log_diary_todo'))).toMatchObject([{ dayName: 'Empuje', mainExercise: 'Press inclinado', showHunger: true }]);
    const text = document.body.textContent;
    expect(text).toContain('¡Entreno completado!');
    expect(text).toMatch(/1[.\s]?040/); // 62,5 × 8 + 60 × 9
    expect(text).toContain('Press inclinado62,5 kg × 8'); // récord
  });

  it('descartar pide confirmación y no deja nada', () => {
    start();
    doSet(0, 0, 60, 10);
    click('Descartar sesión');
    click('Cancelar');
    expect(onBack).not.toHaveBeenCalled();
    click('Descartar sesión');
    click('Descartar');
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
    expect(saved()).toBeNull();
  });

  it('corregir un entreno ya guardado: se guarda sin diario', () => {
    open({ existingSession: { ...HISTORY[0], durationSeconds: 1800 } });
    click('Guardar sesión');
    click('Terminar y guardar');
    expect(onSave.mock.calls[0]).toHaveLength(1);
    expect(localStorage.getItem('iron_log_diary_todo')).toBeNull();
  });
});

describe('cómo se hace', () => {
  const HACK = { name: 'Hack squat', type: 'compound', loadType: 'machine', sets: 3, reps: [8, 10] };

  it('abre la ficha con dibujos y pasos sin cerrar el ejercicio ni empezar el entreno', () => {
    open({ day: { name: 'Pierna', exercises: [HACK] }, sessions: [] });
    click('Cómo se hace');
    const sheet = screen.getByRole('dialog', { name: 'Hack squat' });
    expect(within(sheet).getAllByRole('img').map(i => i.getAttribute('src'))).toEqual(['/exercises/hack-squat-1.webp', '/exercises/hack-squat-2.webp']);
    expect(within(sheet).getAllByRole('listitem').length).toBeGreaterThan(2);
    expect(within(sheet).getByRole('link', { name: /RepDB/ }).getAttribute('href')).toBe('https://repdb.co');
    click('Listo');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(isOpen(0)).toBe(true);
    expect(screen.getByRole('button', { name: 'Iniciar entrenamiento' })).toBeTruthy();
  });

  it('un ejercicio propio, sin ficha, no enseña el botón', () => {
    open({ day: { name: 'Raro', exercises: [{ ...HACK, name: 'Mi máquina rara' }] }, sessions: [] });
    expect(screen.queryByRole('button', { name: 'Cómo se hace' })).toBeNull();
  });
});
