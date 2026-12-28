import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkForUpdate, installUpdate } from '../../src/adapters/updater';
import { phone, resetPhone } from '../fakes/capacitor';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));

let published;
const release = (n, over = {}) => ({ tag_name: `apk-${n}`, body: 'Cambio\n\nfirma: ironlog', assets: [{ name: `iron-log-reloj-${n}.apk`, browser_download_url: 'reloj' }, { name: `iron-log-${n}.apk`, browser_download_url: `movil-${n}` }], ...over });

beforeEach(() => {
  resetPhone({ versionCode: 162 });
  published = [release(62)];
  vi.useFakeTimers({ now: new Date('2026-06-15T10:00:00Z') });
  // Como GitHub: la última publicada, sin contar borradores ni versiones de prueba.
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => published.at(-1) })));
  return () => { vi.useRealTimers(); vi.unstubAllGlobals(); };
});
const minutes = (n) => vi.advanceTimersByTime(n * 60000);

describe('versiones nuevas', () => {
  it('ofrece la última, con la app del móvil y no la del reloj', async () => {
    published.push(release(64));
    expect(await checkForUpdate()).toMatchObject({ available: true, latest: { versionCode: 164, url: 'movil-64', notes: 'Cambio' } });
  });
  it('una sin la firma de Iron Log no se ofrece', async () => {
    published.push(release(65, { body: 'sin firma' }));
    expect(await checkForUpdate()).toMatchObject({ available: false, latest: null });
  });
  it('si ya está al día, vuelve a mirar a los 10 minutos', async () => {
    expect((await checkForUpdate()).available).toBe(false);
    published.push(release(63));
    minutes(5);
    expect((await checkForUpdate()).available).toBe(false);
    minutes(6);
    expect((await checkForUpdate()).available).toBe(true);
  });
  it('si salen varias seguidas, ofrece la última y no la que vio antes', async () => {
    published.push(release(63));
    expect((await checkForUpdate()).latest.versionCode).toBe(163);
    published.push(release(64), release(65));
    minutes(5);
    await checkForUpdate();
    expect(fetch).toHaveBeenCalledTimes(1); // recién mirado: no pregunta otra vez
    minutes(6);
    expect((await checkForUpdate()).latest.versionCode).toBe(165);
  });
  it('al pulsar Actualizar instala la última que haya en ese momento', async () => {
    published.push(release(63));
    const { latest } = await checkForUpdate();
    published.push(release(64));
    await installUpdate(latest);
    expect(phone.installed).toEqual(['movil-64']);
  });
  it('si en ese momento no puede mirar, instala la que ya conocía', async () => {
    published.push(release(63));
    const { latest } = await checkForUpdate();
    fetch.mockRejectedValue(new Error('sin red'));
    await installUpdate(latest);
    expect(phone.installed).toEqual(['movil-63']);
  });
  it('pide solo la última, no la lista entera', async () => {
    await checkForUpdate();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toMatch(/\/releases\/latest$/);
  });
  it('si GitHub no contesta, a los 10 segundos lo dice en vez de seguir buscando', async () => {
    fetch.mockImplementation(() => new Promise(() => {}));
    const said = checkForUpdate({ force: true }).catch(err => err.message);
    await vi.advanceTimersByTimeAsync(10000);
    expect(await Promise.race([said, Promise.resolve().then(() => 'sigue buscando')])).toMatch(/tarda/);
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
