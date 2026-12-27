import { describe, expect, it } from 'vitest';
import { aimEffort } from '../../src/domain/effort';

const aims = (targetRpe, n, extra = {}) => Array.from({ length: n }, (_, si) => aimEffort({ targetRpe, ...extra }, si, n).join('-')).join(' · ');

describe('qué esfuerzo toca en cada serie', () => {
  it('se empieza con margen y se aprieta al final', () => {
    expect(aims([8, 9], 4)).toBe('good · good-hard · good-hard · hard');
    expect(aims([9], 3)).toBe('good-hard · hard · hard-limit');
    expect(aims([9, 10], 3)).toBe('good-hard · hard · hard-limit');
  });
  it('con @8, igual en todas', () => expect(aims([8], 3)).toBe('good · good · good'));
  it('al límite, nunca antes de la última ni con objetivo por debajo de @9', () => {
    for (const rpe of [[8], [8, 9], [9], [9, 10]]) for (let n = 1; n < 6; n++) {
      for (let si = 0; si < n; si++) expect(aimEffort({ targetRpe: rpe }, si, n).includes('limit')).toBe(rpe[0] >= 9 && si === n - 1);
    }
  });
  it('sin objetivo en la rutina, el de su tipo', () => {
    expect(aimEffort({ type: 'iso' }, 2, 3)).toEqual(['hard', 'limit']);
    expect(aimEffort({ type: 'compound' }, 2, 3)).toEqual(['hard']);
  });
  it('la serie principal de un top set, todo su margen', () => {
    expect(aimEffort({ scheme: 'topback', targetRpe: [8, 9] }, 0, 4)).toEqual(['good', 'hard']);
  });
});
