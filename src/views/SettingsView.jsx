import { signOut } from '../adapters/auth';
import { ThemePicker } from '../components/ThemePicker';
import { AppUpdate } from '../components/settings/AppUpdate';
import { DataSettings } from '../components/settings/DataSettings';
import { ProfileSettings } from '../components/settings/ProfileSettings';
import { ProgressRules } from '../components/settings/ProgressRules';
import { RestPush } from '../components/settings/RestPush';
import { TrainingSettings } from '../components/settings/TrainingSettings';
import { SectionLabel, SettingRow } from '../components/settings/fields';

const fmtDate = (iso) => (iso
  ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
  : '—');

export function SettingsView({ sessions, routines, settings, activeRoutine, theme, onThemeChange, onSettingsChange, onDataChange, showToast }) {
  const dates = sessions.map(s => s.date).sort();
  return (
    <div className="page">
      <SectionLabel first>Perfil</SectionLabel>
      <ProfileSettings settings={settings} onChange={onSettingsChange} showToast={showToast} />

      <SectionLabel>Personalización</SectionLabel>
      <ThemePicker value={theme} onChange={onThemeChange} />

      <SectionLabel>Datos</SectionLabel>
      <DataSettings sessions={sessions} routines={routines} activeRoutine={activeRoutine} onDataChange={onDataChange} showToast={showToast} />

      <SectionLabel>Estado</SectionLabel>
      <div className="setting-card">
        <SettingRow label="Sesiones registradas"><div className="setting-value">{dates.length}</div></SettingRow>
        <SettingRow label="Primer registro"><div className="setting-value">{fmtDate(dates[0])}</div></SettingRow>
        <SettingRow label="Último registro"><div className="setting-value">{fmtDate(dates[dates.length - 1])}</div></SettingRow>
      </div>

      <AppUpdate showToast={showToast} />

      <SectionLabel>Durante el entreno</SectionLabel>
      <TrainingSettings showToast={showToast} />

      <RestPush showToast={showToast} />

      <SectionLabel>Reglas de progresión</SectionLabel>
      <ProgressRules />

      <SectionLabel>Cuenta</SectionLabel>
      <button className="secondary-btn danger-btn" onClick={() => signOut()}>Cerrar sesión</button>

      <div style={{ height: 32 }} />
    </div>
  );
}
