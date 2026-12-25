import { useCallback, useEffect, useState } from 'react';
import { readShare } from '../../adapters/share';
import { getAllRoutines, saveRoutine } from '../../adapters/storage';
import { alreadyHave, receivedCopy } from '../../domain/share';
import { useBack } from '../../hooks/useBack';
import { FullPage } from '../FullPage';
import { RoutineDays } from './RoutineDays';

/** La rutina de un enlace que te han mandado, para verla y copiarla. `onCopied`: ya está en tus rutinas. */
export function ReceivedRoutine({ token, onCopied, onRoutines, onClose, showToast }) {
  const [state, setState] = useState({ now: 'loading' });
  const [busy, setBusy] = useState(false);
  useBack(true, onClose);
  const load = useCallback(async () => {
    setState({ now: 'loading' });
    try {
      const [routine, mine] = await Promise.all([readShare(token), getAllRoutines()]);
      setState(routine ? { now: 'ready', routine, had: alreadyHave(routine, mine) } : { now: 'gone' });
    } catch { setState({ now: 'offline' }); }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const { now, routine, had } = state;
  const copy = async () => {
    setBusy(true);
    try {
      await saveRoutine(receivedCopy(routine, await getAllRoutines()));
    } catch {
      showToast('Sin conexión: la rutina no se ha copiado');
      setBusy(false);
      return;
    }
    onCopied();
  };

  const footer = now === 'offline' ? <button className="big-btn" onClick={load}>Reintentar</button>
    : now !== 'ready' ? null
      : had ? <button className="big-btn" onClick={onRoutines}>Ver mis rutinas</button>
        : (
          <>
            <p className="full-note">Se guarda sin activar: la que usas no cambia. Los pesos salen de tu historial.</p>
            <button className="big-btn" onClick={copy} disabled={busy}>Copiar a mis rutinas</button>
          </>
        );
  return (
    <FullPage title="Te han pasado una rutina" onBack={onClose} footer={footer}>
      {now === 'loading' && <p className="day-note">Cargando…</p>}
      {now === 'gone' && <p className="day-note">Este enlace ya no vale: quien te lo mandó ha dejado de compartir la rutina, o el enlace no está entero.</p>}
      {now === 'offline' && <p className="day-note">Sin conexión: no se ha podido abrir la rutina.</p>}
      {now === 'ready' && (
        <>
          <h2 className="received-name">{routine.name}</h2>
          {had && <p className="day-note">Ya la tienes: es «{had.name}».</p>}
          <RoutineDays days={routine.days} />
        </>
      )}
    </FullPage>
  );
}
