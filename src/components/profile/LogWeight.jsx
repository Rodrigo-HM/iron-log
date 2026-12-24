import { useState } from 'react';
import { currentWeight, logWeight, withWeights } from '../../domain/profile';
import { Sheet } from '../Sheet';
import { Wheel, range } from '../Wheel';

const START = 75; // por dónde empieza la rueda si aún no hay peso

/** Panel para apuntar el peso de un día (o quitarlo). */
export function LogWeight({ settings, today, onChange, onClose }) {
  const weights = settings.profile?.weights ?? [];
  const [date, setDate] = useState(today);
  const [tenths, setTenths] = useState(Math.round((currentWeight(weights, settings.bodyWeight).kg ?? START) * 10));
  const kg = Math.floor(tenths / 10), dec = tenths % 10;
  const save = (list) => { onChange(withWeights(settings, list)); onClose(); };
  return (
    <Sheet title="Apuntar peso" onClose={onClose} onDone={() => save(logWeight(weights, date || today, tenths / 10))}>
      <div className="wheel-pair">
        <Wheel label="Kilos" values={range(30, 250)} value={kg} onChange={v => setTenths(v * 10 + dec)} />
        <Wheel label="Decimales" values={range(0, 9)} value={dec} onChange={v => setTenths(kg * 10 + v)} format={v => `,${v}`} />
        <span>kg</span>
      </div>
      <label className="sheet-date">Día <input type="date" value={date} max={today} onChange={e => setDate(e.target.value)} /></label>
      {weights.some(w => w.date === date) && <button className="sheet-remove" onClick={() => save(weights.filter(w => w.date !== date))}>Quitar el peso de ese día</button>}
    </Sheet>
  );
}
