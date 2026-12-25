import { describe, expect, it } from 'vitest';
import { advise, AVOID, catalog, FOCUS, maxWeak, planOf, planRoutine, planTypes, toggle, WEAK, weekSpread } from '../../src/domain/plans';
import { EXERCISE_LIBRARY } from '../../src/domain/exercise-library';
import { dayMinutes, fillExercise, routineProblem, weeklySets } from '../../src/domain/routine';

const NAMES = new Set(EXERCISE_LIBRARY.map(e => e.name));
const names = (days) => days.flatMap(d => d.exercises.map(e => e.name));
const vol = (days) => Object.fromEntries(weeklySets(days).map(v => [v.muscle, v.sets]));
const total = (days) => days.reduce((t, d) => t + d.exercises.reduce((x, e) => x + e.sets, 0), 0);
const ask = (a) => advise({ level: 'old', days: 4, ...a });
const MUSCLES = ['Pecho', 'Espalda', 'Hombro', 'Bíceps', 'Tríceps', 'Cuádriceps', 'Femoral', 'Glúteo'];

describe('catálogo', () => {
  it('todas se pueden guardar tal cual, con ejercicios de la biblioteca y sin repetir en el mismo día', () => {
    expect(catalog.length).toBeGreaterThanOrEqual(12);
    for (const p of catalog) {
      const r = planRoutine(p);
      expect(routineProblem(r), p.id).toBeNull();
      expect(names(r.days).filter(n => !NAMES.has(n)), p.id).toEqual([]);
      for (const d of r.days) {
        expect(new Set(d.exercises.map(e => e.name)).size, `${p.id} ${d.name}`).toBe(d.exercises.length);
        expect(d.focus).not.toBe('');
        for (const e of d.exercises) expect(fillExercise(e)).toBe(e);
      }
    }
  });
  it('no hay dos con el mismo nombre, y se sabe de cuál salió una guardada', () => {
    const all = catalog.map(p => planRoutine(p).name);
    expect(new Set(all).size).toBe(all.length);
    for (const p of catalog) expect(planOf(planRoutine(p))).toBe(p);
    const p = catalog[0];
    expect(planOf({ name: `${planRoutine(p).name} (2)` })).toBe(p);
    expect(planOf({ name: 'La mía' })).toBeUndefined();
  });
  it('en las de glúteo, el glúteo es el que más series tiene', () => {
    for (const p of catalog.filter(p => p.glute)) expect(Math.max(...Object.values(vol(planRoutine(p).days))), p.id).toBe(vol(planRoutine(p).days).Glúteo);
  });
  it('tal cual, sin cuestionario, ninguna deja un músculo corto ni un día eterno', () => {
    for (const p of catalog) {
      const { days } = planRoutine(p), v = vol(days);
      for (const m of MUSCLES) expect(v[m], `${p.id} ${m}`).toBeGreaterThanOrEqual(p.starter ? 4 : 6);
      for (const d of days) expect(dayMinutes(d), `${p.id} ${d.name}`).toBeLessThanOrEqual(75);
    }
  });
  it('las de empezar no llegan cerca del límite', () => {
    for (const p of catalog.filter(p => p.starter)) for (const d of planRoutine(p).days) for (const e of d.exercises) expect(e.targetRpe).toEqual([8]);
  });
});

describe('marcar respuestas', () => {
  it('se marca y se desmarca, y al llegar al tope no entra otra', () => {
    expect(toggle([], 'Pecho', 2)).toEqual(['Pecho']);
    expect(toggle(['Pecho'], 'Pecho', 2)).toEqual([]);
    expect(toggle(['Pecho', 'Hombro'], 'Brazos', 2)).toEqual(['Pecho', 'Hombro']);
  });
  it('entre prioridad y débiles, no más músculos que días', () => {
    expect(maxWeak({ days: 2, focus: ['Pecho', 'Hombro'] })).toBe(0);
    expect(maxWeak({ days: 3, focus: ['Pecho', 'Hombro'] })).toBe(1);
    expect(maxWeak({ days: 5, focus: ['Pecho', 'Hombro'] })).toBe(2);
  });
});

describe('recomendar', () => {
  it('quien nunca ha entrenado va 3 días como mucho, casi todo en máquinas, y se le dice', () => {
    const a = advise({ level: 'new', days: 5 });
    expect(a.days).toHaveLength(3);
    expect(a.plan.starter).toBe(true);
    expect(a.reasons.join(' ')).toContain('3 días');
  });
  it('empezar con glúteo y 3 días: dos de glúteo y pierna y uno de parte de arriba', () => {
    const a = advise({ level: 'new', days: 3, focus: ['Glúteo'] });
    expect(a.days.map(d => d.name)).toEqual(['Glúteo y pierna A', 'Parte de arriba', 'Glúteo y pierna B']);
    const v = vol(a.days);
    expect(v.Glúteo).toBeGreaterThan(v.Pecho);
  });
  it('con experiencia salen los días que pide', () => {
    for (const days of [2, 3, 4, 5, 6]) expect(ask({ days }).days).toHaveLength(days);
  });
  it('el bíceps débil: más series, dos días por semana y delante de los demás aislamientos', () => {
    const a = ask({ days: 3, weak: ['Bíceps'], phase: 'bulk' });
    expect(vol(a.days).Bíceps).toBeGreaterThanOrEqual(vol(ask({ days: 3 }).days).Bíceps + 3);
    const with_ = a.days.filter(d => d.exercises.some(e => /^Curl/.test(e.name)));
    expect(with_.length).toBeGreaterThanOrEqual(2);
    for (const d of with_) expect(d.exercises.find(e => e.type === 'iso').name).toMatch(/^Curl/);
    expect(a.reasons.join(' ')).toMatch(/Bíceps/);
  });
  it('en definición, lo añadido sale de otros músculos: el mismo total de series', () => {
    const cut = ask({ weak: ['Bíceps'], phase: 'cut' }), bulk = ask({ weak: ['Bíceps'], phase: 'bulk' }), base = ask({});
    expect(total(cut.days)).toBe(total(base.days));
    expect(total(bulk.days)).toBeGreaterThan(total(base.days));
    expect(vol(cut.days).Bíceps).toBeGreaterThan(vol(base.days).Bíceps);
  });
  it('dos prioridades a la vez', () => {
    const v = vol(ask({ focus: ['Pecho', 'Hombro'] }).days), base = vol(ask({}).days);
    expect(v.Pecho).toBeGreaterThan(base.Pecho);
    expect(v.Hombro).toBeGreaterThan(base.Hombro);
  });
  it('lo que no quiere hacer se cambia por otro del mismo músculo, y se dice cuál', () => {
    const a = ask({ avoid: ['Sentadilla'] });
    expect(names(a.days)).not.toContain('Sentadilla');
    expect(names(a.days)).toContain('Hack squat');
    expect(a.reasons.join(' ')).toContain('Hack squat en vez de Sentadilla');
    expect(ask({ avoid: ['Fondos máquina'] }).reasons.join(' ')).not.toContain('Fondos');
  });
  it('los que se ofrecen con botón salen en alguna rutina', () => {
    const all = new Set(catalog.flatMap(p => names(planRoutine(p).days)));
    for (const n of AVOID) expect(all.has(n), n).toBe(true);
  });

  // Todas las respuestas posibles: ningún músculo sin trabajar y ninguna sesión eterna.
  const upTo2 = (l) => [[], ...l.map(x => [x]), ...l.flatMap((x, i) => l.slice(i + 1).map(y => [x, y]))];
  const FOCI = upTo2(FOCUS.map(f => f.id));
  const wrong = (a) => {
    const { days } = advise(a), v = vol(days), [min, max] = a.level === 'new' ? [4, 14] : [5, 24], out = [];
    for (const m of MUSCLES) if (!(v[m] >= min && v[m] <= max)) out.push(`${m} ${v[m]}`);
    for (const d of days) {
      if (dayMinutes(d) > 75) out.push(`${d.name}: ${dayMinutes(d)} min`);
      if (new Set(d.exercises.map(e => e.name)).size < d.exercises.length) out.push(`repite en ${d.name}`);
      if (d.exercises.some(e => a.avoid?.includes(e.name))) out.push('sale lo que evita');
    }
    return out.length ? [`${JSON.stringify(a)}: ${out.join(', ')}`] : [];
  };
  it.each([2, 3, 4, 5, 6])('con %i días, cualquier respuesta da una rutina equilibrada', (days) => {
    const bad = [], used = new Set();
    for (const focus of FOCI) {
      bad.push(...wrong({ level: 'new', days, focus }));
      for (const phase of ['cut', 'maintenance', 'bulk']) {
        bad.push(...wrong({ level: 'mid', days, focus, phase }));
        const free = WEAK.filter(m => !FOCUS.some(f => focus.includes(f.id) && f.muscles.includes(m)));
        for (const weak of upTo2(free).filter(w => w.length <= maxWeak({ days, focus }))) for (const avoid of [[], AVOID]) bad.push(...wrong({ level: 'old', days, focus, phase, weak, avoid }));
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it('evitar cualquier ejercicio de la biblioteca también', () => {
    const bad = [];
    for (const days of [2, 3, 4, 5, 6]) for (const focus of FOCI) for (const n of NAMES) bad.push(...wrong({ level: 'old', days, focus, avoid: [n] }));
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it('se usan todas las del catálogo menos la de ejemplo', () => {
    const used = new Set();
    for (const level of ['new', 'mid']) for (const days of [2, 3, 4, 5, 6]) for (const focus of FOCI) used.add(advise({ level, days, focus }).plan.id);
    expect(catalog.map(p => p.id).filter(id => !used.has(id))).toEqual(['ejemplo5']);
  });
});

describe('el catálogo por tipos', () => {
  it('cada tipo sale una vez, con sus opciones de menos a más días y sin perder ninguna', () => {
    expect(new Set(planTypes.map(t => t.name)).size).toBe(planTypes.length);
    expect(planTypes.flatMap(t => t.options.map(o => o.plan.id)).sort()).toEqual(catalog.map(p => p.id).sort());
    expect(planTypes.find(t => t.name === 'Glúteo y pierna').options.map(o => o.routine.days.length)).toEqual([3, 4, 5]);
  });
});

describe('cómo se reparte la semana', () => {
  const spread = (id) => weekSpread(planRoutine(catalog.find(p => p.id === id)).days).map(d => d ?? '-').join(' ');
  it('siete huecos, con descanso entre medias si hay sitio, y qué mitad del cuerpo toca', () => {
    expect(spread('entero2')).toBe('both - - both - - -');
    expect(spread('entero3')).toBe('both - both - both - -');
    expect(spread('torso4')).toBe('upper lower - upper lower - -');
    expect(spread('mixta5')).toBe('upper lower upper upper lower - -');
    expect(spread('ppl6')).toBe('upper upper lower upper upper lower -');
  });
  it('unas series sueltas no cambian el día: un día de glúteo con un jalón sigue siendo de pierna', () => {
    expect(spread('gluteo3')).toBe('lower - upper - lower - -');
  });
});
