import { describe, expect, it } from 'vitest';
import { aimEffort, EFFORT_LEVELS, effortLabel, failOkOnLast, fellShort, pickEffort, targetRpe } from '../../src/domain/effort';

const aims = (targetRpe, n, extra = {}) => Array.from({ length: n }, (_, si) => aimEffort({ targetRpe, ...extra }, si, n).join('-')).join(' · ');

describe('los botones', () => {
  it('cuatro: 3 o más, 2, 1 o ninguna, y fallo', () => {
    expect(EFFORT_LEVELS.map(l => l.value)).toEqual(['easy', 'good', 'hard', 'fail']);
  });
  it('los «Al límite» de antes siguen llamándose así', () => {
    expect([effortLabel('limit'), effortLabel('fail'), effortLabel('hard'), effortLabel(null)]).toEqual(['Al límite', 'Fallo', 'Justo', undefined]);
  });
});

describe('esfuerzo objetivo', () => {
  it('el de la rutina; si falta, el de su tipo', () => {
    expect(targetRpe({ targetRpe: [8] })).toEqual([8, 8]);
    expect(targetRpe({ type: 'compound', loadType: 'dumbbell' })).toEqual([8, 9]);
    expect(targetRpe({ type: 'compound', loadType: 'machine' })).toEqual([9, 9]);
    expect(targetRpe({ type: 'iso', loadType: 'dumbbell' })).toEqual([9, 9]);
  });
  it('fallar en la última se da por bueno en máquinas y aislamientos', () => {
    expect([{ type: 'iso' }, { targetRpe: [9, 10] }, { type: 'compound', loadType: 'bar' }, { targetRpe: [8] }].map(failOkOnLast)).toEqual([true, true, false, false]);
  });
});

describe('qué esfuerzo toca en cada serie', () => {
  it('se empieza con margen y se acaba en Justo', () => {
    expect(aims([8, 9], 4)).toBe('good · good-hard · good-hard · hard');
    expect(aims([9], 3)).toBe('good-hard · hard · hard');
    expect(aims([9, 10], 3)).toBe('good-hard · hard · hard'); // rutinas de antes
  });
  it('con @8, igual en todas', () => expect(aims([8], 3)).toBe('good · good · good'));
  it('nunca pide fallar', () => {
    for (const rpe of [[8], [8, 9], [9], [9, 10], [10]]) for (let n = 1; n < 6; n++) for (let si = 0; si < n; si++) {
      expect(aimEffort({ targetRpe: rpe }, si, n)).not.toContain('fail');
      expect(aimEffort({ targetRpe: rpe }, si, n)).not.toHaveLength(0);
    }
  });
  it('la serie principal de un top set, todo su margen', () => {
    expect(aimEffort({ scheme: 'topback', targetRpe: [8, 9] }, 0, 4)).toEqual(['good', 'hard']);
  });
  it('quedarse corto en la última: con más reserva de la que toca', () => {
    expect(['easy', 'good', 'hard', 'limit', 'fail', null].map(e => fellShort({ targetRpe: [8, 9] }, e))).toEqual([true, true, false, false, false, false]);
    expect(['easy', 'good', 'hard'].map(e => fellShort({ targetRpe: [8] }, e))).toEqual([true, false, false]);
  });
});

describe('cuál sale puesto en el reloj', () => {
  const both = ['good', 'hard'], set = (kg, reps, effort) => ({ kg: String(kg), reps: String(reps), effort });
  it('si solo toca uno, ese; en descarga, ninguno', () => {
    expect(pickEffort(['hard'], set(60, 8), set(60, 8, 'easy'))).toBe('hard');
    expect(pickEffort(['good'], set(65, 8), set(60, 8, 'hard'))).toBe('good');
    expect(pickEffort(null, set(60, 8), set(60, 8, 'hard'))).toBeNull();
  });
  it('si pide más que la última vez, el más duro', () => {
    expect(pickEffort(both, set(60, 9), set(60, 8, 'good'))).toBe('hard');
    expect(pickEffort(both, set('62,5', 8), set(60, 12, 'good'))).toBe('hard'); // más peso, aunque sean menos reps
  });
  it('si no, como salió la última vez', () => {
    expect(['easy', 'good', 'hard', 'limit', 'fail'].map(e => pickEffort(both, set(60, 9), set(60, 9, e)))).toEqual(['good', 'good', 'hard', 'hard', 'hard']);
    expect(pickEffort(both, set(60, 8), set(60, 9, 'hard'))).toBe('hard');
  });
  it('sin nada apuntado de antes, el más suave', () => {
    for (const prev of [undefined, set('', '', null), set(60, 9, null)]) expect(pickEffort(both, set(60, 9), prev)).toBe('good');
  });
});
