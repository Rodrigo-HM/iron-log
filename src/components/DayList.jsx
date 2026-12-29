import { useEffect } from 'react';
import { FREE_DAY, dayOf, getLastWorkoutDate } from '../domain/workouts';
import { useBack } from '../hooks/useBack';
import { Icon } from './Icon';
import { Plate } from './Plate';

const shortDate = (date) => new Date(`${date}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

/** Los días de la rutina, cada uno con su disco (en color, el que toca), y, al final, el entreno libre, para elegir uno. `dayIndex`: el que está abierto, si hay. Tocar fuera, Escape o el atrás del móvil cierran. */
export function DayList({ days, dayIndex = null, nextDayIndex, sessions, onPick, onClose }) {
  useBack(true, onClose);
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <>
      <div className="day-back" onClick={onClose} />
      <div className="day-list" role="radiogroup" aria-label="¿Qué entrenas hoy?">
        <h2 aria-hidden="true">¿Qué entrenas hoy?</h2>
        {[...days.keys(), FREE_DAY].map(i => {
          const d = dayOf(days, i);
          const last = getLastWorkoutDate(sessions, i);
          return (
            <button key={i} className={`line ${i === nextDayIndex ? 'next' : ''}`} role="radio" aria-checked={i === dayIndex} onClick={() => { onClose(); onPick(i); }}>
              <span className={`day-disc ${i === FREE_DAY ? 'free' : ''}`} aria-hidden="true">{i === FREE_DAY ? <Icon name="plus" /> : <Plate name={d.name} dayIndex={i} />}</span>
              <span className="line-label">
                <b>{d.name}</b>{i === nextDayIndex && <em className="day-next">Te toca</em>}
                <small>{d.focus}</small>
              </span>
              {last && <span className="day-date">{shortDate(last)}</span>}
              {dayIndex !== null && <span className="day-on">{i === dayIndex && <Icon name="check" />}</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}
