import { useState, useEffect } from 'react';
import { Icon } from '../Icon';

// ─── NOTAS POR EJERCICIO ─────────────────────────────────────────────────
// Se guardan con la sesión (campo "note" del ejercicio), salen la próxima vez
// y le llegan al entrenador.

function fmtShortDate(iso) {
  const [, m, d] = (iso ?? '').split('-');
  return d && m ? `${Number(d)}/${Number(m)}` : '';
}

// Ajustes fijos de la máquina (asiento, agarre…). Se guardan con la sesión en la
// que se escriben (campo "setup") y salen siempre, a diferencia de la nota.
export function SetupLine({ value, onChange }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  if (!editing) {
    return (
      <button className={value ? 'setup-line' : 'note-add-btn'} onClick={() => setEditing(true)}>
        {value ? <><Icon name="gear" size={16} /><span><span className="setup-label">Ajustes:</span> {value}</span></> : <><Icon name="gear" size={16} />Añadir ajustes fijos (asiento, agarre…)</>}
      </button>
    );
  }
  const commit = () => {
    const t = draft.trim();
    if (t !== value) onChange(t);
    setEditing(false);
  };
  return (
    <input
      className="note-input setup-input"
      type="text"
      autoFocus
      placeholder="Asiento 3, pecho 2, agarre neutro…"
      value={draft}
      maxLength={120}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
    />
  );
}

export function PrevNote({ history, setup, onKeep }) {
  const today = new Date().toISOString().slice(0, 10);
  const prev = (history ?? []).find(h => h.note && h.date !== today);
  if (!prev || prev.note.trim() === setup) return null;
  return (
    <div className="prev-note">
      <span className="prev-note-label">Nota del {fmtShortDate(prev.date)}:</span> {prev.note}
      {!setup && prev.note.trim().length <= 120 && (
        <button className="prev-note-keep" onClick={() => onKeep(prev.note.trim())}>Dejar como ajuste fijo</button>
      )}
    </div>
  );
}

export function NoteField({ value, onChange, startOpen = false }) {
  const [open, setOpen] = useState(!!value || startOpen);
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); if (value) setOpen(true); }, [value]);
  if (!open) {
    return (
      <button className="note-add-btn" onClick={() => setOpen(true)}><Icon name="edit" size={16} />Añadir nota</button>
    );
  }
  const commit = () => {
    const t = draft.trim();
    if (t !== value) onChange(t);
    if (!t) setOpen(false);
  };
  return (
    <textarea
      className="note-input"
      rows={2}
      autoFocus={!value}
      placeholder="Ajustes de la máquina, molestias, cómo ha ido…"
      value={draft}
      maxLength={300}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
    />
  );
}
