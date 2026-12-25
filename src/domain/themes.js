// ─── COLORES DE LA APP ──────────────────────────────────────────────────────
//
// El único sitio donde se definen. Para añadir uno, basta con otra línea aquí:
// Ajustes, el reloj y la notificación del descanso lo cogen solos.
// Cada uno son tres colores (60-30-10): el fondo y las tarjetas; el de apoyo
// (`second`), para lo ya hecho y para dónde estás; y el acento, solo para lo que
// toca ahora (Entrenar, hoy, el ✓ de la serie y el botón principal).
// El verde, el rojo y los del esfuerzo no están: significan algo y no cambian. El
// amarillo de aviso (`warn`) solo cambia donde el acento ya es amarillo.
// `watch`: el tono de la notificación, que puede ir sobre blanco, y de un reloj sin
// actualizar, que lleva la letra blanca. Al reloj de ahora le llegan los tres.

export const DEFAULT_THEME = 'naranja';

export const THEMES = [
  { id: 'naranja', name: 'Naranja', bg: '#121110', surface: '#1c1a19', surface2: '#282523', border: '#37322f', dim: '#aca59f', faint: '#968e84', second: '#e6cdb5', accent: '#ff4500', accentDim: '#cc3700', watch: '#ff4500' },
  { id: 'azul', name: 'Azul', bg: '#0f1318', surface: '#181e26', surface2: '#222b36', border: '#2d3846', dim: '#a4adb9', faint: '#8d98a8', second: '#a9cbe8', accent: '#ffd02e', accentDim: '#e0b41c', warn: '#ff9a5c', watch: '#2f6bff' },
  { id: 'violeta', name: 'Violeta', bg: '#12111a', surface: '#1c1a27', surface2: '#282539', border: '#37334c', dim: '#a9a6b8', faint: '#9691aa', second: '#c4b8f2', accent: '#ff7d5c', accentDim: '#e06344', watch: '#8b5cf6' },
  { id: 'rosa', name: 'Rosa', bg: '#161013', surface: '#21191d', surface2: '#2e232a', border: '#403139', dim: '#b5a6ae', faint: '#9f8d97', second: '#f2c4d6', accent: '#ff5c9e', accentDim: '#de4283', watch: '#ec4899' },
  { id: 'turquesa', name: 'Turquesa', bg: '#0d1414', surface: '#151f1f', surface2: '#1e2c2c', border: '#2a3c3c', dim: '#a0afae', faint: '#889a99', second: '#eadcbc', accent: '#1fd0c4', accentDim: '#17aba1', watch: '#0e9aa0' },
  { id: 'acero', name: 'Acero', bg: '#101214', surface: '#191c1f', surface2: '#25292d', border: '#343a40', dim: '#a6acb3', faint: '#90979f', second: '#c8d0d9', accent: '#5c9dff', accentDim: '#4080e0', watch: '#7c8ba1' },
];

export const themeById = (id) => THEMES.find(t => t.id === id) ?? THEMES.find(t => t.id === DEFAULT_THEME);

/** Los del reloj. El fondo no va: allí es siempre negro, que gasta menos. */
export const watchColors = (t) => ({ accent: t.accent, second: t.second, card: t.surface2 });

/** El Club, en gris y blanco para que se note que es otro lado. No cambia con el color elegido. */
export const CLUB_VARS = {
  '--bg': '#1d1d20', '--surface': '#2a2a2e', '--surface-2': '#38383d', '--border': '#434349',
  '--second': '#f5f5f5', '--second-rgb': '245, 245, 245', '--accent': '#f5f5f5', '--accent-dim': '#d4d4d4',
  '--text-dim': '#b0b0b0', '--text-faint': '#9a9a9f',
};
/** Círculos con la inicial de cada persona del Club. */
export const AVATARS = ['#f0a6c8', '#9cc9f5', '#f5d38a', '#a8e0c0', '#c9b5f5', '#f5b49c'];

const rgb = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ');

/** Variables de styles.css que cambian con el color. */
export function themeVars(id) {
  const t = themeById(id);
  return {
    '--bg': t.bg,
    '--surface': t.surface,
    '--surface-2': t.surface2,
    '--border': t.border,
    '--text-dim': t.dim,
    '--text-faint': t.faint,
    '--second': t.second,
    '--second-rgb': rgb(t.second),
    '--accent': t.accent,
    '--accent-dim': t.accentDim,
    '--yellow': t.warn ?? '#fbbf24',
  };
}
