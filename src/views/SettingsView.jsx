import { useState } from 'react';
import { signOut } from '../adapters/auth';
import { hasUnsent } from '../adapters/storage';
import { themeById } from '../domain/themes';
import { useBack } from '../hooks/useBack';
import { ask } from '../components/ask';
import { Icon } from '../components/Icon';
import { PrivacyPage } from '../components/PrivacyPage';
import { Sheet } from '../components/Sheet';
import { ThemePicker } from '../components/ThemePicker';
import { Wheel, range } from '../components/Wheel';
import { AppUpdate } from '../components/settings/AppUpdate';
import { Invites } from '../components/settings/Invites';
import { DeleteAccount } from '../components/settings/DeleteAccount';
import { DataSettings } from '../components/settings/DataSettings';
import { ProgressRules } from '../components/settings/ProgressRules';
import { RestPush } from '../components/settings/RestPush';
import { SpotifyLogout, SpotifySwitch, TestSound, useSpotifySettings, WatchMusic, WorkoutSwitches } from '../components/settings/workout';
import { Choices, Group, Row, SwitchRow } from '../components/settings/fields';

const PHASES = [
  { id: 'bulk', label: 'Volumen', hint: 'Si no llegas al mínimo en 3 sesiones, vuelves al peso anterior' },
  { id: 'maintenance', label: 'Mantenimiento', hint: 'Igual que en volumen, y el diario pregunta por el hambre' },
  { id: 'cut', label: 'Definición', hint: '4 sesiones de margen: aquí igualar ya es buen resultado' },
];

/** Perfil → engranaje. */
export function SettingsView({ sessions, routines, settings, activeRoutine, theme, onThemeChange, onSettingsChange, onDataChange, onBack, showToast, clubOn, onClubSwitch }) {
  const [open, setOpen] = useState(null); // panel abierto
  const [days, setDays] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const close = () => setOpen(null);
  useBack(true, onBack);
  const set = (part) => onSettingsChange({ ...settings, ...part });
  const leave = async () => {
    setLeaving(true);
    const stay = await hasUnsent()
      && !await ask({ title: '¿Cerrar sesión?', text: 'Hay un entreno o un diario sin subir. Se quedará guardado en este móvil y se subirá cuando vuelvas a entrar con esta cuenta.', yes: 'Cerrar sesión', danger: false });
    if (!stay && await signOut()) return;
    if (!stay) showToast('Sin conexión: no se ha cerrado la sesión');
    setLeaving(false);
  };
  const spotify = useSpotifySettings();
  const color = themeById(theme);

  return (
    <div className="page">
      <header className="settings-head">
        <button className="round-btn clear" aria-label="Volver al perfil" onClick={onBack}><Icon name="back" /></button>
        <h1>Ajustes</h1>
      </header>

      <Group title="Tu plan">
        <Row label="Fase" value={PHASES.find(p => p.id === settings.phase)?.label} onClick={() => setOpen('phase')} />
        <Row label="Días por semana" value={settings.weeklyGoal || 4} onClick={() => { setDays(settings.weeklyGoal || 4); setOpen('days'); }} />
      </Group>

      <Group title="En el entreno">
        <WorkoutSwitches />
        <TestSound showToast={showToast} />
        <Row label="Cómo decide la app los pesos" onClick={() => setOpen('rules')} />
      </Group>

      <Group title="Aspecto y música">
        <Row label="Color" value={color.name} swatch={[color.bg, color.second, color.accent]} onClick={() => setOpen('color')} />
        <Row label="Spotify" value={!spotify.on ? 'Apagado' : spotify.logged ? 'Conectado' : 'Encendido'} onClick={() => setOpen('spotify')} />
        <WatchMusic />
      </Group>

      <RestPush showToast={showToast} />

      <Group title="El Club">
        <SwitchRow label="Club" hint="Amigos que también usan Iron Log. Apagado, ni sale ni te ven" on={clubOn} onClick={onClubSwitch} />
      </Group>

      <Group title="La app">
        <DataSettings sessions={sessions} routines={routines} activeRoutine={activeRoutine} onDataChange={onDataChange} showToast={showToast} />
        <AppUpdate showToast={showToast} />
      </Group>
      <Invites showToast={showToast} />
      <Group title="Tu cuenta">
        <Row label="Privacidad" onClick={() => setOpen('privacy')} />
        <Row plain label={leaving ? 'Cerrando sesión…' : 'Cerrar sesión'} onClick={leave} disabled={leaving} />
        <Row danger label="Borrar mi cuenta" onClick={() => setOpen('delete')} />
      </Group>

      {open === 'phase' && (
        <Sheet title="Fase" onClose={close}>
          <Choices label="Fase" options={PHASES} value={settings.phase} onChange={phase => set({ phase })} />
        </Sheet>
      )}
      {open === 'days' && (
        <Sheet title="Días por semana" sub="Los que quieres entrenar" onClose={close} onDone={() => { set({ weeklyGoal: days }); close(); }}>
          <Wheel label="Días por semana" values={range(1, 7)} value={days} onChange={setDays} />
        </Sheet>
      )}
      {open === 'color' && <Sheet title="Color" onClose={close}><ThemePicker value={theme} onChange={onThemeChange} /></Sheet>}
      {open === 'spotify' && (
        <Sheet title="Spotify" sub="Controla la música sin salir del entreno" onClose={close}>
          <div className="set-group-box"><SpotifySwitch /><SpotifyLogout showToast={showToast} /></div>
        </Sheet>
      )}
      {open === 'privacy' && <PrivacyPage onBack={close} />}
      {open === 'delete' && <DeleteAccount onBack={close} showToast={showToast} />}
      {open === 'rules' && <Sheet title="Cómo decide la app los pesos" done="Cerrar" onClose={close}><ProgressRules /></Sheet>}
    </div>
  );
}
