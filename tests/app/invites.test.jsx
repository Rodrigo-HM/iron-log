import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../../src/App';
import { ask } from '../../src/components/ask';
import { db, resetDb } from '../fakes/supabase';
import { resetPhone } from '../fakes/capacitor';

vi.mock('../../src/components/ask', () => ({ ask: vi.fn(async () => true) }));
vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const TOKEN = 'ab'.repeat(32);
const LINK = `https://iron-log-peach.vercel.app/#invitacion=${TOKEN}`;
const button = (name) => screen.getByRole('button', { name });
const sheet = () => within(screen.getByRole('dialog'));
const press = (el) => act(async () => { fireEvent.click(el); });

beforeEach(() => {
  resetPhone({ native: false });
  resetDb();
  history.replaceState(null, '', '/');
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] }));
  ask.mockReset();
  window.scrollTo = () => {};
  return () => { vi.unstubAllGlobals(); delete navigator.clipboard; };
});

describe('invitar (Ajustes)', () => {
  const invites = [];
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString();
  async function open(admin = true) {
    invites.length = 0;
    Object.assign(db.rpc, {
      can_invite: () => admin,
      list_invites: () => structuredClone(invites),
      create_invite: () => { invites.unshift({ id: invites.length + 1, email: null, created_at: day(0), expires_at: day(7), used_at: null }); return TOKEN; },
      cancel_invite: ({ p_id }) => { invites.splice(invites.findIndex(i => i.id === p_id), 1); return true; },
    });
    render(<App />);
    await press(await screen.findByRole('button', { name: 'Perfil' }));
    await press(button('Ajustes'));
  }

  it('solo le sale al administrador', async () => {
    await open(false);
    expect(screen.queryByText('Invitaciones')).toBeNull();
  });
  it('crea un enlace, lo copia y sale en la lista', async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    await open();
    await press(await screen.findByRole('button', { name: /^Invitar a alguien/ }));
    await press(sheet().getByRole('button', { name: 'Crear enlace' }));
    expect(sheet().getByText(LINK)).toBeTruthy();
    await press(sheet().getByRole('button', { name: /Copiar enlace/ }));
    expect(writeText).toHaveBeenCalledWith(LINK);
    expect(sheet().getByText(/Sin abrir/)).toBeTruthy();
  });
  it('se ve quién la ha usado, y las que no se pueden anular', async () => {
    await open();
    invites.push({ id: 8, email: 'ana@example.com', created_at: day(-1), expires_at: day(6), used_at: day(0) }, { id: 9, email: 'eva@example.com', created_at: day(-1), expires_at: day(6), used_at: null });
    await press(await screen.findByRole('button', { name: /^Invitar a alguien/ }));
    expect(sheet().getByText('ana@example.com').parentElement.textContent).toMatch(/Cuenta creada/);
    expect(sheet().queryByRole('button', { name: 'Anular la de ana@example.com' })).toBeNull();
    await press(sheet().getByRole('button', { name: 'Anular la de eva@example.com' }));
    expect(sheet().queryByText('eva@example.com')).toBeNull();
  });
  it('de cada invitado, cuántos días entrena cada semana', async () => {
    await open();
    invites.push({ id: 8, email: 'ana@example.com', created_at: day(-20), expires_at: day(-13), used_at: day(-19) }, { id: 9, email: 'eva@example.com', created_at: day(-1), expires_at: day(6), used_at: null });
    db.rpc.invite_usage = () => [{ id: 8, weeks: [3, 4, 0] }];
    await press(await screen.findByRole('button', { name: /^Invitar a alguien/ }));
    expect(sheet().getByText('ana@example.com').parentElement.textContent).toMatch(/Días por semana: 3 · 4 · 0/);
    expect(sheet().getByText('eva@example.com').parentElement.textContent).not.toMatch(/Días por semana/);
  });
  it('si la base de datos aún no lo cuenta, las invitaciones salen igual', async () => {
    await open();
    invites.push({ id: 8, email: 'ana@example.com', created_at: day(-1), expires_at: day(6), used_at: day(0) });
    await press(await screen.findByRole('button', { name: /^Invitar a alguien/ }));
    expect(sheet().getByText('ana@example.com').parentElement.textContent).toMatch(/Cuenta creada/);
    expect(document.querySelector('.toast')?.textContent ?? '').toBe('');
  });
  it('sin red lo dice', async () => {
    await open();
    const row = await screen.findByRole('button', { name: /^Invitar a alguien/ });
    await press(row);
    db.offline = true;
    await press(sheet().getByRole('button', { name: 'Crear enlace' }));
    await waitFor(() => expect(document.querySelector('.toast').textContent).toMatch(/No se ha podido crear/));
  });
});

describe('entrar', () => {
  beforeEach(() => { db.user = null; });
  const email = (value) => fireEvent.change(screen.getByPlaceholderText('Tu correo de Google'), { target: { value } });

  it('sin invitación no se ofrece crear cuenta', async () => {
    render(<App />);
    await screen.findByRole('button', { name: 'Entrar' });
    expect(document.body.textContent).not.toMatch(/Crear cuenta|Crear una/);
    expect(screen.getByText(/necesitas una invitación/)).toBeTruthy();
  });
  it('con el enlace: apunta el correo y sigue con Google con ese correo', async () => {
    const claim = vi.fn(() => true);
    db.rpc.claim_invite = claim;
    history.replaceState(null, '', `/#invitacion=${TOKEN}`);
    render(<App />);
    await screen.findByText(/Te han invitado/);
    email('ana@example.com');
    await press(button('Continuar con Google'));
    expect(claim).toHaveBeenCalledWith({ p_token: TOKEN, p_email: 'ana@example.com' });
    expect(db.logins[0]).toMatchObject({ provider: 'google', options: { queryParams: { login_hint: 'ana@example.com' } } });
  });
  it('antes de entrar dice qué se guarda y qué ve quien invita', async () => {
    history.replaceState(null, '', `/#invitacion=${TOKEN}`);
    render(<App />);
    const text = (await screen.findByText(/Al continuar aceptas/)).textContent;
    expect(text).toMatch(/peso.*molestias/);
    expect(text).toMatch(/cuántos días entrenas/);
    expect(text).toMatch(/borr/);
  });
  it('un enlace gastado, caducado o anulado lo dice y no sigue', async () => {
    db.rpc.claim_invite = () => false;
    history.replaceState(null, '', `/#invitacion=${TOKEN}`);
    render(<App />);
    await screen.findByText(/Te han invitado/);
    email('ana@example.com');
    await press(button('Continuar con Google'));
    expect(screen.getByRole('alert').textContent).toMatch(/ya no vale/);
    expect(db.logins).toEqual([]);
  });
  it('sin red no dice que el enlace esté mal', async () => {
    db.offline = true;
    history.replaceState(null, '', `/#invitacion=${TOKEN}`);
    render(<App />);
    await screen.findByText(/Te han invitado/);
    email('ana@example.com');
    await press(button('Continuar con Google'));
    expect(screen.getByRole('alert').textContent).toMatch(/Sin conexión/);
  });
  it('si ya tiene cuenta, puede entrar como siempre', async () => {
    history.replaceState(null, '', `/#invitacion=${TOKEN}`);
    render(<App />);
    await press(await screen.findByRole('button', { name: /Ya tengo cuenta/ }));
    expect(button('Entrar')).toBeTruthy();
  });
  it('al volver de Google sin invitación, explica por qué no entra', async () => {
    history.replaceState(null, '', '/?error=server_error&error_code=unexpected_failure&error_description=Database+error+saving+new+user#error=server_error');
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/invitación/);
    expect(location.search + location.hash).toBe('');
  });
  it('si cancela en Google, solo dice que no se ha completado', async () => {
    history.replaceState(null, '', '/?error=access_denied&error_description=x');
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/No se ha completado/);
  });
});
