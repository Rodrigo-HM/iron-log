// Las rutinas del catálogo y cuál recomendar según el cuestionario.
// Editar una rutina, en routine.js. Pantallas: src/components/routine/.
// Los motivos y sus fuentes, en el repo entrenador (investigacion/2026-12-25-rutinas-y-cuestionario.md).

import { EXERCISE_LIBRARY, similarExercises } from './exercise-library';
import { dayMinutes, exampleRoutine, inferFocus, totalSets, weeklySets } from './routine';

const LIBRARY = Object.fromEntries(EXERCISE_LIBRARY.map(e => [e.name, e]));

// ─── Catálogo ────────────────────────────────────────────────────────────

// Cada día: nombre y 'Ejercicio series'. Las reps salen de la biblioteca.
// `starter`: para quien nunca ha entrenado. `glute`: ya da prioridad al glúteo.
export const catalog = [
  { id: 'empezar2', name: 'Empezar', starter: true, why: 'Todo el cuerpo los dos días, casi todo en máquinas.', days: [
    ['Cuerpo A', 'Prensa 3', 'Press banca máquina 3', 'Jalón al pecho en polea 3', 'Femoral sentado 3', 'Elevaciones laterales mancuerna 3', 'Crunch máquina 2'],
    ['Cuerpo B', 'Hip Thrust máquina 3', 'Remo sentado máquina 3', 'Press inclinado máquina 3', 'Extensión cuádriceps 3', 'Femoral tumbado 2', 'Curl mancuernas 2', 'Extensión tríceps cuerda 2'],
  ] },
  { id: 'empezar3', name: 'Empezar', starter: true, why: 'Todo el cuerpo los tres días, casi todo en máquinas.', days: [
    ['Cuerpo A', 'Prensa 3', 'Press banca máquina 3', 'Jalón al pecho en polea 3', 'Femoral sentado 2', 'Elevaciones laterales mancuerna 3'],
    ['Cuerpo B', 'Hip Thrust máquina 3', 'Remo sentado máquina 3', 'Press hombro máquina 2', 'Extensión cuádriceps 2', 'Curl mancuernas 2', 'Extensión tríceps cuerda 2'],
    ['Cuerpo C', 'Prensa 2', 'Press inclinado máquina 3', 'Remo sentado polea 3', 'Femoral tumbado 3', 'Gemelo máquina 2', 'Crunch máquina 2'],
  ] },
  { id: 'empezarg2', name: 'Empezar, glúteo y pierna', starter: true, glute: true, why: 'Todo el cuerpo los dos días, con más glúteo. Casi todo en máquinas.', days: [
    ['Cuerpo A', 'Hip Thrust máquina 4', 'Prensa 3', 'Press banca máquina 3', 'Jalón al pecho en polea 3', 'Femoral sentado 2', 'Elevaciones laterales mancuerna 3'],
    ['Cuerpo B', 'Hip Thrust máquina 4', 'Remo sentado máquina 3', 'Press inclinado máquina 3', 'Extensión cuádriceps 3', 'Femoral tumbado 2', 'Curl mancuernas 2', 'Extensión tríceps cuerda 2'],
  ] },
  { id: 'empezarg3', name: 'Empezar, glúteo y pierna', starter: true, glute: true, why: 'Dos días de glúteo y pierna y uno de parte de arriba. Casi todo en máquinas.', days: [
    ['Glúteo y pierna A', 'Hip Thrust máquina 4', 'Prensa 3', 'Jalón al pecho en polea 3', 'Femoral sentado 2', 'Abductores máquina 2'],
    ['Parte de arriba', 'Press banca máquina 3', 'Remo sentado máquina 3', 'Press hombro máquina 2', 'Elevaciones laterales mancuerna 3', 'Curl mancuernas 3', 'Extensión tríceps cuerda 3'],
    ['Glúteo y pierna B', 'Hip Thrust máquina 4', 'Press inclinado máquina 3', 'Extensión cuádriceps 3', 'Femoral tumbado 2', 'Abductores máquina 2'],
  ] },
  { id: 'entero2', name: 'Cuerpo entero', why: 'Todo el cuerpo los dos días.', days: [
    ['Cuerpo A', 'Sentadilla 4', 'Press banca 4', 'Remo sentado polea 3', 'Femoral sentado 3', 'Elevaciones laterales mancuerna 4', 'Curl mancuernas 3'],
    ['Cuerpo B', 'Peso muerto rumano 3', 'Jalón al pecho en polea 4', 'Press inclinado mancuernas 3', 'Hip Thrust 3', 'Extensión cuádriceps 3', 'Extensión tríceps por encima polea 3'],
  ] },
  { id: 'entero3', name: 'Cuerpo entero', why: 'Todo el cuerpo los tres días.', days: [
    ['Cuerpo A', 'Sentadilla 4', 'Press banca 4', 'Remo sentado polea 3', 'Femoral sentado 3', 'Elevaciones laterales mancuerna 3'],
    ['Cuerpo B', 'Peso muerto rumano 3', 'Jalón al pecho en polea 4', 'Press hombro máquina 3', 'Extensión cuádriceps 3', 'Curl mancuernas 3', 'Extensión tríceps por encima polea 3'],
    ['Cuerpo C', 'Prensa 3', 'Press inclinado mancuernas 4', 'Remo pecho apoyado mancuernas 3', 'Hip Thrust 3', 'Pájaros máquina 2', 'Gemelo de pie 3'],
  ] },
  { id: 'torso4', name: 'Torso y pierna', why: 'Dos días de parte de arriba y dos de pierna.', days: [
    ['Torso A', 'Press banca 4', 'Remo sentado polea 4', 'Press hombro máquina 2', 'Jalón al pecho en polea 2', 'Curl mancuernas 3', 'Extensión tríceps cuerda 3'],
    ['Pierna A', 'Sentadilla 4', 'Femoral sentado 4', 'Prensa 3', 'Gemelo de pie 4', 'Crunch polea 3'],
    ['Torso B', 'Press inclinado mancuernas 4', 'Jalón al pecho en polea 4', 'Aperturas máquina 3', 'Elevaciones laterales mancuerna 4', 'Pájaros máquina 2', 'Curl inclinado mancuerna 2', 'Extensión tríceps por encima polea 3'],
    ['Pierna B', 'Peso muerto rumano 4', 'Hip Thrust 3', 'Extensión cuádriceps 4', 'Femoral tumbado 3', 'Gemelo sentado 3'],
  ] },
  { id: 'mixta5', name: 'Torso, pierna y empuje-tirón', why: 'Un día de torso, uno de empuje, uno de tirón y dos de pierna.', days: [
    ['Torso', 'Press banca 4', 'Remo sentado polea 4', 'Press hombro máquina 3', 'Jalón al pecho en polea 3', 'Elevaciones laterales mancuerna 3'],
    ['Pierna A', 'Sentadilla 4', 'Femoral sentado 4', 'Prensa 3', 'Gemelo de pie 4'],
    ['Empuje', 'Press inclinado mancuernas 4', 'Aperturas máquina 3', 'Elevaciones laterales polea 4', 'Extensión tríceps por encima polea 4'],
    ['Tirón', 'Jalón agarre supino 3', 'Remo pecho apoyado mancuernas 4', 'Pájaros máquina 3', 'Curl inclinado mancuerna 4', 'Curl martillo mancuernas 2'],
    ['Pierna B', 'Peso muerto rumano 4', 'Hip Thrust 3', 'Extensión cuádriceps 4', 'Femoral tumbado 3', 'Gemelo sentado 3'],
  ] },
  { id: 'ppl6', name: 'Empuje, tirón y pierna', why: 'Empuje, tirón y pierna, dos vueltas por semana.', days: [
    ['Empuje A', 'Press banca 4', 'Press hombro máquina 3', 'Aperturas máquina 3', 'Elevaciones laterales mancuerna 3', 'Extensión tríceps cuerda 3'],
    ['Tirón A', 'Jalón agarre supino 3', 'Remo sentado polea 3', 'Pájaros máquina 3', 'Curl mancuernas 3'],
    ['Pierna A', 'Sentadilla 4', 'Femoral sentado 3', 'Prensa 3', 'Gemelo de pie 4'],
    ['Empuje B', 'Press inclinado mancuernas 4', 'Elevaciones laterales polea 3', 'Cruce de poleas 2', 'Extensión tríceps por encima polea 3'],
    ['Tirón B', 'Jalón al pecho en polea 3', 'Remo pecho apoyado mancuernas 3', 'Face pull 2', 'Curl inclinado mancuerna 3', 'Curl martillo mancuernas 2'],
    ['Pierna B', 'Peso muerto rumano 4', 'Hip Thrust 3', 'Extensión cuádriceps 4', 'Femoral tumbado 3', 'Gemelo sentado 3'],
  ] },
  { id: 'gluteo3', name: 'Glúteo y pierna', glute: true, why: 'Dos días de glúteo y pierna y uno de parte de arriba.', days: [
    ['Glúteo A', 'Hip Thrust 4', 'Sentadilla 3', 'Femoral sentado 3', 'Abductores máquina 3', 'Jalón al pecho en polea 3'],
    ['Torso', 'Press inclinado mancuernas 4', 'Remo sentado polea 4', 'Press hombro máquina 3', 'Elevaciones laterales mancuerna 3', 'Curl mancuernas 3', 'Extensión tríceps cuerda 2'],
    ['Glúteo B', 'Peso muerto rumano 4', 'Sentadilla búlgara mancuernas 3', 'Extensión cuádriceps 3', 'Patada de glúteo polea 3', 'Press banca máquina 3', 'Gemelo de pie 3'],
  ] },
  { id: 'gluteo4', name: 'Glúteo y pierna', glute: true, why: 'Dos días de glúteo y pierna y dos de parte de arriba, el último con algo más de glúteo.', days: [
    ['Glúteo A', 'Hip Thrust 4', 'Prensa 3', 'Femoral sentado 3', 'Abductores máquina 3', 'Gemelo de pie 3'],
    ['Torso A', 'Press banca máquina 4', 'Jalón al pecho en polea 4', 'Press hombro máquina 3', 'Curl mancuernas 3', 'Extensión tríceps cuerda 3'],
    ['Glúteo B', 'Peso muerto rumano 4', 'Sentadilla búlgara mancuernas 3', 'Extensión cuádriceps 3', 'Hip Thrust máquina 3', 'Crunch polea 3'],
    ['Torso B y glúteo', 'Remo sentado polea 4', 'Press inclinado mancuernas 4', 'Elevaciones laterales mancuerna 3', 'Pájaros máquina 2', 'Patada de glúteo polea 3'],
  ] },
  { id: 'gluteo5', name: 'Glúteo y pierna', glute: true, why: 'Tres días de glúteo y pierna y dos de parte de arriba.', days: [
    ['Glúteo A', 'Hip Thrust 4', 'Prensa 3', 'Femoral sentado 3', 'Abductores máquina 3'],
    ['Torso A', 'Press banca máquina 4', 'Jalón al pecho en polea 4', 'Press hombro máquina 3', 'Curl mancuernas 3', 'Extensión tríceps cuerda 3'],
    ['Cuádriceps', 'Sentadilla 4', 'Extensión cuádriceps 3', 'Aductor máquina 2', 'Gemelo de pie 4', 'Crunch polea 3'],
    ['Torso B', 'Remo sentado polea 4', 'Press inclinado mancuernas 4', 'Elevaciones laterales mancuerna 4', 'Pájaros máquina 3', 'Curl polea 2'],
    ['Glúteo B', 'Peso muerto rumano 4', 'Hip Thrust máquina 3', 'Sentadilla búlgara mancuernas 3', 'Patada de glúteo polea 3'],
  ] },
  { id: 'ejemplo5', name: 'Push, pull, pierna y máquinas', why: 'La de ejemplo, con serie principal pesada en los básicos.', make: exampleRoutine },
];

/** Básicos en series iguales; quien quiera serie principal la pone en el editor. Aislamientos, 1:30 de descanso. */
function exercise(name, sets, starter) {
  const def = LIBRARY[name];
  return {
    name, type: def.type, loadType: def.loadType, sets, reps: def.reps, scheme: null,
    restBetweenSets: def.type === 'iso' ? 90 : 150, ...(starter ? { targetRpe: [8] } : {}),
  };
}

function planDays(plan) {
  if (plan.make) return plan.make().days;
  return plan.days.map(([name, ...list]) => {
    const exercises = list.map(t => exercise(t.slice(0, -2), Number(t.slice(-1)), plan.starter));
    return { name, focus: inferFocus(exercises), exercises };
  });
}

/** Una rutina del catálogo, lista para guardar. */
export function planRoutine(plan) {
  const days = planDays(plan);
  return { name: `${plan.name} · ${days.length} días`, days };
}

/** De cuál del catálogo salió una rutina guardada; undefined si se la hizo él. */
export const planOf = (routine) => catalog.find(p => planRoutine(p).name === routine.name.replace(/ \(\d+\)$/, ''));

/** El catálogo por tipos: `options`, sus variantes de menos a más días. */
export const planTypes = [...new Set(catalog.map(p => p.name))].map(name => ({
  name,
  options: catalog.filter(p => p.name === name).map(plan => ({ plan, routine: planRoutine(plan) })).sort((a, b) => a.routine.days.length - b.routine.days.length),
}));

const WEEKDAYS = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
const LOWER = ['Cuádriceps', 'Femoral', 'Glúteo', 'Gemelo', 'Aductores', 'Abductores'];

/** Qué mitad del cuerpo toca un día. Menos de una cuarta parte de las series no lo cambia. */
function dayPart(day) {
  const sum = { upper: 0, lower: 0 };
  for (const e of day.exercises) if (muscleOf(e) !== 'Abdomen') sum[LOWER.includes(muscleOf(e)) ? 'lower' : 'upper'] += totalSets(e);
  const least = (sum.upper + sum.lower) / 4;
  return sum.lower < least ? 'upper' : sum.upper < least ? 'lower' : 'both';
}

/** Un reparto posible de lunes a domingo: 'upper' | 'lower' | 'both', o null si se descansa. */
export function weekSpread(days) {
  const at = WEEKDAYS[days.length] ?? [];
  return Array.from({ length: 7 }, (_, i) => (at.includes(i) ? dayPart(days[at.indexOf(i)]) : null));
}

// ─── Cuestionario ────────────────────────────────────────────────────────

export const LEVELS = [
  { id: 'new', label: 'Nunca, o lo dejé hace mucho' },
  { id: 'mid', label: 'Menos de un año seguido' },
  { id: 'old', label: 'Más de un año seguido' },
];
export const FOCUS = [
  { id: 'Glúteo', label: 'Glúteo y pierna', muscles: ['Glúteo'] },
  { id: 'Pecho', label: 'Pecho', muscles: ['Pecho'] },
  { id: 'Espalda', label: 'Espalda', muscles: ['Espalda'] },
  { id: 'Hombro', label: 'Hombro', muscles: ['Hombro'] },
  { id: 'Brazos', label: 'Brazos', muscles: ['Bíceps', 'Tríceps'] },
];
/** Los que se ofrecen para evitar, con barra; el resto, con el buscador. */
export const AVOID = ['Sentadilla', 'Peso muerto rumano', 'Press banca', 'Hip Thrust'];
/** Cuántas prioridades y cuántos músculos débiles se pueden marcar. */
export const MAX = 2;

/** Músculos débiles que se pueden marcar: entre las dos preguntas, no más que días. */
export const maxWeak = ({ days, focus }) => Math.max(0, Math.min(MAX, days - focus.length));

/** Marca o desmarca `x`; al llegar a `max` no entra otra. */
export const toggle = (list, x, max = Infinity) => (list.includes(x) ? list.filter(y => y !== x) : list.length < max ? [...list, x] : list);

// ─── Recomendar ──────────────────────────────────────────────────────────

const MAX_MINUTES = 75;
const MIN_SETS = 6;       // por músculo a la semana: de ahí no se quita…
const LAST_MIN = 5;       // …salvo que el día siga sin caber en MAX_MINUTES
const STARTER_DAYS = 3;
const BY_DAYS = { 2: 'entero2', 3: 'entero3', 4: 'torso4', 5: 'mixta5', 6: 'ppl6' };

/** El segundo ejercicio de un músculo débil que solo se entrena un día. */
const EXTRA = {
  Pecho: ['Aperturas máquina', 'Press inclinado máquina'], Espalda: ['Remo sentado máquina', 'Jalón al pecho en polea'],
  Hombro: ['Elevaciones laterales polea', 'Pájaros máquina'], Bíceps: ['Curl polea', 'Curl inclinado mancuerna'],
  Tríceps: ['Extensión tríceps por encima polea', 'Extensión tríceps cuerda'], Cuádriceps: ['Extensión cuádriceps', 'Prensa'],
  Femoral: ['Femoral sentado', 'Femoral tumbado'], Glúteo: ['Hip Thrust máquina', 'Patada de glúteo polea'], Gemelo: ['Gemelo de pie', 'Gemelo sentado'],
};
export const WEAK = Object.keys(EXTRA);

const muscleOf = (ex) => LIBRARY[ex.name].muscle;
const total = (days) => days.reduce((t, d) => t + d.exercises.reduce((x, e) => x + totalSets(e), 0), 0);
const setsOf = (days) => Object.fromEntries(weeklySets(days).map(v => [v.muscle, v.sets]));

/** Quita una serie de `from` al ejercicio con más, sin tocar los músculos `keep` ni dejar a ninguno por debajo de `min`. */
function trim(from, days, keep, min = MIN_SETS) {
  const sets = setsOf(days);
  const spare = (e) => e.sets > 2 && !keep.includes(muscleOf(e)) && [[muscleOf(e), 1], ...LIBRARY[e.name].muscles.map(m => [m, 0.5])]
    .every(([m, n]) => !WEAK.includes(m) || sets[m] - n >= min);
  const list = from.flatMap(d => d.exercises).filter(spare);
  if (!list.length) return false;
  const most = Math.max(...list.map(e => e.sets));
  list.filter(e => e.sets === most).at(-1).sets--;
  return true;
}

function choosePlan({ level, days, focus }) {
  const glute = focus.includes('Glúteo');
  let id = BY_DAYS[days];
  if (level === 'new') id = `empezar${glute ? 'g' : ''}${Math.min(days, STARTER_DAYS)}`;
  else if (glute && days >= 3) id = `gluteo${Math.min(days, 5)}`;
  return catalog.find(p => p.id === id);
}

/** Cambia los que no quiere hacer. Devuelve los cambios: [antes, después]. */
function swapAvoided(days, avoid) {
  const swaps = [];
  for (const d of days) {
    d.exercises = d.exercises.flatMap(e => {
      if (!avoid.includes(e.name)) return [e];
      const [other] = similarExercises(e.name, [...avoid, ...d.exercises.map(x => x.name)]);
      if (!other) return [];
      swaps.push([e.name, other.name]);
      return [{ ...exercise(other.name, e.sets), ...(e.targetRpe ? { targetRpe: e.targetRpe } : {}) }];
    });
  }
  return swaps;
}

/** Un músculo débil: dos días por semana como poco, y el primero entre los de su tipo. */
function bringUp(days, muscle, avoid) {
  const has = (d) => d.exercises.some(e => muscleOf(e) === muscle);
  if (days.filter(has).length < 2) {
    const short = days.filter(d => !has(d)).sort((a, b) => dayMinutes(a) - dayMinutes(b))[0];
    const name = [...EXTRA[muscle], ...similarExercises(EXTRA[muscle][0]).map(e => e.name)]
      .find(n => !avoid.includes(n) && !days.some(d => d.exercises.some(e => e.name === n)));
    if (name) short.exercises.push(exercise(name, days.length > 2 ? 3 : 2));
  }
  for (const d of days) {
    const i = d.exercises.findIndex(e => muscleOf(e) === muscle);
    if (i < 0) continue;
    const to = d.exercises[i].type === 'iso' ? d.exercises.findIndex(e => e.type === 'iso') : 0;
    if (i > to) d.exercises.splice(to, 0, ...d.exercises.splice(i, 1));
  }
}

const number = (n) => String(n).replace('.', ',');

/**
 * La rutina para esas respuestas: { plan, name, days, reasons }.
 * level: id de LEVELS · days: 2-6 · focus: ids de FOCUS · weak: de WEAK · phase: la de Ajustes · avoid: nombres de ejercicios.
 */
export function advise({ level, days: wanted, focus = [], weak = [], phase = null, avoid = [] }) {
  const plan = choosePlan({ level, days: wanted, focus });
  const { name, days } = planRoutine(plan);
  const more = FOCUS.filter(f => focus.includes(f.id) && !(plan.glute && f.id === 'Glúteo')).flatMap(f => f.muscles);
  const keep = [...more, ...weak, ...(focus.includes('Glúteo') ? ['Glúteo'] : [])];

  const swaps = swapAvoided(days, avoid);
  const before = setsOf(days), base = total(days);
  for (const e of days.flatMap(d => d.exercises)) if (more.includes(muscleOf(e)) || weak.includes(muscleOf(e))) e.sets++;
  for (const m of weak) bringUp(days, m, avoid);
  // En definición no se suman series: lo añadido sale de lo que no ha pedido.
  if (phase === 'cut') while (total(days) > base && trim(days, days, keep));
  // Y si un día se alarga, también; si no basta, de lo pedido.
  for (const d of days) while (dayMinutes(d) > MAX_MINUTES && (trim([d], days, keep) || trim([d], days, []) || trim([d], days, [], LAST_MIN)));
  for (const d of days) d.focus = inferFocus(d.exercises);

  const after = setsOf(days);
  const reasons = [plan.why];
  if (days.length < wanted) reasons.push(level === 'new' ? `Para empezar, con ${days.length} días basta.` : `Con glúteo de prioridad, ${days.length} días dan de sobra: deja uno más de descanso.`);
  const up = [...new Set([...more, ...weak])].filter(m => after[m] > (before[m] ?? 0));
  if (up.length) reasons.push(`Más series por semana: ${up.map(m => `${m}, ${number(after[m])} en vez de ${number(before[m] ?? 0)}`).join('; ')}.`);
  if (phase === 'cut' && up.length && total(days) === base) reasons.push('Como estás en definición, el total de series no sube: salen de otros músculos.');
  const told = [...new Map(swaps).entries()].map(([a, b]) => `${b} en vez de ${a}`);
  if (told.length) reasons.push(`Sin lo que no quieres hacer: ${told.join('; ')}.`);
  return { plan, name, days, reasons };
}
