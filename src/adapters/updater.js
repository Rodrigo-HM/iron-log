// ─── ACTUALIZACIONES DE LA APP ANDROID ──────────────────────────────────────
//
// GitHub Actions compila cada cambio y lo publica como versión ("apk-N") en
// el repo. Su número de compilación (versionCode) es 100 + N. La app mira la
// lista de versiones publicadas, y si hay una más nueva que la instalada la
// ofrece; al pulsar "Actualizar" el plugin nativo la descarga, comprueba la
// firma y abre el instalador de Android.

import { Capacitor, registerPlugin } from '@capacitor/core';

const AppUpdater = registerPlugin('AppUpdater');
// GitHub no devuelve las versiones por orden de fecha: se leen todas.
const RELEASES_URL = 'https://api.github.com/repos/Rodrigo-HM/iron-log/releases?per_page=100&page=';
const CACHE_KEY = 'iron_log_update_check';
const DISMISS_KEY = 'iron_log_update_dismissed';
const MAX_PAGES = 10;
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
    const all = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const res = await fetch(RELEASES_URL + page, { headers: { Accept: 'application/vnd.github+json' } });
      if (!res.ok) throw new Error(`GitHub respondió ${res.status}`);
      const batch = await res.json();
      all.push(...batch);
      if (batch.length < 100) break;
    }
    const list = all.map(parseRelease).filter(Boolean);
    latest = list.sort((a, b) => b.versionCode - a.versionCode)[0] ?? null;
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
