import { useEffect, useState } from 'react';
import { canSelfUpdate, checkForUpdate, installUpdate } from '../../adapters/updater';
import { SectionLabel, SettingRow } from './fields';

export function AppUpdate({ showToast }) {
  const [current, setCurrent] = useState(null);
  const [state, setState] = useState(null); // null | 'checking' | número (descargando %) | { latest, available }

  const check = async (opts) => {
    const r = await checkForUpdate(opts);
    setCurrent(r.current);
    setState({ latest: r.latest, available: r.available });
    return r;
  };
  useEffect(() => { if (canSelfUpdate()) check().catch(() => {}); }, []);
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

  const button = { width: 'auto', padding: '8px 14px' };
  const busy = state === 'checking' ? 'Buscando…' : typeof state === 'number' ? `${state} %` : null;
  return (
    <>
      <SectionLabel>App</SectionLabel>
      <div className="setting-card">
        <SettingRow
          label="Versión instalada"
          hint={`${current ? `${current.versionName} (${current.versionCode})` : '—'}${latest ? ` · nueva: compilación ${latest.versionCode}` : ''}`}
        >
          {latest
            ? <button className="primary-btn" style={button} onClick={handleInstall}>Actualizar</button>
            : <button className="secondary-btn" style={button} onClick={handleCheck} disabled={!!busy}>{busy ?? 'Buscar'}</button>}
        </SettingRow>
      </div>
    </>
  );
}
