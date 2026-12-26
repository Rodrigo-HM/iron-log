// Si hay conexión, según el móvil. Que diga que sí no asegura que llegue a la nube.

export const isOnline = () => navigator.onLine !== false;

/** Avisa al perderla y al recuperarla. Devuelve cómo dejar de escuchar. */
export function onNetworkChange(fn) {
  window.addEventListener('online', fn);
  window.addEventListener('offline', fn);
  return () => { window.removeEventListener('online', fn); window.removeEventListener('offline', fn); };
}
