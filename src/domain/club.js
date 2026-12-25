// El Club: nombre, círculo con la inicial, cómo se agrupan los amigos y qué se publica.
// Quién ve a quién lo impone la base de datos (supabase/club.sql).

import { fmtKg } from './target';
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

// ─── Publicar ─────────────────────────────────────────────────────────────

export const MAX_NOTE = 200;
const KEEP_DAYS = 7;
const num = (v) => parseFloat(String(v ?? '').replace(',', '.'));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const countText = {
  exercises: (n) => plural(n, 'ejercicio', 'ejercicios'),
  sets: (n) => plural(n, 'serie', 'series'),
  records: (n) => plural(n, 'récord', 'récords'),
};

/**
 * La copia que se publica: solo lo elegido, campo a campo. Notas, ajustes de la
 * máquina, esfuerzo, descarga y diario no están aquí, así que no pueden salir.
 * `data`: { session, title, prs }. `choice`: { exercises, records, kg, note }.
 */
export function packPost({ session, title, prs }, { exercises = false, records = false, kg = false, note = '' }, at) {
  const best = new Set(records ? prs.map(p => p.name) : []);
  const minutes = Math.round((session.durationSeconds ?? 0) / 60);
  const done = (ex) => ex.sets.map(s => [num(s.kg), Math.round(num(s.reps))]).filter(([w, reps]) => !isNaN(w) && !isNaN(reps));
  return {
    day: session.date, workout: session.workoutId, at, title, note,
    minutes: minutes >= 1 && minutes <= 1440 ? minutes : null, // más de un día: se quedó el reloj en marcha
    records: records ? prs.length : null,
    exercises: !exercises ? [] : session.exercises.map(ex => ({ name: ex.name, sets: done(ex), record: best.has(ex.name) }))
      .filter(ex => ex.sets.length)
      .map(({ name, sets, record }) => ({ name, sets: sets.length, ...(record && { record }), ...(kg && { kg: sets }) })),
  };
}

/** Las que esperan red desde hace más de una semana ya no se mandan. */
export const isTooOld = ({ at }, now = new Date()) => now - new Date(at) > KEEP_DAYS * 86400000;

const duration = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`);

/** «52 min · 6 ejercicios · 1 récord» */
export const postFacts = ({ minutes, exercises, records }) => [
  minutes && duration(minutes), exercises.length && countText.exercises(exercises.length), records && countText.records(records),
].filter(Boolean).join(' · ');

/** «4 series · récord» o, con kilos, «80 kg × 8, 8 · récord». */
export function setsText({ sets, kg, record }) {
  const groups = [];
  for (const [w, reps] of kg ?? []) {
    const last = groups[groups.length - 1];
    if (last?.w === w) last.reps.push(reps); else groups.push({ w, reps: [reps] });
  }
  const parts = kg ? groups.map(g => `${fmtKg(g.w)} kg × ${g.reps.join(', ')}`) : [countText.sets(sets)];
  return [...parts, record && 'récord'].filter(Boolean).join(' · ');
}

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export function agoText(iso, now = new Date()) {
  const at = new Date(iso);
  const min = Math.floor((now - at) / 60000);
  const days = Math.round((startOfDay(now) - startOfDay(at)) / 86400000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  if (days < 1) return `hace ${Math.floor(min / 60)} h`;
  if (days === 1) return 'ayer';
  if (days < 7) return `hace ${days} días`;
  return at.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
}
