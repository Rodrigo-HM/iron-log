// Supabase de mentira: tablas en memoria con las consultas que usa la app.
// Uso: vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));

export const USER = { id: 'u1', email: 'prueba@example.com' };
export const OTHER = { id: 'u2', email: 'otra@example.com' };
// `fail(tabla, acción, datos)`: true para que falle solo esa consulta (o el error que da).
// `rpc`: las funciones de la base de datos, { nombre: (args) => dato }.
export const db = { tables: {}, offline: false, fail: null, user: USER, rpc: {}, logins: [] };
let ids = 0;
let listeners = [];

/** Entra otra persona (o nadie, con null) y la app se entera. */
export function enter(user) {
  db.user = user;
  listeners.forEach(fn => fn(user ? 'SIGNED_IN' : 'SIGNED_OUT', user ? { user } : null));
}

export function resetDb(tables = {}) {
  ids = 0;
  listeners = [];
  db.offline = false;
  db.fail = null;
  db.user = USER;
  db.rpc = {};
  db.logins = [];
  db.tables = { sessions: [], settings: [], routines: [], coach_messages: [] };
  for (const [name, rows] of Object.entries(tables)) db.tables[name] = rows.map(r => ({ id: `${name}-${++ids}`, user_id: USER.id, ...r }));
}
resetDb();

// Lo que pone la base de datos al crear la fila.
const DEFAULTS = {
  coach_chat: () => ({ status: 'waiting', answer: null, note: null, read_at: null, created_at: new Date().toISOString(), asked_at: new Date().toISOString() }),
};

function query(name) {
  const filters = [];
  let action = 'select', payload = null, one = null, order = null, limit = Infinity;
  const run = () => {
    const bad = db.offline || db.fail?.(name, action, payload);
    if (bad) return { data: null, error: bad === true ? new Error('sin red') : bad };
    const table = (db.tables[name] ??= []);
    // Como en Supabase (RLS): cada cuenta solo ve y toca lo suyo.
    const hit = table.filter(r => r.user_id === db.user?.id && filters.every(f => f(r)));
    let data = hit;
    if (action === 'insert') {
      data = [payload].flat().map(r => ({ id: `${name}-${++ids}`, ...DEFAULTS[name]?.(), ...structuredClone(r) }));
      table.push(...data);
    } else if (action === 'update') hit.forEach(r => Object.assign(r, structuredClone(payload)));
    else if (action === 'delete') db.tables[name] = table.filter(r => !hit.includes(r));
    else if (action === 'upsert') {
      const old = table.find(r => r.user_id === payload.user_id);
      if (old) Object.assign(old, payload); else table.push({ id: `${name}-${++ids}`, ...payload });
    }
    data = structuredClone(data).slice(0, limit);
    if (order) data.sort((a, b) => String(a[order.by]).localeCompare(String(b[order.by])) * (order.ascending ? 1 : -1));
    if (one && data.length > 1) return { data: null, error: new Error('más de una fila') };
    return { data: one ? data[0] ?? null : data, error: null };
  };
  const q = {
    select: () => q,
    insert: (rows) => { action = 'insert'; payload = rows; return q; },
    update: (row) => { action = 'update'; payload = row; return q; },
    upsert: (row) => { action = 'upsert'; payload = row; return q; },
    delete: () => { action = 'delete'; return q; },
    eq: (k, v) => { filters.push(r => r[k] === v); return q; },
    neq: (k, v) => { filters.push(r => r[k] !== v); return q; },
    is: (k, v) => { filters.push(r => (r[k] ?? null) === v); return q; },
    in: (k, list) => { filters.push(r => list.includes(r[k])); return q; },
    order: (by, { ascending = true } = {}) => { order = { by, ascending }; return q; },
    limit: (n) => { limit = n; return q; },
    single: () => { one = true; return q; },
    maybeSingle: () => { one = true; return q; },
    then: (ok, ko) => Promise.resolve().then(run).then(ok, ko),
  };
  return q;
}

/** Quién había entrado en este móvil. */
export const savedUser = () => db.user;

export const supabase = {
  from: query,
  rpc: async (name, args) => {
    if (db.offline || !db.rpc[name]) return { data: null, error: new Error('sin red') };
    try { return { data: await db.rpc[name](args), error: null }; } catch (error) { return { data: null, error }; }
  },
  auth: {
    getUser: async () => ({ data: { user: db.user } }),
    getSession: async () => ({ data: { session: db.user ? { user: db.user } : null } }),
    onAuthStateChange: (fn) => {
      listeners.push(fn);
      return { data: { subscription: { unsubscribe() { listeners = listeners.filter(f => f !== fn); } } } };
    },
    signInWithOAuth: async (options) => { db.logins.push(options); return { data: { url: 'https://login' }, error: null }; },
    signOut: async () => {
      if (db.offline) return { error: new Error('sin red') };
      enter(null);
      return { error: null };
    },
  },
};
