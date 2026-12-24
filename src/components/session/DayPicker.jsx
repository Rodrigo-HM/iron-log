import { useState } from 'react';
import { getLastWorkoutDate } from '../../domain/workouts';
import { Icon } from '../Icon';
import { Sheet } from '../Sheet';

const shortDate = (date) => new Date(`${date}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

/** El nombre del entreno, que antes de empezar se toca para elegir otro día de la rutina. */
export function DayPicker({ days, dayIndex, nextDayIndex, sessions, onPick }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const last = days.map((_, i) => getLastWorkoutDate(sessions, i));
  return (
    <>
      <button className="session-title session-pick" aria-label={`${days[dayIndex].name}: cambiar de entreno`} onClick={() => setOpen(true)}>
        <span>{days[dayIndex].name}</span>
        <Icon name="open" size={18} />
      </button>
      {open && (
        <Sheet title="¿Qué entrenas hoy?" onClose={close} done="Cerrar">
          <div className="set-group-box" role="radiogroup" aria-label="Entrenos de la rutina">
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
        </Sheet>
      )}
    </>
  );
}
