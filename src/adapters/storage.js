import { supabase } from './supabase';
import { fillExercise } from '../domain/routine';
import { sameSession } from '../domain/session';

// ───────────────────────────────────────────────────────────────────────────
//   SESSIONS
// ───────────────────────────────────────────────────────────────────────────

/** Los entrenos guardados en la cuenta, sin los que esperan en el móvil. */
export async function readSessions() {
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .eq('user_id', user.id)
    .order('date', { ascending: false });
  if (error) throw error;
  return data.map(row => ({
    id: row.id,
    date: row.date,
    workoutId: row.workout_id,
    exercises: row.exercises,
    durationSeconds: row.duration_seconds ?? null,
    isDeload: row.is_deload ?? false,
    checkin: row.checkin ?? null
  }));
}

export async function getAllSessions() {
  return withPendingSessions(await readSessions());
}

// ─── Sesiones pendientes de subir (sin cobertura en el gym) ─────────────
// Si guardar falla o tarda demasiado, la sesión se queda en el móvil y se
// sube sola en cuanto haya red (flushPendingSessions). Mientras tanto se
// muestra en el historial como una sesión más.

const PENDING_SESSIONS_KEY = 'iron_log_pending_sessions';

export function loadPendingSessions() {
  try { return JSON.parse(localStorage.getItem(PENDING_SESSIONS_KEY) ?? '[]'); } catch { return []; }
}

function savePendingSessions(list) {
  try {
    if (list.length) localStorage.setItem(PENDING_SESSIONS_KEY, JSON.stringify(list));
    else localStorage.removeItem(PENDING_SESSIONS_KEY);
  } catch {}
}

export function queuePendingSession(session) {
  const rest = loadPendingSessions().filter(p => !sameSession(p, session));
  savePendingSessions([...rest, { ...session, pending: true }]);
}

// Junta las sesiones del servidor con las pendientes (la pendiente manda).
export function withPendingSessions(sessions) {
  const pending = loadPendingSessions();
  if (!pending.length) return sessions;
  const merged = [...pending, ...sessions.filter(s => !pending.some(p => sameSession(p, s)))];
  return merged.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

let flushing = null;
export function flushPendingSessions() {
  if (flushing) return flushing;
  flushing = (async () => {
    const pending = loadPendingSessions();
    if (!pending.length) return 0;
    let left = [...pending];
    for (const p of pending) {
      try {
        const { pending: _p, ...session } = p;
        await withTimeout(saveSession(session), 20000);
        left = left.filter(x => !sameSession(x, p));
        savePendingSessions(left);
      } catch { /* sigue pendiente */ }
    }
    return left.length;
  })().finally(() => { flushing = null; });
  return flushing;
}

/** Sube lo que espere en el móvil. Devuelve true si queda algo, o un entreno a medias. */
export async function hasUnsent() {
  try {
    await withTimeout(flushPendingSessions(), 15000);
    await withTimeout(flushPendingCheckins(), 10000);
  } catch {}
  return loadPendingSessions().length > 0 || loadPendingCheckins().length > 0 || !!loadActiveSession()?.session?.exercises?.length;
}

export function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

// ─── Diario (columna "checkin" de sessions) ─────────────────────────────
// Se guarda aparte de la sesión: si la columna aún no existe en Supabase o
// falla la red, la sesión se guarda igual y el diario queda pendiente en el
// dispositivo hasta que se pueda subir (flushPendingCheckins).

const PENDING_CHECKINS_KEY = 'iron_log_pending_checkins';

function loadPendingCheckins() {
  try { return JSON.parse(localStorage.getItem(PENDING_CHECKINS_KEY) ?? '[]'); } catch { return []; }
}

function savePendingCheckins(list) {
  try {
    if (list.length) localStorage.setItem(PENDING_CHECKINS_KEY, JSON.stringify(list));
    else localStorage.removeItem(PENDING_CHECKINS_KEY);
  } catch {}
}

async function writeCheckin(userId, date, workoutId, checkin) {
  let query = supabase.from('sessions').update({ checkin }).eq('user_id', userId).eq('date', date);
  query = workoutId === null || workoutId === undefined
    ? query.is('workout_id', null)
    : query.eq('workout_id', workoutId);
  const { data, error } = await query.select('id');
  if (error) throw error;
  // La sesión aún no está subida: el diario sigue pendiente.
  if (!data?.length) throw new Error('sesión aún no subida');
}

/**
 * Guarda el diario de una sesión. Primero en el móvil (no se pierde aunque no
 * haya red) y después se sube. Devuelve true si ya está en la nube.
 */
export async function saveDiary(date, workoutId, checkin) {
  const same = (p) => p.date === date && p.workoutId === workoutId;
  // Si la sesión aún está en el móvil, el diario se sube con ella.
  const pend = loadPendingSessions();
  if (pend.some(same)) savePendingSessions(pend.map(p => (same(p) ? { ...p, checkin } : p)));
  const rest = loadPendingCheckins().filter(p => !same(p));
  savePendingCheckins([...rest, { date, workoutId, checkin }]);
  removeDiaryTodo(date, workoutId);
  try {
    await withTimeout(flushPendingSessions(), 25000);
    const left = await withTimeout(flushPendingCheckins(), 15000);
    return left === 0;
  } catch {
    return false;
  }
}

export function isSessionPending(date, workoutId) {
  return loadPendingSessions().some(p => p.date === date && p.workoutId === workoutId);
}

// ─── Diarios por responder ("más tarde") ───────────────────────────────
const DIARY_TODO_KEY = 'iron_log_diary_todo';

export function loadDiaryTodos() {
  try { return JSON.parse(localStorage.getItem(DIARY_TODO_KEY) ?? '[]'); } catch { return []; }
}

function saveDiaryTodos(list) {
  try {
    if (list.length) localStorage.setItem(DIARY_TODO_KEY, JSON.stringify(list));
    else localStorage.removeItem(DIARY_TODO_KEY);
  } catch {}
}

/** todo: { date, workoutId, dayName, mainExercise, showHunger } */
export function addDiaryTodo(todo) {
  const rest = loadDiaryTodos().filter(t => !(t.date === todo.date && t.workoutId === todo.workoutId));
  saveDiaryTodos([...rest, todo]);
}

export function removeDiaryTodo(date, workoutId) {
  saveDiaryTodos(loadDiaryTodos().filter(t => !(t.date === date && t.workoutId === workoutId)));
}

/** Sube los diarios pendientes. Devuelve cuántos quedan sin subir. */
export async function flushPendingCheckins() {
  const pending = loadPendingCheckins();
  if (!pending.length) return 0;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return pending.length;
  const left = [];
  for (const p of pending) {
    try { await writeCheckin(user.id, p.date, p.workoutId, p.checkin); }
    catch { left.push(p); }
  }
  savePendingCheckins(left);
  return left.length;
}

/** Uno que ya estaba en la nube se cambia por su número. false si ya no existe. */
async function updateById(session) {
  const { data, error } = await supabase
    .from('sessions')
    .update({
      exercises: session.exercises,
      duration_seconds: session.durationSeconds ?? null,
      is_deload: session.isDeload ?? false,
      ...(session.checkin ? { checkin: session.checkin } : {}),
    })
    .eq('id', session.id)
    .select('id');
  if (error) throw error;
  return data.length > 0;
}

export async function saveSession(session) {
  const { data: { user } } = await supabase.auth.getUser();
  const result = { checkinPending: false };
  if (session.id && await updateById(session)) return result;

  const existing = await getSession(session.date, session.workoutId);

  if (existing) {
    const { error } = await supabase
      .from('sessions')
      .update({
        exercises: session.exercises,
        duration_seconds: session.durationSeconds ?? null,
        is_deload: session.isDeload ?? false
      })
      .eq('id', existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('sessions')
      .insert({
        user_id: user.id,
        workout_id: session.workoutId,
        date: session.date,
        exercises: session.exercises,
        duration_seconds: session.durationSeconds ?? null,
        is_deload: session.isDeload ?? false
      });
    if (error) throw error;
  }

  if (session.checkin) {
    try {
      await writeCheckin(user.id, session.date, session.workoutId, session.checkin);
    } catch (err) {
      console.warn('Diario pendiente de subir:', err);
      const rest = loadPendingCheckins().filter(p => !(p.date === session.date && p.workoutId === session.workoutId));
      savePendingCheckins([...rest, { date: session.date, workoutId: session.workoutId, checkin: session.checkin }]);
      result.checkinPending = true;
    }
  }
  return result;
}

async function getSession(date, workoutId) {
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .eq('user_id', user.id)
    .eq('date', date)
    .eq('workout_id', workoutId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    date: data.date,
    workoutId: data.workout_id,
    exercises: data.exercises,
    durationSeconds: data.duration_seconds ?? null,
    isDeload: data.is_deload ?? false
  };
}

/**
 * Borra un entreno, con su diario. Primero de la nube: sin red falla y no se pierde nada.
 * Luego, lo que esperaba en el móvil, que si no volvería a subirlo.
 */
export async function deleteSession(session) {
  await flushPendingSessions(); // si se estaba subiendo, que acabe antes
  const { data: { user } } = await supabase.auth.getUser();
  const query = supabase.from('sessions').delete().eq('user_id', user.id);
  const { error } = await (session.id ? query.eq('id', session.id) : query.eq('date', session.date).eq('workout_id', session.workoutId));
  if (error) throw error;
  savePendingSessions(loadPendingSessions().filter(p => !sameSession(p, session)));
  savePendingCheckins(loadPendingCheckins().filter(p => !sameSession(p, session)));
  removeDiaryTodo(session.date, session.workoutId);
}

export async function clearAllSessions() {
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from('sessions').delete().eq('user_id', user.id);
  if (error) throw error;
  dropLocalSessions();
}

/** Olvida los entrenos y diarios que esperan en el móvil: si no, volverían a subirse. */
export function dropLocalSessions() {
  savePendingSessions([]);
  savePendingCheckins([]);
  saveDiaryTodos([]);
}

// ───────────────────────────────────────────────────────────────────────────
//   SETTINGS
// ───────────────────────────────────────────────────────────────────────────

export const DEFAULT_SETTINGS = {
  bodyWeight: null, // hasta que lo apunte
  height: 0,
  phase: 'bulk',
  weeklyGoal: 4,
  profile: {} // { weights: [{ date, kg }], weightGoal, marks: [{ name, goal }] }
};
const SETTING_COLUMNS = { bodyWeight: 'body_weight', height: 'height', phase: 'phase', weeklyGoal: 'weekly_goal', profile: 'profile' };

export async function getSettings() {
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase.from('settings').select('*').eq('user_id', user.id).maybeSingle();
  if (error) throw error;
  return Object.fromEntries(Object.entries(SETTING_COLUMNS).map(([key, column]) => [key, data?.[column] ?? DEFAULT_SETTINGS[key]]));
}

/** Guarda solo los ajustes que se le pasen. */
export async function saveSettings(settings) {
  const row = Object.fromEntries(Object.entries(SETTING_COLUMNS)
    .filter(([key]) => (settings[key] ?? null) !== null).map(([key, column]) => [column, settings[key]]));
  if (!Object.keys(row).length) return;
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from('settings').upsert({ user_id: user.id, ...row }, { onConflict: 'user_id' });
  if (error) throw error;
}

// ───────────────────────────────────────────────────────────────────────────
//   ROUTINES
// ───────────────────────────────────────────────────────────────────────────

export async function getAllRoutines() {
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('routines')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data.map(row => ({
    id: row.id,
    name: row.name,
    days: (row.days ?? []).map(d => ({ ...d, exercises: (d.exercises ?? []).map(fillExercise) })),
    isActive: row.is_active
  }));
}

export async function saveRoutine(routine) {
  const { data: { user } } = await supabase.auth.getUser();
  if (routine.id) {
    const { error } = await supabase
      .from('routines')
      .update({ name: routine.name, days: routine.days })
      .eq('id', routine.id);
    if (error) throw error;
    return routine.id;
  } else {
    const { data, error } = await supabase
      .from('routines')
      .insert({ user_id: user.id, name: routine.name, days: routine.days, is_active: false })
      .select('id')
      .single();
    if (error) throw error;
    return data.id;
  }
}

export async function deleteRoutine(id) {
  const { error } = await supabase.from('routines').delete().eq('id', id);
  if (error) throw error;
}

export async function setActiveRoutine(id) {
  const { data: { user } } = await supabase.auth.getUser();
  // Primero la nueva: si la red falla a medias, siempre queda alguna activa.
  const on = await supabase.from('routines').update({ is_active: true }).eq('id', id);
  if (on.error) throw on.error;
  const off = await supabase.from('routines').update({ is_active: false }).eq('user_id', user.id).neq('id', id);
  if (off.error) throw off.error;
}

// ───────────────────────────────────────────────────────────────────────────
//   APP DATA CACHE — evita spinner al reactivar la PWA desde background
// ───────────────────────────────────────────────────────────────────────────

const APP_CACHE_KEY = 'iron_log_app_cache';

export function saveAppCache(data) {
  try {
    localStorage.setItem(APP_CACHE_KEY, JSON.stringify({ ...data, cachedAt: Date.now() }));
  } catch {}
}

/** Tu perfil del Club, para saber sin red si está encendido. undefined: aún no se sabe; null: no tienes. */
const CLUB_KEY = 'iron_log_club';
export const saveClubCache = (me) => { try { localStorage.setItem(CLUB_KEY, JSON.stringify(me)); } catch {} };
export function loadClubCache() {
  try { return JSON.parse(localStorage.getItem(CLUB_KEY) ?? undefined); } catch { return undefined; }
}

/** Publicaciones que esperan a que haya red. */
const PENDING_POSTS_KEY = 'iron_log_pending_posts';
export function loadPendingPosts() {
  try { return JSON.parse(localStorage.getItem(PENDING_POSTS_KEY) ?? '[]'); } catch { return []; }
}
export function savePendingPosts(list) {
  try {
    if (list.length) localStorage.setItem(PENDING_POSTS_KEY, JSON.stringify(list));
    else localStorage.removeItem(PENDING_POSTS_KEY);
  } catch {}
}

export function loadAppCache() {
  try {
    const raw = localStorage.getItem(APP_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// ───────────────────────────────────────────────────────────────────────────
//   ACTIVE SESSION (localStorage) — sobrevive a recargas/minimizaciones
// ───────────────────────────────────────────────────────────────────────────

const ACTIVE_SESSION_KEY = 'iron_log_active_session';

export function saveActiveSession(payload) {
  try {
    let lastInteractionAt = payload.lastInteractionAt;
    if (lastInteractionAt === undefined) {
      const prev = loadActiveSession();
      lastInteractionAt = prev?.lastInteractionAt ?? prev?.savedAt ?? Date.now();
    }
    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify({
      ...payload,
      lastInteractionAt,
      savedAt: Date.now()
    }));
  } catch {}
}

export function loadActiveSession() {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** El descanso del entreno en curso ha acabado (o se ha saltado) con su pantalla cerrada. */
export function endSavedRest() {
  const saved = loadActiveSession();
  if (!saved?.timer) return;
  try { localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify({ ...saved, timer: null })); } catch {}
}

export function clearActiveSession() {
  try {
    localStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch {}
}

// ───────────────────────────────────────────────────────────────────────────
//   MENSAJES DEL ENTRENADOR (tabla coach_messages; los escribe el entrenador)
// ───────────────────────────────────────────────────────────────────────────

const COACH_CACHE_KEY = 'iron_log_coach_messages';

export function loadCachedCoachMessages() {
  try { return JSON.parse(localStorage.getItem(COACH_CACHE_KEY) ?? '[]'); } catch { return []; }
}

/** ¿Se han leído alguna vez los mensajes? Sin eso no se sabe si la cuenta tiene entrenador. */
export const coachMessagesKnown = () => localStorage.getItem(COACH_CACHE_KEY) !== null;

export function cacheCoachMessages(messages) {
  try { localStorage.setItem(COACH_CACHE_KEY, JSON.stringify(messages)); } catch {}
}

export async function getCoachMessages() {
  const { data, error } = await supabase
    .from('coach_messages')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) {
    // Sin la tabla (SQL aún sin ejecutar) o sin red: lo último guardado.
    if (error.code === '42P01' || /coach_messages/.test(error.message ?? '')) return [];
    throw error;
  }
  cacheCoachMessages(data);
  return data;
}

export async function markCoachMessagesRead(ids) {
  if (!ids.length) return;
  const { error } = await supabase
    .from('coach_messages')
    .update({ read_at: new Date().toISOString() })
    .in('id', ids)
    .is('read_at', null);
  if (error) throw error;
}

export async function respondCoachProposal(id, status, note) {
  const { error } = await supabase
    .from('coach_messages')
    .update({ status, response_note: note || null })
    .eq('id', id);
  if (error) throw error;
}

// El chat (tabla coach_chat): una fila por pregunta, con su respuesta.
const COACH_CHAT_KEY = 'iron_log_coach_chat';

/** null: esta cuenta no tiene chat (o la tabla aún no existe). */
export function loadCachedCoachChat() {
  try { return JSON.parse(localStorage.getItem(COACH_CHAT_KEY) ?? 'null'); } catch { return null; }
}
export async function getCoachChat() {
  const { data, error } = await supabase
    .from('coach_chat')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(60);
  if (error && !['42P01', 'PGRST205'].includes(error.code)) throw error;
  const chat = error ? null : data;
  try { localStorage.setItem(COACH_CHAT_KEY, JSON.stringify(chat)); } catch {}
  return chat;
}
export async function askCoach(question) {
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('coach_chat')
    .insert({ user_id: user.id, question })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}
async function updateCoachChat(ids, change) {
  const { error } = await supabase.from('coach_chat').update(change).in('id', ids);
  if (error) throw error;
  return change;
}
export const retryCoachChat = (id) => updateCoachChat([id], { status: 'waiting', asked_at: new Date().toISOString() });
export const forgetCoachNote = (id) => updateCoachChat([id], { note: null });
export async function markCoachChatRead(ids) {
  return (await updateCoachChat(ids, { read_at: new Date().toISOString() })).read_at;
}

// ───────────────────────────────────────────────────────────────────────────
//   LO DE CADA CUENTA en este móvil (account.js)
// ───────────────────────────────────────────────────────────────────────────

/** Lo que aún no está en la cuenta: no se puede perder. */
export const UNSENT = [PENDING_SESSIONS_KEY, PENDING_CHECKINS_KEY, DIARY_TODO_KEY, ACTIVE_SESSION_KEY, PENDING_POSTS_KEY];
/** Copias de lo que ya está en la cuenta. */
export const LOCAL_COPIES = [APP_CACHE_KEY, COACH_CACHE_KEY, COACH_CHAT_KEY, CLUB_KEY];
