import { describe, expect, it } from 'vitest';
import { computeTarget, fmtKg, snapKg, weightStep, workingSets } from '../../src/domain/target';
import { CURL, past, PRESS, same } from '../fakes/training';

const TODAY = '2026-06-15';
const target = (history, ex = PRESS, opts = {}) => computeTarget(ex, history, { today: TODAY, dayIndex: 0, ...opts });
const asked = (t) => t.sets.map(s => `${s.kg}x${s.reps}`).join(' ');

describe('peso de trabajo', () => {
  it('es el que tiene más series; a igualdad, el mayor', () => {
    expect(workingSets(past('', [[65, 6], [60, 8], [60, 8]]).sets).w).toBe(60);
    expect(workingSets(past('', [[60, 8], [62.5, 8]]).sets).w).toBe(62.5);
  });
  it('las series bajadas por un aviso no cuentan', () => {
    expect(workingSets(past('', [[60, 8], [57.5, 8, null, { live: true }], [57.5, 8, null, { live: true }]]).sets).w).toBe(60);
  });
  it('sin series hechas no hay peso', () => {
    expect(workingSets([{ kg: '', reps: '' }])).toEqual({ w: null, work: [] });
    expect(workingSets(undefined).w).toBeNull();
  });
});

describe('objetivo del día: doble progresión', () => {
  it('sin historial no dice nada', () => {
    expect(target([])).toBeNull();
    expect(computeTarget(null, [])).toBeNull();
  });

  it('dentro del rango: primero iguala las series y luego sube la primera', () => {
    const after = (...reps) => asked(target([past('2026-06-08', reps.map(n => [60, n]))], { ...PRESS, sets: reps.length })).replaceAll('60x', '');
    expect(after(9, 8, 8)).toBe('9 9 8');
    expect(after(9, 9, 8)).toBe('9 9 9');
    expect(after(9, 9, 9)).toBe('10 9 9');
    expect(after(10, 9, 8)).toBe('10 10 8');
    expect(after(8, 10, 8)).toBe('9 10 8');
    expect(after(9, 9, 8, 8)).toBe('9 9 9 8');
    expect(after(12, 9, 9)).toBe('10 10 9');
  });

  it('dice en qué serie va la rep y que en otra también vale', () => {
    expect(target([past('2026-06-08', [[60, 9], [60, 8], [60, 8]])]).reason).toBe('+1 rep en la 2.ª o en otra');
  });

  it('con top set, las back off también se igualan primero', () => {
    const top = { ...PRESS, type: 'basic', scheme: 'topback', topReps: [4, 6], backReps: [6, 10], backSets: 3 };
    const h = [past('2026-06-08', [[80, 5, null, { isTopSet: true }], [60, 9], [60, 8], [60, 8]])];
    expect(target(h, top).text).toContain('9 · 9 · 8');
  });

  it('mismo peso y una sola rep más', () => {
    expect(asked(target([past('2026-06-08', [[60, 10], [60, 9], [60, 8]])]))).toBe('60x10 60x10 60x8');
  });

  it('por debajo del mínimo: primero el mínimo', () => {
    expect(asked(target([past('2026-06-08', [[60, 8], [60, 7], [60, 6]])]))).toBe('60x8 60x8 60x7');
  });

  it('si la primera iba sobrada y las otras no llegaron, reparte: no pide más reps en total', () => {
    const after = (...r) => asked(target([past('2026-06-08', r.map(n => [60, n]))])).replaceAll('60x', '');
    expect(after(10, 7, 7)).toBe('8 8 8');
    expect(after(10, 8, 7)).toBe('9 8 8');
    expect(after(10, 10, 7)).toBe('10 9 8');
    expect(after(10, 6, 5)).toBe('8 7 6');
    expect(after(9, 7, 6)).toBe('8 8 7'); // nadie baja del mínimo por ayudar a otra
    expect(after(8, 8, 7)).toBe('8 8 8');
  });

  it('reparte también si la última vez tuvo que bajar de peso', () => {
    const own = target([past('2026-06-08', [[60, 10], [60, 7], [50, 8]])]);
    expect(asked(own)).toBe('60x8 60x8 60x8');
    expect(own.reason).toBe('2 reps menos que la última vez en la 1.ª: guarda fuerzas para llegar a 8 en todas');
    const live = target([past('2026-06-08', [[60, 10], [60, 7], [57.5, 8, null, { live: true }]])]);
    expect(asked(live)).toBe('60x8 60x8 60x8');
  });

  it('tope en todas: sube un salto y pide el mínimo', () => {
    const t = target([past('2026-06-08', same(3, 60, 10, 'hard'))]);
    expect(asked(t)).toBe('62.5x8 62.5x8 62.5x8');
    expect(t.text).toBe('Sube a 62,5 kg × 8-10');
  });

  it('faltan series: no sube aunque las hechas lleguen al tope', () => {
    expect(asked(target([past('2026-06-08', same(2, 60, 10))]))).toBe('60x10 60x10 60x10');
  });

  it('tope con «Fallo»: repite una vez y, si vuelve a llegar, sube', () => {
    const top = [[60, 10], [60, 10], [60, 10, 'fail']];
    expect(target([past('2026-06-08', top)]).text).toMatch(/^Hoy: repite 60 kg/);
    expect(target([past('2026-06-08', top), past('2026-06-01', top)]).text).toMatch(/^Sube a 62,5/);
  });

  it('un «Al límite» de antes cuenta como Justo: sube', () => {
    expect(target([past('2026-06-08', [[60, 10], [60, 10], [60, 10, 'limit']])]).text).toMatch(/^Sube a 62,5/);
  });

  it('con @8 en todas (rumano), un Justo también frena, una vez', () => {
    const rdl = { ...PRESS, targetRpe: [8] };
    const top = (e) => past('2026-06-08', [[60, 10, 'good'], [60, 10, 'good'], [60, 10, e]]);
    expect(target([top('good')], rdl).text).toMatch(/^Sube a 62,5/);
    for (const e of ['hard', 'limit', 'fail']) expect(target([top(e)], rdl).text).toMatch(/^Hoy: repite 60 kg/);
    expect(target([top('hard')], rdl).reason).toMatch(/más duro de lo que toca/);
    expect(target([top('hard'), past('2026-06-01', same(3, 60, 10, 'hard'))], rdl).text).toMatch(/^Sube a 62,5/);
  });

  it('en máquinas y aislamientos, «Fallo» en la última sí vale para subir; antes, no', () => {
    const curl = { ...CURL, stack: undefined, increment: 2 };
    expect(target([past('2026-06-08', [[20, 12], [20, 12], [20, 12, 'fail']])], curl).text).toMatch(/^Sube a 22/);
    expect(target([past('2026-06-08', [[20, 12, 'fail'], [20, 12], [20, 12]])], curl).text).toMatch(/repite/);
  });

  it('compara con el mismo día de la rutina aunque haya algo más reciente en otro', () => {
    const h = [past('2026-06-11', same(3, 70, 8), { workoutId: 4 }), past('2026-06-08', [[60, 9], [60, 8], [60, 8]])];
    expect(asked(target(h))).toBe('60x9 60x9 60x8');
  });

  it('solo en definición añade que igualar también vale', () => {
    const h = [past('2026-06-08', same(3, 60, 9))];
    expect(target(h, PRESS, { phase: 'cut' }).reason).toMatch(/igualar también vale/);
    expect(target(h, PRESS, { phase: 'bulk' }).reason).not.toMatch(/igualar/);
  });
});

describe('después de subir de peso', () => {
  it('vuelve si la primera serie queda 2 o más por debajo del mínimo', () => {
    const h = [past('2026-06-08', [[62.5, 6], [62.5, 6], [62.5, 5]]), past('2026-06-01', same(3, 60, 10))];
    expect(target(h).text).toBe('Vuelve a 60 kg × 10 · 10 · 10');
  });
  it('con 1 por debajo, sigue intentándolo', () => {
    const h = [past('2026-06-08', [[62.5, 7], [62.5, 7], [62.5, 6]]), past('2026-06-01', same(3, 60, 10))];
    expect(asked(target(h))).toBe('62.5x8 62.5x8 62.5x7');
  });
  it('vuelve tras 3 sesiones sin llegar al mínimo (4 en definición)', () => {
    const bad = (d) => past(d, [[62.5, 8], [62.5, 7], [62.5, 7]]);
    const h = [bad('2026-06-08'), bad('2026-06-01'), bad('2026-05-25'), past('2026-05-18', same(3, 60, 10))];
    expect(target(h).text).toMatch(/^Vuelve a 60/);
    expect(target(h, PRESS, { phase: 'cut' }).text).toMatch(/^Hoy: 62,5/);
  });
  it('un día de mal sueño no cuenta para volver', () => {
    const h = [past('2026-06-08', [[62.5, 6], [62.5, 6], [62.5, 5]], { checkin: { sueno: 'mal' } }), past('2026-06-01', same(3, 60, 10))];
    expect(target(h).text).toMatch(/^Hoy: 62,5/);
  });
  it('si ya volvió dos veces de ese peso, se decide en el informe semanal; con el rango nuevo (`fresh`), vuelve a subir', () => {
    const ok = (d) => past(d, same(3, 60, 10)), fail = (d) => past(d, same(3, 62.5, 6));
    const h = [ok('2026-06-08'), fail('2026-06-01'), ok('2026-05-25'), fail('2026-05-18'), ok('2026-05-11')];
    expect(target(h).reason).toMatch(/en el informe semanal/);
    expect(target(h).blocked).toBe(62.5);
    expect(target(h, { ...PRESS, fresh: '2026-06-08' }).sets[0].kg).toBe(62.5);
  });
  it('si la última vez un aviso le hizo bajar, primero completar las series con ese peso', () => {
    const h = [past('2026-06-08', [[60, 9], [60, 8], [57.5, 8, null, { live: true }]])];
    expect(asked(target(h))).toBe('60x9 60x8 60x8');
  });
});

describe('pausas', () => {
  it('14 días sin entrenar nada: repite aunque tocara subir', () => {
    const h = [past('2026-05-30', same(3, 60, 10))];
    expect(target(h, PRESS, { trainingDates: ['2026-05-30'] }).text).toMatch(/repite 60/);
    expect(target(h, PRESS, { trainingDates: ['2026-05-30', '2026-06-06'] }).text).toMatch(/^Sube/);
  });
  it('más de 28 días sin el ejercicio: retoma con el peso de trabajo, sin subir', () => {
    const t = target([past('2026-05-01', [[65, 5], ...same(3, 60, 10)])]);
    expect(t.stale).toBe(true);
    expect(asked(t)).toBe('60x10 60x10 60x10');
  });
});

describe('serie principal y back-offs', () => {
  const ex = { name: 'Banca', type: 'basic', scheme: 'topback', loadType: 'bar', topReps: [4, 6], backReps: [6, 8], backSets: 2 };
  it('cada parte progresa por su cuenta', () => {
    const h = [past('2026-06-08', [[100, 6, null, { isTopSet: true }], [85, 8, null, { isBackOff: true }], [85, 7, null, { isBackOff: true }]])];
    expect(asked(target(h, ex))).toBe('102.5x4 85x8 85x8');
  });
});

describe('saltos de peso', () => {
  it('manda el de la rutina; si no, barra 2,5 y mancuernas 2', () => {
    expect(weightStep({ loadType: 'bar', increment: 5 }, []).step).toBe(5);
    expect(weightStep({ loadType: 'bar' }, []).step).toBe(2.5);
    expect(weightStep({ loadType: 'dumbbell' }, []).step).toBe(2);
  });
  it('en máquinas sale del historial, si se ha visto dos veces', () => {
    const h = [80, 75, 70].map((kg, i) => past(`2026-06-0${3 - i}`, same(3, kg, 8)));
    expect(weightStep({ loadType: 'machine' }, h).step).toBe(5);
    expect(weightStep({ loadType: 'machine' }, h.slice(0, 2)).step).toBeNull();
  });
  it('si no se sabe el salto, pide subir al siguiente peso sin inventarlo', () => {
    const t = target([past('2026-06-08', same(3, 40, 10))], { ...PRESS, loadType: 'machine' });
    expect(t.needsStep).toBe(true);
    expect(t.sets[0]).toEqual({ kg: null, reps: 8 });
  });
  it('pila en libras: propone siempre kilos enteros', () => {
    expect(weightStep(CURL, []).stepLb).toBe(5);
    expect(snapKg(CURL, [], 11.34)).toBe(11);
    expect(snapKg(CURL, [past('2026-06-08', same(3, 83.6, 10))], 83.7)).toBe(84); // aunque antes lo apuntara con decimales
    expect(target([past('2026-06-08', same(3, 89, 12))], CURL).text).toBe('Sube a 91 kg × 10-12');
  });
  it('pila en libras: si toca repetir, el peso es el que apuntó', () => {
    expect(target([past('2026-06-08', same(3, 11.3, 10))], CURL).sets[0].kg).toBe(11.3);
  });
  it('escribe los kilos con coma y sin ceros de más', () => {
    expect([62.5, 60, 0, null].map(fmtKg)).toEqual(['62,5', '60', '0', '']);
  });
});
