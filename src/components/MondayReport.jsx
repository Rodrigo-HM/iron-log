import { useState } from 'react';
import { digest } from '../domain/coach';
import { useBack } from '../hooks/useBack';
import { Body, fmtDate, WeekBody } from './Coach';
import { FullPage } from './FullPage';
import { Icon } from './Icon';

// ─── INFORME DEL LUNES SIN ENTRENADOR (domain/monday.js) ────────────────────

/**
 * En Inicio toda la semana. `short`: ya hay un entreno de esta semana, que va antes.
 * `onAnswer(propuesta, 'applied' | 'rejected')` hace el cambio y guarda la respuesta.
 */
export function MondayCard({ report, short, onAnswer }) {
  const [open, setOpen] = useState(false);
  const { point } = digest({ kind: 'weekly', body: report.body }); // «Cómo fue»
  const pending = report.proposals.filter(p => !p.status).length;
  return (
    <>
      <div className="home-card coach-card monday-card">
        <button className="coach-card-open" onClick={() => setOpen(true)}>
          <span className="coach-card-head">Informe del lunes · {fmtDate(report.date)}</span>
          <span className="coach-msg-title">{report.title}</span>
          {!short && point && <span className="coach-card-text">{point.text}</span>}
          {pending > 0 && <span className="coach-card-pending">{pending === 1 ? '1 propuesta espera tu respuesta' : `${pending} propuestas esperan tu respuesta`}</span>}
          <span className="coach-card-more">{pending > 0 ? 'Leer y responder' : 'Leer entero'} <Icon name="next" size={16} /></span>
        </button>
      </div>
      {open && <MondayPage report={report} onAnswer={onAnswer} onBack={() => setOpen(false)} />}
    </>
  );
}

function MondayPage({ report, onAnswer, onBack }) {
  useBack(true, onBack);
  return (
    <FullPage title="Informe del lunes" onBack={onBack}>
      <div className="coach-msg monday-report">
        <div className="coach-msg-title">{report.title}</div>
        <WeekBody week={report.week} text={report.body} />
      </div>
      {report.proposals.map(p => <Proposal key={p.ref} proposal={p} onAnswer={onAnswer} />)}
    </FullPage>
  );
}

const DONE = { deload: 'Hecho: 7 días de descarga', other: 'Hecho: tu rutina ya tiene el cambio' };

function Proposal({ proposal, onAnswer }) {
  const { status, kind, title, body } = proposal;
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState(false); // contestada, pero quiere cambiar la respuesta
  const answer = async (next) => {
    setBusy(true);
    try { await onAnswer(proposal, next); setChanging(false); } finally { setBusy(false); }
  };
  const done = status === 'applied';
  const open = !status || changing;
  return (
    <div className="coach-msg is-proposal">
      <div className="coach-msg-meta"><span className="coach-kind">Propuesta</span></div>
      <div className="coach-msg-title">{title}</div>
      <Body text={body} />
      <div className="coach-proposal">
        {status && (
          <div key={status} className={`coach-status coach-status-${done ? 'accepted' : 'rejected'}`}>
            <i><Icon name={done ? 'check' : 'close'} size={18} /></i>{done ? DONE[kind] ?? DONE.other : 'Rechazada'}
          </div>
        )}
        {/* Un cambio de la rutina ya hecho se toca en Rutinas; la descarga sí se puede parar aquí. */}
        {status && !changing && (!done || kind === 'deload') && <button className="coach-change" onClick={() => setChanging(true)}>Cambiar mi respuesta</button>}
        {open && (
          <div className="coach-actions">
            <button className="secondary-btn" disabled={busy} onClick={() => answer('rejected')}>Rechazar</button>
            <button className="primary-btn" disabled={busy} onClick={() => answer('applied')}>Aceptar</button>
          </div>
        )}
      </div>
    </div>
  );
}
