// El informe del lunes sin entrenador (repo entrenador: reglas-entrenador.md §1, §2, §2b, §2c, §4 y §5).
import { describe, expect, it } from 'vitest';
import { answered, applyProposal, asMessages, mondayReport } from '../../src/domain/monday';
import { computeTarget } from '../../src/domain/target';
import { getExerciseHistory } from '../../src/domain/workouts';
import { CURL, PRESS, ROUTINE, ROW, same, session, SQUAT } from '../fakes/training';

const MONDAY = '2026-06-15'; // informe de la semana del 8 al 14
const back = (weeks, day = 0) => new Date(Date.parse('2026-06-08T00:00:00Z') + (day - 7 * weeks) * 86400000).toISOString().slice(0, 10);
/** Un entreno por semana de `Empuje` con estos presses, del más antiguo al último. */
const pressWeeks = (list, extra = () => ({})) => list.map((sets, i) => session(back(list.length - 1 - i), 0, { [PRESS.name]: sets }, extra(i)));
const report = (sessions, opts = {}) => mondayReport({ sessions, routine: ROUTINE, today: MONDAY, goal: 3, phase: 'bulk', answers: [], ...opts });
const flat = pressWeeks(Array(7).fill([[60, 9, 'hard'], [60, 8, 'hard'], [60, 8, 'hard']]));

describe('informe del lunes', () => {
  it('sin entrenos la semana pasada no hay informe', () => {
    expect(report([])).toBeNull();
    expect(report([session('2026-06-15', 0, { [PRESS.name]: [[60, 8]] })])).toBeNull();
  });
  it('dura toda la semana y no cambia con lo que se entrene en ella', () => {
    const a = report(flat), b = report([...flat, session('2026-06-16', 0, { [PRESS.name]: [[80, 8]] })], { today: '2026-06-18' });
    expect(b).toEqual(a);
    expect(a.date).toBe(MONDAY);
  });
  it('la primera semana no compara', () => {
    const r = report(flat.slice(-1));
    expect(r.title).toBe('Semana del 8/6: 1 de 3 entrenos');
    expect(r.body).toMatch(/aún no hay con qué comparar/);
    expect(r.body).toMatch(/^Semáforo: sin datos · /m);
  });
  it('lee la semana según la fase: en definición, mantener es bueno', () => {
    expect(report(flat, { phase: 'cut' }).body).toMatch(/en definición eso ya es un buen resultado/);
    expect(report(flat).body).toMatch(/Más o menos como las últimas veces/);
    const up = pressWeeks([[[60, 8], [60, 8], [60, 8]], [[60, 10], [60, 10], [60, 10]]]);
    expect(report(up).body).toMatch(/Suben más ejercicios de los que bajan/);
  });
  it('con una molestia lo dice y no propone nada que cargue más', () => {
    const r = report(pressWeeks(flat.map(s => s.exercises[0].sets.map(x => [x.kg, x.reps, x.effort])), i => (i === 6 ? { checkin: { molestia: 'codo' } } : {})));
    expect(r.body).toMatch(/### Ojo\n.*«codo»/);
    expect(r.proposals).toEqual([]);
  });
  it('en qué fijarte: el sueño, el fallo antes de tiempo y las bajadas en directo; dos como mucho', () => {
    const tired = i => ({ checkin: i > 4 ? { sueno: 'mal' } : {} });
    const week = [0, 1, 2].map(d => session(back(0, d), d, { [ROUTINE.days[d].exercises[0].name]: [[60, 9, 'fail'], [60, 9, 'fail'], [60, 8, 'fail']] }, tired(9)));
    const r = report(week);
    expect(r.body).toMatch(/Dormiste mal en 3 de 3 entrenos/);
    expect(r.body).toMatch(/En 6 series fallaste antes de la última/);
    const live = pressWeeks(Array(3).fill([[60, 8], [60, 7], [55, 8, null, { live: true }]]));
    expect(report(live).body).toMatch(/3 sesiones seguidas bajando de 60 a 55 kg[^]*empieza con 55 kg/);
  });
  it('si entrena menos días de los de su rutina, se lo dice un lunes de cada cuatro', () => {
    const said = [0, 1, 2, 3].map(w => {
      const today = new Date(Date.parse(MONDAY) + w * 7 * 86400000).toISOString().slice(0, 10);
      const sessions = Array.from({ length: 16 }, (_, i) => session(new Date(Date.parse(today) - (i % 2 + 2 + 7 * (i >> 1)) * 86400000).toISOString().slice(0, 10), i % 2, { [PRESS.name]: same(3, 60, 8, 'hard') }));
      return /entrenando unos 2 días y tu rutina es de 3/.test(report(sessions, { today }).body);
    });
    expect(said.filter(Boolean)).toHaveLength(1);
  });
  it('sin nada que baje, el semáforo lo dice sin números raros', () => {
    expect(report([...flat, ...flat.map(s => ({ ...s, workoutId: 1, exercises: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(name => ({ ...s.exercises[0], name })) }))]).body).toMatch(/Semáforo: verde · Ninguno de los 8 ejercicios comparados rinde menos\./);
  });
  it('sin entrenador ni jerga', () => {
    const r = report(flat);
    expect([r.body, ...r.proposals.map(p => p.title + p.body)].join()).not.toMatch(/entrenador el lunes|@\d|RIR|undefined|NaN|null/);
  });
});

describe('sale al acabar la semana, sin esperar al lunes', () => {
  // La semana del 15, con su rutina de 3 días; la del 8 ya tiene su informe.
  const THIS = [['2026-06-15', 0, PRESS], ['2026-06-17', 1, SQUAT], ['2026-06-19', 2, ROW]]
    .map(([date, d, ex]) => session(date, d, { [ex.name]: same(3, 60, 8, 'hard') }));
  const NEXT = '2026-06-22';

  it('con el último entreno que buscaba, el de esta semana; antes, el de la pasada', () => {
    expect(report([...flat, ...THIS.slice(0, 2)], { today: '2026-06-19' })).toMatchObject({ date: MONDAY, title: 'Semana del 8/6: 1 de 3 entrenos' });
    const r = report([...flat, ...THIS], { today: '2026-06-19' });
    expect(r).toMatchObject({ date: NEXT, title: 'Semana del 15/6: 3 de 3 entrenos' });
    expect(r.week.trainings).toBe(3);
  });
  it('cuentan los días que quiere entrenar cada uno', () => {
    expect(report([...flat, ...THIS.slice(0, 2)], { today: '2026-06-17', goal: 2 }).date).toBe(NEXT);
    expect(report([...flat, ...THIS], { today: '2026-06-19', goal: 4 }).date).toBe(MONDAY);
  });
  it('uno abierto y guardado sin series no cuenta', () => {
    expect(report([...flat, ...THIS.slice(0, 2), session('2026-06-19', 2, {})], { today: '2026-06-19' }).date).toBe(MONDAY);
  });
  it('el lunes sigue siendo el mismo, con lo que ya contestó, y dura hasta acabar la siguiente', () => {
    const sessions = [...flat, ...THIS], early = report(sessions, { today: '2026-06-19' });
    expect(report(sessions, { today: NEXT })).toEqual(early);
    expect(report(sessions, { today: '2026-06-25' })).toEqual(early);
    const [p] = early.proposals;
    const answers = answered([], p, 'rejected', '2026-06-19', early.date);
    expect(report(sessions, { today: NEXT, answers }).proposals).toMatchObject([{ ref: p.ref, status: 'rejected' }]);
  });
  it('si entrena un día más, también entra: puede ser uno de su rutina', () => {
    const r = report([...flat, ...THIS, session('2026-06-20', 0, { [PRESS.name]: same(3, 60, 8, 'hard') })], { today: '2026-06-20' });
    expect(r).toMatchObject({ date: NEXT, title: 'Semana del 15/6: 4 entrenos' });
  });
  it('un cambio aceptado nada más entrenar se juzga desde la vez siguiente', () => {
    const accepted = { ref: `sets-0-${PRESS.name}`, kind: 'sets', name: PRESS.name, day: 0, status: 'applied', at: '2026-05-11', week: '2026-05-11' };
    // Ese mismo 11 de mayo ya había hecho press; después, 4 veces igual: solo 3 sin mejorar.
    expect(report(flat.slice(1), { answers: [accepted] }).proposals).toEqual([]);
  });
});

describe('propuestas', () => {
  const only = (sessions, opts) => { const r = report(sessions, opts); expect(r.proposals).toHaveLength(1); return r.proposals[0]; };
  const after = (p, date = MONDAY) => applyProposal(ROUTINE, p, date).days[0].exercises.find(e => e.name === (p.change.to?.name ?? PRESS.name));

  it('parado 4 sesiones: menos reps y más peso, y el objetivo del siguiente día ya sube', () => {
    const p = only(flat);
    expect(p.title).toBe('Press inclinado: de 8-10 a 6-8 reps, con más peso');
    expect(after(p).reps).toEqual([6, 8]);
    const goal = computeTarget(after(p), getExerciseHistory(flat, PRESS.name), { today: MONDAY, dayIndex: 0 });
    expect(goal.sets[0]).toEqual({ kg: 62.5, reps: 6 });
    expect(ROUTINE.days[0].exercises[0]).toEqual(PRESS); // la de antes no se toca
  });
  it('en definición estar igual no es estar parado', () => expect(report(flat, { phase: 'cut' }).proposals).toEqual([]));
  it('avanzando, o con menos de 4 sesiones sin mejorar, nada', () => {
    expect(report(pressWeeks([8, 8, 9, 9, 10, 10].map(r => same(3, 60, r)))).proposals).toEqual([]);
    expect(report(flat.slice(-3)).proposals).toEqual([]);
  });
  it('si dormía mal o dejaba reps, primero eso: no toca el ejercicio', () => {
    const list = flat.map(s => s.exercises[0].sets.map(x => [x.kg, x.reps, x.effort]));
    const r = report(pressWeeks(list, i => ({ checkin: i > 4 ? { sueno: 'mal' } : {} })));
    expect(r.proposals).toEqual([]);
    const easy = report(pressWeeks(Array(7).fill([[60, 9, 'good'], [60, 8, 'good'], [60, 8, 'easy']])));
    expect(easy.proposals).toEqual([]);
    expect(easy.body).toMatch(/press inclinado.*reps.*apura la última/i);
  });
  it('si llega con agujetas o sale duro las dos últimas veces, una serie menos', () => {
    const list = flat.map(s => s.exercises[0].sets.map(x => [x.kg, x.reps, x.effort]));
    const p = only(pressWeeks(list, i => ({ checkin: i > 4 ? { agujetas_llegada: 'si' } : {} })));
    expect(p.title).toBe('Press inclinado: una serie menos');
    expect(after(p).sets).toBe(2);
  });
  it('si ya se cambiaron las reps y sigue parado, otro parecido; el principal del día no se cambia', () => {
    const curl = Array.from({ length: 8 }, (_, i) => session(back(7 - i), 0, { [PRESS.name]: same(3, 60 + i * 2.5, 9), [CURL.name]: same(3, 20, 11, 'hard') }));
    const said = [{ ref: `reps-0-${CURL.name}`, name: CURL.name, status: 'applied', at: back(6) }];
    const p = only(curl, { answers: said });
    expect(p.title).toMatch(/^Curl polea: probar /);
    const next = applyProposal(ROUTINE, p, MONDAY).days[0].exercises;
    expect(next).toHaveLength(2);
    expect(next[1]).toMatchObject({ name: p.change.to.name, sets: 3, reps: [10, 12] });
    expect(report(flat, { answers: [{ ref: `reps-0-${PRESS.name}`, name: PRESS.name, status: 'applied', at: back(9) }] }).proposals).toEqual([]);
  });
  it('baja 3 sesiones seguidas: una serie menos, también en definición', () => {
    const list = [...Array(5).fill(same(3, 60, 10, 'hard')), ...Array(3).fill(same(3, 60, 7, 'hard'))];
    const p = only(pressWeeks(list), { phase: 'cut' });
    expect(p.title).toBe('Press inclinado: una serie menos');
    expect(p.body).toMatch(/3 sesiones seguidas por debajo/);
  });
  it('si la última vez ya remontó, o esa semana no lo hizo, no se toca', () => {
    const list = [...Array(5).fill(same(3, 60, 10, 'hard')), same(3, 60, 7, 'hard'), same(3, 60, 7, 'hard'), same(3, 60, 8, 'hard')];
    expect(report(pressWeeks(list), { phase: 'cut' }).proposals).toEqual([]);
    expect(report(pressWeeks(list)).proposals).toEqual([]);
    const missed = [...flat.map(s => ({ ...s, date: new Date(Date.parse(s.date) - 7 * 86400000).toISOString().slice(0, 10) })), session(back(0), 1, { [SQUAT.name]: same(3, 100, 7) })];
    expect(report(missed).proposals).toEqual([]);
  });
  it('volvió dos veces del mismo salto: uno más pequeño o, si no hay, más reps antes de subir', () => {
    const up = same(3, 65, 5, 'hard'), top = same(3, 60, 10, 'good');
    const sessions = pressWeeks([top, up, top, up, top]);
    const big = { ...ROUTINE, days: [{ ...ROUTINE.days[0], exercises: [{ ...PRESS, increment: 5 }, CURL] }, ...ROUTINE.days.slice(1)] };
    const p = report(sessions, { routine: big }).proposals[0];
    expect(p.title).toBe('Press inclinado: subir de 2,5 en 2,5 kg');
    expect(applyProposal(big, p, MONDAY).days[0].exercises[0].increment).toBe(2.5);
    const small = pressWeeks([top, same(3, 62.5, 5), top, same(3, 62.5, 5), top]);
    const wide = only(small);
    expect(wide.title).toBe('Press inclinado: de 8-10 a 8-12 reps');
    // Tras aceptarlo vuelve a proponer subir cuando llegue a 12.
    const done = [...small, session(MONDAY, 0, { [PRESS.name]: same(3, 60, 12, 'good') })];
    expect(computeTarget(after(wide), getExerciseHistory(done, PRESS.name), { today: '2026-06-22', dayIndex: 0 }).sets[0].kg).toBe(62.5);
  });
  it('semáforo en rojo: solo la descarga; si viene de semanas cortas, no', () => {
    const names = ['Uno', 'Dos', 'Tres', 'Cuatro'];
    const routine = { days: [0, 1, 2].map(d => ({ name: `Día ${d}`, exercises: names.map(n => ({ ...ROW, name: `${n} ${d}` })) })) };
    const train = (skip = () => false) => Array.from({ length: 9 }, (_, w) => [0, 1, 2].filter(d => !skip(w, d))
      .map(d => session(back(8 - w, d * 2), d, Object.fromEntries(names.map(n => [`${n} ${d}`, same(3, 60, w > 6 ? 6 : 10, 'hard')]))))).flat();
    const p = only(train(), { routine });
    expect([p.ref, p.title]).toEqual([`descarga-${MONDAY}`, 'Una semana de descarga']);
    const short = report(train((w, d) => w === 6 && d > 0), { routine });
    expect(short.proposals).toEqual([]);
    expect(short.body).toMatch(/Semáforo: rojo · .*semanas cortas/);
    expect(report(train(), { routine }).body).not.toMatch(/no cambiar la rutina/); // ya lo dice la descarga
    // Rechazada, no vuelve a salir en 4 semanas.
    expect(report(train(), { routine, answers: [{ ref: 'descarga-2026-06-08', status: 'rejected', at: '2026-06-08' }] }).proposals).toEqual([]);
  });
});

describe('respuestas', () => {
  const [p] = report(flat).proposals;
  it('la contestada se queda en el informe de esa semana y no se repite en 4', () => {
    const answers = answered([], p, 'applied', '2026-06-16', MONDAY);
    expect(report(flat, { answers }).proposals).toMatchObject([{ ref: p.ref, title: p.title, status: 'applied' }]);
    expect(report(flat, { answers, today: '2026-06-16' }).body).toBe(report(flat).body);
    const later = Array.from({ length: 3 }, (_, i) => session(`2026-06-${15 + i * 7}`, 0, { [PRESS.name]: same(3, 60, 8, 'hard') }));
    expect(report([...flat, ...later], { answers, today: '2026-07-06' }).proposals).toEqual([]);
  });
  it('cambiar de idea sustituye la respuesta, y solo se guardan las últimas', () => {
    const one = answered([], p, 'applied', MONDAY, MONDAY);
    expect(answered(one, p, 'rejected', MONDAY, MONDAY)).toMatchObject([{ status: 'rejected' }]);
    const many = Array.from({ length: 60 }, (_, i) => ({ ref: `x-${i}`, at: MONDAY }));
    expect(answered(many, p, 'applied', MONDAY, MONDAY)).toHaveLength(40);
  });
  it('guarda el cambio para poder aceptar después, y suelta el texto a la semana siguiente', () => {
    const one = answered([], p, 'rejected', MONDAY, MONDAY);
    expect(one[0].change).toEqual(p.change);
    const [old] = answered(one, { ...p, ref: 'otra' }, 'applied', '2026-06-22', '2026-06-22');
    expect(old).toEqual({ ref: p.ref, name: p.name, day: 0, kind: 'reps', status: 'rejected', at: MONDAY, week: MONDAY });
  });
  it('contestada una descarga, esa semana no propone nada más', () => {
    const answers = answered([], { ref: `descarga-${MONDAY}`, kind: 'deload', title: 'Una semana de descarga' }, 'rejected', MONDAY, MONDAY);
    expect(report(flat, { answers }).proposals).toHaveLength(1);
  });
  it('una descarga aceptada se lee como las del entrenador', () => {
    expect(asMessages([{ ref: 'descarga-2026-06-15', status: 'applied', at: '2026-06-16' }]))
      .toMatchObject([{ kind: 'proposal', proposal_ref: 'descarga-2026-06-15', status: 'applied' }]);
    expect(asMessages(undefined)).toEqual([]);
  });
});
