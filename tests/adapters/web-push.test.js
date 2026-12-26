import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, resetDb } from '../fakes/supabase';
import { VAPID_PUBLIC_KEY as SERVER_KEY } from '../../supabase/functions/rest-push/index.ts';
import { VAPID_PUBLIC_KEY, cancelRestPush, enablePush, pushStatus, scheduleRestPush } from '../../src/adapters/webPush';

vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));

const sub = (id) => ({
  endpoint: `https://web.push.apple.com/${id}`,
  unsubscribe: vi.fn(async () => { subscribed = null; }),
  toJSON: () => ({ endpoint: `https://web.push.apple.com/${id}`, keys: { p256dh: 'p', auth: 'a' } }),
});
let subscribed;
const phone = ({ installed, permission = 'default', old = null }) => {
  subscribed = old;
  vi.stubGlobal('navigator', {
    userAgent: 'iPhone', standalone: installed,
    serviceWorker: { ready: Promise.resolve({ pushManager: { getSubscription: async () => subscribed, subscribe: vi.fn(async () => (subscribed ??= sub('nueva'))) } }) },
  });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', { permission, requestPermission: async () => (Notification.permission = 'granted') });
};

beforeEach(() => { resetDb({ push_subscriptions: [], rest_pushes: [] }); localStorage.clear(); });
afterEach(() => vi.unstubAllGlobals());

describe('aviso del descanso en iPhone', () => {
  it('sin añadir la web a la pantalla de inicio, primero se pide eso', () => {
    phone({ installed: false });
    expect(pushStatus()).toBe('needs-install');
  });

  it('al activarlo se guarda este móvil; cada descanso apunta su final y saltarlo lo borra', async () => {
    phone({ installed: true });
    expect(pushStatus()).toBe('off');
    await enablePush();
    expect(pushStatus()).toBe('on');
    expect(db.tables.push_subscriptions).toMatchObject([{ endpoint: 'https://web.push.apple.com/nueva', p256dh: 'p', auth: 'a' }]);
    await scheduleRestPush(Date.parse('2026-06-10T10:00:00Z'), 'Descanso terminado', 'Serie 2');
    expect(db.tables.rest_pushes).toMatchObject([{ end_at: '2026-06-10T10:00:00.000Z', body: 'Serie 2', sent: false }]);
    await cancelRestPush();
    expect(db.tables.rest_pushes).toEqual([]);
  });

  it('una suscripción de antes, hecha con otra clave, se cambia: con ella no llegaría nada', async () => {
    const old = sub('vieja');
    phone({ installed: true, old });
    await enablePush();
    expect(old.unsubscribe).toHaveBeenCalled();
    expect(db.tables.push_subscriptions).toMatchObject([{ endpoint: 'https://web.push.apple.com/nueva' }]);
  });

  it('la app y el servidor usan la misma clave', () => expect(VAPID_PUBLIC_KEY).toBe(SERVER_KEY));
});
