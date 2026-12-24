import { useRef, useState } from 'react';
import { useBack } from '../../hooks/useBack';
import { Sheet } from '../Sheet';
import { Row } from './fields';
import { parseJefitCSV } from '../../domain/jefit-import';
import { importQuestion, readBackup } from '../../domain/backup';
import { addMissingSessions, exportAllData, importAllData } from '../../adapters/backup';
import { saveTextFile } from '../../adapters/saveFile';
import { clearAllSessions } from '../../adapters/storage';

function ConfirmModal({ message, onConfirm, onCancel }) {
  useBack(true, onCancel);
  return (
    <div className="deload-modal-overlay over-sheet" onClick={onCancel}>
      <div className="deload-modal" onClick={e => e.stopPropagation()}>
        <div className="deload-modal-text">{message}</div>
        <div className="deload-modal-buttons">
          <button className="secondary-btn" onClick={onCancel}>Cancelar</button>
          <button className="secondary-btn danger-btn" onClick={onConfirm}>Borrar</button>
        </div>
      </div>
    </div>
  );
}

function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('El archivo no es una copia de Iron Log'); }
  readBackup(data);
  return data;
}

export function DataSettings({ sessions, routines, activeRoutine, onDataChange, showToast }) {
  const fileRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [askReset, setAskReset] = useState(false);

  /** Guarda lo importado y vuelve a leerlo, también si se queda a medias. */
  const store = async (save) => {
    try {
      return await save();
    } catch (err) {
      console.error(err);
      throw new Error('No se ha podido terminar de importar. No has perdido nada: prueba otra vez con conexión');
    } finally {
      await Promise.resolve(onDataChange()).catch(() => {});
    }
  };

  const importFile = async (file) => {
    const text = await file.text();
    if (file.name.toLowerCase().endsWith('.csv')) {
      const parsed = parseJefitCSV(text, activeRoutine);
      const added = await store(() => addMissingSessions(parsed));
      showToast(`Importadas ${added} sesiones ✓`);
      return;
    }
    const data = parseBackup(text), backup = readBackup(data);
    if (!confirm(importQuestion(backup, { sessions: sessions.length, routines: routines.length }))) return;
    await store(() => importAllData(data));
    showToast(backup.merge ? 'Importado ✓' : 'Copia restaurada ✓');
  };

  const handleFile = async (e) => {
    const input = e.target, file = input.files[0];
    if (!file) return;
    setImporting(true);
    try {
      await importFile(file);
    } catch (err) {
      showToast(err.message);
    }
    setImporting(false);
    input.value = '';
  };

  const handleExport = async () => {
    try {
      const data = await exportAllData();
      await saveTextFile(`iron-log-${data.exportedAt.slice(0, 10)}.json`, JSON.stringify(data, null, 2));
      showToast('Copia guardada en Descargas ✓');
    } catch (err) {
      showToast(`No se ha podido exportar: ${err?.message ?? 'sin conexión'}`);
    }
  };

  const handleReset = async () => {
    setAskReset(false);
    try {
      await clearAllSessions();
      showToast('Entrenos borrados');
      await onDataChange();
    } catch {
      showToast('No se han podido borrar: comprueba la conexión');
    }
  };

  return (
    <>
      {askReset && (
        <ConfirmModal
          message="Se borrarán todos los entrenos registrados. Tus rutinas y ajustes se quedan. Esta acción no se puede deshacer: exporta antes una copia."
          onConfirm={handleReset}
          onCancel={() => setAskReset(false)}
        />
      )}
      <input
        type="file"
        accept=".csv,.json,application/json,text/csv,text/comma-separated-values,text/plain,application/octet-stream"
        ref={fileRef}
        onChange={handleFile}
        style={{ display: 'none' }}
      />
      <Row label="Copia de seguridad" onClick={() => setOpen(true)} />
      {open && (
        <Sheet title="Copia de seguridad" sub={`${sessions.length} ${sessions.length === 1 ? 'entreno guardado' : 'entrenos guardados'}`} done="Cerrar" onClose={() => setOpen(false)}>
          <div className="set-group-box">
            <Row plain icon="down" label="Guardar una copia" hint="En Descargas, con todo lo tuyo" onClick={handleExport} />
            <Row plain icon="up" label={importing ? 'Recuperando…' : 'Recuperar una copia'} hint="También importa desde JEFIT" onClick={() => fileRef.current?.click()} disabled={importing} />
            <Row plain danger icon="trash" label="Borrar todos los entrenos" hint="Tus rutinas y ajustes se quedan" onClick={() => setAskReset(true)} />
          </div>
        </Sheet>
      )}
    </>
  );
}
