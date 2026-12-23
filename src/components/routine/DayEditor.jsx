import { DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { emptyExercise, withExercises } from '../../domain/routine';
import { ExerciseEditor, ICON_BTN } from './ExerciseEditor';

function SortableExercise({ id, ex, onChange, onRemove }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };
  return (
    <div ref={setNodeRef} style={{ ...style, display: 'flex', alignItems: 'flex-start', gap: 6 }}>
      <button
        className="drag-handle"
        {...attributes}
        {...listeners}
      >☰</button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <ExerciseEditor ex={ex} onChange={onChange} onRemove={onRemove} />
      </div>
    </div>
  );
}

/** Un día de la rutina, con sus ejercicios ordenables. */
export function DayEditor({ day, dayIndex, onChange, onRemove, canRemove }) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } })
  );

  const update = (exercises) => onChange(withExercises(day, exercises));

  const updateExercise = (i, ex) => {
    const exercises = [...day.exercises];
    exercises[i] = ex;
    update(exercises);
  };

  const addExercise = () => update([...day.exercises, emptyExercise()]);

  const removeExercise = (i) => {
    const exercises = day.exercises.filter((_, idx) => idx !== i);
    update(exercises.length > 0 ? exercises : [emptyExercise()]);
  };

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    const oldIdx = day.exercises.findIndex((_, i) => `ex-${i}` === active.id);
    const newIdx = day.exercises.findIndex((_, i) => `ex-${i}` === over.id);
    update(arrayMove(day.exercises, oldIdx, newIdx));
  };

  return (
    <div className="routine-day-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <span className="routine-day-num">{dayIndex + 1}</span>
        <input
          className="setting-input"
          style={{ flex: 1, width: 'auto', textAlign: 'left', padding: '8px 10px', fontWeight: 700 }}
          placeholder="Nombre del día (ej: Push)"
          value={day.name}
          onChange={e => onChange({ ...day, name: e.target.value })}
        />
        {canRemove && (
          <button className="remove-set-btn" style={ICON_BTN} onClick={onRemove}>×</button>
        )}
      </div>
      {day.focus ? (
        <div style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 10, paddingLeft: 2 }}>
          {day.focus}
        </div>
      ) : null}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext
          items={day.exercises.map((_, i) => `ex-${i}`)}
          strategy={verticalListSortingStrategy}
        >
          {day.exercises.map((ex, i) => (
            <SortableExercise
              key={`ex-${i}`}
              id={`ex-${i}`}
              ex={ex}
              onChange={ex => updateExercise(i, ex)}
              onRemove={() => removeExercise(i)}
            />
          ))}
        </SortableContext>
      </DndContext>

      <button className="add-set-btn" style={{ marginTop: 6 }} onClick={addExercise}>
        + Ejercicio
      </button>
    </div>
  );
}
