import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { UpdateBanner } from '../../src/components/UpdateBanner';
import { AppUpdate } from '../../src/components/settings/AppUpdate';
import { resetPhone } from '../fakes/capacitor';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));

const NEWER = { tag_name: 'apk-65', body: 'Cambio\n\nfirma: ironlog', assets: [{ name: 'iron-log-65.apk', browser_download_url: 'movil-65' }] };
const HANGS = () => new Promise(() => {});
const answers = async () => ({ ok: true, json: async () => NEWER });
const wait = (seconds) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
const banner = () => screen.queryByText('Nueva versión de Iron Log disponible');

beforeEach(() => {
  resetPhone(); // compilación 164
  vi.useFakeTimers({ now: new Date('2026-06-15T10:00:00Z') });
  vi.stubGlobal('fetch', vi.fn(answers));
  return () => { vi.useRealTimers(); vi.unstubAllGlobals(); };
});

describe('el aviso de versión nueva en Inicio', () => {
  it('sale al abrir', async () => {
    render(<UpdateBanner />);
    await wait(1);
    expect(banner()).toBeTruthy();
  });
  it('si GitHub no contesta a la primera, vuelve a probar solo, sin cerrar la app', async () => {
    fetch.mockImplementationOnce(HANGS);
    render(<UpdateBanner />);
    await wait(5);
    expect(banner()).toBeNull();
    await wait(60);
    expect(banner()).toBeTruthy();
  });
  it('sin red no se pone a preguntar sin parar', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<UpdateBanner />);
    await wait(3600);
    expect(fetch.mock.calls.length).toBeLessThan(10);
  });
});

describe('la versión en Ajustes', () => {
  it('dice cuál tienes aunque GitHub no conteste', async () => {
    fetch.mockImplementation(HANGS);
    render(<AppUpdate showToast={() => {}} />);
    await wait(1);
    expect(screen.getByRole('button', { name: /Versión/ }).textContent).toMatch(/1\.0\.164/);
  });
  it('y si hay una nueva, lo dice', async () => {
    render(<AppUpdate showToast={() => {}} />);
    await wait(1);
    expect(screen.getByRole('button', { name: /Versión/ }).textContent).toMatch(/Hay una nueva/);
  });
});
