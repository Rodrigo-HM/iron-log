import { useState } from 'react';
import { currentWeight, monthlyWeight } from '../../domain/profile';
import { CountUp } from '../CountUp';
import { LogWeight } from '../profile/LogWeight';
import { one } from '../profile/WeightChart';

const MONTHS = 4; // los que caben al lado del número
const W = 150, H = 56;

function MonthLine({ months }) {
  const kgs = months.map(m => m.kg).filter(kg => kg !== null);
  const high = Math.max(...kgs), span = Math.max(2, high - Math.min(...kgs));
  const x = (i) => 14 + (i * (W - 28)) / (months.length - 1);
  const known = months.map((m, i) => ({ ...m, x: x(i), y: 8 + ((high - m.kg) / span) * 24 })).filter(m => m.kg !== null);
  return (
    <svg className="home-months" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
      <polyline points={known.map(m => `${m.x},${m.y}`).join(' ')} />
      {known.map((m, i) => <circle key={m.month} cx={m.x} cy={m.y} r={i === known.length - 1 ? 4.5 : 3} className={i === known.length - 1 ? 'now' : ''} />)}
      {months.map((m, i) => <text key={m.month} x={x(i)} y={H - 3}>{m.label.slice(0, 3)}</text>)}
    </svg>
  );
}

/** El peso de ahora y la media de los últimos meses. Se apunta aquí mismo; tocarlo abre Perfil. */
export function WeightCard({ settings, today, onChange, onOpen }) {
  const [logging, setLogging] = useState(false);
  const weights = settings.profile?.weights ?? [];
  const { kg, date } = currentWeight(weights, settings.bodyWeight);
  const months = monthlyWeight(weights).slice(-MONTHS);
  const when = date === today ? 'Hoy' : date && new Date(`${date}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  return (
    <section>
      <div className="home-title"><h2>Tu peso</h2></div>
      <div className="home-card home-weight">
        <button className="home-weight-now" aria-label="Ver tu peso en Perfil" onClick={onOpen}>
          <span>{kg ? <><b><CountUp value={Number(kg)} format={one} /></b> kg</> : 'Sin apuntar'}{when && <small>{when}</small>}</span>
          {months.length > 1 && <MonthLine months={months} />}
        </button>
        <button className="home-plus" aria-label="Apuntar peso" onClick={() => setLogging(true)}>+</button>
      </div>
      {logging && <LogWeight settings={settings} today={today} onChange={onChange} onClose={() => setLogging(false)} />}
    </section>
  );
}
