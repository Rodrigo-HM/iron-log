import { describe, expect, it } from 'vitest';
import { exercisePoints, exerciseTrend, joinRenamed, routineTrends, sessionPoint, trendsBy } from '../../src/domain/progress';
import { groupOf, thisWeek, weekReport } from '../../src/domain/week';
import { DEFAULT_INCREMENT, getExerciseHistory, getLastWorkoutDate, getNextWorkoutDayIndex, WORKOUTS } from '../../src/domain/workouts';
import { EXERCISE_LIBRARY, searchExercises } from '../../src/domain/exercise-library';
import { fmtTons, funComparison, sessionsVolume } from '../../src/domain/fun';
import { parseJefitCSV } from '../../src/domain/jefit-import';
import { ROUTINE, same, session, sets } from '../fakes/training';

describe('rutina', () => {
  it('toca el día siguiente al último, y al acabar vuelve al primero', () => {
    expect(getNextWorkoutDayIndex([], 3)).toBe(0);
    expect(getNextWorkoutDayIndex([{ date: '2026-06-01', workoutId: 2 }, { date: '2026-06-02', workoutId: 0 }], 3)).toBe(1);
    expect(getNextWorkoutDayIndex([{ date: '2026-06-02', workoutId: 2 }], 3)).toBe(0);
    expect(getNextWorkoutDayIndex([{ date: '2026-06-02', workoutId: null }], 3)).toBe(0);
  });
  it('última vez de un día', () => {
    expect(getLastWorkoutDate([{ date: '2026-06-01', workoutId: 1 }, { date: '2026-06-08', workoutId: 1 }], 1)).toBe('2026-06-08');
    expect(getLastWorkoutDate([], 1)).toBeNull();
  });
  it('historial del ejercicio: más reciente primero y sin descargas', () => {
    const list = [session('2026-06-01', 0, { A: [[50, 8]] }), session('2026-06-15', 0, { A: [[45, 8]] }, { isDeload: true }), session('2026-06-08', 0, { A: [[55, 8]], B: [[1, 1]] })];
    expect(getExerciseHistory(list, 'A').map(h => h.date)).toEqual(['2026-06-08', '2026-06-01']);
    expect(getExerciseHistory(list, 'A', { includeDeloads: true })).toHaveLength(3);
  });
  it('plantillas y biblioteca bien formadas', () => {
    for (const w of Object.values(WORKOUTS)) for (const e of w.exercises) expect(DEFAULT_INCREMENT[e.loadType], e.name).toBeGreaterThan(0);
    for (const e of EXERCISE_LIBRARY) expect(['basic', 'compound', 'iso']).toContain(e.type);
    expect(searchExercises('  PRESS banca ').some(e => e.name === 'Press banca')).toBe(true);
    expect(searchExercises('zzz')).toEqual([]);
    expect(searchExercises('')).toHaveLength(EXERCISE_LIBRARY.length);
  });
});

describe('progreso', () => {
  const run = (kgs, reps = 8) => kgs.map((kg, i) => session(`2026-05-${String(1 + i * 3).padStart(2, '0')}`, 0, { Remo: same(3, kg, reps) }));
  const trend = (list) => exerciseTrend(exercisePoints(list, 'Remo'), '2026-05-20');
  it('compara las 3 últimas con las 3 anteriores', () => {
    expect(trend(run([60, 60, 60, 65, 65, 65])).status).toBe('up');
    expect(trend(run([60, 60, 60, 60, 60, 60])).status).toBe('same');
    expect(trend(run([65, 65, 65, 60, 60, 60])).status).toBe('down');
  });
  it('un mal día suelto no cuenta', () => {
    expect(trend(run([60, 60, 60, 60, 50, 60])).status).toBe('same');
  });
  it('tres sesiones seguidas a más con el mismo peso también es avanzar', () => {
    const reps = (list) => trend(list.map((r, i) => session(`2026-05-${String(1 + i * 3).padStart(2, '0')}`, 0, { Remo: [[60, r], [60, 10], [60, 10]] })));
    const t = reps([10, 10, 10, 10, 11, 12]);
    expect(t.status).toBe('up');
    expect([t.before.reps, t.now.reps].map(r => Math.round(r * 10) / 10)).toEqual([10, 10.7]); // de la primera a la última de las tres
    expect(reps([10, 11, 10, 11, 10, 11]).status).toBe('same'); // unas veces más y otras menos
    expect(reps([10, 10, 10, 10, 10, 11]).status).toBe('same'); // solo una vez
    expect(reps([12, 12, 12, 10, 11, 12]).status).toBe('same'); // solo recupera lo que ya hacía
  });
  it('subir de peso al final de las tres cuenta, aunque salgan menos reps', () => {
    const list = [[60, 10], [60, 10], [60, 10], [60, 10], [60, 10.5], [62.5, 10]].map((s, i) => session(`2026-05-${String(1 + i * 3).padStart(2, '0')}`, 0, { Remo: [s] }));
    list[4].exercises[0].sets = sets([[60, 11], [60, 10]]);
    expect(trend(list).status).toBe('up');
  });
  it('con menos de 5 sesiones, hace mucho u otra máquina: sin datos', () => {
    expect(trend(run([60, 60, 60])).status).toBe('new');
    expect(exerciseTrend(exercisePoints(run([60, 60, 60, 60, 60, 60]), 'Remo'), '2026-08-01').status).toBe('new');
    expect(trend(run([30, 30, 30, 60, 60, 60])).status).toBe('new');
  });
  it('dominadas sin lastre y sin peso corporal apuntado: se comparan las reps', () => {
    const list = [6, 6, 6, 10, 10, 10].map((reps, i) => session(`2026-05-0${i + 1}`, 0, { Dominadas: [[0, reps]] }));
    const t = exerciseTrend(exercisePoints(list, 'Dominadas'), '2026-05-20');
    expect(t.status).toBe('up');
    expect(t.pct).toBeCloseTo(11.1, 1);
  });
  it('en lastrados cuenta el peso corporal, y las descargas no salen', () => {
    expect(sessionPoint({ name: 'Dominadas lastradas', sets: sets([[10, 8]]) }, 80).load).toBe(90);
    expect(exercisePoints([session('2026-05-01', 0, { Remo: [[40, 8]] }, { isDeload: true })], 'Remo')).toEqual([]);
  });
  it('por estado: primero lo que más cambia; los iguales, por tiempo con el mismo peso', () => {
    const rows = [['a', 'up', 3], ['b', 'up', 9], ['c', 'down', -4], ['d', 'down', -12], ['e', 'same', 0, 2], ['f', 'same', 1, 7], ['g', 'new']]
      .map(([name, status, pct, streak]) => ({ name, status, pct, streak }));
    expect(['up', 'down', 'same'].map(st => trendsBy(rows, st).map(r => r.name).join(''))).toEqual(['ba', 'dc', 'fe']);
  });
  it('una fila por ejercicio y día de la rutina', () => {
    expect(routineTrends([], ROUTINE).map(r => r.name)).toEqual(['Press inclinado', 'Curl polea', 'Sentadilla', 'Remo con barra']);
  });
});

describe('informe de la semana', () => {
  const list = [
    session('2026-06-01', 0, { 'Press inclinado': same(3, 60, 8) }),
    session('2026-06-08', 0, { 'Press inclinado': same(3, 62.5, 8, 'hard') }),
    session('2026-06-15', 0, { 'Press inclinado': same(3, 65, 8) }),
  ];
  it('resume de lunes a domingo anterior', () => {
    const r = weekReport(list, ROUTINE, '2026-06-15');
    expect(r).toMatchObject({ from: '2026-06-08', to: '2026-06-14', trainings: 1, planned: 3, sets: 3, marked: 3 });
    expect(r.up).toMatchObject([{ name: 'Press inclinado', day: 'Empuje', text: '60 → 62,5 kg' }]);
    expect(r.effort.hard).toBe(3);
    expect(r.muscles.find(m => m.name === 'Pecho').sets).toBe(3);
  });
  it('sin entrenos esa semana, nada', () => {
    expect(weekReport(list, ROUTINE, '2026-07-06')).toBeNull();
    expect(weekReport(list, ROUTINE, null)).toBeNull();
  });
  it('agrupa por músculo', () => {
    expect(['Elevaciones laterales', 'Peso muerto rumano', 'Aductor máquina', 'Abductores'].map(groupOf)).toEqual(['Hombro lateral', 'Femoral', 'Aductores', 'Glúteo']);
  });
});

describe('la semana en curso', () => {
  const day = (date, workoutId) => session(date, workoutId, { X: same(1, 60, 8) });
  const list = [day('2026-06-07', 2), day('2026-06-08', 0), day('2026-06-10', 1)]; // domingo (la anterior), lunes y miércoles
  const week = (sessions, today, goal = 4) => thisWeek(sessions, ROUTINE, { goal, today });

  it('qué se hizo cada día, de lunes a domingo, y lo que toca hoy', () => {
    const w = week(list, '2026-06-11');
    expect(w.days.map(d => d.number)).toEqual([8, 9, 10, 11, 12, 13, 14]);
    expect(w.days.map(d => d.names)).toEqual([['Empuje'], [], ['Pierna'], [], [], [], []]);
    expect(w.days.findIndex(d => d.today)).toBe(3);
    expect(w).toMatchObject({ done: 2, goal: 4, left: ['Tirón', 'Empuje'], next: 'Tirón' });
  });
  it('ya entrenado hoy, no toca otro', () => {
    expect(week(list, '2026-06-10')).toMatchObject({ next: null, left: ['Tirón', 'Empuje'] });
  });
  it('objetivo cumplido: no queda nada, aunque se entrene de más', () => {
    expect(week(list, '2026-06-11', 2)).toMatchObject({ done: 2, left: [], next: null });
    expect(week(list, '2026-06-11', 1)).toMatchObject({ done: 2, left: [] });
  });
  it('dos entrenos el mismo día cuentan los dos', () => {
    const w = week([...list, day('2026-06-10', 2)], '2026-06-11');
    expect([w.done, w.days[2].names]).toEqual([3, ['Pierna', 'Tirón']]);
  });
  it('empezando de cero y al cambiar de mes', () => {
    const w = week([], '2026-07-01', 3);
    expect(w.days.map(d => d.number)).toEqual([29, 30, 1, 2, 3, 4, 5]);
    expect(w).toMatchObject({ done: 0, left: ['Empuje', 'Pierna', 'Tirón'], next: 'Empuje' });
  });
});

describe('peso total del entreno', () => {
  it('suma kg × reps y lo compara con algo', () => {
    const kg = sessionsVolume([session('2026-06-08', 0, { A: [[60, 10], ['', '']] })]);
    expect(kg).toBe(600);
    expect(fmtTons(2400)).toBe('2,4 t');
    expect(funComparison(2600, new Date(2026, 11, 24)).text).toBe('Has levantado 2,6 t: como 20 renos');
    expect(funComparison(0)).toBeNull();
  });
});

describe('importar de JEFIT', () => {
  const csv = ['### EXERCISE LOGS ###', '_id,mydate,ename', '1,2026-06-01,Barbell Squat', '2,2026-06-01,"Cosa, rara"',
    '### EXERCISE SET LOGS ###', 'exercise_log_id,weight_lbs,reps', '1,220.46,8', '1,220.46,0', '2,22.05,12'].join('\n');
  it('pasa a kilos, traduce nombres y descarta series vacías', () => {
    const [s] = parseJefitCSV(csv, { days: [{ exercises: [] }, { exercises: [{ name: 'Sentadilla', type: 'compound' }] }] });
    expect(s).toMatchObject({ date: '2026-06-01', workoutId: 1 });
    expect(s.exercises.map(e => e.name)).toEqual(['Sentadilla', 'Cosa, rara']);
    expect(s.exercises[0].sets).toMatchObject([{ kg: 100, reps: 8 }]);
  });
  it('dice claro si el archivo no es de JEFIT', () => {
    expect(() => parseJefitCSV('hola', null)).toThrow(/Jefit/);
  });
});

describe('un ejercicio con dos nombres', () => {
  const old = session('2026-04-01', 1, { Dominadas: [[5, 8]] });
  const now = session('2026-06-01', 2, { 'Dominadas lastradas': [[10, 8]] });
  const names = (list) => list.flatMap(s => s.exercises.map(e => e.name));

  it('se junta con el nombre que usa ahora, sin tocar lo guardado', () => {
    const list = [old, now];
    expect(names(joinRenamed(list))).toEqual(['Dominadas lastradas', 'Dominadas lastradas']);
    expect(names(list)).toEqual(['Dominadas', 'Dominadas lastradas']);
  });
  it('quien solo usa uno de los dos lo sigue viendo igual', () => {
    expect(names(joinRenamed([old]))).toEqual(['Dominadas']);
  });
  it('si los dos están en su rutina, son ejercicios distintos', () => {
    const routine = { days: [{ exercises: [{ name: 'Dominadas' }, { name: 'Dominadas lastradas' }] }] };
    expect(names(joinRenamed([old, now], routine))).toEqual(['Dominadas', 'Dominadas lastradas']);
  });
});
