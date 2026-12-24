import { useState } from 'react';
import { getLastWorkoutDate } from '../../domain/workouts';
import { useBack } from '../../hooks/useBack';
import { Icon } from '../Icon';

const shortDate = (date) => new Date(`${date}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

/** El nombre del entreno, que antes de empezar despliega los días de la rutina para elegir otro. */
export function DayPicker({ days, dayIndex, nextDayIndex, sessions, onPick }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  useBack(open, close);
  const last = days.map((_, i) => getLastWorkoutDate(sessions, i));
  return (
    <div className={`session-title day-picker ${open ? 'open' : ''}`} onKeyDown={e => { if (e.key === 'Escape') close(); }}>
      <button className="session-pick" aria-label={`${days[dayIndex].name}: cambiar de entreno`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{days[dayIndex].name}</span>
        <Icon name="open" size={18} />
      </button>
      {open && (
        <>
          <div className="day-back" onClick={close} />
          <div className="day-list" role="radiogroup" aria-label="Entrenos de la rutina">
            {days.map((d, i) => (
              <button key={i} className="line" role="radio" aria-checked={i === dayIndex} onClick={() => { close(); onPick(i); }}>
                <span className="line-label">
                  {d.name}{i === nextDayIndex && <em className="day-next">Te toca</em>}
                  <small>{d.focus}</small>
                </span>
                {last[i] && <span className="day-date">{shortDate(last[i])}</span>}
                <span className="day-on">{i === dayIndex && <Icon name="check" />}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
