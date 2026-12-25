import { useEffect, useRef, useState } from 'react';
import { createShare, isShared, sendShare, stopSharing } from '../../adapters/share';
import { ask } from '../ask';
import { Sheet } from '../Sheet';
import { Group, Row } from '../settings/fields';

const SEEN = [
  ['Se ven', 'Nombre, días, ejercicios, series, reps, descansos y esfuerzo'],
  ['No se ven', 'Tus pesos, tu historial, tus notas y los ajustes de tus máquinas'],
];

/** Mandar una rutina guardada con un enlace, o apagar los que tenga. */
export function ShareRoutine({ routine, showToast, onClose }) {
  const [link, setLink] = useState(null);
  const [shared, setShared] = useState(false);
  const busy = useRef(false); // no se crean dos enlaces con dos toques seguidos
  useEffect(() => { isShared(routine.id).then(setShared).catch(() => {}); }, [routine.id]);

  const attempt = async (action, failed) => {
    if (busy.current) return;
    busy.current = true;
    try { await action(); } catch { showToast(failed); }
    busy.current = false;
  };
  const send = async () => {
    let url = link;
    if (!url) {
      await attempt(async () => { url = await createShare(routine); setLink(url); setShared(true); }, 'No se ha podido crear el enlace');
      if (!url) return;
    }
    attempt(async () => { if (await sendShare(url, routine.name) === 'copied') showToast('Enlace copiado ✓'); }, 'Copia tú el enlace: mantén pulsado encima');
  };
  const stop = async () => {
    if (!await ask({ title: '¿Dejar de compartir esta rutina?', text: 'Los enlaces que hayas mandado dejarán de valer. Quien ya la copió se queda con la suya.', yes: 'Dejar de compartir' })) return;
    attempt(async () => { await stopSharing(routine.id); setLink(null); setShared(false); showToast('Ya no se comparte'); }, 'Sin conexión: el enlace sigue valiendo');
  };

  return (
    <Sheet title={`Compartir «${routine.name}»`} sub="Quien abra el enlace puede copiarla si tiene cuenta en Iron Log" done="Mandar el enlace" onDone={send} onClose={onClose}>
      <Group>
        {SEEN.map(([label, what]) => <div key={label} className="line"><span className="line-label">{label}<small>{what}</small></span></div>)}
      </Group>
      <p className="line-note">El enlace vale para varias personas. Si luego cambias tu rutina, quien lo abra verá la de ahora.</p>
      {link && <p className="line-note">No se vuelve a enseñar:<span className="invite-link">{link}</span></p>}
      {shared && <Group><Row plain danger label="Dejar de compartir" onClick={stop} /></Group>}
    </Sheet>
  );
}
