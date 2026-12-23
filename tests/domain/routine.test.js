import { describe, expect, it } from 'vitest';
import { cleanRoutine, emptyRoutine, exampleRoutine, fillExercise, inferFocus, parseRange, routineProblem, setScheme, setType, stepRange, withOption } from '../../src/domain/routine';
import { buildEmptySession } from '../../src/domain/watchBrain';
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

  it('Básico pone top set; quitarlo o cambiar de tipo conserva las series normales', () => {
    const basic = setType(PRESS, 'basic');
    expect(basic).toMatchObject({ scheme: 'topback', topReps: [4, 6], backReps: [6, 8], backSets: 3 });
    expect(setScheme(basic, null)).toMatchObject({ type: 'basic', scheme: null, sets: 3, reps: [8, 10] });
    expect(setType(basic, 'iso')).toMatchObject({ type: 'iso', scheme: null, sets: 3, reps: [8, 10] });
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

  it('dice qué falta para guardar', () => {
    const r = { name: 'A', days: [{ name: 'Lunes', exercises: [PRESS, { name: ' ' }] }] };
    expect(routineProblem(r)).toBeNull();
    expect(cleanRoutine(r).days[0].exercises).toEqual([PRESS]);
    expect(routineProblem(emptyRoutine())).toContain('nombre de la rutina');
    expect(routineProblem({ ...r, days: [...r.days, { name: '', exercises: [PRESS] }] })).toContain('día 2');
    expect(routineProblem({ name: 'A', days: [{ name: 'Lunes', exercises: [{ name: '' }] }] })).toBe('«Lunes» no tiene ejercicios.');
  });

  it('la rutina de ejemplo se puede guardar tal cual', () => {
    expect(routineProblem(exampleRoutine())).toBeNull();
    for (const d of exampleRoutine().days) for (const e of d.exercises) expect(fillExercise(e)).toBe(e);
  });
});
