// Login con Google en la app Android.
// Google no permite iniciar sesión dentro de la vista web de la app, así que
// se abre en una pestaña del navegador y, al terminar, Supabase redirige a
// com.rodrigohm.ironlog://login-callback, que Android devuelve a la app.
// Esa URL tiene que estar en Supabase → Authentication → URL Configuration →
// Redirect URLs.

import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { supabase } from './supabase';
import { handleNativeCallback as handleSpotifyCallback, SPOTIFY_NATIVE_REDIRECT } from './spotify';

export const NATIVE_REDIRECT = 'com.rodrigohm.ironlog://login-callback';

const isNative = () => Capacitor.isNativePlatform();

/** Abre Google. `email`: con qué cuenta (la de la invitación), para que salga ya elegida. */
export async function signInWithGoogle(email) {
  const hint = email ? { queryParams: { login_hint: email } } : {};
  if (!isNative()) {
    return supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin, ...hint }
    });
  }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: NATIVE_REDIRECT, skipBrowserRedirect: true, ...hint }
  });
  if (error) return { error };
  await Browser.open({ url: data.url });
  return { error: null };
}

// La base de datos no deja crear una cuenta sin invitación y Supabase solo dice que
// no ha podido guardar el usuario.
function errorIn(params) {
  if (!params.get('error') && !params.get('error_description')) return null;
  return /saving new user|unexpected_failure|signup/i.test(params.toString().replace(/\+/g, ' '))
    ? 'Ese correo no tiene cuenta ni invitación. Para crearla abre tu enlace de invitación y entra con el correo que pongas allí.'
    : 'No se ha completado el acceso con Google. Prueba otra vez.';
}

let listener = null;
let missed = null; // error que llegó antes de pintar la pantalla de entrar
const report = (message) => { if (listener) listener(message); else missed = message; };

/** Avisa si se vuelve de Google sin haber podido entrar. Devuelve cómo dejar de escuchar. */
export function onLoginError(fn) {
  listener = fn;
  const inPage = isNative() ? null : errorIn(new URLSearchParams(window.location.search));
  if (inPage) window.history.replaceState(null, '', window.location.pathname);
  if (inPage ?? missed) fn(inPage ?? missed);
  missed = null;
  return () => { listener = null; };
}

const HANDLED_KEY = 'iron_log_handled_login_url';

async function handleCallback(url) {
  if (url && url.startsWith(SPOTIFY_NATIVE_REDIRECT)) {
    if (localStorage.getItem(HANDLED_KEY) === url) return;
    localStorage.setItem(HANDLED_KEY, url);
    await handleSpotifyCallback(url);
    return;
  }
  if (!url || !url.startsWith(NATIVE_REDIRECT)) return;
  // Si Android vuelve a abrir la app con el mismo enlace (p. ej. tras cerrarla
  // en segundo plano), no se reutiliza un código de login ya gastado.
  if (localStorage.getItem(HANDLED_KEY) === url) return;
  localStorage.setItem(HANDLED_KEY, url);
  try { await Browser.close(); } catch {}
  const query = url.includes('?') ? url.split('?')[1].split('#')[0] : '';
  // Solo con código (PKCE): una sesión que venga ya hecha en el enlace no se acepta.
  const params = new URLSearchParams(query);
  const code = params.get('code');
  if (code) await supabase.auth.exchangeCodeForSession(code);
  else if (errorIn(params)) report(errorIn(params));
}

export function initNativeAuth() {
  if (!isNative()) return;
  App.addListener('appUrlOpen', ({ url }) => { handleCallback(url); });
  // Si la app estaba cerrada y se abrió con el enlace de vuelta.
  App.getLaunchUrl().then(res => handleCallback(res?.url)).catch(() => {});
}
