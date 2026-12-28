// ─── ACTUALIZACIONES DE LA APP ANDROID ──────────────────────────────────────
//
// GitHub Actions compila cada cambio y lo publica como versión ("apk-N") en
// el repo. Su número de compilación (versionCode) es 100 + N. La app mira la
// última publicada desde master, y si es más nueva que la instalada la
// ofrece; al pulsar "Actualizar" el plugin nativo la descarga, comprueba la
// firma y abre el instalador de Android.

import { Capacitor, registerPlugin } from '@capacitor/core';
import { withTimeout } from './storage';

const AppUpdater = registerPlugin('AppUpdater');
// La última que no es de prueba (las compiladas desde otra rama se publican como «prerelease»).
const LATEST_URL = 'https://api.github.com/repos/Rodrigo-HM/iron-log/releases/latest';
const CACHE_KEY = 'iron_log_update_check';
const DISMISS_KEY = 'iron_log_update_dismissed';
const MAX_WAIT_MS = 10 * 1000;
// Aunque ya se sepa que hay una nueva: puede haber salido otra después.
const CHECK_EVERY_MS = 10 * 60 * 1000;

export function canSelfUpdate() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function getAppInfo() {
  if (!canSelfUpdate()) return null;
  try {
    const info = await AppUpdater.info();
    return { versionName: info.versionName, versionCode: Number(info.versionCode) || 0 };
  } catch {
    return null;
  }
}

function parseRelease(r) {
  const m = /^apk-(\d+)$/.exec(r.tag_name ?? '');
  if (!m || r.draft) return null;
  // Solo versiones firmadas con la clave de Iron Log (marca del workflow).
  if (!/^firma: ironlog$/m.test(r.body ?? '')) return null;
  // El APK del reloj (iron-log-reloj-N.apk) no es para el móvil.
  const asset = (r.assets ?? []).find(a => a.name?.endsWith('.apk') && !a.name.includes('reloj'));
  if (!asset) return null;
  const notes = (r.body ?? '')
    .split('\n')
    .map(l => l.trim())
    .filter(l => l && !/^(APK de Iron Log|Para instalar|firma:|Co-Authored-By|Claude-Session)/.test(l))
    .slice(0, 3)
    .join('\n');
  return {
    versionCode: 100 + Number(m[1]),
    name: r.name,
    url: asset.browser_download_url,
    date: r.published_at ?? r.created_at,
    notes,
  };
}

async function askLatest() {
  const res = await fetch(LATEST_URL, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`GitHub respondió ${res.status}`);
  return parseRelease(await res.json());
}

/**
 * Busca una versión más nueva. Devuelve { current, latest, available }.
 * Con force = false reutiliza la última consulta si es reciente.
 */
export async function checkForUpdate({ force = false } = {}) {
  const current = await getAppInfo();
  if (!current) return { current: null, latest: null, available: false };

  let latest = null;
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
    if (!force && cached && Date.now() - cached.at < CHECK_EVERY_MS) latest = cached.latest;
  } catch {}

  if (!latest || force) {
    latest = await withTimeout(askLatest(), MAX_WAIT_MS).catch(err => {
      throw err.message === 'timeout' ? new Error('GitHub tarda en contestar. Prueba en un rato.') : err;
    });
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), latest })); } catch {}
  }

  const available = !!latest && latest.versionCode > current.versionCode;
  return { current, latest, available };
}

export function isDismissed(versionCode) {
  return localStorage.getItem(DISMISS_KEY) === String(versionCode);
}

export function dismissUpdate(versionCode) {
  try { localStorage.setItem(DISMISS_KEY, String(versionCode)); } catch {}
}

/**
 * Descarga e instala. onProgress(percent). Devuelve "installing" (se abrió el
 * instalador) o "permission" (hay que permitir instalar apps de Iron Log y
 * volver a pulsar). Antes mira si ha salido otra más nueva que la ofrecida.
 */
export async function installUpdate(offered, onProgress) {
  const { latest } = await checkForUpdate({ force: true }).catch(() => ({ latest: offered }));
  const sub = await AppUpdater.addListener('progress', ({ percent }) => onProgress?.(percent));
  try {
    const { status } = await AppUpdater.install({ url: latest.url });
    return status;
  } finally {
    sub.remove();
  }
}
