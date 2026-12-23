import { NumberSetting, SettingRow } from './fields';

export function ProfileSettings({ settings, onChange, showToast }) {
  const set = (part) => onChange({ ...settings, ...part });
  // Cada cambio ya se guarda solo; el botón lo repite y lo confirma.
  const save = async () => { if (await onChange(settings)) showToast('Ajustes guardados ✓'); };
  return (
    <>
      <div className="setting-card">
        <NumberSetting label="Peso corporal" unit="kg" value={settings.bodyWeight} onChange={v => set({ bodyWeight: v })} step={0.5} />
        <NumberSetting label="Altura" unit="cm" value={settings.height || ''} onChange={v => set({ height: Math.round(v) })} placeholder="175" />
        <SettingRow label="Fase actual">
          <select className="setting-select" value={settings.phase} onChange={e => set({ phase: e.target.value })}>
            <option value="bulk">Volumen</option>
            <option value="maintenance">Mantenimiento</option>
            <option value="cut">Definición</option>
          </select>
        </SettingRow>
        {settings.phase === 'bulk' && (
          <SettingRow label="Inicio definición">
            <input type="date" className="setting-input" style={{ width: 140 }} value={settings.cutStart} onChange={e => set({ cutStart: e.target.value })} />
          </SettingRow>
        )}
        <NumberSetting label="Objetivo semanal" unit="días" value={settings.weeklyGoal || 4} min={1}
          onChange={v => set({ weeklyGoal: Math.min(7, Math.max(1, Math.round(v))) })} />
      </div>
      <button className="primary-btn" style={{ width: '100%', marginTop: 10 }} onClick={save}>Guardar</button>
    </>
  );
}
