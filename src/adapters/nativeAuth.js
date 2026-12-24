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

export async function signInWithGoogle() {
  if (!isNative()) {
    return supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin }
    });
  }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: NATIVE_REDIRECT, skipBrowserRedirect: true }
  });
  if (error) return { error };
  await Browser.open({ url: data.url });
  return { error: null };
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
  const code = new URLSearchParams(query).get('code');
  if (code) await supabase.auth.exchangeCodeForSession(code);
}

export function initNativeAuth() {
  if (!isNative()) return;
  App.addListener('appUrlOpen', ({ url }) => { handleCallback(url); });
  // Si la app estaba cerrada y se abrió con el enlace de vuelta.
  App.getLaunchUrl().then(res => handleCallback(res?.url)).catch(() => {});
}
