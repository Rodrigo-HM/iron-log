import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

// Las normas de CLAUDE.md → "Arquitectura", comprobadas.
const files = readdirSync('src', { recursive: true }).filter(f => /\.jsx?$/.test(f)).map(f => `src/${f}`);
const code = (f) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
const imports = (f) => [...code(f).matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)].map(m => (
  m[1].startsWith('.') ? path.posix.join(path.posix.dirname(f), m[1]) : m[1]));
const layer = (f) => f.split('/')[1];
const broken = (inside, bad) => files.filter(f => inside(layer(f), f)).flatMap(f => imports(f).filter(bad).map(i => `${f} → ${i}`));

describe('arquitectura', () => {
  it('domain solo usa domain: ni librerías, ni base de datos, ni pantallas', () => {
    expect(broken(l => l === 'domain', i => !i.startsWith('src/domain/'))).toEqual([]);
  });

  it('domain no toca el navegador ni la red', () => {
    const io = /\b(localStorage|sessionStorage|window|document|navigator|fetch)\b\s*[.(]/;
    expect(files.filter(f => layer(f) === 'domain' && io.test(code(f)))).toEqual([]);
  });

  it('adapters no usa pantallas', () => {
    expect(broken(l => l === 'adapters', i => /^src\/(views|components|hooks|App)/.test(i))).toEqual([]);
  });

  it('las pantallas no hablan con Supabase, Capacitor ni el almacenamiento: piden a adapters', () => {
    const ui = (l, f) => ['views', 'components', 'hooks'].includes(l) || f === 'src/App.jsx';
    expect(broken(ui, i => i === 'src/adapters/supabase' || /^@(supabase|capacitor)\//.test(i))).toEqual([]);
    // ErrorBoundary es la excepción: apunta el fallo aunque lo demás esté roto.
    const direct = files.filter(f => ui(layer(f), f) && /\blocalStorage\b/.test(code(f)));
    expect(direct).toEqual(['src/components/ErrorBoundary.jsx']);
  });

  it('las preguntas son nuestras (components/ask.jsx), no las del navegador o Android', () => {
    expect(files.filter(f => /(?<![\w.])(window\.)?(confirm|alert|prompt)\(/.test(code(f)))).toEqual([]);
  });

  it('cada archivo de domain tiene su prueba', () => {
    const tested = readdirSync('tests/domain').filter(f => f.endsWith('.test.js')).map(f => readFileSync(`tests/domain/${f}`, 'utf8')).join('\n');
    const missing = files.filter(f => layer(f) === 'domain').map(f => path.basename(f, '.js')).filter(n => !tested.includes(`src/domain/${n}'`));
    expect(missing).toEqual([]);
  });
});

it('para arrancar no hace falta nada de fuera: con la red colgada, una letra o un estilo de otra web dejan la pantalla en blanco', () => {
  const html = readFileSync('index.html', 'utf8');
  expect([...html.matchAll(/<(?:link|script)[^>]*https?:[^>]*>/g)].map(m => m[0])).toEqual([]);
});
