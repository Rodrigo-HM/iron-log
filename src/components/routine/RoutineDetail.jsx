import { useState } from 'react';
import { useBack } from '../../hooks/useBack';
import { FullPage } from '../FullPage';
import { Icon } from '../Icon';
import { ExitQuiz } from './Quiz';
import { RoutineDays } from './RoutineDays';
import { WeekStrip } from './WeekStrip';
import { ShareRoutine } from './ShareRoutine';

/** Una rutina por dentro: la del catálogo, la recomendada (`reasons`, con `onExit` para salir del cuestionario) o una guardada (`onDelete`), que se puede compartir. */
export function RoutineDetail({ routine, inUse, reasons, busy, hidden, onUse, onEdit, onDelete, onCatalog, onBack, onExit, showToast }) {
  const [sharing, setSharing] = useState(false);
  useBack(true, onBack);
  return (
    <FullPage
      title={routine.name} hidden={hidden} onBack={onBack}
      right={onExit ? <ExitQuiz onClick={onExit} /> : onDelete && (
        <>
          <button className="round-btn clear" aria-label="Compartir rutina" onClick={() => setSharing(true)}><Icon name="share" /></button>
          <button className="round-btn clear" aria-label="Borrar rutina" onClick={onDelete}><Icon name="trash" /></button>
        </>
      )}
      footer={(
        <>
          {onCatalog && <button className="full-link" onClick={onCatalog}>Ver el catálogo</button>}
          <div className="full-buttons">
            <button className={inUse ? 'big-btn' : 'big-btn soft'} onClick={onEdit}>Editar</button>
            {!inUse && <button className="big-btn" onClick={onUse} disabled={busy}>Usar esta</button>}
          </div>
        </>
      )}
    >
      {inUse && <p className="in-use">En uso</p>}
      {reasons && (
        <div className="home-card reasons">
          {reasons.map(r => <p key={r}>{r}</p>)}
          <WeekStrip days={routine.days} />
          <small>Un reparto posible. Los días los eliges tú.</small>
        </div>
      )}
      <RoutineDays days={routine.days} made={!!reasons} />
      {sharing && <ShareRoutine routine={routine} showToast={showToast} onClose={() => setSharing(false)} />}
    </FullPage>
  );
}
