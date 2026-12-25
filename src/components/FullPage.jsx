import { Icon } from './Icon';

/** Pantalla que tapa la barra de abajo: cabecera con volver, lo de dentro y botones fijos al pie. `hidden`: hay otra encima. */
export function FullPage({ title, onBack, right, footer, hidden, children }) {
  return (
    <div className="full" hidden={hidden}>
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
