import { useMemo, useState } from 'react';
import { muscleVolume } from '../../domain/volume';
import { Fold } from '../Fold';
import { SlidePill } from '../SlidePill';

const SHOWN = 6;
const dec = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
const Sets = ({ sets, plan }) => <><b>{dec(sets)}</b>{plan > 0 && ` de ${dec(plan)}`}</>;

/** Series por músculo: la media de las últimas semanas o la semana en curso, frente a la rutina entera. */
export function MuscleVolume({ sessions, routine, today }) {
  const volume = useMemo(() => muscleVolume(sessions, routine, today), [sessions, routine, today]);
  const [tab, setTab] = useState('usual');
  const [whole, setWhole] = useState(false);
  const [open, setOpen] = useState(null); // el músculo desplegado
  if (!volume) return null;

  const { week, usual, weeks } = volume;
  const rows = tab === 'usual' && usual ? usual : week;
  if (!rows.length) return null;
  const max = Math.max(...[...week, ...(usual ?? [])].flatMap(r => [r.sets, r.plan]));
  const width = (n) => ({ width: `${n / max * 100}%` });
  const tabs = [['usual', weeks === 1 ? 'Semana pasada' : `Media de ${weeks} semanas`], ['week', 'Esta semana']];

  return (
    <>
      <h2>Series por músculo</h2>
      <section className="volume">
        {usual && (
          <div className="seg" role="tablist">
            <SlidePill at={tab === 'usual' ? 0 : 1} of={2} />
            {tabs.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>
        )}
        {(whole ? rows : rows.slice(0, SHOWN)).map(r => (
          <div key={r.muscle}>
            <button className="volume-row" aria-expanded={open === r.muscle} onClick={() => setOpen(open === r.muscle ? null : r.muscle)}>
              <span>{r.muscle}</span>
              <span className="volume-track" aria-hidden="true">
                <i className="plan" style={width(r.plan)} />
                <span className="done" style={width(r.sets)}>
                  <i className="direct" style={{ flex: r.direct }} /><i className="helps" style={{ flex: r.help }} />
                </span>
              </span>
              <span><Sets {...r} /></span>
            </button>
            <Fold open={open === r.muscle}>
              <ul className="volume-from">
                {r.from.map(x => (
                  <li key={x.name}>
                    <i className={x.helps ? 'helps' : 'direct'} role="img" aria-label={x.helps ? 'Ayuda' : 'Directa'} />
                    <span>{x.name}</span><small><Sets {...x} /></small>
                  </li>
                ))}
              </ul>
            </Fold>
          </div>
        ))}
        {!whole && rows.length > SHOWN && <button className="progress-more" onClick={() => setWhole(true)}>Ver los {rows.length} músculos</button>}
        <div className="volume-key">
          <span><i className="direct" />Directas</span>
          <span><i className="helps" />Ayuda en otro ejercicio: cada serie cuenta media</span>
          {routine && <span><i className="plan" />Lo que suma tu rutina entera en una semana</span>}
        </div>
      </section>
    </>
  );
}
