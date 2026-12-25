import { useRef } from 'react';
import { useExit } from '../hooks/useExit';
import { Icon } from './Icon';

/** Pantalla que tapa la barra de abajo: cabecera con volver, lo de dentro y botones fijos al pie. `hidden`: hay otra encima. */
export function FullPage({ title, onBack, right, footer, hidden, children }) {
  const box = useRef(null), covered = useRef(false);
  useExit(box, [{ transform: 'translateX(100%)' }]);
  if (hidden) covered.current = true; // al volver a ella ya estaba: no entra otra vez
  return (
    <div className={`full ${covered.current ? 'still' : ''}`} hidden={hidden} ref={box}>
      <header className="full-head">
        <button className="round-btn clear" aria-label="Volver" onClick={onBack}><Icon name="back" /></button>
        <div className="full-title">{title}</div>
        {right}
      </header>
      <div className="full-body">{children}</div>
      {footer && <footer className="full-foot">{footer}</footer>}
    </div>
  );
}
