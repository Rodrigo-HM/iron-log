import { useCallback, useEffect, useState } from 'react';
import { closeReport, readFriends, readReports } from '../../adapters/club';
import { groupFriends } from '../../domain/club';
import { sendMine } from './Friends';
import { Exercises, Posts } from './Posts';

const WHY = { ofensivo: 'Ofensivo o acoso', spam: 'Publicidad o engaño', otro: 'Otra cosa' };

/** Solo para quien administra. */
function Reports({ onDeleted, showToast }) {
  const [list, setList] = useState([]);
  const load = useCallback(() => readReports().then(setList).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  if (!list.length) return null;
  const close = async (id, remove) => {
    try { await closeReport(id, remove); await load(); if (remove) onDeleted(); } catch { showToast('Sin conexión: no se ha hecho'); }
  };
  return (
    <section className="home-card people" aria-label="Denuncias por mirar">
      <h2>Denuncias por mirar</h2>
      <ul>
        {list.map(({ id, reason, content, still }) => (
          <li key={id}>
            <b>{WHY[reason]}</b>
            <p className="club-text">{content.name}: {content.title}{content.note && `. «${content.note}»`}</p>
            <Exercises list={content.exercises} />
            {!still && <p className="club-text">Ya no está publicado.</p>}
            <div className="full-buttons">
              <button className="big-btn soft" onClick={() => close(id, false)}>{still ? 'Dejarla' : 'Cerrar'}</button>
              {still && <button className="big-btn" onClick={() => close(id, true)}>Borrar publicación</button>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Lo que han publicado tus amigos y tú. */
export function Feed({ me, onFriends, showToast }) {
  const [people, setPeople] = useState(null);
  const [version, setVersion] = useState(0); // para volver a leer lo publicado
  const readPeople = useCallback(() => { readFriends().then(list => setPeople(groupFriends(list))).catch(() => {}); }, []);
  const alone = people && !people.friends.length;
  return (
    <>
      {me.admin && <Reports onDeleted={() => setVersion(v => v + 1)} showToast={showToast} />}
      {people?.asks.length > 0 && (
        <button className="home-card club-asks" onClick={onFriends}>
          <b>{people.asks.length === 1 ? `${people.asks[0].name} te pide amistad` : `${people.asks.length} personas te piden amistad`}</b><span>Ver</span>
        </button>
      )}
      <Posts
        key={version} onLoad={readPeople} showToast={showToast}
        empty={(
          <div className="club-empty">
            <h1>Aquí saldrán los entrenos de tus amigos</h1>
            <p>{alone ? 'Manda tu enlace a quien entrene contigo para empezar.' : 'Y los tuyos, cuando publiques uno al terminar de entrenar.'}</p>
            {alone && <button className="big-btn" onClick={() => sendMine(me.code, showToast)}>Mandar mi enlace</button>}
          </div>
        )}
      />
    </>
  );
}
