import { useState } from 'react';
import { currentWeight, logWeight, monthlyWeight } from '../../domain/profile';
import { fmtKg } from '../../domain/target';
import { Sheet } from '../Sheet';
import { Wheel, range } from '../Wheel';
import { WeightChart, one } from './WeightChart';

const START = 75; // por dónde empieza la rueda si aún no hay peso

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

/** Peso corporal: el de ahora, la media de cada mes, la altura y el objetivo. El peso solo se apunta con su botón. */
export function Weight({ settings, today, onChange }) {
  const [open, setOpen] = useState(null);
  const { weights = [], weightGoal = null } = settings.profile ?? {};
  const now = currentWeight(weights, settings.bodyWeight);
  const start = now.kg ?? START;
  const months = monthlyWeight(weights);
  const close = () => setOpen(null);
  const setProfile = (part, rest) => onChange({ ...settings, ...rest, profile: { ...settings.profile, ...part } });
  const setWeights = (list) => setProfile({ weights: list }, { bodyWeight: currentWeight(list, settings.bodyWeight).kg });
  const when = !now.date ? '' : now.date === today ? ' hoy' : ` el ${new Date(`${now.date}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;
  return (
    <section>
      <div className="profile-title"><h2>Tu peso</h2></div>
      <div className="weight-now">
        <p>{now.kg ? <><b>{one(now.kg)}</b> kg{when}</> : 'Sin apuntar'}</p>
        <button className="pill" onClick={() => setOpen('log')}>Apuntar peso</button>
      </div>
      {months.length > 0
        ? <WeightChart months={months} goal={weightGoal} />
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
