// El Club: perfil, amigos y enlace de amistad. Todo pasa por las funciones de
// supabase/club.sql, que deciden qué se puede ver. No toca entrenos ni rutinas.

import { call, linkTo, sendLink } from './links';

/** Tu perfil: { name, active, code }, o null si nunca has entrado. */
export const readClub = () => call('club_me');
export const saveClub = ({ name, active, newCode }) => call('club_save', { p_name: name ?? null, p_active: active ?? null, p_new_code: !!newCode });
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
