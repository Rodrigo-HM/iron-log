// Lo que enseña Perfil: el año en cuadros y el peso corporal por meses.
// Las fechas van como 'AAAA-MM-DD' y se calculan en UTC: no dependen de la hora.

const WEEK = 7 * 86400000;
const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const mondayOf = (date) => { const d = new Date(`${date}T00:00:00Z`); return d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000; };
const lastMonths = (today, n) => {
  const [y, m] = today.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => iso(Date.UTC(y, m - n + i, 1)).slice(0, 7));
};
const label = (month) => MONTHS[Number(month.slice(5)) - 1];

/**
 * Los últimos 12 meses, un cuadro por semana. Cada semana va en el mes de su
 * jueves. `level` (0-4): entrenos frente a `goal`, tus días por semana.
 */
export function trainingYear(sessions, today, goal) {
  const count = new Map();
  for (const s of sessions ?? []) {
    const monday = mondayOf(s.date);
    count.set(monday, (count.get(monday) ?? 0) + 1);
  }
  const now = mondayOf(today);
  const months = lastMonths(today, 12).map(month => {
    const weeks = [];
    for (let m = mondayOf(`${month}-01`); iso(m + 3 * 86400000).slice(0, 7) <= month; m += WEEK) {
      if (iso(m + 3 * 86400000).slice(0, 7) !== month) continue;
      const n = count.get(m) ?? 0;
      weeks.push({ monday: iso(m), count: n, level: Math.min(4, Math.ceil((n / (goal || 4)) * 4)), future: m > now });
    }
    return { month, label: label(month)[0], weeks };
  });
  let streak = 0;
  for (let m = count.has(now) ? now : now - WEEK; count.has(m); m -= WEEK) streak++;
  return { months, total: months.flatMap(m => m.weeks).reduce((t, w) => t + w.count, 0), streak };
}

/** Lista de pesos con el de esa fecha añadido o corregido. */
export const logWeight = (weights, date, kg) => [...(weights ?? []).filter(w => w.date !== date), { date, kg }]
  .sort((a, b) => a.date.localeCompare(b.date));

/** Último peso apuntado; si no hay ninguno, el de Ajustes (sin fecha). */
export function currentWeight(weights, fallback) {
  const last = weights?.[weights.length - 1];
  return last ? { kg: last.kg, date: last.date } : { kg: fallback, date: null };
}

/** Los ajustes con esa lista de pesos: el de ahora es el último. */
export const withWeights = (settings, weights) => ({
  ...settings, bodyWeight: currentWeight(weights, settings.bodyWeight).kg, profile: { ...settings.profile, weights },
});

/**
 * Peso medio de cada mes, del primero al último con algún peso. Los de en medio
 * sin ninguno van con `kg: null`. Con más de un año, enero y el primero dicen cuál.
 */
export function monthlyWeight(weights) {
  const list = weights ?? [];
  if (!list.length) return [];
  const [first, last] = [list[0], list[list.length - 1]].map(w => w.date.slice(0, 7));
  const index = (month) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5));
  const years = first.slice(0, 4) !== last.slice(0, 4);
  return lastMonths(last, index(last) - index(first) + 1).map(month => {
    const kgs = list.filter(w => w.date.startsWith(month)).map(w => w.kg);
    return {
      month,
      label: label(month) + (years && (month === first || month.endsWith('-01')) ? ` ${month.slice(2, 4)}` : ''),
      kg: kgs.length ? Math.round((kgs.reduce((a, b) => a + b, 0) / kgs.length) * 10) / 10 : null,
    };
  });
}

/** Cuánto ha cambiado el peso desde el primero apuntado y cuánto falta para el objetivo (0 si ya se ha llegado o pasado). */
export function weightChange(weights, goal) {
  const list = weights ?? [], first = list[0], last = list[list.length - 1];
  if (!last) return { since: null, change: null, left: null };
  const round = (kg) => Math.round(kg * 10) / 10;
  const way = Math.sign(goal - first.kg) || Math.sign(goal - last.kg);
  return {
    since: list.length > 1 ? first.date : null,
    change: list.length > 1 ? round(last.kg - first.kg) : null,
    left: goal ? Math.max(0, round(way * (goal - last.kg))) : null,
  };
}
