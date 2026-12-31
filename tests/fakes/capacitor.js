// Android de mentira: los plugins nativos con lo justo para probar la app entera.
// Uso: vi.mock('@capacitor/core', () => import('../fakes/capacitor'));

const fresh = () => ({
  native: true,
  versionCode: 164,
  queue: [],        // lo que el reloj ha mandado y la app no ha recogido
  lastId: 0,
  listeners: [],
  snapshot: null,   // última serie que se ha mandado al reloj
  menu: null,
  cleared: 0,       // veces que se le ha dicho "sin entreno"
  watchNear: true,  // hay un reloj conectado
  music: { allowed: true, playing: '' }, // qué suena y lo último mandado al reloj
  inSession: 0,     // veces que se ha dejado puesta la notificación del entreno
  notificationColor: null,
  files: [],        // lo guardado en Descargas
  hearing: null,    // el micro, escuchando: { done, fail }
  onWords: null,
  installed: [],    // direcciones de los APK que se han mandado instalar
});
export const phone = fresh();
export const resetPhone = (over = {}) => Object.assign(phone, fresh(), over);

/** El reloj manda algo (con la app abierta, avisa). */
export function watchSends(...actions) {
  for (const a of actions) { phone.queue.push(a); phone.lastId = a.id; }
  phone.listeners.forEach(fn => fn());
}

/** Lo que se va diciendo al micro, y una frase acabada ('' si hay silencio). */
export const mumble = (text) => phone.onWords?.({ text });
export const say = (text) => phone.hearing.done({ text });

const plugins = {
  Voice: {
    listen: () => new Promise((done, fail) => { phone.hearing = { done, fail }; }).finally(() => { phone.hearing = null; }),
    stop: async () => { phone.hearing?.done({ text: '' }); },
    addListener: async (_name, fn) => { phone.onWords = fn; return { remove: () => { phone.onWords = null; } }; },
  },
  WearBridge: {
    status: async () => ({ nodes: phone.watchNear ? 1 : 0 }),
    musicStatus: async () => phone.music,
    openMusicAccess: async () => {},
    sync: async ({ json }) => { phone.snapshot = JSON.parse(json); },
    clear: async () => { phone.cleared++; phone.snapshot = null; },
    menu: async ({ json }) => { phone.menu = json ? JSON.parse(json) : null; },
    // Igual que WearBridgePlugin.java: desde el primer "empezar", o todo.
    takeStart: async ({ all }) => {
      const i = phone.queue.findIndex(a => a.type === 'start');
      if (!all && i === -1) return { actions: [] };
      return { actions: phone.queue.splice(all ? 0 : i) };
    },
    takeActions: async () => {
      const i = phone.queue.findIndex(a => a.type === 'start');
      return { actions: phone.queue.splice(0, i === -1 ? phone.queue.length : i), lastId: phone.lastId };
    },
    addListener: async (_name, fn) => {
      phone.listeners.push(fn);
      return { remove: () => { phone.listeners = phone.listeners.filter(f => f !== fn); } };
    },
  },
  RestTimer: { session: async () => { phone.inSession++; }, setColor: async ({ color }) => { phone.notificationColor = color; } },
  FileSaver: { save: async ({ name, text }) => { phone.files.push({ name, text }); } },
  AppUpdater: { info: async () => ({ versionName: `1.0.${phone.versionCode}`, versionCode: phone.versionCode }), install: async ({ url }) => { phone.installed.push(url); return { status: 'installing' }; } },
};

/** El botón (o el gesto) de atrás del móvil. */
let backListener = null; // la app lo pide una vez y no lo suelta
export const pressBack = () => backListener?.();

const anything = (known = {}) => new Proxy(known, {
  get: (o, k) => (k === 'then' ? undefined : o[k] ?? (k === 'addListener' ? async () => ({ remove() {} }) : async () => ({}))),
});

export const Capacitor = {
  isNativePlatform: () => phone.native,
  getPlatform: () => (phone.native ? 'android' : 'web'),
};
export const registerPlugin = (name) => anything(plugins[name]);
// El de verdad es un paquete aparte: vi.mock('@capacitor/app', () => import('../fakes/capacitor'));
export const App = {
  addListener: async (name, fn) => { if (name === 'backButton') backListener = fn; return { remove: async () => {} }; },
};
