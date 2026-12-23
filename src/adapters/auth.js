// La cuenta: quién ha entrado, entrar y salir. La interfaz no habla con Supabase.

import { supabase } from './supabase';

export { signInWithGoogle } from './nativeAuth';

/** Avisa con el usuario (o null) al empezar y cada vez que cambie. Devuelve cómo dejar de escuchar. */
export function onUser(fn) {
  let resolved = false;
  const tell = (user) => { resolved = true; fn(user ?? null); };
  supabase.auth.getSession().then(({ data: { session } }) => tell(session?.user)).catch(() => tell(null));
  const timeout = setTimeout(() => { if (!resolved) fn(null); }, 5000);
  const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => tell(session?.user));
  return () => { subscription.unsubscribe(); clearTimeout(timeout); };
}

export const signIn = (email, password) => supabase.auth.signInWithPassword({ email, password });
export const signUp = (email, password) => supabase.auth.signUp({ email, password });
export const signOut = () => supabase.auth.signOut();
