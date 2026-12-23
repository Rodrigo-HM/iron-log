import { useEffect, useState } from 'react';
import { isOn, setOn } from '../../adapters/preferences';
import { isLoggedIn, logout } from '../../adapters/spotify';
import { testRestSound } from '../../adapters/restTimer';
import { openWatchMusicAccess, watchMusicAllowed } from '../../adapters/watch';
import { SettingRow, Toggle } from './fields';

const SWITCHES = [
  { key: 'targets', label: 'Objetivo del programa', name: 'objetivo del programa',
    hint: 'Peso y reps de hoy con las reglas de tu entrenador: reps hasta el tope del rango en todas las series y luego subir el salto (si alguna fue «Al límite», se repite una vez). Tras subir, primero el mínimo en todas; vuelve al peso anterior si la primera serie se queda 2 por debajo o si no llegas en 4 sesiones' },
  { key: 'live', label: 'Avisos en directo', name: 'avisos en directo',
    hint: 'Tras una serie «Al límite» o «Fácil», qué hacer en la siguiente (mismo peso, parar en Justo, subir o bajar un salto). Nunca cambian la rutina' },
  { key: 'warmup', label: 'Series de aproximación', name: 'series de aproximación',
    hint: 'En el primer ejercicio grande de cada músculo, con qué peso y cuántas reps calentar' },
  { key: 'spotify', label: 'Mini-player Spotify', name: 'mini-player',
    hint: 'Controla la música sin salir del entreno' },
];
const readSwitches = () => Object.fromEntries(SWITCHES.map(s => [s.key, isOn(s.key)]));
const spotifyChanged = () => window.dispatchEvent(new Event('spotify-settings-change'));

/** El permiso se da en un ajuste de Android; al volver se mira otra vez. */
function WatchMusic() {
  const [music, setMusic] = useState(null);
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') watchMusicAllowed().then(setMusic); };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);
  if (music === null) return null;
  return (
    <SettingRow
      label="Música en el reloj"
      hint={music.allowed
        ? `${music.playing ? `Suena ahora: ${music.playing}` : 'Activada. Ahora no suena nada en el móvil'}. Se ve en el reloj durante el entreno; desliza a la izquierda para pasar canción`
        : 'Android pide el permiso «Acceso a notificaciones». Iron Log solo lo usa para saber qué suena. Si no te deja activarlo: Ajustes → Aplicaciones → Iron Log → ⋮ → Permitir ajustes restringidos'}
    >
      <Toggle on={music.allowed} onClick={openWatchMusicAccess} label="Música en el reloj: abrir el permiso" />
    </SettingRow>
  );
}

export function TrainingSettings({ showToast }) {
  const [on, setSwitches] = useState(readSwitches);
  const [spotifyLogged, setSpotifyLogged] = useState(isLoggedIn);

  useEffect(() => {
    const sync = () => { setSwitches(readSwitches()); setSpotifyLogged(isLoggedIn()); };
    window.addEventListener('spotify-settings-change', sync);
    return () => window.removeEventListener('spotify-settings-change', sync);
  }, []);

  const toggle = (key) => {
    setOn(key, !on[key]);
    setSwitches(readSwitches());
    if (key === 'spotify') spotifyChanged();
  };
  const handleSpotifyLogout = () => {
    logout();
    spotifyChanged();
    showToast('Spotify desconectado');
  };
  const handleTestSound = async () => {
    const { ok, muted } = await testRestSound();
    if (muted) showToast('El volumen multimedia está a 0: súbelo para oír los pitidos');
    else if (!ok) showToast('No se ha podido reproducir el sonido');
    else showToast('Deberías oír 3 pitidos');
  };

  return (
    <>
      <div className="setting-card">
        {SWITCHES.map(s => (
          <SettingRow key={s.key} label={s.label} hint={s.hint}>
            <Toggle on={on[s.key]} onClick={() => toggle(s.key)} label={`Activar ${s.name}`} />
          </SettingRow>
        ))}
        <WatchMusic />
      </div>
      {on.spotify && spotifyLogged && (
        <button className="secondary-btn danger-btn" onClick={handleSpotifyLogout}>Desconectar Spotify</button>
      )}
      <button className="secondary-btn" onClick={handleTestSound} style={{ marginTop: 10 }}>Probar pitidos del descanso</button>
    </>
  );
}
