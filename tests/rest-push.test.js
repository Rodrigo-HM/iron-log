// El aviso del descanso que manda el servidor (iPhone y web): se cifra como lo
// descifra un navegador y solo se atiende a la base de datos.
import { createDecipheriv, createECDH, createHmac, createPublicKey, verify, webcrypto } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VAPID_PUBLIC_KEY, handler } from '../supabase/functions/rest-push/index.ts';

const bytes = (s) => Buffer.from(s, 'base64url');
const hmac = (key, ...parts) => createHmac('sha256', key).update(Buffer.concat(parts.map(p => Buffer.from(p)))).digest();

/** Un navegador inventado: sus claves y cómo lee lo que le llega (RFC 8291). */
function browser() {
  const ecdh = createECDH('prime256v1');
  const p256dh = ecdh.generateKeys();
  const auth = Buffer.from(webcrypto.getRandomValues(new Uint8Array(16)));
  return {
    sub: { endpoint: 'https://web.push.apple.com/abc', p256dh: p256dh.toString('base64url'), auth: auth.toString('base64url') },
    read(body) {
      const b = Buffer.from(body), salt = b.subarray(0, 16), server = b.subarray(21, 86), box = b.subarray(86);
      const ikm = hmac(hmac(auth, ecdh.computeSecret(server)), 'WebPush: info\0', p256dh, server, [1]);
      const prk = hmac(salt, ikm);
      const open = createDecipheriv('aes-128-gcm', hmac(prk, 'Content-Encoding: aes128gcm\0', [1]).subarray(0, 16), hmac(prk, 'Content-Encoding: nonce\0', [1]).subarray(0, 12));
      open.setAuthTag(box.subarray(-16));
      const plain = Buffer.concat([open.update(box.subarray(0, -16)), open.final()]);
      return JSON.parse(plain.subarray(0, -1).toString()); // el último byte marca el final
    },
  };
}

const keys = () => {
  const ecdh = createECDH('prime256v1');
  const publicKey = ecdh.generateKeys().toString('base64url');
  const d = ecdh.getPrivateKey(); // sin los ceros de delante: a veces llega con menos de 32 bytes
  const privateKey = Buffer.concat([Buffer.alloc(32 - d.length), d]).toString('base64url');
  return { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, PUSH_SECRET: 's3creto' };
};
const call = (env, pushes, secret = env.PUSH_SECRET) => handler(
  new Request('https://x/', { method: 'POST', headers: { 'x-push-secret': secret }, body: JSON.stringify({ pushes }) }), k => env[k]);

afterEach(() => vi.unstubAllGlobals());

describe('aviso del descanso desde el servidor', () => {
  it('llega cifrado y firmado, y el navegador lo lee', async () => {
    const env = keys(), phone = browser(), send = vi.fn(async () => ({ status: 201 }));
    vi.stubGlobal('fetch', send);
    const res = await call(env, [{ ...phone.sub, title: 'Descanso terminado', body: 'Serie 2 de 3', end_at: '2026-06-10T10:00:00Z' }]);
    expect(await res.json()).toEqual({ results: [{ endpoint: phone.sub.endpoint, status: 201 }] });

    const [url, { headers, body }] = send.mock.lastCall;
    expect(url).toBe(phone.sub.endpoint);
    expect(phone.read(body)).toEqual({ type: 'rest-end', title: 'Descanso terminado', body: 'Serie 2 de 3', endAt: Date.parse('2026-06-10T10:00:00Z') });

    const [, jwt, k] = /^vapid t=(.+), k=(.+)$/.exec(headers.Authorization);
    const [head, claims, sig] = jwt.split('.');
    const pub = bytes(k);
    const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } });
    expect(k).toBe(env.VAPID_PUBLIC_KEY);
    expect(verify('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' }, bytes(sig))).toBe(true);
    const { aud, sub, exp } = JSON.parse(bytes(claims));
    expect([aud, sub]).toEqual(['https://web.push.apple.com', expect.stringMatching(/^https:\/\//)]);
    expect(exp - Date.now() / 1000).toBeLessThan(24 * 3600); // Apple no admite más de un día
  });

  it('sin el secreto no manda nada', async () => {
    const send = vi.fn();
    vi.stubGlobal('fetch', send);
    expect((await call(keys(), [browser().sub], 'otro')).status).toBe(401);
    expect(send).not.toHaveBeenCalled();
  });

  it('un móvil que falla no para a los demás', async () => {
    const good = browser().sub, bad = { ...browser().sub, endpoint: 'https://web.push.apple.com/mal' };
    vi.stubGlobal('fetch', vi.fn(async (url) => { if (url === bad.endpoint) throw new Error('red'); return { status: 201 }; }));
    const { results } = await (await call(keys(), [bad, good])).json();
    expect(results.map(r => r.status)).toEqual([0, 201]);
  });

  it('la clave pública está puesta: solo hacen falta dos secretos', async () => {
    const { VAPID_PUBLIC_KEY: _, ...env } = keys();
    vi.stubGlobal('fetch', vi.fn(async () => ({ status: 201 })));
    expect(bytes(VAPID_PUBLIC_KEY)).toHaveLength(65);
    expect((await call(env, [])).status).toBe(200);
  });
});
