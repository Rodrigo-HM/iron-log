import { useState } from 'react';
import { replaceExercise, setCount, setScheme, setType, withOption, withSetCount } from '../../domain/routine';
import { ExercisePicker } from './ExercisePicker';
import { NumberField, OptionalNumberField, RangeField } from './fields';

const LOAD_TYPES = [
  { value: 'bar', label: 'Barra' },
  { value: 'dumbbell', label: 'Mancuernas' },
  { value: 'machine', label: 'Máquina' }
];

const EXERCISE_TYPES = [
  { value: 'basic', label: 'Básico' },
  { value: 'compound', label: 'Compuesto' },
  { value: 'iso', label: 'Aislamiento' }
];

export const ICON_BTN = { width: 32, height: 32, flexShrink: 0, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1, padding: 0, marginTop: 0 };

/** Un ejercicio de la rutina. Qué cambia con cada opción lo decide src/domain/routine.js. */
export function ExerciseEditor({ ex, onChange, onRemove }) {
  const [showPicker, setShowPicker] = useState(false);
  const isBasic = ex.type === 'basic';
  const topback = isBasic && ex.scheme === 'topback';
  const option = (key, value) => onChange(withOption(ex, key, value));

  return (
    <div className="routine-exercise-row">
      {showPicker && (
        <ExercisePicker
          onSelect={picked => { setShowPicker(false); onChange(replaceExercise(ex, picked)); }}
          onCancel={() => setShowPicker(false)}
        />
      )}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
        <button
          className="remove-set-btn"
          style={{ ...ICON_BTN, fontSize: 20 }}
          title="Elegir de la biblioteca"
          onClick={() => setShowPicker(true)}
        >▾</button>
        <input
          className="setting-input"
          style={{ flex: 1, minWidth: 0, width: 'auto', textAlign: 'left', padding: '8px 10px' }}
          placeholder="Nombre del ejercicio"
          value={ex.name}
          onChange={e => onChange({ ...ex, name: e.target.value })}
          onFocus={() => { if (!ex.name) setShowPicker(true); }}
        />
        <button className="remove-set-btn" style={ICON_BTN} onClick={onRemove}>×</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
        <div>
          <div className="routine-field-label">Tipo</div>
          <select
            className="setting-select"
            style={{ width: '100%', fontSize: 12 }}
            value={ex.type}
            onChange={e => onChange(setType(ex, e.target.value))}
          >
            {EXERCISE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <div className="routine-field-label">Carga</div>
          <select
            className="setting-select"
            style={{ width: '100%', fontSize: 12 }}
            value={ex.loadType}
            onChange={e => onChange({ ...ex, loadType: e.target.value })}
          >
            {LOAD_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <div className="routine-field-label">{topback ? 'Series back off' : 'Series'}</div>
          <NumberField value={setCount(ex)} min={1} onChange={n => onChange(withSetCount(ex, n))} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 6, alignItems: 'end' }}>
        <div>
          <div className="routine-field-label">Salto de peso (kg)</div>
          <OptionalNumberField
            value={ex.increment}
            placeholder={ex.loadType === 'dumbbell' ? '2' : ex.loadType === 'machine' ? 'auto' : '2,5'}
            onChange={v => option('increment', v)}
          />
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-faint)', paddingBottom: 6 }}>
          Lo que sube el peso cuando toca. Vacío: barra 2,5, mancuernas 2; máquina, el salto que más usas.
        </div>
      </div>
      {ex.loadType === 'machine' && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, fontSize: 13, color: 'var(--text-dim)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={ex.stack === 'lb'}
            onChange={e => option('stack', e.target.checked && 'lb')}
          />
          Pila en libras (de 5 en 5 lb): la app propone solo pesos que existen en la máquina
        </label>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 6, alignItems: 'end' }}>
        <div>
          <div className="routine-field-label">Esfuerzo objetivo</div>
          <select
            className="setting-input"
            style={{ width: '100%' }}
            value={Array.isArray(ex.targetRpe) ? ex.targetRpe.join('-') : ''}
            onChange={e => option('targetRpe', e.target.value && e.target.value.split('-').map(Number))}
          >
            <option value="">Auto ({ex.type === 'iso' ? '@9-10' : '@8-9'})</option>
            <option value="8">@8</option>
            <option value="8-9">@8-9</option>
            <option value="9">@9</option>
            <option value="9-10">@9-10</option>
          </select>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-faint)', paddingBottom: 6 }}>
          El del programa. Con @8-9, ninguna serie «Al límite»; con @9 o más, «Al límite» vale en la última.
        </div>
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 13, color: 'var(--text-dim)', cursor: 'pointer' }}>
        <input
          type="checkbox"
          checked={!!ex.supersetNext}
          onChange={e => onChange({ ...ex, supersetNext: e.target.checked })}
        />
        Superserie con el siguiente ejercicio
      </label>

      {isBasic && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 13, color: 'var(--text-dim)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={ex.scheme === 'topback'}
            onChange={e => onChange(setScheme(ex, e.target.checked ? 'topback' : null))}
          />
          Top set + back offs
        </label>
      )}

      {topback ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 6 }}>
            <div>
              <div className="routine-field-label">Top set reps</div>
              <RangeField
                value={ex.topReps}
                onChange={v => onChange({ ...ex, topReps: v })}
              />
            </div>
            <div>
              <div className="routine-field-label">Back off reps</div>
              <RangeField
                value={ex.backReps}
                onChange={v => onChange({ ...ex, backReps: v })}
              />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 6 }}>
            <div>
              <div className="routine-field-label">Descanso top→back (seg)</div>
              <NumberField
                value={ex.restTopToBackoff ?? 240}
                min={30}
                step={15}
                onChange={v => onChange({ ...ex, restTopToBackoff: v })}
              />
            </div>
            <div>
              <div className="routine-field-label">Descanso entre series (seg)</div>
              <NumberField
                value={ex.restBetweenSets ?? 150}
                min={30}
                step={15}
                onChange={v => onChange({ ...ex, restBetweenSets: v })}
              />
            </div>
          </div>
        </>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 6 }}>
          <div>
            <div className="routine-field-label">Reps</div>
            <RangeField
              value={ex.reps}
              onChange={v => onChange({ ...ex, reps: v })}
            />
          </div>
          <div>
            <div className="routine-field-label">Descanso (seg)</div>
            <NumberField
              value={ex.restBetweenSets ?? (ex.type === 'iso' ? 120 : 150)}
              min={30}
              step={15}
              onChange={v => onChange({ ...ex, restBetweenSets: v })}
            />
          </div>
        </div>
      )}
    </div>
  );
}
