// El disco del centro de la barra: lo que lleva grabado antes de empezar y cómo
// va el entreno mientras se mira otra pantalla.

import { isDone } from './session';

// Tamaño de la letra según lo que ocupa el arco. Más largo no se leería.
const SIZES = [[9, 13], [10, 11.5], [12, 10]];
const sizeOf = (text) => SIZES.find(([max]) => text.length <= max)?.[1] ?? null;

/** Texto de cada arco: corto, repetido; largo, repartido; si no cabe, el número del día. */
export function discText(name, dayIndex) {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  const whole = words.join(' ');
  if (whole && whole.length <= SIZES[0][0]) return { top: whole, bottom: whole, size: SIZES[0][1] };
  const longest = (h) => Math.max(h.top.length, h.bottom.length);
  const [best] = words.slice(1)
    .map((_, i) => ({ top: words.slice(0, i + 1).join(' '), bottom: words.slice(i + 1).join(' ') }))
    .sort((a, b) => longest(a) - longest(b));
  const halves = best ?? { top: whole, bottom: whole };
  const size = whole ? sizeOf(longest(halves) === halves.top.length ? halves.top : halves.bottom) : null;
  if (size) return { ...halves, size };
  const day = `Día ${dayIndex + 1}`;
  return { top: day, bottom: day, size: SIZES[0][1] };
}

/**
 * Entreno en curso (`loadActiveSession()`), o null si no hay. `left`: segundos de
 * descanso que quedan, de `total`. `set` de `of`: la serie que toca (null, todas hechas).
 * `restEndAt`: fin del cronómetro, que puede haber cambiado desde la notificación.
 */
export function workoutStatus(active, restEndAt, now) {
  const exercises = active?.session?.exercises ?? [];
  if (!exercises.length) return null;
  const timer = active.timer;
  const endAt = restEndAt ?? timer?.endAt ?? 0;
  const left = Math.max(0, Math.ceil((endAt - now) / 1000));

  const from = Math.max(0, timer?.exIdx ?? active.expandedIdx ?? 0);
  const order = [...exercises.slice(from), ...exercises.slice(0, from)];
  const next = order.find(ex => ex.sets.some(s => !isDone(s)));
  return {
    left,
    total: Math.max(left, timer?.seconds ?? 0),
    set: next ? next.sets.findIndex(s => !isDone(s)) + 1 : null,
    of: next ? next.sets.length : null,
  };
}
