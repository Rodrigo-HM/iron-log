import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ProgressRules } from '../../src/components/settings/ProgressRules';
import { EFFORT_LEVELS } from '../../src/domain/effort';
import { computeTarget } from '../../src/domain/target';
import { past } from '../fakes/training';

// La página cuenta lo que hace el código: si uno cambia sin el otro, falla aquí.
describe('Cómo decide la app los pesos', () => {
  let text;
  beforeEach(() => { text = render(<ProgressRules />).container.textContent; });

  it('los ejemplos de reps son los que propone la app', () => {
    const examples = [...text.matchAll(/(\d+(?:·\d+)+) → (\d+(?:·\d+)+)/g)];
    expect(examples.length).toBeGreaterThanOrEqual(2);
    for (const [, before, after] of examples) {
      const reps = before.split('·').map(Number);
      const def = { name: 'Press', type: 'compound', loadType: 'bar', sets: reps.length, reps: [8, 10], targetRpe: [9] };
      const t = computeTarget(def, [past('2026-06-08', reps.map(r => [60, r]))], { today: '2026-06-15', dayIndex: 0, phase: 'cut' });
      expect(t.sets.map(s => s.reps).join('·')).toBe(after);
      expect(t.sets.every(s => s.kg === 60)).toBe(true);
    }
  });
  it('explica los cuatro esfuerzos con sus nombres', () => {
    for (const e of EFFORT_LEVELS) expect(text).toContain(e.label);
  });
  it.each([
    ['los parones', /14 días o más.*28 días/],
    ['el aviso de atasco', /4 sesiones sin mejorar/],
    ['los kilos enteros en las placas', /kilos enteros/],
    ['los 30 s tras un Fallo', /30 s más/],
    ['la aproximación', /55 %.*75 %/],
    ['la descarga', /7 días.*90 %/],
    ['que nada cambia sin su sí', /sin tu Aceptar/],
  ])('cuenta %s', (_, re) => expect(text).toMatch(re));
});
