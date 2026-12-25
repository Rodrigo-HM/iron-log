const LOG = <>IRON<span className="brand-accent">/</span>LOG</>;

function Side({ label, active, onClick, children }) {
  return <button className="brand-logo side" aria-label={label} aria-current={active ? 'page' : undefined} onClick={onClick}>{children}</button>;
}

/** El nombre y la fecha. Con el Club encendido (`onSide`), los dos lados para cambiar de uno a otro. `side`: 'log' o 'club'. */
export function Header({ side, onSide }) {
  const dateStr = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();
  return (
    <div className={`app-header ${side === 'club' ? 'club' : ''}`}>
      {onSide ? (
        <nav className="brand sides">
          <Side label="IRON/LOG" active={side !== 'club'} onClick={() => onSide('log')}>{LOG}</Side>
          <Side label="IRON/CLUB" active={side === 'club'} onClick={() => onSide('club')}>IRON/CLUB</Side>
        </nav>
      ) : (
        <div className="brand">
          <div className="brand-logo">{LOG}</div>
          <div className="brand-tag">{dateStr}</div>
        </div>
      )}
    </div>
  );
}
