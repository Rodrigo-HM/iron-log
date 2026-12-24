import { useMemo, useState } from 'react';
import { joinRenamed, routineTrends, trendsBy } from '../../domain/progress';
import { TREND, TrendRow, TrendTabs } from '../Trends';

const SHOWN = 3;

/** Los primeros ejercicios que avanzan, siguen igual o bajan. `onOpen` lleva a Progreso: con esa lista o con un ejercicio. */
export function TrendsCard({ sessions, routine, bodyWeight, onOpen }) {
  const [status, setStatus] = useState('up');
  const rows = useMemo(
    () => routineTrends(joinRenamed(sessions, routine), routine, { bodyWeight: parseFloat(bodyWeight) || 0 }),
    [sessions, routine, bodyWeight],
  );
  if (rows.every(r => r.status === 'new')) return null;
  const first = trendsBy(rows, status).slice(0, SHOWN);
  return (
    <section>
      <div className="home-title"><h2>Cómo vas</h2><button onClick={() => onOpen({ status })}>Ver todo</button></div>
      <div className="home-card home-trends">
        <TrendTabs rows={rows} status={status} onStatus={setStatus} />
        {first.map(r => <TrendRow key={`${r.dayIndex}-${r.name}`} row={r} onClick={() => onOpen({ status, exercise: { name: r.name, dayIndex: r.dayIndex } })} />)}
        {!first.length && <p>{TREND[status].empty}</p>}
      </div>
    </section>
  );
}
