import { useState } from 'react';
import { deleteAccount } from '../../adapters/auth';
import { useBack } from '../../hooks/useBack';
import { FullPage } from '../FullPage';

const WORD = 'BORRAR';
const FAILED = {
  admin: 'Esta cuenta administra la app: no se puede borrar desde aquí',
  failed: 'No se ha podido borrar: comprueba la conexión y prueba otra vez',
};

/** No tiene vuelta atrás: hay que escribirlo. */
export function DeleteAccount({ onBack, showToast }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const back = () => { if (!busy) onBack(); };
  useBack(true, back);
  const erase = async () => {
    setBusy(true);
    const result = await deleteAccount();
    if (result === 'ok') return; // la app pasa a la pantalla de entrar
    showToast(FAILED[result]);
    setBusy(false);
  };
  const ready = text.trim().toUpperCase() === WORD;

  return (
    <FullPage title="Borrar mi cuenta" onBack={back}
      footer={<button className="big-btn danger" onClick={erase} disabled={!ready || busy}>{busy ? 'Borrando…' : 'Borrar mi cuenta para siempre'}</button>}>
      <div className="page-text">
        <h2>Se borra todo</h2>
        <p>Tus entrenos, tus rutinas, tu peso, tu diario, tus ajustes y tu perfil del Club con lo que hayas publicado. También lo que haya en este móvil sin subir.</p>
        <p>No se puede deshacer, y para volver necesitarás otra invitación. Si quieres conservar tus entrenos, guarda antes una copia en Ajustes → Copia de seguridad.</p>
      </div>
      <label className="name-field"><span>Escribe {WORD} para confirmarlo</span>
        <input value={text} autoComplete="off" autoCapitalize="characters" onChange={e => setText(e.target.value)} disabled={busy} />
      </label>
    </FullPage>
  );
}
