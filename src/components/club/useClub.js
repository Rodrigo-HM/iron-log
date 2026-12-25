import { useCallback, useEffect, useState } from 'react';
import { deleteClub, readClub, saveClub } from '../../adapters/club';
import { loadClubCache, saveClubCache } from '../../adapters/storage';

/** Tu perfil del Club. `me`: null si no tienes, undefined si aún no se sabe. Sin supabase/club.sql se queda así y el Club no aparece. */
export function useClub() {
  const [me, setMe] = useState(loadClubCache);
  const keep = useCallback((next) => { setMe(next); saveClubCache(next); return next; }, []);
  const refresh = useCallback(async () => keep(await readClub()), [keep]);
  const save = useCallback(async (changes) => keep(await saveClub(changes)), [keep]);
  const remove = useCallback(async () => { await deleteClub(); keep(null); }, [keep]);
  useEffect(() => { refresh().catch(() => {}); }, [refresh]);
  return { me, on: !!me?.active, refresh, save, remove };
}
