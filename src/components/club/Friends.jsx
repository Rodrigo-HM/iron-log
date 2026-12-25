import { useCallback, useEffect, useRef, useState } from 'react';
import { acceptFriend, blockFriend, readFriends, removeFriend, sendFriendLink } from '../../adapters/club';
import { groupFriends, sinceText } from '../../domain/club';
import { OptionsSheet } from '../OptionsSheet';
import { Avatar } from './Avatar';

/** Mandar tu enlace, con el aviso de si se ha copiado. */
export async function sendMine(code, showToast) {
  try { if (await sendFriendLink(code) === 'copied') showToast('Enlace copiado ✓'); } catch { showToast('No se ha podido copiar el enlace'); }
}

function Section({ title, people, children }) {
  if (!people.length) return null;
  return (
    <section className="home-card people" aria-label={title}>
      <h2>{title}</h2>
      <ul>{people.map(p => <li key={p.id}>{children(p)}</li>)}</ul>
    </section>
  );
}

/** Tus amigos y las peticiones, de una y otra parte. */
export function Friends({ code, showToast }) {
  const [list, setList] = useState(null);
  const [offline, setOffline] = useState(false);
  const [picked, setPicked] = useState(null);
  const busy = useRef(false);
  const load = useCallback(async () => {
    setOffline(false);
    try { setList(await readFriends()); } catch { setOffline(true); }
  }, []);
  useEffect(() => {
    load();
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  const act = async (action, done) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await action();
      setPicked(null);
      if (done) showToast(done);
      await load();
    } catch { showToast('Sin conexión: no se ha hecho'); }
    busy.current = false;
  };

  if (!list) {
    return offline
      ? <div className="club-empty"><p>Sin conexión: no se ven tus amigos.</p><button className="big-btn" onClick={load}>Reintentar</button></div>
      : <p className="day-note">Cargando…</p>;
  }
  const { asks, friends, sent } = groupFriends(list);
  const send = <button className="big-btn" onClick={() => sendMine(code, showToast)}>Mandar mi enlace</button>;
  if (!list.length) {
    return (
      <div className="club-empty">
        <h1>Aquí saldrán tus amigos</h1>
        <p>Manda tu enlace a quien entrene contigo. Cuando te lo pida y aceptes, saldrá aquí.</p>
        {send}
      </div>
    );
  }
  return (
    <>
      {send}
      <Section title="Te piden amistad" people={asks}>
        {f => (
          <>
            <div className="person"><Avatar name={f.name} /><span><b>{f.name}</b><small>Con tu enlace</small></span></div>
            <div className="full-buttons">
              <button className="big-btn soft" aria-label={`No aceptar a ${f.name}`} onClick={() => act(() => removeFriend(f.id))}>No</button>
              <button className="big-btn" aria-label={`Aceptar a ${f.name}`} onClick={() => act(() => acceptFriend(f.id), 'Ya sois amigos ✓')}>Aceptar</button>
            </div>
          </>
        )}
      </Section>
      <Section title="Tus amigos" people={friends}>
        {f => <button className="person" onClick={() => setPicked(f)}><Avatar name={f.name} /><span><b>{f.name}</b><small>{sinceText(f)}</small></span></button>}
      </Section>
      <Section title="Has pedido amistad" people={sent}>
        {f => (
          <div className="person">
            <Avatar name={f.name} /><span><b>{f.name}</b><small>Falta que acepte</small></span>
            <button className="pill-btn" aria-label={`Retirar la petición a ${f.name}`} onClick={() => act(() => removeFriend(f.id))}>Retirar</button>
          </div>
        )}
      </Section>
      {picked && (
        <OptionsSheet
          title={picked.name} onClose={() => setPicked(null)}
          options={[
            { title: 'Quitar de amigos', text: 'Dejáis de veros. No le llega aviso.', onClick: () => { if (confirm(`¿Quitar a ${picked.name} de tus amigos?`)) act(() => removeFriend(picked.id)); } },
            { title: 'Bloquear', text: 'Dejáis de veros y tu enlace no le vale. No le llega aviso.', danger: true, onClick: () => { if (confirm(`¿Bloquear a ${picked.name}? Lo puedes deshacer en Tu perfil.`)) act(() => blockFriend(picked.id), 'Bloqueo hecho'); } },
          ]}
        />
      )}
    </>
  );
}
