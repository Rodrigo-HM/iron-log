import { weekSpread } from '../../domain/plans';

const DAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const PART = { upper: 'parte de arriba', lower: 'pierna', both: 'todo el cuerpo' };

/** Cómo podría quedar la semana: en cada día, la mitad de arriba, la de abajo o las dos. */
export function WeekStrip({ days }) {
  const spread = weekSpread(days);
  return (
    <span className="week-strip" role="img" aria-label={spread.map((p, i) => p && `${DAYS[i]}: ${PART[p]}`).filter(Boolean).join(', ')}>
      {spread.map((part, i) => <span key={i} className={part ? `on ${part}` : ''} style={{ '--i': i }}><i /><i /><small>{DAYS[i]}</small></span>)}
    </span>
  );
}
