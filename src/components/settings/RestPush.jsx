import { useState } from 'react';
import { disablePush, enablePush, pushStatus, scheduleRestPush } from '../../adapters/webPush';
import { Group, Row, SwitchRow } from './fields';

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
    <Group title="Aviso del descanso (iPhone)">
      {NOTES[status] ? <p className="line-note">{NOTES[status]}</p> : (
        <SwitchRow label="Aviso al terminar el descanso" hint="Llega con el móvil bloqueado, y también al Apple Watch" on={status === 'on'} onClick={toggle} disabled={busy} />
      )}
      {status === 'on' && <Row plain label="Probar el aviso" hint="Llega en unos 10 s" onClick={test} />}
    </Group>
  );
}
