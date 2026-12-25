import { useCallback, useEffect, useState } from 'react';
import { deleteClub, flushPosts, forgetPendingPosts, readClub, saveClub } from '../../adapters/club';
import { loadClubCache, saveClubCache } from '../../adapters/storage';

/** Tu perfil del Club. `me`: null si no tienes, undefined si aún no se sabe. Sin supabase/club.sql se queda así y el Club no aparece. */
export function useClub() {
  const [me, setMe] = useState(loadClubCache);
  const keep = useCallback((next) => { setMe(next); saveClubCache(next); return next; }, []);
  const refresh = useCallback(async () => keep(await readClub()), [keep]);
  const save = useCallback(async (changes) => {
    const next = keep(await saveClub(changes));
    if (!next.active) forgetPendingPosts(); // lo que esperaba red ya no sale
    return next;
  }, [keep]);
  const remove = useCallback(async () => { await deleteClub(); forgetPendingPosts(); keep(null); }, [keep]);
  useEffect(() => { refresh().catch(() => {}); }, [refresh]);
  const on = !!me?.active;
  useEffect(() => {
    if (!on) return undefined;
    const send = () => { flushPosts().catch(() => {}); };
    const onVisible = () => { if (document.visibilityState === 'visible') send(); };
    send();
    window.addEventListener('online', send);
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.removeEventListener('online', send); document.removeEventListener('visibilitychange', onVisible); };
  }, [on]);
  return { me, on, refresh, save, remove };
}
