// Diario después de entrenar: las mismas preguntas que el entrenador hace en
// el chat (skill "check-in" del repo entrenador). Los valores son los que
// acepta scripts/diario.py, así el entrenador los lee tal cual.

export const CHECKIN_QUESTIONS = [
  { key: 'dureza', label: '¿Cómo fue la sesión?', options: [['facil', 'Fácil'], ['normal', 'Normal'], ['dura', 'Dura']] },
  { key: 'rir_ultima', label: null, options: [['0', '0 (fallo)'], ['1', '1'], ['2', '2'], ['3+', '3 o más']] },
  { key: 'bombeo', label: 'Bombeo en los músculos de hoy', options: [['poco', 'Poco'], ['bien', 'Bien'], ['mucho', 'Mucho']] },
  { key: 'agujetas_llegada', label: '¿Llegabas con agujetas de la última vez?', options: [['no', 'No'], ['algo', 'Algo'], ['si', 'Sí']] },
  { key: 'sueno', label: '¿Cómo dormiste anoche?', options: [['mal', 'Mal'], ['normal', 'Normal'], ['bien', 'Bien']] },
  { key: 'energia', label: 'Energía en el entreno', options: [['baja', 'Baja'], ['normal', 'Normal'], ['alta', 'Alta']] },
  { key: 'hambre', label: 'Hambre de la dieta', options: [['no', 'No'], ['algo', 'Algo'], ['mucha', 'Mucha']] },
];

/** Las que se preguntan: la del hambre, solo si toca. */
export const checkinQuestions = (showHunger) => CHECKIN_QUESTIONS.filter(q => showHunger || q.key !== 'hambre');

/** Cuántas de las de elegir lleva contestadas. */
export function checkinProgress(values, showHunger) {
  const asked = checkinQuestions(showHunger);
  return { done: asked.filter(q => values?.[q.key]).length, total: asked.length };
}

/** Ejercicio principal del día: el marcado como principal o el primer compuesto. */
export function mainExerciseName(dayExercises = []) {
  const marked = dayExercises.find(e => e.main);
  if (marked) return marked.name;
  const compound = dayExercises.find(e => e.type === 'basic' || e.type === 'compound');
  return (compound ?? dayExercises[0])?.name ?? 'el ejercicio principal';
}

/** El principal que ha hecho: el de la rutina o, si lo saltó o lo cambió, el primero grande de los hechos. */
export function mainExerciseDone(dayExercises, exercises) {
  const done = exercises.filter(e => !e.cut);
  const main = mainExerciseName(dayExercises);
  return !done.length || done.some(e => e.name === main) ? main : mainExerciseName(done);
}

/** Quita lo vacío; devuelve null si no se contestó nada. */
export function cleanCheckin(values) {
  const out = {};
  for (const [k, v] of Object.entries(values ?? {})) {
    const s = typeof v === 'string' ? v.trim() : v;
    if (s) out[k] = s;
  }
  return Object.keys(out).length ? out : null;
}
