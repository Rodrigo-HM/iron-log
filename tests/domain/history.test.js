import { describe, expect, it } from 'vitest';
import { bestPoint, exercisePoints, exerciseTrend, formerExercises, joinRenamed, routineTrends, sessionChanges, sessionPoint, trendsBy, verdict } from '../../src/domain/progress';
import { groupOf, monthCalendar, thisWeek, weekReport, newDays } from '../../src/domain/week';
import { DEFAULT_INCREMENT, getExerciseHistory, getLastWorkoutDate, getNextWorkoutDayIndex, WORKOUTS } from '../../src/domain/workouts';
import { EXERCISE_LIBRARY, hasWords, searchExercises } from '../../src/domain/exercise-library';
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

describe('cómo fue un entreno', () => {
  const before = session('2026-06-01', 0, { A: same(3, 60, 8), B: same(3, 20, 10), C: same(3, 40, 10), D: same(3, 100, 8) });
  const now = session('2026-06-08', 0, { A: same(3, 62.5, 8), B: same(3, 20, 10), C: same(3, 40, 7), D: same(3, 150, 8), E: same(3, 10, 10) });
  const list = [now, before, session('2026-06-05', 1, { A: same(3, 90, 8) })];

  it('cada ejercicio, frente a la última vez de ese mismo día de la rutina', () => {
    const changes = sessionChanges(now, list);
    expect(changes.map(c => [c.name, c.status])).toEqual([['A', 'up'], ['B', 'same'], ['C', 'down'], ['D', null], ['E', null]]); // D es otra máquina; E, nuevo
    expect(changes[0]).toMatchObject({ before: { kg: 60 }, now: { kg: 62.5 } });
  });
  describe('con cuántas reps o kilos cambia de color', () => {
    // De `a` a `b`, cada una { kg, reps de cada serie }
    const change = (a, b) => {
      const one = (date, [kg, ...reps]) => session(date, 0, { Press: reps.map(r => same(1, kg, r)[0]) });
      const today = one('2026-06-08', b);
      return sessionChanges(today, [today, one('2026-06-01', a)])[0].status;
    };
    it.each([
      ['1 rep más en total', [30, 10, 9, 8], [30, 10, 10, 8], 'up'],
      ['1 rep más repartida: una sube 2 y otra baja 1', [30, 10, 9, 8], [30, 9, 9, 10], 'up'],
      ['las mismas reps', [30, 10, 9, 8], [30, 10, 9, 8], 'same'],
      ['1 rep menos', [30, 10, 9, 8], [30, 10, 9, 7], 'same'],
      ['2 reps menos', [30, 10, 9, 8], [30, 10, 8, 7], 'down'],
      ['una serie menos, y las otras igual', [30, 10, 9, 8], [30, 10, 9], 'same'],
      ['más kilos y del tope al mínimo, como lo pide la app', [60, 12, 12, 12], [62.5, 8, 8, 8], 'up'],
      ['más kilos, pero sin llegar ni de lejos', [60, 12, 12, 12], [62.5, 5, 5, 4], 'down'],
      ['menos kilos y pocas reps más', [73, 10, 10, 8], [70, 12, 10, 10], 'same'],
      ['menos kilos y las mismas reps', [60, 10, 10, 10], [55, 10, 10, 10], 'down'],
    ])('%s', (_, a, b, status) => expect(change(a, b)).toBe(status));
  });
  describe('frente a las 3 últimas veces: recuperar lo perdido no es subir', () => {
    // Cada semana, las reps de 3 series con 60 kg; o [kg, ...reps]
    const last = (...weeks) => {
      const list = weeks.map((w, i) => {
        const [kg, ...reps] = w.length === 3 ? [60, ...w] : w;
        return session(`2026-0${1 + Math.floor(i / 4)}-${String(1 + 7 * (i % 4)).padStart(2, '0')}`, 0, { Press: reps.map(r => same(1, kg, r)[0]) });
      });
      return sessionChanges(list.at(-1), list)[0];
    };
    const N = [9, 9, 8], BAD = [7, 6, 6], BEST = [10, 10, 10], PLUS = [10, 9, 8];
    it.each([
      ['mala semana', [N, N, BAD], 'down'],
      ['mala y vuelve a lo de antes', [N, BAD, N], 'same'],
      ['mala, y luego 1 rep más que antes de caer', [N, BAD, PLUS], 'up'],
      ['mala y se queda a medias', [N, N, BAD, [8, 8, 7]], 'down'],
      ['un día muy bueno y vuelve a lo normal', [N, N, BEST, N], 'same'],
      ['tres semanas abajo y vuelve: ya es subir', [N, BAD, BAD, BAD, N], 'up'],
      ['sube de peso, no llega y vuelve al de antes', [[60, 10, 10, 10], [62.5, 6, 6, 5], [60, 10, 10, 10]], 'same'],
      ['con el peso nuevo, 1 rep más', [[60, 10, 10, 10], [62.5, 8, 8, 8], [62.5, 9, 8, 8]], 'up'],
    ])('%s', (_, weeks, status) => expect(last(...weeks).status).toBe(status));
    it('la diferencia que se cuenta es con la mejor de las tres', () => {
      expect(last(N, BAD, PLUS).before.each).toEqual(N);
    });
    it('no mira más atrás de un cambio de máquina', () => {
      expect(last([100, 9, 9, 8], [60, 9, 9, 8], [60, 10, 9, 8]).status).toBe('up');
    });
  });
  it('en descarga no se compara', () => {
    expect(sessionChanges({ ...now, isDeload: true }, list).every(c => c.status === null)).toBe(true);
  });
  it('en conjunto: mejor o peor solo si la diferencia llega a un cuarto de los ejercicios', () => {
    const of = (up, same, down) => verdict([...Array(up).fill('up'), ...Array(same).fill('same'), ...Array(down).fill('down')]);
    expect([of(3, 4, 0), of(2, 4, 0), of(4, 1, 1)]).toEqual(['up', 'up', 'up']);
    expect([of(1, 5, 0), of(2, 3, 1), of(3, 0, 3), of(0, 5, 1)]).toEqual(['same', 'same', 'same', 'same']);
    expect([of(0, 4, 3), of(1, 2, 3)]).toEqual(['down', 'down']);
    expect([verdict([]), verdict([null, 'new'])]).toEqual([null, null]); // nada con qué comparar
    expect(verdict(['up', null, 'new', 'new', 'new'])).toBe('up'); // los que no se comparan no cuentan
  });
});

describe('el mes de Progreso', () => {
  const day = (date, workoutId, kg = 60, extra) => session(date, workoutId, { X: same(1, kg, 8) }, extra);
  const list = [day('2026-06-29', 0), day('2026-07-01', 1), day('2026-07-03', 2), day('2026-07-06', 0, 65), day('2026-07-06', 1, 40, { isDeload: true }), day('2026-07-07', 2, 50, { isDeload: true })];
  const july = (extra) => monthCalendar(list, ROUTINE, { month: '2026-07', goal: 3, today: '2026-07-08', ...extra });

  it('semanas enteras de lunes a domingo, con lo hecho y lo que se quería hacer', () => {
    const m = july();
    expect(m.weeks).toHaveLength(5);
    expect(m.weeks[0].days.map(d => d.number)).toEqual([29, 30, 1, 2, 3, 4, 5]);
    expect(m.weeks[0].days.map(d => d.inMonth)).toEqual([false, false, true, true, true, true, true]);
    expect(m.weeks[0].days[0].names).toEqual(['Empuje']);
    expect(m.weeks.map(w => w.done)).toEqual([3, 3, null, null, null]); // las que no han llegado, sin cuenta
    expect(m.goal).toBe(3);
    expect(m.trainings).toBe(5); // el 29 de junio no es de julio
  });
  it('cómo fue cada día, y las descargas aparte', () => {
    const [, week] = july().weeks;
    expect(week.days[0]).toMatchObject({ names: ['Empuje', 'Pierna'], verdict: 'up', deload: false });
    expect(week.days[1]).toMatchObject({ names: ['Tirón'], verdict: null, deload: true });
    expect(week.days[2]).toMatchObject({ names: [], verdict: null, deload: false, today: true });
  });
  it('antes del primer entreno no cuenta semanas a cero, pero una vacía entre medias sí', () => {
    expect(monthCalendar(list, ROUTINE, { month: '2026-06', goal: 3, today: '2026-07-08' }).weeks.map(w => w.done)).toEqual([null, null, null, null, 3]);
    expect(monthCalendar(list, ROUTINE, { month: '2026-07', goal: 3, today: '2026-07-20' }).weeks.map(w => w.done)).toEqual([3, 3, 0, 0, null]);
  });
  it('sin entrenos ni rutina también sale', () => {
    const m = monthCalendar([], null, { month: '2026-02', goal: 4, today: '2026-02-10' });
    expect(m.weeks).toHaveLength(5);
    expect(m.trainings).toBe(0);
  });
});

describe('los que ya no hace', () => {
  it('fuera de la rutina, del más reciente al más antiguo, con sus sesiones', () => {
    const list = [session('2026-05-01', 0, { Prensa: same(3, 100, 10) }), session('2026-04-01', 0, { Remo: same(3, 50, 10), 'Press inclinado': same(3, 50, 10) }), session('2026-04-08', 1, { Remo: same(3, 55, 10) })];
    const former = formerExercises(list, ROUTINE);
    expect(former.map(f => [f.name, f.points.length])).toEqual([['Prensa', 1], ['Remo', 2]]);
    expect(former[1].points.map(p => p.kg)).toEqual([50, 55]);
    expect(formerExercises(list, null)).toHaveLength(3);
  });
  it('se busca por palabras sueltas y sin tildes', () => {
    expect(hasWords('jalon', 'Jalón al pecho')).toBe(true);
    expect(hasWords('pecho jalón', 'Jalón al pecho')).toBe(true);
    expect(hasWords('jalón pierna', 'Jalón al pecho')).toBe(false);
    expect(hasWords('  ', 'Lo que sea')).toBe(true);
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

describe('la mejor sesión de un ejercicio', () => {
  const p = (date, kg, reps) => ({ date, workoutId: 0, kg, load: kg, reps, sets: 3, score: kg * (1 + reps / 30) });
  it('la de más nivel; si se repite, la primera vez que se hizo', () => {
    expect(bestPoint([p('2026-01-01', 40, 8), p('2026-01-08', 42.5, 9), p('2026-01-15', 42.5, 9), p('2026-01-22', 40, 9)]).date).toBe('2026-01-08');
  });
  it('con una sola sesión no hay mejor', () => {
    expect(bestPoint([p('2026-01-01', 40, 8)])).toBeNull();
    expect(bestPoint([])).toBeNull();
  });
  it('lo de otra máquina no cuenta', () => {
    expect(bestPoint([p('2026-01-01', 90, 8), p('2026-01-08', 40, 8), p('2026-01-15', 42.5, 8)]).date).toBe('2026-01-15');
  });
});

describe('los días recién hechos de la semana', () => {
  const week = { days: [{ date: '2026-03-02', names: ['A'] }, { date: '2026-03-03', names: [] }, { date: '2026-03-04', names: ['B'] }] };
  it('los que no estaban la última vez que se miró', () => {
    expect(newDays(week, ['2026-03-02'])).toEqual(['2026-03-04']);
    expect(newDays(week, ['2026-03-02', '2026-03-04'])).toEqual([]);
  });
  it('la primera vez no hay nada nuevo que contar', () => {
    expect(newDays(week, null)).toEqual([]);
  });
});
