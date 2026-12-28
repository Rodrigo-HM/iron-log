import { useEffect, useState } from 'react';
import { canSelfUpdate, checkForUpdate, getAppInfo, installUpdate } from '../../adapters/updater';
import { Sheet } from '../Sheet';
import { Row } from './fields';

export function AppUpdate({ showToast }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(null);
  const [state, setState] = useState(null); // null | 'checking' | número (descargando %) | { latest, available }

  const check = async (opts) => {
    const r = await checkForUpdate(opts);
    setState({ latest: r.latest, available: r.available });
    return r;
  };
  useEffect(() => {
    if (!canSelfUpdate()) return;
    getAppInfo().then(setCurrent); // la que tienes la sabe el móvil: no espera a GitHub
    check().catch(() => {});
  }, []);
  if (!canSelfUpdate()) return null;

  const handleCheck = async () => {
    setState('checking');
    try {
      const r = await check({ force: true });
      if (!r.available) showToast('Tienes la última versión ✓');
    } catch (err) {
      setState(null);
      showToast('No se pudo comprobar: ' + (err?.message ?? 'sin conexión'));
    }
  };
  const latest = state?.available ? state.latest : null;
  const handleInstall = async () => {
    setState(0);
    try {
      const status = await installUpdate(latest, setState);
      if (status === 'permission') showToast('Permite "instalar apps" para Iron Log y vuelve a pulsar');
    } catch (err) {
      showToast(err?.message ?? 'No se pudo actualizar');
    }
    setState({ latest, available: true });
  };

  const busy = state === 'checking' ? 'Buscando…' : typeof state === 'number' ? `Descargando… ${state} %` : null;
  const name = current?.versionName ?? '—';
  return (
    <>
      <Row label="Versión" value={latest ? 'Hay una nueva' : name} onClick={() => setOpen(true)} />
      {open && (
        <Sheet title={`Iron Log ${name}`} sub={latest && `Nueva: compilación ${latest.versionCode}`} done="Cerrar" onClose={() => setOpen(false)}>
          <div className="set-group-box">
            {latest
              ? <Row plain icon="down" label="Actualizar" onClick={handleInstall} />
              : <Row plain icon="down" label={busy ?? 'Buscar versión nueva'} onClick={handleCheck} disabled={!!busy} />}
          </div>
        </Sheet>
      )}
    </>
  );
}
