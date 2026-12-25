// Enlaces que se mandan a otra persona: invitaciones (invites.js), rutinas (share.js) y amigos (club.js).

import { supabase } from './supabase';

/** El enlace para `kind`. Siempre de la web, también desde la app Android. El código va tras la almohadilla: no llega a ningún servidor. */
export const linkTo = (kind, token) => `https://iron-log-peach.vercel.app/#${kind}=${token}`;

/** Código del enlace `kind` con el que se ha abierto la web, o null. */
export const tokenInLink = (kind) => new RegExp(`^#${kind}=([0-9a-f]{64})$`).exec(window.location.hash)?.[1] ?? null;

// Un enlace abierto se recuerda mientras siga esta pestaña: entrar con Google sale de la página y vuelve sin él.
const KEPT = (kind) => `iron_log_link_${kind}`;

/** Código del enlace `kind` que se ha abierto y aún no se ha cerrado, o null. */
export function openedLink(kind) {
  const token = tokenInLink(kind);
  if (token) {
    sessionStorage.setItem(KEPT(kind), token);
    window.history.replaceState(null, '', window.location.pathname);
  }
  return sessionStorage.getItem(KEPT(kind));
}
export const closeLink = (kind) => sessionStorage.removeItem(KEPT(kind));

/** Avisa si se abre otro enlace con la app ya abierta. Devuelve cómo dejar de escuchar. */
export function onLinkOpened(kind, fn) {
  const check = () => { if (tokenInLink(kind)) fn(openedLink(kind)); };
  window.addEventListener('hashchange', check);
  return () => window.removeEventListener('hashchange', check);
}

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
