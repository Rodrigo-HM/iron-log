import { useState } from 'react';
import { clubName, MAX_NAME } from '../../domain/club';
import { Avatar } from './Avatar';

/** El nombre con el que te verán, la primera vez. `onSave(name)` lo guarda. */
export function NewProfile({ onSave, showToast }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const name = clubName(text);
  const submit = async (e) => {
    e.preventDefault();
    if (!name || busy) return;
    setBusy(true);
    try { await onSave(name); } catch { showToast('Sin conexión: no se ha creado tu perfil'); setBusy(false); }
  };
  return (
    <form className="club-new" onSubmit={submit}>
      <h1>¿Cómo te verán?</h1>
      <p className="club-text">Lo cambias cuando quieras.</p>
      <div className="club-name">
        <Avatar name={name ?? '?'} big />
        <label className="name-field"><span>Nombre</span><input value={text} maxLength={MAX_NAME} autoComplete="nickname" onChange={e => setText(e.target.value)} /></label>
      </div>
      <p className="home-card club-text">Tus amigos solo ven tu nombre y lo que publiques. Tu peso, tu diario, tus notas y tu entrenador no se comparten nunca.</p>
      <button type="submit" className="big-btn" disabled={!name || busy}>Entrar en el Club</button>
    </form>
  );
}
