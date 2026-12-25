import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../src/App';
import { CODE, installClub } from '../fakes/club';
import { OTHER, USER, db, enter, resetDb } from '../fakes/supabase';
import { pressBack, resetPhone } from '../fakes/capacitor';
import { ROUTINE } from '../fakes/training';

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
const enterClub = async () => { await go(); await press(button('IRON/CLUB')); };

beforeEach(() => {
  resetPhone({ native: false });
  resetDb({ routines: [{ name: ROUTINE.name, days: ROUTINE.days, is_active: true, created_at: '0' }] });
  sessionStorage.clear();
  history.replaceState(null, '', '/');
  writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] }));
  vi.stubGlobal('confirm', vi.fn(() => true));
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
    expect(screen.getByText('Aquí saldrán tus amigos')).toBeTruthy();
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
    expect([look('--bg'), look('--accent')]).toEqual(['', accent]);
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
    expect(screen.getByText('Aquí saldrán tus amigos')).toBeTruthy();
  });

  it('al cambiar de cuenta no queda el Club de la anterior', async () => {
    await enterClub();
    await act(async () => enter(null));
    expect(document.documentElement.style.getPropertyValue('--bg')).toBe('');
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
    expect(screen.getByRole('dialog').textContent).toMatch(/No le llega aviso/);
    confirm.mockReturnValueOnce(false);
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
    await press(button(/^Bloquear/));
    expect(club.blocks).toMatchObject([{ user: USER.id, blocked: 'u9' }]);
    await press(button('Tu perfil'));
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
  beforeEach(async () => { start({ [USER.id]: 'Ana', u9: 'Eva' }); club.befriend(USER.id, 'u9'); await enterClub(); await press(button('Tu perfil')); });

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
    confirm.mockReturnValueOnce(false);
    await press(button(/^Cambiar mi enlace/));
    expect(club.profiles[USER.id].code).toBe(CODE(1));
    await press(button(/^Cambiar mi enlace/));
    const { code } = club.profiles[USER.id];
    expect(code).not.toBe(CODE(1));
    await press(button('Mandar mi enlace'));
    expect(writeText).toHaveBeenCalledWith(link(code));
  });

  it('borrar el perfil pregunta, lo borra todo y vuelves a entrenar', async () => {
    confirm.mockReturnValueOnce(false);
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

it('el atrás del móvil: del Club a entrenar', async () => {
  resetPhone();
  start({ [USER.id]: 'Ana' });
  await enterClub();
  await act(async () => { pressBack(); });
  expect(button('Rutinas')).toBeTruthy();
});
