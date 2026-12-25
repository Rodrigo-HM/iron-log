import { describe, expect, it } from 'vitest';
import { alreadyHave, packRoutine, receivedCopy } from '../../src/domain/share';
import { catalog, planRoutine } from '../../src/domain/plans';
import { exampleRoutine, inferFocus, setsText } from '../../src/domain/routine';
import { CURL, PRESS, ROUTINE } from '../fakes/training';

const TOP = { name: 'Sentadilla', type: 'basic', loadType: 'bar', scheme: 'topback', topReps: [4, 6], backReps: [6, 8], backSets: 3, restTopToBackoff: 240, supersetNext: true };
const routine = (...exercises) => ({ id: 'r9', name: ' La mía ', isActive: true, days: [{ name: 'Lunes', focus: 'nota mía', exercises }] });
const packed = (...exercises) => packRoutine(routine(...exercises))?.days[0].exercises;

describe('compartir una rutina', () => {
  it('viajan días, ejercicios, series, reps, serie principal, superseries, descansos y esfuerzo', () => {
    expect(packed(PRESS, TOP)).toEqual([
      { name: 'Press inclinado', type: 'compound', loadType: 'bar', scheme: null, sets: 3, reps: [8, 10], targetRpe: [8, 9], restBetweenSets: 180 },
      TOP,
    ]);
  });

  it('no viaja nada más: ni lo que depende de tus máquinas, ni notas, ni de quién es', () => {
    const [ex] = packed({ ...CURL, increment: 2.5, stack: 'lb', notes: 'me molesta el codo', kg: 40 });
    expect(Object.keys(ex).sort()).toEqual(['loadType', 'name', 'reps', 'restBetweenSets', 'scheme', 'sets', 'targetRpe', 'type']);
    const { name, days, ...rest } = packRoutine({ ...routine({ ...PRESS, name: 'Hack squat' }), user_id: 'u1' });
    expect(name).toBe('La mía');
    expect(rest).toEqual({});
    expect(inferFocus([{ name: 'Hack squat' }])).toMatch(/Cuádriceps/);
    expect(days[0]).toMatchObject({ name: 'Lunes', focus: inferFocus([{ name: 'Hack squat' }]) });
  });

  it('todas las del catálogo se pueden compartir y llegan iguales', () => {
    for (const r of [exampleRoutine(), ...catalog.map(planRoutine)]) {
      const got = packRoutine(JSON.parse(JSON.stringify(packRoutine(r))));
      expect(got.days.map(d => d.exercises.map(e => [e.name, setsText(e)]))).toEqual(r.days.map(d => d.exercises.map(e => [e.name, setsText(e)])));
    }
  });

  it('una rutina manipulada o rota no pasa', () => {
    const bad = [null, 'x', [], {}, { name: 'A', days: 'x' }, { name: 'A', days: [] }, { name: 'A', days: [null] }, { name: {}, days: ROUTINE.days },
      { name: 'x'.repeat(81), days: ROUTINE.days }, { name: 'A', days: Array(15).fill(ROUTINE.days[0]) }, routine(), routine(null), routine(...Array(31).fill(PRESS))];
    expect(bad.map(packRoutine)).toEqual(bad.map(() => null));
    const wrong = [{ name: { a: 1 } }, { name: ' ' }, { name: 'x'.repeat(81) }, { type: 'constructor' }, { loadType: 'x' }, { sets: 1e9 }, { sets: 0 }, { sets: '3' }, { reps: [8] },
      { reps: [10, 8] }, { reps: ['<b>', 9] }, { reps: 8 }, { scheme: 'topback', topReps: 'x' }, { targetRpe: [99] }, { targetRpe: '9' }, { restBetweenSets: -5 }, { restBetweenSets: 1e9 }];
    expect(wrong.map(x => packed({ ...PRESS, ...x }))).toEqual(wrong.map(() => undefined));
  });

  it('a una rutina vieja sin series ni reps se le ponen las de siempre', () => {
    expect(packed({ name: 'Remo', type: 'compound', loadType: 'machine', sets: null, reps: null })[0]).toMatchObject({ sets: 3, reps: [8, 10] });
  });
});

describe('recibir una rutina', () => {
  const got = packRoutine(routine(PRESS, CURL));

  it('la copia no pisa el nombre de otra y se sabe que te la pasaron', () => {
    const copy = receivedCopy(got, [{ name: 'La mía', days: [] }]);
    expect(copy.name).toBe('La mía (2)');
    expect(copy.id).toBeUndefined();
    expect(copy.days.every(d => d.received)).toBe(true);
  });

  it('se reconoce la que ya tienes, aunque le hayas puesto otro nombre o el salto de tu máquina', () => {
    const mine = { ...receivedCopy(got, []), id: 'r2', name: 'Otra' };
    mine.days = [{ ...mine.days[0], exercises: mine.days[0].exercises.map(e => ({ ...e, increment: 5 })) }];
    expect(alreadyHave(got, [ROUTINE, mine])).toBe(mine);
  });

  it('si cambia algo, aunque sea un descanso, no es la misma', () => {
    expect(alreadyHave(got, [routine({ ...PRESS, restBetweenSets: 90 }, CURL)])).toBeUndefined();
  });
});
