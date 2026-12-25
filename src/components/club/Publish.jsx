import { useEffect, useRef, useState } from 'react';
import { publishPost, readFriends } from '../../adapters/club';
import { countText, groupFriends, MAX_NOTE, packPost } from '../../domain/club';
import { Icon } from '../Icon';
import { SwitchRow } from '../settings/fields';
import { Sheet } from '../Sheet';

const seenBy = (n) => {
  if (n === null) return 'Lo verán tus amigos.';
  if (!n) return 'Aún no tienes amigos en el Club: lo verán cuando los tengas.';
  return n === 1 ? 'Lo verá 1 persona.' : `Lo verán ${n} personas.`;
};

function PublishSheet({ data, kg, onSend, onClose }) {
  const [choice, setChoice] = useState({ exercises: true, records: true, kg, note: '' });
  const [friends, setFriends] = useState(null);
  const sent = useRef(false);
  useEffect(() => { readFriends().then(list => setFriends(groupFriends(list).friends.length)).catch(() => {}); }, []);
  const set = (key, value) => setChoice(c => ({ ...c, [key]: value }));
  const { exercises } = packPost(data, { exercises: true }, '');
  const send = () => {
    if (sent.current) return; // dos toques seguidos
    sent.current = true;
    onSend(packPost(data, choice, new Date().toISOString()));
  };
  return (
    <Sheet title="Publicar en el Club" onClose={onClose} onDone={send} done="Publicar">
      <label className="name-field"><span>Di algo, si quieres</span><input value={choice.note} maxLength={MAX_NOTE} onChange={e => set('note', e.target.value)} /></label>
      <div className="set-group-box publish-box">
        <SwitchRow
          label="Ejercicios y series" hint={`${countText.exercises(exercises.length)} · ${countText.sets(exercises.reduce((n, e) => n + e.sets, 0))}`}
          on={choice.exercises} onClick={() => set('exercises', !choice.exercises)}
        />
        {data.prs.length > 0 && <SwitchRow label="Récords" hint={`${data.prs.length} hoy`} on={choice.records} onClick={() => set('records', !choice.records)} />}
        {choice.exercises && <SwitchRow label="Kilos" hint={choice.kg ? 'Encendido: se ve el peso de cada serie' : 'Apagado: nadie los ve'} on={choice.kg} onClick={() => set('kg', !choice.kg)} />}
      </div>
      <p className="day-note">{seenBy(friends)} Las notas del entreno y el diario no salen.</p>
    </Sheet>
  );
}

/** Al terminar el entreno, con el Club encendido. No publica nada si no se toca. `data`: { session, title, prs }. */
export function PublishRow({ data, kg }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(null); // null | 'sending' | 'done' | 'waiting'
  const send = async (post) => {
    setOpen(false);
    setState('sending');
    setState(await publishPost(post) ? 'done' : 'waiting');
  };
  if (state) {
    return <p className="done-publish-text" role="status">{{ sending: 'Publicando…', done: '✓ Publicado en el Club', waiting: 'Se publicará cuando haya conexión' }[state]}</p>;
  }
  return (
    <>
      <button className="home-card done-publish" onClick={() => setOpen(true)}><span><b>Publicar en el Club</b><small>Tú eliges qué se ve</small></span><Icon name="next" size={18} /></button>
      {open && <PublishSheet data={data} kg={!!kg} onSend={send} onClose={() => setOpen(false)} />}
    </>
  );
}
