import { describe, expect, it } from 'vitest';
import { CHECKIN_QUESTIONS, cleanCheckin, mainExerciseName } from '../../src/domain/checkin';

it('las respuestas son las que entiende el entrenador (scripts/diario.py)', () => {
  expect(Object.fromEntries(CHECKIN_QUESTIONS.map(q => [q.key, q.options.map(o => o[0])]))).toEqual({
    dureza: ['facil', 'normal', 'dura'], rir_ultima: ['0', '1', '2', '3+'], bombeo: ['poco', 'bien', 'mucho'],
    agujetas_llegada: ['no', 'algo', 'si'], sueno: ['mal', 'normal', 'bien'], energia: ['baja', 'normal', 'alta'], hambre: ['no', 'algo', 'mucha'],
  });
});

describe('ejercicio principal', () => {
  const iso = { name: 'Curl', type: 'iso' }, big = { name: 'Press', type: 'compound' }, main = { name: 'Remo', type: 'compound', main: true };
  it('el marcado; si no, el primero grande; si no, el primero', () => {
    expect([[iso, big, main], [iso, big], [iso], []].map(mainExerciseName)).toEqual(['Remo', 'Press', 'Curl', 'el ejercicio principal']);
  });
});

it('sin respuestas no hay diario; lo vacío no se guarda', () => {
  expect([cleanCheckin(null), cleanCheckin({ nota: '  ', sueno: '' })]).toEqual([null, null]);
  expect(cleanCheckin({ sueno: 'bien', nota: ' vale ', molestia: '' })).toEqual({ sueno: 'bien', nota: 'vale' });
});
