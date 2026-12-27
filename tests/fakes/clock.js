import { vi } from 'vitest';

let now = 0;
/** Pasa un segundo: entre serie y serie, para que el segundo toque no parezca un doble toque. */
export const aSecond = () => vi.spyOn(performance, 'now').mockReturnValue(now += 1000);
