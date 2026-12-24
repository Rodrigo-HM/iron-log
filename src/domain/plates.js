// ─── LOS DISCOS DE UNA MARCA ────────────────────────────────────────────────
//
// Qué discos lleva la barra con esos kilos y cuáles faltan para el objetivo.
// Los colores son los de competición (IWF); el de 1,25 no existe allí: gris.

import { usesBodyweight } from './progress';

export const PLATES = [
  { kg: 25, color: '#e0352f' }, { kg: 20, color: '#2f6fe0' }, { kg: 15, color: '#f2c21a' }, { kg: 10, color: '#27a34f' },
  { kg: 5, color: '#f2f2f2' }, { kg: 2.5, color: '#e0352f' }, { kg: 2, color: '#2f6fe0' }, { kg: 1.5, color: '#f2c21a' },
  { kg: 1.25, color: '#c3cad2' }, { kg: 1, color: '#27a34f' }, { kg: 0.5, color: '#f2f2f2' },
];
export const BAR_KG = 20;

function split(kg) {
  const out = [];
  let left = kg;
  for (const p of PLATES) while (left >= p.kg - 1e-6) { out.push(p.kg); left -= p.kg; }
  return out;
}

function kindOf({ name = '', loadType, stack }) {
  if (usesBodyweight(name)) return 'belt';
  if (loadType === 'dumbbell') return 'dumbbell';
  // Smith: se apuntan solo los discos, sin la barra (pesa distinto en cada gimnasio).
  if (/smith|multipower/i.test(name)) return 'machine';
  if (loadType !== 'machine') return 'bar';
  return stack === 'lb' || /polea|cable|jal[oó]n|cruce/i.test(name) ? 'stack' : 'machine';
}

/**
 * { kind, have, missing }: discos puestos y los que faltan, por lado
 * ('belt': todos juntos). 'stack' es una pila de placas, sin discos.
 */
export function loadPicture(exDef, kg, goal) {
  const kind = kindOf(exDef);
  if (kind === 'stack') return { kind, have: [], missing: [] };
  const side = (total) => (kind === 'belt' ? total : (total - (kind === 'bar' ? BAR_KG : 0)) / 2);
  const down = (x, step) => Math.max(0, Math.floor(x / step + 1e-6) * step);
  const target = down(side(goal), kind === 'dumbbell' ? 0.5 : 1.25);
  // Es una estimación: lo puesto se redondea a 2,5 kg por lado (1 en mancuernas).
  const have = down(side(kg), kind === 'dumbbell' ? 1 : 2.5);
  return kg >= goal ? { kind, have: split(Math.max(have, target)), missing: [] } : { kind, have: split(have), missing: split(Math.max(0, target - have)) };
}

/** Los discos de un lado como se cargan en el gimnasio: [{ kg, missing }], el más grande dentro. */
export const platesInOrder = ({ have, missing }) =>
  [...have.map(kg => ({ kg, missing: false })), ...missing.map(kg => ({ kg, missing: true }))].sort((a, b) => b.kg - a.kg);
