import { useMemo, useRef, useState } from 'react';
import { sessionChanges } from '../../domain/progress';
import { fmtKg, workingSets } from '../../domain/target';
import { monthCalendar } from '../../domain/week';
import { Fold } from '../Fold';
import { Icon } from '../Icon';
import { OptionsSheet } from '../OptionsSheet';
import { TREND } from '../Trends';
import { dayDate, MONTHS } from './dates';

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MARKS = { up: 'Mejor que la última vez', same: 'Parecido', down: 'Peor' };

const SWIPE_PX = 50;

const move = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** Lo que se hizo en un entreno, con una flecha por ejercicio: de ahí sale el color del día. */
function Session({ session, name, sessions, bodyWeight, onCorrect }) {
  const changes = sessionChanges(session, sessions, { bodyWeight });
  return (
    <div className="month-session">
      <header>
        <b>{name} · {dayDate(session.date)}</b>
        {session.isDeload
          ? <span className="month-deload">Descarga</span>
          : <span>{Object.entries(TREND).map(([key, st]) => {
              const n = changes.filter(c => c.status === key).length;
              return n > 0 && <b key={key} className={`tone ${key}`}>{st.arrow} {n}</b>;
            })}</span>}
      </header>
      {session.exercises.map((ex, i) => {
        const { w, work } = workingSets(ex.sets);
        if (!work.length) return null;
        const { status } = changes[i];
        return (
          <div key={i} className="month-exercise">
            <i className={`tone ${status ?? ''}`}>{TREND[status]?.arrow}</i>
            <span>{ex.name}</span>
            <small>{fmtKg(w)} kg × {work.map(s => fmtKg(s.repsN)).join(', ')}</small>
            {ex.note && <p>{ex.note}</p>}
          </div>
        );
      })}
      <button className="month-correct" onClick={onCorrect}>Corregir este entreno</button>
    </div>
  );
}

/** El mes: qué se entrenó cada día, cómo fue (la raya) y cuántos entrenos lleva cada semana. */
export function MonthCard({ sessions, routine, goal, today, bodyWeight, month, onMonth, selected, onSelect, onCorrect, onAdd }) {
  const { weeks, trainings } = useMemo(
    () => monthCalendar(sessions, routine, { month, goal, today, bodyWeight }),
    [sessions, routine, month, goal, today, bodyWeight],
  );
  const days = weeks.flatMap(w => w.days);
  const open = days.find(d => d.date === selected);
  const [adding, setAdding] = useState(false); // eligiendo qué día de la rutina se hizo
  const canAdd = (d) => d.inMonth && d.date <= today && routine?.days.length > 0;
  const [way, setWay] = useState(''); // por dónde entra el mes
  const isLast = month >= today.slice(0, 7);
  const go = (n) => { if (n > 0 && isLast) return; setWay(n > 0 ? 'next' : 'prev'); onSelect(null); onMonth(move(month, n)); };
  // Arrastrar el mes hacia un lado, como las flechas
  const from = useRef(null);
  const touch = (e) => { const t = e.changedTouches[0]; return { x: t.clientX, y: t.clientY }; };
  const swipe = {
    onTouchStart: (e) => { from.current = touch(e); },
    onTouchEnd: (e) => {
      const a = from.current, b = touch(e);
      if (a && Math.abs(b.x - a.x) > SWIPE_PX && Math.abs(b.x - a.x) > 2 * Math.abs(b.y - a.y)) go(b.x < a.x ? 1 : -1);
      from.current = null;
    },
  };
  const [year, number] = month.split('-').map(Number);

  return (
    <section className="month">
      <div className="month-head">
        <h2>{MONTHS[number - 1]}{year !== Number(today.slice(0, 4)) && ` ${year}`} <small>{trainings} {trainings === 1 ? 'entreno' : 'entrenos'}</small></h2>
        <button aria-label="Mes anterior" onClick={() => go(-1)}><Icon name="back" /></button>
        <button aria-label="Mes siguiente" disabled={isLast} onClick={() => go(1)}><Icon name="next" /></button>
      </div>
      <div className="month-card">
        <div className="month-row month-letters">{LETTERS.map(l => <span key={l}>{l}</span>)}</div>
        <div key={month} className={`month-weeks ${way}`} {...swipe}>
        {weeks.map(({ days: week, done }) => (
          <div key={week[0].date} className="month-row">
            {week.map(d => {
              const cls = `month-day ${d.today ? 'today' : ''} ${d.inMonth ? '' : 'other'}`;
              const pick = () => onSelect(selected === d.date ? null : d.date);
              if (!d.names.length) {
                return canAdd(d)
                  ? <button key={d.date} className={cls} aria-expanded={selected === d.date} aria-label={`${dayDate(d.date)}: sin entreno`} onClick={pick}><b>{d.number}</b></button>
                  : <div key={d.date} className={cls}><b>{d.inMonth && d.number}</b></div>;
              }
              const how = d.deload ? 'descarga' : MARKS[d.verdict]?.toLowerCase();
              return (
                <button
                  key={d.date} className={`${cls} done`} aria-expanded={selected === d.date}
                  aria-label={`${dayDate(d.date)}: ${d.names.join(' y ')}${how ? `, ${how}` : ''}`}
                  onClick={pick}
                >
                  <b>{d.number}</b>
                  <small>{d.names.join(' + ')}</small>
                  <i className={`going ${d.deload ? 'deload' : d.verdict ?? ''}`} />
                </button>
              );
            })}
            <span className={`month-week ${done >= goal ? 'reached' : ''}`}>{done !== null && `${done}/${goal}`}</span>
          </div>
        ))}
        </div>
        <div className="month-legend">
          {Object.entries(MARKS).map(([key, text]) => <span key={key}><i className={`going ${key}`} />{text}</span>)}
          {days.some(d => d.deload) && <span><i className="going deload" />Descarga</span>}
        </div>
        <Fold open={!!open}>
          {open?.sessions.map((s, i) => <Session key={i} session={s} name={open.names[i]} sessions={sessions} bodyWeight={bodyWeight} onCorrect={() => onCorrect(s, open.names[i])} />)}
          {open && !open.sessions.length && (
            <div className="month-session month-empty">
              <header><b>{dayDate(open.date)} · sin entreno</b></header>
              <button className="month-correct" onClick={() => setAdding(true)}>Apuntar un entreno de este día</button>
            </div>
          )}
        </Fold>
      </div>
      {adding && open && (
        <OptionsSheet
          title="¿Qué entreno hiciste?" onClose={() => setAdding(false)}
          options={routine.days.map((d, i) => ({ title: d.name, text: d.focus, onClick: () => { setAdding(false); onAdd(open.date, i); } }))}
        />
      )}
    </section>
  );
}
