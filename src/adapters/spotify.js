import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';

const CLIENT_ID = 'ed133540052049508da54d81ee876526';

// En la app Android la web vive en https://localhost, que Spotify no acepta.
// Allí el login se abre en el navegador y vuelve con este enlace, que tiene
// que estar en Spotify Developer Dashboard → la app → Redirect URIs.
export const SPOTIFY_NATIVE_REDIRECT = 'com.rodrigohm.ironlog://spotify-callback';
const isNative = () => Capacitor.isNativePlatform();
const SCOPES = [
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing'
].join(' ');

const TOKEN_KEY = 'spotify_token';
const VERIFIER_KEY = 'spotify_verifier';
// En la web, el login de Google también vuelve con ?code=: esto los distingue.
const STATE = 'spotify';

function getRedirectUri() {
  return isNative() ? SPOTIFY_NATIVE_REDIRECT : window.location.origin + '/';
}

function base64UrlEncode(bytes) {
  let str = '';
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomString(length = 64) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes).slice(0, length);
}

async function sha256(text) {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(hash));
}

export async function startLogin() {
  const verifier = randomString(64);
  const challenge = await sha256(verifier);
  localStorage.setItem(VERIFIER_KEY, verifier);

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: getRedirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state: STATE,
    scope: SCOPES
  });
  const authUrl = `https://accounts.spotify.com/authorize?${params}`;
  if (isNative()) {
    await Browser.open({ url: authUrl });
    return;
  }
  window.location.href = authUrl;
}

/** Vuelta del login de Spotify en la app Android (enlace com.rodrigohm.ironlog://spotify-callback). */
export async function handleNativeCallback(url) {
  if (!url || !url.startsWith(SPOTIFY_NATIVE_REDIRECT)) return false;
  try { await Browser.close(); } catch {}
  const query = url.includes('?') ? url.split('?')[1].split('#')[0] : '';
  const code = new URLSearchParams(query).get('code');
  if (!code) return false;
  const ok = await exchangeCode(code);
  window.dispatchEvent(new Event('spotify-settings-change'));
  return ok;
}

export async function handleAuthCallback() {
  if (isNative()) return false;
  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  if (!code || url.searchParams.get('state') !== STATE) return false;
  const ok = await exchangeCode(code);
  window.history.replaceState({}, '', '/');
  return ok;
}

async function exchangeCode(code) {
  const verifier = localStorage.getItem(VERIFIER_KEY);
  if (!verifier) return false;

  const body = new URLSearchParams({
    client_id: CLIENT_ID,
    grant_type: 'authorization_code',
    code,
    redirect_uri: getRedirectUri(),
    code_verifier: verifier
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  if (!res.ok) {
    localStorage.removeItem(VERIFIER_KEY);
    return false;
  }
  const data = await res.json();
  saveToken(data);
  localStorage.removeItem(VERIFIER_KEY);
  return true;
}

function saveToken(data) {
  const token = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + (data.expires_in * 1000) - 30000
  };
  localStorage.setItem(TOKEN_KEY, JSON.stringify(token));
  return token;
}

function getStoredToken() {
  const raw = localStorage.getItem(TOKEN_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

async function refreshToken(token) {
  const body = new URLSearchParams({
    client_id: CLIENT_ID,
    grant_type: 'refresh_token',
    refresh_token: token.refresh_token
  });
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  if (!res.ok) {
    logout();
    return null;
  }
  const data = await res.json();
  return saveToken({ ...data, refresh_token: data.refresh_token || token.refresh_token });
}

async function getAccessToken() {
  const token = getStoredToken();
  if (!token) return null;
  if (Date.now() < token.expires_at) return token.access_token;
  const refreshed = await refreshToken(token);
  return refreshed?.access_token ?? null;
}

export function isLoggedIn() {
  return !!getStoredToken();
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(VERIFIER_KEY);
}

async function api(path, options = {}) {
  const accessToken = await getAccessToken();
  if (!accessToken) return { ok: false, status: 401 };
  const res = await fetch(`https://api.spotify.com/v1${path}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${accessToken}`
    }
  });
  if (res.status === 204) return { ok: true, status: 204, data: null };
  if (!res.ok) return { ok: false, status: res.status };
  const text = await res.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }
  return { ok: true, status: res.status, data };
}

export async function getPlaybackState() {
  const r = await api('/me/player');
  if (!r.ok || !r.data) return null;
  const t = r.data.item;
  if (!t) return null;
  const images = t.album?.images || [];
  return {
    trackId: t.id || t.uri || t.name,
    isPlaying: r.data.is_playing,
    title: t.name,
    artist: (t.artists || []).map(a => a.name).join(', '),
    // ~300 px: carga más rápido que la de 640 y se ve igual en el mini player.
    image: (images[1] ?? images[0])?.url ?? null,
    imageSmall: images[images.length - 1]?.url ?? null,
    progressMs: r.data.progress_ms ?? 0,
    durationMs: t.duration_ms ?? 0,
    deviceName: r.data.device?.name ?? null
  };
}

export async function play()  { return api('/me/player/play',     { method: 'PUT' }); }
export async function pause() { return api('/me/player/pause',    { method: 'PUT' }); }
export async function next()  { return api('/me/player/next',     { method: 'POST' }); }
export async function prev()  { return api('/me/player/previous', { method: 'POST' }); }
