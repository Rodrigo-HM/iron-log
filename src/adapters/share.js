// Rutinas compartidas por enlace. La base de datos (supabase/compartir.sql) guarda una copia
// de la rutina y solo la enseña a quien tiene cuenta y el enlace.

import { packRoutine } from '../domain/share';
import { call, linkTo, sendLink, tokenInLink } from './links';
import { supabase } from './supabase';

// Mientras esta pestaña siga abierta: entrar con Google sale de la página y vuelve sin el enlace.
const OPENED = 'iron_log_shared_routine';

/** Código de la rutina que se ha abierto con un enlace y aún no se ha cerrado, o null. */
export function openedShare() {
  const token = tokenInLink('rutina');
  if (token) {
    sessionStorage.setItem(OPENED, token);
    window.history.replaceState(null, '', window.location.pathname);
  }
  return sessionStorage.getItem(OPENED);
}
export const closeShare = () => sessionStorage.removeItem(OPENED);

/** Avisa si se abre otro enlace con la app ya abierta. Devuelve cómo dejar de escuchar. */
export function onShareOpened(fn) {
  const check = () => { if (tokenInLink('rutina')) fn(openedShare()); };
  window.addEventListener('hashchange', check);
  return () => window.removeEventListener('hashchange', check);
}

/** La rutina del enlace, o null si ya no vale. */
export const readShare = async (token) => packRoutine(await call('shared_routine', { p_token: token }));

/** Enlace nuevo con la rutina tal como está ahora. No se puede volver a ver. */
export async function createShare(routine) {
  const packed = packRoutine(routine);
  if (!packed) throw new Error('Esta rutina no se puede compartir');
  return linkTo('rutina', await call('share_routine', { p_routine_id: routine.id, p_name: packed.name, p_days: packed.days }));
}
export const sendShare = (url, name) => sendLink(url, `Mi rutina «${name}», para copiarla en Iron Log.`);

/** Si esa rutina tiene algún enlace que funcione. */
export async function isShared(routineId) {
  const { data, error } = await supabase.from('shared_routines').select('routine_id').eq('routine_id', routineId).limit(1);
  if (error) throw error;
  return data.length > 0;
}
/** Apaga todos los enlaces de esa rutina. */
export async function stopSharing(routineId) {
  const { error } = await supabase.from('shared_routines').delete().eq('routine_id', routineId);
  if (error) throw error;
}
