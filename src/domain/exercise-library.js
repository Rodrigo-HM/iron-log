// Qué músculos trabaja cada ejercicio: es el único sitio donde se dice.
//   muscle, muscles  el principal y los que ayudan
//   group            el nombre más fino, si lo hay, para los avisos y el informe: el
//                    hombro va por partes, que un press no cansa lo mismo que unos pájaros
export const EXERCISE_LIBRARY = [
  // BÁSICOS. Series iguales; topReps, backReps y backSets son para quien ponga la serie principal en el editor.
  { name: 'Press banca',    type: 'basic', loadType: 'bar',      sets: 3, reps: [6, 8], topReps: [4, 6], backReps: [6, 8], backSets: 3, muscle: 'Pecho',    muscles: ['Tríceps', 'Hombro'] },
  { name: 'Dominadas',      type: 'basic', loadType: 'bar',      sets: 3, reps: [6, 8], topReps: [4, 6], backReps: [6, 8], backSets: 3, muscle: 'Espalda',  muscles: ['Bíceps'] },
  { name: 'Sentadilla',     type: 'basic', loadType: 'bar',      sets: 3, reps: [6, 8], topReps: [4, 6], backReps: [6, 8], backSets: 3, muscle: 'Cuádriceps', muscles: ['Glúteo', 'Femoral'] },
  { name: 'Press militar',  type: 'basic', loadType: 'bar',      sets: 3, reps: [6, 8], topReps: [4, 6], backReps: [6, 8], backSets: 3, muscle: 'Hombro', group: 'Hombro frontal', muscles: ['Tríceps'] },
  { name: 'Peso muerto',    type: 'basic', loadType: 'bar',      sets: 3, reps: [6, 8], topReps: [3, 5], backReps: [5, 7], backSets: 2, muscle: 'Espalda',  muscles: ['Glúteo', 'Femoral', 'Cuádriceps'] },

  // COMPUESTOS — Pecho
  { name: 'Press banca mancuernas', type: 'compound', loadType: 'dumbbell', sets: 3, reps: [8, 10], muscle: 'Pecho', muscles: ['Tríceps', 'Hombro'] },
  { name: 'Press banca Smith', type: 'compound', loadType: 'bar', sets: 3, reps: [8, 10], muscle: 'Pecho', muscles: ['Tríceps', 'Hombro'] },
  { name: 'Press inclinado Smith', type: 'compound', loadType: 'bar', sets: 3, reps: [8, 10], muscle: 'Pecho', muscles: ['Hombro', 'Tríceps'] },
  { name: 'Press inclinado barra', type: 'compound', loadType: 'bar', sets: 3, reps: [8, 10], muscle: 'Pecho', muscles: ['Hombro', 'Tríceps'] },
  { name: 'Fondos lastrados', type: 'compound', loadType: 'bar', sets: 3, reps: [8, 10], muscle: 'Pecho', muscles: ['Tríceps', 'Hombro'] },
  { name: 'Fondos máquina', type: 'compound', loadType: 'machine', sets: 3, reps: [8, 10], muscle: 'Pecho', muscles: ['Tríceps'] },
  { name: 'Press inclinado mancuernas', type: 'compound', loadType: 'dumbbell', sets: 3, reps: [8, 10], muscle: 'Pecho',   muscles: ['Hombro', 'Tríceps'] },
  { name: 'Press banca máquina',         type: 'compound', loadType: 'machine',  sets: 4, reps: [8, 10], muscle: 'Pecho',   muscles: ['Tríceps'] },
  { name: 'Press inclinado máquina',     type: 'compound', loadType: 'machine',  sets: 3, reps: [8, 10], muscle: 'Pecho',   muscles: ['Hombro', 'Tríceps'] },
  { name: 'Press declinado barra',      type: 'compound', loadType: 'bar',      sets: 3, reps: [8, 10], muscle: 'Pecho',   muscles: ['Tríceps'] },

  // COMPUESTOS — Espalda
  { name: 'Dominadas lastradas', type: 'compound', loadType: 'bar', sets: 3, reps: [6, 8], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Dominadas supinas', type: 'compound', loadType: 'bar', sets: 3, reps: [6, 8], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Jalón agarre cerrado', type: 'compound', loadType: 'machine', sets: 3, reps: [8, 10], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Jalón agarre supino', type: 'compound', loadType: 'machine', sets: 3, reps: [8, 10], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Jalón unilateral polea', type: 'compound', loadType: 'machine', sets: 3, reps: [8, 10], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Remo sentado polea', type: 'compound', loadType: 'machine', sets: 3, reps: [8, 10], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Remo vertical agarre cerrado', type: 'compound', loadType: 'machine', sets: 3, reps: [8, 10], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Remo pecho apoyado mancuernas', type: 'compound', loadType: 'dumbbell', sets: 3, reps: [8, 10], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Remo en T', type: 'compound', loadType: 'bar', sets: 3, reps: [8, 10], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Remo barra',                 type: 'compound', loadType: 'bar',      sets: 3, reps: [8, 10], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Remo sentado máquina',           type: 'compound', loadType: 'machine',  sets: 3, reps: [8, 10], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Remo sentado máquina unilateral',type: 'compound', loadType: 'machine',  sets: 3, reps: [8, 10], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Remo sentado polea unilateral',  type: 'compound', loadType: 'machine',  sets: 3, reps: [8, 10], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Remo abierto máquina',           type: 'compound', loadType: 'machine',  sets: 3, reps: [8, 10], muscle: 'Espalda', muscles: ['Hombro'] },
  { name: 'Jalón máquina',                  type: 'compound', loadType: 'machine',  sets: 4, reps: [8, 10], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Jalón al pecho en polea',        type: 'compound', loadType: 'machine',  sets: 4, reps: [8, 10], muscle: 'Espalda', muscles: ['Bíceps'] },
  { name: 'Remo mancuerna unilateral',      type: 'compound', loadType: 'dumbbell', sets: 3, reps: [8, 10], muscle: 'Espalda', muscles: ['Bíceps'] },

  // COMPUESTOS — Piernas
  { name: 'Hack squat', type: 'compound', loadType: 'machine', sets: 3, reps: [8, 10], muscle: 'Cuádriceps', muscles: ['Glúteo'] },
  { name: 'Sentadilla Smith', type: 'compound', loadType: 'bar', sets: 3, reps: [8, 10], muscle: 'Cuádriceps', muscles: ['Glúteo'] },
  { name: 'Sentadilla búlgara mancuernas', type: 'compound', loadType: 'dumbbell', sets: 3, reps: [8, 10], muscle: 'Cuádriceps', muscles: ['Glúteo'] },
  { name: 'Peso muerto rumano', type: 'compound', loadType: 'bar', sets: 3, reps: [6, 8], muscle: 'Femoral', muscles: ['Glúteo'] },
  { name: 'Peso muerto rumano mancuernas', type: 'compound', loadType: 'dumbbell', sets: 3, reps: [8, 10], muscle: 'Femoral', muscles: ['Glúteo'] },
  { name: 'Hip Thrust Smith', type: 'compound', loadType: 'bar', sets: 3, reps: [8, 10], muscle: 'Glúteo', muscles: ['Femoral'] },
  { name: 'Hip Thrust',          type: 'compound', loadType: 'bar',     sets: 3, reps: [8, 10], muscle: 'Glúteo', muscles: ['Femoral'] },
  { name: 'Hip Thrust máquina',  type: 'compound', loadType: 'machine', sets: 3, reps: [8, 10], muscle: 'Glúteo', muscles: ['Femoral'] },
  { name: 'Prensa',      type: 'compound', loadType: 'machine',  sets: 4, reps: [8, 12],  muscle: 'Cuádriceps', muscles: ['Glúteo', 'Femoral'] },
  { name: 'Zancadas',    type: 'compound', loadType: 'dumbbell', sets: 3, reps: [10, 12], muscle: 'Cuádriceps', muscles: ['Glúteo', 'Femoral'] },

  // COMPUESTOS — Hombro
  { name: 'Press hombro máquina', type: 'compound', loadType: 'machine', sets: 3, reps: [8, 10], muscle: 'Hombro', group: 'Hombro frontal', muscles: ['Tríceps'] },
  { name: 'Press hombro Smith', type: 'compound', loadType: 'bar', sets: 3, reps: [8, 10], muscle: 'Hombro', group: 'Hombro frontal', muscles: ['Tríceps'] },
  { name: 'Press militar mancuernas', type: 'compound', loadType: 'dumbbell', sets: 3, reps: [8, 10], muscle: 'Hombro', group: 'Hombro frontal', muscles: ['Tríceps'] },
  { name: 'Press Arnold',             type: 'compound', loadType: 'dumbbell', sets: 3, reps: [8, 10], muscle: 'Hombro', group: 'Hombro frontal', muscles: ['Tríceps'] },

  // AISLAMIENTO — Pecho
  { name: 'Aperturas inclinadas mancuernas', type: 'iso', loadType: 'dumbbell', sets: 2, reps: [10, 12], muscle: 'Pecho', muscles: [] },
  { name: 'Aperturas máquina',    type: 'iso', loadType: 'machine',  sets: 2, reps: [10, 12], muscle: 'Pecho', muscles: [] },
  { name: 'Cruce de poleas',      type: 'iso', loadType: 'machine',  sets: 2, reps: [10, 12], muscle: 'Pecho', muscles: [] },
  { name: 'Aperturas mancuernas', type: 'iso', loadType: 'dumbbell', sets: 2, reps: [10, 12], muscle: 'Pecho', muscles: [] },

  // AISLAMIENTO — Hombro
  { name: 'Elevaciones laterales sentado', type: 'iso', loadType: 'dumbbell', sets: 2, reps: [10, 12], muscle: 'Hombro', group: 'Hombro lateral', muscles: [] },
  { name: 'Pájaros mancuernas', type: 'iso', loadType: 'dumbbell', sets: 2, reps: [12, 15], muscle: 'Hombro', group: 'Hombro posterior', muscles: [] },
  { name: 'Pájaros polea', type: 'iso', loadType: 'machine', sets: 2, reps: [12, 15], muscle: 'Hombro', group: 'Hombro posterior', muscles: [] },
  { name: 'Face pull', type: 'iso', loadType: 'machine', sets: 2, reps: [12, 15], muscle: 'Hombro', group: 'Hombro posterior', muscles: ['Espalda'] },
  { name: 'Elevaciones laterales mancuerna', type: 'iso', loadType: 'dumbbell', sets: 2, reps: [10, 12], muscle: 'Hombro', group: 'Hombro lateral', muscles: [] },
  { name: 'Elevaciones laterales polea',     type: 'iso', loadType: 'machine',  sets: 2, reps: [10, 12], muscle: 'Hombro', group: 'Hombro lateral', muscles: [] },
  { name: 'Pájaros máquina',                 type: 'iso', loadType: 'machine',  sets: 2, reps: [12, 15], muscle: 'Hombro', group: 'Hombro posterior', muscles: [] },
  { name: 'Elevaciones frontales mancuerna', type: 'iso', loadType: 'dumbbell', sets: 2, reps: [10, 12], muscle: 'Hombro', group: 'Hombro frontal', muscles: [] },

  // AISLAMIENTO — Espalda
  { name: 'Encogimientos mancuernas', type: 'iso', loadType: 'dumbbell', sets: 2, reps: [10, 12], muscle: 'Espalda', muscles: [] },
  { name: 'Pull-over polea', type: 'iso', loadType: 'machine', sets: 2, reps: [10, 12], muscle: 'Espalda', muscles: [] },

  // AISLAMIENTO — Bíceps
  { name: 'Curl mancuernas', type: 'iso', loadType: 'dumbbell', sets: 2, reps: [10, 12], muscle: 'Bíceps', muscles: [] },
  { name: 'Curl barra Z', type: 'iso', loadType: 'bar', sets: 2, reps: [10, 12], muscle: 'Bíceps', muscles: [] },
  { name: 'Curl polea', type: 'iso', loadType: 'machine', sets: 2, reps: [10, 12], muscle: 'Bíceps', muscles: [] },
  { name: 'Curl martillo mancuernas', type: 'iso', loadType: 'dumbbell', sets: 2, reps: [10, 12], muscle: 'Bíceps', muscles: [] },
  { name: 'Curl concentrado', type: 'iso', loadType: 'dumbbell', sets: 2, reps: [10, 12], muscle: 'Bíceps', muscles: [] },
  { name: 'Curl barra',               type: 'iso', loadType: 'bar',      sets: 3, reps: [10, 12], muscle: 'Bíceps', muscles: [] },
  { name: 'Curl inclinado alternado',   type: 'iso', loadType: 'dumbbell', sets: 2, reps: [10, 12], muscle: 'Bíceps', muscles: [] },
  { name: 'Curl inclinado mancuerna',   type: 'iso', loadType: 'dumbbell', sets: 2, reps: [10, 12], muscle: 'Bíceps', muscles: [] },
  { name: 'Curl Bayesian polea',       type: 'iso', loadType: 'machine',  sets: 2, reps: [10, 12], muscle: 'Bíceps', muscles: [] },
  { name: 'Curl Scott máquina',        type: 'iso', loadType: 'machine',  sets: 2, reps: [10, 12], muscle: 'Bíceps', muscles: [] },
  { name: 'Curl martillo cuerda',      type: 'iso', loadType: 'machine',  sets: 2, reps: [10, 12], muscle: 'Bíceps', muscles: [] },
  { name: 'Curl predicador mancuerna', type: 'iso', loadType: 'dumbbell', sets: 2, reps: [10, 12], muscle: 'Bíceps', muscles: [] },
  { name: 'Curl predicador máquina',   type: 'iso', loadType: 'machine',  sets: 2, reps: [10, 12], muscle: 'Bíceps', muscles: [] },

  // AISLAMIENTO — Tríceps
  { name: 'Extensión tríceps cuerda', type: 'iso', loadType: 'machine', sets: 2, reps: [10, 12], muscle: 'Tríceps', muscles: [] },
  { name: 'Extensión tríceps por encima polea', type: 'iso', loadType: 'machine', sets: 2, reps: [10, 12], muscle: 'Tríceps', muscles: [] },
  { name: 'Extensión tríceps por encima mancuerna', type: 'iso', loadType: 'dumbbell', sets: 2, reps: [10, 12], muscle: 'Tríceps', muscles: [] },
  { name: 'Press cerrado tríceps', type: 'compound', loadType: 'bar', sets: 3, reps: [8, 10], muscle: 'Tríceps', muscles: ['Pecho'] },
  { name: 'Extensión tríceps V-bar',        type: 'iso', loadType: 'machine',  sets: 2, reps: [10, 12], muscle: 'Tríceps', muscles: [] },
  { name: 'Extensión tríceps unilateral',   type: 'iso', loadType: 'machine',  sets: 2, reps: [10, 12], muscle: 'Tríceps', muscles: [] },
  { name: 'Press francés',                  type: 'iso', loadType: 'bar',      sets: 2, reps: [10, 12], muscle: 'Tríceps', muscles: [] },
  { name: 'Press francés mancuerna',        type: 'iso', loadType: 'dumbbell', sets: 2, reps: [10, 12], muscle: 'Tríceps', muscles: [] },
  { name: 'Fondos tríceps',                 type: 'iso', loadType: 'bar',      sets: 3, reps: [8, 12],  muscle: 'Tríceps', muscles: ['Pecho'] },

  // AISLAMIENTO — Piernas
  { name: 'Patada de glúteo polea', type: 'iso', loadType: 'machine', sets: 2, reps: [10, 12], muscle: 'Glúteo', muscles: [] },
  { name: 'Gemelo sentado', type: 'iso', loadType: 'machine', sets: 3, reps: [12, 15], muscle: 'Gemelo', muscles: [] },
  { name: 'Aductor máquina', type: 'iso', loadType: 'machine', sets: 2, reps: [10, 12], muscle: 'Aductores', muscles: [] },
  { name: 'Extensión cuádriceps', type: 'iso', loadType: 'machine', sets: 2, reps: [10, 12], muscle: 'Cuádriceps', muscles: [] },
  { name: 'Femoral tumbado',      type: 'iso', loadType: 'machine', sets: 2, reps: [10, 12], muscle: 'Femoral',    muscles: [] },
  { name: 'Femoral sentado',      type: 'iso', loadType: 'machine', sets: 2, reps: [10, 12], muscle: 'Femoral',    muscles: [] },
  { name: 'Gemelo máquina',       type: 'iso', loadType: 'machine', sets: 4, reps: [12, 15], muscle: 'Gemelo',     muscles: [] },
  { name: 'Gemelo de pie',        type: 'iso', loadType: 'bar',     sets: 4, reps: [12, 15], muscle: 'Gemelo',     muscles: [] },
  { name: 'Abductores máquina',   type: 'iso', loadType: 'machine', sets: 2, reps: [12, 15], muscle: 'Abductores', group: 'Glúteo', muscles: [] },

  // AISLAMIENTO — Abdomen
  { name: 'Crunch polea', type: 'iso', loadType: 'machine', sets: 3, reps: [10, 15], muscle: 'Abdomen', muscles: [] },
  { name: 'Crunch máquina', type: 'iso', loadType: 'machine', sets: 3, reps: [10, 15], muscle: 'Abdomen', muscles: [] },
  { name: 'Elevaciones de rodillas colgado', type: 'iso', loadType: 'bar', sets: 3, reps: [10, 15], muscle: 'Abdomen', muscles: [] },
];

/** Los músculos que hay, para elegir los de un ejercicio propio. */
export const MUSCLES = [...new Set(EXERCISE_LIBRARY.map(e => e.muscle))];
/** Los principales: uno en los de la biblioteca; uno propio puede tener varios. */
export const mainMuscles = (ex) => (Array.isArray(ex.main) ? ex.main : [ex.muscle].filter(Boolean));

const TYPE_ORDER = { basic: 0, compound: 1, iso: 2 };

/** Para comparar nombres: sin tildes ni mayúsculas. */
export const plain = (text) => (text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Si `text` tiene todas las palabras de `query`, en cualquier orden y sin mirar tildes. */
export const hasWords = (query, text) => plain(query).split(/\s+/).every(w => plain(text).includes(w));

/** Los que tienen todas las palabras en el nombre o en el músculo, en cualquier orden. `own`: los propios. `muscle`: solo los de ese. */
export function searchExercises(query, own = [], muscle = null) {
  return [...own, ...EXERCISE_LIBRARY]
    .filter(e => (!muscle || mainMuscles(e).includes(muscle)) && hasWords(query, `${e.name} ${mainMuscles(e).join(' ')}`))
    .sort((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || a.name.localeCompare(b.name));
}

/** El cambio preferido de los más comunes con barra. */
const FIRST_SWAP = {
  Sentadilla: 'Hack squat', 'Peso muerto rumano': 'Peso muerto rumano mancuernas', 'Press banca': 'Press banca máquina',
  Dominadas: 'Jalón al pecho en polea', 'Hip Thrust': 'Hip Thrust máquina',
};

/** El aparato no es el movimiento: si se cambia, suele ser porque está ocupado. */
const GEAR = /^(en|al|a|con|smith|barra|mancuernas?|máquina|poleas?)$/i;

/** Cuánto se parece el movimiento, por el nombre: la primera palabra y las que comparta, como «inclinado». */
export function sameMove(a, b) {
  const [moveA, ...restA] = a.split(' '), [moveB, ...restB] = b.split(' ');
  return moveA === moveB ? 2 + 2 * restA.filter(w => !GEAR.test(w) && restB.includes(w)).length : 0;
}

/** Los que trabajan el mismo músculo, del más parecido al menos: mismo tipo, mismo movimiento y máquina. Sin los de `out`. */
export function similarExercises(name, out = [], own = []) {
  const ex = [...EXERCISE_LIBRARY, ...own].find(e => e.name === name);
  if (!ex) return [];
  const score = (e) => (FIRST_SWAP[name] === e.name ? 9 : 0) + ((e.type === 'iso') === (ex.type === 'iso') ? 3 : 0)
    + sameMove(e.name, name) + (e.loadType === 'machine' ? 1 : 0);
  return EXERCISE_LIBRARY.filter(e => mainMuscles(ex).includes(e.muscle) && e.name !== name && !out.includes(e.name)).sort((a, b) => score(b) - score(a));
}
