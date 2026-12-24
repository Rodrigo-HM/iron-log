// Pone los dibujos de las fichas: baja de RepDB los que falten, hace los nuestros
// (dibujos-propios.mjs) y borra los que ya no se usan.
//   node scripts/dibujos.mjs
// Los de RepDB se usan con su licencia gratuita (dentro de la app y citándolo; ver README). Antes de
// dejar uno, mira que enseñe bien el recorrido: se hicieron con ayuda de IA y algunos fallan.
import { existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import sharp from 'sharp';
import { createServer } from 'vite';
import { OWN_DRAWINGS } from './dibujos-propios.mjs';

const FROM = 'https://raw.githubusercontent.com/sergei-argutin/exercise-dataset/main/images/flat';
const DIR = 'public/exercises';

const vite = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { GUIDES } = await vite.ssrLoadModule('/src/domain/exercise-guide.js');
await vite.close();

mkdirSync(DIR, { recursive: true });
const images = [...new Set(Object.values(GUIDES).map(g => g.image).filter(Boolean))];
const own = images.filter(i => i in OWN_DRAWINGS).flatMap(i => OWN_DRAWINGS[i].map((svg, n) => [`${i}-${n + 1}.webp`, svg]));
const files = new Map(images.filter(i => !(i in OWN_DRAWINGS)).flatMap(i => [[`${i}-1.webp`, `${i}-start`], [`${i}-2.webp`, `${i}-peak`]]));
for (const f of readdirSync(DIR)) if (f.endsWith('.webp') && !files.has(f) && !own.some(([file]) => file === f)) unlinkSync(`${DIR}/${f}`);
for (const [file, source] of files) {
  if (existsSync(`${DIR}/${file}`)) continue;
  const res = await fetch(`${FROM}/${source}.webp`);
  if (!res.ok) throw new Error(`${source}: ${res.status}`);
  await sharp(Buffer.from(await res.arrayBuffer())).resize(400).webp({ quality: 80 }).toFile(`${DIR}/${file}`);
}
for (const [file, svg] of own) await sharp(Buffer.from(svg)).resize(400).webp({ quality: 80 }).toFile(`${DIR}/${file}`);
console.log(`${files.size + own.length} dibujos en ${DIR}`);
