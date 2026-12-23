import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkForUpdate } from '../../src/adapters/updater';
import { resetPhone } from '../fakes/capacitor';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));

let published;
const release = (n, over = {}) => ({ tag_name: `apk-${n}`, body: 'Cambio\n\nfirma: ironlog', assets: [{ name: `iron-log-reloj-${n}.apk`, browser_download_url: 'reloj' }, { name: `iron-log-${n}.apk`, browser_download_url: `movil-${n}` }], ...over });

beforeEach(() => {
  resetPhone({ versionCode: 162 });
  published = [release(62)];
  vi.useFakeTimers({ now: new Date('2026-06-15T10:00:00Z') });
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => published })));
  return () => { vi.useRealTimers(); vi.unstubAllGlobals(); };
});
const minutes = (n) => vi.advanceTimersByTime(n * 60000);

describe('versiones nuevas', () => {
  it('ofrece la más alta firmada, con la app del móvil y no la del reloj', async () => {
    published = [release(63), release(65, { body: 'sin firma' }), release(64)];
    expect(await checkForUpdate()).toMatchObject({ available: true, latest: { versionCode: 164, url: 'movil-64', notes: 'Cambio' } });
  });
  it('si ya está al día, vuelve a mirar a los 10 minutos', async () => {
    expect((await checkForUpdate()).available).toBe(false);
    published.push(release(63));
    minutes(5);
    expect((await checkForUpdate()).available).toBe(false);
    minutes(6);
    expect((await checkForUpdate()).available).toBe(true);
  });
  it('si ya sabe que hay una nueva, no pregunta cada vez', async () => {
    published.push(release(63));
    await checkForUpdate();
    minutes(60);
    expect((await checkForUpdate()).available).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('«Buscar» pregunta siempre', async () => {
    await checkForUpdate();
    await checkForUpdate({ force: true });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('en la web no hay nada que actualizar', async () => {
    resetPhone({ native: false });
    expect(await checkForUpdate()).toMatchObject({ current: null, available: false });
  });
});
