// Invitaciones: el administrador crea un enlace de un solo uso y solo con él se
// puede crear una cuenta. Quien lo impone es la base de datos (supabase/invitaciones.sql).

import { call, linkTo, sendLink, tokenInLink } from './links';

/** Código del enlace con el que se ha abierto la web, o null. */
export const inviteInLink = () => tokenInLink('invitacion');

/** Apunta con qué correo se va a entrar. false: el enlace ya no vale. */
export const acceptInvite = (token, email) => call('claim_invite', { p_token: token, p_email: email });

export const canInvite = () => call('can_invite').catch(() => false);
export const listInvites = () => call('list_invites');
/** Días entrenados por semana de cada invitado: { id de la invitación: [3, 4, …] }. Sin supabase/prueba.sql, vacío. */
export const inviteUsage = () => call('invite_usage').then(rows => Object.fromEntries(rows.map(r => [r.id, r.weeks]))).catch(() => ({}));
export const cancelInvite = (id) => call('cancel_invite', { p_id: id });
/** Enlace nuevo, listo para mandar. No se puede volver a ver. */
export const createInvite = async () => linkTo('invitacion', await call('create_invite'));
export const sendInvite = (url) => sendLink(url, 'Te invito a Iron Log. El enlace vale para una sola cuenta.');
