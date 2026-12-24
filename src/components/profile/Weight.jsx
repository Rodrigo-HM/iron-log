import { useState } from 'react';
import { currentWeight, logWeight, monthlyWeight } from '../../domain/profile';
import { fmtKg } from '../../domain/target';
import { Sheet } from '../Sheet';
import { Wheel, range } from '../Wheel';

const START = 75; // por dónde empieza la rueda si aún no hay peso
const one = (kg) => kg.toLocaleString('es-ES', { maximumFractionDigits: 1 });
const TOP = 30, BOTTOM = 140, LEFT = 22, RIGHT = 328;

function Chart({ months, goal }) {
  const all = [...months.map(m => m.kg), ...(goal ? [goal] : [])];
  const low = Math.min(...all), span = Math.max(2, Math.max(...all) - low);
  const x = (i) => (months.length === 1 ? 175 : LEFT + (i * (RIGHT - LEFT)) / (months.length - 1));
  const y = (kg) => BOTTOM - ((kg - low) / span) * (BOTTOM - TOP);
  // El número va del lado contrario al objetivo, para que la línea no lo tape.
  const goalBelow = goal && goal < months.reduce((t, m) => t + m.kg, 0) / months.length;
  return (
    <svg role="img" aria-label={`Peso medio de cada mes: ${months.map(m => `${m.label} ${one(m.kg)}`).join(', ')}`} viewBox="0 0 350 190" className="weight-chart">
      {goal > 0 && (
        <>
          <line x1="0" x2="350" y1={y(goal)} y2={y(goal)} stroke="#8a8a8a" strokeWidth="1.500" strokeDasharray="5 5" />
          <text x="0" y={y(goal) + (goalBelow ? 17 : -7)} className="dim">Objetivo {one(goal)} kg</text>
        </>
      )}
      <polyline points={months.map((m, i) => `${x(i)},${y(m.kg)}`).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {months.map((m, i) => (
        <g key={m.month} textAnchor="middle">
          <circle cx={x(i)} cy={y(m.kg)} r="5.500" fill="var(--accent)" stroke="var(--bg)" strokeWidth="2" />
          <text x={x(i)} y={y(m.kg) + (goalBelow ? -12 : 22)} className="strong">{one(m.kg)}</text>
          <text x={x(i)} y="184" className="dim">{m.label}</text>
        </g>
      ))}
    </svg>
  );
}

function LogSheet({ weights, now, today, onSave, onRemove, onClose }) {
  const [date, setDate] = useState(today);
  const [tenths, setTenths] = useState(Math.round(now * 10));
  const kg = Math.floor(tenths / 10), dec = tenths % 10;
  return (
    <Sheet title="Apuntar peso" onClose={onClose} onDone={() => { onSave(date || today, tenths / 10); onClose(); }}>
      <div className="wheel-pair">
        <Wheel label="Kilos" values={range(30, 250)} value={kg} onChange={v => setTenths(v * 10 + dec)} />
        <Wheel label="Decimales" values={range(0, 9)} value={dec} onChange={v => setTenths(kg * 10 + v)} format={v => `,${v}`} />
        <span>kg</span>
      </div>
      <label className="sheet-date">Día <input type="date" value={date} max={today} onChange={e => setDate(e.target.value)} /></label>
      {weights.some(w => w.date === date) && <button className="sheet-remove" onClick={() => { onRemove(date); onClose(); }}>Quitar el peso de ese día</button>}
    </Sheet>
  );
}

function ValueSheet({ title, sub, values, start, format, onSave, onClear, onClose }) {
  const [value, setValue] = useState(start);
  return (
    <Sheet title={title} sub={sub} onClose={onClose} onDone={() => { onSave(value); onClose(); }}>
      <Wheel label={title} values={values} value={value} onChange={setValue} format={format} />
      {onClear && <button className="sheet-remove" onClick={() => { onClear(); onClose(); }}>Quitar el objetivo</button>}
    </Sheet>
  );
}

/** Peso corporal: el de ahora, la media de cada mes, la altura y el objetivo. Todo se cambia al tocarlo. */
export function Weight({ settings, today, onChange }) {
  const [open, setOpen] = useState(null);
  const { weights = [], weightGoal = null } = settings.profile ?? {};
  const now = currentWeight(weights, settings.bodyWeight);
  const start = now.kg ?? START;
  const months = monthlyWeight(weights, today);
  const close = () => setOpen(null);
  const setProfile = (part, rest) => onChange({ ...settings, ...rest, profile: { ...settings.profile, ...part } });
  const setWeights = (list) => setProfile({ weights: list }, { bodyWeight: currentWeight(list, settings.bodyWeight).kg });
  const when = !now.date ? '' : now.date === today ? ' hoy' : ` el ${new Date(`${now.date}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;
  return (
    <section>
      <div className="profile-title"><h2>Tu peso</h2></div>
      <div className="weight-now">
        <button onClick={() => setOpen('log')}>{now.kg ? <><b>{one(now.kg)}</b> kg{when}</> : 'Sin apuntar'}</button>
        <button className="pill" onClick={() => setOpen('log')}>Apuntar peso</button>
      </div>
      {months.length > 0
        ? <button className="weight-plot" aria-label="Apuntar o corregir un peso" onClick={() => setOpen('log')}><Chart months={months} goal={weightGoal} /><small>Media de cada mes</small></button>
        : <p className="mark-empty weight-empty">Apunta tu peso de vez en cuando y aquí verás la media de cada mes.</p>}
      <div className="facts">
        <button onClick={() => setOpen('height')}><small>Altura</small> {settings.height ? `${settings.height} cm` : 'Poner'}</button>
        <button onClick={() => setOpen('goal')}><small>Objetivo de peso</small> {weightGoal ? `${fmtKg(weightGoal)} kg` : 'Poner'}</button>
      </div>

      {open === 'log' && (
        <LogSheet weights={weights} now={start} today={today} onClose={close}
          onSave={(date, kg) => setWeights(logWeight(weights, date, kg))}
          onRemove={date => setWeights(weights.filter(w => w.date !== date))} />
      )}
      {open === 'height' && (
        <ValueSheet title="Altura" values={range(120, 220)} start={settings.height || 170} format={v => `${v} cm`} onSave={height => onChange({ ...settings, height })} onClose={close} />
      )}
      {open === 'goal' && (
        <ValueSheet title="Objetivo de peso" sub="Lo pones tú; sale como línea en la gráfica" values={range(40, 200, 0.5)} start={weightGoal ?? Math.round(start * 2) / 2}
          format={v => `${fmtKg(v)} kg`} onSave={v => setProfile({ weightGoal: v })} onClear={weightGoal ? () => setProfile({ weightGoal: null }) : null} onClose={close} />
      )}
    </section>
  );
}
