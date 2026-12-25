import { useEffect, useState } from 'react';
import { setWeekSeen, weekSeen } from '../../adapters/preferences';
import { newDays, thisWeek, trainedDates } from '../../domain/week';
import { CountUp } from '../CountUp';
import { Icon } from '../Icon';

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}` : names[0]);

/** La semana en curso: qué se ha entrenado cada día y qué queda. Lo entrenado desde la última vez que se miró se marca delante de él. */
export function WeekCard({ sessions, routine, goal, today }) {
  const week = thisWeek(sessions, routine, { goal, today });
  const [seen] = useState(weekSeen);
  const just = newDays(week, seen);
  const whole = just.length > 0 && week.done >= week.goal;
  const trained = trainedDates(week).join();
  useEffect(() => { setWeekSeen(trained ? trained.split(',') : []); }, [trained]);
  return (
    <section className={`home-card home-week ${whole ? 'whole' : ''}`}>
      <div className="home-card-head"><h2>Tu semana</h2><span><b><CountUp from={week.done - just.length} value={week.done} format={n => String(Math.floor(n))} ms={300} wait={350} /></b> de {week.goal}</span></div>
      <div className="home-days">
        {week.days.map((d, i) => {
          const done = d.names.length > 0;
          return (
            <div key={d.date} className={`home-day ${done ? 'done' : ''} ${d.deload ? 'deload' : ''} ${d.today ? 'today' : ''} ${just.includes(d.date) ? 'just' : ''}`} style={{ '--i': i }}>
              <i>{LETTERS[i]}</i>
              <b>{done ? <Icon name="check" size={18} /> : d.number}</b>
              <small>{done ? d.names.join(', ') : d.today ? week.next : ''}</small>
            </div>
          );
        })}
      </div>
      <p className="home-left">
        {week.left.length ? <>{week.left.length > 1 ? 'Te quedan' : 'Te queda'} <b>{list(week.left)}</b></> : 'Objetivo de la semana cumplido'}
      </p>
    </section>
  );
}
