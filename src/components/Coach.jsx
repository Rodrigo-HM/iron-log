import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  coachMessagesKnown,
  getCoachMessages,
  loadCachedCoachMessages,
} from '../adapters/storage';
import { chatBrief } from '../domain/chat';
import { digest, LIGHT_RE, parseSets, weeklySections } from '../domain/coach';
import { weekReport } from '../domain/week';
import { Icon } from './Icon';
import { WeekCharts, WeekDays, DeloadLight } from './WeekReport';

// ─── MENSAJES DEL ENTRENADOR ────────────────────────────────────────────────
// El entrenador (tareas programadas) deja aquí el comentario de cada entreno,
// el informe semanal y sus propuestas. Las propuestas se aceptan o rechazan
// desde la app; la siguiente tarea del entrenador aplica las aceptadas.

// El informe semanal lleva la fecha del lunes que cierra la semana, que puede no haber llegado.
const msgDate = (m) => fmtDate(m.kind === 'weekly' ? m.created_at : m.ref_date ?? m.created_at);
const KIND_LABEL = { session: 'Comentario', weekly: 'Informe semanal', proposal: 'Propuesta', info: 'Aviso' };
const STATUS_LABEL = {
  pending: 'Pendiente de tu respuesta',
  accepted: 'Aceptada · se aplicará en la próxima revisión',
  rejected: 'Rechazada',
  applied: 'Aplicada',
  expired: 'Caducada',
};

export function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
}

// Markdown mínimo: párrafos, listas con "- ", **negrita** y "### Ejercicio".
// El comentario del entreno añade una línea con las series ("12 @8 · 11 @10" o
// "50×7 @9 · 41×8"), que se pinta como fichas con el color del esfuerzo, y una
// última línea "Base: …" con el respaldo de los consejos.
function inline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part
  );
}

function SetChips({ sets }) {
  return (
    <div className="coach-sets">
      {sets.map((s, i) => (
        <div key={i} className={`coach-set${s.effort ? ` effort-${s.effort[0]}` : ''}`}>
          <span className="coach-set-reps">{s.reps}</span>
          {s.kg && <span className="coach-set-kg">{s.kg} kg</span>}
          {s.effort && <span className="coach-set-effort">{s.effort[1]}</span>}
        </div>
      ))}
    </div>
  );
}

export function Body({ text }) {
  const blocks = [];
  let list = null;
  let section = null;
  const add = (b) => (section ?? blocks).push(b);
  for (const raw of (text ?? '').split('\n')) {
    const line = raw.trimEnd();
    const sets = parseSets(line);
    const light = LIGHT_RE.exec(line);
    if (light) {
      list = null; section = null;
      blocks.push({ light: light[1].toLowerCase(), text: light[2] });
      continue;
    }
    if (/^\s*[-•]\s+/.test(line)) {
      if (!list) { list = []; add({ list }); }
      list.push(line.replace(/^\s*[-•]\s+/, ''));
      continue;
    }
    list = null;
    if (line.trim() === '') {
      section = null;
    } else if (/^###\s/.test(line)) {
      section = [];
      blocks.push({ title: line.replace(/^###\s+/, ''), section });
    } else if (sets) {
      add({ sets });
    } else {
      add({ p: line.replace(/^#+\s*/, ''), heading: /^#+\s/.test(line), base: /^Base: /.test(line) });
    }
  }
  const render = (b, i) => {
    if (b.section) return <div key={i} className="coach-finding"><div className="coach-finding-title">{b.title}</div>{b.section.map(render)}</div>;
    if (b.light) return <DeloadLight key={i} color={b.light} text={b.text} />;
    if (b.sets) return <SetChips key={i} sets={b.sets} />;
    if (b.list) return <ul key={i}>{b.list.map((li, j) => <li key={j}>{inline(li)}</li>)}</ul>;
    return <p key={i} className={b.heading ? 'coach-body-h' : b.base ? 'coach-base' : ''}>{inline(b.p)}</p>;
  };
  return <div className="coach-body">{blocks.map(render)}</div>;
}

// Informe semanal: cada apartado del entrenador en su tarjeta y los gráficos
// de la semana (src/domain/week.js) después del primero.
function WeeklyBody({ msg, data }) {
  const week = useMemo(() => {
    try {
      return weekReport(data?.sessions, data?.routine, msg.ref_date ?? msg.created_at, { bodyWeight: data?.bodyWeight ?? 0 });
    } catch { return null; }
  }, [msg.ref_date, msg.created_at, data?.sessions, data?.routine, data?.bodyWeight]);
  return <WeekBody week={week} text={weeklySections(msg.body)} />;
}

/** El informe con sus gráficos en medio. `week`: los datos (domain/week.js), o null si no hay entrenos de esa semana. */
export function WeekBody({ week, text }) {
  if (!week) return <Body text={text} />;
  const first = text.search(/^### /m);
  const second = first < 0 ? -1 : text.indexOf('\n### ', first + 1);
  const cut = second < 0 ? text.length : second + 1;
  return (
    <>
      <WeekDays week={week} />
      <Body text={text.slice(0, cut)} />
      <WeekCharts week={week} />
      <Body text={text.slice(cut)} />
    </>
  );
}

function Proposal({ msg, onRespond }) {
  const [note, setNote] = useState(msg.response_note ?? '');
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState(false); // contestada, pero quiere cambiar la respuesta
  const answered = ['accepted', 'rejected'].includes(msg.status);
  const canAnswer = ['pending', 'accepted', 'rejected'].includes(msg.status);
  const answer = async (status) => {
    setBusy(true);
    try { await onRespond(msg.id, status, note.trim()); setChanging(false); } finally { setBusy(false); }
  };
  return (
    <div className="coach-proposal">
      <div key={msg.status} className={`coach-status coach-status-${msg.status}`}>
        {answered && <i><Icon name={msg.status === 'accepted' ? 'check' : 'close'} size={18} /></i>}{STATUS_LABEL[msg.status] ?? msg.status}
      </div>
      {msg.applied_note && <div className="coach-applied">{msg.applied_note}</div>}
      {answered && !changing && <button className="coach-change" onClick={() => setChanging(true)}>Cambiar mi respuesta</button>}
      {canAnswer && (!answered || changing) && (
        <>
          <input
            className="coach-note"
            placeholder="Comentario para el entrenador (opcional)"
            value={note}
            maxLength={300}
            onChange={e => setNote(e.target.value)}
          />
          <div className="coach-actions">
            <button className="secondary-btn" disabled={busy} onClick={() => answer('rejected')}>
              Rechazar
            </button>
            <button className="primary-btn" disabled={busy} onClick={() => answer('accepted')}>
              Aceptar
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function Message({ msg, onRespond, data, collapsible, latest, startOpen = true }) {
  const [open, setOpen] = useState(startOpen);
  const unread = !msg.read_at;
  const head = (
    <>
      <div className="coach-msg-meta">
        <span className="coach-kind">{KIND_LABEL[msg.kind] ?? msg.kind}</span>
        <span>{msgDate(msg)}</span>
        {unread && <span className="coach-dot" />}
        {collapsible && <span className="coach-chevron"><Icon name="open" size={16} /></span>}
      </div>
      <div className="coach-msg-title">{msg.title}</div>
    </>
  );
  return (
    <div className={`coach-msg${unread ? ' unread' : ''}${msg.kind === 'proposal' ? ' is-proposal' : ''}${latest ? ' is-latest' : ''}`}>
      {collapsible
        ? <button className="coach-msg-toggle" aria-expanded={open} onClick={() => setOpen(o => !o)}>{head}</button>
        : head}
      {open && (msg.kind === 'weekly' ? <WeeklyBody msg={msg} data={data} /> : <Body text={msg.body} />)}
      {open && msg.kind === 'proposal' && <Proposal msg={msg} onRespond={onRespond} />}
    </div>
  );
}

/** `none`: esta cuenta no tiene entrenador (y ya se sabe): sus entrenos los comenta la app. */
export function useCoachMessages() {
  const [messages, setMessages] = useState(() => loadCachedCoachMessages());
  const [known, setKnown] = useState(coachMessagesKnown);
  const refresh = useCallback(async () => {
    try { setMessages(await getCoachMessages()); setKnown(true); } catch {}
  }, []);
  useEffect(() => {
    refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);
  return { messages, setMessages, refresh, none: known && !messages.length };
}

const ASK = { thinking: 'Mirando tus entrenos…', new: 'Te ha contestado', idle: 'Pregúntame lo que quieras' };

/**
 * Tarjeta en Inicio: lo importante del último mensaje, las propuestas pendientes
 * y, si la cuenta tiene chat, por dónde preguntar. `onOpen` dice a qué se entra.
 */
export function CoachCard({ messages, chat, onOpen }) {
  if (!messages.length) return null;
  const pending = messages.filter(m => m.kind === 'proposal' && m.status === 'pending');
  const unread = messages.filter(m => !m.read_at).length;
  const latest = messages[0];
  const { lead, point } = digest(latest);
  const brief = chatBrief(chat ?? [], Date.now()) ?? 'idle';
  return (
    <div className="home-card coach-card">
      <button className="coach-card-open" onClick={() => onOpen('read')}>
        <span className="coach-card-head">
          <span>Tu entrenador · {msgDate(latest)}</span>
          {unread > 0 && <span className="coach-badge">{unread} nuevo{unread > 1 ? 's' : ''}</span>}
        </span>
        <span className="coach-msg-title">{latest.title}</span>
        {lead && <span className="coach-card-text">{lead}</span>}
        {point && <span className="coach-card-point"><span><strong>{point.title}.</strong> {point.text}</span></span>}
        {pending.length > 0 && (
          <span className="coach-card-pending">
            {pending.length === 1 ? '1 propuesta espera tu respuesta' : `${pending.length} propuestas esperan tu respuesta`}
          </span>
        )}
        <span className="coach-card-more">{pending.length > 0 ? 'Leer y responder' : 'Leer entero'} <Icon name="next" size={16} /></span>
      </button>
      {chat && (
        <button className={`coach-ask is-${brief}`} onClick={() => onOpen(brief === 'idle' ? 'ask' : 'chat')}>
          <span>{ASK[brief]}</span>
          {brief === 'thinking' ? <i className="chat-ring" /> : <i className="chat-send"><Icon name={brief === 'new' ? 'next' : 'send'} /></i>}
        </button>
      )}
    </div>
  );
}
