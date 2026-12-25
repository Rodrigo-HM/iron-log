import { useCallback, useEffect, useState } from 'react';
import { askFriend, peekFriend } from '../../adapters/club';
import { useBack } from '../../hooks/useBack';
import { FullPage } from '../FullPage';
import { Avatar } from './Avatar';
import { NewProfile } from './NewProfile';

const STATE = {
  me: 'Este es tu enlace. Mándaselo a quien entrene contigo.',
  friend: 'Ya sois amigos.',
  sent: 'Falta que acepte. Cuando lo haga, saldrá en tus amigos.',
  asks: 'Te ha pedido amistad.',
  none: 'Si quieres, pídele amistad. Tendrá que aceptar.',
};

/** El enlace de amistad que te ha mandado alguien. No pide nada hasta que tú lo digas. */
export function FriendLink({ code, club, onFriends, onClose, showToast }) {
  const [now, setNow] = useState('loading'); // 'loading' | 'ready' | 'gone' | 'offline' | 'new'
  const [person, setPerson] = useState(null);
  const [busy, setBusy] = useState(false);
  useBack(true, onClose);
  const show = (p) => { setPerson(p); setNow(p ? 'ready' : 'gone'); };
  const load = useCallback(async () => {
    setNow('loading');
    try { show(await peekFriend(code)); } catch { setNow('offline'); }
  }, [code]);
  useEffect(() => { load(); }, [load]);

  const attempt = async (action) => {
    setBusy(true);
    try { await action(); } catch { showToast('No se ha podido: prueba otra vez'); }
    setBusy(false);
  };
  const ask = () => attempt(async () => { const state = await askFriend(code); show(state && { ...person, state }); });
  const turnOn = () => attempt(async () => { if (await club.refresh()) await club.save({ active: true }); else setNow('new'); });

  const { name, state } = person ?? {};
  const open = state === 'none' || state === 'asks';
  const footer = now === 'offline' ? <button className="big-btn" onClick={load}>Reintentar</button>
    : now !== 'ready' || state === 'me' ? null
      : !club.on ? <button className="big-btn" onClick={turnOn} disabled={busy}>Encender el Club</button>
        : open ? <button className="big-btn" onClick={ask} disabled={busy}>{state === 'asks' ? 'Aceptar' : 'Pedir amistad'}</button>
          : <button className="big-btn" onClick={onFriends}>Ver tus amigos</button>;
  return (
    <FullPage title="Te han mandado un enlace del Club" onBack={onClose} footer={footer}>
      {now === 'loading' && <p className="day-note">Cargando…</p>}
      {now === 'gone' && <p className="day-note">Este enlace ya no vale. Pide otro a quien te lo mandó.</p>}
      {now === 'offline' && <p className="day-note">Sin conexión: no se ha podido abrir el enlace.</p>}
      {now === 'new' && <NewProfile showToast={showToast} onSave={async (n) => { await club.save({ name: n }); setNow('ready'); }} />}
      {now === 'ready' && (
        <div className="club-empty">
          <Avatar name={name} big />
          <h1>{name}</h1>
          <p>{state === 'me' || club.on ? STATE[state] : 'Para ser amigos hace falta el Club: la parte de Iron Log para compartir con gente que conoces. Se apaga cuando quieras en Ajustes.'}</p>
        </div>
      )}
    </FullPage>
  );
}
