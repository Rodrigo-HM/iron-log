import { useMemo } from 'react';
import { routineTrends } from '../../domain/progress';

const STATUS = [['up', '↗ Avanzan'], ['same', '→ Igual'], ['down', '↘ Bajan']];

/** Cuántos ejercicios de la rutina avanzan, siguen igual o bajan. Cada número abre los suyos en Progreso. */
export function TrendCounts({ sessions, routine, bodyWeight, onOpen }) {
  const rows = useMemo(() => routineTrends(sessions, routine, { bodyWeight: parseFloat(bodyWeight) || 0 }), [sessions, routine, bodyWeight]);
  if (rows.every(r => r.status === 'new')) return null;
  return (
    <section>
      <div className="home-title"><h2>Cómo vas</h2><button onClick={() => onOpen('up')}>Ver todo</button></div>
      <div className="home-card home-trends">
        {STATUS.map(([key, label]) => (
          <button key={key} className={key} onClick={() => onOpen(key)}>
            <b>{rows.filter(r => r.status === key).length}</b> {label}
          </button>
        ))}
      </div>
    </section>
  );
}
