import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isOn, lastScreen, rememberScreen, setOn } from '../../src/adapters/preferences';
import { chooseTheme, currentTheme, startTheme } from '../../src/adapters/theme';
import { phone, resetPhone } from '../fakes/capacitor';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
beforeEach(() => resetPhone());

const css = (name) => document.documentElement.style.getPropertyValue(name);

describe('interruptores de Ajustes', () => {
  it('todos encendidos hasta que se apagan', () => {
    for (const name of ['targets', 'live', 'warmup', 'spotify']) {
      expect(isOn(name)).toBe(true);
      setOn(name, false);
      expect(isOn(name)).toBe(false);
      setOn(name, true);
      expect(isOn(name)).toBe(true);
    }
  });

  it('respeta lo que ya había guardado en el móvil la versión anterior', () => {
    for (const key of ['program_targets_enabled', 'live_tips_enabled', 'warmup_sets_enabled', 'spotify_enabled']) localStorage.setItem(key, 'false');
    expect(['targets', 'live', 'warmup', 'spotify'].map(isOn)).toEqual([false, false, false, false]);
  });
});

describe('última pantalla', () => {
  it('empieza en Inicio y recuerda pestaña y día', () => {
    expect(lastScreen()).toEqual({ tab: 'home', day: null });
    rememberScreen('session', 0);
    expect(lastScreen()).toEqual({ tab: 'session', day: 0 });
    rememberScreen('history');
    expect(lastScreen()).toEqual({ tab: 'history', day: null });
  });
});

describe('color elegido', () => {
  it('sin elegir, naranja', () => {
    startTheme();
    expect(currentTheme().id).toBe('naranja');
    expect(css('--accent')).toBe('#ff4500');
  });

  it('elegir uno lo pinta, lo guarda y lo pasa a la notificación del descanso', () => {
    chooseTheme('azul');
    expect(css('--accent')).toBe('#ffd02e');
    expect(css('--second-rgb')).toBe('169, 203, 232');
    expect(phone.notificationColor).toBe('#2f6bff'); // la notificación, con el tono que se lee sobre blanco
    document.documentElement.removeAttribute('style');
    startTheme(); // al volver a abrir la app
    expect(css('--accent')).toBe('#ffd02e');
  });

  it('si lo guardado ya no existe, naranja', () => {
    localStorage.setItem('iron_log_theme', 'fucsia');
    startTheme();
    expect(css('--accent')).toBe('#ff4500');
  });
});
