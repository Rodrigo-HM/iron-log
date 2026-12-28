import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetPhone } from '../fakes/capacitor';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));

const KEY = 'sb-gjyfttaymjefvzulrbia-auth-token';
const HOUR = 3600;
const part = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '');
/** Lo que guarda el móvil al entrar. `left`: segundos que le quedan al permiso (dura una hora). */
const login = (left) => {
  const exp = Math.floor(Date.now() / 1000) + left;
  return { access_token: `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: 'yo', exp })}.c2ln`, refresh_token: 'r', token_type: 'bearer', expires_in: HOUR, expires_at: exp, user: { id: 'yo', aud: 'authenticated', email: 'yo@example.com' } };
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const HANGS = () => new Promise(() => {});

let stop;
/** Abre la app y apunta con quién se queda en cada momento (null: pantalla de entrar). */
async function open(reply) {
  vi.stubGlobal('fetch', vi.fn(reply));
  vi.resetModules();
  const { onUser } = await import('../../src/adapters/auth');
  const seen = [];
  stop = onUser(user => seen.push(user?.id ?? null));
  return seen;
}

beforeEach(() => {
  resetPhone();
  localStorage.clear();
  vi.useFakeTimers({ now: new Date('2026-06-15T10:00:00Z') });
  return () => { stop?.(); vi.useRealTimers(); vi.unstubAllGlobals(); };
});

describe('abrir la app horas después, con el permiso caducado', () => {
  beforeEach(() => localStorage.setItem(KEY, JSON.stringify(login(-5 * HOUR))));

  it('con la red lenta entra al momento, sin enseñar la pantalla de entrar', async () => {
    const seen = await open(HANGS);
    await vi.advanceTimersByTimeAsync(100);
    expect(seen).toEqual(['yo']);
    await vi.advanceTimersByTimeAsync(20000);
    expect(seen).not.toContain(null);
  });
  it('sin red, tampoco', async () => {
    const seen = await open(async () => { throw new TypeError('Failed to fetch'); });
    await vi.advanceTimersByTimeAsync(60000);
    expect(seen[0]).toBe('yo');
    expect(seen).not.toContain(null);
  });
  it('si la nube dice que ese acceso ya no vale, a la pantalla de entrar', async () => {
    const seen = await open(async () => json({ code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }, 400));
    await vi.advanceTimersByTimeAsync(5000);
    expect(seen.at(-1)).toBeNull();
  });
});

it('sin haber entrado nunca, la pantalla de entrar', async () => {
  const seen = await open(HANGS);
  await vi.advanceTimersByTimeAsync(100);
  expect(seen.at(-1)).toBeNull();
});
