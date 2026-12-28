import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://gjyfttaymjefvzulrbia.supabase.co';
const SUPABASE_KEY = 'sb_publishable_OBxYCENySXBBEnbN4gwdJA_9CZZlqrv';

// Con qué nombre guarda la cuenta en el móvil: el que pone el cliente de serie.
const ACCOUNT_KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;

// PKCE: solo vale un inicio de sesión pedido desde este mismo móvil. Sin esto, un
// enlace con la sesión de otra persona metía la app en su cuenta.
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: 'pkce', storageKey: ACCOUNT_KEY } });

/**
 * Quién había entrado en este móvil, sin preguntar a la nube. El cliente borra lo
 * guardado al cerrar sesión o si la nube dice que ese acceso ya no vale.
 */
export function savedUser() {
  try { return JSON.parse(localStorage.getItem(ACCOUNT_KEY))?.user ?? null; } catch { return null; }
}
