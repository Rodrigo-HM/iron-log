import { thisWeek } from '../../domain/week';
import { Icon } from '../Icon';

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}` : names[0]);

/** La semana en curso: qué se ha entrenado cada día y qué queda. */
export function WeekCard({ sessions, routine, goal, today }) {
  const week = thisWeek(sessions, routine, { goal, today });
  return (
    <section className="home-card home-week">
      <div className="home-card-head"><h2>Tu semana</h2><span><b>{week.done}</b> de {week.goal}</span></div>
      <div className="home-days">
        {week.days.map((d, i) => {
          const done = d.names.length > 0;
          return (
            <div key={d.date} className={`home-day ${done ? 'done' : ''} ${d.deload ? 'deload' : ''} ${d.today ? 'today' : ''}`}>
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
