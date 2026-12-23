// Datos inventados para las pruebas (el repo es público: aquí nunca van entrenos reales).

/** Series: [[kg, reps, esfuerzo?, extra?], …] */
export const sets = (list) => list.map(([kg, reps, effort = null, extra = {}]) => ({ kg: String(kg), reps: String(reps), effort, ...extra }));

/** Una entrada del historial de un ejercicio. */
export const past = (date, list, extra = {}) => ({ date, workoutId: 0, sets: sets(list), ...extra });

/** `n` series iguales. */
export const same = (n, ...set) => Array.from({ length: n }, () => set);

export const session = (date, workoutId, exercises, extra = {}) => ({
  date, workoutId,
  exercises: Object.entries(exercises).map(([name, list]) => ({ name, type: 'compound', sets: sets(list) })),
  ...extra,
});

export const PRESS = { name: 'Press inclinado', type: 'compound', loadType: 'bar', sets: 3, reps: [8, 10], targetRpe: [8, 9], restBetweenSets: 180 };
export const CURL = { name: 'Curl polea', type: 'iso', loadType: 'machine', stack: 'lb', sets: 3, reps: [10, 12], targetRpe: [9, 10], restBetweenSets: 90 };
export const SQUAT = { name: 'Sentadilla', type: 'compound', loadType: 'bar', sets: 3, reps: [6, 8], targetRpe: [8, 9], restBetweenSets: 180 };
export const ROW = { name: 'Remo con barra', type: 'compound', loadType: 'bar', sets: 3, reps: [8, 10], targetRpe: [8, 9], restBetweenSets: 150 };

export const ROUTINE = {
  id: 'r1', name: 'Rutina de prueba', isActive: true,
  days: [
    { name: 'Empuje', focus: 'Pecho', exercises: [PRESS, CURL] },
    { name: 'Pierna', focus: 'Cuádriceps', exercises: [SQUAT] },
    { name: 'Tirón', focus: 'Espalda', exercises: [ROW] },
  ],
};

export const isoDaysAgo = (n, from = Date.now()) => new Date(from - n * 86400000).toISOString().slice(0, 10);
