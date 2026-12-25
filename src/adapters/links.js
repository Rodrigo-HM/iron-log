// Enlaces que se mandan a otra persona: invitaciones (invites.js) y rutinas (share.js).

import { supabase } from './supabase';

/** El enlace para `kind`. Siempre de la web, también desde la app Android. El código va tras la almohadilla: no llega a ningún servidor. */
export const linkTo = (kind, token) => `https://iron-log-peach.vercel.app/#${kind}=${token}`;

/** Código del enlace `kind` con el que se ha abierto la web, o null. */
export const tokenInLink = (kind) => new RegExp(`^#${kind}=([0-9a-f]{64})$`).exec(window.location.hash)?.[1] ?? null;

/** Llama a una función de la base de datos. */
export async function call(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

/** Abre el menú de compartir del móvil o, si no hay, copia el enlace. Devuelve 'shared', 'copied' o null (cancelado). */
export async function sendLink(url, text) {
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Iron Log', text, url });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return null;
    }
  }
  await navigator.clipboard.writeText(url);
  return 'copied';
}
