import { describe, expect, it } from 'vitest';
import { muscleVolume } from '../../src/domain/volume';
import { ownSessions } from '../../src/domain/own';
import { same, session } from '../fakes/training';

// Series por músculo en Progreso. Datos inventados. Hoy es jueves 15 de octubre de 2026.
const TODAY = '2026-10-15';
const ex = (name, sets = 3) => ({ name, type: 'compound', loadType: 'machine', sets, reps: [8, 10] });
const ROUTINE = { days: [
  { name: 'Empuje', exercises: [ex('Press banca máquina', 4), ex('Extensión tríceps V-bar')] },
  { name: 'Pierna', exercises: [ex('Gemelo máquina')] },
] };
const push = (date, press = 4, triceps = 3) => session(date, 0, { 'Press banca máquina': same(press, 50, 8), 'Extensión tríceps V-bar': same(triceps, 20, 10) });
const of = (rows, muscle) => rows.find(r => r.muscle === muscle);

describe('series por músculo', () => {
  it('esta semana: directas, de ayuda (media cada una) y lo que suma la rutina entera', () => {
    const { week } = muscleVolume([push('2026-10-12')], ROUTINE, TODAY);
    expect(week.map(r => [r.muscle, r.direct, r.help, r.sets, r.plan])).toEqual([
      ['Tríceps', 3, 2, 5, 5], ['Pecho', 4, 0, 4, 4], ['Gemelo', 0, 0, 0, 3],
    ]);
  });

  it('la media es de las 4 semanas anteriores: ni la de hoy ni la quinta, y una sin entrenar baja la media', () => {
    const v = muscleVolume([push('2026-09-07', 40), push('2026-09-14'), push('2026-09-21'), push('2026-10-11', 2), push('2026-10-12', 40)], ROUTINE, TODAY);
    expect(v.weeks).toBe(4);
    expect(of(v.usual, 'Pecho').sets).toBe(2.5); // 4 + 4 + 0 + 2, entre 4
  });

  it('quien lleva menos de 4 semanas: la media es de las que lleva; en la primera no hay', () => {
    const v = muscleVolume([push('2026-09-30'), push('2026-10-07', 2)], ROUTINE, TODAY);
    expect([v.weeks, of(v.usual, 'Pecho').sets]).toEqual([2, 3]);
    expect(muscleVolume([push('2026-10-13')], ROUTINE, TODAY)).toMatchObject({ weeks: 0, usual: null });
  });

  it('de qué ejercicios salen, también los de la rutina que no se han hecho', () => {
    const { week } = muscleVolume([push('2026-10-12', 3, 0)], ROUTINE, TODAY);
    expect(of(week, 'Tríceps').from).toEqual([
      { name: 'Extensión tríceps V-bar', helps: false, sets: 0, plan: 3 },
      { name: 'Press banca máquina', helps: true, sets: 1.5, plan: 2 },
    ]);
  });

  it('solo cuentan las series hechas', () => {
    const s = session('2026-10-12', 0, { 'Press banca máquina': [[50, 8], [50, ''], ['', '']] });
    expect(of(muscleVolume([s], ROUTINE, TODAY).week, 'Pecho').sets).toBe(1);
  });

  it('un músculo que no está en la rutina sale con lo hecho y sin plan; sin rutina, de más a menos', () => {
    const s = session('2026-10-12', 0, { 'Curl polea': same(2, 20, 10), 'Press banca máquina': same(4, 50, 8) });
    expect(of(muscleVolume([s], ROUTINE, TODAY).week, 'Bíceps')).toMatchObject({ sets: 2, plan: 0 });
    expect(muscleVolume([s], null, TODAY).week.map(r => r.muscle)).toEqual(['Pecho', 'Bíceps', 'Tríceps']);
  });

  it('uno propio cuenta para sus músculos principales y para los que ayudan', () => {
    const own = [{ name: 'Remo raro', type: 'compound', loadType: 'bar', main: ['Espalda'], muscles: ['Bíceps'] }];
    const saved = ownSessions([session('2026-10-12', 0, { 'Remo raro': same(4, 40, 8) })], own);
    expect(muscleVolume(saved, null, TODAY).week.map(r => [r.muscle, r.sets])).toEqual([['Espalda', 4], ['Bíceps', 2]]);
  });

  it('sin entrenos no hay nada que enseñar', () => {
    expect(muscleVolume([], ROUTINE, TODAY)).toBeNull();
  });
});
