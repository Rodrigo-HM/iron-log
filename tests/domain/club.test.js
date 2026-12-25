import { describe, expect, it } from 'vitest';
import { agoText, avatarOf, clubName, groupFriends, isTooOld, packPost, postFacts, setsText, sinceText } from '../../src/domain/club';
import { sets } from '../fakes/training';

describe('perfil del Club', () => {
  it('el nombre se limpia y, si no vale, no se guarda', () => {
    expect(['Ana', '  Ana   María ', 'José Ñ.', 'x'.repeat(30)].map(clubName)).toEqual(['Ana', 'Ana María', 'José Ñ.', 'x'.repeat(30)]);
    expect(['', '   ', 'x'.repeat(31), null, undefined].map(clubName)).toEqual([null, null, null, null, null]);
  });

  it('los caracteres invisibles, que sirven para hacerse pasar por otro, se quitan', () => {
    expect(clubName('Ana\u202E\u200B')).toBe('Ana');
    expect(clubName('\u200B')).toBeNull();
    expect(clubName('Ana\nEva')).toBe('Ana Eva');
  });

  it('la inicial y su color salen del nombre, y siempre son los mismos', () => {
    expect(avatarOf('álex').initial).toBe('Á');
    expect(avatarOf('🏋️ Leo').initial).toBe('🏋');
    expect(avatarOf('Marta')).toEqual(avatarOf('Marta'));
    expect(new Set(['Ana', 'Eva', 'Leo', 'Marta', 'Dani', 'Lucía', 'Pau'].map(n => avatarOf(n).color)).size).toBeGreaterThan(2);
  });
});

describe('amigos', () => {
  const f = (name, state) => ({ id: name, name, state, since: '2027-01-15T10:00:00Z' });

  it('las peticiones que te hacen, tus amigos y lo que has pedido, por orden alfabético', () => {
    const { asks, friends, sent } = groupFriends([f('Óscar', 'friend'), f('Pau', 'sent'), f('ana', 'friend'), f('Leo', 'asks'), f('Zoe', 'friend')]);
    expect([asks, friends, sent].map(l => l.map(x => x.name))).toEqual([['Leo'], ['ana', 'Óscar', 'Zoe'], ['Pau']]);
  });

  it('desde cuándo, sin decir amigo ni amiga', () => {
    expect(sinceText(f('Ana', 'friend'))).toBe('Amistad desde enero de 2027');
  });
});

describe('publicar', () => {
  const SESSION = {
    date: '2027-01-15', workoutId: 2, durationSeconds: 3130, isDeload: true, checkin: { sueno: 2 },
    exercises: [
      { name: 'Remo con barra', type: 'compound', note: 'me molesta el hombro', setup: 'asiento 3', insteadOf: 'Remo', sets: sets([[80, 8, 'hard'], [77.5, 9]]) },
      { name: 'Curl polea', type: 'iso', sets: sets([[20, 12], ['', '']]) },
    ],
  };
  const DATA = { session: SESSION, title: 'Tirón', prs: [{ name: 'Curl polea', type: 'reps', value: 12 }] };
  const at = '2027-01-15T18:00:00.000Z';
  const pack = (choice) => packPost(DATA, { exercises: true, records: true, kg: false, note: '', ...choice }, at);

  it('de serie: ejercicios, series y récords, sin un solo peso', () => {
    expect(pack()).toEqual({
      day: '2027-01-15', workout: 2, at, title: 'Tirón', minutes: 52, note: '', records: 1,
      exercises: [{ name: 'Remo con barra', sets: 2 }, { name: 'Curl polea', sets: 1, record: true }],
    });
  });

  it('nunca salen notas, molestias, ajustes, esfuerzo, descarga ni diario', () => {
    expect(JSON.stringify(pack({ kg: true }))).not.toMatch(/hombro|asiento|hard|eload|sueno|insteadOf/);
  });

  it('los kilos, solo si se encienden; y sin ejercicios no hay dónde ponerlos', () => {
    expect(pack({ kg: true }).exercises[0].kg).toEqual([[80, 8], [77.5, 9]]);
    expect(pack({ kg: true, exercises: false }).exercises).toEqual([]);
  });

  it('sin récords no se cuentan ni se marcan', () => {
    expect(pack({ records: false })).toMatchObject({ records: null, exercises: [{ sets: 2 }, { name: 'Curl polea', sets: 1 }] });
    expect(JSON.stringify(pack({ records: false }))).not.toContain('"record":');
  });

  it('un entreno sin tiempo sale sin duración', () => {
    expect(packPost({ ...DATA, session: { ...SESSION, durationSeconds: null } }, {}, at).minutes).toBeNull();
    expect(packPost({ ...DATA, session: { ...SESSION, durationSeconds: 200000 } }, {}, at).minutes).toBeNull();
  });

  it('lo que espera en el móvil más de una semana ya no se manda', () => {
    expect([isTooOld({ at }, new Date('2027-01-20T18:00:00Z')), isTooOld({ at }, new Date('2027-01-23T18:00:00Z'))]).toEqual([false, true]);
  });
});

describe('leer una publicación', () => {
  it('la línea de datos', () => {
    const exercises = [{ name: 'a', sets: 3 }, { name: 'b', sets: 1 }];
    expect(postFacts({ minutes: 52, records: 2, exercises })).toBe('52 min · 2 ejercicios · 2 récords');
    expect(postFacts({ minutes: 64, records: 1, exercises: exercises.slice(1) })).toBe('1 h 04 min · 1 ejercicio · 1 récord');
    expect(postFacts({ minutes: null, records: 0, exercises: [] })).toBe('');
  });

  it('las series, con o sin kilos', () => {
    expect(setsText({ sets: 4 })).toBe('4 series');
    expect(setsText({ sets: 1, record: true })).toBe('1 serie · récord');
    expect(setsText({ sets: 3, kg: [[80, 8], [77.5, 9], [77.5, 9]] })).toBe('80 kg × 8 · 77,5 kg × 9, 9');
  });

  it('hace cuánto', () => {
    const now = new Date(2027, 0, 15, 18, 0);
    const ago = (...a) => agoText(new Date(...a).toISOString(), now);
    expect([ago(2027, 0, 15, 17, 59, 40), ago(2027, 0, 15, 17, 40), ago(2027, 0, 15, 9, 0), ago(2027, 0, 14, 23, 0), ago(2027, 0, 12, 9, 0), ago(2027, 0, 2, 9, 0)])
      .toEqual(['ahora mismo', 'hace 20 min', 'hace 9 h', 'ayer', 'hace 3 días', '2 de enero']);
  });
});
