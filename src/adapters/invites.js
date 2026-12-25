// Invitaciones: el administrador crea un enlace de un solo uso y solo con él se
// puede crear una cuenta. Quien lo impone es la base de datos (supabase/invitaciones.sql).

import { supabase } from './supabase';

// Siempre la web, también al invitar desde la app Android.
const WEB = 'https://iron-log-peach.vercel.app';

async function call(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

/** Código del enlace con el que se ha abierto la web, o null. Va tras la almohadilla: no llega a ningún servidor. */
export const inviteInLink = () => /^#invitacion=([0-9a-f]{64})$/.exec(window.location.hash)?.[1] ?? null;

/** Apunta con qué correo se va a entrar. false: el enlace ya no vale. */
export const acceptInvite = (token, email) => call('claim_invite', { p_token: token, p_email: email });

export const canInvite = () => call('can_invite').catch(() => false);
export const listInvites = () => call('list_invites');
/** Días entrenados por semana de cada invitado: { id de la invitación: [3, 4, …] }. Sin supabase/prueba.sql, vacío. */
export const inviteUsage = () => call('invite_usage').then(rows => Object.fromEntries(rows.map(r => [r.id, r.weeks]))).catch(() => ({}));
export const cancelInvite = (id) => call('cancel_invite', { p_id: id });
/** Enlace nuevo, listo para mandar. No se puede volver a ver. */
export const createInvite = async () => `${WEB}/#invitacion=${await call('create_invite')}`;

/** Abre el menú de compartir del móvil o, si no hay, copia el enlace. Devuelve 'shared', 'copied' o null (cancelado). */
export async function sendLink(url) {
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Iron Log', text: 'Te invito a Iron Log. El enlace vale para una sola cuenta.', url });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return null;
    }
  }
  await navigator.clipboard.writeText(url);
  return 'copied';
}
