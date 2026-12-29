// ─── EJEMPLOS DE «CÓMO DECIDE LA APP LOS PESOS» ─────────────────────────────
//
// Cada dibujo de esa página es un caso inventado que pasa por las reglas de
// verdad (target.js, live.js, warmup.js, deload.js): los números nunca se quedan
// antiguos. Si cambia una regla, tests/domain/rules-examples.test.js avisa para
// repasar también su texto.

import { deloadTarget } from './deload';
import { aimEffort } from './effort';
import { liveAdvice, liveGoal, restExtra } from './live';
import { computeTarget, STALL } from './target';
import { warmupSets } from './warmup';

const PRESS = { name: 'Press', type: 'compound', loadType: 'bar', sets: 3, reps: [8, 10], targetRpe: [9] };
const MACHINE = { name: 'Máquina', type: 'compound', loadType: 'machine', stack: 'lb', sets: 3, reps: [8, 10], targetRpe: [9] };
export const RANGE = PRESS.reps;

const TODAY = '2026-06-29';
const weeksAgo = (n) => new Date(Date.parse(TODAY) - n * 7 * 86400000).toISOString().slice(0, 10);
const past = (weeks, { kg, reps, fail }) => ({
  date: weeksAgo(weeks), workoutId: 0,
  sets: reps.map((r, i) => ({ kg: String(kg), reps: String(r), effort: i === fail ? 'fail' : 'hard' })),
});
const target = (history, def = PRESS) => computeTarget(def, history, { today: TODAY, dayIndex: 0, phase: 'cut' });

/** { before, after }: las tres series de la última vez y las que pide hoy, { kg, reps }. */
const dayCase = (before, ...older) => {
  const { sets } = target([before, ...older].map((x, i) => past(i + 1, x)));
  return { before, after: { kg: sets[0].kg, reps: sets.map(s => s.reps) } };
};

export const dayCases = () => ({
  normal: dayCase({ kg: 60, reps: [9, 8, 8] }),
  top: dayCase({ kg: 60, reps: [10, 10, 10] }),
  failed: dayCase({ kg: 60, reps: [10, 10, 10], fail: 1 }),
  under: dayCase({ kg: 60, reps: [10, 7, 7] }),
  back: dayCase({ kg: 62.5, reps: [6, 6, 5] }, { kg: 60, reps: [10, 10, 10] }),
});

/** Reps en total de cada sesión hasta que avisa; `before`: si ya avisaba una sesión antes. */
export function stallCase() {
  const reps = [[8, 8, 8], ...Array.from({ length: STALL + 1 }, () => [9, 9, 8])];
  const until = (n) => target(reps.slice(0, n).reverse().map((r, i) => past(i + 1, { kg: 60, reps: r })));
  const now = until(reps.length);
  return {
    totals: reps.map(r => r.reduce((a, x) => a + x, 0)),
    warns: !!now.stalled, before: !!until(reps.length - 1).stalled, sameKg: now.sets[0].kg === 60,
  };
}

/** Primera serie con `reps` y ese esfuerzo → la siguiente, y los segundos de más de descanso. */
function liveCase(effort, reps, last = [10, 9, 9]) {
  const history = [past(1, { kg: 60, reps: last }), past(2, { kg: 60, reps: [9, 9, 8] })];
  const day = target(history);
  const sets = [{ kg: '60', reps: String(reps), effort }, { kg: '', reps: '' }, { kg: '', reps: '' }];
  const tip = liveAdvice({ exDef: PRESS, sets, si: 0, target: day, history, dayIndex: 0, today: TODAY });
  const goal = liveGoal({ exDef: PRESS, base: day.sets[1], tip: tip && { ...tip, at: 0 }, // como lo guarda la sesión
    sets, si: 1 });
  return { effort, kg: 60, reps, last: last[0], code: tip?.code ?? null, next: { kg: goal.kg, reps: goal.reps }, rest: restExtra(tip) };
}

export const liveCases = () => ({
  easy: liveCase('easy', 9),
  over: liveCase('easy', 12),
  good: liveCase('good', 9),
  hard: liveCase('hard', 9),
  short: liveCase('hard', 6),
  fail: liveCase('fail', 9),
  failLow: liveCase('fail', 8),
  weak: liveCase('hard', 8),
});

/** Esfuerzo que se busca en cada una de tres series. */
export const aims = () => {
  const of = (def) => [0, 1, 2].map(si => aimEffort({ ...def, targetRpe: undefined }, si, 3));
  return { free: of(PRESS), machine: of(MACHINE) };
};

export function plateCase() {
  const from = 89;
  return { from, to: target([past(1, { kg: from, reps: [10, 10, 10] })], MACHINE).sets[0].kg };
}

/** Series de aproximación en % del peso de hoy, con un peso grande para que salgan todas. */
export const warmupCase = () => warmupSets(PRESS, [], 100).map(s => ({ pct: s.kg, reps: s.reps }));

export function deloadCase() {
  const before = { kg: 60, reps: [9, 9, 8] };
  const { sets } = deloadTarget(PRESS, [past(1, before)], { dayIndex: 0 });
  return { before, after: { kg: sets[0].kg, reps: sets.map(s => s.reps) } };
}
