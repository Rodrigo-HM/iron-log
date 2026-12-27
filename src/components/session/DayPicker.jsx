import { useState } from 'react';
import { dayOf } from '../../domain/workouts';
import { DayList } from '../DayList';
import { Icon } from '../Icon';

/** El nombre del entreno, que antes de empezar despliega los días de la rutina para elegir otro. */
export function DayPicker({ days, dayIndex, nextDayIndex, sessions, onPick }) {
  const [open, setOpen] = useState(false);
  const { name } = dayOf(days, dayIndex);
  return (
    <div className={`session-title day-picker ${open ? 'open' : ''}`}>
      <button className="session-pick" aria-label={`${name}: cambiar de entreno`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{name}</span>
        <Icon name="open" size={18} />
      </button>
      {open && <DayList days={days} dayIndex={dayIndex} nextDayIndex={nextDayIndex} sessions={sessions} onPick={onPick} onClose={() => setOpen(false)} />}
    </div>
  );
}
