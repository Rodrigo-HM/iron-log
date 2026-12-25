// El Club de mentira: lo que hacen las funciones de supabase/club.sql, en memoria.
import { db } from './supabase';

export const CODE = (n) => String(n).padStart(2, '0').repeat(32);

/**
 * `people`: { id de usuario: nombre }, con su código CODE(1), CODE(2)… por orden.
 * Devuelve las tablas, para mirarlas o cambiarlas.
 */
export function installClub(people = {}) {
  const club = { profiles: {}, friends: [], blocks: [], calls: [] };
  let ids = 0;
  const create = (id, name) => { club.profiles[id] = { name, active: true, code: CODE(++ids) }; };
  Object.entries(people).forEach(([id, name]) => create(id, name));

  const me = () => db.user.id;
  const on = () => { if (!club.profiles[me()]?.active) throw new Error('el Club está apagado'); return me(); };
  const blocked = (a, b) => club.blocks.some(x => (x.user === a && x.blocked === b) || (x.user === b && x.blocked === a));
  const pair = (a, b) => club.friends.find(f => [f.asker, f.asked].sort().join() === [a, b].sort().join());
  const state = (a, b) => {
    const f = pair(a, b);
    return a === b ? 'me' : !f ? 'none' : f.accepted ? 'friend' : f.asker === a ? 'sent' : 'asks';
  };
  const owner = (code) => Object.keys(club.profiles).find(id => club.profiles[id].code === code && club.profiles[id].active && !blocked(id, me()));
  const mine = (id) => club.friends.find(f => f.id === id && [f.asker, f.asked].includes(me()));
  const other = (f) => (f.asker === me() ? f.asked : f.asker);
  const drop = (f) => { club.friends = club.friends.filter(x => x !== f); return !!f; };
  club.befriend = (asker, asked, accepted = true) => club.friends.push({ id: ++ids, asker, asked, accepted });

  Object.assign(db.rpc, {
    club_me: () => structuredClone(club.profiles[me()] ?? null),
    club_save: ({ p_name = null, p_active = null, p_new_code = false }) => {
      if (!club.profiles[me()]) { if (!p_name) throw new Error('sin nombre'); create(me(), p_name); }
      const p = club.profiles[me()];
      Object.assign(p, { name: p_name ?? p.name, active: p_active ?? p.active, code: p_new_code ? CODE(++ids) : p.code });
      return structuredClone(p);
    },
    club_delete: () => {
      delete club.profiles[me()];
      club.friends = club.friends.filter(f => ![f.asker, f.asked].includes(me()));
      club.blocks = club.blocks.filter(b => b.user !== me());
      return null;
    },
    club_list: () => club.friends.filter(f => [f.asker, f.asked].includes(on()) && club.profiles[other(f)]?.active && !blocked(me(), other(f)))
      .map(f => ({ id: f.id, name: club.profiles[other(f)].name, state: state(me(), other(f)), since: '2027-01-15T10:00:00Z' })),
    club_peek: ({ p_code }) => { const id = owner(p_code); return id ? { name: club.profiles[id].name, state: state(me(), id) } : null; },
    club_ask: ({ p_code }) => {
      const id = owner(p_code);
      on();
      if (!id) return null;
      const f = pair(me(), id);
      if (f?.asker === id) f.accepted = true;
      else if (!f && id !== me()) club.befriend(me(), id, false);
      return state(me(), id);
    },
    club_accept: ({ p_id }) => { const f = mine(p_id); if (!f || f.asked !== on() || f.accepted) return false; f.accepted = true; return true; },
    club_remove: ({ p_id }) => drop(mine(p_id)),
    club_block: ({ p_id }) => { const f = mine(p_id); if (!f) return false; club.blocks.push({ id: ++ids, user: on(), blocked: other(f) }); return drop(f); },
    club_block_list: () => club.blocks.filter(b => b.user === on()).map(b => ({ id: b.id, name: club.profiles[b.blocked]?.name ?? null })),
    club_unblock: ({ p_id }) => { club.blocks = club.blocks.filter(b => b.id !== p_id || b.user !== on()); return true; },
  });
  return club;
}
