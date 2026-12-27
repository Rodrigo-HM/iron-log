// ─── RÉCORDS ────────────────────────────────────────────────────────────────
//
// Una sola regla para el momento (la franja del descanso), el resumen al
// terminar y el comentario: más reps que nunca con ese peso o con más, dentro
// del rango del ejercicio y con al menos 3 entrenos antes. Solo informa: no
// cambia el objetivo (target.js) ni los avisos (live.js).

import { otherMachine, sameMachine, sessionPoint, usesBodyweight } from './progress';
import { fmtKg } from './target';

const MIN_SESSIONS = 3;
const BODY = 70; // en lastrados, solo para ver si un salto es creíble; no hace falta el peso exacto

const num = (v) => parseFloat(String(v ?? '').replace(',', '.'));
const clean = (sets) => (sets ?? []).map(s => ({ kg: num(s.kg), reps: num(s.reps) })).filter(s => !isNaN(s.kg) && s.reps > 0);

/** Las reps mínimas de esa serie. */
function lowest(def, set) {
  const range = def?.scheme === 'topback' ? (set.isTopSet ? def.topReps : def.backReps) : def?.reps;
  return range?.[0] ?? 1;
}

/**
 * Si la serie `si` de hoy es récord: { kg, reps, was, here }; si no, null.
 * `history`: los entrenos de antes, del más reciente al más antiguo y sin descargas.
 *   was   la mejor de antes con ese peso o más, { kg, reps }; null si es un peso nuevo
 *   here  solo lo es con la máquina de ahora: en otra ya movió más
 */
export function setRecord({ def, name, history, sets, si }) {
  if (!sets[si]) return null; // se ha quitado
  const [now] = clean([sets[si]]);
  if (!now || now.reps < lowest(def, sets[si])) return null;

  const body = usesBodyweight(name) ? BODY : 0;
  const all = [...history].reverse().map(h => ({ ...sessionPoint({ ...h, name }, body), done: clean(h.sets) })).filter(p => p.done.length && p.date);
  const points = def?.loadType === 'machine' ? sameMachine(all) : all;
  if (points.length < MIN_SESSIONS) return null;
  const today = { load: now.kg + body };
  if (now.kg + body > points[points.length - 1].load && otherMachine(points[points.length - 1], today)) return null; // otra máquina, o un número mal puesto

  const beats = (s) => s.kg >= now.kg && s.reps >= now.reps;
  const before = [...points.flatMap(p => p.done), ...clean(sets.slice(0, si))];
  if (before.some(beats)) return null;
  const was = before.filter(s => s.kg >= now.kg).sort((a, b) => b.reps - a.reps || a.kg - b.kg)[0] ?? null;
  return { ...now, was, here: points.length < all.length && all.some(p => p.done.some(s => s.kg >= now.kg)) };
}

/** El mejor de las series de hoy (más peso y, a igual peso, más reps), o null. */
export function bestRecord({ sets, ...rest }) {
  return sets.map((_, si) => setRecord({ ...rest, sets, si })).filter(Boolean)
    .sort((a, b) => b.kg - a.kg || b.reps - a.reps)[0] ?? null;
}

/** Qué ha superado: "primera vez con 64 kg", "tu mejor con 60 kg eran 9 reps". */
export function recordText({ kg, reps, was, here }) {
  if (!was) return here ? 'más que nunca en esta máquina' : `primera vez con ${fmtKg(kg)} kg`;
  if (was.kg !== kg) return `primeras ${reps} reps con ${fmtKg(kg)} kg`;
  return `tu mejor${kg ? ` con ${fmtKg(kg)} kg` : ''} ${was.reps === 1 ? 'era 1 rep' : `eran ${was.reps} reps`}`;
}
