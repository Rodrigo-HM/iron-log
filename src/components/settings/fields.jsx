import { useCallback } from 'react';
import { useDragInput } from '../../hooks/useDragInput';

export function SectionLabel({ children, first }) {
  return <div className="section-label" style={first ? undefined : { marginTop: 28 }}>{children}</div>;
}

export function SettingRow({ label, hint, children }) {
  return (
    <div className="setting-row">
      {hint ? (
        <div>
          <div className="setting-label">{label}</div>
          <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>{hint}</div>
        </div>
      ) : <div className="setting-label">{label}</div>}
      {children}
    </div>
  );
}

export function Toggle({ on, onClick, label, disabled }) {
  return (
    <button className={`toggle-switch ${on ? 'on' : ''}`} onClick={onClick} aria-label={label} disabled={disabled}>
      <span className="toggle-knob" />
    </button>
  );
}

/** Número que se escribe o se arrastra, con su unidad. */
export function NumberSetting({ label, unit, value, onChange, step = 1, min = 0, placeholder }) {
  const handleChange = useCallback((v) => onChange(parseFloat(v) || 0), [onChange]);
  const drag = useDragInput({ value: String(value), onChange: handleChange, step, min });
  return (
    <SettingRow label={label}>
      <div className="setting-input-unit">
        <input
          type="number"
          className="setting-input"
          value={value || ''}
          onChange={e => handleChange(e.target.value)}
          placeholder={placeholder}
          style={{ touchAction: 'none' }}
          {...drag}
        />
        <span className="setting-unit">{unit}</span>
      </div>
    </SettingRow>
  );
}
