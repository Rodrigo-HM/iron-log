import { useState } from 'react';
import { disablePush, enablePush, pushStatus, scheduleRestPush } from '../../adapters/webPush';
import { SectionLabel, SettingRow, Toggle } from './fields';

const NOTES = {
  'needs-install': <>Para que el aviso llegue con el iPhone bloqueado, abre esta web en Safari, pulsa <b>Compartir → Añadir a pantalla de inicio</b> y entra desde ese icono. Después actívalo aquí.</>,
  unsupported: 'Este navegador no admite avisos push.',
  denied: 'Las notificaciones están bloqueadas. Actívalas en Ajustes del iPhone → Notificaciones → Iron Log.',
};

/** Aviso del descanso en iPhone. En Android lo hace la app, y esto no sale. */
export function RestPush({ showToast }) {
  const [status, setStatus] = useState(pushStatus);
  const [busy, setBusy] = useState(false);
  if (status === 'native') return null;

  const toggle = async () => {
    setBusy(true);
    try {
      if (status === 'on') await disablePush();
      else await enablePush();
      showToast(status === 'on' ? 'Aviso del descanso desactivado' : 'Aviso del descanso activado ✓');
    } catch (err) {
      showToast(err?.message ?? 'No se pudo activar el aviso');
    }
    setStatus(pushStatus());
    setBusy(false);
  };
  const test = async () => {
    await scheduleRestPush(Date.now() + 8000, 'Prueba de aviso', 'Si ves esto, el aviso del descanso funciona');
    showToast('Bloquea el móvil: el aviso llega en unos 10 s');
  };

  return (
    <>
      <SectionLabel>Aviso del descanso (iPhone)</SectionLabel>
      <div className="setting-card">
        {NOTES[status] ? (
          <div style={{ fontSize: 13, color: 'var(--text-dim)', lineHeight: 1.45 }}>{NOTES[status]}</div>
        ) : (
          <SettingRow label="Aviso al terminar el descanso" hint="Lo manda el servidor: llega con el móvil bloqueado, con sonido y vibración, y también al Apple Watch">
            <Toggle on={status === 'on'} onClick={toggle} disabled={busy} label="Activar aviso del descanso" />
          </SettingRow>
        )}
      </div>
      {status === 'on' && (
        <button className="secondary-btn" onClick={test} style={{ marginTop: 10 }}>Probar aviso (llega en 10 s)</button>
      )}
    </>
  );
}
