// Lo que se guarda solo en este móvil: interruptores de Ajustes, color y última
// pantalla. Las claves no se cambian: ya están en los móviles instalados.

const TOGGLES = {
  targets: 'program_targets_enabled',
  live: 'live_tips_enabled',
  warmup: 'warmup_sets_enabled',
  spotify: 'spotify_enabled',
};
const THEME = 'iron_log_theme';
const TAB = 'iron_log_tab';
const DAY = 'iron_log_session_day';
const WEEK = 'iron_log_week_seen';

const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, String(value));
  } catch {}
};

/** Interruptor ('targets', 'live', 'warmup' o 'spotify'): encendido si no se ha apagado. */
export const isOn = (name) => read(TOGGLES[name]) !== 'false';
export const setOn = (name, on) => write(TOGGLES[name], on ? 'true' : 'false');

export const savedTheme = () => read(THEME);
export const saveTheme = (id) => write(THEME, id);

/** Última pantalla: { tab, day } (`day`, el del entreno abierto o null). */
export function lastScreen() {
  const day = read(DAY);
  return { tab: read(TAB) ?? 'home', day: day === null ? null : Number(day) };
}
export function rememberScreen(tab, day = null) {
  write(TAB, tab);
  write(DAY, day);
}

/** Los días entrenados que ya se vieron marcados en Inicio (null: aún no se ha mirado). */
export const weekSeen = () => read(WEEK)?.split(',') ?? null;
export const setWeekSeen = (dates) => write(WEEK, dates.join(','));
