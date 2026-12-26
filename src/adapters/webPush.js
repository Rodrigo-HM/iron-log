// Aviso de fin de descanso por Web Push (iPhone y navegadores).
//
// En iPhone la web se congela con la pantalla bloqueada, así que el aviso lo
// manda el servidor: al empezar un descanso se guarda su fin en rest_pushes y
// Supabase envía una notificación push en ese momento (supabase/rest_push.sql
// y la Edge Function rest-push). Llega con el móvil bloqueado y, si hay Apple
// Watch emparejado, también al reloj.
//
// En la app Android no se usa: allí el cronómetro es nativo.

import { supabase } from './supabase';
import { isNativeTimer } from './restTimer';

// Clave pública VAPID: la misma que en la función (la privada solo está en sus secretos).
export const VAPID_PUBLIC_KEY = 'BFtdnvhsb2j7dul5i9VDncci5ZE09X_ERViYOf5FHl4gATG-tVQGXfUiNSb6Lzqh9R1jfDZqFtpLFRO1oJTKxU0';
const FLAG_KEY = 'iron_log_rest_push';

function b64uToBytes(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}

export function isIos() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
}

export function pushSupported() {
  return !isNativeTimer() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function pushEnabled() {
  try { return localStorage.getItem(FLAG_KEY) === '1'; } catch { return false; }
}

/**
 * 'native' (app Android) | 'needs-install' (iPhone sin añadir a inicio) |
 * 'unsupported' | 'denied' | 'on' | 'off'
 */
export function pushStatus() {
  if (isNativeTimer()) return 'native';
  if (isIos() && !isStandalone()) return 'needs-install';
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return pushEnabled() && Notification.permission === 'granted' ? 'on' : 'off';
}

async function userId() {
  const { data } = await supabase.auth.getSession();
  return data?.session?.user?.id ?? null;
}

async function saveSubscription(sub) {
  const uid = await userId();
  if (!uid) throw new Error('Inicia sesión primero');
  const json = sub.toJSON();
  const { error } = await supabase.from('push_subscriptions').upsert({
    user_id: uid,
    endpoint: json.endpoint,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
  }, { onConflict: 'endpoint' });
  if (error) throw new Error(error.message);
}

/** Pide permiso, suscribe este dispositivo y lo guarda en la cuenta. */
export async function enablePush() {
  if (!pushSupported()) throw new Error('Este navegador no admite avisos');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Sin permiso de notificaciones');
  const reg = await navigator.serviceWorker.ready;
  await (await reg.pushManager.getSubscription())?.unsubscribe(); // puede ser de otra clave: no llegaría nada
  await saveSubscription(await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: b64uToBytes(VAPID_PUBLIC_KEY),
  }));
  localStorage.setItem(FLAG_KEY, '1');
}

export async function disablePush() {
  localStorage.removeItem(FLAG_KEY);
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
      await sub.unsubscribe();
    }
  } catch {}
  cancelRestPush();
}

/** Al cambiar de cuenta: este móvil deja de recibir avisos (el servidor quita solo la suscripción caducada). */
export async function forgetPush() {
  if (!pushEnabled()) return;
  localStorage.removeItem(FLAG_KEY);
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    await (await reg?.pushManager.getSubscription())?.unsubscribe();
  } catch {}
}

/** Al abrir la app: vuelve a guardar la suscripción (el navegador puede renovarla). */
export async function refreshPushSubscription() {
  if (!pushEnabled() || !pushSupported() || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) await saveSubscription(sub);
    else await enablePush();
  } catch {}
}

// Las escrituras van en cola para que lleguen en orden (+30 s seguidos, saltar…).
let chain = Promise.resolve();
function enqueue(fn) {
  chain = chain.then(fn).catch(() => {});
  return chain;
}

/** Programa el aviso del servidor para endAt (ms). Sin red, falla en silencio. */
export function scheduleRestPush(endAt, title, body) {
  if (!pushEnabled() || isNativeTimer()) return Promise.resolve();
  return enqueue(async () => {
    const uid = await userId();
    if (!uid) return;
    await supabase.from('rest_pushes').upsert({
      user_id: uid,
      end_at: new Date(endAt).toISOString(),
      title: title || 'Descanso terminado',
      body: body || '¡A por la siguiente serie!',
      sent: false,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
  });
}

export function cancelRestPush() {
  if (!pushEnabled() || isNativeTimer()) return Promise.resolve();
  return enqueue(async () => {
    const uid = await userId();
    if (!uid) return;
    await supabase.from('rest_pushes').delete().eq('user_id', uid);
  });
}
