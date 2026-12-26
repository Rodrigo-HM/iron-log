import { useEffect, useState } from 'react';
import { useBack } from '../hooks/useBack';
import { Icon } from './Icon';
import { CheckInForm } from './CheckInForm';
import { cleanCheckin } from '../domain/checkin';
import { loadDiaryTodos, removeDiaryTodo, saveDiary } from '../adapters/storage';

const MAX_DAYS = 14;

function fmtDate(iso) {
  const [, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}`;
}

/**
 * Diarios que se dejaron "para más tarde": una tarjeta en Inicio por cada
 * uno hasta responderlo (o descartarlo). Si se respondió desde otro sitio,
 * desaparece solo.
 */
export function DiaryTodoCard({ sessions, showToast, onSaved, coach = true }) {
  const [todos, setTodos] = useState(loadDiaryTodos);
  const [open, setOpen] = useState(null);
  const [values, setValues] = useState({});
  const [saving, setSaving] = useState(false);

  const close = () => { setOpen(null); setValues({}); };
  useBack(!!open, close);

  useEffect(() => {
    const now = Date.now();
    let changed = false;
    for (const t of loadDiaryTodos()) {
      const answered = (sessions ?? []).some(s => s.date === t.date && s.workoutId === t.workoutId && s.checkin);
      const old = now - new Date(t.date).getTime() > MAX_DAYS * 86400000;
      if (answered || old) { removeDiaryTodo(t.date, t.workoutId); changed = true; }
    }
    if (changed) setTodos(loadDiaryTodos());
  }, [sessions]);

  if (!todos.length) return null;

  const save = async () => {
    const answer = cleanCheckin(values);
    if (!answer || !open) return;
    setSaving(true);
    const inCloud = await saveDiary(open.date, open.workoutId, answer);
    setSaving(false);
    setTodos(loadDiaryTodos());
    close();
    showToast(inCloud ? 'Diario guardado ✓' : 'Diario guardado en el móvil; se subirá solo');
    onSaved?.();
  };

  const dismiss = (t) => {
    removeDiaryTodo(t.date, t.workoutId);
    setTodos(loadDiaryTodos());
  };

  return (
    <>
      {todos.map(t => (
        <div key={`${t.date}-${t.workoutId}`} className="diary-todo">
          <div className="diary-todo-text">
            <div className="diary-todo-title"><Icon name="edit" size={16} />Diario pendiente</div>
            <div className="diary-todo-sub">{t.dayName} · {fmtDate(t.date)}</div>
          </div>
          <button className="diary-todo-btn" onClick={() => setOpen(t)}>Responder</button>
          <button className="diary-todo-x" onClick={() => dismiss(t)} title="No lo voy a responder">×</button>
        </div>
      ))}
      {open && (
        <div className="deload-modal-overlay" onClick={close}>
          <div className="deload-modal session-summary" onClick={e => e.stopPropagation()}>
            <div className="deload-modal-title">{open.dayName} · {fmtDate(open.date)}</div>
            <CheckInForm values={values} onChange={setValues} mainExercise={open.mainExercise} showHunger={open.showHunger} coach={coach} />
            <div className="deload-modal-buttons">
              <button className="secondary-btn" onClick={close} disabled={saving}>Cancelar</button>
              <button className="primary-btn" onClick={save} disabled={!cleanCheckin(values) || saving}>
                {saving ? 'Guardando…' : 'Guardar diario'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
