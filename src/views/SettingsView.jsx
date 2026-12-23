import { watchMusicAllowed, openWatchMusicAccess } from '../lib/watch';
import { useRef, useCallback, useState, useEffect } from 'react';
import { parseJefitCSV } from '../lib/jefit-import';
import { exportAllData, importAllData, clearAllSessions, bulkAddSessions } from '../lib/storage';
import { supabase } from '../lib/supabase';
import { useDragInput } from '../lib/useDragInput';
import { isLoggedIn as isSpotifyLoggedIn, logout as spotifyLogout } from '../lib/spotify';
import { testRestSound } from '../lib/restTimer';
import { canSelfUpdate, checkForUpdate, installUpdate } from '../lib/updater';
import { pushStatus, enablePush, disablePush, scheduleRestPush } from '../lib/webPush';

const SPOTIFY_ENABLED_KEY = 'spotify_enabled';
const LIVE_KEY = 'live_tips_enabled';
const TARGETS_KEY = 'program_targets_enabled';
const WARMUP_KEY = 'warmup_sets_enabled';

function getSpotifyEnabled() {
  return localStorage.getItem(SPOTIFY_ENABLED_KEY) !== 'false';
}

function setSpotifyEnabled(enabled) {
  localStorage.setItem(SPOTIFY_ENABLED_KEY, enabled ? 'true' : 'false');
  window.dispatchEvent(new Event('spotify-settings-change'));
}

function DragNumberInput({ value, onChange, step = 1, min = 0, placeholder }) {
  const handleChange = useCallback((v) => onChange(parseFloat(v) || 0), [onChange]);
  const drag = useDragInput({ value: String(value), onChange: handleChange, step, min });
  return (
    <input
      type="number"
      className="setting-input"
      value={value || ''}
      onChange={e => onChange(parseFloat(e.target.value) || 0)}
      placeholder={placeholder}
      style={{ touchAction: 'none' }}
      {...drag}
    />
  );
}

function ConfirmModal({ message, onConfirm, onCancel }) {
  return (
    <div className="deload-modal-overlay" onClick={onCancel}>
      <div className="deload-modal" onClick={e => e.stopPropagation()}>
        <div className="deload-modal-text">{message}</div>
        <div className="deload-modal-buttons">
          <button className="secondary-btn" onClick={onCancel}>Cancelar</button>
          <button className="secondary-btn danger-btn" onClick={onConfirm}>Borrar</button>
        </div>
      </div>
    </div>
  );
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function SettingsView({ sessions, settings, activeRoutine, onSettingsChange, onDataChange, showToast }) {
  const importRef = useRef(null);
  const [spotifyEnabled, setSpotifyEnabledState] = useState(getSpotifyEnabled());
  const [spotifyLogged, setSpotifyLogged] = useState(isSpotifyLoggedIn());
  const [appInfo, setAppInfo] = useState(null);
  const [updateState, setUpdateState] = useState(null); // null | 'checking' | {latest, available} | number (descargando %)
  useEffect(() => {
    if (!canSelfUpdate()) return;
    checkForUpdate().then(r => { setAppInfo(r.current); setUpdateState({ latest: r.latest, available: r.available }); }).catch(() => {});
  }, []);
  const handleCheckUpdate = async () => {
    setUpdateState('checking');
    try {
      const r = await checkForUpdate({ force: true });
      setAppInfo(r.current);
      setUpdateState({ latest: r.latest, available: r.available });
      if (!r.available) showToast?.('Tienes la última versión ✓');
    } catch (err) {
      setUpdateState(null);
      showToast?.('No se pudo comprobar: ' + (err?.message ?? 'sin conexión'));
    }
  };
  const handleInstallUpdate = async (latest) => {
    setUpdateState(0);
    try {
      const status = await installUpdate(latest, p => setUpdateState(p));
      if (status === 'permission') showToast?.('Permite "instalar apps" para Iron Log y vuelve a pulsar');
    } catch (err) {
      showToast?.(err?.message ?? 'No se pudo actualizar');
    }
    setUpdateState({ latest, available: true });
  };
  const [targetsEnabled, setTargetsEnabled] = useState(() => localStorage.getItem(TARGETS_KEY) !== 'false');
  const toggleTargets = () => {
    const next = !targetsEnabled;
    localStorage.setItem(TARGETS_KEY, next ? 'true' : 'false');
    setTargetsEnabled(next);
  };
  const [showResetModal, setShowResetModal] = useState(false);
  const [progressionOpen, setProgressionOpen] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const sync = () => {
      setSpotifyEnabledState(getSpotifyEnabled());
      setSpotifyLogged(isSpotifyLoggedIn());
    };
    window.addEventListener('spotify-settings-change', sync);
    return () => window.removeEventListener('spotify-settings-change', sync);
  }, []);

  const toggleSpotifyEnabled = () => {
    const next = !spotifyEnabled;
    setSpotifyEnabled(next);
    setSpotifyEnabledState(next);
  };

  // Música en el reloj: el permiso se da en un ajuste de Android; al volver se mira otra vez.
  const [watchMusic, setWatchMusic] = useState(null);
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') watchMusicAllowed().then(setWatchMusic); };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);

  const [warmupEnabled, setWarmupEnabled] = useState(() => localStorage.getItem(WARMUP_KEY) !== 'false');
  const toggleWarmup = () => {
    const next = !warmupEnabled;
    localStorage.setItem(WARMUP_KEY, next ? 'true' : 'false');
    setWarmupEnabled(next);
  };
  const [liveEnabled, setLiveEnabled] = useState(() => localStorage.getItem(LIVE_KEY) !== 'false');
  const toggleLive = () => {
    const next = !liveEnabled;
    localStorage.setItem(LIVE_KEY, next ? 'true' : 'false');
    setLiveEnabled(next);
  };

  const handleTestSound = async () => {
    const { ok, muted } = await testRestSound();
    if (muted) showToast('El volumen multimedia está a 0: súbelo para oír los pitidos');
    else if (!ok) showToast('No se ha podido reproducir el sonido');
    else showToast('Deberías oír 3 pitidos');
  };

  const [restPush, setRestPush] = useState(() => pushStatus());
  const [restPushBusy, setRestPushBusy] = useState(false);
  const toggleRestPush = async () => {
    setRestPushBusy(true);
    try {
      if (restPush === 'on') {
        await disablePush();
        showToast('Aviso del descanso desactivado');
      } else {
        await enablePush();
        showToast('Aviso del descanso activado ✓');
      }
    } catch (err) {
      showToast(err?.message ?? 'No se pudo activar el aviso');
    }
    setRestPush(pushStatus());
    setRestPushBusy(false);
  };
  const handleTestPush = async () => {
    await scheduleRestPush(Date.now() + 8000, 'Prueba de aviso', 'Si ves esto, el aviso del descanso funciona');
    showToast('Bloquea el móvil: el aviso llega en unos 10 s');
  };

  const handleSpotifyLogout = () => {
    spotifyLogout();
    setSpotifyLogged(false);
    window.dispatchEvent(new Event('spotify-settings-change'));
    showToast('Spotify desconectado');
  };

  const handleImport = () => importRef.current?.click();

  const handleImportFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      if (file.name.endsWith('.csv')) {
        const parsed = parseJefitCSV(text, activeRoutine);
        const added = await bulkAddSessions(parsed);
        showToast(`Importadas ${added} sesiones ✓`);
      } else {
        const data = JSON.parse(text);
        const merge = data.mode === 'merge';
        const question = merge
          ? `Se añadirá ${data.routines?.length ? `la rutina "${data.routines[0].name}" (quedará activa) y ` : ''}${data.sessions?.length ?? 0} sesiones. Lo demás no se borra. ¿Continuar?`
          : 'Esto SOBRESCRIBIRÁ todos tus datos actuales. ¿Continuar?';
        if (!confirm(question)) {
          setImporting(false);
          e.target.value = '';
          return;
        }
        const res = await importAllData(data);
        showToast(merge ? `Importadas ${res.sessions} sesiones y ${res.routines} rutina ✓` : 'Datos importados ✓');
      }
      onDataChange();
    } catch (err) {
      console.error(err);
      showToast('Error: ' + err.message);
    }
    setImporting(false);
    e.target.value = '';
  };

  const handleExport = async () => {
    const data = await exportAllData();
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iron-log-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReset = async () => {
    await clearAllSessions();
    showToast('Datos borrados');
    setShowResetModal(false);
    onDataChange();
  };

  const sortedDates = sessions.length > 0
    ? [...sessions].sort((a, b) => a.date.localeCompare(b.date))
    : [];

  return (
    <div className="page">
      {showResetModal && (
        <ConfirmModal
          message="Se borrarán todas las sesiones registradas. Esta acción no se puede deshacer."
          onConfirm={handleReset}
          onCancel={() => setShowResetModal(false)}
        />
      )}

      <input
        type="file"
        accept=".csv,.json,application/json,text/csv,text/comma-separated-values,text/plain,application/octet-stream"
        ref={importRef}
        onChange={handleImportFile}
        style={{ display: 'none' }}
      />

      <div className="section-label">Perfil</div>
      <div className="setting-card">
        <div className="setting-row">
          <div className="setting-label">Peso corporal</div>
          <div className="setting-input-unit">
            <DragNumberInput
              value={settings.bodyWeight}
              onChange={v => onSettingsChange({ ...settings, bodyWeight: v })}
              step={0.5}
              min={0}
            />
            <span className="setting-unit">kg</span>
          </div>
        </div>
        <div className="setting-row">
          <div className="setting-label">Altura</div>
          <div className="setting-input-unit">
            <DragNumberInput
              value={settings.height || ''}
              onChange={v => onSettingsChange({ ...settings, height: Math.round(v) })}
              step={1}
              min={0}
              placeholder="175"
            />
            <span className="setting-unit">cm</span>
          </div>
        </div>
        <div className="setting-row">
          <div className="setting-label">Fase actual</div>
          <select
            className="setting-select"
            value={settings.phase}
            onChange={e => onSettingsChange({ ...settings, phase: e.target.value })}
          >
            <option value="bulk">Volumen</option>
            <option value="maintenance">Mantenimiento</option>
            <option value="cut">Definición</option>
          </select>
        </div>
        {settings.phase === 'bulk' && (
          <div className="setting-row">
            <div className="setting-label">Inicio definición</div>
            <input
              type="date"
              className="setting-input"
              style={{ width: 140 }}
              value={settings.cutStart}
              onChange={e => onSettingsChange({ ...settings, cutStart: e.target.value })}
            />
          </div>
        )}
        <div className="setting-row">
          <div className="setting-label">Objetivo semanal</div>
          <div className="setting-input-unit">
            <DragNumberInput
              value={settings.weeklyGoal || 4}
              onChange={v => onSettingsChange({ ...settings, weeklyGoal: Math.min(7, Math.max(1, Math.round(v))) })}
              step={1}
              min={1}
            />
            <span className="setting-unit">días</span>
          </div>
        </div>
      </div>
      <button className="primary-btn" style={{ width: '100%', marginTop: 10 }} onClick={() => showToast('Ajustes guardados ✓')}>
        Guardar
      </button>

      <div className="section-label" style={{ marginTop: 28 }}>Datos</div>
      <button className="secondary-btn" onClick={handleImport} disabled={importing}>
        {importing ? <>Importando<span className="importing-dots" /></> : 'Importar datos (CSV Jefit o JSON)'}
      </button>
      <button className="secondary-btn" onClick={handleExport}>
        Exportar datos (JSON)
      </button>
      <button className="secondary-btn danger-btn" onClick={() => setShowResetModal(true)}>
        Borrar todos los datos
      </button>

      <div className="section-label" style={{ marginTop: 28 }}>Estado</div>
      <div className="setting-card">
        <div className="setting-row">
          <div className="setting-label">Sesiones registradas</div>
          <div className="setting-value">{sessions.length}</div>
        </div>
        <div className="setting-row">
          <div className="setting-label">Primer registro</div>
          <div className="setting-value">{sortedDates.length > 0 ? formatDate(sortedDates[0].date) : '—'}</div>
        </div>
        <div className="setting-row">
          <div className="setting-label">Último registro</div>
          <div className="setting-value">{sortedDates.length > 0 ? formatDate(sortedDates[sortedDates.length - 1].date) : '—'}</div>
        </div>
      </div>

      {canSelfUpdate() && (
        <>
          <div className="section-label" style={{ marginTop: 28 }}>App</div>
          <div className="setting-card">
            <div className="setting-row">
              <div>
                <div className="setting-label">Versión instalada</div>
                <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>
                  {appInfo ? `${appInfo.versionName} (${appInfo.versionCode})` : '—'}
                  {updateState && typeof updateState === 'object' && updateState.available && updateState.latest
                    ? ` · nueva: compilación ${updateState.latest.versionCode}` : ''}
                </div>
              </div>
              {updateState && typeof updateState === 'object' && updateState.available ? (
                <button className="primary-btn" style={{ width: 'auto', padding: '8px 14px' }} onClick={() => handleInstallUpdate(updateState.latest)}>
                  Actualizar
                </button>
              ) : (
                <button className="secondary-btn" style={{ width: 'auto', padding: '8px 14px' }} onClick={handleCheckUpdate} disabled={updateState === 'checking' || typeof updateState === 'number'}>
                  {updateState === 'checking' ? 'Buscando…' : typeof updateState === 'number' ? `${updateState} %` : 'Buscar'}
                </button>
              )}
            </div>
          </div>
        </>
      )}

      <div className="section-label" style={{ marginTop: 28 }}>Durante el entreno</div>
      <div className="setting-card">
        <div className="setting-row">
          <div>
            <div className="setting-label">Objetivo del programa</div>
            <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>Peso y reps de hoy con las reglas de tu entrenador: reps hasta el tope del rango en todas las series y luego subir el salto (si alguna fue «Al límite», se repite una vez). Tras subir, primero el mínimo en todas; vuelve al peso anterior si la primera serie se queda 2 por debajo o si no llegas en 4 sesiones</div>
          </div>
          <button
            className={`toggle-switch ${targetsEnabled ? 'on' : ''}`}
            onClick={toggleTargets}
            aria-label="Activar objetivo del programa"
          >
            <span className="toggle-knob" />
          </button>
        </div>
        <div className="setting-row">
          <div>
            <div className="setting-label">Avisos en directo</div>
            <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>Tras una serie «Al límite» o «Fácil», qué hacer en la siguiente (mismo peso, parar en Justo, subir o bajar un salto). Nunca cambian la rutina</div>
          </div>
          <button
            className={`toggle-switch ${liveEnabled ? 'on' : ''}`}
            onClick={toggleLive}
            aria-label="Activar avisos en directo"
          >
            <span className="toggle-knob" />
          </button>
        </div>
        <div className="setting-row">
          <div>
            <div className="setting-label">Series de aproximación</div>
            <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>En el primer ejercicio grande de cada músculo, con qué peso y cuántas reps calentar</div>
          </div>
          <button
            className={`toggle-switch ${warmupEnabled ? 'on' : ''}`}
            onClick={toggleWarmup}
            aria-label="Activar series de aproximación"
          >
            <span className="toggle-knob" />
          </button>
        </div>
        <div className="setting-row">
          <div>
            <div className="setting-label">Mini-player Spotify</div>
            <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>Controla la música sin salir del entreno</div>
          </div>
          <button
            className={`toggle-switch ${spotifyEnabled ? 'on' : ''}`}
            onClick={toggleSpotifyEnabled}
            aria-label="Activar mini-player"
          >
            <span className="toggle-knob" />
          </button>
        </div>
        {watchMusic !== null && (
          <div className="setting-row">
            <div>
              <div className="setting-label">Música en el reloj</div>
              <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>
                {watchMusic.allowed
                  ? `${watchMusic.playing ? `Suena ahora: ${watchMusic.playing}` : 'Activada. Ahora no suena nada en el móvil'}. Se ve en el reloj durante el entreno; desliza a la izquierda para pasar canción`
                  : 'Android pide el permiso «Acceso a notificaciones». Iron Log solo lo usa para saber qué suena. Si no te deja activarlo: Ajustes → Aplicaciones → Iron Log → ⋮ → Permitir ajustes restringidos'}
              </div>
            </div>
            <button
              className={`toggle-switch ${watchMusic.allowed ? 'on' : ''}`}
              onClick={openWatchMusicAccess}
              aria-label="Música en el reloj: abrir el permiso"
            >
              <span className="toggle-knob" />
            </button>
          </div>
        )}
      </div>
      {spotifyEnabled && spotifyLogged && (
        <button className="secondary-btn danger-btn" onClick={handleSpotifyLogout}>
          Desconectar Spotify
        </button>
      )}
      <button className="secondary-btn" onClick={handleTestSound} style={{ marginTop: 10 }}>
        Probar pitidos del descanso
      </button>

      {restPush !== 'native' && (
        <>
          <div className="section-label" style={{ marginTop: 28 }}>Aviso del descanso (iPhone)</div>
          <div className="setting-card">
            {restPush === 'needs-install' ? (
              <div style={{ fontSize: 13, color: 'var(--text-dim)', lineHeight: 1.45 }}>
                Para que el aviso llegue con el iPhone bloqueado, abre esta web en Safari, pulsa <b>Compartir → Añadir a pantalla de inicio</b> y entra desde ese icono. Después actívalo aquí.
              </div>
            ) : restPush === 'unsupported' ? (
              <div style={{ fontSize: 13, color: 'var(--text-dim)' }}>Este navegador no admite avisos push.</div>
            ) : restPush === 'denied' ? (
              <div style={{ fontSize: 13, color: 'var(--text-dim)', lineHeight: 1.45 }}>
                Las notificaciones están bloqueadas. Actívalas en Ajustes del iPhone → Notificaciones → Iron Log.
              </div>
            ) : (
              <div className="setting-row">
                <div>
                  <div className="setting-label">Aviso al terminar el descanso</div>
                  <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>Lo manda el servidor: llega con el móvil bloqueado, con sonido y vibración, y también al Apple Watch</div>
                </div>
                <button
                  className={`toggle-switch ${restPush === 'on' ? 'on' : ''}`}
                  onClick={toggleRestPush}
                  disabled={restPushBusy}
                  aria-label="Activar aviso del descanso"
                >
                  <span className="toggle-knob" />
                </button>
              </div>
            )}
          </div>
          {restPush === 'on' && (
            <button className="secondary-btn" onClick={handleTestPush} style={{ marginTop: 10 }}>
              Probar aviso (llega en 10 s)
            </button>
          )}
        </>
      )}

      <div className="section-label" style={{ marginTop: 28 }}>Reglas de progresión</div>
      <div
        className="setting-card"
        style={{ cursor: 'pointer', userSelect: 'none' }}
        onClick={() => setProgressionOpen(o => !o)}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 13, color: 'var(--text-dim)' }}>
            💪 3+ · 😐 2 · 😤 1 · 💀 0 reps en reserva
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-faint)', marginLeft: 8 }}>
            {progressionOpen ? '▲' : '▼'}
          </span>
        </div>

        {progressionOpen && (
          <div style={{ fontSize: 12, lineHeight: 1.8, color: 'var(--text-dim)', marginTop: 14 }} onClick={e => e.stopPropagation()}>
            <div style={{ marginBottom: 8 }}><strong style={{ color: 'var(--accent)' }}>ESCALA DE ESFUERZO</strong></div>
            <div>💪 Fácil: 3 o más en reserva (@7) · 😐 Regular: 2 (@8) · 😤 Justo: 1 (@9) · 💀 Al límite: 0, no salía otra (@10)</div>
            <div style={{ fontSize: 11, marginTop: 2 }}>En todas las series, también en aislamientos.</div>

            <div style={{ margin: '14px 0 8px' }}><strong style={{ color: 'var(--text)' }}>OBJETIVO DEL DÍA</strong></div>
            <div>Peso de trabajo: el de más series. +1 rep en la primera serie que no llegó al tope.</div>
            <div>Tope en todas → sube un salto, si el esfuerzo fue el del programa: con objetivo @8-9 ninguna «Al límite»; con @9-10, solo la última.</div>
            <div>Tras subir: primero el mínimo en todas. Vuelve al peso anterior si la primera serie queda 2 por debajo del mínimo o no llegas en 4 sesiones (3 fuera de definición).</div>

            <div style={{ margin: '14px 0 8px' }}><strong style={{ color: 'var(--text)' }}>AVISOS EN DIRECTO</strong></div>
            <div>Sobre todo con 💀 o 💪, y nunca en la última serie. Con 😐 o 😤, solo si quedas muy por debajo del mínimo: baja el peso.</div>
            <div>💀 antes de la última → +30 s de descanso, y mismo peso con 1 rep menos. Baja el peso si hiciste el mínimo o menos, o si es la segunda 💀 sin llegar al tope (con un peso recién subido o un salto grande, solo si quedaste 2 o 3 por debajo).</div>
            <div>💪 → 2 o más por encima del tope: sube un salto; en el tope: apura más; en el rango: busca 1-2 reps más.</div>
            <div>Primera serie 2 reps peor que la última vez con el mismo peso → día flojo: sin buscar récord.</div>
            <div style={{ fontSize: 11, marginTop: 4 }}>Umbrales provisionales: se revisan con tus datos en febrero de 2027.</div>

            <div style={{ margin: '14px 0 8px' }}><strong style={{ color: 'var(--text)' }}>DESCARGAS Y CAMBIOS</strong></div>
            <div>Los decide el entrenador en el informe del lunes; nada cambia sin tu Aceptar.</div>
          </div>
        )}
      </div>

      <div className="section-label" style={{ marginTop: 28 }}>Cuenta</div>
      <button className="secondary-btn danger-btn" onClick={() => supabase.auth.signOut()}>
        Cerrar sesión
      </button>

      <div style={{ height: 32 }} />
    </div>
  );
}
