// Rutinas compartidas por enlace. La base de datos (supabase/compartir.sql) guarda una copia
// de la rutina y solo la enseña a quien tiene cuenta y el enlace.

import { packRoutine } from '../domain/share';
import { call, linkTo, sendLink } from './links';
import { supabase } from './supabase';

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
