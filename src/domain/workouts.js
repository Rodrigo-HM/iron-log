// Tipos de carga — determinan el incremento por defecto
// 'bar' → +2.5kg | 'dumbbell' → +2kg | 'machine' → +5kg (editable)
//
// Descansos en segundos:
//   restTopToBackoff: entre top set y primer back off
//   restBetweenSets:  entre series del mismo ejercicio

export const WORKOUTS = {
  1: {
    id: 1,
    name: 'Push',
    focus: 'Pecho · Hombro · Tríceps',
    exercises: [
      {
        name: 'Press banca',
        type: 'basic',
        scheme: 'topback',
        loadType: 'bar',
        topReps: [4, 6],
        backReps: [6, 8],
        backSets: 3,
        restTopToBackoff: 240,
        restBetweenSets: 150
      },
      {
        name: 'Press inclinado máquina',
        type: 'compound',
        loadType: 'machine',
        reps: [8, 10],
        sets: 3,
        restBetweenSets: 150
      },
      {
        name: 'Aperturas máquina',
        type: 'iso',
        loadType: 'machine',
        reps: [10, 12],
        sets: 2,
        restBetweenSets: 120
      },
      {
        name: 'Elevaciones laterales polea',
        type: 'iso',
        loadType: 'machine',
        reps: [8, 10],
        sets: 3,
        restBetweenSets: 120
      },
      {
        name: 'Press militar mancuernas',
        type: 'compound',
        loadType: 'dumbbell',
        reps: [8, 10],
        sets: 3,
        restBetweenSets: 135
      },
      {
        name: 'Press francés mancuerna',
        type: 'iso',
        loadType: 'dumbbell',
        reps: [8, 10],
        sets: 3,
        restBetweenSets: 135
      }
    ]
  },
  2: {
    id: 2,
    name: 'Pull',
    focus: 'Espalda · Bíceps · Hombro',
    exercises: [
      {
        name: 'Dominadas',
        type: 'basic',
        scheme: 'topback',
        loadType: 'bar',
        topReps: [4, 6],
        backReps: [6, 8],
        backSets: 3,
        restTopToBackoff: 240,
        restBetweenSets: 150
      },
      {
        name: 'Remo barra',
        type: 'compound',
        loadType: 'bar',
        reps: [8, 10],
        sets: 3,
        restBetweenSets: 150
      },
      {
        name: 'Remo sentado máquina unilateral',
        type: 'compound',
        loadType: 'machine',
        reps: [10, 12],
        sets: 3,
        restBetweenSets: 135
      },
      {
        name: 'Curl inclinado mancuerna',
        type: 'iso',
        loadType: 'dumbbell',
        reps: [8, 10],
        sets: 3,
        restBetweenSets: 255
      },
      {
        name: 'Curl martillo cuerda',
        type: 'iso',
        loadType: 'machine',
        reps: [10, 12],
        sets: 3,
        restBetweenSets: 120
      },
      {
        name: 'Pájaros máquina',
        type: 'iso',
        loadType: 'machine',
        reps: [10, 12],
        sets: 3,
        restBetweenSets: 120
      }
    ]
  },
  3: {
    id: 3,
    name: 'Piernas',
    focus: 'Cuádriceps · Glúteo · Femoral · Gemelo',
    exercises: [
      {
        name: 'Sentadilla',
        type: 'basic',
        scheme: 'topback',
        loadType: 'bar',
        topReps: [4, 6],
        backReps: [6, 8],
        backSets: 3,
        restTopToBackoff: 240,
        restBetweenSets: 150
      },
      {
        name: 'Hip Thrust',
        type: 'compound',
        loadType: 'bar',
        reps: [8, 10],
        sets: 3,
        restBetweenSets: 150
      },
      {
        name: 'Extensión cuádriceps',
        type: 'iso',
        loadType: 'machine',
        reps: [10, 12],
        sets: 2,
        restBetweenSets: 120
      },
      {
        name: 'Femoral tumbado',
        type: 'iso',
        loadType: 'machine',
        reps: [10, 12],
        sets: 2,
        restBetweenSets: 120
      },
      {
        name: 'Gemelo máquina',
        type: 'iso',
        loadType: 'machine',
        reps: [12, 20],
        sets: 3,
        restBetweenSets: 120
      }
    ]
  },
  4: {
    id: 4,
    name: 'Hombro · Brazos',
    focus: 'Hombro · Bíceps · Tríceps · Pecho',
    exercises: [
      {
        name: 'Press militar',
        type: 'basic',
        scheme: 'topback',
        loadType: 'bar',
        topReps: [4, 6],
        backReps: [6, 8],
        backSets: 3,
        restTopToBackoff: 240,
        restBetweenSets: 150
      },
      {
        name: 'Elevaciones laterales polea',
        type: 'iso',
        loadType: 'machine',
        reps: [10, 12],
        sets: 3,
        restBetweenSets: 120
      },
      {
        name: 'Curl Scott máquina',
        type: 'iso',
        loadType: 'machine',
        reps: [8, 10],
        sets: 3,
        restBetweenSets: 120
      },
      {
        name: 'Curl Bayesian polea',
        type: 'iso',
        loadType: 'machine',
        reps: [10, 12],
        sets: 3,
        restBetweenSets: 120
      },
      {
        name: 'Fondos tríceps',
        type: 'compound',
        loadType: 'bar',
        reps: [8, 10],
        sets: 3,
        restBetweenSets: 150
      },
      {
        name: 'Extensión tríceps unilateral',
        type: 'iso',
        loadType: 'machine',
        reps: [10, 12],
        sets: 3,
        restBetweenSets: 120
      }
    ]
  },
  5: {
    id: 5,
    name: 'Máquinas',
    focus: 'Pecho · Cuádriceps · Espalda · Femoral',
    exercises: [
      {
        name: 'Press inclinado mancuernas',
        type: 'compound',
        loadType: 'dumbbell',
        reps: [6, 8],
        sets: 3,
        restBetweenSets: 160
      },
      {
        name: 'Prensa',
        type: 'compound',
        loadType: 'machine',
        reps: [8, 12],
        sets: 3,
        restBetweenSets: 150
      },
      {
        name: 'Jalón máquina',
        type: 'compound',
        loadType: 'machine',
        reps: [8, 10],
        sets: 4,
        restBetweenSets: 150
      },
      {
        name: 'Remo sentado máquina',
        type: 'compound',
        loadType: 'machine',
        reps: [8, 10],
        sets: 3,
        restBetweenSets: 150
      },
      {
        name: 'Femoral sentado',
        type: 'iso',
        loadType: 'machine',
        reps: [10, 12],
        sets: 3,
        restBetweenSets: 120
      },
      {
        name: 'Pull-over polea',
        type: 'iso',
        loadType: 'machine',
        reps: [10, 12],
        sets: 3,
        restBetweenSets: 120
      }
    ]
  }
};

// Incremento por defecto según tipo de carga
export const DEFAULT_INCREMENT = {
  bar: 2.5,
  dumbbell: 2,
  machine: 5
};

// Devuelve el índice del día siguiente (0-based)
/**
 * Entreno libre: sin seguir la rutina. Va en el sitio del número de día, así que
 * es un entero que ninguna rutina alcanza: el reloj, el Club y la base de datos lo leen como tal.
 */
export const FREE_DAY = 99;
const FREE = { name: 'Entreno libre', focus: 'Sin seguir la rutina', exercises: [] };
export const isFree = (session) => session.workoutId === FREE_DAY;
/** El día que se entrena: uno de la rutina o el libre. */
export const dayOf = (days, i) => (i === FREE_DAY ? FREE : days?.[i]);
/** En otro gimnasio el mismo peso no es lo mismo: los libres solo valen de referencia si no hay otra cosa. */
export const routineOnly = (list) => (list.every(isFree) ? list : list.filter(x => !isFree(x)));

export function getNextWorkoutDayIndex(sessions, totalDays) {
  const sorted = (sessions ?? []).filter(s => !isFree(s)).sort((a, b) => b.date.localeCompare(a.date));
  if (!sorted.length || !totalDays) return 0;
  const lastDayIndex = sorted[0].workoutId; // workoutId almacena el dayIndex
  if (lastDayIndex === null || lastDayIndex === undefined) return 0;
  return (lastDayIndex + 1) % totalDays;
}

export function getLastWorkoutDate(sessions, dayIndex) {
  const matches = sessions
    .filter(s => s.workoutId === dayIndex)
    .sort((a, b) => b.date.localeCompare(a.date));
  return matches.length > 0 ? matches[0].date : null;
}

export function getExerciseHistory(sessions, exerciseName, { includeDeloads = false } = {}) {
  const history = [];
  for (const session of sessions) {
    if (!includeDeloads && session.isDeload) continue;
    for (const ex of session.exercises) {
      if (ex.name === exerciseName && !ex.cut) { // cut: dejado a medias (swap.js)
        history.push({
          date: session.date,
          workoutId: session.workoutId,
          sets: ex.sets,
          type: ex.type,
          note: ex.note ?? '',
          checkin: session.checkin ?? null
        });
      }
    }
  }
  return routineOnly(history).sort((a, b) => b.date.localeCompare(a.date));
}
