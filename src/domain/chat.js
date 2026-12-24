// El chat con el entrenador: cómo va cada pregunta y en qué orden sale todo.
// Una fila es una pregunta con su respuesta (tabla coach_chat).

const MINUTE = 60000;
const LATE = 4 * MINUTE;      // suele tardar medio minuto: a partir de aquí, algo ha fallado
const GIVE_UP = 15 * MINUTE;
export const MAX_LENGTH = 1000; // el mismo límite que la tabla

const waited = (row, now) => now - Date.parse(row.asked_at);

/** 'thinking', 'late' (no ha llegado a tiempo), 'failed' o 'answered'. */
export function chatState(row, now) {
  if (row.status !== 'waiting') return row.status;
  return waited(row, now) > LATE ? 'late' : 'thinking';
}

/** En cuántos milisegundos volver a mirar si ha contestado; null si no hace falta. */
export function nextCheck(chat, now) {
  const waits = chat.filter(r => r.status === 'waiting').map(r => waited(r, now)).filter(w => w < GIVE_UP);
  if (!waits.length) return null;
  return Math.min(...waits) > LATE ? 20000 : 3000;
}

/** Lo que cuenta Inicio: 'thinking', 'new' (respuesta sin leer) o null. */
export function chatBrief(chat, now) {
  if (chat.some(r => chatState(r, now) === 'thinking')) return 'thinking';
  return chat.some(r => r.status === 'answered' && !r.read_at) ? 'new' : null;
}

/** La propuesta que salió de esa pregunta, o null. */
export const chatProposal = (row, messages) => messages.find(m => m.proposal_ref === `chat-${row.id}`) ?? null;

/** Lo escrito más lo dictado. */
export const addText = (...parts) => parts.map(p => p.trim()).filter(Boolean).join(' ').slice(0, MAX_LENGTH);

const localDay = (iso) => {
  const d = new Date(iso);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
};

/**
 * La conversación, de lo más antiguo a lo último: { msg }, { day } o { row, proposal }.
 * Los mensajes ya llevan su fecha, así que el día solo se pone a las preguntas.
 */
export function timeline(messages, chat) {
  const talks = chat.map(row => ({ at: Date.parse(row.created_at), row, proposal: chatProposal(row, messages) }));
  const inChat = new Set(talks.map(t => t.proposal));
  const all = [...messages.filter(m => !inChat.has(m)).map(msg => ({ at: Date.parse(msg.created_at), msg })), ...talks].sort((a, b) => a.at - b.at);
  let last = null;
  return all.flatMap(item => {
    if (item.msg) return [item];
    const day = localDay(item.row.created_at);
    if (day === last) return [item];
    last = day;
    return [{ day }, item];
  });
}
