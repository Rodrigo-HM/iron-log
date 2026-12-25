import { useState } from 'react';
import { saveRoutine, deleteRoutine, setActiveRoutine } from '../adapters/storage';
import { emptyRoutine, exampleRoutine } from '../domain/routine';
import { RoutineEditor } from '../components/routine/RoutineEditor';

export function RoutinesView({ routines, activeRoutineId, onRoutinesChange, showToast }) {
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async (draft) => {
    setSaving(true);
    try {
      const id = await saveRoutine(draft);
      if (!activeRoutineId) await setActiveRoutine(id); // la primera ya es la que usas
      setEditing(null);
      showToast('Rutina guardada ✓');
      onRoutinesChange();
    } catch (err) {
      showToast('Error al guardar: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleActivate = async (id) => {
    try {
      await setActiveRoutine(id);
      await onRoutinesChange();
      showToast('Rutina activa cambiada ✓');
    } catch (err) {
      showToast('Error: ' + err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('¿Eliminar esta rutina? No se puede deshacer.')) return;
    try {
      await deleteRoutine(id);
      await onRoutinesChange();
      showToast('Rutina eliminada');
    } catch (err) {
      showToast('Error: ' + err.message);
    }
  };

  const handleNewFromTemplate = () => setEditing(exampleRoutine());
  const handleNewBlank = () => setEditing(emptyRoutine());

  const handleUseExample = async () => {
    setSaving(true);
    try {
      const id = await saveRoutine(exampleRoutine('Rutina ejemplo PPL'));
      await setActiveRoutine(id);
      await onRoutinesChange();
      showToast('Rutina de ejemplo creada y activada ✓');
    } catch (err) {
      showToast('Error: ' + err.message);
    }
    setSaving(false);
  };

  if (editing !== null) {
    return (
      <RoutineEditor
        routine={editing}
        onSave={handleSave}
        onCancel={() => setEditing(null)}
        saving={saving}
      />
    );
  }

  return (
    <div className="page">
      <div className="section-label">Mis rutinas</div>

      {routines.length === 0 && (
        <div className="empty-state" style={{ marginBottom: 24 }}>
          <div className="empty-state-text">No tienes rutinas todavía.</div>
          <div style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 8, marginBottom: 16 }}>
            Puedes empezar con la rutina de ejemplo Push/Pull/Piernas o crear la tuya desde cero.
          </div>
          <button className="primary-btn" style={{ marginTop: 0 }} onClick={handleUseExample} disabled={saving}>
            Usar rutina de ejemplo
          </button>
        </div>
      )}

      {routines.map(r => (
        <div key={r.id} className={`routine-card ${r.id === activeRoutineId ? 'active' : ''}`}>
          <div className="routine-card-top">
            <div>
              <div className="routine-card-name">{r.name}</div>
              <div className="routine-card-days">{r.days.length} días · {r.days.map(d => d.name).join(' · ')}</div>
            </div>
            {r.id === activeRoutineId && (
              <span className="routine-active-badge">ACTIVA</span>
            )}
          </div>
          <div className="routine-card-actions">
            {r.id !== activeRoutineId && (
              <button className="secondary-btn" style={{ marginBottom: 0, flex: 1 }} onClick={() => handleActivate(r.id)}>
                Usar esta
              </button>
            )}
            <button className="secondary-btn" style={{ marginBottom: 0, flex: 1 }} onClick={() => setEditing({ ...r })}>
              Editar
            </button>
            <button className="secondary-btn danger-btn" style={{ marginBottom: 0, width: 40, flex: 'none', padding: '10px 0' }} onClick={() => handleDelete(r.id)}>
              ×
            </button>
          </div>
        </div>
      ))}

      <div className="section-label" style={{ marginTop: 24 }}>Crear rutina</div>
      <button className="secondary-btn" onClick={handleNewFromTemplate}>
        Crear desde plantilla PPL (editable)
      </button>
      <button className="secondary-btn" onClick={handleNewBlank}>
        Crear en blanco
      </button>
    </div>
  );
}
