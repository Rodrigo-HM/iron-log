import { useMemo, useState } from 'react';
import { digest } from '../domain/coach';
import { Body, fmtDate } from './Coach';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

// ─── COMENTARIO DEL ENTRENO SIN ENTRENADOR (domain/comment.js) ──────────────

const KEEP_DAYS = 7; // pasada una semana ya no ayuda

/** Al terminar: entero. */
export function DoneComment({ comment }) {
  return (
    <section className="home-card coach-card done-comment">
      <div className="coach-card-head">Cómo ha ido</div>
      <div className="coach-msg-title">{comment.title}</div>
      <Body text={comment.body} />
    </section>
  );
}

/** En Inicio: lo importante del último entreno; entero, al tocarlo. */
export function LastComment({ sessions, commentOf }) {
  const [open, setOpen] = useState(false);
  const last = useMemo(() => sessions.reduce((a, b) => (!a || b.date > a.date ? b : a), null), [sessions]);
  if (!last || Date.now() - new Date(last.date) > (KEEP_DAYS + 1) * 86400000) return null;
  const comment = commentOf(last);
  if (!comment) return null;
  const { lead, point } = digest({ kind: 'session', body: comment.body });
  return (
    <div className="home-card coach-card">
      <button className="coach-card-open" onClick={() => setOpen(true)}>
        <span className="coach-card-head">Tu último entreno · {fmtDate(last.date)}</span>
        <span className="coach-msg-title">{comment.title}</span>
        {lead && <span className="coach-card-text">{lead}</span>}
        {point && <span className="coach-card-point"><span><strong>{point.title}.</strong> {point.text}</span></span>}
        <span className="coach-card-more">Leer entero <Icon name="next" size={16} /></span>
      </button>
      {open && <Sheet title={comment.title} sub={fmtDate(last.date)} onClose={() => setOpen(false)}><Body text={comment.body} /></Sheet>}
    </div>
  );
}
