// El Club: nombre, círculo con la inicial y cómo se agrupan los amigos.
// Quién ve a quién lo impone la base de datos (supabase/club.sql).

import { AVATARS } from './themes';

export const MAX_NAME = 30;
// Los que no se ven, y sirven para hacerse pasar por otro. Los mismos que en club.sql.
const HIDDEN = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;

/** El nombre limpio, o null si no vale. */
export function clubName(text) {
  // eslint-disable-next-line no-control-regex
  const name = (text ?? '').replace(HIDDEN, '').replace(/[\s\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, ' ').trim();
  return name && name.length <= MAX_NAME ? name : null;
}

/** Inicial y color del círculo, siempre los mismos para un nombre. */
export function avatarOf(name) {
  const letters = [...name.trim()];
  const sum = letters.reduce((n, c) => (n * 131 + c.codePointAt(0)) % 65521, 7);
  return { initial: (letters[0] ?? '?').toUpperCase(), color: AVATARS[sum % AVATARS.length] };
}

/** `asks`: te lo piden; `friends`; `sent`: lo has pedido tú. Por orden alfabético. */
export function groupFriends(list) {
  const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const only = (state) => sorted.filter(f => f.state === state);
  return { asks: only('asks'), friends: only('friend'), sent: only('sent') };
}

export const sinceText = ({ since }) => `Amistad desde ${new Date(since).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}`;
