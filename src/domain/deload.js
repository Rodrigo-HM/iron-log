// ─── SEMANA DE DESCARGA ─────────────────────────────────────────────────────
//
// La propone el entrenador (semáforo de cada semana) con una propuesta de ref
// `descarga-AAAA-MM-DD`. Al aceptarla, los entrenos de los 7 días siguientes
// salen en modo descarga: mitad de series, 90 % del peso y todo Fácil. Se
// guardan con `isDeload`, así que no cuentan para el objetivo ni el progreso.
// Reglas y fuentes: repo entrenador, conocimiento/reglas-entrenador.md §5.

import { fmtKg, snapKg, weightStep, workingSets } from './target';
import { usesBodyweight } from './warmup';

const LB = 0.45359237;
export const PCT = 0.9;
export const DAYS = 7;
const pad = (n) => String(n).padStart(2, '0');
const isoLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  return isoLocal(new Date(y, m - 1, d + n));
};

/** Semana de descarga aceptada que incluye `today`: { from, to }, o null. */
export function deloadWeek(messages, today = isoLocal(new Date())) {
  for (const m of messages ?? []) {
    const ref = /^descarga-(\d{4}-\d{2}-\d{2})$/.exec(m.proposal_ref ?? '')?.[1];
    if (!ref || m.kind !== 'proposal' || !['accepted', 'applied'].includes(m.status)) continue;
    // Empieza el día propuesto o, si la acepta más tarde, el día que la acepta.
    const said = m.responded_at ? isoLocal(new Date(m.responded_at)) : ref;
    const from = said > ref ? said : ref;
    const to = addDays(from, DAYS - 1);
    if (from <= today && today <= to) return { from, to };
  }
  return null;
}

/** Mitad de series: 4 → 2; 3 → 2 en los grandes y 1 en los de aislamiento. */
export function deloadSetCount(n, type) {
  return Math.max(1, type === 'iso' ? Math.floor(n / 2) : Math.ceil(n / 2));
}

/** El 90 % de `w`, redondeado abajo a un peso que se pueda poner. */
export function deloadKg(exDef, history, w, bodyWeight = 0) {
  if (!(w > 0)) return w;
  const { step, stepLb } = weightStep(exDef, history);
  if (usesBodyweight(exDef?.name)) {
    const s = step || 2.5;
    return Math.max(0, Math.floor(((w + bodyWeight) * PCT - bodyWeight) / s + 1e-6) * s);
  }
  if (exDef?.stack === 'lb') {
    const top = Math.round(w / LB / 5) * 5;
    const s = stepLb || 5;
    const lb = top - Math.ceil((top * (1 - PCT)) / s - 1e-6) * s;
    return lb > 0 ? snapKg(exDef, history, lb * LB) : w;
  }
  const s = step || 2.5;
  const kg = w - Math.ceil((w * (1 - PCT)) / s - 1e-6) * s;
  return kg > 0 ? Math.round(kg * 100) / 100 : w;
}

/** Objetivo del día en descarga, con la misma forma que computeTarget; null sin historial. */
export function deloadTarget(exDef, history, { dayIndex = null, nSets, bodyWeight = 0 } = {}) {
  const all = (history ?? []).filter(h => workingSets(h.sets).work.length);
  const last = all.find(h => h.workoutId === dayIndex) ?? all[0];
  if (!last) return null;
  const { w, work } = workingSets(last.sets);
  const kg = deloadKg(exDef, history, w, bodyWeight);
  const body = usesBodyweight(exDef?.name);
  const pct = body ? (kg + bodyWeight) / (w + bodyWeight) : kg / w;
  let reps = Math.min(...work.map(s => s.repsN), exDef?.reps?.[1] ?? Infinity);
  // Con poco o ningún lastre no se puede bajar al 90 %: se quitan 2 reps.
  if (!(pct <= 0.92)) reps = Math.max(1, reps - 2);
  const n = nSets ?? deloadSetCount(exDef?.sets ?? work.length, exDef?.type);
  const de = body ? (w > 0 ? `de tu peso más los ${fmtKg(w)} kg` : '') : `de tus ${fmtKg(w)} kg`;
  return {
    stale: false,
    deload: true,
    sets: Array.from({ length: n }, () => ({ kg, reps })),
    text: `Descarga: ${kg > 0 ? `${fmtKg(kg)} kg` : 'sin lastre'} × ${Array(n).fill(reps).join(' · ')}`,
    reason: `${pct <= 0.92 ? `Es el ${Math.round(pct * 100)} % ${de}` : 'Con menos reps'}, para que salga Fácil. Si una serie no sale Fácil, baja más el peso.`,
  };
}
