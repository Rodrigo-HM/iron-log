import { useEffect, useState } from 'react';
import { canSelfUpdate, checkForUpdate, dismissUpdate, installUpdate, isDismissed } from '../adapters/updater';

// Si GitHub no contesta, se vuelve a mirar al rato: a los 30 segundos, al minuto, a los 2…
const RETRY_MS = 30 * 1000;

// Aviso de versión nueva en la pantalla de inicio (solo en la app Android).
export function UpdateBanner({ showToast }) {
  const [update, setUpdate] = useState(null);
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(null);

  useEffect(() => {
    if (!canSelfUpdate()) return;
    let cancelled = false;
    let retry = null;
    const check = async (failed = 0) => {
      clearTimeout(retry);
      try {
        const r = await checkForUpdate();
        if (!cancelled && r.available && !isDismissed(r.latest.versionCode)) setUpdate(r.latest);
      } catch {
        if (!cancelled) { clearTimeout(retry); retry = setTimeout(() => check(failed + 1), RETRY_MS * 2 ** failed); }
      }
    };
    check();
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelled = true; clearTimeout(retry); document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  if (!update) return null;

  const handleInstall = async () => {
    setBusy(true);
    setPercent(0);
    try {
      const status = await installUpdate(update, setPercent);
      if (status === 'permission') {
        showToast?.('Permite "instalar apps" para Iron Log y vuelve a pulsar Actualizar');
      }
    } catch (err) {
      showToast?.(err?.message ?? 'No se pudo actualizar');
    }
    setBusy(false);
    setPercent(null);
  };

  return (
    <div className="update-banner">
      <div className="update-banner-text">
        <div className="update-banner-title">Nueva versión de Iron Log disponible</div>
        {update.notes && <div className="update-banner-notes">{update.notes.split('\n')[0]}</div>}
      </div>
      <div className="update-banner-actions">
        {!busy && (
          <button className="update-later" onClick={() => { dismissUpdate(update.versionCode); setUpdate(null); }}>
            Luego
          </button>
        )}
        <button className="update-now" onClick={handleInstall} disabled={busy}>
          {busy ? (percent !== null && percent < 100 ? `${percent} %` : 'Abriendo…') : 'Actualizar'}
        </button>
      </div>
    </div>
  );
}
