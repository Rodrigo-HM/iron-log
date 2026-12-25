import { describe, expect, it } from 'vitest';
import { bestMark, markOptions, markView, oneRepMax, suggestGoal } from '../../src/domain/marks';
import { loadPicture, platesInOrder } from '../../src/domain/plates';
import { currentWeight, logWeight, monthlyWeight, trainingYear, weightChange, withWeights } from '../../src/domain/profile';
import { PRESS, ROUTINE, session } from '../fakes/training';

const press = (date, list, extra) => session(date, 0, { 'Press inclinado': list }, extra);

describe('lo que levantarías a una repetición', () => {
  it('Epley: peso × (1 + reps / 30); una rep es lo que has levantado', () => {
    expect(oneRepMax(100, 1)).toBe(100);
    expect(oneRepMax(20, 6)).toBeCloseTo(24);
    expect(oneRepMax(90, 10)).toBeCloseTo(120);
  });
  it('con más de 12 reps no se calcula: deja de ser fiable', () => {
    expect(oneRepMax(50, 12)).toBeCloseTo(70);
    expect(oneRepMax(50, 13)).toBeNull();
    expect(oneRepMax(50, 0)).toBeNull();
  });
});

describe('tu marca en un ejercicio', () => {
  it('la mejor serie, aunque no sea la más pesada, con su fecha', () => {
    const list = [press('2026-06-01', [[80, 8], [85, 3]]), press('2026-06-08', [[80, 6]])];
    expect(bestMark(list, 'Press inclinado')).toMatchObject({ kg: 101.33, set: { kg: 80, reps: 8 }, date: '2026-06-01' });
  });
  it('sin series que valgan, nada; las de descarga no cuentan', () => {
    expect(bestMark([], 'Press inclinado')).toBeNull();
    expect(bestMark([press('2026-06-01', [[20, 15]])], 'Press inclinado')).toBeNull();
    expect(bestMark([press('2026-06-01', [[80, 8]], { isDeload: true })], 'Press inclinado')).toBeNull();
  });
  it('con lastre cuenta tu cuerpo, y el resultado es el lastre', () => {
    const list = [session('2026-06-01', 0, { 'Dominadas lastradas': [[10, 6]] })];
    expect(bestMark(list, 'Dominadas lastradas', { bodyWeight: 80 }).kg).toBeCloseTo(28); // 90 × 1,2 − 80
  });
  it('un cambio brusco de peso es otra máquina: solo cuenta la de ahora', () => {
    const list = [press('2026-06-01', [[85, 8]]), press('2026-06-08', [[35, 8]]), press('2026-06-15', [[36, 8]])];
    expect(bestMark(list, 'Press inclinado').set.kg).toBe(36);
  });
  it('si ese ejercicio ya no se hace en un día de la rutina, manda donde se hace ahora', () => {
    const old = session('2026-01-05', 3, { 'Press inclinado': [[90, 8]] });
    expect(bestMark([old, press('2026-06-08', [[60, 8]])], 'Press inclinado').set.kg).toBe(60);
  });
  it('se pueden elegir los que tienen marca: primero los compuestos y, dentro, los que más has hecho', () => {
    const day = (n, exercises) => session(`2026-06-0${n}`, 0, exercises);
    const list = [
      day(1, { 'Press banca': [[60, 8]], 'Remo con barra': [[60, 8]], 'Curl polea': [[30, 10]] }),
      day(2, { 'Press inclinado': [[60, 8]], 'Remo con barra': [[60, 8]], 'Curl polea': [[30, 10]] }),
      day(3, { 'Curl polea': [[30, 10]], 'Elevaciones de prueba': [[10, 15]] }),
    ];
    expect(markOptions(list, ROUTINE).map(m => [m.name, m.compound, m.times])).toEqual([
      ['Remo con barra', true, 2],
      ['Press inclinado', true, 1], // empate: antes el que está en la rutina
      ['Press banca', true, 1],
      ['Curl polea', false, 3],
    ]);
  });
  it('sin rutina, compuesto o aislado sale del entreno o de la biblioteca', () => {
    const entry = (name, type) => ({ name, type, sets: [{ kg: '20', reps: '8' }] });
    const list = [{ date: '2026-06-01', workoutId: 0, exercises: [entry('Raro aislado', 'iso'), entry('Curl polea'), entry('Raro compuesto', 'basic'), entry('Press banca')] }];
    expect(markOptions(list, null).map(m => m.name)).toEqual(['Raro compuesto', 'Press banca', 'Raro aislado', 'Curl polea']);
  });
});

describe('objetivo de una marca', () => {
  it('propone el siguiente número redondo', () => {
    expect([101.3, 96, 100, 43, 12, 99.6, 39.6].map(suggestGoal)).toEqual([110, 100, 110, 45, 15, 110, 45]);
  });
  it('cuánto llevas; al redondear al objetivo, está conseguido', () => {
    expect(markView({ kg: 90 }, 100)).toEqual({ shown: 90, share: 0.9, done: false });
    expect(markView({ kg: 99.6 }, 100)).toEqual({ shown: 100, share: 1, done: true });
    expect(markView({ kg: 120 }, 100)).toEqual({ shown: 120, share: 1, done: true });
    expect(markView({ kg: 12.4 }, 15).shown).toBe(12.5); // con poco peso, de medio en medio kilo
  });
});

describe('los discos de la barra', () => {
  it('por lado, contando la barra de 20; los que faltan, aparte', () => {
    expect(loadPicture(PRESS, 90, 100)).toEqual({ kind: 'bar', have: [25, 10], missing: [5] });
    expect(loadPicture(PRESS, 60, 100)).toEqual({ kind: 'bar', have: [20], missing: [20] });
    expect(loadPicture(PRESS, 97, 100)).toEqual({ kind: 'bar', have: [25, 10, 2.5], missing: [2.5] });
    expect(loadPicture(PRESS, 100, 100)).toEqual({ kind: 'bar', have: [25, 15], missing: [] });
  });
  it('todo suma los kilos justos', () => {
    const sum = (l) => l.reduce((a, b) => a + b, 0);
    for (let kg = 20; kg <= 220; kg += 5) {
      const p = loadPicture(PRESS, kg, 240);
      expect(20 + 2 * sum(p.have)).toBe(kg);
      expect(20 + 2 * sum([...p.have, ...p.missing])).toBe(240);
    }
  });
  it('es una estimación: lo puesto va de 5 en 5 kg, sin disquitos', () => {
    expect(loadPicture(PRESS, 99, 100)).toEqual({ kind: 'bar', have: [25, 10, 2.5], missing: [2.5] });
    expect(loadPicture(PRESS, 128, 140)).toEqual({ kind: 'bar', have: [25, 25, 2.5], missing: [5, 2.5] });
  });
  it('conseguido: la barra lleva al menos el objetivo y no falta nada', () => {
    expect(loadPicture(PRESS, 98, 97.5)).toEqual({ kind: 'bar', have: [25, 10, 2.5, 1.25], missing: [] });
    expect(loadPicture(PRESS, 120, 100)).toEqual({ kind: 'bar', have: [25, 25], missing: [] });
  });
  it('cada tipo de ejercicio, con lo suyo', () => {
    expect(loadPicture({ name: 'Press mancuernas', loadType: 'dumbbell' }, 22, 26)).toEqual({ kind: 'dumbbell', have: [10, 1], missing: [2] });
    expect(loadPicture({ name: 'Dominadas lastradas', loadType: 'bar' }, 15, 20)).toEqual({ kind: 'belt', have: [15], missing: [5] });
    // En la Smith se apuntan solo los discos: su barra pesa distinto en cada gimnasio.
    expect(loadPicture({ name: 'Press inclinado Smith', loadType: 'bar' }, 60, 80)).toEqual({ kind: 'machine', have: [25, 5], missing: [10] });
    expect(loadPicture({ name: 'Press multipower', loadType: 'bar' }, 60, 60)).toEqual({ kind: 'machine', have: [25, 5], missing: [] });
    expect(loadPicture({ name: 'Hack squat', loadType: 'machine' }, 100, 140)).toEqual({ kind: 'machine', have: [25, 25], missing: [20] });
    expect(loadPicture({ name: 'Press hombro máquina', loadType: 'machine', stack: 'lb' }, 60, 80).kind).toBe('stack');
    expect(loadPicture({ name: 'Jalón al pecho', loadType: 'machine' }, 60, 80).kind).toBe('stack');
  });
  it('los grandes, dentro; los pequeños, fuera, aunque falte uno grande', () => {
    const drawn = (kg, goal) => platesInOrder(loadPicture(PRESS, kg, goal)).map(p => (p.missing ? `(${p.kg})` : `${p.kg}`)).join(' ');
    expect(drawn(130, 160)).toBe('25 25 (15) 5');
    expect(drawn(135, 170)).toBe('25 25 (15) 5 2.5 (2.5)'); // iguales: primero el que ya está
    for (let kg = 20; kg <= 240; kg += 5) for (let goal = 40; goal <= 240; goal += 2.5) {
      const list = platesInOrder(loadPicture(PRESS, kg, goal)).map(p => p.kg);
      expect(list).toEqual([...list].sort((a, b) => b - a));
    }
  });
  it('por debajo de la barra vacía no hay discos puestos', () => {
    expect(loadPicture(PRESS, 15, 30)).toEqual({ kind: 'bar', have: [], missing: [5] });
  });
});

describe('el año, un cuadro por semana', () => {
  const today = '2026-12-24'; // jueves
  const list = ['2026-12-21', '2026-12-22', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-07', '2026-11-20', '2025-06-10']
    .map(d => press(d, [[60, 8]]));
  it('doce meses, el último es este; el color, según tus días por semana', () => {
    const y = trainingYear(list, today, 4);
    expect(y.months.map(m => m.label).join('')).toBe('EFMAMJJASOND');
    expect(y.total).toBe(8); // el de 2025 queda fuera
    expect(y.months[11].weeks.map(w => [w.monday, w.count, w.level, w.future])).toEqual([
      ['2026-11-30', 0, 0, false], ['2026-12-07', 1, 1, false], ['2026-12-14', 4, 4, false], ['2026-12-21', 2, 2, false], ['2026-12-28', 0, 0, true]]);
    expect(trainingYear(list, today, 3).months[11].weeks[3].level).toBe(3);
  });
  it('en enero se sigue viendo el año anterior', () => {
    const y = trainingYear(list, '2027-01-04', 4);
    expect(y.months.map(m => m.label).join('')).toBe('FMAMJJASONDE');
    expect(y.total).toBe(8);
  });
  it('cada semana sale una sola vez', () => {
    const all = trainingYear([], today, 4).months.flatMap(m => m.weeks.map(w => w.monday));
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeGreaterThanOrEqual(52);
  });
  it('semanas seguidas: la de ahora no rompe la racha si aún no has ido', () => {
    expect(trainingYear(list, today, 4).streak).toBe(3);
    expect(trainingYear(list, '2026-12-28', 4).streak).toBe(3);
    expect(trainingYear(list, '2027-01-05', 4).streak).toBe(0);
  });
});

describe('peso corporal', () => {
  const list = [{ date: '2026-11-03', kg: 80 }, { date: '2026-11-20', kg: 79 }, { date: '2026-12-01', kg: 78.6 }];
  it('se guarda por fecha: el mismo día se corrige y va en orden', () => {
    expect(logWeight(list, '2026-12-01', 78.4).at(-1)).toEqual({ date: '2026-12-01', kg: 78.4 });
    expect(logWeight(list, '2026-10-01', 81).map(w => w.kg)).toEqual([81, 80, 79, 78.6]);
    expect(logWeight(undefined, '2026-10-01', 81)).toEqual([{ date: '2026-10-01', kg: 81 }]);
  });
  it('el de ahora es el último por fecha; sin ninguno, el de Ajustes', () => {
    expect(currentWeight(logWeight(list, '2026-10-01', 81), 87)).toEqual({ kg: 78.6, date: '2026-12-01' });
    expect(currentWeight([], 87)).toEqual({ kg: 87, date: null });
  });
  it('al guardar la lista, el peso de Ajustes es el último y lo demás no se toca', () => {
    const s = { phase: 'cut', bodyWeight: 87, profile: { marks: ['x'], weights: [] } };
    expect(withWeights(s, list)).toEqual({ phase: 'cut', bodyWeight: 78.6, profile: { marks: ['x'], weights: list } });
    expect(withWeights(s, [])).toMatchObject({ bodyWeight: 87 });
  });
  it('la media de cada mes, solo los meses con algún peso', () => {
    expect(monthlyWeight(list).slice(-2)).toEqual([{ month: '2026-11', label: 'Nov', kg: 79.5 }, { month: '2026-12', label: 'Dic', kg: 78.6 }]);
    expect(monthlyWeight([])).toEqual([]);
  });
  it('cuánto ha cambiado desde el primero y cuánto falta para el objetivo', () => {
    const list = [{ date: '2026-06-03', kg: 81.4 }, { date: '2026-08-01', kg: 79 }, { date: '2026-12-22', kg: 75.6 }];
    expect(weightChange(list, 74)).toEqual({ since: '2026-06-03', change: -5.8, left: 1.6 });
    expect(weightChange(list, null)).toEqual({ since: '2026-06-03', change: -5.8, left: null });
    expect(weightChange(list, 76).left).toBe(0); // ya lo ha pasado
    expect(weightChange(list, 85).left).toBe(9.4);
    expect(weightChange(list.slice(0, 1), 74)).toEqual({ since: null, change: null, left: 7.4 });
    expect(weightChange([], 74)).toEqual({ since: null, change: null, left: null });
  });
  it('salen todos los meses desde el primer peso, con su hueco si falta alguno; enero y el primero dicen el año', () => {
    const list = [{ date: '2025-11-03', kg: 82 }, { date: '2026-01-10', kg: 81 }, { date: '2026-02-01', kg: 80 }];
    expect(monthlyWeight(list).map(m => [m.label, m.kg])).toEqual([['Nov 25', 82], ['Dic', null], ['Ene 26', 81], ['Feb', 80]]);
  });
});
