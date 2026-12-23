import { useEffect, useState } from 'react';
import { canSelfUpdate, checkForUpdate, dismissUpdate, installUpdate, isDismissed } from '../adapters/updater';

// Aviso de versión nueva en la pantalla de inicio (solo en la app Android).
export function UpdateBanner({ showToast }) {
  const [update, setUpdate] = useState(null);
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(null);

  useEffect(() => {
    if (!canSelfUpdate()) return;
    let cancelled = false;
    const check = async () => {
      try {
        const r = await checkForUpdate();
        if (!cancelled && r.available && !isDismissed(r.latest.versionCode)) setUpdate(r.latest);
      } catch {}
    };
    check();
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelled = true; document.removeEventListener('visibilitychange', onVisible); };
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
