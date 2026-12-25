import { useContext, useState } from 'react';
import { MUSCLES } from '../../domain/exercise-library';
import { ownProblem, typeFor } from '../../domain/own';
import { ask } from '../ask';
import { OwnExercises } from '../ownExercises';
import { Sheet } from '../Sheet';
import { Group, Row } from '../settings/fields';

export const LOAD_TYPES = { bar: 'Barra', dumbbell: 'Mancuernas', machine: 'Máquina o polea' };
export const EXERCISE_TYPES = { basic: 'Básico', compound: 'Compuesto', iso: 'Aislamiento' };
const names = Object.entries;
const toggle = (list, x) => (list.includes(x) ? list.filter(y => y !== x) : [...list, x]);

function Tiles({ label, hint, options, on, onPick }) {
  return (
    <section className="own-field" role="group" aria-label={label}>
      <h3>{label}{hint && <small>{hint}</small>}</h3>
      <div className="tiles three">
        {options.map(([id, text]) => <button key={id} className={`tile ${on(id) ? 'on' : ''}`} aria-pressed={on(id)} onClick={() => onPick(id)}>{text}</button>)}
      </div>
    </section>
  );
}

/**
 * Crear un ejercicio que no está en la lista, o cambiar uno propio (`editing`: cómo se llama ahora).
 * `start`: con qué se abre. `onDone` recibe el ejercicio ya creado o cambiado.
 */
export function OwnExercise({ start, editing = null, onDone, onClose }) {
  const { own, onSave } = useContext(OwnExercises);
  const [ex, setEx] = useState({ name: '', loadType: null, main: [], muscles: [], type: null, ...start });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (part) => setEx({ ...ex, ...part });
  const type = ex.type ?? typeFor(ex.main, ex.muscles);
  const problem = ownProblem(ex, own, editing);
  const listed = editing && own.some(e => e.name === editing && !e.off);

  const save = async () => {
    setTried(true);
    if (problem || busy) return;
    const made = { ...ex, name: ex.name.trim(), type };
    // Crear no espera: en el gimnasio puede no haber cobertura, y el entreno sigue.
    if (!editing) { onSave(made); onDone(made); return; }
    setBusy(true);
    const ok = await onSave(made, editing);
    setBusy(false);
    if (ok) onDone(made);
  };
  const remove = async () => {
    if (await ask({ title: `¿Quitar «${editing}» de tus ejercicios?`, text: 'No volverá a salir al buscar. Tus entrenos y tus rutinas no cambian.', yes: 'Quitar' })
      && await onSave(ex, editing, { off: true })) onClose();
  };

  // Arriba, donde se ve aunque se haya bajado.
  const sub = tried && problem ? <span className="own-problem" role="alert">{problem}</span>
    : editing ? 'Cambia en todas tus rutinas, y tu historial sigue con él' : 'Para uno que no está en la lista';
  return (
    <Sheet title={editing ? 'Editar ejercicio' : 'Crear ejercicio'} sub={sub} done={editing ? 'Guardar' : 'Crear'} onDone={save} onClose={onClose}>
      <label className="name-field">
        <span>Nombre</span>
        <input aria-label="Nombre del ejercicio" value={ex.name} maxLength={80} placeholder="Ej: Press landmine" onChange={e => set({ name: e.target.value })} />
      </label>
      <Tiles label="Con qué se hace" hint="Con tu peso o con lastre, elige barra." options={names(LOAD_TYPES)} on={id => ex.loadType === id} onPick={loadType => set({ loadType })} />
      <Tiles label="Músculos principales" hint="Casi siempre es uno; puedes marcar varios. Cada serie les cuenta entera." options={MUSCLES.map(m => [m, m])} on={m => ex.main.includes(m)}
        onPick={m => set({ main: toggle(ex.main, m), muscles: ex.muscles.filter(x => x !== m) })} />
      <Tiles label="También ayudan" hint="Ninguno, uno o varios. Cada serie les cuenta media." options={MUSCLES.filter(m => !ex.main.includes(m)).map(m => [m, m])} on={m => ex.muscles.includes(m)}
        onPick={m => set({ muscles: toggle(ex.muscles, m) })} />
      <Tiles label="Tipo" hint="Compuesto mueve varias articulaciones, como un press; aislamiento, una, como un curl. Básico es un compuesto que puede llevar serie principal." options={names(EXERCISE_TYPES)} on={id => type === id} onPick={id => set({ type: id })} />
      {listed && <Group><Row plain danger label="Quitar de tus ejercicios" onClick={remove} /></Group>}
      <button className="full-link" onClick={onClose}>Cancelar</button>
    </Sheet>
  );
}
