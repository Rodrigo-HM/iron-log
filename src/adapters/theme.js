// Pinta el color elegido (domain/themes.js) y lo recuerda en este móvil. Al reloj
// le llega con el menú (App → buildWatchMenu).

import { themeById, themeVars } from '../domain/themes';
import { savedTheme, saveTheme } from './preferences';
import { setNotificationColor } from './restTimer';

export const currentTheme = () => themeById(savedTheme());

/** Al abrir la app, antes de pintar nada. */
export function startTheme() {
  const theme = currentTheme();
  for (const [name, value] of Object.entries(themeVars(theme.id))) document.documentElement.style.setProperty(name, value);
  setNotificationColor(theme.accent);
}

export function chooseTheme(id) {
  saveTheme(id);
  startTheme();
}
