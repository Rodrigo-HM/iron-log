import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://gjyfttaymjefvzulrbia.supabase.co';
const SUPABASE_KEY = 'sb_publishable_OBxYCENySXBBEnbN4gwdJA_9CZZlqrv';

// PKCE: solo vale un inicio de sesión pedido desde este mismo móvil. Sin esto, un
// enlace con la sesión de otra persona metía la app en su cuenta.
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: 'pkce' } });
