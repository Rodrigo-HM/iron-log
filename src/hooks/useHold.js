import { useEffect, useRef } from 'react';

const HOLD_MS = 420; // antes que el menú propio de Android (500)

/**
 * Botón que distingue tocar de mantener pulsado. Devuelve lo que se le pone.
 * `onHold` null: solo se toca. El toque que llega al soltar no cuenta.
 */
export function useHold(onTap, onHold) {
  const timer = useRef(null);
  const held = useRef(false);
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  const hold = () => {
    stop();
    if (!onHold || held.current) return;
    held.current = true;
    try { navigator.vibrate?.(15); } catch {}
    onHold();
  };
  return {
    onPointerDown: () => { stop(); held.current = false; if (onHold) timer.current = setTimeout(hold, HOLD_MS); },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e) => { e.preventDefault(); hold(); }, // el botón derecho del ratón hace lo mismo
    onClick: () => { stop(); if (held.current) held.current = false; else onTap(); },
  };
}
