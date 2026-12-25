import { describe, expect, it } from 'vitest';
import { hideOwn, isFixed, ownMarks, ownProblem, ownRoutines, ownSessions, putOwn, shownOwn, typeFor } from '../../src/domain/own';
import { EXERCISE_LIBRARY, MUSCLES, searchExercises, similarExercises } from '../../src/domain/exercise-library';
import { emptyExercise, inferFocus, replaceExercise, weeklySets } from '../../src/domain/routine';
import { packRoutine } from '../../src/domain/share';
import { weekReport } from '../../src/domain/week';
import { same, session } from '../fakes/training';

const LANDMINE = { name: 'Press landmine', type: 'compound', loadType: 'bar', main: ['Hombro'], muscles: ['Pecho', 'Tríceps'] };
const day = (...exercises) => [{ id: 'r1', name: 'Mía', days: [{ name: 'Lunes', focus: '', exercises }] }];
const inRoutine = (over) => ({ ...replaceExercise(emptyExercise(), LANDMINE), ...over });

describe('ejercicios propios', () => {
  it('los de la app son fijos; los demás, tuyos', () => {
    expect([isFixed('Peso muerto rumano'), isFixed('Press landmine')]).toEqual([true, false]);
  });

  it('pide nombre, con qué se hace y el músculo principal', () => {
    expect(ownProblem({ ...LANDMINE, name: ' ' }, [])).toMatch(/nombre/);
    expect(ownProblem({ ...LANDMINE, loadType: null }, [])).toMatch(/con qué/);
    expect(ownProblem({ ...LANDMINE, main: [] }, [])).toMatch(/músculo/);
    expect(ownProblem(LANDMINE, [])).toBeNull();
  });

  it('no puede llamarse como uno de la app ni como otro tuyo, sin mirar tildes ni mayúsculas', () => {
    expect(ownProblem({ ...LANDMINE, name: 'sentadilla' }, [])).toMatch(/Ya hay/);
    expect(ownProblem({ ...LANDMINE, name: 'PRESS LANDMINE' }, [LANDMINE])).toMatch(/Ya hay/);
    expect(ownProblem(LANDMINE, [LANDMINE], LANDMINE.name)).toBeNull(); // es él mismo
  });

  it('ni como se llamaba antes otro: sus entrenos se mezclarían', () => {
    const list = putOwn([LANDMINE], { ...LANDMINE, name: 'Landmine a una mano' }, LANDMINE.name);
    expect(ownProblem(LANDMINE, list)).toMatch(/Landmine a una mano/);
    expect(ownProblem(LANDMINE, list, 'Landmine a una mano')).toBeNull(); // volver a su nombre de antes, sí
  });

  it('el tipo que se propone: compuesto si trabaja más de un músculo', () => {
    expect([typeFor(['Hombro'], ['Pecho']), typeFor(['Hombro', 'Pecho'], []), typeFor(['Hombro'], [])]).toEqual(['compound', 'compound', 'iso']);
  });

  describe('al cambiarle el nombre', () => {
    const list = putOwn([LANDMINE], { ...LANDMINE, name: 'Landmine', loadType: 'machine' }, LANDMINE.name);
    const twice = putOwn(list, { ...list[0], name: 'Landmine 2' }, 'Landmine');

    it('el historial se va con él, también tras dos cambios', () => {
      const S = [session('2026-06-01', 0, { 'Press landmine': same(3, 30, 8), Remo: same(3, 50, 8) })];
      expect(ownSessions(S, list)[0].exercises.map(e => e.name)).toEqual(['Landmine', 'Remo']);
      expect(ownSessions(S, twice)[0].exercises[0]).toMatchObject({ name: 'Landmine 2', main: ['Hombro'], sets: S[0].exercises[0].sets });
      expect(S[0].exercises[0].name).toBe('Press landmine'); // lo guardado no se toca
    });
    it('y los cambios de aquel día también', () => {
      const S = [session('2026-06-01', 0, { Remo: same(3, 50, 8), 'Press landmine': same(3, 30, 8) })];
      Object.assign(S[0].exercises[0], { insteadOf: 'Press landmine' });
      Object.assign(S[0].exercises[1], { insteadOf: 'Curl', def: inRoutine() });
      const [a, b] = ownSessions(S, list)[0].exercises;
      expect(a.insteadOf).toBe('Landmine');
      expect(b).toMatchObject({ insteadOf: 'Curl', def: { name: 'Landmine', loadType: 'machine' } });
    });
    it('cambia en todas las rutinas, con sus series y su descanso', () => {
      const [{ days: [{ exercises: [ex] }] }] = ownRoutines(day(inRoutine({ sets: 5, restBetweenSets: 200 })), list);
      expect(ex).toMatchObject({ name: 'Landmine', loadType: 'machine', sets: 5, restBetweenSets: 200 });
    });
    it('y en tus marcas', () => {
      expect(ownMarks([{ name: 'Press landmine', goal: 60 }, { name: 'Sentadilla', goal: 120 }], twice).map(m => m.name)).toEqual(['Landmine 2', 'Sentadilla']);
    });
    it('volver al primero no deja nombres repetidos', () => {
      const back = putOwn(list, LANDMINE, 'Landmine');
      expect(back).toEqual([{ ...LANDMINE, was: ['Landmine'] }]);
    });
  });

  it('si deja de ser básico, se queda sin serie principal y con las mismas series', () => {
    const top = inRoutine({ type: 'basic', scheme: 'topback', topReps: [4, 6], backReps: [6, 8], backSets: 3 });
    expect(ownRoutines(day(top), [LANDMINE])[0].days[0].exercises[0]).toMatchObject({ type: 'compound', scheme: null, sets: 4, reps: [6, 8] });
  });

  it('sin nada que cambiar devuelve lo mismo, sin copiar', () => {
    const S = [session('2026-06-01', 0, { Remo: same(3, 50, 8) })], R = day(inRoutine());
    expect(ownSessions(S, [LANDMINE])).toBe(S);
    expect(ownSessions(S, [])).toBe(S);
    expect(ownRoutines(R, [])).toBe(R);
  });

  it('quitarlo de la lista no rompe su historial; crearlo otra vez lo devuelve', () => {
    const list = hideOwn(putOwn([LANDMINE], { ...LANDMINE, name: 'Landmine' }, LANDMINE.name), 'Landmine');
    expect(shownOwn(list)).toEqual([]);
    expect(ownSessions([session('2026-06-01', 0, { 'Press landmine': same(3, 30, 8) })], list)[0].exercises[0].name).toBe('Landmine');
    const again = { ...LANDMINE, name: 'Landmine' };
    expect(ownProblem(again, list)).toBeNull();
    expect(shownOwn(putOwn(list, again))).toEqual([{ ...again, was: ['Press landmine'] }]);
  });
});

describe('se usan como los de la app', () => {
  it('se buscan por nombre y por músculo, y tienen parecidos', () => {
    expect(searchExercises('landmine', [LANDMINE])).toEqual([LANDMINE]);
    expect(searchExercises('hombro', [LANDMINE])).toContain(LANDMINE);
    expect(similarExercises('Press landmine', [], [LANDMINE])[0].muscle).toBe('Hombro');
  });
  it('en la rutina: el principal cuenta una serie; los que ayudan, media', () => {
    const [{ days }] = day(inRoutine({ sets: 4 }));
    expect(weeklySets(days)).toEqual([{ muscle: 'Hombro', sets: 4 }, { muscle: 'Pecho', sets: 2 }, { muscle: 'Tríceps', sets: 2 }]);
    expect(inferFocus(days[0].exercises)).toBe('Hombro · Pecho · Tríceps');
  });
  it('con varios principales, cada serie les cuenta entera a todos', () => {
    const TWO = { ...LANDMINE, main: ['Hombro', 'Pecho'], muscles: ['Tríceps'] };
    const [{ days }] = day({ ...replaceExercise(emptyExercise(), TWO), sets: 4 });
    expect(weeklySets(days)).toEqual([{ muscle: 'Hombro', sets: 4 }, { muscle: 'Pecho', sets: 4 }, { muscle: 'Tríceps', sets: 2 }]);
    expect(inferFocus(days[0].exercises)).toBe('Hombro · Pecho · Tríceps');
    expect(searchExercises('pecho', [TWO])).toContain(TWO);
    expect(new Set(similarExercises(TWO.name, [], [TWO]).map(e => e.muscle))).toEqual(new Set(['Hombro', 'Pecho']));
    const week = weekReport(ownSessions([session('2026-06-02', 0, { 'Press landmine': same(3, 30, 8) })], [TWO]), null, '2026-06-08');
    expect(week.muscles).toMatchObject([{ name: 'Hombro', sets: 3 }, { name: 'Pecho', sets: 3 }]);
    expect(week.sets).toBe(3); // las series hechas son las que son
  });
  it('uno de la app no guarda sus músculos en la rutina: mandan los de la lista', () => {
    expect(replaceExercise(emptyExercise(), EXERCISE_LIBRARY[0])).not.toHaveProperty('main');
  });
  it('en el informe de la semana salen en su músculo', () => {
    const S = ownSessions([session('2026-06-02', 0, { 'Press landmine': same(3, 30, 8) })], [LANDMINE]);
    expect(weekReport(S, null, '2026-06-08').muscles).toMatchObject([{ name: 'Hombro', sets: 3 }]);
  });
  it('al compartir la rutina viajan sus músculos, y solo si existen', () => {
    const packed = (ex) => packRoutine(day(ex)[0])?.days[0].exercises[0];
    expect(packed(inRoutine())).toMatchObject({ main: ['Hombro'], muscles: ['Pecho', 'Tríceps'] });
    expect(packed(inRoutine({ main: ['<b>'] }))).toBeUndefined();
    expect(packed(inRoutine({ muscles: 'Pecho' }))).toBeUndefined();
  });
  it('los músculos que se ofrecen son los de la app', () => {
    expect(MUSCLES).toEqual(expect.arrayContaining(['Pecho', 'Espalda', 'Femoral', 'Glúteo', 'Gemelo']));
    expect(new Set(MUSCLES).size).toBe(MUSCLES.length);
  });
});
