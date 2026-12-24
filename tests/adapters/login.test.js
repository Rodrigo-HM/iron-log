import { beforeEach, describe, expect, it, vi } from 'vitest';

// Con el cliente de Supabase de verdad: solo la red es de mentira.
const native = vi.hoisted(() => ({ on: false, open: null }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native.on, getPlatform: () => (native.on ? 'android' : 'web') }, registerPlugin: () => ({}) }));
vi.mock('@capacitor/app', () => ({ App: { addListener: (_n, fn) => { native.open = fn; }, getLaunchUrl: async () => null } }));
vi.mock('@capacitor/browser', () => ({ Browser: { open: vi.fn(async () => {}), close: async () => {} } }));

const KEY = 'sb-gjyfttaymjefvzulrbia-auth-token';
const user = (id) => ({ id, aud: 'authenticated', email: `${id}@example.com`, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' });
const part = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '');
const until = () => Math.floor(Date.now() / 1000) + 3600;
const login = (id) => ({ access_token: `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: id, exp: until() })}.c2ln`, refresh_token: `r-${id}`, token_type: 'bearer', expires_in: 3600, expires_at: until(), user: user(id) });
const trap = () => { const s = login('atacante'); return `#access_token=${s.access_token}&refresh_token=${s.refresh_token}&expires_in=3600&expires_at=${s.expires_at}&token_type=bearer`; };
const calls = [];

beforeEach(() => {
  vi.resetModules();
  native.on = false;
  calls.length = 0;
  history.replaceState(null, '', '/');
  vi.stubGlobal('fetch', async (input, init) => {
    const url = String(input?.url ?? input);
    calls.push({ url, body: String(init?.body ?? '') });
    const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    if (url.includes('/auth/v1/user')) return json(user('atacante'));
    if (url.includes('grant_type=pkce')) return json(login('yo'));
    return json({ access_token: 's', refresh_token: 's', expires_in: 3600 });
  });
  return () => vi.unstubAllGlobals();
});
const inside = () => localStorage.setItem(KEY, JSON.stringify(login('yo')));
const who = async () => {
  const { supabase } = await import('../../src/adapters/supabase');
  return (await supabase.auth.getSession()).data.session?.user.id ?? null;
};
const exchanged = () => calls.filter(c => c.url.includes('grant_type=pkce'));

describe('un enlace no puede meterte en la cuenta de otro', () => {
  it('en la web', async () => {
    inside();
    history.replaceState(null, '', `/${trap()}`);
    expect(await who()).toBe('yo');
  });
  it('en la web, sin haber entrado', async () => {
    history.replaceState(null, '', `/${trap()}`);
    expect(await who()).toBeNull();
  });
  it('en Android', async () => {
    native.on = true;
    inside();
    const { initNativeAuth } = await import('../../src/adapters/nativeAuth');
    initNativeAuth();
    native.open({ url: `com.rodrigohm.ironlog://login-callback${trap()}` });
    await new Promise(r => setTimeout(r, 50));
    expect(await who()).toBe('yo');
  });
  it('un código que no se ha pedido desde este móvil tampoco vale', async () => {
    native.on = true;
    const { initNativeAuth } = await import('../../src/adapters/nativeAuth');
    initNativeAuth();
    native.open({ url: 'com.rodrigohm.ironlog://login-callback?code=robado' });
    await new Promise(r => setTimeout(r, 50));
    expect(await who()).toBeNull();
    expect(exchanged()).toEqual([]);
  });
});

describe('entrar con Google sigue funcionando', () => {
  it('en Android: se pide con un código y al volver se entra', async () => {
    native.on = true;
    const { initNativeAuth, signInWithGoogle } = await import('../../src/adapters/nativeAuth');
    const { Browser } = await import('@capacitor/browser');
    initNativeAuth();
    expect((await signInWithGoogle()).error).toBeNull();
    expect(Browser.open.mock.calls.at(-1)[0].url).toMatch(/provider=google.*code_challenge=/);
    native.open({ url: 'com.rodrigohm.ironlog://login-callback?code=bueno' });
    await vi.waitFor(async () => expect(await who()).toBe('yo'));
    expect(JSON.parse(exchanged()[0].body)).toMatchObject({ auth_code: 'bueno', code_verifier: expect.stringMatching(/.{40,}/) });
  });
  it('en la web, y aunque hubiera un Spotify a medias', async () => {
    localStorage.setItem('spotify_verifier', 'a-medias');
    localStorage.setItem(`${KEY}-code-verifier`, JSON.stringify('v'.repeat(50)));
    history.replaceState(null, '', '/?code=bueno');
    const { handleAuthCallback } = await import('../../src/adapters/spotify');
    const entering = who();
    expect(await handleAuthCallback()).toBe(false);
    expect(await entering).toBe('yo');
    expect(calls.filter(c => c.url.includes('spotify'))).toEqual([]);
  });
});

it('en Android, si Google vuelve con un error, la app se entera', async () => {
  native.on = true;
  const { initNativeAuth } = await import('../../src/adapters/nativeAuth');
  const { onLoginError } = await import('../../src/adapters/auth');
  const heard = vi.fn();
  const off = onLoginError(heard);
  initNativeAuth();
  native.open({ url: 'com.rodrigohm.ironlog://login-callback?error=server_error&error_description=Database+error+saving+new+user' });
  await vi.waitFor(() => expect(heard).toHaveBeenCalledWith(expect.stringMatching(/invitación/)));
  off();
});

it('la vuelta de Spotify en la web se reconoce', async () => {
  localStorage.setItem('spotify_verifier', 'v');
  history.replaceState(null, '', '/?code=abc&state=spotify');
  const { handleAuthCallback, isLoggedIn } = await import('../../src/adapters/spotify');
  expect(await handleAuthCallback()).toBe(true);
  expect(isLoggedIn()).toBe(true);
  expect(location.search).toBe('');
});
