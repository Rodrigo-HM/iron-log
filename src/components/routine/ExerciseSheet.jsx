import { useState } from 'react';
import { restOf, setCount, setScheme, setType, swapExercise, topRestOf, withOption, withSetCount } from '../../domain/routine';
import { Sheet } from '../Sheet';
import { Group, Row, SwitchRow } from '../settings/fields';
import { ExercisePicker } from './ExercisePicker';
import { NumberField, OptionalNumberField, RangeField, RestField } from './fields';

const LOAD_TYPES = { bar: 'Barra', dumbbell: 'Mancuernas', machine: 'Máquina' };
const EXERCISE_TYPES = { basic: 'Básico', compound: 'Compuesto', iso: 'Aislamiento' };
const EFFORTS = ['8', '8-9', '9', '9-10'];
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

/** Lo que no se toca casi nunca. Con lo que tenga puesto, para verlo sin abrirlo. */
function moreHint(ex) {
  const on = [
    ex.supersetNext && 'superserie', ex.scheme === 'topback' && 'serie principal', ex.targetRpe && `esfuerzo @${ex.targetRpe.join('-')}`,
    ex.increment && `salto de ${String(ex.increment).replace('.', ',')} kg`, ex.stack === 'lb' && 'pila en libras',
  ].filter(Boolean).join(' · ');
  return on ? on[0].toUpperCase() + on.slice(1) : 'Superserie, serie principal, esfuerzo, salto de peso, tipo y nombre';
}

/** Un ejercicio de la rutina. Qué cambia con cada opción lo decide src/domain/routine.js. */
export function ExerciseSheet({ ex, onChange, onRemove, onClose }) {
  const [picking, setPicking] = useState(false);
  const [more, setMore] = useState(false);
  const topback = ex.type === 'basic' && ex.scheme === 'topback';
  const option = (key, value) => onChange(withOption(ex, key, value));
  const put = (key) => (value) => onChange({ ...ex, [key]: value });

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
    <Sheet title={ex.name || 'Sin nombre'} onClose={onClose}>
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
              label="Esfuerzo objetivo" hint="Con @8-9, ninguna serie «Al límite»; con @9 o más, «Al límite» vale en la última."
              value={ex.targetRpe?.join('-') ?? ''}
              options={{ '': `Auto (${ex.type === 'iso' ? '@9-10' : '@8-9'})`, ...Object.fromEntries(EFFORTS.map(e => [e, `@${e}`])) }}
              onChange={v => option('targetRpe', v && v.split('-').map(Number))}
            />
            <label className="line">
              <span className="line-label">Salto de peso (kg)<small>Lo que sube cuando toca. Vacío: barra 2,5, mancuernas 2; máquina, el que más usas.</small></span>
              <OptionalNumberField label="Salto de peso (kg)" value={ex.increment} placeholder={INCREMENTS[ex.loadType]} onChange={v => option('increment', v)} />
            </label>
            {ex.loadType === 'machine' && (
              <SwitchRow label="Pila en libras" hint="De 5 en 5 lb: solo pesos que existen en la máquina" on={ex.stack === 'lb'} onClick={() => option('stack', ex.stack !== 'lb' && 'lb')} />
            )}
            <Select label="Tipo" value={ex.type} options={EXERCISE_TYPES} onChange={v => onChange(setType(ex, v))} />
            <Select label="Carga" value={ex.loadType} options={LOAD_TYPES} onChange={put('loadType')} />
            <label className="line">
              <span className="line-label">Nombre</span>
              <input className="line-input wide" aria-label="Nombre del ejercicio" value={ex.name} onChange={e => onChange({ ...ex, name: e.target.value })} />
            </label>
          </>
        )}
      </Group>
      <Group>
        <Row label="Cambiar por otro" hint="Con las mismas series y repeticiones" onClick={() => setPicking(true)} />
        <Row label="Quitar de la rutina" plain danger onClick={onRemove} />
      </Group>
    </Sheet>
  );
}
