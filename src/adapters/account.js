// De quién es lo que hay guardado en este móvil. Al cerrar sesión o entrar con
// otra cuenta se borran las copias, y lo que falte por subir se aparta con el
// nombre de su cuenta hasta que vuelva: nunca se sube a la de otra persona.

import { LOCAL_COPIES, UNSENT } from './storage';
import { rememberScreen } from './preferences';
import { logout as logoutSpotify } from './spotify';
import { clearWatch } from './watch';
import { forgetPush } from './webPush';

const OWNER = 'iron_log_account';
const aside = (id, key) => `${key}:${id}`;

const move = (from, to) => {
  const value = localStorage.getItem(from);
  if (value === null) return;
  localStorage.setItem(to, value);
  localStorage.removeItem(from);
};

function putAway(owner) {
  UNSENT.forEach(key => move(key, aside(owner, key)));
  LOCAL_COPIES.forEach(key => localStorage.removeItem(key));
  localStorage.removeItem(OWNER);
  rememberScreen('home');
  logoutSpotify();
  forgetPush();
  clearWatch();
}

/** Entra esta cuenta. Hay que llamarla antes de leer nada del móvil. */
export function openAccount(id) {
  try {
    const owner = localStorage.getItem(OWNER);
    if (owner === id) return;
    // Sin dueño apuntado: versión anterior de la app, lo que hay es suyo.
    if (owner) putAway(owner);
    UNSENT.forEach(key => move(aside(id, key), key));
    localStorage.setItem(OWNER, id);
  } catch {}
}

/** La cuenta ya no existe: fuera también lo que esperaba por subir. */
export function forgetAccount() {
  try { UNSENT.forEach(key => localStorage.removeItem(key)); } catch {}
  closeAccount();
}

/** Se ha cerrado sesión. */
export function closeAccount() {
  try {
    const owner = localStorage.getItem(OWNER);
    if (owner) putAway(owner);
  } catch {}
}
