import { describe, expect, it } from 'vitest';
import { FREE_DAY, dayOf, getExerciseHistory, getNextWorkoutDayIndex, isFree } from '../../src/domain/workouts';
import { exercisePoints, formerExercises, sessionChanges } from '../../src/domain/progress';
import { monthCalendar, thisWeek, weekReport } from '../../src/domain/week';
import { deleteInfo } from '../../src/domain/correct';
import { routineSince } from '../../src/domain/fatigue';
import { sessionComment } from '../../src/domain/comment';
import { sessionSummary } from '../../src/domain/session';
import { doneExercises } from '../../src/domain/swap';
import { computeTarget } from '../../src/domain/target';
import { buildEmptySession, buildWatchMenu, dayContext, runClosed, watchSid } from '../../src/domain/watchBrain';
import { searchExercises } from '../../src/domain/exercise-library';
import { CURL, PRESS, ROUTINE, ROW, SQUAT, same, session } from '../fakes/training';

// Entreno libre: no es de la rutina (otro gimnasio, un día suelto). Sus series suman,
// pero no mueven el día que toca, ni los pesos, ni los récords.
const { days } = ROUTINE;
const free = (date, exercises, extra) => session(date, FREE_DAY, exercises, extra);
const MON = '2026-03-02', TUE = '2026-03-03', WED = '2026-03-04';

describe('entreno libre', () => {
  it('tiene su nombre y ningún ejercicio puesto; los demás días, los de la rutina', () => {
    expect(dayOf(days, FREE_DAY)).toMatchObject({ name: 'Entreno libre', exercises: [] });
    expect(dayOf(days, 1).name).toBe('Pierna');
    expect(dayOf(undefined, 1)).toBeUndefined();
    expect(isFree(free(MON, {}))).toBe(true);
    expect(isFree(session(MON, 0, {}))).toBe(false);
  });

  it('el reloj saca el día y la fecha partiendo por el primer guion', () => {
    const sid = watchSid(FREE_DAY, MON), cut = sid.indexOf('-');
    expect([Number(sid.slice(0, cut)), sid.slice(cut + 1)]).toEqual([FREE_DAY, MON]);
  });

  it('sigue tocando el mismo día de la rutina', () => {
    expect(getNextWorkoutDayIndex([session(MON, 0, {}), free(TUE, {})], 3)).toBe(1);
    expect(getNextWorkoutDayIndex([free(TUE, {})], 3)).toBe(0);
  });

  it('no cambia el historial ni el próximo objetivo', () => {
    const before = [session(MON, 0, { [PRESS.name]: same(3, 60, 10, 'hard') })];
    const after = [...before, free(TUE, { [PRESS.name]: same(3, 30, 5, 'limit') })];
    const goal = (list) => computeTarget(PRESS, getExerciseHistory(list, PRESS.name), { today: WED, dayIndex: 0 });
    expect(goal(after)).toEqual(goal(before));
    expect(exercisePoints(after, PRESS.name)).toHaveLength(1);
  });

  it('si solo lo ha hecho en entrenos libres, esa es su última vez', () => {
    const list = [free(MON, { [ROW.name]: same(3, 40, 10) })];
    expect(getExerciseHistory(list, ROW.name)).toHaveLength(1);
    expect(formerExercises(list, { days: [days[0]] }).map(e => e.name)).toEqual([ROW.name]);
  });

  it('sin récords ni comparaciones', () => {
    const past = ['2026-02-02', '2026-02-09', '2026-02-16'].map(d => session(d, 0, { [PRESS.name]: same(3, 60, 8, 'hard') }));
    const today = free(MON, { [PRESS.name]: same(3, 62.5, 10, 'hard') });
    expect(sessionSummary(today, 600, past, []).prs).toEqual([]);
    expect(sessionSummary({ ...today, workoutId: 0 }, 600, past, []).prs).toHaveLength(1);
    expect(sessionChanges(today, [...past, today]).map(c => c.status)).toEqual([null]);
    const { title, body } = sessionComment(today, { sessions: past, days });
    expect(title).toMatch(/^Entreno libre: /);
    expect(`${title} ${body}`).not.toMatch(/récord|última vez|primer entreno|próxima vez que lo hagas/i);
    const tired = free(MON, { [PRESS.name]: [[62.5, 10, 'limit'], [62.5, 8, 'limit'], [62.5, 6, 'limit']] });
    const said = sessionComment(tired, { sessions: past, days, phase: 'cut' });
    expect(said.body).toContain('### Press inclinado'); // el esfuerzo sí se comenta
    expect(said.body).not.toMatch(/mantienes|última vez/);
  });

  it('cuenta como entreno de la semana, y sus series para el músculo', () => {
    const list = [session(MON, 0, { [PRESS.name]: same(3, 60, 10) }), free(TUE, { [PRESS.name]: same(3, 40, 10) })];
    const week = thisWeek(list, ROUTINE, { goal: 3, today: WED });
    expect([week.done, week.next, week.days[1].names]).toEqual([2, 'Pierna', ['Entreno libre']]);
    expect(monthCalendar(list, ROUTINE, { month: '2026-03', goal: 3, today: WED }).weeks[1].days[1].names).toEqual(['Entreno libre']);
    const report = weekReport(list, ROUTINE, '2026-03-09');
    expect(report.muscles.find(m => m.name === 'Pecho').sets).toBe(6);
  });

  it('no parece un cambio de rutina', () => {
    const list = [session(MON, 0, { [PRESS.name]: same(3, 60, 10) }), free(TUE, { [ROW.name]: same(3, 40, 10) }), session(WED, 1, { [SQUAT.name]: same(3, 80, 8) })];
    expect(routineSince(list, ROUTINE)).toBeNull();
  });

  it('al borrarlo no cambian los pesos ni el día que toca', () => {
    const a = free(MON, { [ROW.name]: same(3, 40, 10) }), b = free(TUE, { [ROW.name]: same(2, 40, 10) });
    expect(deleteInfo(b, [a, b], days)).toMatchObject({ sets: 2, previous: null, next: null });
  });
});

describe('entreno libre en el reloj', () => {
  it('con la app del móvil cerrada, sigue con lo suyo', () => {
    const history = [session('2026-02-23', 2, { [ROW.name]: same(3, 50, 9, 'hard') })];
    const opts = { targets: true, live: true, warmup: false };
    const { brain } = buildWatchMenu({ routine: ROUTINE, sessions: history, opts });
    const running = { ...buildEmptySession(dayOf(days, FREE_DAY), FREE_DAY), exercises: [{ name: ROW.name, type: 'compound', scheme: null, def: ROW, sets: same(3).map(() => ({ kg: '', reps: '', effort: null })) }] };
    const ctx = dayContext({ day: dayOf(days, FREE_DAY), dayIndex: FREE_DAY, sessions: history, opts, names: [ROW.name] });
    const sid = watchSid(FREE_DAY, running.date);
    const { snapshot } = runClosed(brain, [{ id: 1, type: 'set', sid, ex: 0, set: 0, kg: 50, reps: 10, effort: 'hard', at: Date.now() }],
      { dayIndex: FREE_DAY, session: running, elapsed: 0, histories: { [ROW.name]: ctx.histories[ROW.name] } });
    expect(snapshot).toMatchObject({ sid, title: 'Entreno libre' });
  });
});

describe('lo que se ofrece al añadir', () => {
  it('lo ya hecho, lo último primero y en el orden del entreno, sin lo de hoy', () => {
    const list = [
      session(MON, 0, { [PRESS.name]: same(3, 60, 10), [CURL.name]: same(3, 20, 12) }),
      free(TUE, { [ROW.name]: same(3, 40, 10) }),
      session('2026-02-01', 1, { [SQUAT.name]: same(3, 80, 8), [PRESS.name]: same(3, 50, 8) }),
    ];
    const got = doneExercises(list, { exclude: [CURL.name] });
    expect(got.map(x => x.ex.name)).toEqual([ROW.name, PRESS.name, SQUAT.name]);
    expect(got[1].last).toBe('60 kg × 10 · 10 · 10');
  });

  it('el músculo filtra, junto con la búsqueda, y vale para los propios', () => {
    const own = [{ name: 'Mi press', type: 'compound', loadType: 'bar', main: ['Pecho', 'Tríceps'], muscles: [] }];
    const chest = searchExercises('', own, 'Pecho');
    expect(chest.map(e => e.name)).toContain('Mi press');
    expect(chest.every(e => (e.main ?? [e.muscle]).includes('Pecho'))).toBe(true);
    expect(searchExercises('mancuernas', own, 'Bíceps').every(e => e.muscle === 'Bíceps' && /mancuerna/i.test(e.name))).toBe(true);
    expect(searchExercises('', own).length).toBeGreaterThan(chest.length);
  });
});
