import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { HistoryView } from '../../src/views/HistoryView';
import { isoDaysAgo, same, session } from '../fakes/training';

// Pantalla de Progreso: lista de ejercicios y detalle de cada uno.
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const ex = (name) => ({ name, type: 'compound', loadType: 'bar', sets: 3, reps: [6, 8] });
const ROUTINE = { days: [{ name: 'Tirón', exercises: [ex('Dominadas lastradas')] }, { name: 'Pierna', exercises: [ex('Hack squat')] }] };
const weeks = (name, from, n, kg) => Array.from({ length: n }, (_, i) => session(isoDaysAgo(from + 7 * i), 0, { [name]: same(3, kg, 8) }));

beforeEach(() => { window.scrollTo = vi.fn(); });
const open = (sessions, routine = ROUTINE) => render(<HistoryView sessions={sessions} routine={routine} settings={{}} />);
const listed = () => [...document.querySelectorAll('.trend-name')].map(x => x.textContent);
const enter = (name) => fireEvent.click(screen.getAllByText(name, { selector: '.trend-name' })[0]);
const past = () => document.querySelectorAll('.history-item');
const field = () => screen.getByLabelText('Buscar ejercicio o músculo');
const search = (text) => { fireEvent.focus(field()); fireEvent.change(field(), { target: { value: text } }); };
const button = (name) => screen.getByRole('button', { name });

describe('tus ejercicios', () => {
  // Seis sesiones de cada uno: el primero avanza, el segundo sigue igual y el tercero baja.
  const PLAN = { days: [{ name: 'Tirón', exercises: [ex('Remo'), ex('Curl')] }, { name: 'Pierna', exercises: [ex('Prensa'), ex('Gemelo')] }] };
  const run = (day, name, kgs) => kgs.map((kg, i) => session(isoDaysAgo(1 + day + 7 * (kgs.length - 1 - i)), day, { [name]: same(3, kg, 8) }));
  const DATA = [
    ...run(0, 'Remo', [50, 50, 50, 55, 55, 55]), ...run(0, 'Curl', [20, 20, 20, 20, 20, 20]),
    ...run(1, 'Prensa', [150, 150, 150, 140, 140, 140]), ...run(1, 'Gemelo', [60, 60]),
    session(isoDaysAgo(200), 0, { 'Peso muerto': same(3, 100, 5) }), session(isoDaysAgo(100), 0, { Zancadas: same(3, 20, 10) }),
  ];

  it('al entrar, los que avanzan; tocando igual o bajan, los suyos', () => {
    open(DATA, PLAN);
    expect(listed()).toEqual(['Remo']);
    fireEvent.click(button(/1.*Bajan/));
    expect(listed()).toEqual(['Prensa']);
    fireEvent.click(button(/1.*Igual/));
    expect(document.querySelector('.trend-row').textContent).toMatch(/6 sesiones con 20 kg · Tirón/);
  });

  it('al elegir un día salen todos los suyos, en el orden de la rutina, y las cuentas son de ese día', () => {
    open(DATA, PLAN);
    fireEvent.click(button(/^Pierna/));
    expect(listed()).toEqual(['Prensa', 'Gemelo']);
    expect(document.querySelectorAll('.trend-row')[1].textContent).toMatch(/pocas sesiones/);
    button(/0.*Avanzan/);
    fireEvent.click(button(/1.*Bajan/));
    expect(listed()).toEqual(['Prensa']);
    fireEvent.click(button(/1.*Bajan/)); // otra vez: vuelven todos
    expect(listed()).toEqual(['Prensa', 'Gemelo']);
    fireEvent.click(button('Todos'));
    expect(listed()).toEqual(['Remo']);
  });

  it('cada día lleva una raya con cómo van sus ejercicios', () => {
    open(DATA, PLAN);
    button('Tirón, avanza');
    button('Pierna, baja');
  });

  it('de una lista larga salen cinco, y el resto al pedirlo', () => {
    const names = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'];
    open(names.flatMap(n => run(0, n, [50, 50, 50, 55, 55, 55])), { days: [{ name: 'Tirón', exercises: names.map(ex) }] });
    expect(listed()).toHaveLength(5);
    fireEvent.click(button('Ver los 7'));
    expect(listed()).toHaveLength(7);
  });

  it('quien empieza ve sus ejercicios, no una lista vacía', () => {
    open(run(0, 'Remo', [50]), PLAN);
    expect(listed()).toEqual(['Remo', 'Curl', 'Prensa', 'Gemelo']);
    expect(document.querySelectorAll('.trend-row')[1].textContent).toMatch(/Aún sin sesiones/);
  });

  it('sin rutina, los que ha hecho, del más reciente al más antiguo', () => {
    open(DATA, null);
    expect(listed()[0]).toBe('Remo');
    expect(document.querySelector('.trend-tab')).toBeNull();
  });

  it('al buscar se quita todo lo demás y quedan los resultados', () => {
    open(DATA, PLAN);
    fireEvent.focus(field());
    expect(document.querySelector('.trend-tab')).toBeNull();
    expect(document.querySelector('.month')).toBeNull();
    expect(listed()).toEqual(['Remo', 'Curl', 'Prensa', 'Gemelo', 'Zancadas', 'Peso muerto']); // los que ya no hace, al final
    search('peso');
    expect(listed()).toEqual(['Peso muerto']);
    expect(document.querySelector('.trend-row').textContent).toMatch(/1 sesión · última/);
    search('zzz');
    screen.getByText('Sin resultados para «zzz»');
    fireEvent.click(button('Cerrar la búsqueda'));
    expect(field().value).toBe('');
    expect(listed()).toEqual(['Remo']);
  });

  it('busca sin tildes, por músculo y por día', () => {
    open([...weeks('Jalón máquina', 1, 1, 60), ...DATA], PLAN);
    search('jalon');
    expect(listed()).toEqual(['Jalón máquina']);
    search('espalda');
    expect(listed()).toEqual(['Remo', 'Jalón máquina', 'Peso muerto']);
    search('pierna');
    expect(listed()).toEqual(['Prensa', 'Gemelo']);
  });

  it('al volver de un ejercicio sigue la búsqueda', () => {
    open(DATA, PLAN);
    search('remo');
    enter('Remo');
    expect(past()).toHaveLength(6);
    fireEvent.click(button('Atrás'));
    expect(field().value).toBe('remo');
    expect(listed()).toEqual(['Remo']);
  });

  it('un ejercicio que cambió de nombre sale una vez, con todas sus sesiones', () => {
    open([...weeks('Dominadas lastradas', 1, 3, 10), ...weeks('Dominadas', 200, 4, 5)]);
    search('dominadas');
    expect(listed()).toEqual(['Dominadas lastradas']);
    enter('Dominadas lastradas');
    expect(past()).toHaveLength(7);
  });
});

describe('calendario', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-07-08T12:00:00') }); return () => vi.useRealTimers(); });
  const LIST = [
    session('2026-06-30', 0, { Remo: same(3, 50, 8), Curl: same(3, 20, 10) }),
    session('2026-07-07', 0, { Remo: same(3, 55, 8), Curl: [[20, 10], [20, 9], [20, 9]] }, {}),
    session('2026-07-02', 1, { 'Hack squat': same(3, 80, 8) }, { isDeload: true }),
  ];
  LIST[1].exercises[0].note = 'Agarre ancho';
  const view = () => render(<HistoryView sessions={LIST} routine={ROUTINE} settings={{ weeklyGoal: 2 }} />);

  it('cada día dice qué se entrenó y cómo fue, y cada semana, cuántos', () => {
    view();
    expect(document.querySelector('.month').textContent).toMatch(/Julio.*2 entrenos/);
    button('mar, 7 jul: Tirón, mejor que la última vez');
    button('jue, 2 jul: Pierna, descarga');
    expect([...document.querySelectorAll('.month-week')].map(w => w.textContent)).toEqual(['2/2', '1/2', '', '', '']);
  });

  it('la semana cumplida se queda en su fila: su clase no es la de una pantalla entera', () => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = readFileSync('src/styles/styles.css', 'utf8');
    view();
    const done = screen.getByText('2/2');
    expect(getComputedStyle(done).position).not.toBe('fixed');
    expect(done.className).not.toBe(screen.getByText('1/2').className);
    style.remove();
  });

  it('al tocar un día se abre lo que hizo, ejercicio a ejercicio, y al tocarlo otra vez se cierra', () => {
    view();
    const day = button(/^mar, 7 jul/);
    fireEvent.click(day);
    const text = document.querySelector('.month-session').textContent;
    expect(text).toMatch(/Tirón/);
    expect(text).toMatch(/↗.*Remo.*55 kg × 8, 8, 8/);
    expect(text).toMatch(/Curl.*20 kg × 10, 9, 9/);
    expect(text).toMatch(/Agarre ancho/);
    fireEvent.click(day);
    expect(document.querySelector('.month-session')).toBeNull();
  });

  it('se va al mes anterior, y no más allá de hoy', () => {
    view();
    expect(button('Mes siguiente').disabled).toBe(true);
    fireEvent.click(button('Mes anterior'));
    expect(document.querySelector('.month').textContent).toMatch(/Junio.*1 entreno/);
    fireEvent.click(button('Mes siguiente'));
    expect(document.querySelector('.month').textContent).toMatch(/Julio/);
  });

  it('también se pasa arrastrando hacia un lado, pero no al bajar por la pantalla ni más allá de hoy', () => {
    view();
    const drag = (x, y) => {
      const el = document.querySelector('.month-weeks');
      fireEvent.touchStart(el, { changedTouches: [{ clientX: 200, clientY: 300 }] });
      fireEvent.touchEnd(el, { changedTouches: [{ clientX: 200 + x, clientY: 300 + y }] });
      return document.querySelector('.month h2').textContent;
    };
    expect(drag(-120, 5)).toMatch(/Julio/);
    expect(drag(80, 200)).toMatch(/Julio/);
    expect(drag(120, 5)).toMatch(/Junio/);
    expect(drag(-120, 5)).toMatch(/Julio/);
  });

  it('al volver de un ejercicio, el calendario sigue donde estaba', () => {
    view();
    fireEvent.click(button('Mes anterior'));
    fireEvent.click(document.querySelector('.trend-row'));
    fireEvent.click(button('Atrás'));
    expect(document.querySelector('.month').textContent).toMatch(/Junio/);
  });
});

describe('detalle de un ejercicio', () => {
  it('se ven los dibujos y se abre cómo se hace', () => {
    open(weeks('Hack squat', 1, 2, 80));
    enter('Hack squat');
    const button = screen.getByRole('button', { name: /Cómo se hace/ });
    expect(button.querySelectorAll('img')).toHaveLength(2);
    fireEvent.click(button);
    expect(within(screen.getByRole('dialog', { name: 'Hack squat' })).getAllByRole('listitem').length).toBeGreaterThan(2);
  });

  it('un dibujo nuestro no se cita como de RepDB', () => {
    open([...weeks('Hack squat', 1, 1, 80), ...weeks('Press inclinado máquina', 1, 1, 25)]);
    const credit = (name) => { search(name); enter(name); fireEvent.click(screen.getByRole('button', { name: /Cómo se hace/ })); return document.querySelector('.guide-credit').textContent; };
    expect(credit('Press inclinado máquina')).not.toMatch(/RepDB/);
    cleanup();
    open(weeks('Hack squat', 1, 1, 80));
    expect(credit('Hack squat')).toMatch(/RepDB/);
  });

  it('uno propio, sin ficha, no lo enseña', () => {
    open(weeks('Mi máquina rara', 1, 2, 80));
    search('rara');
    enter('Mi máquina rara');
    expect(screen.queryByRole('button', { name: /Cómo se hace/ })).toBeNull();
  });

  it('el historial no se corta sin avisar', () => {
    open(weeks('Hack squat', 1, 45, 80));
    enter('Hack squat');
    expect(past()).toHaveLength(20);
    fireEvent.click(screen.getByRole('button', { name: 'Ver 25 más antiguas' }));
    expect(past()).toHaveLength(45);
  });

  it('cada sesión lleva el día de la semana y el año', () => {
    open([session('2025-04-28', 0, { 'Hack squat': same(3, 80, 8) }), session('2026-06-02', 0, { 'Hack squat': same(3, 80, 8) })]);
    enter('Hack squat');
    const [now, old] = [...document.querySelectorAll('.history-date')].map(x => x.textContent);
    expect(old).toMatch(/lun.*28.*abr.*2025/);
    expect(now).toMatch(/mar.*2.*jun.*2026/);
  });

  // Con el nombre cortado, «Press inclinado máquina» y «Press inclinado mancuernas» parecían el mismo.
  it('el nombre del ejercicio se lee entero, sin puntos suspensivos', () => {
    open(weeks('Hack squat', 1, 1, 80));
    enter('Hack squat');
    const title = screen.getByRole('heading', { name: 'Hack squat' });
    const css = readFileSync('src/styles/styles.css', 'utf8');
    for (const name of title.classList) {
      const rule = css.match(new RegExp(`\\.${name} \\{[^}]*\\}`))?.[0] ?? '';
      expect(rule).not.toMatch(/ellipsis|nowrap/);
    }
  });
});

describe('series por músculo', () => {
  const PLAN = { days: [{ name: 'Todo', exercises: ['Press banca máquina', 'Dominadas lastradas', 'Hack squat', 'Femoral tumbado', 'Gemelo máquina', 'Aductor máquina'].map(ex) }] };
  const DATA = [0, 1, 2, 3, 4].map(i => session(isoDaysAgo(7 * i), 0, { 'Press banca máquina': same(i ? 2 : 3, 50, 8) }));
  const muscles = () => [...document.querySelectorAll('.volume-row')].map(x => x.textContent);

  it('empieza por la media, se puede ver esta semana y al tocar un músculo dice de qué ejercicios sale', () => {
    open(DATA, PLAN);
    expect(muscles()[0]).toBe('Pecho2 de 3');
    fireEvent.click(screen.getByRole('tab', { name: 'Esta semana' }));
    expect(muscles()[0]).toBe('Pecho3 de 3');
    fireEvent.click(button(/^Pecho/));
    expect(document.querySelector('.volume-from').textContent).toMatch(/Press banca máquina3 de 3/);
  });

  it('salen seis y el resto con un toque', () => {
    open(DATA, PLAN);
    expect(muscles()).toHaveLength(6);
    fireEvent.click(button('Ver los 9 músculos'));
    expect(muscles()).toHaveLength(9);
    expect(screen.queryByRole('button', { name: /músculos$/ })).toBeNull();
  });

  it('la primera semana no hay media que enseñar; sin entrenos, no sale', () => {
    open(DATA.slice(0, 1), PLAN);
    expect(screen.queryByRole('tab', { name: /Media/ })).toBeNull();
    expect(muscles()[0]).toBe('Pecho3 de 3');
    cleanup();
    open([], PLAN);
    expect(screen.queryByText('Series por músculo')).toBeNull();
  });
});
