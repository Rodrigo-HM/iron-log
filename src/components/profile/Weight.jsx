import { useState } from 'react';
import { currentWeight, monthlyWeight, weightChange } from '../../domain/profile';
import { fmtKg } from '../../domain/target';
import { CountUp } from '../CountUp';
import { Sheet } from '../Sheet';
import { Wheel, range } from '../Wheel';
import { LogWeight } from './LogWeight';
import { WeightChart, one } from './WeightChart';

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
  const months = monthlyWeight(weights);
  const { since, change, left } = weightChange(weights, weightGoal);
  const close = () => setOpen(null);
  const setProfile = (part) => onChange({ ...settings, profile: { ...settings.profile, ...part } });
  const day = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  const when = !now.date ? '' : now.date === today ? 'Hoy' : `El ${day(now.date)}`;
  return (
    <section>
      <div className="profile-title"><h2>Tu peso</h2></div>
      <div className="weight-card">
        <div className="weight-now">
          <p>{now.kg ? <><b><CountUp value={now.kg} format={one} /></b> kg{when && <small>{when}</small>}</> : 'Sin apuntar'}</p>
          <button className="pill" onClick={() => setOpen('log')}>Apuntar peso</button>
        </div>
        {months.length > 0
          ? <WeightChart months={months} goal={weightGoal} />
          : <p className="mark-empty weight-empty">Apunta tu peso de vez en cuando y aquí verás la media de cada mes.</p>}
        {(since || left !== null) && (
          <div className="weight-change">
            {since && <span><b>{change > 0 ? '+' : change < 0 ? '−' : ''}{one(Math.abs(change))} kg</b><small>desde el {day(since)}</small></span>}
            {left !== null && <span><b>{left ? `${one(left)} kg` : 'Conseguido'}</b><small>{left ? 'para tu objetivo' : 'tu objetivo'}</small></span>}
          </div>
        )}
      </div>
      <div className="facts">
        <button onClick={() => setOpen('height')}><small>Altura</small> {settings.height ? `${settings.height} cm` : 'Poner'}</button>
        <button onClick={() => setOpen('goal')}><small>Objetivo de peso</small> {weightGoal ? `${fmtKg(weightGoal)} kg` : 'Poner'}</button>
      </div>

      {open === 'log' && <LogWeight settings={settings} today={today} onChange={onChange} onClose={close} />}
      {open === 'height' && (
        <ValueSheet title="Altura" values={range(120, 220)} start={settings.height || 170} format={v => `${v} cm`} onSave={height => onChange({ ...settings, height })} onClose={close} />
      )}
      {open === 'goal' && (
        <ValueSheet title="Objetivo de peso" sub="Lo pones tú; sale como línea en la gráfica" values={range(40, 200, 0.5)} start={weightGoal ?? Math.round((now.kg ?? 75) * 2) / 2}
          format={v => `${fmtKg(v)} kg`} onSave={v => setProfile({ weightGoal: v })} onClear={weightGoal ? () => setProfile({ weightGoal: null }) : null} onClose={close} />
      )}
    </section>
  );
}
