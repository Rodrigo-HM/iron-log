import { useState } from 'react';
import { guideFor } from '../../domain/exercise-guide';
import { dayMinutes, setsText } from '../../domain/routine';
import { useBack } from '../../hooks/useBack';
import { ExerciseGuide } from '../ExerciseGuide';
import { FullPage } from '../FullPage';
import { Icon } from '../Icon';
import { DayChips } from './DayChips';
import { WeeklySets } from './WeeklySets';

/** Una rutina por dentro: la del catálogo, la recomendada (`reasons`) o una guardada (`onDelete`). */
export function RoutineDetail({ routine, inUse, reasons, busy, hidden, onUse, onEdit, onDelete, onCatalog, onBack }) {
  const [selected, setSelected] = useState(0);
  const [guide, setGuide] = useState(null);
  useBack(true, onBack);
  const day = routine.days[selected];
  return (
    <FullPage
      title={routine.name} hidden={hidden} onBack={onBack}
      right={onDelete && <button className="round-btn clear" aria-label="Borrar rutina" onClick={onDelete}><Icon name="trash" /></button>}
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
      {reasons && <div className="home-card reasons">{reasons.map(r => <p key={r}>{r}</p>)}</div>}
      <DayChips days={routine.days} selected={selected} onSelect={setSelected} />
      <p className="day-note">{day.exercises.length} {day.exercises.length === 1 ? 'ejercicio' : 'ejercicios'} · unos {dayMinutes(day)} min</p>
      <ul className="home-card ex-list">
        {day.exercises.map((ex, i) => (
          <li key={i}>
            <button className="ex-row" onClick={() => setGuide(ex.name)} disabled={!guideFor(ex.name)} aria-label={`Cómo se hace ${ex.name}`}>
              <span><b>{ex.name}</b><small>{setsText(ex)}{ex.supersetNext ? ' · en superserie con el siguiente' : ''}</small></span>
              {guideFor(ex.name) && <Icon name="info" size={20} />}
            </button>
          </li>
        ))}
      </ul>
      <WeeklySets days={routine.days} />
      {guide && <ExerciseGuide name={guide} guide={guideFor(guide)} onClose={() => setGuide(null)} />}
    </FullPage>
  );
}
