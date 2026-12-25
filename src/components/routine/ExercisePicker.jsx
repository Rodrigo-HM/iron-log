import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useBack } from '../../hooks/useBack';
import { useSheet } from '../../hooks/useSheet';
import { plain, searchExercises, similarExercises } from '../../domain/exercise-library';
import { guideFor } from '../../domain/exercise-guide';
import { ExerciseGuide } from '../ExerciseGuide';
import { Icon } from '../Icon';

const LOAD_LABEL = { bar: 'Barra', dumbbell: 'Mancuernas', machine: 'Máquina' };

const SIMILAR = 5;

/**
 * Hoja para elegir un ejercicio de la biblioteca o añadir uno propio. Con `like`, primero los parecidos a ese.
 * `suggested`: [{ label, items: [{ ex, last? }] }], lo único que se enseña hasta buscar o pedirlos todos.
 * `exclude`: nombres que no se ofrecen.
 */
export function ExercisePicker({ title, like, suggested = [], exclude = [], onSelect, onCancel }) {
  const [query, setQuery] = useState('');
  const [showing, setShowing] = useState(null);
  const { panel, head } = useSheet(onCancel);
  useBack(true, onCancel);
  const [all, setAll] = useState(false);
  const groups = suggested.filter(g => g.items.length);
  const suggesting = groups.length > 0 && !all && !query.trim();
  const found = searchExercises(query);
  const results = found.filter(e => !exclude.includes(e.name));
  const isNew = query.trim() && ![...found.map(e => e.name), ...exclude].some(n => plain(n) === plain(query));

  const of = (type) => results.filter(e => e.type === type).map(ex => ({ ex }));
  const sections = suggesting ? groups : [
    { label: 'Parecidos', items: query.trim() ? [] : similarExercises(like).slice(0, SIMILAR).map(ex => ({ ex })) },
    { label: 'Básico', items: of('basic') },
    { label: 'Compuesto', items: of('compound') },
    { label: 'Aislamiento', items: of('iso') },
  ].filter(s => s.items.length);

  return createPortal(
    <div className="picker-overlay" onClick={onCancel}>
      <div className="picker-sheet" ref={panel} onClick={e => e.stopPropagation()}>
        <div className="sheet-head" {...head}>
          <div className="sheet-grip" />
          {title && <h2 className="sheet-title">{title}</h2>}
        </div>
        <div className="picker-header">
          <input
            className="picker-search"
            placeholder="Buscar ejercicio..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            autoFocus={!like && !groups.length}
          />
          <button className="picker-cancel" onClick={onCancel}>Cancelar</button>
        </div>
        <div className="picker-list">
          {sections.map(({ label, items }) => (
            <div key={label}>
              <div className="picker-section-label">{label}</div>
              {items.map(({ ex, last }) => (
                <div key={ex.name} className="picker-row">
                  <button className="picker-item" onClick={() => onSelect(ex)}>
                    <span className="picker-item-name">{ex.name}{last && <small className="picker-item-last">Última vez: {last}</small>}</span>
                    <span className="picker-item-meta">{LOAD_LABEL[ex.loadType]}</span>
                  </button>
                  <button className="picker-info" aria-label={`Cómo se hace ${ex.name}`} onClick={() => setShowing(ex)}><Icon name="info" size={20} /></button>
                </div>
              ))}
            </div>
          ))}
          {suggesting && <button className="picker-custom-btn" onClick={() => setAll(true)}>Ver todos los ejercicios</button>}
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
    </div>,
    document.body,
  );
}
