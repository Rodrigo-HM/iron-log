import { describe, expect, it } from 'vitest';
import { discText, workoutStatus } from '../../src/domain/disc';

describe('nombre del entreno grabado en el disco', () => {
  it('uno corto se repite arriba y abajo', () => {
    expect(discText('Pierna B', 3)).toMatchObject({ top: 'Pierna B', bottom: 'Pierna B' });
    expect(discText(' Push ', 0)).toMatchObject({ top: 'Push', bottom: 'Push' });
  });

  it('uno largo empieza arriba y acaba abajo, repartido lo más igual posible', () => {
    expect(discText('Pecho y tríceps', 0)).toMatchObject({ top: 'Pecho y', bottom: 'tríceps' });
    expect(discText('Tren superior', 0)).toMatchObject({ top: 'Tren', bottom: 'superior' });
    expect(discText('Cuádriceps y femoral', 0)).toMatchObject({ top: 'Cuádriceps', bottom: 'y femoral' });
  });

  it('cuantas más letras, más pequeñas, sin bajar de 10', () => {
    const sizes = ['Push', 'Espalda alta', 'Cuádriceps y femoral'].map(n => discText(n, 0).size);
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(10);
  });

  it('si no cabe o no tiene nombre, el número del día', () => {
    for (const name of ['Entrenamiento metabólico', 'Hombro, trapecio y antebrazo con pesas', '', undefined]) {
      expect(discText(name, 3), name).toMatchObject({ top: 'Día 4', bottom: 'Día 4' });
    }
  });
});

const NOW = 1_800_000_000_000;
const done = { kg: '60', reps: '8' }, todo = { kg: '', reps: '' };
const active = (over = {}) => ({
  dayIndex: 1, expandedIdx: 0, timer: null,
  session: { exercises: [{ name: 'A', sets: [done, todo, todo] }, { name: 'B', sets: [todo, todo] }] },
  ...over,
});

describe('cómo va el entreno, visto desde fuera', () => {
  it('sin entreno en curso, nada', () => {
    expect(workoutStatus(null, null, NOW)).toBeNull();
    expect(workoutStatus({ dayIndex: 0, session: { exercises: [] } }, null, NOW)).toBeNull();
  });

  it('descansando: lo que queda y de cuánto', () => {
    const s = active({ timer: { seconds: 180, exIdx: 0, endAt: NOW + 84_000 } });
    expect(workoutStatus(s, null, NOW)).toMatchObject({ left: 84, total: 180, set: 2, of: 3 });
  });

  it('si se suma tiempo en la notificación, manda ese', () => {
    const s = active({ timer: { seconds: 60, exIdx: 0, endAt: NOW + 50_000 } });
    expect(workoutStatus(s, NOW + 80_000, NOW)).toMatchObject({ left: 80, total: 80 });
  });

  it('descanso acabado: la serie que toca', () => {
    const s = active({ timer: { seconds: 180, exIdx: 0, endAt: NOW - 1 } });
    expect(workoutStatus(s, null, NOW)).toMatchObject({ left: 0, set: 2, of: 3 });
  });

  it('la serie es la del ejercicio al que lleva el descanso', () => {
    const s = active({ timer: { seconds: 180, exIdx: 1, endAt: NOW + 5000 } });
    expect(workoutStatus(s, null, NOW)).toMatchObject({ set: 1, of: 2 });
  });

  it('con ese ejercicio acabado o ninguno abierto, el siguiente que tenga series', () => {
    const s = active({ session: { exercises: [{ sets: [done] }, { sets: [done, todo] }] } });
    expect(workoutStatus(s, null, NOW)).toMatchObject({ set: 2, of: 2 });
    expect(workoutStatus({ ...s, expandedIdx: -1 }, null, NOW)).toMatchObject({ set: 2, of: 2 });
  });

  it('si solo falta uno de los de antes, ese', () => {
    const s = active({ expandedIdx: 1, session: { exercises: [{ sets: [todo] }, { sets: [done] }] } });
    expect(workoutStatus(s, null, NOW)).toMatchObject({ set: 1, of: 1 });
  });

  it('todas hechas: ninguna serie', () => {
    const s = active({ session: { exercises: [{ sets: [done] }] } });
    expect(workoutStatus(s, null, NOW)).toMatchObject({ left: 0, set: null });
  });
});
