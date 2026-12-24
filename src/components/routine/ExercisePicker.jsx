import { useState } from 'react';
import { searchExercises } from '../../domain/exercise-library';
import { useSheet } from '../../hooks/useSheet';

const LOAD_LABEL = { bar: 'Barra', dumbbell: 'Mancuernas', machine: 'Máquina' };

/** Hoja para elegir un ejercicio de la biblioteca o añadir uno propio. */
export function ExercisePicker({ onSelect, onCancel }) {
  const [query, setQuery] = useState('');
  const { panel, head } = useSheet(onCancel);
  const results = searchExercises(query);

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
                  <button key={ex.name} className="picker-item" onClick={() => onSelect(ex)}>
                    <span className="picker-item-name">{ex.name}</span>
                    <span className="picker-item-meta">{LOAD_LABEL[ex.loadType]}</span>
                  </button>
                ))}
              </div>
            );
          })}
          {results.length === 0 && query.trim() && (
            <button className="picker-custom-btn" onClick={() => onSelect({ custom: true, name: query.trim() })}>
              + Añadir «{query.trim()}»
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
