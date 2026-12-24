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

/** Peso medio de los últimos 6 meses; los que no tienen ninguno no salen. */
export const monthlyWeight = (weights, today) => lastMonths(today, 6).flatMap(month => {
  const kgs = (weights ?? []).filter(w => w.date.startsWith(month)).map(w => w.kg);
  if (!kgs.length) return [];
  return [{ month, label: label(month), kg: Math.round((kgs.reduce((a, b) => a + b, 0) / kgs.length) * 10) / 10 }];
});
