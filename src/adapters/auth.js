// La cuenta: quién ha entrado, entrar y salir. La interfaz no habla con Supabase.

import { closeAccount, forgetAccount, openAccount } from './account';
import { supabase } from './supabase';

export { onLoginError, signInWithGoogle } from './nativeAuth';

/** Avisa con el usuario (o null) al empezar y cada vez que cambie. Devuelve cómo dejar de escuchar. */
export function onUser(fn) {
  let resolved = false;
  const tell = (user) => {
    resolved = true;
    if (user) openAccount(user.id);
    fn(user ?? null);
  };
  supabase.auth.getSession().then(({ data: { session } }) => tell(session?.user)).catch(() => tell(null));
  const timeout = setTimeout(() => { if (!resolved) fn(null); }, 5000);
  const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => tell(session?.user));
  return () => { subscription.unsubscribe(); clearTimeout(timeout); };
}

export const signIn = (email, password) => supabase.auth.signInWithPassword({ email, password });

/** Cierra sesión y quita del móvil lo de esa cuenta. Devuelve false si no se ha podido (sin red). */
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) return false;
  closeAccount();
  return true;
}

let deleted = false;
/** ¿Se acaba de borrar la cuenta? Lo dice una vez, para la pantalla de entrar. */
export const justDeleted = () => { const yes = deleted; deleted = false; return yes; };

/**
 * Borra la cuenta y todo lo suyo, en la nube y en este móvil. Devuelve 'ok',
 * 'admin' (la que administra no se borra desde aquí) o 'failed'.
 */
export async function deleteAccount() {
  const { error } = await supabase.rpc('delete_account');
  if (error) return error.hint === 'admin' ? 'admin' : 'failed';
  forgetAccount();
  deleted = true;
  await supabase.auth.signOut({ scope: 'local' });
  return 'ok';
}
