// Galaxy Watch (Wear OS): la app del reloj (android/wear) enseña la serie que
// toca y el descanso, y deja marcar la serie desde la muñeca. La notificación del
// móvil hace lo mismo por el mismo camino (NextSet.java), haya reloj o no.
//
// La app decide todo (orden, pesos propuestos, descansos) y lo manda ya
// calculado: así el reloj casi nunca necesita actualizarse.
//   - syncWatch(snapshot): series que faltan, en orden (capa de datos de Wear OS).
//   - takeWatchActions(): series hechas en el reloj o en la notificación que aún no se han apuntado.
//   - onWatchAction(fn): avisa cuando llegan series nuevas del reloj.
//   - publishWatchMenu(menu, brain): los días de la rutina ya preparados, para
//     empezar desde el reloj, y lo que necesita watchBrain.js si la app está cerrada.
//   - takeWatchStart(): entrenos empezados en el reloj que aún no se han pasado aquí.
// Solo en la app Android; en web no hace nada.

import { Capacitor, registerPlugin } from '@capacitor/core';

// Lo que se calcula (sin nada de Android) está en domain/watchSteps.js y watchBrain.js.

const Native = registerPlugin('WearBridge');

const isAndroid = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

/** La app de Android: la serie que toca sale en la notificación y, si lo hay, en el reloj. */
export const marksOutside = isAndroid;

let syncTimer = null;
let lastJson = null;

/**
 * Manda (con un pequeño retraso, para agrupar cambios) lo que debe enseñar el reloj.
 * `base`: el entreno como está ahora, por si Android cierra la app (watchBrain.js).
 */
export function syncWatch(snapshot, base) {
  if (!isAndroid()) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    const json = JSON.stringify(snapshot);
    if (json === lastJson) return;
    lastJson = json;
    try {
      await Native.sync({ json: JSON.stringify({ ...snapshot, ts: Date.now() }), base: base ? JSON.stringify({ ...base, savedAt: Date.now() }) : null });
    } catch {
      lastJson = null;
    }
  }, 300);
}

/** El entreno terminó (guardado o descartado): el reloj vuelve a "sin entreno". */
export async function clearWatch() {
  if (!isAndroid()) return;
  clearTimeout(syncTimer);
  lastJson = null;
  try { await Native.clear(); } catch {}
}

/** Música en el reloj: null si no hay reloj (o no es Android); si no, { allowed, playing, last }.
 * `last`: lo último que se mandó, { title, art, ok, at }, o null. */
export async function watchMusicAllowed() {
  if (!isAndroid()) return null;
  try {
    if (!(await Native.status()).nodes) return null;
    const { allowed, playing, last } = await Native.musicStatus();
    return { allowed: !!allowed, playing: playing ?? '', last: last ? JSON.parse(last) : null };
  } catch {
    return null;
  }
}

/** Abre el ajuste de Android donde se da (o se quita) ese permiso. */
export async function openWatchMusicAccess() {
  try { await Native.openMusicAccess(); } catch {}
}

let lastMenu = null;

/** Menú del reloj. `null` lo quita (sin sesión iniciada o sin rutina). */
export async function publishWatchMenu(menu, brain) {
  if (!isAndroid()) return;
  const json = menu ? JSON.stringify(menu) : '';
  const b = brain ? JSON.stringify(brain) : '';
  const key = json + b;
  if (key === lastMenu) return;
  lastMenu = key;
  try {
    await Native.menu({ json: menu ? JSON.stringify({ ...menu, ts: Date.now() }) : null, brain: b || null });
  } catch {
    lastMenu = null;
  }
}

/**
 * Desde el primer "empezar" que haya en la cola, todo lo que hizo el reloj ([] si
 * no hay ninguno). Con `all`, la cola entera (al abrir la app).
 */
export async function takeWatchStart(all = false) {
  if (!isAndroid()) return [];
  try {
    return (await Native.takeStart({ all }))?.actions ?? [];
  } catch {
    return [];
  }
}

/** Series del reloj para el entreno abierto aquí (hasta el siguiente "empezar", si lo hay). */
export async function takeWatchActions() {
  if (!isAndroid()) return { actions: [], lastId: 0 };
  try {
    const res = await Native.takeActions();
    return { actions: res?.actions ?? [], lastId: Number(res?.lastId ?? 0) };
  } catch {
    return { actions: [], lastId: 0 };
  }
}

export function onWatchAction(fn) {
  if (!isAndroid()) return () => {};
  let handle = null;
  let removed = false;
  Native.addListener('action', fn).then(h => {
    handle = h;
    if (removed) h.remove();
  }).catch(() => {});
  return () => {
    removed = true;
    handle?.remove();
  };
}
