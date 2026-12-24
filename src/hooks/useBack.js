import { useEffect, useRef } from 'react';
import { onBackButton } from '../adapters/backButton';

/** Mientras `active`, el atrás del móvil llama a `fn`. */
export function useBack(active, fn) {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => (active ? onBackButton(() => latest.current()) : undefined), [active]);
}
