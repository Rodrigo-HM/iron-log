import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { EXERCISE_LIBRARY, searchExercises, similarExercises } from '../../src/domain/exercise-library';
import { GUIDES, guideFor } from '../../src/domain/exercise-guide';
import { groupOf } from '../../src/domain/week';

const names = EXERCISE_LIBRARY.map(e => e.name);
const found = (q) => searchExercises(q).map(e => e.name);

describe('biblioteca de ejercicios', () => {
  it('no repite nombres y cada ejercicio trae lo que hace falta para entrenarlo', () => {
    expect(new Set(names).size).toBe(names.length);
    for (const e of EXERCISE_LIBRARY) {
      expect(['bar', 'dumbbell', 'machine'], e.name).toContain(e.loadType);
      expect(e.sets, e.name).toBeGreaterThan(0);
      expect(e.reps[0], e.name).toBeLessThan(e.reps[1]);
      expect(e.muscle, e.name).toBeTruthy();
    }
  });

  it('tiene los básicos de máquina, Smith y lastrados', () => {
    expect(names).toEqual(expect.arrayContaining(['Hack squat', 'Aductor máquina', 'Press inclinado Smith', 'Press hombro máquina',
      'Dominadas lastradas', 'Fondos lastrados', 'Peso muerto rumano', 'Remo vertical agarre cerrado', 'Curl polea', 'Curl martillo mancuernas']));
  });

  it('el informe semanal cuenta cada ejercicio en su músculo', () => {
    const group = { Hombro: /^Hombro/, Abductores: /^Glúteo$/ };
    for (const e of EXERCISE_LIBRARY) expect(groupOf(e.name), e.name).toMatch(group[e.muscle] ?? new RegExp(`^${e.muscle}$`));
  });
});

describe('buscar', () => {
  it('sin tildes ni mayúsculas', () => {
    expect(found('jalon al pecho')).toEqual(['Jalón al pecho en polea']);
    expect(found('TRICEPS cuerda')).toEqual(['Extensión tríceps cuerda']);
  });
  it('las palabras, en cualquier orden', () => {
    expect(found('smith inclinado')).toEqual(['Press inclinado Smith']);
  });
  it('por músculo', () => {
    expect(found('gluteo')).toEqual(expect.arrayContaining(['Hip Thrust', 'Patada de glúteo polea']));
    expect(found('biceps').every(n => /curl/i.test(n))).toBe(true);
  });
});

describe('fichas', () => {
  it('todos los de la biblioteca tienen la suya, y no sobra ninguna', () => {
    expect(Object.keys(GUIDES).sort()).toEqual([...names].sort());
    for (const [name, g] of Object.entries(GUIDES)) {
      expect(g.steps.length, name).toBeGreaterThanOrEqual(2);
      expect(g.checks.length, name).toBeGreaterThanOrEqual(1);
    }
  });
  it('la encuentra aunque el nombre no lleve tildes; uno propio no tiene', () => {
    expect(guideFor('extension cuadriceps')).toBe(GUIDES['Extensión cuádriceps']);
    expect(guideFor('Mi máquina rara')).toBeNull();
    expect(guideFor(undefined)).toBeNull();
  });
  it('las máquinas y poleas que RepDB no tiene bien llevan un dibujo nuestro', () => {
    for (const name of ['Press inclinado máquina', 'Press banca máquina', 'Remo vertical agarre cerrado', 'Pájaros máquina', 'Curl Bayesian polea', 'Extensión tríceps V-bar', 'Gemelo máquina']) {
      expect(guideFor(name), name).toMatchObject({ image: expect.stringMatching(/^own-/), own: true });
    }
    expect(guideFor('Hack squat').own).toBe(false);
  });

  it('cada dibujo está en public/exercises, y no hay dibujos sin usar', () => {
    const used = [...new Set(Object.values(GUIDES).map(g => g.image).filter(Boolean))].flatMap(i => [`${i}-1.webp`, `${i}-2.webp`]);
    expect(used.filter(f => !existsSync(`public/exercises/${f}`))).toEqual([]);
    expect(readdirSync('public/exercises').filter(f => f.endsWith('.webp')).sort()).toEqual(used.sort());
  });
});

describe('ejercicios parecidos', () => {
  it('mismo músculo, y primero el mismo movimiento', () => {
    expect(similarExercises('Hip Thrust').slice(0, 2).map(e => e.name)).toEqual(['Hip Thrust máquina', 'Hip Thrust Smith']);
    expect(similarExercises('Elevaciones laterales polea')[0].name).toMatch(/^Elevaciones laterales/);
    for (const e of similarExercises('Press banca')) expect(e.muscle).toBe('Pecho');
  });
  it('no sale el propio ni los que se dejan fuera', () => {
    const list = similarExercises('Curl barra', ['Curl polea']).map(e => e.name);
    expect(list).not.toContain('Curl barra');
    expect(list).not.toContain('Curl polea');
  });
  it('uno que no está en la biblioteca no tiene parecidos', () => {
    expect(similarExercises('Paseo del oso')).toEqual([]);
  });
});
