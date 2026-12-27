import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../src/App';
import { ask } from '../../src/components/ask';
import { CODE, installClub } from '../fakes/club';
import { OTHER, USER, db, enter, resetDb } from '../fakes/supabase';
import { pressBack, resetPhone } from '../fakes/capacitor';
import { PRESS, ROUTINE, isoDaysAgo, session } from '../fakes/training';

vi.mock('../../src/components/ask', () => ({ ask: vi.fn(async () => true) }));
vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('@capacitor/app', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const button = (name) => screen.getByRole('button', { name });
const no = (name) => screen.queryByRole('button', { name });
const press = (el) => act(async () => { fireEvent.click(el); });
const toast = () => document.querySelector('.toast')?.textContent ?? '';
const clubSwitch = () => screen.getByRole('switch', { name: 'Club' });
const link = (code) => `https://iron-log-peach.vercel.app/#amigo=${code}`;
const write = (name) => fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: name } });
const card = (title) => within(screen.getByRole('region', { name: title }));
let club, writeText;

const start = (people) => { club = installClub(people); };
const go = async () => { render(<App />); await screen.findByRole('button', { name: 'Inicio' }); await act(async () => {}); };
const settings = async () => { await press(button('Perfil')); await press(button('Ajustes')); };
const toFeed = async () => { await go(); await press(button('IRON/CLUB')); };
const enterClub = async () => { await toFeed(); await press(button('Amigos')); };

beforeEach(() => {
  resetPhone({ native: false });
  resetDb({ routines: [{ name: ROUTINE.name, days: ROUTINE.days, is_active: true, created_at: '0' }] });
  sessionStorage.clear();
  history.replaceState(null, '', '/');
  writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] }));
  ask.mockReset();
  window.scrollTo = () => {};
  return () => { vi.unstubAllGlobals(); delete navigator.clipboard; };
});

describe('apagado', () => {
  it('no aparece en ningún sitio, salvo el interruptor de Ajustes', async () => {
    start();
    await go();
    for (const tab of ['Inicio', 'Progreso', 'Rutinas', 'Perfil']) {
      await press(button(tab));
      expect(document.body.textContent).not.toMatch(/club/i);
    }
    await press(button('Ajustes'));
    expect(clubSwitch().getAttribute('aria-checked')).toBe('false');
  });

  it('si la base de datos aún no lo tiene, la app va igual y al encenderlo lo dice', async () => {
    await go();
    await settings();
    await press(clubSwitch());
    expect(toast()).toMatch(/No se ha podido/);
    expect(clubSwitch().getAttribute('aria-checked')).toBe('false');
  });
});

describe('encender', () => {
  it('la primera vez pide el nombre y dice qué no se comparte; sin nombre no deja', async () => {
    start();
    await go();
    await settings();
    await press(clubSwitch());
    expect(document.body.textContent).toMatch(/peso.*diario.*notas.*no se comparten/);
    expect(button('Entrar en el Club').disabled).toBe(true);
    expect(club.profiles).toEqual({});
    write('  Ana ');
    await press(button('Entrar en el Club'));
    expect(club.profiles[USER.id]).toMatchObject({ name: 'Ana', active: true });
    expect(button('IRON/CLUB').getAttribute('aria-current')).toBe('page');
    expect(button('Mandar mi enlace')).toBeTruthy();
  });

  it('si se arrepiente antes de entrar, no se guarda nada', async () => {
    start();
    await go();
    await settings();
    await press(clubSwitch());
    write('Ana');
    await press(button('Volver'));
    expect(club.profiles).toEqual({});
    expect(no('IRON/CLUB')).toBeNull();
  });

  it('apagarlo lo esconde sin borrar nada, y al volver a encenderlo no pregunta otra vez', async () => {
    start({ [USER.id]: 'Ana', u9: 'Eva' });
    club.befriend(USER.id, 'u9');
    await go();
    await settings();
    expect(clubSwitch().getAttribute('aria-checked')).toBe('true');
    await press(clubSwitch());
    expect(no('IRON/CLUB')).toBeNull();
    expect([club.profiles[USER.id].active, club.friends.length]).toEqual([false, 1]);
    await press(clubSwitch());
    await press(button('IRON/CLUB'));
    await press(button('Amigos'));
    expect(card('Tus amigos').getByText('Eva')).toBeTruthy();
  });

  it('sin red no finge que se ha apagado', async () => {
    start({ [USER.id]: 'Ana' });
    await go();
    await settings();
    db.offline = true;
    await press(clubSwitch());
    expect(toast()).toMatch(/No se ha podido/);
    expect(clubSwitch().getAttribute('aria-checked')).toBe('true');
    expect(button('IRON/CLUB')).toBeTruthy();
  });
});

describe('dos lados', () => {
  beforeEach(() => start({ [USER.id]: 'Ana' }));

  it('la app abre siempre en entrenar, también si la cerraste en el Club', async () => {
    const { unmount } = render(<App />);
    await press(await screen.findByRole('button', { name: 'IRON/CLUB' }));
    expect(no('Rutinas')).toBeNull();
    expect(button('Amigos')).toBeTruthy();
    unmount();
    await go();
    expect(button('IRON/LOG').getAttribute('aria-current')).toBe('page');
    expect(button('Rutinas')).toBeTruthy();
  });

  it('al volver, sigues donde estabas', async () => {
    await go();
    await press(button('Rutinas'));
    await press(button('IRON/CLUB'));
    await press(button('IRON/LOG'));
    expect(document.querySelector('.using h2').textContent).toBe(ROUTINE.name);
  });

  it('cada lado con su fondo, y el disco no cambia de color', async () => {
    const look = (name) => document.documentElement.style.getPropertyValue(name);
    await go();
    const accent = look('--accent');
    await press(button('IRON/CLUB'));
    expect(look('--bg')).toBe('#1d1d20');
    expect(look('--disc')).toBe(accent);
    await press(button('IRON/LOG'));
    expect([look('--bg'), look('--accent')]).toEqual(['#121110', accent]);
  });

  it('entrenando no existe, y al salir vuelves a entrenar', async () => {
    await enterClub();
    await press(button(/^Entrenar/));
    expect(document.body.textContent).toContain('Press inclinado');
    expect(no('IRON/CLUB')).toBeNull();
    await press(button(/Atrás/));
    expect(button('IRON/LOG').getAttribute('aria-current')).toBe('page');
  });

  it('sin red se sabe que está encendido, y la lista lo dice y deja reintentar', async () => {
    await go();
    db.offline = true;
    await press(button('IRON/CLUB'));
    expect(screen.getByText(/Sin conexión/)).toBeTruthy();
    db.offline = false;
    await press(button('Reintentar'));
    expect(button('Mandar mi enlace')).toBeTruthy();
  });

  it('al cambiar de cuenta no queda el Club de la anterior', async () => {
    await enterClub();
    await act(async () => enter(null));
    expect(document.documentElement.style.getPropertyValue('--bg')).toBe('#121110');
    await act(async () => enter(OTHER));
    await screen.findByRole('button', { name: 'Inicio' });
    expect(no('IRON/CLUB')).toBeNull();
  });
});

describe('amigos', () => {
  beforeEach(() => start({ [USER.id]: 'Ana', u8: 'Leo', u9: 'Eva' }));

  it('manda tu enlace', async () => {
    await enterClub();
    await press(button('Mandar mi enlace'));
    expect(writeText).toHaveBeenCalledWith(link(CODE(1)));
    expect(toast()).toMatch(/copiado/);
  });

  it('aceptar o decir que no a quien te lo pide', async () => {
    club.befriend('u8', USER.id, false);
    club.befriend('u9', USER.id, false);
    await enterClub();
    await press(button('Aceptar a Leo'));
    expect(card('Tus amigos').getByText('Leo')).toBeTruthy();
    await press(button('No aceptar a Eva'));
    expect(screen.queryByText('Eva')).toBeNull();
    expect(club.friends).toHaveLength(1);
  });

  it('lo que has pedido se ve aparte y se puede retirar', async () => {
    club.befriend(USER.id, 'u9', false);
    await enterClub();
    expect(card('Has pedido amistad').getByText('Eva')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Tus amigos' })).toBeNull();
    await press(button('Retirar la petición a Eva'));
    expect(club.friends).toEqual([]);
  });

  it('quitar pregunta antes, y dice que no le llega aviso', async () => {
    club.befriend(USER.id, 'u9');
    await enterClub();
    await press(button(/^Eva/));
    await press(button('Opciones de Eva'));
    expect(screen.getByRole('dialog').textContent).toMatch(/No le llega aviso/);
    ask.mockResolvedValueOnce(false);
    await press(button(/^Quitar de amigos/));
    expect(club.friends).toHaveLength(1);
    await press(button(/^Quitar de amigos/));
    expect(club.friends).toEqual([]);
    expect(screen.queryByText('Eva')).toBeNull();
  });

  it('bloquear, y desbloquear desde tu perfil', async () => {
    club.befriend('u9', USER.id);
    await enterClub();
    await press(button(/^Eva/));
    await press(button('Opciones de Eva'));
    await press(button(/^Bloquear/));
    expect(club.blocks).toMatchObject([{ user: USER.id, blocked: 'u9' }]);
    await press(button('Perfil'));
    await press(button('Desbloquear a Eva'));
    expect(club.blocks).toEqual([]);
    expect(screen.queryByText('Bloqueados')).toBeNull();
  });

  it('si falla la red, no cambia nada y lo dice', async () => {
    club.befriend('u8', USER.id, false);
    await enterClub();
    db.offline = true;
    await press(button('Aceptar a Leo'));
    expect(toast()).toMatch(/Sin conexión/);
    expect(button('Aceptar a Leo').disabled).toBe(false);
  });
});

describe('tu perfil', () => {
  beforeEach(async () => { start({ [USER.id]: 'Ana', u9: 'Eva' }); club.befriend(USER.id, 'u9'); await enterClub(); await press(button('Perfil')); });

  it('cambiar el nombre', async () => {
    expect(no('Guardar nombre')).toBeNull();
    write('Ana M.');
    await press(button('Guardar nombre'));
    expect(club.profiles[USER.id].name).toBe('Ana M.');
    expect(no('Guardar nombre')).toBeNull();
    write('   ');
    expect(button('Guardar nombre').disabled).toBe(true);
  });

  it('cambiar el enlace deja sin valor el anterior, y pregunta', async () => {
    ask.mockResolvedValueOnce(false);
    await press(button(/^Cambiar mi enlace/));
    expect(club.profiles[USER.id].code).toBe(CODE(1));
    await press(button(/^Cambiar mi enlace/));
    const { code } = club.profiles[USER.id];
    expect(code).not.toBe(CODE(1));
    await press(button('Mandar mi enlace'));
    expect(writeText).toHaveBeenCalledWith(link(code));
  });

  it('borrar el perfil pregunta, lo borra todo y vuelves a entrenar', async () => {
    ask.mockResolvedValueOnce(false);
    await press(button(/^Borrar mi perfil/));
    expect(club.profiles[USER.id]).toBeTruthy();
    await press(button(/^Borrar mi perfil/));
    expect([club.profiles[USER.id], club.friends]).toEqual([undefined, []]);
    expect(no('IRON/CLUB')).toBeNull();
    expect(button('Rutinas')).toBeTruthy();
  });
});

describe('abrir el enlace de alguien', () => {
  const arrive = (code) => history.replaceState(null, '', `/#amigo=${code}`);
  const TITLE = 'Te han mandado un enlace del Club';

  it('dice de quién es y no pide nada hasta que tú quieras', async () => {
    start({ [USER.id]: 'Ana', u9: 'Eva' });
    arrive(CODE(2));
    await go();
    await screen.findByText('Eva');
    expect(club.friends).toEqual([]);
    await press(button('Pedir amistad'));
    expect(club.friends).toMatchObject([{ asker: USER.id, asked: 'u9', accepted: false }]);
    expect(screen.getByText(/Falta que acepte/)).toBeTruthy();
  });

  it('si ya te lo había pedido, quedáis como amigos', async () => {
    start({ [USER.id]: 'Ana', u9: 'Eva' });
    club.befriend('u9', USER.id, false);
    arrive(CODE(2));
    await go();
    await press(await screen.findByRole('button', { name: 'Aceptar' }));
    expect(club.friends[0].accepted).toBe(true);
    await press(button('Ver tus amigos'));
    expect(card('Tus amigos').getByText('Eva')).toBeTruthy();
  });

  it('sin el Club, primero crea su perfil y luego decide si lo pide', async () => {
    start({ u9: 'Eva' });
    arrive(CODE(1));
    await go();
    await press(await screen.findByRole('button', { name: 'Encender el Club' }));
    write('Ana');
    await press(button('Entrar en el Club'));
    expect(club.friends).toEqual([]);
    await press(await screen.findByRole('button', { name: 'Pedir amistad' }));
    expect(club.friends).toHaveLength(1);
  });

  it('con el Club apagado, encenderlo es un toque y conserva el perfil', async () => {
    start({ [USER.id]: 'Ana', u9: 'Eva' });
    club.profiles[USER.id].active = false;
    arrive(CODE(2));
    await go();
    await press(await screen.findByRole('button', { name: 'Encender el Club' }));
    expect(club.profiles[USER.id]).toMatchObject({ name: 'Ana', active: true });
    expect(await screen.findByRole('button', { name: 'Pedir amistad' })).toBeTruthy();
  });

  it('si no quiere, cierra y todo sigue apagado', async () => {
    start({ u9: 'Eva' });
    arrive(CODE(1));
    await go();
    await screen.findByText('Eva');
    await press(within(screen.getByText(TITLE).closest('.full')).getByRole('button', { name: 'Volver' }));
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(club.profiles[USER.id]).toBeUndefined();
    expect(no('IRON/CLUB')).toBeNull();
  });

  it('el tuyo, el que ya no vale y sin red: cada uno dice lo suyo', async () => {
    start({ [USER.id]: 'Ana' });
    arrive(CODE(1));
    await go();
    expect(await screen.findByText(/Este es tu enlace/)).toBeTruthy();
    await act(async () => { arrive(CODE(7)); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    expect(await screen.findByText(/ya no vale/)).toBeTruthy();
    db.offline = true;
    await act(async () => { arrive(CODE(8)); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    expect(await screen.findByText(/Sin conexión/)).toBeTruthy();
    expect(button('Reintentar')).toBeTruthy();
  });

  it('sin haber entrado en la cuenta, lo dice y espera a que entre', async () => {
    start({ u9: 'Eva' });
    db.user = null;
    arrive(CODE(1));
    render(<App />);
    await screen.findByText(TITLE);
    await act(async () => enter(USER));
    expect(await screen.findByText('Eva')).toBeTruthy();
  });
});

it('el atrás del móvil: del amigo a la lista, y del Club a entrenar', async () => {
  resetPhone();
  start({ [USER.id]: 'Ana', u9: 'Eva' });
  club.befriend(USER.id, 'u9');
  await enterClub();
  await press(button(/^Eva/));
  const back = () => act(async () => { pressBack(); });
  await back();
  expect(card('Tus amigos').getByText('Eva')).toBeTruthy();
  await back();
  expect(button('Rutinas')).toBeTruthy();
});

describe('publicar un entreno', () => {
  const lastTime = session(isoDaysAgo(7), 0, { [PRESS.name]: [[60, 8], [60, 8]] });
  beforeEach(() => {
    vi.stubGlobal('scrollBy', () => {});
    start({ [USER.id]: 'Ana', u9: 'Eva' });
    club.befriend(USER.id, 'u9');
    db.tables.sessions = [7, 14, 21].map((n, i) => ({ id: `s${i}`, user_id: USER.id, workout_id: 0, date: isoDaysAgo(n), exercises: lastTime.exercises, duration_seconds: 3000, is_deload: false }));
  });
  const train = async () => {
    await go();
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem('iron_log_active_session', JSON.stringify({
      dayIndex: 1, elapsed: 3000, expandedIdx: 0, timer: null, savedAt: Date.now(), lastInteractionAt: Date.now(),
      session: { date: today, workoutId: 1, exercises: [{ name: 'Press inclinado', type: 'compound', note: 'me molesta', sets: [{ kg: '65', reps: '8', effort: 'hard', done: true }, { kg: '65', reps: '7', effort: 'hard', done: true }] }] },
    }));
    await press(button(/^Entrenar/));
    await press(button(/GUARDAR SESIÓN/i));
    await press(within(document.querySelector('.deload-modal')).getByRole('button', { name: 'Terminar y guardar' }));
    expect(document.body.textContent).toContain('¡Entreno completado!');
  };
  const open = async () => { await train(); await press(button(/^Publicar en el Club/)); };
  const choose = (name) => press(screen.getByRole('switch', { name }));

  it('no publica nada si no lo pides', async () => {
    await train();
    expect(club.posts).toEqual([]);
    await press(button('Volver al inicio'));
    expect(club.posts).toEqual([]);
  });

  it('con el Club apagado ni se menciona', async () => {
    club.profiles[USER.id].active = false;
    await train();
    expect(document.body.textContent).not.toMatch(/Club/);
  });

  it('dice qué va a salir y quién lo verá; los kilos vienen apagados', async () => {
    await open();
    const sheet = screen.getByRole('dialog', { name: 'Publicar en el Club' });
    expect(sheet.textContent).toMatch(/1 ejercicio · 2 series/);
    expect(sheet.textContent).toMatch(/Lo verá 1 persona/);
    expect(screen.getByRole('switch', { name: 'Kilos' }).getAttribute('aria-checked')).toBe('false');
    fireEvent.change(screen.getByLabelText('Di algo, si quieres'), { target: { value: 'Por fin' } });
    await press(button('Publicar'));
    expect(club.posts).toMatchObject([{ user: USER.id, workout: 1, title: 'Pierna', note: 'Por fin', records: 1, exercises: [{ name: 'Press inclinado', sets: 2, record: true }] }]);
    const { at, ...published } = club.posts[0]; // sin la hora: sus milésimas pueden ser 65
    expect(at).toBeTruthy();
    expect(JSON.stringify(published)).not.toMatch(/65|molesta|hard/);
    expect(screen.getByText(/Publicado/)).toBeTruthy();
    expect(no(/^Publicar en el Club/)).toBeNull();
  });

  it('con los kilos encendidos, y sin ejercicios no se pueden enseñar', async () => {
    await open();
    await choose('Kilos');
    await choose('Ejercicios y series');
    expect(screen.queryByRole('switch', { name: 'Kilos' })).toBeNull();
    await choose('Ejercicios y series');
    await press(button('Publicar'));
    expect(club.posts[0].exercises[0].kg).toEqual([[65, 8], [65, 7]]);
  });

  it('si en tu perfil has dicho que sí a los kilos, sale encendido', async () => {
    club.profiles[USER.id].kg = true;
    await open();
    expect(screen.getByRole('switch', { name: 'Kilos' }).getAttribute('aria-checked')).toBe('true');
  });

  it('sin red espera en el móvil y sale sola al volver', async () => {
    await open();
    db.offline = true;
    await press(button('Publicar'));
    expect(screen.getByText(/cuando haya conexión/)).toBeTruthy();
    expect(club.posts).toEqual([]);
    db.offline = false;
    await act(async () => { window.dispatchEvent(new Event('online')); });
    await act(async () => {});
    expect(club.posts).toHaveLength(1);
    await act(async () => { window.dispatchEvent(new Event('online')); });
    expect(club.posts).toHaveLength(1);
  });

  it('si apagas el Club con algo esperando, ya no sale', async () => {
    await open();
    db.offline = true;
    await press(button('Publicar'));
    db.offline = false;
    const publish = db.rpc.club_publish;
    db.rpc.club_publish = () => { throw new Error('sin red'); };
    await press(button('Volver al inicio'));
    await settings();
    await press(clubSwitch());
    db.rpc.club_publish = publish;
    await press(clubSwitch());
    await act(async () => { window.dispatchEvent(new Event('online')); });
    expect(club.posts).toEqual([]);
  });
});

describe('Novedades', () => {
  const EX = [{ name: 'Sentadilla', sets: 4, record: true }, { name: 'Curl polea', sets: 3 }];
  beforeEach(() => {
    start({ [USER.id]: 'Ana', u8: 'Leo', u9: 'Eva' });
    club.befriend(USER.id, 'u9');
  });

  it('lo de tus amigos y lo tuyo, lo último primero; de los demás, nada', async () => {
    club.post('u9', { title: 'Pierna', exercises: EX, records: 1, at: '2027-01-02T10:00:00Z' });
    club.post(USER.id, { title: 'Empuje', at: '2027-01-03T10:00:00Z' });
    club.post('u8', { title: 'Secreto' });
    await toFeed();
    expect(screen.getAllByRole('article').map(a => a.querySelector('h2').textContent)).toEqual(['Empuje', 'Pierna']);
    expect(document.body.textContent).toContain('50 min · 2 ejercicios · 1 récord');
    expect(screen.queryByText('Sentadilla')).toBeNull();
    await press(button('Ver ejercicios de Pierna'));
    expect(screen.getByText('4 series · récord')).toBeTruthy();
  });

  it('me gusta: se da y se quita, y al autor le dice de quién es', async () => {
    const p = club.post('u9');
    club.post(USER.id, { title: 'Empuje', likes: ['u9'] });
    await toFeed();
    expect(screen.getByText('Le gusta a Eva')).toBeTruthy();
    await press(button('Me gusta, 0'));
    expect(p.likes).toEqual([USER.id]);
    expect(button('Me gusta, 1').getAttribute('aria-pressed')).toBe('true');
    await press(button('Me gusta, 1'));
    expect(p.likes).toEqual([]);
    db.offline = true;
    await press(button('Me gusta, 0'));
    expect(button('Me gusta, 0')).toBeTruthy();
    expect(toast()).toMatch(/Sin conexión/);
  });

  it('borrar lo tuyo, preguntando', async () => {
    club.post(USER.id, { title: 'Empuje' });
    await toFeed();
    await press(button('Opciones de Empuje'));
    expect(no(/^Denunciar/)).toBeNull();
    ask.mockResolvedValueOnce(false);
    await press(button(/^Borrar la publicación/));
    expect(club.posts).toHaveLength(1);
    await press(button(/^Borrar la publicación/));
    expect(club.posts).toEqual([]);
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('denunciar: eliges el motivo y deja de salirte', async () => {
    club.post('u9', { note: 'algo feo' });
    await toFeed();
    await press(button('Opciones de Pierna'));
    expect(no(/^Borrar/)).toBeNull();
    await press(button(/^Denunciar/));
    await press(button(/^Es ofensivo/));
    expect(club.reports).toMatchObject([{ reporter: USER.id, reason: 'ofensivo' }]);
    expect(screen.queryByText('algo feo')).toBeNull();
    expect(club.posts).toHaveLength(1);
  });

  it('quien administra ve las denuncias y decide', async () => {
    club.admin = USER.id;
    const p = club.post('u9', { note: 'algo feo' });
    club.reports.push({ id: 90, post: p.id, reporter: 'u8', reason: 'spam', content: { name: 'Eva', title: 'Pierna', note: 'algo feo', exercises: [] } });
    await toFeed();
    const box = card('Denuncias por mirar');
    expect(box.getByText(/algo feo/)).toBeTruthy();
    await press(box.getByRole('button', { name: 'Borrar publicación' }));
    expect([club.posts, club.reports]).toEqual([[], []]);
    expect(screen.queryByRole('region', { name: 'Denuncias por mirar' })).toBeNull();
  });

  it('avisa de quien te pide amistad y te lleva', async () => {
    club.befriend('u8', USER.id, false);
    await toFeed();
    await press(button(/Leo te pide amistad/));
    expect(button('Aceptar a Leo')).toBeTruthy();
  });

  it('lo antiguo, al pedirlo', async () => {
    for (let i = 10; i < 32; i++) club.post('u9', { title: `Día ${i}`, at: `2026-11-01T10:${i}:00Z` });
    await toFeed();
    expect(screen.getAllByRole('article')).toHaveLength(20);
    await press(button('Ver más'));
    expect(screen.getAllByRole('article')).toHaveLength(22);
    expect(no('Ver más')).toBeNull();
  });

  it('al volver a la app sale lo que hayan publicado mientras', async () => {
    await toFeed();
    club.post('u9', { title: 'Pierna' });
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(screen.getAllByRole('article')).toHaveLength(1);
  });

  it('al tocar a un amigo, lo suyo', async () => {
    club.post('u9', { title: 'Pierna' });
    club.post(USER.id, { title: 'Empuje' });
    await enterClub();
    await press(button(/^Eva/));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText('Pierna')).toBeTruthy();
    await press(button('Volver'));
    expect(card('Tus amigos').getByText('Eva')).toBeTruthy();
  });

  it('enseñar mis kilos se guarda en el perfil', async () => {
    await toFeed();
    await press(button('Perfil'));
    await press(screen.getByRole('switch', { name: 'Enseñar mis kilos' }));
    expect(club.profiles[USER.id].kg).toBe(true);
  });
});

describe('borrar un entreno publicado', () => {
  const date = isoDaysAgo(3);
  beforeEach(() => {
    start({ [USER.id]: 'Ana' });
    db.tables.sessions = [{ id: 's0', user_id: USER.id, workout_id: 0, date, exercises: session(date, 0, { [PRESS.name]: [[60, 8]] }).exercises, duration_seconds: 3000, is_deload: false }];
    club.post(USER.id, { day: date, workout: 0, title: 'Empuje' });
  });
  const remove = async () => {
    await go();
    await press(button('Progreso'));
    const day = () => [...document.querySelectorAll('.month-day.done:not(.other)')].find(b => b.querySelector('b').textContent === String(Number(date.slice(8))));
    if (!day()) await press(button('Mes anterior')); // puede caer en el mes pasado
    await press(day());
    await press(button('Corregir este entreno'));
    await press(button('Borrar este entreno'));
    await press(within(document.querySelector('.deload-modal')).getByRole('button', { name: /Borrar/ }));
    await act(async () => {});
  };

  it('ofrece borrar también la publicación', async () => {
    await remove();
    expect(ask.mock.calls.at(-1)[0].title).toMatch(/publicación/);
    expect(club.posts).toEqual([]);
  });

  it('y si dice que no, se queda', async () => {
    ask.mockResolvedValue(false);
    await remove();
    expect(db.tables.sessions).toEqual([]);
    expect(club.posts).toHaveLength(1);
  });
});
