// Cronómetro de descanso común a todas las plataformas.
//
// - Android (app con Capacitor): plugin nativo "RestTimer". Un servicio en
//   primer plano mantiene la cuenta atrás en una notificación, pita a falta de
//   pocos segundos aunque la pantalla esté bloqueada (bajando el volumen de la
//   música, sin pararla) y vibra al terminar.
// - Web / iOS (PWA): cuenta atrás por hora real, pitidos programados en el
//   reloj de audio (no dependen de setTimeout) y aviso de respaldo del service
//   worker. Con la pantalla bloqueada el navegador puede congelarlo: por eso la
//   sesión mantiene la pantalla encendida (ver keepScreenOn). Si el aviso
//   push está activado, el servidor manda además una notificación al acabar
//   (ver webPush.js), que llega con el móvil bloqueado.
//
// La interfaz es la misma en todas: start / adjust / cancel / onFinish.

import { Capacitor, registerPlugin } from '@capacitor/core';
import { scheduleRestEnd, cancelRestEnd } from './restNotification';
import { scheduleRestPush, cancelRestPush } from './webPush';

// Pitidos al final del descanso, en ms respecto al final (0 = final).
export const BEEP_OFFSETS_MS = [-2000, -1000, 0];

const NativeRestTimer = registerPlugin('RestTimer');

export function isNativeTimer() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

// ─── AUDIO WEB ────────────────────────────────────────────────────────────
// Un único AudioContext, desbloqueado con un toque del usuario. Crear uno por
// pitido desde un setTimeout falla en Android/iOS por la política de autoplay.

let audioCtx = null;
let scheduledOscillators = [];

export function unlockAudio() {
  // También en Android: si el cronómetro nativo fallara, los pitidos web son
  // el respaldo y necesitan el audio desbloqueado.
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {}
}

function scheduleBeep(atCtxTime, { frequency, duration, volume }) {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.type = 'sine';
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, atCtxTime);
  gain.gain.exponentialRampToValueAtTime(0.001, atCtxTime + duration / 1000);
  osc.start(atCtxTime);
  osc.stop(atCtxTime + duration / 1000);
  scheduledOscillators.push(osc);
}

function clearWebBeeps() {
  scheduledOscillators.forEach(o => { try { o.stop(0); o.disconnect(); } catch {} });
  scheduledOscillators = [];
}

function scheduleWebBeeps(endAt) {
  clearWebBeeps();
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const now = Date.now();
  BEEP_OFFSETS_MS.forEach(offset => {
    const delaySec = (endAt + offset - now) / 1000;
    if (delaySec < 0) return;
    const isLast = offset === 0;
    scheduleBeep(audioCtx.currentTime + delaySec, isLast
      ? { frequency: 1760, duration: 300, volume: 0.4 }
      : { frequency: 880, duration: 180, volume: 0.35 });
  });
}

if (typeof document !== 'undefined') {
  // Cualquier toque desbloquea el audio para los pitidos posteriores.
  document.addEventListener('pointerdown', unlockAudio, { capture: true, passive: true });
}

// ─── ESTADO ───────────────────────────────────────────────────────────────

let current = null; // { endAt, title, body, next }
let finishTimeout = null;
const finishListeners = new Set();

function emitFinish() {
  const was = current;
  current = null;
  clearTimeout(finishTimeout);
  finishTimeout = null;
  if (!isNativeTimer() && navigator.vibrate) {
    try { navigator.vibrate([200, 100, 200, 100, 200]); } catch {}
  }
  finishListeners.forEach(fn => { try { fn(was); } catch {} });
}

function armFinishCheck() {
  clearTimeout(finishTimeout);
  if (!current) return;
  const delay = Math.max(0, current.endAt - Date.now());
  finishTimeout = setTimeout(() => {
    if (current && Date.now() >= current.endAt - 50) emitFinish();
    else armFinishCheck();
  }, delay);
}

// Al volver de segundo plano, comprobar si el descanso ya terminó.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !current) return;
    if (Date.now() >= current.endAt) emitFinish();
    else armFinishCheck();
  });
}

let nativeListenerAdded = false;
function ensureNativeListener() {
  if (nativeListenerAdded || !isNativeTimer()) return;
  nativeListenerAdded = true;
  // Botones de la notificación: "+30 s" (changed) y "Saltar" (cancelled).
  NativeRestTimer.addListener('finished', () => {
    if (current) emitFinish();
  }).catch(() => { nativeListenerAdded = false; });
  NativeRestTimer.addListener('changed', ({ endAt }) => {
    if (!current || !endAt) return;
    current = { ...current, endAt };
    armFinishCheck();
  }).catch(() => {});
  NativeRestTimer.addListener('cancelled', () => {
    if (!current) return;
    current = null;
    clearTimeout(finishTimeout);
    finishTimeout = null;
    finishListeners.forEach(fn => { try { fn(null); } catch {} });
  }).catch(() => {});
}

// ─── API ──────────────────────────────────────────────────────────────────

export function onFinish(fn) {
  finishListeners.add(fn);
  return () => finishListeners.delete(fn);
}

export function getRest() {
  return current ? { ...current } : null;
}

/** Arranca (o reinicia) el descanso. Devuelve el instante de fin (ms). */
export async function startRest({ seconds, endAt, title = 'Descanso', body = '', next = null }) {
  const end = endAt ?? Date.now() + seconds * 1000;
  current = { endAt: end, title, body, next };
  armFinishCheck();
  if (isNativeTimer()) {
    ensureNativeListener();
    try {
      await NativeRestTimer.start({
        endAt: end, title, body, beepOffsetsMs: BEEP_OFFSETS_MS,
        exercise: next?.exercise ?? '', setText: next?.setText ?? '', lastText: next?.lastText ?? '',
      });
      return end;
    } catch (err) {
      // Si el plugin falla, seguimos con la versión web (con la pantalla
      // bloqueada puede no sonar). Se guarda el motivo para poder verlo.
      try { localStorage.setItem('iron_log_timer_error', `${new Date().toISOString()} ${err?.message ?? err}`); } catch {}
    }
  }
  scheduleWebBeeps(end);
  scheduleRestEnd(Math.max(0, end - Date.now()));
  // iPhone: aviso del servidor por si la web se congela con el móvil bloqueado.
  scheduleRestPush(end, 'Descanso terminado', body);
  return end;
}

/** Suma o resta segundos al descanso en curso. Devuelve el nuevo fin. */
export async function adjustRest(deltaSeconds) {
  if (!current) return null;
  const end = current.endAt + deltaSeconds * 1000;
  if (end <= Date.now()) {
    await cancelRest();
    finishListeners.forEach(fn => { try { fn(null); } catch {} });
    return null;
  }
  return startRest({ endAt: end, title: current.title, body: current.body, next: current.next });
}

export async function cancelRest() {
  current = null;
  clearTimeout(finishTimeout);
  finishTimeout = null;
  clearWebBeeps();
  cancelRestEnd();
  cancelRestPush();
  if (isNativeTimer()) {
    try { await NativeRestTimer.cancel(); } catch {}
  }
}

/** Color de la notificación del descanso (#rrggbb). */
export async function setNotificationColor(color) {
  if (!isNativeTimer()) return;
  try { await NativeRestTimer.setColor({ color }); } catch {}
}

/**
 * Entreno en curso: el cronómetro nativo se queda en primer plano entre
 * descansos, con la serie que toca en la notificación, y puede arrancar el
 * siguiente aunque el móvil esté bloqueado (la serie se marca allí o en el
 * reloj). Hay que llamarlo con la app delante; acaba con el entreno (clearWatch).
 */
export async function keepNotification() {
  if (!isNativeTimer()) return;
  try { await NativeRestTimer.session(); } catch {}
}

/**
 * Prueba de sonido: tres pitidos en ~2 s, por el mismo camino que un descanso.
 * Devuelve { ok, muted } (muted = volumen multimedia a 0 en Android).
 */
export async function testRestSound() {
  if (isNativeTimer()) {
    try {
      const res = await NativeRestTimer.testBeep();
      return { ok: true, muted: res?.musicVolume === 0 };
    } catch {
      // Sigue con la prueba web.
    }
  }
  unlockAudio();
  scheduleWebBeeps(Date.now() + 2300);
  return { ok: !!audioCtx, muted: false };
}

/** Permiso de notificaciones (Android 13+ en nativo; Notification API en web). */
export async function ensureTimerPermissions() {
  if (isNativeTimer()) {
    try {
      const res = await NativeRestTimer.requestPermissions();
      return res?.notifications === 'granted';
    } catch {
      return false;
    }
  }
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    return (await Notification.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

// ─── PANTALLA ENCENDIDA (web) ─────────────────────────────────────────────
// En web es lo único que garantiza que el cronómetro y los pitidos no se
// congelen. En la app Android no hace falta (el servicio nativo pita igual).

let wakeLock = null;
let wantWakeLock = false;

async function acquireWakeLock() {
  if (!wantWakeLock || !('wakeLock' in navigator)) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener?.('release', () => { wakeLock = null; });
  } catch {}
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wantWakeLock && !wakeLock) acquireWakeLock();
  });
}

export function keepScreenOn(on) {
  wantWakeLock = on && !isNativeTimer();
  if (wantWakeLock) acquireWakeLock();
  else if (wakeLock) {
    try { wakeLock.release(); } catch {}
    wakeLock = null;
  }
}
