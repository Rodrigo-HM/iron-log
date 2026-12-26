import { useWaiting } from '../../hooks/useWaiting';

/** Entrenos que siguen en el móvil porque no hay conexión. */
export function PendingUpload({ sessions }) {
  const count = sessions.filter(s => s.pending).length;
  if (!useWaiting(count > 0)) return null;
  return (
    <p className="home-pending" role="status">
      {count === 1 ? '1 entreno guardado' : `${count} entrenos guardados`} en el móvil. Se {count === 1 ? 'subirá solo' : 'subirán solos'} cuando haya conexión.
    </p>
  );
}
