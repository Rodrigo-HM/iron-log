import { useContext, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBack } from '../../hooks/useBack';
import { SHEET_OUT, useExit } from '../../hooks/useExit';
import { useSheet } from '../../hooks/useSheet';
import { plain, searchExercises, similarExercises } from '../../domain/exercise-library';
import { guideFor } from '../../domain/exercise-guide';
import { isFixed, shownOwn } from '../../domain/own';
import { ExerciseGuide } from '../ExerciseGuide';
import { Icon } from '../Icon';
import { OwnExercises } from '../ownExercises';
import { OwnExercise } from './OwnExercise';

const LOAD_LABEL = { bar: 'Barra', dumbbell: 'Mancuernas', machine: 'Máquina' };

const SIMILAR = 5;

/**
 * Hoja para elegir un ejercicio de la biblioteca, uno propio o crear otro. Con `like`, primero los parecidos a ese.
 * `suggested`: [{ label, items: [{ ex, last? }] }], lo único que se enseña hasta buscar o pedirlos todos.
 * `exclude`: nombres que no se ofrecen.
 */
export function ExercisePicker({ title, like, suggested = [], exclude = [], onSelect, onCancel }) {
  const [query, setQuery] = useState('');
  const [showing, setShowing] = useState(null);
  const [form, setForm] = useState(null); // { start, editing? }: creando o cambiando uno propio
  const mine = shownOwn(useContext(OwnExercises).own);
  const { panel, head } = useSheet(onCancel);
  const back = useRef(null);
  useExit(back, ...SHEET_OUT);
  useBack(true, onCancel);
  const [all, setAll] = useState(false);
  const groups = suggested.filter(g => g.items.length);
  const suggesting = groups.length > 0 && !all && !query.trim();
  const found = searchExercises(query, mine);
  const results = found.filter(e => !exclude.includes(e.name));
  const isNew = query.trim() && ![...found.map(e => e.name), ...exclude].some(n => plain(n) === plain(query));

  const of = (type) => results.filter(e => e.type === type && isFixed(e.name)).map(ex => ({ ex }));
  const sections = suggesting ? groups : [
    { label: 'Tuyos', items: results.filter(e => !isFixed(e.name)).map(ex => ({ ex })) },
    { label: 'Parecidos', items: query.trim() ? [] : similarExercises(like, [], mine).slice(0, SIMILAR).map(ex => ({ ex })) },
    { label: 'Básico', items: of('basic') },
    { label: 'Compuesto', items: of('compound') },
    { label: 'Aislamiento', items: of('iso') },
  ].filter(s => s.items.length);

  // Uno que ya ha hecho llega solo con el nombre y el tipo: si es propio, lo demás está en su lista.
  const select = (ex) => onSelect(mine.find(e => e.name === ex.name) ?? ex);
  const create = (
    <button className="picker-custom-btn" onClick={() => setForm({ start: { name: isNew ? query.trim() : '' } })}>
      <Icon name="plus" size={20} />{isNew ? `Crear «${query.trim()}»` : 'Crear un ejercicio'}
    </button>
  );

  return createPortal(
    <div className="picker-overlay" ref={back} onClick={onCancel}>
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
          {!suggesting && !query.trim() && create}
          {sections.map(({ label, items }) => (
            <div key={label}>
              <div className="picker-section-label">{label}</div>
              {items.map(({ ex, last }) => (
                <div key={ex.name} className="picker-row">
                  <button className="picker-item" onClick={() => select(ex)}>
                    <span className="picker-item-name">{ex.name}{last && <small className="picker-item-last">Última vez: {last}</small>}</span>
                    <span className="picker-item-meta">{LOAD_LABEL[ex.loadType]}</span>
                  </button>
                  {mine.includes(ex)
                    ? <button className="picker-info" aria-label={`Editar ${ex.name}`} onClick={() => setForm({ start: ex, editing: ex.name })}><Icon name="edit" size={20} /></button>
                    : <button className="picker-info" aria-label={`Cómo se hace ${ex.name}`} onClick={() => setShowing(ex)}><Icon name="info" size={20} /></button>}
                </div>
              ))}
            </div>
          ))}
          {suggesting && <button className="picker-custom-btn" onClick={() => setAll(true)}>Ver todos los ejercicios</button>}
          {(suggesting || isNew) && create}
        </div>
        {form && <OwnExercise {...form} onDone={ex => (form.editing ? setForm(null) : onSelect(ex))} onClose={() => setForm(null)} />}
        {showing && (
          <ExerciseGuide name={showing.name} guide={guideFor(showing.name)} done="Elegir"
            onDone={() => onSelect(showing)} onClose={() => setShowing(null)} />
        )}
      </div>
    </div>,
    document.body,
  );
}
