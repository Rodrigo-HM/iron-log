// Copias de seguridad: qué archivo vale, qué se pregunta antes de importar y
// qué entrenos hay que añadir, cambiar o borrar.

const invalid = (why) => new Error(`Formato inválido: ${why}`);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** El archivo ya leído, comprobado. `merge`: se añade a lo que hay en vez de sustituirlo. */
export function readBackup(data) {
  const merge = data?.mode === 'merge';
  const { sessions = merge ? [] : null, routines = [], settings } = data ?? {};
  if (!Array.isArray(sessions) || !Array.isArray(routines)) throw invalid('no es una copia de Iron Log');
  if (!sessions.length && !routines.length) throw invalid('la copia está vacía');
  if (sessions.some(s => typeof s?.date !== 'string' || !Array.isArray(s.exercises))) throw invalid('hay entrenos sin fecha o sin ejercicios');
  if (routines.some(r => !r?.name || !Array.isArray(r.days))) throw invalid('hay rutinas sin nombre o sin días');
  return { merge, sessions, routines, settings: settings ?? {}, exportedAt: data.exportedAt ?? null };
}

const counts = (sessions, routines) => [
  sessions > 0 && plural(sessions, 'entreno'), routines > 0 && plural(routines, 'rutina'),
].filter(Boolean).join(' y ');

/** `have`: cuántos entrenos y rutinas hay ahora. */
export function importQuestion({ merge, sessions, routines, exportedAt }, have) {
  if (merge) {
    const active = routines.find(r => r.isActive);
    const parts = [
      routines.length === 1 ? `la rutina "${routines[0].name}"` : routines.length > 1 && plural(routines.length, 'rutina'),
      sessions.length > 0 && plural(sessions.length, 'entreno'),
    ].filter(Boolean);
    if (active) parts[0] += routines.length === 1 ? ' (quedará activa)' : ` ("${active.name}" quedará activa)`;
    return `Se añadirá ${parts.join(' y ')}${sessions.length ? '; los de esas fechas se sustituyen' : ''}. Lo demás no se toca. ¿Continuar?`;
  }
  const from = exportedAt ? `es del ${new Date(exportedAt).toLocaleDateString('es-ES')}:` : 'tiene';
  const what = routines.length
    ? `todo lo que tienes ahora (${counts(have.sessions, have.routines) || 'nada'})`
    : `todos los entrenos que tienes ahora (${plural(have.sessions, 'entreno')})`;
  return `Esta copia ${from} ${counts(sessions.length, routines.length)}. SUSTITUIRÁ ${what}. ¿Continuar?`;
}

const place = (s) => `${s.date}|${s.workoutId ?? ''}`;
const content = (s) => JSON.stringify([s.exercises, s.durationSeconds ?? null, s.isDeload ?? false, s.checkin ?? null]);

/**
 * Qué hacer para pasar de lo guardado a lo que trae el archivo. `mode`:
 * 'all' deja solo lo del archivo · 'dates' sustituye solo sus fechas ·
 * 'missing' añade lo que falta. Un entreno que en el archivo no lleva diario
 * conserva el que tuviera.
 */
export function planSessions(existing, incoming, mode) {
  const left = [...existing];
  const add = [], change = [];
  for (const s of incoming) {
    const twins = left.filter(e => place(e) === place(s));
    const old = twins.find(e => content(e) === content({ checkin: e.checkin, ...s })) ?? twins[0];
    if (!old) { add.push(s); continue; }
    left.splice(left.indexOf(old), 1);
    const next = { checkin: old.checkin, ...s };
    if (mode !== 'missing' && content(old) !== content(next)) change.push({ id: old.id, session: next });
  }
  const dates = new Set(incoming.map(s => s.date));
  const gone = mode === 'all' ? left : mode === 'dates' ? left.filter(e => dates.has(e.date)) : [];
  return { add, change, remove: gone.map(e => e.id) };
}
