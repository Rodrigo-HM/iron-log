// ─── COLORES DE LA APP ──────────────────────────────────────────────────────
//
// El único sitio donde se definen. Para añadir uno, basta con otra línea aquí:
// Ajustes, el reloj y la notificación del descanso lo cogen solos.
// El verde, el amarillo, el rojo y los del esfuerzo no están: significan algo
// (hecho, aviso, borrar, lo dura que fue la serie) y no cambian con el color.

export const DEFAULT_THEME = 'naranja';

const theme = (id, name, accent, accentDim, surface, surface2, border) => ({ id, name, accent, accentDim, surface, surface2, border });

export const THEMES = [
  theme('naranja', 'Naranja', '#ff4500', '#cc3700', '#141414', '#1c1c1c', '#262626'),
  theme('azul', 'Azul', '#2f6bff', '#1d52d6', '#10151f', '#161d2a', '#212c3f'),
  theme('violeta', 'Violeta', '#8b5cf6', '#7040e0', '#16121f', '#1e182b', '#2d2440'),
  theme('rosa', 'Rosa', '#ec4899', '#c92f7c', '#1c1118', '#261722', '#3a2232'),
  theme('turquesa', 'Turquesa', '#0e9aa0', '#0b7c81', '#0e1819', '#142223', '#1d3335'),
  theme('acero', 'Acero', '#7c8ba1', '#64748b', '#14161a', '#1c1f25', '#2a2f38'),
];

export const themeById = (id) => THEMES.find(t => t.id === id) ?? THEMES.find(t => t.id === DEFAULT_THEME);

/** El Club, en gris y blanco para que se note que es otro lado. No cambia con el color elegido. */
export const CLUB_VARS = {
  '--bg': '#1d1d20', '--surface': '#2a2a2e', '--surface-2': '#38383d', '--border': '#434349',
  '--accent': '#f5f5f5', '--accent-rgb': '245, 245, 245', '--accent-dim': '#d4d4d4',
  '--text-dim': '#b0b0b0', '--text-faint': '#9a9a9f',
};
/** Círculos con la inicial de cada persona del Club. */
export const AVATARS = ['#f0a6c8', '#9cc9f5', '#f5d38a', '#a8e0c0', '#c9b5f5', '#f5b49c'];

const rgb = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ');

/** Variables de styles.css que cambian con el color. */
export function themeVars(id) {
  const t = themeById(id);
  return {
    '--surface': t.surface,
    '--surface-2': t.surface2,
    '--border': t.border,
    '--accent': t.accent,
    '--accent-rgb': rgb(t.accent),
    '--accent-dim': t.accentDim,
  };
}
