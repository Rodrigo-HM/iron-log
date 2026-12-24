import { useCallback, useEffect, useRef, useState } from 'react';
import {
  askCoach,
  cacheCoachMessages,
  forgetCoachNote,
  getCoachChat,
  loadCachedCoachChat,
  markCoachChatRead,
  markCoachMessagesRead,
  respondCoachProposal,
  retryCoachChat,
} from '../adapters/storage';
import { canDictate, dictate, stopDictation } from '../adapters/voice';
import { addText, chatState, MAX_LENGTH, nextCheck, timeline } from '../domain/chat';
import { Body, fmtDate, Message } from './Coach';
import { Icon } from './Icon';

// ─── CHAT CON EL ENTRENADOR ─────────────────────────────────────────────────
// La pantalla «Tu entrenador»: sus comentarios y las preguntas, en una sola
// conversación. La pregunta se guarda en la cuenta y la respuesta llega sola.

const IDEAS = ['¿Qué me recomiendas hacer hoy?', 'Esta semana solo puedo ir 3 días', 'Quiero contarte cómo me ha ido: '];

/** `chat` es null si esta cuenta no tiene chat. */
export function useCoachChat(refreshMessages) {
  const [chat, setChat] = useState(() => loadCachedCoachChat());
  const latest = useRef(chat);
  latest.current = chat;
  const changes = useRef(0); // una lectura que empezó antes de un cambio de aquí ya no vale

  const refresh = useCallback(async () => {
    const started = changes.current;
    try {
      const rows = await getCoachChat();
      if (started !== changes.current) return;
      const waiting = (latest.current ?? []).filter(r => r.status === 'waiting').map(r => r.id);
      // Si la respuesta trae una propuesta, que salgan a la vez.
      if (rows?.some(r => r.status === 'answered' && waiting.includes(r.id))) await refreshMessages();
      if (started === changes.current) setChat(rows);
    } catch {
      setChat(c => c && [...c]);
    }
  }, [refreshMessages]);

  useEffect(() => {
    refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  useEffect(() => {
    const ms = nextCheck(chat ?? [], Date.now());
    if (ms === null) return undefined;
    const timer = setTimeout(refresh, ms);
    return () => clearTimeout(timer);
  }, [chat, refresh]);

  const put = (rows) => {
    changes.current++;
    setChat(c => [...(c ?? []).filter(old => !rows.some(r => r.id === old.id)), ...rows]);
  };
  return {
    chat,
    ask: async (question) => put([await askCoach(question)]),
    retry: async (row) => put([{ ...row, ...await retryCoachChat(row.id) }]),
    forget: async (row) => { await forgetCoachNote(row.id); put([{ ...row, note: null }]); },
    markRead: async (rows) => { const read_at = await markCoachChatRead(rows.map(r => r.id)); put(rows.map(r => ({ ...r, read_at }))); },
  };
}

function dayName(day) {
  const days = Math.round((new Date().setHours(12, 0, 0, 0) - new Date(`${day}T12:00:00`)) / 86400000);
  return ['Hoy', 'Ayer'][days] ?? fmtDate(day);
}

function Exchange({ row, proposal, onRetry, onForget, onRespond }) {
  const state = chatState(row, Date.now());
  return (
    <>
      <div className="chat-me">{row.question}</div>
      {state === 'thinking' && (
        <div className="chat-coach chat-thinking" role="status">
          <span className="chat-ring" />
          <span><span>Mirando tus entrenos…</span><small>Puedes salir: la respuesta te espera aquí</small></span>
        </div>
      )}
      {(state === 'late' || state === 'failed') && (
        <div className="chat-coach">
          <p>{state === 'late' ? 'Está tardando más de lo normal.' : 'No he podido contestarte.'}</p>
          <button className="chat-link" onClick={() => onRetry(row)}>Reintentar</button>
        </div>
      )}
      {state === 'answered' && <div className="chat-coach"><Body text={row.answer} /></div>}
      {row.note && (
        <div className="chat-saved">
          <Icon name="check" size={20} />
          <span><small>Lo recuerdo</small>{row.note}</span>
          <button className="chat-link" onClick={() => onForget(row)}>Borrar</button>
        </div>
      )}
      {proposal && <Message msg={proposal} onRespond={onRespond} />}
    </>
  );
}

function Composer({ text, onText, onSend, field, focus, showToast }) {
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const latest = useRef(text);
  latest.current = text;
  const dictation = useRef(null);
  useEffect(() => stopDictation, []);
  const talk = () => {
    setListening(true);
    dictation.current = dictate(said => { latest.current = addText(text, said); onText(latest.current); })
      .catch(err => showToast?.(err?.message ?? 'No se ha podido escuchar'))
      .finally(() => setListening(false));
  };
  useEffect(() => {
    const el = field.current;
    el.style.height = 'auto';
    if (el.scrollHeight) el.style.height = `${el.scrollHeight}px`;
    if (listening) el.scrollTop = el.scrollHeight;
  }, [text, field, listening]);
  const send = async () => {
    setBusy(true);
    stopDictation();
    await dictation.current;
    try { await onSend(latest.current.trim()); } finally { setBusy(false); }
  };
  return (
    <div className="chat-write">
      <textarea
        ref={field}
        rows={1}
        maxLength={MAX_LENGTH}
        readOnly={listening}
        value={text}
        autoFocus={focus}
        aria-label="Mensaje para tu entrenador"
        placeholder={listening ? 'Te escucho…' : 'Pregunta o cuenta algo'}
        onChange={e => onText(e.target.value)}
      />
      {canDictate() && (
        <button className={`chat-mic${listening ? ' is-on' : ''}`} aria-label={listening ? 'Parar de dictar' : 'Dictar'} onClick={listening ? stopDictation : talk}>
          <Icon name={listening ? 'stop' : 'mic'} />
        </button>
      )}
      <button className="chat-send" aria-label="Enviar" disabled={busy || !text.trim()} onClick={send}><Icon name="send" /></button>
    </div>
  );
}

/**
 * `start`: 'read' (el último mensaje, abierto), 'chat' (el final de la
 * conversación) o 'ask' (el final y listo para escribir).
 */
export function CoachView({ messages, setMessages, refresh, chat: { chat, ask, retry, forget, markRead }, start = 'read', data, onBack, showToast }) {
  const [text, setText] = useState('');
  const thread = useRef(null);
  const field = useRef(null);
  const latestId = messages[0]?.id;

  useEffect(() => {
    const ids = messages.filter(m => !m.read_at).map(m => m.id);
    if (!ids.length) return;
    markCoachMessagesRead(ids)
      .then(() => setMessages(prev => prev.map(m => (ids.includes(m.id) ? { ...m, read_at: new Date().toISOString() } : m))))
      .catch(() => {});
  }, [messages, setMessages]);

  useEffect(() => {
    const unread = (chat ?? []).filter(r => r.status === 'answered' && !r.read_at);
    if (unread.length) markRead(unread).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat]);

  // Al abrir: lo que ha venido a leer, o el final. Después, el final con cada novedad.
  const seen = useRef(null);
  const news = (chat ?? []).map(r => r.status + r.asked_at).join();
  const empty = !messages.length && !news;
  useEffect(() => {
    if (empty) return;
    const el = thread.current;
    const opening = seen.current === null || seen.current === news;
    seen.current = news;
    const target = opening && start === 'read' ? el.querySelector('.coach-status-pending')?.closest('.coach-msg') ?? el.querySelector('.is-latest') : null;
    el.scrollTop = target ? target.offsetTop - 12 : el.scrollHeight;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [news, empty]);

  const attempt = (action, fail) => action.catch(err => { showToast?.(`${fail}: ${err?.message ?? 'sin conexión'}`); });
  const send = (question) => attempt(ask(question).then(() => setText('')), 'No se pudo enviar');

  const respond = async (id, status, note) => {
    try {
      await respondCoachProposal(id, status, note);
      setMessages(prev => {
        // Con la fecha y guardado en el móvil: una descarga aceptada vale ya y también sin red.
        const next = prev.map(m => (m.id === id
          ? { ...m, status, response_note: note || null, responded_at: m.status === status ? m.responded_at : new Date().toISOString() }
          : m));
        cacheCoachMessages(next);
        return next;
      });
      showToast?.(status === 'accepted' ? 'Aceptada: el entrenador la aplicará ✓' : 'Rechazada ✓');
    } catch (err) {
      showToast?.('No se pudo guardar: ' + (err?.message ?? 'sin conexión'));
      refresh();
    }
  };

  return (
    <div className="chat">
      <div className="chat-head">
        <button className="chat-back" aria-label="Volver a Inicio" onClick={onBack}><Icon name="back" size={24} /></button>
        <div><h2>Tu entrenador</h2><small>Conoce tu programa, tus entrenos y tu diario</small></div>
      </div>
      <div className="chat-thread" ref={thread}>
        {empty && (
          <div className="coach-empty">Aún no hay mensajes. El entrenador escribe cada noche de lunes a viernes, después de tu entreno, y los lunes deja el informe de la semana.</div>
        )}
        {timeline(messages, chat ?? []).map(({ day, msg, row, proposal }) => {
          if (day) return <div key={day} className="chat-day">{dayName(day)}</div>;
          if (row) {
            return (
              <Exchange key={`p${row.id}`} row={row} proposal={proposal} onRespond={respond}
                onRetry={(r) => attempt(retry(r), 'No se pudo enviar')} onForget={(r) => attempt(forget(r), 'No se pudo borrar')} />
            );
          }
          const open = msg.kind === 'proposal' && msg.status === 'pending';
          return (
            <Message key={msg.id} msg={msg} data={data} onRespond={respond} collapsible={!open} latest={msg.id === latestId}
              startOpen={open || (start === 'read' && (msg.id === latestId || !msg.read_at))} />
          );
        })}
        {chat?.length === 0 && (
          <div className="chat-hello">
            <h3>¿Qué tienes en la cabeza?</h3>
            <p>Pregúntame por tus entrenos o cuéntame algo que deba saber. Tardo alrededor de medio minuto.</p>
            {IDEAS.map(idea => (
              <button key={idea} onClick={() => { setText(idea); field.current?.focus(); }}>{idea.replace(/: $/, '')}</button>
            ))}
          </div>
        )}
      </div>
      {chat && <Composer text={text} onText={setText} onSend={send} field={field} focus={start === 'ask'} showToast={showToast} />}
    </div>
  );
}
