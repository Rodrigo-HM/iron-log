import { useState } from 'react';
import { DayList } from '../DayList';
import { Icon } from '../Icon';

/** El nombre del entreno, que antes de empezar despliega los días de la rutina para elegir otro. */
export function DayPicker({ days, dayIndex, nextDayIndex, sessions, onPick }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`session-title day-picker ${open ? 'open' : ''}`}>
      <button className="session-pick" aria-label={`${days[dayIndex].name}: cambiar de entreno`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{days[dayIndex].name}</span>
        <Icon name="open" size={18} />
      </button>
      {open && <DayList days={days} dayIndex={dayIndex} nextDayIndex={nextDayIndex} sessions={sessions} onPick={onPick} onClose={() => setOpen(false)} />}
    </div>
  );
}
