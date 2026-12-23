import { THEMES } from '../domain/themes';

/** Ajustes → Personalización: un botón por color. */
export function ThemePicker({ value, onChange }) {
  return (
    <div className="setting-card">
      <div className="theme-grid" role="radiogroup" aria-label="Color de la app">
        {THEMES.map(t => (
          <button
            key={t.id}
            className={`theme-option ${t.id === value ? 'on' : ''}`}
            role="radio"
            aria-checked={t.id === value}
            style={{ '--c': t.accent, '--s': t.surface2 }}
            onClick={() => onChange(t.id)}
          >
            <span className="theme-dot">{t.id === value ? '✓' : ''}</span>
            {t.name}
          </button>
        ))}
      </div>
      <div className="theme-note">También cambia en el reloj. El verde, el amarillo y el rojo se quedan igual: avisan de algo.</div>
    </div>
  );
}
