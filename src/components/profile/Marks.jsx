import { useMemo, useState } from 'react';
import { markOptions, markView, suggestGoal } from '../../domain/marks';
import { loadPicture } from '../../domain/plates';
import { usesBodyweight } from '../../domain/progress';
import { EXERCISE_LIBRARY } from '../../domain/exercise-library';
import { fmtKg } from '../../domain/target';
import { Icon } from '../Icon';
import { Sheet } from '../Sheet';
import { Group } from '../settings/fields';
import { Wheel, range } from '../Wheel';
import { LoadPicture } from './LoadPicture';

const day = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
const setText = (m) => `${fmtKg(m.set.kg)} kg × ${m.set.reps}`;

function Picker({ options, marks, onSave, onClose }) {
  const [list, setList] = useState(marks);
  const toggle = (o) => setList(list.some(m => m.name === o.name)
    ? list.filter(m => m.name !== o.name)
    : [...list, { name: o.name, goal: suggestGoal(o.kg) }]);
  return (
    <Sheet title="Elige tus marcas" sub="Verás lo que levantarías a una repetición, calculado con tu mejor serie" onClose={onClose} onDone={() => { onSave(list); onClose(); }}>
      {[['Compuestos', true], ['Aislados', false]].map(([label, compound]) => {
        const group = options.filter(o => o.compound === compound);
        return group.length > 0 && (
          <Group key={label} title={label}>
            {group.map(o => {
              const on = list.some(m => m.name === o.name);
              return (
                <button key={o.name} className="line" role="checkbox" aria-checked={on} onClick={() => toggle(o)}>
                  <span className="line-label">{o.name}<small>{o.times} {o.times === 1 ? 'entreno' : 'entrenos'} · Mejor serie: {setText(o)}</small></span>
                  <span className={`dot-check ${on ? 'on' : ''}`}><Icon name="check" size={17} /></span>
                </button>
              );
            })}
          </Group>
        );
      })}
      {!options.length && <p className="line-note">Cuando guardes un entreno, aquí saldrán tus ejercicios.</p>}
    </Sheet>
  );
}

function Goal({ mark, best, picture, onSave, onRemove, onClose }) {
  const [goal, setGoal] = useState(mark.goal);
  const step = picture(goal).kind === 'dumbbell' ? 1 : 2.5;
  const { shown, share } = markView(best, goal);
  return (
    <Sheet title={mark.name} sub={`${setText(best)} el ${day(best.date)}`} onClose={onClose} onDone={() => { onSave(goal); onClose(); }}>
      <div className="goal-picture"><LoadPicture picture={picture(goal)} share={share} width={240} /></div>
      <p className="goal-now">A una repetición, unos <b>{fmtKg(shown)} kg</b>{usesBodyweight(mark.name) && ' de lastre'}</p>
      <p className="goal-label">Tu objetivo</p>
      <Wheel label="Tu objetivo" values={range(step, Math.max(100, Math.ceil(Math.max(mark.goal, best.kg) / 50) * 100), step)} value={goal} onChange={setGoal} format={v => `${fmtKg(v)} kg`} />
      <button className="sheet-remove" onClick={() => { onRemove(); onClose(); }}>Quitar de tus marcas</button>
    </Sheet>
  );
}

const FIRST = 5; // las que se ven sin tocar «Ver las …»

/** Tus marcas: lo que levantarías a una repetición frente al objetivo que pones tú. */
export function Marks({ sessions, routine, bodyWeight, marks, onChange }) {
  const [open, setOpen] = useState(null); // 'pick' o el nombre de una marca
  const [all, setAll] = useState(false);
  const options = useMemo(() => markOptions(sessions, routine, { bodyWeight }), [sessions, routine, bodyWeight]);
  const defs = [...(routine?.days ?? []).flatMap(d => d.exercises ?? []), ...EXERCISE_LIBRARY];
  const defOf = (name) => defs.find(e => e.name === name)
    ?? { name, loadType: /mancuerna/i.test(name) ? 'dumbbell' : /m[aá]quina|polea|jal[oó]n/i.test(name) ? 'machine' : 'bar' };
  const rows = marks.map(mark => ({ mark, best: options.find(o => o.name === mark.name) }));
  const editing = rows.find(r => r.mark.name === open && r.best);
  return (
    <section>
      <div className="profile-title">
        <h2>Tus marcas <small>a una repetición</small></h2>
        <button onClick={() => setOpen('pick')}>Elegir</button>
      </div>
      <div className="marks">
        {(all ? rows : rows.slice(0, FIRST)).map(({ mark, best }) => {
          if (!best) return <p key={mark.name} className="mark-empty"><b>{mark.name}</b> Aún no hay series de 12 reps o menos</p>;
          const { shown, share, done } = markView(best, mark.goal);
          return (
            <button key={mark.name} className="mark" onClick={() => setOpen(mark.name)}>
              <span className="mark-name">
                {mark.name}
                <span className="mark-kg">
                  <b>{usesBodyweight(mark.name) ? '+' : ''}{fmtKg(shown)}</b> {done ? <em>kg · conseguido</em> : `de ${fmtKg(mark.goal)} kg`}
                </span>
              </span>
              <LoadPicture picture={loadPicture(defOf(mark.name), shown, mark.goal)} share={share} width={132} />
            </button>
          );
        })}
        {rows.length > FIRST && <button className="marks-more" onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver las ${rows.length}`}</button>}
        {!marks.length && <p className="mark-empty">Elige los ejercicios que quieres seguir y ponles un objetivo.</p>}
      </div>

      {open === 'pick' && <Picker options={options} marks={marks} onSave={onChange} onClose={() => setOpen(null)} />}
      {editing && (
        <Goal
          mark={editing.mark} best={editing.best}
          picture={goal => loadPicture(defOf(open), markView(editing.best, goal).shown, goal)}
          onSave={goal => onChange(marks.map(m => (m.name === open ? { ...m, goal } : m)))}
          onRemove={() => onChange(marks.filter(m => m.name !== open))}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}
