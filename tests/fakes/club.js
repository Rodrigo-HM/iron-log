// El Club de mentira: lo que hacen las funciones de supabase/club.sql, en memoria.
import { db } from './supabase';

export const CODE = (n) => String(n).padStart(2, '0').repeat(32);

/**
 * `people`: { id de usuario: nombre }, con su código CODE(1), CODE(2)… por orden.
 * Devuelve las tablas, para mirarlas o cambiarlas.
 */
export function installClub(people = {}) {
  const club = { profiles: {}, friends: [], blocks: [], posts: [], reports: [], admin: null };
  let ids = 0;
  const create = (id, name) => { club.profiles[id] = { name, active: true, code: CODE(++ids), kg: false }; };
  Object.entries(people).forEach(([id, name]) => create(id, name));

  const me = () => db.user.id;
  const on = () => { if (!club.profiles[me()]?.active) throw new Error('el Club está apagado'); return me(); };
  const blocked = (a, b) => club.blocks.some(x => (x.user === a && x.blocked === b) || (x.user === b && x.blocked === a));
  const pair = (a, b) => club.friends.find(f => [f.asker, f.asked].sort().join() === [a, b].sort().join());
  const state = (a, b) => {
    const f = pair(a, b);
    return a === b ? 'me' : !f ? 'none' : f.accepted ? 'friend' : f.asker === a ? 'sent' : 'asks';
  };
  const sees = (a, b) => a === b || (state(a, b) === 'friend' && !blocked(a, b) && club.profiles[b]?.active);
  const post = (id) => club.posts.find(p => p.id === id);
  const profile = () => (club.profiles[me()] ? { ...club.profiles[me()], admin: club.admin === me() } : null);
  const owner = (code) => Object.keys(club.profiles).find(id => club.profiles[id].code === code && club.profiles[id].active && !blocked(id, me()));
  const mine = (id) => club.friends.find(f => f.id === id && [f.asker, f.asked].includes(me()));
  const other = (f) => (f.asker === me() ? f.asked : f.asker);
  const drop = (f) => { club.friends = club.friends.filter(x => x !== f); return !!f; };
  /** Lo que publica otra persona. */
  club.post = (user, more = {}) => {
    const p = { id: ++ids, user, day: '2027-01-01', workout: ids, at: new Date().toISOString(), title: 'Pierna', minutes: 50, note: null, records: null, exercises: [], likes: [], ...more };
    club.posts.push(p);
    return p;
  };
  club.befriend = (asker, asked, accepted = true) => club.friends.push({ id: ++ids, asker, asked, accepted });

  Object.assign(db.rpc, {
    club_me: profile,
    club_save: ({ p_name = null, p_active = null, p_new_code = false, p_kg = null }) => {
      if (!club.profiles[me()]) { if (!p_name) throw new Error('sin nombre'); create(me(), p_name); }
      const p = club.profiles[me()];
      Object.assign(p, { name: p_name ?? p.name, active: p_active ?? p.active, kg: p_kg ?? p.kg, code: p_new_code ? CODE(++ids) : p.code });
      return profile();
    },
    club_delete: () => {
      delete club.profiles[me()];
      club.friends = club.friends.filter(f => ![f.asker, f.asked].includes(me()));
      club.blocks = club.blocks.filter(b => b.user !== me());
      club.posts = club.posts.filter(p => p.user !== me());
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
    club_publish: ({ p_day, p_workout, p_at, p_title, p_minutes, p_note, p_records, p_exercises }) => {
      const user = on();
      const old = club.posts.find(p => p.user === user && p.day === p_day && p.workout === p_workout);
      return (old ?? club.post(user, { day: p_day, workout: p_workout, at: p_at, title: p_title, minutes: p_minutes, note: p_note || null, records: p_records, exercises: structuredClone(p_exercises) })).id;
    },
    club_post_of: ({ p_day, p_workout }) => club.posts.find(p => p.user === me() && p.day === p_day && p.workout === p_workout)?.id ?? null,
    club_unpublish: ({ p_post }) => { const had = post(p_post)?.user === me(); if (had) club.posts = club.posts.filter(p => p.id !== p_post); return had; },
    club_feed: ({ p_before = null, p_friend = null }) => {
      const user = on();
      return club.posts
        .map(p => ({ ...p, friend: pair(user, p.user)?.id ?? null }))
        .filter(p => sees(user, p.user) && (!p_before || p.at < p_before) && (!p_friend || p.friend === p_friend) && !club.reports.some(x => x.post === p.id && x.reporter === user))
        .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20)
        .map(({ user: who, day: _d, workout: _w, likes, ...p }) => {
          const seen = likes.filter(l => sees(who, l));
          return structuredClone({ ...p, name: club.profiles[who].name, mine: who === user, likes: seen.length, liked: likes.includes(user), likers: who === user ? seen.map(l => club.profiles[l].name) : null });
        });
    },
    club_like: ({ p_post, p_on }) => {
      const p = post(p_post);
      if (!p || p.user === on() || !sees(me(), p.user)) return false;
      p.likes = [...p.likes.filter(l => l !== me()), ...(p_on ? [me()] : [])];
      return true;
    },
    club_report: ({ p_post, p_reason }) => {
      const p = post(p_post);
      if (!p || !sees(on(), p.user)) return false;
      club.reports.push({ id: ++ids, post: p.id, reporter: me(), reason: p_reason, content: { name: club.profiles[p.user].name, title: p.title, note: p.note, exercises: p.exercises } });
      return true;
    },
    club_report_list: () => (club.admin === me() ? club.reports.map(({ id, reason, content, post: of }) => ({ id, reason, content, since: '2027-01-15T10:00:00Z', still: !!post(of) })) : []),
    club_report_close: ({ p_id, p_delete }) => {
      if (club.admin !== me()) throw new Error('solo el administrador');
      const x = club.reports.find(y => y.id === p_id);
      club.reports = club.reports.filter(y => y !== x);
      if (p_delete) club.posts = club.posts.filter(p => p.id !== x.post);
      return !!x;
    },
  });
  return club;
}
