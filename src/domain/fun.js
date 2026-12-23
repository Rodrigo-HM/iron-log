// "Has levantado 7 coches": el peso total del entreno comparado con algo
// reconocible. En Halloween, calabazas; en Navidad, renos.

const ITEMS = [
  { one: 'moto', many: 'motos', kg: 200, emoji: '🏍️' },
  { one: 'oso polar', many: 'osos polares', kg: 450, emoji: '🐻‍❄️' },
  { one: 'piano de cola', many: 'pianos de cola', kg: 500, emoji: '🎹' },
  { one: 'vaca', many: 'vacas', kg: 650, emoji: '🐄' },
  { one: 'coche', many: 'coches', kg: 1200, emoji: '🚗' },
  { one: 'hipopótamo', many: 'hipopótamos', kg: 1500, emoji: '🦛' },
  { one: 'elefante', many: 'elefantes', kg: 6000, emoji: '🐘' },
  { one: 'tiranosaurio', many: 'tiranosaurios', kg: 8000, emoji: '🦖' },
  { one: 'autobús', many: 'autobuses', kg: 12000, emoji: '🚌' },
];

// Temporadas: [mes, día] de inicio y fin (inclusive).
const SEASONS = [
  { from: [10, 20], to: [11, 2], item: { one: 'calabaza gigante', many: 'calabazas gigantes', kg: 50, emoji: '🎃' } },
  { from: [12, 1], to: [12, 31], item: { one: 'reno', many: 'renos', kg: 130, emoji: '🦌' } },
  { from: [1, 1], to: [1, 6], item: { one: 'camello de los Reyes', many: 'camellos de los Reyes', kg: 500, emoji: '🐫' } },
  { from: [2, 10], to: [2, 14], item: { one: 'caja de bombones', many: 'cajas de bombones', kg: 0.5, emoji: '🍫' } },
];

function inSeason(date, { from, to }) {
  const md = (date.getMonth() + 1) * 100 + date.getDate();
  return md >= from[0] * 100 + from[1] && md <= to[0] * 100 + to[1];
}

function hash(s) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

function fmtCount(n) {
  if (n >= 10) return Math.round(n).toLocaleString('es-ES');
  return (Math.round(n * 10) / 10).toLocaleString('es-ES');
}

export function fmtTons(kg) {
  return kg >= 1000
    ? `${(Math.round(kg / 100) / 10).toLocaleString('es-ES')} t`
    : `${Math.round(kg).toLocaleString('es-ES')} kg`;
}

/** { emoji, text } para el peso total del entreno, o null si no hay peso. */
export function funComparison(totalKg, date = new Date()) {
  if (!totalKg || totalKg < 50) return null;
  const season = SEASONS.find(s => inSeason(date, s));
  let item = season?.item;
  if (!item) {
    // Uno que dé una cifra entre 2 y 40; cada día, uno distinto.
    const fits = ITEMS.filter(i => totalKg / i.kg >= 2 && totalKg / i.kg <= 40);
    const pool = fits.length ? fits : ITEMS;
    item = pool[hash(date.toISOString().slice(0, 10)) % pool.length];
  }
  const n = totalKg / item.kg;
  const name = n >= 0.95 && n < 1.05 ? item.one : item.many;
  return { emoji: item.emoji, text: `Has levantado ${fmtTons(totalKg)}: como ${fmtCount(n)} ${name}` };
}

/** Peso total (kg × reps) de una lista de sesiones. */
export function sessionsVolume(sessions) {
  let total = 0;
  for (const s of sessions ?? []) {
    for (const ex of s.exercises ?? []) {
      for (const st of ex.sets ?? []) {
        const kg = parseFloat(String(st.kg).replace(',', '.'));
        const reps = parseInt(st.reps, 10);
        if (!isNaN(kg) && !isNaN(reps)) total += kg * reps;
      }
    }
  }
  return total;
}
