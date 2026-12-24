// Ajustes del entreno: los mismos en Perfil → Ajustes y en el botón del entreno.
import { useEffect, useState } from 'react';
import { isOn, setOn } from '../../adapters/preferences';
import { isLoggedIn, logout } from '../../adapters/spotify';
import { testRestSound } from '../../adapters/restTimer';
import { openWatchMusicAccess, watchMusicAllowed } from '../../adapters/watch';
import { Row, SwitchRow } from './fields';

const SWITCHES = [
  { key: 'targets', label: 'Objetivo del programa', hint: 'Peso y reps de hoy en cada serie' },
  { key: 'live', label: 'Avisos en directo', hint: 'Qué hacer tras una serie fácil o al límite' },
  { key: 'warmup', label: 'Series de aproximación', hint: 'Con cuánto calentar en los grandes' },
];

export function WorkoutSwitches({ hints, onChange = () => {} }) {
  const [on, set] = useState(() => Object.fromEntries(SWITCHES.map(s => [s.key, isOn(s.key)])));
  const toggle = (key) => {
    setOn(key, !on[key]);
    set({ ...on, [key]: !on[key] });
    onChange();
  };
  return SWITCHES.map(s => <SwitchRow key={s.key} label={s.label} hint={hints && s.hint} on={on[s.key]} onClick={() => toggle(s.key)} />);
}

const spotifyChanged = () => window.dispatchEvent(new Event('spotify-settings-change'));

/** Mini-player encendido y cuenta conectada; se entera si cambian en otro sitio. */
export function useSpotifySettings() {
  const read = () => ({ on: isOn('spotify'), logged: isLoggedIn() });
  const [state, set] = useState(read);
  useEffect(() => {
    const sync = () => set(read());
    window.addEventListener('spotify-settings-change', sync);
    return () => window.removeEventListener('spotify-settings-change', sync);
  }, []);
  return state;
}

export function SpotifySwitch({ hint }) {
  const { on } = useSpotifySettings();
  return <SwitchRow label="Mini-player Spotify" hint={hint} on={on} onClick={() => { setOn('spotify', !on); spotifyChanged(); }} />;
}

export function SpotifyLogout({ showToast }) {
  const { on, logged } = useSpotifySettings();
  if (!on || !logged) return null;
  return <Row plain danger label="Desconectar Spotify" onClick={() => { logout(); spotifyChanged(); showToast('Spotify desconectado'); }} />;
}

/** El permiso se da en un ajuste de Android; al volver se mira otra vez. */
export function WatchMusic() {
  const [music, setMusic] = useState(null);
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') watchMusicAllowed().then(setMusic); };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);
  if (music === null) return null;
  return (
    <SwitchRow label="Música en el reloj" on={music.allowed} onClick={openWatchMusicAccess}
      hint={music.allowed
        ? (music.playing ? `Suena ahora: ${music.playing}` : 'Desliza a la izquierda en el reloj para pasar canción')
        : 'Android pide «Acceso a notificaciones»; solo se usa para saber qué suena. Si no te deja: Ajustes → Aplicaciones → Iron Log → ⋮ → Permitir ajustes restringidos'} />
  );
}

export function TestSound({ showToast }) {
  const play = async () => {
    const { ok, muted } = await testRestSound();
    if (muted) showToast('El volumen multimedia está a 0: súbelo para oír los pitidos');
    else if (!ok) showToast('No se ha podido reproducir el sonido');
    else showToast('Deberías oír 3 pitidos');
  };
  return <Row plain label="Probar los pitidos" onClick={play} />;
}
