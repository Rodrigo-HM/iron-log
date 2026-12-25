import { useEffect, useState } from 'react';
import { cancelInvite, canInvite, createInvite, inviteUsage, listInvites, sendInvite } from '../../adapters/invites';
import { ask } from '../ask';
import { Sheet } from '../Sheet';
import { Group, Row } from './fields';

const date = (d) => new Date(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const status = (i) => (i.used_at ? `Cuenta creada el ${date(i.used_at)}` : `${i.email ? 'Abierta, sin entrar aún' : 'Sin abrir'} · Caduca el ${date(i.expires_at)}`);

/** Invitar a alguien con un enlace de un solo uso. Solo le sale al administrador. */
export function Invites({ showToast }) {
  const [admin, setAdmin] = useState(false);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState([]);
  const [usage, setUsage] = useState({});
  const [link, setLink] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { canInvite().then(ok => setAdmin(ok === true)); }, []);
  if (!admin) return null;

  const attempt = async (action, failed) => {
    setBusy(true);
    try { await action(); } catch { showToast(failed); }
    setBusy(false);
  };
  const refresh = async () => { setList(await listInvites()); setUsage(await inviteUsage()); };
  const start = () => { setOpen(true); setLink(null); attempt(refresh, 'Sin conexión: no se ven las invitaciones'); };
  const create = () => attempt(async () => { setLink(await createInvite()); await refresh(); }, 'No se ha podido crear el enlace');
  const send = () => attempt(async () => { if (await sendInvite(link) === 'copied') showToast('Enlace copiado ✓'); }, 'No se ha podido copiar: mantén pulsado el enlace');
  const cancel = async (id) => {
    if (!await ask({ title: '¿Anular esta invitación?', text: 'El enlace dejará de valer.', yes: 'Anular' })) return;
    attempt(async () => { await cancelInvite(id); setLink(null); await refresh(); }, 'No se ha podido anular');
  };

  return (
    <Group title="Invitaciones">
      <Row label="Invitar a alguien" hint="Sin tu enlace nadie puede crear una cuenta" onClick={start} />
      {open && (
        <Sheet title="Invitar a alguien" sub="Un enlace, una cuenta. Caduca a los 7 días" done="Cerrar" onClose={() => setOpen(false)}>
          {link ? (
            <div className="set-group-box">
              <p className="line-note">Mándalo ahora: no se vuelve a enseñar.<span className="invite-link">{link}</span></p>
              <Row plain label={navigator.share ? 'Compartir enlace' : 'Copiar enlace'} onClick={send} disabled={busy} />
            </div>
          ) : <button className="primary-btn" onClick={create} disabled={busy}>Crear enlace</button>}
          {list.length > 0 && (
            <Group title="Tus invitaciones">
              {list.map(i => (
                <div key={i.id} className="line">
                  <span className="line-label"><span>{i.email ?? 'Enlace sin usar'}</span><small>{status(i)}</small>{usage[i.id] && <small>Días por semana: {usage[i.id].join(' · ')}</small>}</span>
                  {!i.used_at && <button className="invite-cancel" aria-label={`Anular la de ${i.email ?? date(i.created_at)}`} onClick={() => cancel(i.id)} disabled={busy}>Anular</button>}
                </div>
              ))}
            </Group>
          )}
        </Sheet>
      )}
    </Group>
  );
}
