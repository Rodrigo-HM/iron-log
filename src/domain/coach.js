// Los mensajes del entrenador, leídos: qué líneas son series, el semáforo de
// descarga, los apartados del informe y el resumen que sale en Inicio.

import { effortLabel } from './effort';

// "12 @8 · 11 @fallo" o "50×7 @9 · 41×8"
const SET_RE = /^(?:([\d,.]+)×)?(\d+)(?: @(\d+(?:\.\d+)?|fallo))?$/;
// @10 es el «Al límite» de los mensajes de antes; el fallo va con su nombre.
const EFFORT_BY_RPE = { 7: 'easy', 8: 'good', 9: 'hard', 10: 'limit', fallo: 'fail' };

/** Las series de una línea, o null si no es una línea de series. */
export function parseSets(line) {
  const parts = line.trim().split(' · ').map(p => SET_RE.exec(p));
  if (parts.length < 2 || parts.some(p => !p)) return null;
  return parts.map(([, kg, reps, rpe]) => ({ kg, reps, effort: EFFORT_BY_RPE[rpe] ? [EFFORT_BY_RPE[rpe], effortLabel(EFFORT_BY_RPE[rpe])] : null }));
}

export const LIGHT_RE = /^Semáforo:\s*(verde|ámbar|rojo|sin datos)\b\s*[·:.–-]?\s*(.*)$/i;

/** En el informe semanal "**Título.** texto" abre apartado, igual que "### Título". */
export const weeklySections = (body) => (body ?? '').split('\n').map(line => {
  const m = /^\*\*([^*]+?)[.:]?\*\*[.:]?\s*(.*)$/.exec(line);
  if (!m) return line;
  return `### ${m[1]}${m[2] ? `\n${m[2][0].toUpperCase()}${m[2].slice(1)}` : ''}`;
}).join('\n');

const plainLine = (line) => line.replace(/\*\*/g, '').replace(/^\s*[-•]\s+/, '').trim();
const isText = (line) => line.trim() && !/^#/.test(line) && !/^Base: /.test(line) && !LIGHT_RE.test(line) && !parseSets(line);

/** Lo importante de un mensaje: la frase de entrada y el primer apartado con texto. */
export function digest({ kind, body }) {
  const lines = (kind === 'weekly' ? weeklySections(body) : body ?? '').split('\n');
  const first = lines.findIndex(l => /^###\s/.test(l));
  const lead = lines.slice(0, first < 0 ? lines.length : first).find(isText);
  let title = null;
  let point = null;
  for (const line of first < 0 ? [] : lines.slice(first)) {
    if (/^###\s/.test(line)) title = plainLine(line.replace(/^###\s+/, ''));
    else if (isText(line)) { point = { title, text: plainLine(line) }; break; }
  }
  return { lead: lead ? plainLine(lead) : null, point };
}
