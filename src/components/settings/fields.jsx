import { Icon } from '../Icon';

export function Group({ title, children }) {
  return (
    <section className="set-group">
      {title && <h2 className="set-group-title">{title}</h2>}
      <div className="set-group-box">{children}</div>
    </section>
  );
}

/** Fila que se toca: abre un panel (con `value` a la derecha) o hace algo (`plain`, sin flecha). */
export function Row({ label, hint, value, swatch, icon, plain, danger, onClick, disabled }) {
  return (
    <button className={`line ${danger ? 'danger' : ''}`} onClick={onClick} disabled={disabled}>
      {icon && <Icon name={icon} />}
      <span className="line-label">{label}{hint && <small>{hint}</small>}</span>
      {swatch && <span className="line-swatch">{swatch.map(c => <i key={c} style={{ background: c }} />)}</span>}
      {value != null && <span className="line-value">{value}</span>}
      {!plain && <span className="line-next"><Icon name="next" size={18} /></span>}
    </button>
  );
}

export function SwitchRow({ label, hint, on, onClick, disabled }) {
  return (
    <div className="line">
      <span className="line-label">{label}{hint && <small>{hint}</small>}</span>
      <button className={`toggle-switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={onClick} disabled={disabled}>
        <span className="toggle-knob" />
      </button>
    </div>
  );
}

/** Una opción entre varias: { id, label, hint }. */
export function Choices({ options, value, onChange, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="set-group-box">
      {options.map(o => (
        <button key={o.id} className="line" role="radio" aria-checked={o.id === value} onClick={() => onChange(o.id)}>
          <span className="line-label">{o.label}{o.hint && <small>{o.hint}</small>}</span>
          <span className={`dot-check ${o.id === value ? 'on' : ''}`}><Icon name="check" size={17} /></span>
        </button>
      ))}
    </div>
  );
}
