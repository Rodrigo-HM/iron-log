import { useState } from 'react';
import { restOf, setCount, setScheme, swapExercise, topRestOf, withOption, withSetCount } from '../../domain/routine';
import { isFixed } from '../../domain/own';
import { EXERCISE_LIBRARY, mainMuscles, MUSCLES } from '../../domain/exercise-library';
import { groupOf } from '../../domain/week';
import { targetRpe } from '../../domain/effort';
import { Sheet } from '../Sheet';
import { Group, Row, SwitchRow } from '../settings/fields';
import { ExercisePicker } from './ExercisePicker';
import { EXERCISE_TYPES, LOAD_TYPES, OwnExercise } from './OwnExercise';
import { NumberField, OptionalNumberField, RangeField, RestField } from './fields';

const EFFORTS = { 8: 'Regular en todas', '8-9': 'De Regular a Justo', 9: 'Justo desde la segunda' };
/** El de la rutina en esas tres opciones: «9-10», de antes, es lo mismo que «9». */
const effortOf = (ex) => { const [lo, hi] = targetRpe(ex); return hi < 9 ? '8' : lo < 9 ? '8-9' : '9'; };
const INCREMENTS = { bar: '2,5', dumbbell: '2', machine: 'auto' };

function Select({ label, hint, value, options, onChange }) {
  return (
    <label className="line">
      <span className="line-label">{label}{hint && <small>{hint}</small>}</span>
      <select className="line-input" aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
        {Object.entries(options).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
      </select>
    </label>
  );
}

/** "Pecho, Hombro y Tríceps". */
const list = (names) => names.join(', ').replace(/, ([^,]*)$/, ' y $1');
/** Qué es: "Barra · Compuesto · Femoral, con ayuda de Glúteo". */
function whatIs(ex) {
  const def = EXERCISE_LIBRARY.find(e => e.name === ex.name) ?? ex;
  const main = list(mainMuscles(def)), help = list(def.muscles ?? []);
  return [LOAD_TYPES[ex.loadType], EXERCISE_TYPES[ex.type], main && `${main}${help && `, con ayuda de ${help}`}`].filter(Boolean).join(' · ');
}

/** Con qué se abre el formulario de uno propio. Si es de antes de poder crearlos, el músculo sale del nombre. */
const ownStart = ({ name, type, loadType, main, muscles }) => ({
  name, type, loadType, main: Array.isArray(main) ? main : MUSCLES.filter(m => m === groupOf(name).split(' ')[0]), muscles: muscles ?? [],
});

/** Lo que no se toca casi nunca. Con lo que tenga puesto, para verlo sin abrirlo. */
function moreHint(ex) {
  const on = [
    ex.supersetNext && 'superserie', ex.scheme === 'topback' && 'serie principal', ex.targetRpe && `esfuerzo: ${EFFORTS[effortOf(ex)].toLowerCase()}`,
    ex.increment && `salto de ${String(ex.increment).replace('.', ',')} kg`, ex.stack === 'lb' && 'pila en libras',
  ].filter(Boolean).join(' · ');
  return on ? on[0].toUpperCase() + on.slice(1) : `Superserie, ${ex.type === 'basic' ? 'serie principal, ' : ''}esfuerzo y salto de peso`;
}

/** Un ejercicio de la rutina. Nombre, material, tipo y músculos solo se cambian en uno propio. Qué cambia con cada opción lo decide src/domain/routine.js. */
export function ExerciseSheet({ ex, onChange, onRemove, onClose }) {
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [more, setMore] = useState(false);
  const topback = ex.type === 'basic' && ex.scheme === 'topback';
  const option = (key, value) => onChange(withOption(ex, key, value));
  const put = (key) => (value) => onChange({ ...ex, [key]: value });

  if (editing) return <OwnExercise start={ownStart(ex)} editing={ex.name} onDone={() => setEditing(false)} onClose={() => setEditing(false)} />;
  if (picking) {
    return (
      <ExercisePicker
        title={`En lugar de ${ex.name || 'este'}`} like={ex.name}
        onSelect={picked => { setPicking(false); onChange(swapExercise(ex, picked)); }}
        onCancel={() => setPicking(false)}
      />
    );
  }
  return (
    <Sheet title={ex.name || 'Sin nombre'} sub={whatIs(ex)} onClose={onClose}>
      {topback ? (
        <>
          <RangeField label="Reps de la principal" value={ex.topReps} onChange={put('topReps')} />
          <RestField label="Descanso tras la principal" value={topRestOf(ex)} onChange={put('restTopToBackoff')} />
          <NumberField label="Series back off" min={1} value={setCount(ex)} onChange={n => onChange(withSetCount(ex, n))} />
          <RangeField label="Reps back off" value={ex.backReps} onChange={put('backReps')} />
        </>
      ) : (
        <>
          <NumberField label="Series" min={1} value={setCount(ex)} onChange={n => onChange(withSetCount(ex, n))} />
          <RangeField label="Repeticiones" value={ex.reps} onChange={put('reps')} />
        </>
      )}
      <RestField label="Descanso" value={restOf(ex)} onChange={put('restBetweenSets')} />

      <Group>
        <button className="line" aria-expanded={more} onClick={() => setMore(!more)}>
          <span className="line-label">Más opciones<small>{moreHint(ex)}</small></span>
          <span className={`line-next ${more ? 'open' : ''}`}>›</span>
        </button>
        {more && (
          <>
            <SwitchRow label="Superserie con el siguiente" on={!!ex.supersetNext} onClick={() => option('supersetNext', !ex.supersetNext)} />
            {ex.type === 'basic' && (
              <SwitchRow label="Serie principal y back offs" hint="Una serie pesada primero y las demás con menos peso" on={topback} onClick={() => onChange(setScheme(ex, topback ? null : 'topback'))} />
            )}
            <Select
              label="Esfuerzo objetivo" hint="Lo que marca «Toca» en cada serie."
              value={ex.targetRpe ? effortOf(ex) : ''}
              options={{ '': `Auto: ${EFFORTS[effortOf({ ...ex, targetRpe: undefined })].toLowerCase()}`, ...EFFORTS }}
              onChange={v => option('targetRpe', v && v.split('-').map(Number))}
            />
            <label className="line">
              <span className="line-label">Salto de peso (kg)<small>Lo que sube cuando toca. Vacío: barra 2,5, mancuernas 2; máquina, el que más usas.</small></span>
              <OptionalNumberField label="Salto de peso (kg)" value={ex.increment} placeholder={INCREMENTS[ex.loadType]} onChange={v => option('increment', v)} />
            </label>
            {ex.loadType === 'machine' && (
              <SwitchRow label="Pila en libras" hint="De 5 en 5 lb: solo pesos que existen en la máquina" on={ex.stack === 'lb'} onClick={() => option('stack', ex.stack !== 'lb' && 'lb')} />
            )}
          </>
        )}
      </Group>
      <Group>
        {ex.name && !isFixed(ex.name) && <Row label="Editar ejercicio" hint="Es tuyo: nombre, material, músculos y tipo" onClick={() => setEditing(true)} />}
        <Row label="Cambiar por otro" hint="Con las mismas series y repeticiones" onClick={() => setPicking(true)} />
        <Row label="Quitar de la rutina" plain danger onClick={onRemove} />
      </Group>
    </Sheet>
  );
}
