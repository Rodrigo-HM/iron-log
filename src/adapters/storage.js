import { supabase } from './supabase';
import { fillExercise } from '../domain/routine';

// ───────────────────────────────────────────────────────────────────────────
//   SESSIONS
// ───────────────────────────────────────────────────────────────────────────

export async function getAllSessions() {
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .eq('user_id', user.id)
    .order('date', { ascending: false });
  if (error) throw error;
  const rows = data.map(row => ({
    id: row.id,
    date: row.date,
    workoutId: row.workout_id,
    exercises: row.exercises,
    durationSeconds: row.duration_seconds ?? null,
    isDeload: row.is_deload ?? false,
    checkin: row.checkin ?? null
  }));
  return withPendingSessions(rows);
}

// ─── Sesiones pendientes de subir (sin cobertura en el gym) ─────────────
// Si guardar falla o tarda demasiado, la sesión se queda en el móvil y se
// sube sola en cuanto haya red (flushPendingSessions). Mientras tanto se
// muestra en el historial como una sesión más.

const PENDING_SESSIONS_KEY = 'iron_log_pending_sessions';
const sameSession = (a, b) => a.date === b.date && a.workoutId === b.workoutId;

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

export async function saveSession(session) {
  const { data: { user } } = await supabase.auth.getUser();
  const result = { checkinPending: false };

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


export async function bulkAddSessions(sessions) {
  const { data: { user } } = await supabase.auth.getUser();
  let added = 0;
  for (const sess of sessions) {
    // Evitar duplicados: misma fecha + mismo workoutId (puede ser null)
    let query = supabase
      .from('sessions')
      .select('id')
      .eq('user_id', user.id)
      .eq('date', sess.date);
    query = sess.workoutId === null || sess.workoutId === undefined
      ? query.is('workout_id', null)
      : query.eq('workout_id', sess.workoutId);
    const { data: existing } = await query.maybeSingle();
    if (!existing) {
      const { error } = await supabase.from('sessions').insert({
        user_id: user.id,
        workout_id: sess.workoutId ?? null,
        date: sess.date,
        exercises: sess.exercises
      });
      if (!error) added++;
    }
  }
  return added;
}

export async function clearAllSessions() {
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from('sessions').delete().eq('user_id', user.id);
  if (error) throw error;
}

// ───────────────────────────────────────────────────────────────────────────
//   SETTINGS
// ───────────────────────────────────────────────────────────────────────────

export async function getSetting(key, defaultValue = null) {
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('settings')
    .select(key)
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  if (!data || data[key] === null || data[key] === undefined) return defaultValue;
  return data[key];
}

export async function setSetting(key, value) {
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase
    .from('settings')
    .upsert({ user_id: user.id, [key]: value }, { onConflict: 'user_id' });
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
//   EXPORT / IMPORT
// ───────────────────────────────────────────────────────────────────────────

export async function exportAllData() {
  const sessions = await getAllSessions();
  const routines = await getAllRoutines();
  const bodyWeight = await getSetting('body_weight', 87);
  const height = await getSetting('height', 0);
  const phase = await getSetting('phase', 'bulk');
  const cutStart = await getSetting('cut_start', '2026-05-15');
  const weeklyGoal = await getSetting('weekly_goal', 4);
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    sessions,
    routines,
    settings: { bodyWeight, height, phase, cutStart, weeklyGoal }
  };
}

/**
 * Importación que AÑADE en vez de sobrescribir (archivo con "mode": "merge"):
 * - Rutinas: si ya hay una con el mismo nombre se actualiza; si no, se crea.
 *   La marcada isActive pasa a ser la activa.
 * - Sesiones: las de las fechas del archivo sustituyen a las que hubiera esas
 *   mismas fechas; el resto de sesiones no se tocan.
 */
export async function mergeImportData(data) {
  const { data: { user } } = await supabase.auth.getUser();
  const result = { routines: 0, sessions: 0 };

  if (Array.isArray(data.routines)) {
    const existing = await getAllRoutines();
    for (const r of data.routines) {
      const same = existing.find(e => e.name === r.name);
      const id = await saveRoutine({ id: same?.id, name: r.name, days: r.days });
      if (r.isActive) await setActiveRoutine(id);
      result.routines++;
    }
  }

  if (Array.isArray(data.sessions) && data.sessions.length > 0) {
    const dates = [...new Set(data.sessions.map(s => s.date))];
    for (let i = 0; i < dates.length; i += 100) {
      const { error } = await supabase
        .from('sessions')
        .delete()
        .eq('user_id', user.id)
        .in('date', dates.slice(i, i + 100));
      if (error) throw error;
    }
    const rows = data.sessions.map(s => ({
      user_id: user.id,
      workout_id: s.workoutId ?? null,
      date: s.date,
      exercises: s.exercises,
      duration_seconds: s.durationSeconds ?? null,
      is_deload: s.isDeload ?? false
    }));
    for (let i = 0; i < rows.length; i += 100) {
      const { error } = await supabase.from('sessions').insert(rows.slice(i, i + 100));
      if (error) throw error;
    }
    result.sessions = rows.length;
  }
  return result;
}

export async function importAllData(data) {
  if (data.mode === 'merge') return mergeImportData(data);
  if (!data.sessions) throw new Error('Formato inválido: falta "sessions"');
  const { data: { user } } = await supabase.auth.getUser();

  if (Array.isArray(data.routines) && data.routines.length > 0) {
    await supabase.from('routines').delete().eq('user_id', user.id);
    const rows = data.routines.map(r => ({
      user_id: user.id,
      name: r.name,
      days: r.days,
      is_active: !!r.isActive
    }));
    const { error } = await supabase.from('routines').insert(rows);
    if (error) throw error;
  }

  await clearAllSessions();
  await bulkAddSessions(data.sessions);
  if (data.settings) {
    const s = data.settings;
    if (s.bodyWeight !== undefined) await setSetting('body_weight', s.bodyWeight);
    if (s.height !== undefined) await setSetting('height', s.height);
    if (s.phase !== undefined) await setSetting('phase', s.phase);
    if (s.cutStart !== undefined) await setSetting('cut_start', s.cutStart);
    if (s.weeklyGoal !== undefined) await setSetting('weekly_goal', s.weeklyGoal);
  }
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
