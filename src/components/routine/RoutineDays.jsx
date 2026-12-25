import { useState } from 'react';
import { guideFor } from '../../domain/exercise-guide';
import { dayMinutes, setsText } from '../../domain/routine';
import { ExerciseGuide } from '../ExerciseGuide';
import { Icon } from '../Icon';
import { DayChips } from './DayChips';
import { WeeklySets } from './WeeklySets';

/** Los días de una rutina, para mirarlos: ejercicios con su ficha y series por músculo. `made`: recién hecha, se monta delante de ti hasta que toques un día. */
export function RoutineDays({ days, made = false }) {
  const [selected, setSelected] = useState(0);
  const [touched, setTouched] = useState(false);
  const [guide, setGuide] = useState(null);
  const day = days[selected];
  return (
    <div className={made && !touched ? 'made' : undefined}>
      <DayChips days={days} selected={selected} onSelect={i => { setTouched(true); setSelected(i); }} />
      <p className="day-note">{day.exercises.length} {day.exercises.length === 1 ? 'ejercicio' : 'ejercicios'} · unos {dayMinutes(day)} min</p>
      <ul className="home-card ex-list">
        {day.exercises.map((ex, i) => (
          <li key={i} style={{ '--i': i }}>
            <button className="ex-row" onClick={() => setGuide(ex.name)} disabled={!guideFor(ex.name)} aria-label={`Cómo se hace ${ex.name}`}>
              <span><b>{ex.name}</b><small>{setsText(ex)}{ex.supersetNext ? ' · en superserie con el siguiente' : ''}</small></span>
              {guideFor(ex.name) && <Icon name="info" size={20} />}
            </button>
          </li>
        ))}
      </ul>
      <WeeklySets days={days} />
      {guide && <ExerciseGuide name={guide} guide={guideFor(guide)} onClose={() => setGuide(null)} />}
    </div>
  );
}
