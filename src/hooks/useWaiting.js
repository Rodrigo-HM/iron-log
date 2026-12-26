import { useEffect, useState } from 'react';
import { isOnline, onNetworkChange } from '../adapters/network';

const PATIENCE_MS = 8000;

/** Lo que queda por subir (`pending`) está parado: no hay conexión, o la hay tan mala que no acaba de subir. */
export function useWaiting(pending) {
  const [online, setOnline] = useState(isOnline);
  const [late, setLate] = useState(false);
  useEffect(() => onNetworkChange(() => { setOnline(isOnline()); setLate(false); }), []);
  useEffect(() => {
    if (!pending || !online) return;
    const t = setTimeout(() => setLate(true), PATIENCE_MS);
    return () => { clearTimeout(t); setLate(false); };
  }, [pending, online]);
  return pending && (!online || late);
}
