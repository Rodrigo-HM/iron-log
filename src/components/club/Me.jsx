import { useCallback, useEffect, useState } from 'react';
import { readBlocked, unblock } from '../../adapters/club';
import { clubName, MAX_NAME } from '../../domain/club';
import { Group, Row, SwitchRow } from '../settings/fields';
import { ask } from '../ask';
import { Avatar } from './Avatar';
import { sendMine } from './Friends';

/** Tu perfil del Club: nombre, enlace, bloqueados y borrarlo. */
export function Me({ me, onSave, onRemove, showToast }) {
  const [text, setText] = useState(me.name);
  const [blocked, setBlocked] = useState([]);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => readBlocked().then(setBlocked).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  const name = clubName(text);

  const attempt = async (action, done) => {
    setBusy(true);
    try { await action(); if (done) showToast(done); } catch { showToast('Sin conexión: no se ha guardado'); }
    setBusy(false);
  };
  const saveName = () => attempt(async () => { setText((await onSave({ name })).name); }, 'Nombre guardado ✓');
  const newLink = async () => {
    if (await ask({ title: '¿Cambiar tu enlace?', text: 'El que hayas mandado dejará de valer. Tus amigos siguen igual.', yes: 'Cambiar', danger: false })) attempt(() => onSave({ newCode: true }), 'Enlace cambiado ✓');
  };
  const remove = async () => {
    if (await ask({ title: '¿Borrar tu perfil del Club?', text: 'Se borran tu nombre, lo que has publicado, tus amigos y tus bloqueos. Tus entrenos no se tocan.', yes: 'Borrar' })) attempt(onRemove, 'Perfil del Club borrado');
  };

  return (
    <>
      <div className="club-name">
        <Avatar name={name ?? me.name} big />
        <label className="name-field"><span>Nombre</span><input value={text} maxLength={MAX_NAME} autoComplete="nickname" onChange={e => setText(e.target.value)} /></label>
      </div>
      {text !== me.name && <button className="big-btn club-save" onClick={saveName} disabled={!name || busy}>Guardar nombre</button>}
      <p className="day-note">Tus amigos solo ven tu nombre y lo que publiques.</p>
      <Group title="Al publicar">
        <SwitchRow label="Enseñar mis kilos" hint="Es como sale al publicar: lo puedes cambiar cada vez. Lo ya publicado no cambia" on={me.kg} disabled={busy} onClick={() => attempt(() => onSave({ kg: !me.kg }))} />
      </Group>
      <Group title="Tu enlace">
        <Row label="Mandar mi enlace" onClick={() => sendMine(me.code, showToast)} />
        <Row label="Cambiar mi enlace" hint="Si se lo has mandado a quien no querías" onClick={newLink} disabled={busy} />
      </Group>
      {blocked.length > 0 && (
        <Group title="Bloqueados">
          {blocked.map(b => (
            <div key={b.id} className="line">
              <span className="line-label">{b.name ?? 'Alguien que borró su perfil'}</span>
              <button className="pill-btn" aria-label={`Desbloquear a ${b.name ?? 'quien borró su perfil'}`} onClick={() => attempt(async () => { await unblock(b.id); await load(); })} disabled={busy}>Desbloquear</button>
            </div>
          ))}
        </Group>
      )}
      <Group>
        <Row plain danger label="Borrar mi perfil del Club" hint="Para esconderlo sin borrar nada, apágalo en Ajustes" onClick={remove} disabled={busy} />
      </Group>
    </>
  );
}
