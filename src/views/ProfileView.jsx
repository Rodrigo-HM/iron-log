import { useState } from 'react';
import { Icon } from '../components/Icon';
import { Marks } from '../components/profile/Marks';
import { Weight } from '../components/profile/Weight';
import { YearGrid } from '../components/profile/YearGrid';
import { SettingsView } from './SettingsView';

/** Tu año, tus marcas y tu peso. Los ajustes, detrás del engranaje. */
export function ProfileView(props) {
  const { sessions, settings, activeRoutine, onSettingsChange } = props;
  const [inSettings, setInSettings] = useState(false);
  const go = (on) => { setInSettings(on); window.scrollTo(0, 0); };
  if (inSettings) return <SettingsView {...props} onBack={() => go(false)} />;

  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="page profile">
      <header className="profile-head">
        <h1>Perfil</h1>
        <button className="round-btn" aria-label="Ajustes" onClick={() => go(true)}><Icon name="gear" /></button>
      </header>
      <YearGrid sessions={sessions} today={today} goal={settings.weeklyGoal || 4} />
      <Marks
        sessions={sessions} routine={activeRoutine} bodyWeight={settings.bodyWeight}
        marks={settings.profile?.marks ?? []}
        onChange={marks => onSettingsChange({ ...settings, profile: { ...settings.profile, marks } })}
      />
      <Weight settings={settings} today={today} onChange={onSettingsChange} />
    </div>
  );
}
