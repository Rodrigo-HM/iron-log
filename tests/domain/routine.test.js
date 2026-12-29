import { describe, expect, it } from 'vitest';
import { cleanRoutine, dayMinutes, emptyExercise, emptyRoutine, exampleRoutine, fillExercise, freeName, inferFocus, parseRange, parseRest, replaceExercise, restText, routineProblem, sameDays, setScheme, setsText, stepRange, swapExercise, weeklySets, withOption } from '../../src/domain/routine';
import { buildEmptySession } from '../../src/domain/watchBrain';
import { EXERCISE_LIBRARY } from '../../src/domain/exercise-library';
import { CURL, PRESS } from '../fakes/training';

describe('rutina', () => {
  it('rangos de reps: solo los que tienen sentido', () => {
    expect(['8-10', ' 6 - 8 ', '5-5'].map(parseRange)).toEqual([[8, 10], [6, 8], [5, 5]]);
    expect(['', '8', '8-', '12-8', '0-5', '8-10-12', 'a-b'].map(parseRange)).toEqual(Array(7).fill(null));
  });

  it('arrastrar las reps no se sale de la lista', () => {
    expect(stepRange([8, 10], 1)).toEqual([10, 12]);
    expect(stepRange([8, 10], 99)).toEqual([15, 20]);
    expect(stepRange([8, 10], -99)).toEqual([1, 3]);
  });

  it('quitar la serie principal conserva las series normales', () => {
    const top = setScheme({ ...PRESS, type: 'basic' }, 'topback');
    expect(top).toMatchObject({ scheme: 'topback', topReps: [4, 6], backReps: [6, 8], backSets: 3 });
    expect(setScheme(top, null)).toMatchObject({ type: 'basic', scheme: null, sets: 3, reps: [8, 10] });
  });

  it('ningún ejercicio de la biblioteca llega con la serie principal puesta; al ponerla, sus reps', () => {
    const added = EXERCISE_LIBRARY.map(e => replaceExercise(emptyExercise(), e));
    expect(added.filter(e => e.scheme)).toEqual([]);
    const deadlift = added.find(e => e.name === 'Peso muerto');
    expect(setsText(deadlift)).toBe('3 × 6-8');
    expect(setsText(setScheme(deadlift, 'topback'))).toBe('1 × 3-5 y 2 × 5-7');
  });

  it('a lo que falta le pone algo; lo que está bien ni se toca', () => {
    const bad = fillExercise({ ...PRESS, scheme: 'topback', backSets: null });
    expect(buildEmptySession({ exercises: [bad] }, 0).exercises[0].sets).toHaveLength(4);
    expect(fillExercise({ name: 'X', type: 'iso' })).toMatchObject({ sets: 3, reps: [8, 10] });
    expect(fillExercise(PRESS)).toBe(PRESS);
  });

  it('una opción vacía desaparece del ejercicio', () => {
    expect(withOption(CURL, 'stack', false)).not.toHaveProperty('stack');
    expect(withOption(CURL, 'increment', 2.5).increment).toBe(2.5);
    expect(CURL.stack).toBe('lb');
  });

  it('foco: músculos principales primero y sin repetir', () => {
    expect(inferFocus([{ name: 'Press inclinado mancuernas' }, { name: 'Curl barra' }, { name: 'No existe' }])).toBe('Pecho · Bíceps · Hombro · Tríceps');
  });

  it('foco: primero el músculo con más series, aunque su ejercicio no abra el día', () => {
    const leg = [{ name: 'Femoral tumbado', sets: 3 }, { name: 'Hack squat', sets: 4 }, { name: 'Extensión cuádriceps', sets: 3 }, { name: 'Gemelo de pie', sets: 3 }];
    expect(inferFocus(leg)).toMatch(/^Cuádriceps · Femoral · Gemelo/); // si empatan, en el orden del día
  });

  it('dice qué falta para guardar', () => {
    const r = { name: 'A', days: [{ name: 'Lunes', exercises: [PRESS, { name: ' ' }] }] };
    expect(routineProblem(r)).toBeNull();
    expect(cleanRoutine(r).days[0].exercises).toEqual([PRESS]);
    expect(routineProblem(emptyRoutine())).toContain('nombre de la rutina');
    expect(routineProblem({ ...r, days: [...r.days, { name: '', exercises: [PRESS] }] })).toContain('día 2');
    expect(routineProblem({ name: 'A', days: [{ name: 'Lunes', exercises: [{ name: '' }] }] })).toBe('«Lunes» no tiene ejercicios.');
  });

  it('un día nuevo empieza sin ejercicios', () => {
    expect(emptyRoutine().days).toEqual([{ name: '', focus: '', exercises: [] }]);
  });

  it('el descanso se lee y se escribe en minutos o en segundos', () => {
    expect([150, 90, 45, 605].map(restText)).toEqual(['2:30', '1:30', '0:45', '10:05']);
    expect(['2:30', '150', ' 1:05 ', '0:45'].map(parseRest)).toEqual([150, 150, 65, 45]);
    expect(['', '2:', '2:75', '20', 'dos'].map(parseRest)).toEqual(Array(5).fill(null));
  });

  it('las series se resumen en una línea, con la principal aparte', () => {
    expect(setsText(PRESS)).toBe('3 × 8-10');
    expect(setsText({ name: 'X', scheme: 'topback', topReps: [4, 6], backReps: [6, 8], backSets: 3 })).toBe('1 × 4-6 y 3 × 6-8');
  });

  describe('cambiar por otro', () => {
    const pick = (name) => EXERCISE_LIBRARY.find(e => e.name === name);
    const HACK = { name: 'Hack squat', type: 'compound', loadType: 'machine', sets: 4, reps: [6, 8], increment: 5, stack: 'lb', targetRpe: [8, 9], restBetweenSets: 240, supersetNext: true };

    it('mantiene series, reps y superserie; el salto, las libras, el esfuerzo y el descanso eran del otro', () => {
      expect(swapExercise(HACK, pick('Prensa'))).toMatchObject({ name: 'Prensa', type: 'compound', loadType: 'machine', scheme: null, sets: 4, reps: [6, 8], supersetNext: true });
      for (const k of ['increment', 'stack', 'targetRpe', 'restBetweenSets']) expect(swapExercise(HACK, pick('Prensa'))).not.toHaveProperty(k);
    });
    it('la serie principal solo sigue si el nuevo también es básico; si no, el mismo número de series', () => {
      const top = { ...HACK, name: 'Sentadilla', type: 'basic', loadType: 'bar', scheme: 'topback', topReps: [3, 5], backReps: [5, 7], backSets: 2 };
      expect(swapExercise(top, pick('Press militar'))).toMatchObject({ scheme: 'topback', topReps: [3, 5], backReps: [5, 7], backSets: 2 });
      expect(swapExercise(top, pick('Prensa'))).toMatchObject({ scheme: null, sets: 3, reps: [5, 7] });
      expect(swapExercise(HACK, pick('Sentadilla'))).toMatchObject({ type: 'basic', scheme: null, sets: 4, reps: [6, 8] });
    });
    it('en un hueco sin nombre, las que trae el nuevo', () => {
      expect(swapExercise({ name: '' }, pick('Gemelo de pie'))).toMatchObject({ name: 'Gemelo de pie', sets: 4, reps: [12, 15] });
    });
  });

  describe('series por músculo a la semana', () => {
    const days = (...exercises) => [{ name: 'A', exercises }];
    it('una por serie en el músculo principal y media en los que ayudan, de más a menos', () => {
      expect(weeklySets(days({ name: 'Press banca máquina', sets: 4, reps: [8, 10] }, { name: 'Curl barra', sets: 3, reps: [8, 10] })))
        .toEqual([{ muscle: 'Pecho', sets: 4 }, { muscle: 'Bíceps', sets: 3 }, { muscle: 'Tríceps', sets: 2 }]);
    });
    it('la serie principal también cuenta', () => {
      expect(weeklySets(days({ name: 'Dominadas', scheme: 'topback', topReps: [4, 6], backReps: [6, 8], backSets: 3 }))[0]).toEqual({ muscle: 'Espalda', sets: 4 });
    });
    it('uno que no está en la biblioteca cuenta por su nombre; si no dice nada, no cuenta', () => {
      expect(weeklySets(days({ name: 'Elevaciones laterales raras', sets: 3, reps: [8, 10] }, { name: 'Paseo del oso', sets: 3, reps: [8, 10] }))).toEqual([{ muscle: 'Hombro', sets: 3 }]);
    });
  });

  it('minutos de un día: 5 de calentar y, por ejercicio, 1:30 de cambio, 40 s por serie y sus descansos', () => {
    expect(dayMinutes({ exercises: [] })).toBe(5);
    expect(dayMinutes({ exercises: [{ ...PRESS, restBetweenSets: 140 }] })).toBe(16); // 5 + 1,5 + 3 × 3
    expect(dayMinutes({ exercises: [{ name: 'X', type: 'basic', scheme: 'topback', topReps: [4, 6], backReps: [6, 8], backSets: 1, restTopToBackoff: 200, restBetweenSets: 80 }] })).toBe(13); // 5 + 1,5 + 4 + 2 = 12,5
  });

  it('dos rutinas son la misma si tienen los mismos días y series, aunque la base de datos cambie el orden de los datos', () => {
    const a = [{ name: 'A', focus: 'x', exercises: [PRESS] }];
    expect(sameDays(a, [{ exercises: [Object.fromEntries(Object.entries(PRESS).reverse())], focus: 'x', name: 'A' }])).toBe(true);
    expect(sameDays(a, [{ ...a[0], exercises: [{ ...PRESS, sets: 5 }] }])).toBe(false);
    expect(sameDays(a, [...a, ...a])).toBe(false);
  });

  it('un nombre repetido lleva número', () => {
    expect(freeName('Torso', [])).toBe('Torso');
    expect(freeName('Torso', [{ name: 'Torso' }, { name: 'Torso (2)' }])).toBe('Torso (3)');
  });

  it('la rutina de ejemplo se puede guardar tal cual', () => {
    expect(routineProblem(exampleRoutine())).toBeNull();
    for (const d of exampleRoutine().days) for (const e of d.exercises) expect(fillExercise(e)).toBe(e);
  });
});
