import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { AVATARS, CLUB_VARS, DEFAULT_THEME, THEMES, themeById, themeVars, watchColors } from '../../src/domain/themes';

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe('colores de la app', () => {
  it('hay 6, con el naranja de siempre por defecto', () => {
    expect(THEMES.map(t => t.id)).toEqual(['naranja', 'azul', 'violeta', 'rosa', 'turquesa', 'acero']);
    expect(DEFAULT_THEME).toBe('naranja');
    expect(themeById('naranja').accent).toBe('#ff4500');
  });

  it('un color desconocido (o ninguno) es el de por defecto', () => {
    for (const id of [null, undefined, '', 'fucsia']) expect(themeById(id).id).toBe('naranja');
  });

  it('styles.css arranca con las mismas variables que el color por defecto', () => {
    const root = readFileSync('src/styles/styles.css', 'utf8').match(/:root\s*\{([^}]*)\}/)[1];
    for (const [name, value] of Object.entries(themeVars('naranja'))) expect(root).toContain(`${name}: ${value};`);
  });

  it('cada color cambia todas las variables', () => {
    const names = Object.keys(themeVars('naranja'));
    for (const t of THEMES) {
      expect(Object.keys(themeVars(t.id))).toEqual(names);
      expect(themeVars(t.id)['--accent']).toBe(t.accent);
    }
    expect(themeVars('naranja')['--second-rgb']).toBe('230, 205, 181');
  });

  it('fondo, apoyo y acento: tres colores distintos que se leen bien', () => {
    for (const t of THEMES) {
      const vars = themeVars(t.id);
      const on = (name, back) => contrast(vars[name], vars[back]);
      for (const back of ['--bg', '--surface', '--surface-2']) {
        for (const name of ['--second', '--text-dim', '--text-faint', '--yellow']) expect(on(name, back), `${t.id} ${name} ${back}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast('#f5f5f5', vars[back]), t.id).toBeGreaterThanOrEqual(12);
      }
      for (const name of ['--accent', '--second']) expect(contrast('#0a0a0a', vars[name]), `letra negra, ${t.id} ${name}`).toBeGreaterThanOrEqual(5.5);
    }
    for (const part of ['bg', 'second', 'accent']) expect(new Set(THEMES.map(t => t[part])).size, part).toBe(THEMES.length);
  });

  it('la notificación y un reloj sin actualizar llevan otro tono: allí la letra es blanca, o el fondo claro', () => {
    for (const t of THEMES) expect(contrast('#ffffff', t.watch), t.id).toBeGreaterThanOrEqual(3);
  });

  it('al reloj le llegan los tres, y se leen sobre su fondo negro', () => {
    expect(watchColors(themeById('azul'))).toEqual({ accent: '#ffd02e', second: '#a9cbe8', card: '#222b36' });
    for (const t of THEMES) for (const name of ['accent', 'second']) expect(contrast(watchColors(t)[name], '#000000'), t.id).toBeGreaterThanOrEqual(5);
  });

  it('el acento es solo para lo que toca ahora; lo demás va con el de apoyo', () => {
    const css = readFileSync('src/styles/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*var\(--accent[^{}]*)\}/g)].map(m => m[1].trim());
    expect(rules.length).toBeLessThanOrEqual(24);
    for (const quiet of ['.tab.active', '.home-day.done b', '.home-title button', '.home-card.using', '.chip.active']) expect(rules).not.toContain(quiet);
    for (const loud of ['.start-session-btn', '.big-btn', '.sheet-done', '.set-block.set-active .set-done-btn']) expect(rules).toContain(loud);
  });

  it('en el Club se lee bien, y los círculos de los nombres también', () => {
    expect(contrast(CLUB_VARS['--text-dim'], CLUB_VARS['--surface'])).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#0a0a0a', CLUB_VARS['--accent'])).toBeGreaterThanOrEqual(7);
    expect(CLUB_VARS['--bg']).not.toBe('#0a0a0a');
    for (const color of AVATARS) expect(contrast('#0a0a0a', color), color).toBeGreaterThanOrEqual(7);
  });

  it('nadie escribe el naranja a mano: solo themes.js y el arranque de styles.css', () => {
    const files = readdirSync('src', { recursive: true }).map(f => `src/${f}`).filter(f => /\.(jsx?|css)$/.test(f));
    const found = files.flatMap(f => (readFileSync(f, 'utf8').match(/#ff4500/gi) ?? []).map(() => f));
    expect(found.sort()).toEqual(['src/domain/themes.js', 'src/domain/themes.js', 'src/styles/styles.css']);
  });
});
