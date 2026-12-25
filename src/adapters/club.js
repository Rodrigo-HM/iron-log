// El Club: perfil, amigos y publicaciones. Todo pasa por las funciones de
// supabase/club.sql, que deciden qué se puede ver. No toca entrenos ni rutinas.

import { isTooOld } from '../domain/club';
import { sameSession } from '../domain/session';
import { call, linkTo, sendLink } from './links';
import { loadPendingPosts, savePendingPosts, withTimeout } from './storage';

/** Tu perfil: { name, active, code, kg, admin }, o null si nunca has entrado. */
export const readClub = () => call('club_me');
export const saveClub = ({ name, active, newCode, kg }) => call('club_save', { p_name: name ?? null, p_active: active ?? null, p_new_code: !!newCode, p_kg: kg ?? null });
export const deleteClub = () => call('club_delete');

/** [{ id, name, state: 'friend' | 'asks' | 'sent', since }] */
export const readFriends = () => call('club_list');
export const acceptFriend = (id) => call('club_accept', { p_id: id });
/** Quitar, decir que no o retirar tu petición. */
export const removeFriend = (id) => call('club_remove', { p_id: id });
export const blockFriend = (id) => call('club_block', { p_id: id });
export const readBlocked = () => call('club_block_list');
export const unblock = (id) => call('club_unblock', { p_id: id });

/** De quién es un enlace y cómo estáis: { name, state }, o null si no vale. */
export const peekFriend = (code) => call('club_peek', { p_code: code });
/** Devuelve cómo queda ('sent' o 'friend'), o null si ya no vale. */
export const askFriend = (code) => call('club_ask', { p_code: code });
export const sendFriendLink = (code) => sendLink(linkTo('amigo', code), 'Mi enlace del Club de Iron Log, para que seamos amigos.');

// ─── Publicaciones ────────────────────────────────────────────────────────

const inQueue = (post, session) => sameSession({ date: post.day, workoutId: post.workout }, session);
export const forgetPendingPosts = () => savePendingPosts([]);

let flushing = null;
/** Manda lo que espera en el móvil. Devuelve cuántas quedan. */
export function flushPosts() {
  flushing ??= (async () => {
    for (const post of loadPendingPosts()) {
      try {
        if (!isTooOld(post)) {
          await withTimeout(call('club_publish', {
            p_day: post.day, p_workout: post.workout, p_at: post.at, p_title: post.title,
            p_minutes: post.minutes, p_note: post.note, p_records: post.records, p_exercises: post.exercises,
          }), 20000);
        }
      } catch (err) {
        // Si la base de datos la rechaza (no vale, o son demasiadas hoy), repetir no sirve.
        if (!/^(P0001|2[23])/.test(err?.code ?? '')) continue;
      }
      savePendingPosts(loadPendingPosts().filter(p => p.at !== post.at));
    }
    return loadPendingPosts().length;
  })().finally(() => { flushing = null; });
  return flushing;
}

/** Publica ya o, sin red, en cuanto la haya. Devuelve si ya está. */
export async function publishPost(post) {
  savePendingPosts([...loadPendingPosts().filter(p => !inQueue(p, { date: post.day, workoutId: post.workout })), post]);
  return await flushPosts() === 0;
}

/** La publicación de un entreno: su número, 'pending' si espera red, o null. */
export async function postOf(session) {
  if (loadPendingPosts().some(p => inQueue(p, session))) return 'pending';
  return call('club_post_of', { p_day: session.date, p_workout: session.workoutId });
}
export async function deletePost(id, session) {
  if (id === 'pending') savePendingPosts(loadPendingPosts().filter(p => !inQueue(p, session)));
  else await call('club_unpublish', { p_post: id });
}

/** De 20 en 20: `before`, el momento de la última que ya se tiene; `friend`, solo lo suyo. */
export const PAGE = 20;
export const readPosts = ({ before, friend } = {}) => call('club_feed', { p_before: before ?? null, p_friend: friend ?? null });
export const likePost = (id, on) => call('club_like', { p_post: id, p_on: on });
export const reportPost = (id, reason) => call('club_report', { p_post: id, p_reason: reason });

/** Denuncias por mirar: solo le llegan al administrador. */
export const readReports = () => call('club_report_list');
export const closeReport = (id, remove) => call('club_report_close', { p_id: id, p_delete: remove });
