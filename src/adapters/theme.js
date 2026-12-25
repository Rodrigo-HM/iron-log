// Pinta el color elegido (domain/themes.js) y lo recuerda en este móvil. Al reloj
// le llega con el menú (App → buildWatchMenu).

import { CLUB_VARS, themeById, themeVars } from '../domain/themes';
import { savedTheme, saveTheme } from './preferences';
import { setNotificationColor } from './restTimer';

export const currentTheme = () => themeById(savedTheme());

/** Al abrir la app, antes de pintar nada. */
export function startTheme() {
  const theme = currentTheme();
  for (const [name, value] of Object.entries(themeVars(theme.id))) document.documentElement.style.setProperty(name, value);
  setNotificationColor(theme.accent);
}

/** Los colores del lado en el que se está. En el Club, el disco y IRON/LOG siguen con el tuyo (`--disc`). */
export function paintSide(club) {
  const { style } = document.documentElement;
  const { id, accent } = currentTheme();
  Object.keys(CLUB_VARS).forEach(name => style.removeProperty(name));
  style.removeProperty('--disc');
  const vars = club ? { ...CLUB_VARS, '--disc': accent } : themeVars(id);
  for (const [name, value] of Object.entries(vars)) style.setProperty(name, value);
}

export function chooseTheme(id) {
  saveTheme(id);
  startTheme();
}
