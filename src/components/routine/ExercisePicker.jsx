import { useState } from 'react';
import { useBack } from '../../hooks/useBack';
import { useSheet } from '../../hooks/useSheet';
import { plain, searchExercises } from '../../domain/exercise-library';
import { guideFor } from '../../domain/exercise-guide';
import { ExerciseGuide } from '../ExerciseGuide';
import { Icon } from '../Icon';

const LOAD_LABEL = { bar: 'Barra', dumbbell: 'Mancuernas', machine: 'Máquina' };

/** Hoja para elegir un ejercicio de la biblioteca o añadir uno propio. */
export function ExercisePicker({ onSelect, onCancel }) {
  const [query, setQuery] = useState('');
  const [showing, setShowing] = useState(null);
  const { panel, head } = useSheet(onCancel);
  useBack(true, onCancel);
  const results = searchExercises(query);
  const isNew = query.trim() && !results.some(e => plain(e.name) === plain(query));

  const sections = [
    { key: 'basic', label: 'Básico' },
    { key: 'compound', label: 'Compuesto' },
    { key: 'iso', label: 'Aislamiento' }
  ];

  return (
    <div className="picker-overlay" onClick={onCancel}>
      <div className="picker-sheet" ref={panel} onClick={e => e.stopPropagation()}>
        <div className="sheet-head" {...head}><div className="sheet-grip" /></div>
        <div className="picker-header">
          <input
            className="picker-search"
            placeholder="Buscar ejercicio..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            autoFocus
          />
          <button className="picker-cancel" onClick={onCancel}>Cancelar</button>
        </div>
        <div className="picker-list">
          {sections.map(section => {
            const items = results.filter(e => e.type === section.key);
            if (items.length === 0) return null;
            return (
              <div key={section.key}>
                <div className="picker-section-label">{section.label}</div>
                {items.map(ex => (
                  <div key={ex.name} className="picker-row">
                    <button className="picker-item" onClick={() => onSelect(ex)}>
                      <span className="picker-item-name">{ex.name}</span>
                      <span className="picker-item-meta">{LOAD_LABEL[ex.loadType]}</span>
                    </button>
                    <button className="picker-info" aria-label={`Cómo se hace ${ex.name}`} onClick={() => setShowing(ex)}><Icon name="info" size={20} /></button>
                  </div>
                ))}
              </div>
            );
          })}
          {isNew && (
            <button className="picker-custom-btn" onClick={() => onSelect({ custom: true, name: query.trim() })}>
              + Añadir «{query.trim()}»
            </button>
          )}
        </div>
        {showing && (
          <ExerciseGuide name={showing.name} guide={guideFor(showing.name)} done="Elegir"
            onDone={() => onSelect(showing)} onClose={() => setShowing(null)} />
        )}
      </div>
    </div>
  );
}
