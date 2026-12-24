import { useState } from 'react';
import { cleanRoutine, emptyDay, routineProblem } from '../../domain/routine';
import { useBack } from '../../hooks/useBack';
import { DayEditor } from './DayEditor';

export function RoutineEditor({ routine, onSave, onCancel, saving }) {
  const [draft, setDraft] = useState(() => JSON.parse(JSON.stringify(routine)));

  const updateDay = (i, day) => {
    const days = [...draft.days];
    days[i] = day;
    setDraft({ ...draft, days });
  };

  const addDay = () => setDraft({ ...draft, days: [...draft.days, emptyDay()] });

  const removeDay = (i) => {
    const days = draft.days.filter((_, idx) => idx !== i);
    setDraft({ ...draft, days: days.length > 0 ? days : [emptyDay()] });
  };

  const problem = routineProblem(draft);
  const cancel = () => {
    if (JSON.stringify(draft) === JSON.stringify(routine) || confirm('Hay cambios sin guardar. ¿Salir sin guardarlos?')) onCancel();
  };
  useBack(true, cancel);

  return (
    <div className="page">
      <div className="session-header">
        <button className="back-btn" onClick={cancel}>← Atrás</button>
        <div className="session-title">{routine.id ? 'Editar rutina' : 'Nueva rutina'}</div>
      </div>

      <div className="section-label">Nombre de la rutina</div>
      <input
        className="setting-input"
        style={{ width: '100%', textAlign: 'left', padding: '12px 14px', fontSize: 15, marginBottom: 20 }}
        placeholder="Ej: PPL Volumen 2026"
        value={draft.name}
        onChange={e => setDraft({ ...draft, name: e.target.value })}
      />

      <div className="section-label">Días</div>
      {draft.days.map((day, i) => (
        <DayEditor
          key={i}
          day={day}
          dayIndex={i}
          onChange={day => updateDay(i, day)}
          onRemove={() => removeDay(i)}
          canRemove={draft.days.length > 1}
        />
      ))}

      <button className="secondary-btn" style={{ marginTop: 4 }} onClick={addDay}>
        + Día
      </button>

      {problem && <div style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 16 }}>{problem}</div>}
      <button
        className="primary-btn"
        style={{ marginTop: problem ? 8 : 16 }}
        onClick={() => onSave(cleanRoutine(draft))}
        disabled={!!problem || saving}
      >
        {saving ? 'Guardando…' : 'Guardar rutina'}
      </button>
    </div>
  );
}
