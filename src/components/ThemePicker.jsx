import { THEMES } from '../domain/themes';

/** Ajustes → Color: un botón por color. */
export function ThemePicker({ value, onChange }) {
  return (
    <div>
      <div className="theme-grid" role="radiogroup" aria-label="Color de la app">
        {THEMES.map(t => (
          <button
            key={t.id}
            className={`theme-option ${t.id === value ? 'on' : ''}`}
            role="radio"
            aria-checked={t.id === value}
            onClick={() => onChange(t.id)}
          >
            <span className="theme-bar">{[t.bg, t.second, t.accent].map(c => <i key={c} style={{ background: c }} />)}</span>
            {t.name}
          </button>
        ))}
      </div>
      <div className="theme-note">Fondo, apoyo y acento. El acento es solo para lo que toca ahora. El reloj también cambia; la notificación del descanso lleva el color del nombre, que allí se lee mejor.</div>
    </div>
  );
}
