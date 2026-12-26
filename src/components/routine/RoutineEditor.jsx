import { useContext, useState } from 'react';
import { DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { cleanRoutine, dayMinutes, emptyDay, emptyExercise, replaceExercise, routineProblem, setsText, withExercises } from '../../domain/routine';
import { ownRoutines } from '../../domain/own';
import { useBack } from '../../hooks/useBack';
import { ask } from '../ask';
import { FullPage } from '../FullPage';
import { Icon } from '../Icon';
import { OwnExercises } from '../ownExercises';
import { DayChips } from './DayChips';
import { ExercisePicker } from './ExercisePicker';
import { ExerciseSheet } from './ExerciseSheet';
import { WeeklySets } from './WeeklySets';

function ExerciseRow({ id, ex, fresh, onOpen }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li ref={setNodeRef} className={isDragging ? 'dragging' : fresh ? 'fresh' : ''} style={{ transform: CSS.Transform.toString(transform), transition }}>
      <button className="drag-handle" {...attributes} {...listeners} aria-label={`Mover ${ex.name || 'sin nombre'}`}>☰</button>
      <button className="ex-row" onClick={onOpen}>
        <span><b>{ex.name || 'Sin nombre'}</b><small>{setsText(ex)}{ex.supersetNext ? ' · en superserie con el siguiente' : ''}</small></span>
        <Icon name="next" size={18} />
      </button>
    </li>
  );
}

/** Los ejercicios de un día: se ordenan por el asa y se tocan para cambiarlos. */
function DayExercises({ day, onChange, onRemoved }) {
  const [open, setOpen] = useState(null);   // ejercicio con su panel abierto
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(null); // el recién añadido, para señalarlo
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } })
  );
  const list = day.exercises;
  const update = (exercises) => onChange(withExercises(day, exercises));
  const move = ({ active, over }) => {
    setAdded(null);
    if (over && active.id !== over.id) update(arrayMove(list, active.id - 1, over.id - 1));
  };
  return (
    <>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={move}>
        <SortableContext items={list.map((_, i) => i + 1)} strategy={verticalListSortingStrategy}>
          <ul className="home-card ex-list">
            {list.map((ex, i) => <ExerciseRow key={i} id={i + 1} ex={ex} fresh={i === added} onOpen={() => setOpen(i)} />)}
            {!list.length && <li className="ex-none">Aún no hay ejercicios.</li>}
          </ul>
        </SortableContext>
      </DndContext>
      <button className="big-btn soft" onClick={() => setAdding(true)}>Añadir ejercicio</button>
      {adding && (
        <ExercisePicker title="Añadir ejercicio" onCancel={() => setAdding(false)}
          onSelect={picked => { setAdding(false); setAdded(list.length); update([...list, replaceExercise(emptyExercise(), picked)]); }} />
      )}
      {open !== null && list[open] && (
        <ExerciseSheet
          ex={list[open]}
          onChange={ex => update(list.map((e, i) => (i === open ? ex : e)))}
          onRemove={() => { setOpen(null); onRemoved(list[open], open); update(list.filter((_, i) => i !== open)); }}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

export function RoutineEditor({ routine, onSave, onCancel, saving, showToast }) {
  const [draft, setDraft] = useState(() => structuredClone(routine));
  const [selected, setSelected] = useState(0);
  const [{ days }] = ownRoutines([draft], useContext(OwnExercises).own); // si aquí mismo se cambia uno propio, ya sale cambiado
  const day = days[selected];
  const setDays = (next) => setDraft({ ...draft, days: next });
  const updateDay = (next) => setDays(days.map((d, i) => (i === selected ? next : d)));
  const undoRemove = (ex, i) => {
    const at = selected;
    showToast(`${ex.name || 'Ejercicio'}, fuera de ${day.name || 'este día'}`, {
      label: 'Deshacer',
      onClick: () => setDraft(d => ({ ...d, days: d.days.map((x, k) => (k === at ? withExercises(x, [...x.exercises.slice(0, i), ex, ...x.exercises.slice(i)]) : x)) })),
    });
  };
  const addDay = () => { setDays([...days, emptyDay()]); setSelected(days.length); };
  const removeDay = async () => {
    if (day.exercises.length && !await ask({ title: `¿Quitar ${day.name ? `«${day.name}»` : 'este día'}?`, text: 'Se quita de la rutina con sus ejercicios.', yes: 'Quitar' })) return;
    setDays(days.filter((_, i) => i !== selected));
    setSelected(Math.max(0, selected - 1));
  };

  const problem = routineProblem(draft);
  const cancel = async () => {
    if (JSON.stringify(draft) === JSON.stringify(routine) || await ask({ title: '¿Salir sin guardar?', text: 'Se pierde lo que has cambiado en esta rutina.', yes: 'Salir', no: 'Seguir editando' })) onCancel();
  };
  useBack(true, cancel);

  return (
    <FullPage
      title={routine.id ? 'Editar rutina' : 'Nueva rutina'} onBack={cancel}
      footer={(
        <>
          {problem && <p className="full-note">{problem}</p>}
          <button className="big-btn" onClick={() => onSave(cleanRoutine({ ...draft, days }))} disabled={!!problem || saving}>{saving ? 'Guardando…' : 'Guardar rutina'}</button>
        </>
      )}
    >
      <label className="name-field">
        <span>Nombre de la rutina</span>
        <input value={draft.name} placeholder="Ej: Torso y pierna" onChange={e => setDraft({ ...draft, name: e.target.value })} />
      </label>
      <DayChips days={days} selected={selected} onSelect={setSelected}>
        <button aria-label="Añadir un día" onClick={addDay}>+</button>
      </DayChips>
      <label className="name-field">
        <span>Nombre del día</span>
        <input value={day.name} placeholder="Ej: Torso A" onChange={e => updateDay({ ...day, name: e.target.value })} />
      </label>
      {day.exercises.length > 0 && <p className="day-note">{day.focus ? `${day.focus} · ` : ''}unos {dayMinutes(day)} min</p>}
      <DayExercises key={selected} day={day} onChange={updateDay} onRemoved={undoRemove} />
      <WeeklySets days={days} />
      {days.length > 1 && <button className="full-link danger" onClick={removeDay}>Quitar este día</button>}
    </FullPage>
  );
}
