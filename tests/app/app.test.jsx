import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../../src/App';
import { startTheme } from '../../src/adapters/theme';
import { adjustRest, cancelRest, getRest } from '../../src/adapters/restTimer';
import { addDiaryTodo } from '../../src/adapters/storage';
import { db, resetDb } from '../fakes/supabase';
import { phone, pressBack, resetPhone, watchSends } from '../fakes/capacitor';
import { isoDaysAgo, ROUTINE, same, session } from '../fakes/training';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('@capacitor/app', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
// La canción y las gráficas no se prueban aquí (jsdom no dibuja).
vi.mock('../../src/components/SpotifyMiniPlayer', () => ({ SpotifyMiniPlayer: () => null }));
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const TODAY = isoDaysAgo(0);
const HISTORY = [
  session(isoDaysAgo(7), 0, { 'Press inclinado': same(3, 60, 9, 'hard') }),
  session(isoDaysAgo(8), 1, { Sentadilla: same(3, 100, 7, 'hard') }),
];

describe('ejercicios propios', () => {
  const OWN = { name: 'Press inclinado', type: 'compound', loadType: 'bar', main: ['Pecho'], muscles: [] };
  const profile = () => db.tables.settings[0].profile;
  const rename = async (name) => {
    tab('Rutinas');
    fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[0]);
    fireEvent.click(document.querySelector('.ex-row'));
    fireEvent.click(button(/^Editar ejercicio/));
    fireEvent.change(screen.getByLabelText('Nombre del ejercicio'), { target: { value: name } });
    await act(async () => { fireEvent.click(button('Guardar')); });
  };

  it('al cambiar el nombre, el historial y el peso propuesto siguen; los entrenos guardados no se reescriben', async () => {
    db.tables.settings[0].profile = { marks: [{ name: OWN.name, goal: 90 }] };
    await open();
    await rename('Press de casa');
    await waitFor(() => expect(profile().exercises).toEqual([{ ...OWN, name: 'Press de casa', was: [OWN.name] }]), soon);
    expect(profile().marks).toEqual([{ name: 'Press de casa', goal: 90 }]);
    fireEvent.click(button('Listo'));
    fireEvent.click(button('Volver')); // sin guardar la rutina: el nombre ya ha cambiado en todas partes
    tab('Progreso');
    fireEvent.click(document.querySelector('.month-day.done') ?? button('Mes anterior'));
    fireEvent.focus(screen.getByLabelText('Buscar ejercicio o músculo'));
    fireEvent.change(screen.getByLabelText('Buscar ejercicio o músculo'), { target: { value: 'press' } });
    expect([...document.querySelectorAll('.trend-name')].map(x => x.textContent)).toEqual(['Press de casa']);
    expect(db.tables.sessions[0].exercises[0].name).toBe(OWN.name);
  });

  it('sin conexión no se cambia el nombre: ni aquí ni a medias', async () => {
    await open();
    tab('Rutinas');
    db.offline = true;
    await rename('Press de casa');
    expect(document.querySelector('.toast').textContent).toMatch(/Sin conexión/);
    expect(screen.getByLabelText('Nombre del ejercicio').value).toBe('Press de casa'); // sigues en el formulario
    fireEvent.click(button('Cancelar'));
    expect(document.querySelector('.ex-row').textContent).toMatch(/^Press inclinado/);
  });
});

beforeEach(() => {
  resetPhone();
  resetDb({
    routines: [{ name: ROUTINE.name, days: ROUTINE.days, is_active: true, created_at: '1' }],
    sessions: HISTORY.map(s => ({ date: s.date, workout_id: s.workoutId, exercises: s.exercises })),
    settings: [{ phase: 'cut', body_weight: 80, weekly_goal: 3 }],
  });
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] }));
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  return async () => { await cancelRest(); vi.unstubAllGlobals(); };
});

const soon = { timeout: 4000 };
async function open() {
  startTheme();
  const app = render(<App />);
  await screen.findByLabelText('Cargando', {}, soon).catch(() => {});
  await waitFor(() => expect(phone.cleared + (phone.snapshot ? 1 : 0)).toBeGreaterThan(0), soon);
  return app;
}
const title = () => document.querySelector('.session-title')?.textContent ?? null;
const savedToday = () => db.tables.sessions.filter(s => s.date === TODAY);
const button = (name) => screen.getByRole('button', { name });
const tab = (name) => fireEvent.click([...document.querySelectorAll('nav button, .tabbar button, .tab-bar button')].find(b => b.textContent.includes(name)));

const sid = (day) => `${day}-${TODAY}`;
const empty = (day) => ({ exercises: ROUTINE.days[day].exercises.map(e => ({ name: e.name, type: e.type, scheme: null, sets: Array.from({ length: e.sets }, () => ({ kg: '', reps: '', effort: null })) })) });
const start = (day, id) => ({ id, type: 'start', sid: sid(day), day, date: TODAY, at: id, session: empty(day) });
const set = (day, id, n, kg, reps, effort) => ({ id, type: 'set', sid: sid(day), ex: 0, set: n, kg: String(kg), reps: String(reps), effort, at: id, rest: 180, endAt: id + 180000 });
const end = (day, id, type = 'finish', over = {}) => ({ id, type, sid: sid(day), at: id, watch: true, ...over });
const send = (...actions) => act(async () => { watchSends(...actions); });
const T = Date.now() - 600000;

const goHome = () => waitFor(() => expect(title()).toBeNull(), soon);
const nothingLeft = () => {
  expect(savedToday()).toEqual([]);
  expect(localStorage.getItem('iron_log_active_session')).toBeNull();
  expect(localStorage.getItem('iron_log_pending_sessions')).toBeNull();
  expect(localStorage.getItem('iron_log_diary_todo')).toBeNull();
};

describe('entreno empezado en el reloj', () => {
  it('con la app abierta: se abre en el móvil, apunta las series y al terminar se guarda una vez', async () => {
    await open();
    await send(start(0, T));
    await waitFor(() => expect(title()).toBe('Empuje'), soon);
    await send(set(0, T + 1, 0, 60, 8, 'fail'));
    await waitFor(() => expect(phone.snapshot).toMatchObject({ done: 1, ack: T + 1 }), soon);
    expect(phone.snapshot.steps[0]).toMatchObject({ set: 1, kg: '57.5' }); // aviso en directo
    await send(end(0, T + 2));
    await goHome();
    await waitFor(() => expect(savedToday()).toHaveLength(1), soon);
    expect(savedToday()[0].exercises[0].sets).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem('iron_log_diary_todo'))).toHaveLength(1);
  });

  it('entero con la app cerrada: al abrirla ya está guardado', async () => {
    phone.queue = [start(0, T), set(0, T + 1, 0, 60, 9, 'hard'), end(0, T + 300000)];
    await open();
    await waitFor(() => expect(savedToday()).toHaveLength(1), soon);
    expect(savedToday()[0]).toMatchObject({ workout_id: 0, duration_seconds: 300 });
    expect(title()).toBeNull();
  });
});

describe('descartar no cuenta en absoluto', () => {
  for (const [how, bye] of [['reloj nuevo', end(0, T + 5, 'discard')], ['reloj antiguo', end(0, T + 5, 'finish', { discard: true })]]) {
    it(`con la app abierta (${how})`, async () => {
      await open();
      await send(start(0, T), set(0, T + 1, 0, 60, 9, 'hard'));
      await waitFor(() => expect(phone.snapshot?.done).toBe(1), soon);
      await send(bye);
      await goHome();
      nothingLeft();
    });
    it(`con la app cerrada (${how})`, async () => {
      phone.queue = [start(0, T), set(0, T + 1, 0, 60, 9, 'hard'), bye];
      await open();
      expect(title()).toBeNull();
      nothingLeft();
    });
  }

  it('empezado en el móvil y descartado en el reloj', async () => {
    await open();
    fireEvent.click(document.querySelector('.tab-disc'));
    fireEvent.click(button(/cambiar de entreno/));
    fireEvent.click(screen.getByRole('radio', { name: /Empuje/ }));
    fireEvent.click(button('Iniciar entrenamiento'));
    await waitFor(() => expect(phone.snapshot?.sid).toBe(sid(0)), soon);
    await send(end(0, T + 5, 'discard'));
    await goHome();
    nothingLeft();
  });
});

describe('apuntar desde la notificación, sin reloj', () => {
  it('sale la serie que toca y lo que se marca allí se apunta aquí, con su aviso', async () => {
    resetPhone({ watchNear: false });
    await open();
    fireEvent.click(document.querySelector('.tab-disc'));
    fireEvent.click(button(/cambiar de entreno/));
    fireEvent.click(screen.getByRole('radio', { name: /Empuje/ }));
    fireEvent.click(button('Iniciar entrenamiento'));
    await waitFor(() => expect(phone.snapshot?.steps[0]).toMatchObject({ ex: 0, set: 0 }), soon);
    expect(phone.inSession).toBeGreaterThan(0);
    await send(set(0, T + 1, 0, 60, 8, 'fail'));
    await waitFor(() => expect(phone.snapshot).toMatchObject({ done: 1 }), soon);
    expect(phone.snapshot.steps[0]).toMatchObject({ set: 1, kg: '57.5' });
  });
});

describe('Ajustes → Personalización', () => {
  it('elegir un color cambia la app, el reloj y la notificación, y se recuerda', async () => {
    const app = await open();
    await waitFor(() => expect(phone.menu?.accent).toBe('#ff4500'), soon);
    tab('Perfil');
    fireEvent.click(button('Ajustes'));
    fireEvent.click(button(/^Color/));
    expect(screen.getAllByRole('radio')).toHaveLength(6);
    expect(screen.getByRole('radio', { name: /Naranja/ }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: /Turquesa/ }));
    expect(screen.getByRole('radio', { name: /Turquesa/ }).getAttribute('aria-checked')).toBe('true');
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#1fd0c4');
    expect(phone.notificationColor).toBe('#0e9aa0');
    await waitFor(() => expect(phone.menu.accent).toBe('#0e9aa0'), soon); // sin salir de Ajustes
    expect(phone.menu.colors.accent).toBe('#1fd0c4');
    app.unmount();
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ajustes' }, soon));
    expect(button(/^Color/).textContent).toMatch(/Turquesa/);
  });
});

describe('pantallas', () => {
  it('se abren todas sin fallar', async () => {
    await open();
    for (const name of ['Progreso', 'Rutinas', 'Perfil', 'Inicio', 'Entrenar']) {
      tab(name);
      expect(document.body.textContent.length, name).toBeGreaterThan(100);
    }
    expect(title()).toBe('Pierna'); // el último fue Empuje
  });

  it('sin cuenta, la pantalla de entrar', async () => {
    db.user = null;
    render(<App />);
    expect(await screen.findByPlaceholderText('Email', {}, soon)).toBeTruthy();
    expect(button('Entrar')).toBeTruthy();
  });
});

describe('el disco del centro', () => {
  const disc = () => document.querySelector('.tab-disc');
  const bar = () => document.querySelector('.tab-bar');
  const saved = () => JSON.parse(localStorage.getItem('iron_log_active_session'));
  // Un entreno del móvil con la primera serie hecha y el descanso en marcha.
  const training = async () => {
    await open();
    fireEvent.click(disc());
    fireEvent.click(button('Iniciar entrenamiento'));
    const cells = () => document.querySelectorAll('.exercise-card')[0].querySelectorAll('.set-block')[0];
    for (const [i, v] of [[0, '100'], [1, '7']]) {
      const cell = () => cells().querySelectorAll('.set-input')[i];
      fireEvent.click(cell());
      fireEvent.change(cell(), { target: { value: v } });
      fireEvent.blur(cell());
    }
    fireEvent.click(within(cells()).getByText(/Justo/));
  };

  it('lleva grabado el entreno que toca y lo abre; dentro no hay barra', async () => {
    await open();
    expect(disc().textContent).toMatch(/Pierna.*Entrenar/);
    fireEvent.click(disc());
    expect(title()).toBe('Pierna');
    expect(bar()).toBeNull();
    fireEvent.click(button('Atrás'));
    expect(bar()).toBeTruthy();
  });

  it('al salir descansando enseña la cuenta atrás en cualquier pantalla y vuelve al entreno', async () => {
    await training();
    fireEvent.click(button('Atrás'));
    expect(disc().textContent).toMatch(/[23]:\d\d.*Descanso/);
    tab('Perfil');
    expect(disc().textContent).toMatch(/Descanso/);
    fireEvent.click(disc());
    expect(title()).toBe('Pierna');
    expect(document.querySelector('.rest-timer')).toBeTruthy();
  });

  it('sin descanso, la serie que toca', async () => {
    await training();
    fireEvent.click(button('Saltar'));
    fireEvent.click(button('Atrás'));
    await waitFor(() => expect(disc().textContent).toMatch(/2\/3.*Te toca/), soon);
  });

  it('un descanso saltado desde fuera (la notificación) no vuelve al entrar', async () => {
    await training();
    fireEvent.click(button('Atrás'));
    await act(async () => { await adjustRest(-600); });
    await waitFor(() => expect(disc().textContent).toMatch(/Te toca/), soon);
    fireEvent.click(disc());
    expect(document.querySelector('.rest-timer')).toBeNull();
  });

  it('si se suma tiempo desde fuera, al entrar se conserva', async () => {
    await training();
    fireEvent.click(button('Atrás'));
    const before = getRest().endAt;
    await act(async () => { await adjustRest(30); });
    fireEvent.click(disc());
    expect(getRest().endAt).toBe(before + 30000);
    await waitFor(() => expect(saved().timer.endAt).toBe(before + 30000), soon);
  });

  it('ya entrenado hoy: apagado, con el siguiente', async () => {
    db.tables.sessions.push({ id: 'x', user_id: 'u1', date: TODAY, workout_id: 1, exercises: HISTORY[1].exercises });
    await open();
    await waitFor(() => expect(disc().textContent).toMatch(/Tirón.*Siguiente/), soon);
    expect(disc().className).toMatch(/off/);
  });

  it('sin rutina activa, lleva a Rutinas', async () => {
    db.tables.routines = [];
    await open();
    fireEvent.click(await waitFor(disc, soon));
    expect(document.body.textContent).toMatch(/Mis rutinas/i);
    expect(bar()).toBeTruthy();
  });

  it('el atrás del móvil sale del entreno sin perderlo; con un panel abierto, solo cierra el panel', async () => {
    await training();
    fireEvent.click(button('Ajustes del entreno'));
    act(() => pressBack());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(title()).toBe('Pierna');
    act(() => pressBack());
    expect(title()).toBeNull();
    expect(saved().session.exercises[0].sets[0]).toMatchObject({ kg: '100', reps: '7' });
    act(() => pressBack()); // en Inicio no hace nada
    expect(disc().textContent).toMatch(/Descanso/);
  });

  it('el atrás del móvil cierra «¿Descartar sesión?» sin descartar', async () => {
    await training();
    fireEvent.click(button('Descartar sesión'));
    act(() => pressBack());
    expect(document.querySelector('.deload-modal')).toBeNull();
    expect(title()).toBe('Pierna');
  });
});

describe('mantener pulsado el disco', () => {
  const disc = () => document.querySelector('.tab-disc');
  const days = () => screen.queryAllByRole('radio');
  // El dedo se queda en el disco hasta que sale el menú; al soltar, el navegador puede mandar también el toque.
  const hold = async ({ click = true } = {}) => {
    fireEvent.pointerDown(disc());
    await waitFor(() => expect(days()).not.toHaveLength(0), soon);
    fireEvent.pointerUp(disc());
    if (click) fireEvent.click(disc());
  };
  const wait = (ms) => act(() => new Promise(r => setTimeout(r, ms)));

  it('salen los entrenos de la rutina y al tocar uno se abre ese', async () => {
    await open();
    await hold();
    expect(title()).toBeNull(); // soltar no abre el que toca
    expect(days().map(d => d.textContent)).toEqual([expect.stringMatching(/Empuje/), expect.stringMatching(/Pierna.*Te toca/), expect.stringMatching(/Tirón/), expect.stringMatching(/Entreno libre/)]);
    expect(screen.getByText('¿Qué entrenas hoy?')).toBeTruthy();
    expect(days().map(d => d.classList.contains('next'))).toEqual([false, true, false, false]); // en naranja, solo el que toca
    expect(days().map(d => d.querySelectorAll('.disc-plate').length)).toEqual([1, 1, 1, 0]); // un disco por día; el libre, un +
    fireEvent.click(days()[2]);
    expect(title()).toBe('Tirón');
    expect(days()).toHaveLength(0);
  });

  it('se cierra sin abrir nada: el disco, fuera, Escape o el atrás del móvil', async () => {
    await open();
    for (const [click, way] of [
      [true, () => { fireEvent.pointerDown(disc()); fireEvent.pointerUp(disc()); fireEvent.click(disc()); }],
      [false, () => fireEvent.click(document.querySelector('.day-back'))],
      [false, () => fireEvent.keyDown(document.body, { key: 'Escape' })],
      [true, () => act(() => pressBack())],
    ]) {
      await hold({ click });
      expect(days()).toHaveLength(4);
      way();
      expect(days()).toHaveLength(0);
      expect(title()).toBeNull();
    }
    fireEvent.click(disc()); // y un toque sigue abriendo el que toca
    expect(title()).toBe('Pierna');
  });

  it('un toque corto, o el dedo que se va, no saca el menú', async () => {
    await open();
    for (const leave of [fireEvent.pointerUp, fireEvent.pointerCancel, fireEvent.pointerLeave]) {
      fireEvent.pointerDown(disc());
      leave(disc());
    }
    await wait(700);
    expect(days()).toHaveLength(0);
  });

  it('con un entreno en marcha no hay menú: el disco vuelve a él', async () => {
    await open();
    fireEvent.click(disc());
    fireEvent.click(button('Iniciar entrenamiento'));
    await waitFor(() => expect(localStorage.getItem('iron_log_active_session')).toBeTruthy(), soon);
    fireEvent.click(button('Atrás'));
    fireEvent.pointerDown(disc());
    await wait(700);
    expect(days()).toHaveLength(0);
    fireEvent.pointerUp(disc());
    fireEvent.click(disc());
    expect(title()).toBe('Pierna');
  });
});

describe('elegir otro entreno sin salir de la pantalla', () => {
  const pick = () => screen.queryByRole('button', { name: /cambiar de entreno/ });

  it('antes de empezar, el nombre abre los demás días y se cambia al tocar uno', async () => {
    await open();
    fireEvent.click(document.querySelector('.tab-disc'));
    fireEvent.click(pick());
    expect(pick().getAttribute('aria-expanded')).toBe('true');
    const days = screen.getAllByRole('radio');
    expect(days.map(d => d.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false', 'false']);
    expect(days.map(d => d.textContent)).toEqual([expect.stringMatching(/Empuje/), expect.stringMatching(/Pierna.*Te toca/), expect.stringMatching(/Tirón/), expect.stringMatching(/Entreno libre/)]);
    fireEvent.click(days[2]);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(title()).toBe('Tirón');
    expect(document.querySelectorAll('.exercise-card')[0].textContent).toMatch(/Remo/);
    fireEvent.click(button('Iniciar entrenamiento'));
    await waitFor(() => expect(JSON.parse(localStorage.getItem('iron_log_active_session')).dayIndex).toBe(2), soon);
  });

  it('se cierra sin cambiar nada: el nombre otra vez, fuera, Escape o el atrás del móvil', async () => {
    await open();
    fireEvent.click(document.querySelector('.tab-disc'));
    const ways = [
      () => fireEvent.click(pick()),
      () => fireEvent.click(document.querySelector('.day-back')),
      () => fireEvent.keyDown(pick(), { key: 'Escape' }),
      () => act(() => pressBack()),
    ];
    for (const close of ways) {
      fireEvent.click(pick());
      expect(screen.getAllByRole('radio')).toHaveLength(4);
      close();
      expect(screen.queryByRole('radio')).toBeNull();
      expect(title()).toBe('Pierna');
    }
  });

  it('empezado ya no se puede cambiar', async () => {
    await open();
    fireEvent.click(document.querySelector('.tab-disc'));
    fireEvent.click(button('Iniciar entrenamiento'));
    expect(pick()).toBeNull();
    expect(title()).toBe('Pierna');
  });
});

describe('Inicio', () => {
  const home = () => document.querySelector('.home');
  const trained = (n) => db.tables.sessions.push({ id: `t${n}`, user_id: 'u1', date: isoDaysAgo(n), workout_id: 1, exercises: HISTORY[1].exercises });

  it('la semana: lo de hoy y lo que queda, sin la lista de días de la rutina', async () => {
    await open();
    expect(home().querySelectorAll('.home-day')).toHaveLength(7);
    expect(home().querySelector('.home-day.today').textContent).toMatch(/Pierna/);
    expect(home().querySelector('.home-week').textContent).toMatch(/0 de 3.*Te quedan Pierna, Tirón y Empuje/);
    expect(home().textContent).not.toMatch(/Otros días|Cambiar rutina/);
  });

  it('entrenado hoy, el día queda marcado con su nombre', async () => {
    trained(0);
    await open();
    await waitFor(() => expect(home().querySelector('.home-day.today').className).toMatch(/done/), soon);
    expect(home().querySelector('.home-day.today').textContent).toMatch(/Pierna/);
    expect(home().querySelector('.home-week').textContent).toMatch(/1 de 3.*Te quedan Tirón y Empuje/);
  });

  it('apuntar el peso sin salir de Inicio', async () => {
    await open();
    fireEvent.click(button('Apuntar peso'));
    const sheet = within(screen.getByRole('dialog', { name: 'Apuntar peso' }));
    fireEvent.click(sheet.getByRole('option', { name: '79' }));
    fireEvent.click(sheet.getByRole('option', { name: ',4' }));
    fireEvent.click(sheet.getByRole('button', { name: 'Listo' }));
    await waitFor(() => expect(db.tables.settings[0]).toMatchObject({ body_weight: 79.4, profile: { weights: [{ date: TODAY, kg: 79.4 }] } }), soon);
    expect(home().querySelector('.home-weight').textContent).toMatch(/79,4 kg.*Hoy/);
  });

  // Una rutina de 5 ejercicios: 4 suben (cada uno más que el anterior) y 1 baja.
  const progressing = () => {
    const names = ['Uno', 'Dos', 'Tres', 'Cuatro', 'Baja'];
    db.tables.routines[0].days = [{ name: 'Todo', exercises: names.map(name => ({ ...ROUTINE.days[0].exercises[0], name })) }];
    db.tables.sessions = [0, 1, 2, 3, 4, 5].map(n => ({
      id: `p${n}`, user_id: 'u1', date: isoDaysAgo(50 - n * 7), workout_id: 0,
      exercises: session('x', 0, Object.fromEntries(names.map((name, i) => [name, same(3, 100 + n * (i === 4 ? -3 : i + 2), 8)]))).exercises,
    }));
  };
  const rows = () => [...home().querySelectorAll('.trend-row')].map(r => r.querySelector('.trend-name').textContent);

  it('cómo vas: los 3 primeros de cada, sin salir de Inicio', async () => {
    progressing();
    await open();
    await waitFor(() => expect(rows()).toEqual(['Cuatro', 'Tres', 'Dos']), soon);
    fireEvent.click(button(/1.*Bajan/));
    expect(rows()).toEqual(['Baja']);
    fireEvent.click(button(/0.*Igual/));
    expect(rows()).toEqual([]);
    expect(home().textContent).toMatch(/Ninguno está igual/);
  });

  it('atajos: «Ver todo» abre Progreso con lo elegido, un ejercicio abre el suyo, y el peso, Perfil', async () => {
    progressing();
    await open();
    fireEvent.click(await screen.findByRole('button', { name: /1.*Bajan/ }, soon));
    fireEvent.click(button('Ver todo'));
    expect(home()).toBeNull();
    expect(document.querySelector('.trend-tab.down').getAttribute('aria-pressed')).toBe('true');
    tab('Inicio');
    fireEvent.click(button(/^Cuatro/));
    expect(home()).toBeNull();
    expect(document.querySelector('.trend-tab')).toBeNull(); // la ficha de ese ejercicio, no la lista
    expect(document.body.textContent).toMatch(/Cuatro/);
    tab('Inicio');
    fireEvent.click(button(/Ver tu peso/));
    expect(document.querySelector('.profile')).toBeTruthy();
  });
});

describe('comentario del último entreno', () => {
  const card = () => document.querySelector('.coach-card');
  const coach = () => { db.tables.coach_messages = [{ id: 1, user_id: 'u1', kind: 'info', title: 'Hola', body: 'Texto.', created_at: '2026-01-05T08:00:00Z', read_at: 'x' }]; };

  it('sin entrenador sale en Inicio y se lee entero en un panel; el atrás del móvil lo cierra', async () => {
    db.tables.sessions.push({ user_id: 'u1', date: TODAY, workout_id: 0, exercises: HISTORY[0].exercises }); // si no hay ninguno esta semana, el informe semanal
    await open();
    await waitFor(() => expect(card()?.textContent).toMatch(/^Tu último entreno.*Empuje: /), soon);
    fireEvent.click(screen.getAllByRole('button', { name: /Leer entero/ })[0]);
    expect(within(screen.getByRole('dialog')).getByText('La próxima vez:')).toBeTruthy();
    act(() => { pressBack(); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it('con entrenador comenta él', async () => {
    coach();
    await open();
    await screen.findByText('Hola', {}, soon);
    expect(document.querySelectorAll('.coach-card')).toHaveLength(1);
    expect(document.body.textContent).not.toMatch(/Tu último entreno/);
  });
  it('si no se han podido leer los mensajes, aún no se sabe: no sale', async () => {
    db.fail = (table) => table === 'coach_messages';
    await open();
    await screen.findByText('Tu semana', {}, soon);
    await act(async () => {});
    expect(card()).toBeNull();
  });
  it('a la semana ya no ayuda: se quita', async () => {
    db.tables.sessions = [{ user_id: 'u1', date: isoDaysAgo(9), workout_id: 0, exercises: HISTORY[0].exercises }];
    await open();
    await waitFor(() => expect(localStorage.getItem('iron_log_coach_messages')).toBe('[]'), soon);
    await act(async () => {});
    expect(document.body.textContent).not.toMatch(/Tu último entreno/);
  });
});

describe('chat con el entrenador', () => {
  it('se entra desde Inicio, ocupa la pantalla y el atrás del móvil vuelve', async () => {
    db.tables.coach_messages = [{ id: 1, user_id: 'u1', kind: 'info', title: 'Hola', body: 'Texto.', created_at: '2026-01-05T08:00:00Z', read_at: 'x' }];
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Pregúntame lo que quieras' }, soon));
    screen.getByLabelText('Mensaje para tu entrenador');
    expect(document.querySelector('.app-header')).toBeNull();
    expect(document.querySelector('.tab-bar')).toBeNull();
    act(() => { pressBack(); });
    await screen.findByRole('button', { name: 'Pregúntame lo que quieras' }, soon);
    expect(document.querySelector('.tab-bar')).not.toBeNull();
  });
});

describe('el atrás del móvil', () => {
  const back = () => act(() => { pressBack(); });
  const where = () => document.querySelector('.tab-bar .active')?.textContent;
  const heading = (name) => screen.queryByRole('heading', { name });

  it('de izquierda a derecha: Inicio, Rutinas, el disco, Progreso y Perfil', async () => {
    await open();
    expect([...document.querySelectorAll('.tab-bar button')].map(b => (b.classList.contains('tab-disc') ? 'disco' : b.textContent)))
      .toEqual(['Inicio', 'Rutinas', 'disco', 'Progreso', 'Perfil']);
  });
  it('desde Progreso, Rutinas y Perfil lleva a Inicio', async () => {
    await open();
    for (const name of ['Progreso', 'Rutinas', 'Perfil']) {
      tab(name);
      expect(where()).toContain(name);
      back();
      expect(where()).toContain('Inicio');
    }
  });

  it('de Ajustes a Perfil y de ahí a Inicio; con un panel abierto, antes el panel', async () => {
    await open();
    tab('Perfil');
    fireEvent.click(button('Ajustes'));
    fireEvent.click(button(/^Color/));
    back();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(heading('Ajustes')).not.toBeNull();
    fireEvent.click(button(/^Copia de seguridad/));
    fireEvent.click(button(/Borrar todos los entrenos/));
    back();
    expect(document.querySelector('.deload-modal')).toBeNull();
    screen.getByRole('dialog');
    back();
    back();
    expect(heading('Perfil')).not.toBeNull();
    back();
    expect(where()).toContain('Inicio');
  });

  it('del detalle de un ejercicio a la lista de Progreso', async () => {
    await open();
    tab('Progreso');
    fireEvent.click(screen.getByText('Sentadilla', { selector: '.trend-name' }));
    expect(document.querySelector('.trend-name')).toBeNull();
    back();
    expect(document.querySelector('.trend-name')).not.toBeNull();
    expect(where()).toContain('Progreso');
  });

  it('buscando un ejercicio, primero cierra la búsqueda', async () => {
    await open();
    tab('Progreso');
    fireEvent.focus(screen.getByLabelText('Buscar ejercicio o músculo'));
    expect(document.querySelector('.month')).toBeNull();
    back();
    expect(document.querySelector('.month')).not.toBeNull();
    expect(where()).toContain('Progreso');
    back();
    expect(where()).toContain('Inicio');
  });

  it('editando una rutina cierra el buscador, luego el editor, y pregunta si hay cambios', async () => {
    await open();
    tab('Rutinas');
    fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[0]);
    fireEvent.click(document.querySelector('.ex-row'));
    fireEvent.click(button(/^Cambiar por otro/));
    back();
    expect(document.querySelector('.picker-overlay')).toBeNull();
    back();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.change(screen.getByDisplayValue(ROUTINE.name), { target: { value: 'Otra' } });
    back();
    screen.getByText('¿Salir sin guardar?');
    await act(async () => back()); // atrás otra vez: sigues editando
    expect(screen.queryByText('¿Salir sin guardar?')).toBeNull();
    screen.getByText('Editar rutina');
    back();
    await act(async () => { fireEvent.click(button('Salir')); });
    expect(screen.queryByText('Editar rutina')).toBeNull();
    expect(where()).toContain('Rutinas');
  });

  it('cierra el diario pendiente sin borrarlo', async () => {
    addDiaryTodo({ date: isoDaysAgo(1), workoutId: 0, dayName: 'Empuje', mainExercise: null, showHunger: false });
    await open();
    fireEvent.click(button('Responder'));
    back();
    expect(document.querySelector('.deload-modal')).toBeNull();
    button('Responder');
  });
});

describe('entreno sin conexión', () => {
  it('Inicio dice que está en el móvil y que se subirá solo; al volver la conexión, se sube', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    localStorage.setItem('iron_log_pending_sessions', JSON.stringify([{ ...HISTORY[0], date: TODAY, pending: true }]));
    db.offline = true;
    await open();
    await screen.findByText('1 entreno guardado en el móvil. Se subirá solo cuando haya conexión.', {}, soon);
    db.offline = false;
    online.mockReturnValue(true);
    act(() => { window.dispatchEvent(new Event('online')); });
    await waitFor(() => expect(savedToday()).toHaveLength(1), soon);
    await waitFor(() => expect(screen.queryByText(/guardado en el móvil/)).toBeNull(), soon);
    online.mockRestore();
  });
});
