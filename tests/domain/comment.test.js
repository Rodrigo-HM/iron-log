// El comentario del entreno sin entrenador (repo entrenador, reglas-entrenador.md §2d).
import { describe, expect, it } from 'vitest';
import { sessionComment } from '../../src/domain/comment';
import { CURL, PRESS, SQUAT, same, session } from '../fakes/training';

const DAY = { name: 'Empuje', exercises: [PRESS, CURL] };
const HOY = '2026-06-15', ANTES = '2026-06-08';
const OK = [[60, 9, 'good'], [60, 9, 'hard'], [60, 8, 'hard']];
/** Hoy `list` en el press y, la semana pasada, `prev`. */
const press = (list, prev = OK, { today = {}, day = DAY, ...opts } = {}) => sessionComment(
  session(HOY, 0, { [PRESS.name]: list }, today),
  { sessions: prev ? [session(ANTES, 0, { [PRESS.name]: prev })] : [], days: [day], ...opts },
);
const all = (c) => `${c.title}\n${c.body}`;

describe('comentario del entreno', () => {
  it('sin series hechas no hay nada que decir', () => {
    expect(sessionComment({ date: HOY, workoutId: 0, exercises: [] }, { sessions: [], days: [DAY] })).toBeNull();
  });
  it('la primera vez no compara: dice cuándo lo hará', () => {
    const c = press(OK, null);
    expect(c.title).toBe('Empuje: primer entreno apuntado');
    expect(c.body).toMatch(/La próxima vez que lo hagas/);
    expect(c.body).not.toMatch(/última vez/);
  });
  it('lo bueno: récord, subida de peso dentro del rango y 2 reps más', () => {
    expect(press([[60, 9, 'good'], [60, 9, 'hard'], [60, 9, 'hard']]).title).toBe('Empuje: nada que corregir'); // 1 rep es ruido
    const weeks = [ANTES, '2026-06-01', '2026-05-25'].map(d => session(d, 0, { [PRESS.name]: OK }));
    expect(sessionComment(session(HOY, 0, { [PRESS.name]: [[60, 10, 'good'], [60, 9, 'good'], [60, 9, 'hard']] }), { sessions: weeks, days: [DAY] }).title)
      .toBe('Empuje: récord en press inclinado (60 kg × 10)');
    const record = session('2026-05-01', 0, { [PRESS.name]: [[70, 12]] });
    const today = (list) => sessionComment(session(HOY, 0, { [PRESS.name]: list }), { sessions: [session(ANTES, 0, { [PRESS.name]: OK }), record], days: [DAY] });
    expect(today([[60, 10, 'good'], [60, 9, 'good'], [60, 9, 'hard']]).title).toBe('Empuje: +2 reps en press inclinado');
    expect(today(same(3, 62.5, 8, 'hard')).title).toBe('Empuje: subes a 62,5 kg en press inclinado sin salirte del rango');
  });
  it('demasiado peso: dos series bajo el mínimo piden bajar un salto; recién subido, no', () => {
    const bajo = [[60, 8, 'hard'], [60, 7, 'hard'], [60, 7, 'hard']];
    expect(all(press(bajo))).toMatch(/demasiado peso en press inclinado[^]*por debajo de 8[^]*baja a 57,5 kg/);
    const subido = press([[62.5, 8, 'hard'], [62.5, 7, 'hard'], [62.5, 7, 'hard']]);
    expect(subido.body).toMatch(/Acabas de subir de 60 a 62,5 kg, así que es normal/);
  });
  it('fallar demasiado pronto: la siguiente cae', () => {
    const c = press([[60, 10, 'fail'], [60, 8, 'hard'], [60, 8, 'hard']]);
    expect(c.title).toBe('Empuje: te vaciaste pronto en press inclinado');
    expect(c.body).toMatch(/En la 1\.ª fallaste y la siguiente cayó de 10 a 8/);
    expect(c.body).toMatch(/^10 @fallo · 8 @9 · 8 @9$/m); // la línea que se pinta como fichas
  });
  it('un día flojo: dice por qué solo si está en los datos', () => {
    const flojo = [[60, 8, 'good'], [60, 8, 'hard'], [60, 8, 'hard']];
    expect(press(flojo).body).toMatch(/2 reps menos que la última vez[^]*No veo la causa/);
    expect(press(flojo, OK, { today: { checkin: { sueno: 'mal' } } }).body).toMatch(/Lo que puede explicarlo: dormiste mal/);
  });
  it('le sobró: el margen que pide depende del ejercicio (en quien empieza, 2 en reserva)', () => {
    const facil = [[60, 9, 'good'], [60, 9, 'good'], [60, 9, 'easy']];
    expect(press(facil).body).toMatch(/hasta que te quede 1 como mucho/);
    const nuevo = { ...DAY, exercises: [{ ...PRESS, targetRpe: [8] }] };
    expect(press(facil, OK, { day: nuevo }).body).toMatch(/hasta que te queden 2/);
    const curl = sessionComment(session(HOY, 0, { [CURL.name]: [[20, 11, 'hard'], [20, 11, 'hard'], [20, 11, 'good']] }), { sessions: [], days: [DAY] });
    expect(curl.body).toMatch(/hasta que te quede 1 como mucho/);
  });
  it('acabar en Regular: se queda corto, salvo donde toca Regular', () => {
    const reg = [[60, 9, 'good'], [60, 9, 'hard'], [60, 8, 'good']];
    expect(press(reg).title).toMatch(/te dejaste margen/);
    expect(press(reg, OK, { day: { ...DAY, exercises: [{ ...PRESS, targetRpe: [8] }] } }).title).not.toMatch(/margen/);
  });
  it('fallar la última: en uno pesado sobra; en una máquina, solo si detrás viene otro de ese músculo', () => {
    const end = (def, next) => sessionComment(
      session(HOY, 0, { [def.name]: [[20, 11, 'hard'], [20, 11, 'hard'], [20, 11, 'fail']], ...(next ? { [next.name]: same(3, 10, 11, 'hard') } : {}) }),
      { sessions: [], days: [{ name: 'Día', exercises: [def, ...(next ? [next] : [])] }] }).title;
    expect(press([[60, 9, 'good'], [60, 9, 'hard'], [60, 8, 'fail']]).title).toMatch(/te sobró el fallo/);
    expect(end(CURL)).not.toMatch(/fallo/);
    expect(end(CURL, { ...CURL, name: 'Curl martillo' })).toMatch(/te sobró el fallo/);
    expect(end(CURL, { ...CURL, name: 'Gemelo máquina' })).not.toMatch(/fallo/);
  });
  it('la próxima vez: a qué peso sube, a cuál vuelve y qué pasa con lo demás', () => {
    expect(press(same(3, 60, 10, 'good')).body).toMatch(/\*\*La próxima vez:\*\* sube a 62,5 kg en press inclinado\./);
    expect(press([[62.5, 6, 'hard'], [62.5, 6, 'hard'], [62.5, 6, 'hard']]).body).toMatch(/\*\*La próxima vez:\*\* vuelve a 60 kg en press inclinado\./);
    expect(press(OK).body).toMatch(/\*\*La próxima vez:\*\* los mismos pesos; busca una rep más\./);
  });
  it('con una molestia apuntada no corrige ni manda subir', () => {
    for (const checkin of [{ molestia: 'hombro izquierdo' }, { nota: 'me duele la rodilla' }]) {
      const c = press(same(3, 60, 10, 'fail'), OK, { today: { checkin } });
      expect(c.title).toBe('Empuje: cuida esa molestia');
      expect(c.body).toMatch(/«.*»[^]*médico o fisioterapeuta/);
      expect(c.body).not.toMatch(/próxima vez:|récord/);
    }
  });
  it('«ninguna» o «sin molestias» no es una molestia', () => {
    for (const checkin of [{ molestia: 'Ninguna' }, { molestia: 'no' }, { nota: 'sin molestias, no me duele nada' }]) {
      expect(press(OK, OK, { today: { checkin } }).title).toBe('Empuje: nada que corregir');
    }
  });
  it('descarga: no corrige', () => {
    expect(press(same(2, 54, 8, 'good'), OK, { today: { isDeload: true } }).title).toBe('Empuje: descarga hecha');
  });
  it('el marcado como principal en la rutina (main: true) no es un músculo y pesa más', () => {
    const day = { name: 'Empuje', exercises: [{ ...PRESS }, { ...SQUAT, main: true }] };
    const last = same(3, 60, 8, 'fail');
    const c = sessionComment(session(HOY, 0, { [PRESS.name]: last, [SQUAT.name]: last }), { sessions: [], days: [day] });
    expect(c.title).toMatch(/sentadilla/);
  });
  it('dos correcciones como mucho', () => {
    const names = ['Press banca', 'Sentadilla', 'Remo barra', 'Curl barra'];
    const last = Object.fromEntries(names.map(n => [n, same(3, 60, 7, 'fail')]));
    const c = sessionComment(session(HOY, 0, last), { sessions: [], days: [{ name: 'Todo', exercises: names.map(name => ({ ...SQUAT, name })) }] });
    expect(c.body.match(/^### /gm)).toHaveLength(2);
  });
  it('si después cambia de rutina, no lo juzga con los ejercicios de otra', () => {
    const c = sessionComment(session(HOY, 0, { 'Prensa': same(4, 100, 12, 'hard') }), { sessions: [], days: [DAY] });
    expect(c.title).toBe('Entreno: primer entreno apuntado'); // ni el día ni el rango (8-12, el de la biblioteca) son de Empuje
    expect(c.body).not.toMatch(/###/);
  });
  it('habla de la app, no de un entrenador ni del lunes', () => {
    const texts = [press([[60, 8, 'good'], [60, 8, 'hard'], [60, 8, 'hard']]), press(OK), press([[60, 8, 'hard'], [60, 7, 'hard'], [60, 7, 'fail']])].map(all).join();
    expect(texts).not.toMatch(/entrenador|lunes|conversación|criterio mío/i);
  });
});
