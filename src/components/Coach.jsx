import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  cacheCoachMessages,
  getCoachMessages,
  loadCachedCoachMessages,
  markCoachMessagesRead,
  respondCoachProposal,
} from '../adapters/storage';
import { weekReport } from '../domain/week';
import { WeekCharts, WeekDays, DeloadLight } from './WeekReport';

// ─── MENSAJES DEL ENTRENADOR ────────────────────────────────────────────────
// El entrenador (tareas programadas) deja aquí el comentario de cada entreno,
// el informe del lunes y sus propuestas. Las propuestas se aceptan o rechazan
// desde la app; la siguiente tarea del entrenador aplica las aceptadas.

const KIND_LABEL = { session: 'Entreno', weekly: 'Informe semanal', proposal: 'Propuesta', info: 'Aviso' };
const STATUS_LABEL = {
  pending: 'Pendiente de tu respuesta',
  accepted: 'Aceptada · se aplicará en la próxima revisión',
  rejected: 'Rechazada',
  applied: 'Aplicada',
  expired: 'Caducada',
};

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
}

// Markdown mínimo: párrafos, listas con "- ", **negrita** y "### Ejercicio".
// El comentario del entreno añade una línea con las series ("12 @8 · 11 @10" o
// "50×7 @9 · 41×8"), que se pinta como fichas con el color del esfuerzo, y una
// última línea "Base: …" con el respaldo de los consejos.
const SET_RE = /^(?:([\d,.]+)×)?(\d+)(?: @(\d+(?:\.\d+)?))?$/;
const EFFORT_BY_RPE = { 7: ['easy', 'Fácil'], 8: ['good', 'Regular'], 9: ['hard', 'Justo'], 10: ['limit', 'Al límite'] };

function parseSets(line) {
  const parts = line.trim().split(' · ').map(p => SET_RE.exec(p));
  if (parts.length < 2 || parts.some(p => !p)) return null;
  return parts.map(([, kg, reps, rpe]) => ({ kg, reps, effort: EFFORT_BY_RPE[rpe] ?? null }));
}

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

const LIGHT_RE = /^Semáforo:\s*(verde|ámbar|rojo|sin datos)\b\s*[·:.–-]?\s*(.*)$/i;

function Body({ text }) {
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

// Informe del lunes: cada apartado del entrenador en su tarjeta y los gráficos
// de la semana (src/domain/week.js) después del primero.
function WeeklyBody({ msg, data }) {
  const week = useMemo(() => {
    try {
      return weekReport(data?.sessions, data?.routine, msg.ref_date ?? msg.created_at, { bodyWeight: data?.bodyWeight ?? 0 });
    } catch { return null; }
  }, [msg.ref_date, msg.created_at, data?.sessions, data?.routine, data?.bodyWeight]);
  // "**Título.** texto" abre apartado, igual que "### Título".
  const text = (msg.body ?? '').split('\n').map(line => {
    const m = /^\*\*([^*]+?)[.:]?\*\*[.:]?\s*(.*)$/.exec(line);
    if (!m) return line;
    return `### ${m[1]}${m[2] ? `\n${m[2][0].toUpperCase()}${m[2].slice(1)}` : ''}`;
  }).join('\n');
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

// Primera frase del mensaje, sin títulos ni filas de series.
function preview(body) {
  const line = (body ?? '').split('\n').find(l => l.trim() && !/^#/.test(l) && !LIGHT_RE.test(l) && !parseSets(l));
  return line?.replace(/\*\*/g, '').replace(/^\s*[-•]\s+/, '') ?? '';
}

function Proposal({ msg, onRespond }) {
  const [note, setNote] = useState(msg.response_note ?? '');
  const [busy, setBusy] = useState(false);
  const canAnswer = ['pending', 'accepted', 'rejected'].includes(msg.status);
  const answer = async (status) => {
    setBusy(true);
    try { await onRespond(msg.id, status, note.trim()); } finally { setBusy(false); }
  };
  return (
    <div className="coach-proposal">
      <div className={`coach-status coach-status-${msg.status}`}>{STATUS_LABEL[msg.status] ?? msg.status}</div>
      {msg.applied_note && <div className="coach-applied">{msg.applied_note}</div>}
      {canAnswer && (
        <>
          <input
            className="coach-note"
            placeholder="Comentario para el entrenador (opcional)"
            value={note}
            maxLength={300}
            onChange={e => setNote(e.target.value)}
          />
          <div className="coach-actions">
            <button className={`coach-btn reject${msg.status === 'rejected' ? ' chosen' : ''}`} disabled={busy} onClick={() => answer('rejected')}>
              Rechazar
            </button>
            <button className={`coach-btn accept${msg.status === 'accepted' ? ' chosen' : ''}`} disabled={busy} onClick={() => answer('accepted')}>
              Aceptar
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function Message({ msg, onRespond, data, compact, collapsible, startOpen = true }) {
  const [open, setOpen] = useState(startOpen);
  const unread = !msg.read_at;
  const showBody = !compact && open;
  const summary = preview(msg.body);
  const head = (
    <>
      <div className="coach-msg-meta">
        <span className="coach-kind">{KIND_LABEL[msg.kind] ?? msg.kind}</span>
        <span>{fmtDate(msg.ref_date ?? msg.created_at)}</span>
        {unread && <span className="coach-dot" />}
        {collapsible && <span className="coach-chevron">{open ? '▴' : '▾'}</span>}
      </div>
      <div className="coach-msg-title">{msg.title}</div>
      {!showBody && summary && <div className="coach-msg-preview">{summary}</div>}
    </>
  );
  return (
    <div className={`coach-msg${unread ? ' unread' : ''}${msg.kind === 'proposal' ? ' is-proposal' : ''}`}>
      {collapsible
        ? <button className="coach-msg-toggle" aria-expanded={open} onClick={() => setOpen(o => !o)}>{head}</button>
        : head}
      {showBody && (msg.kind === 'weekly' ? <WeeklyBody msg={msg} data={data} /> : <Body text={msg.body} />)}
      {showBody && msg.kind === 'proposal' && <Proposal msg={msg} onRespond={onRespond} />}
    </div>
  );
}

export function useCoachMessages() {
  const [messages, setMessages] = useState(() => loadCachedCoachMessages());
  const refresh = useCallback(async () => {
    try { setMessages(await getCoachMessages()); } catch {}
  }, []);
  useEffect(() => {
    refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);
  return { messages, setMessages, refresh };
}

/** Tarjeta en Inicio: el último mensaje y las propuestas pendientes. */
export function CoachCard({ messages, onOpen }) {
  if (!messages.length) return null;
  const pending = messages.filter(m => m.kind === 'proposal' && m.status === 'pending');
  const unread = messages.filter(m => !m.read_at).length;
  const latest = messages[0];
  return (
    <button className="coach-card" onClick={onOpen}>
      <div className="coach-card-head">
        <span className="coach-card-title">Tu entrenador</span>
        {unread > 0 && <span className="coach-badge">{unread} nuevo{unread > 1 ? 's' : ''}</span>}
      </div>
      <Message msg={latest} compact />
      {pending.length > 0 && (
        <div className="coach-card-pending">
          {pending.length === 1 ? '1 propuesta espera tu respuesta' : `${pending.length} propuestas esperan tu respuesta`} →
        </div>
      )}
    </button>
  );
}

/** Pantalla con todos los mensajes. Al abrirla se marcan como leídos. */
export function CoachView({ messages, setMessages, refresh, data, onBack, showToast }) {
  useEffect(() => {
    const ids = messages.filter(m => !m.read_at).map(m => m.id);
    if (!ids.length) return;
    markCoachMessagesRead(ids)
      .then(() => setMessages(prev => prev.map(m => (ids.includes(m.id) ? { ...m, read_at: new Date().toISOString() } : m))))
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRespond = async (id, status, note) => {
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

  const pending = messages.filter(m => m.kind === 'proposal' && m.status === 'pending');
  const rest = messages.filter(m => !(m.kind === 'proposal' && m.status === 'pending'));

  return (
    <div className="page coach-page">
      <button className="coach-back" onClick={onBack}>← Inicio</button>
      <h2 className="coach-page-title">Tu entrenador</h2>
      {!messages.length && (
        <div className="coach-empty">Aún no hay mensajes. El entrenador escribe cada noche de lunes a viernes, después de tu entreno, y los lunes deja el informe de la semana.</div>
      )}
      {pending.length > 0 && <div className="section-label">Esperan tu respuesta</div>}
      {pending.map(m => <Message key={m.id} msg={m} onRespond={handleRespond} />)}
      {rest.length > 0 && pending.length > 0 && <div className="section-label" style={{ marginTop: 18 }}>Mensajes</div>}
      {rest.map((m, i) => <Message key={m.id} msg={m} data={data} onRespond={handleRespond} collapsible startOpen={i === 0 || !m.read_at} />)}
    </div>
  );
}
