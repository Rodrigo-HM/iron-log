// Iron Log · aviso de fin de descanso por Web Push (iPhone y navegadores).
//
// La app web guarda en la tabla rest_pushes cuándo acaba el descanso. Cada
// 2 s, pg_cron ejecuta dispatch_rest_pushes() (ver supabase/rest_push.sql),
// que coge los avisos que vencen, los marca como enviados y llama a esta
// función con los datos y las suscripciones del usuario. Esta función solo
// cifra y entrega las notificaciones: no lee la base de datos.
//
// Sin dependencias: Web Push (RFC 8291, aes128gcm) y VAPID (RFC 8292) con
// WebCrypto, para pegarla tal cual en el editor de Supabase.
//
// Secretos de la función (Edge Functions → Secrets):
//   PUSH_SECRET        el mismo valor que el secreto "rest_push_secret" de Vault
//   VAPID_PRIVATE_KEY  clave privada (base64url, 32 bytes)
// La verificación de JWT de la función va desactivada: la protege PUSH_SECRET.

/** Clave pública (base64url, 65 bytes). La misma que en src/adapters/webPush.js. */
export const VAPID_PUBLIC_KEY = 'BFtdnvhsb2j7dul5i9VDncci5ZE09X_ERViYOf5FHl4gATG-tVQGXfUiNSb6Lzqh9R1jfDZqFtpLFRO1oJTKxU0';

const enc = new TextEncoder();
type Bytes = Uint8Array<ArrayBuffer>;

export function b64uDecode(s: string): Bytes {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function b64uEncode(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function concat(...parts: Bytes[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

async function hmac(key: Bytes, data: Bytes): Promise<Bytes> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

// HKDF de un solo bloque (longitudes ≤ 32), como en RFC 8291.
async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, len: number): Promise<Bytes> {
  const prk = await hmac(salt, ikm);
  const okm = await hmac(prk, concat(info, new Uint8Array([1])));
  return okm.slice(0, len);
}

/** Cifra el contenido para una suscripción (aes128gcm, un solo registro). */
export async function encryptPayload(
  payload: Bytes, p256dh: string, authSecret: string,
  opts: { salt?: Bytes; serverKeys?: CryptoKeyPair } = {},
): Promise<Bytes> {
  const uaPublic = b64uDecode(p256dh);
  const auth = b64uDecode(authSecret);
  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const as = opts.serverKeys ?? await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));

  const keyInfo = concat(enc.encode('WebPush: info\0'), uaPublic, asPublic);
  const ikm = await hkdf(auth, ecdh, keyInfo, 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const plain = concat(payload, new Uint8Array([2])); // 0x02 = último registro
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plain));

  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

const vapidKeyCache = new Map<string, Promise<CryptoKey>>();

function vapidKey(publicKey: string, privateKey: string): Promise<CryptoKey> {
  const id = publicKey + privateKey;
  if (!vapidKeyCache.has(id)) {
    const pub = b64uDecode(publicKey);
    const jwk = {
      kty: 'EC', crv: 'P-256', ext: true,
      d: privateKey,
      x: b64uEncode(pub.slice(1, 33)),
      y: b64uEncode(pub.slice(33, 65)),
    };
    vapidKeyCache.set(id, crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']));
  }
  return vapidKeyCache.get(id)!;
}

/** Cabecera Authorization de VAPID para el servicio push del endpoint. */
export async function vapidAuth(endpoint: string, vapid: { publicKey: string; privateKey: string; subject: string }, now = Date.now()): Promise<string> {
  const header = b64uEncode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64uEncode(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + 12 * 3600,
    sub: vapid.subject,
  })));
  const unsigned = `${header}.${claims}`;
  const key = await vapidKey(vapid.publicKey, vapid.privateKey);
  // WebCrypto devuelve la firma en formato r||s (64 bytes), el que pide JWS.
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(unsigned));
  return `vapid t=${unsigned}.${b64uEncode(sig)}, k=${vapid.publicKey}`;
}

type Push = { endpoint: string; p256dh: string; auth: string; title?: string; body?: string; end_at?: string };

export async function sendPush(p: Push, vapid: { publicKey: string; privateKey: string; subject: string }, fetchFn = fetch) {
  const payload = enc.encode(JSON.stringify({
    type: 'rest-end',
    title: p.title || 'Descanso terminado',
    body: p.body || '¡A por la siguiente serie!',
    endAt: p.end_at ? Date.parse(p.end_at) : null,
  }));
  const body = await encryptPayload(payload, p.p256dh, p.auth);
  const res = await fetchFn(p.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      TTL: '60',
      Urgency: 'high',
      Topic: 'rest-timer',
      Authorization: await vapidAuth(p.endpoint, vapid),
    },
    body,
  });
  return { endpoint: p.endpoint, status: res.status };
}

export async function handler(req: Request, env: (k: string) => string | undefined): Promise<Response> {
  if (req.method !== 'POST') return new Response('Método no permitido', { status: 405 });
  const secret = env('PUSH_SECRET');
  if (!secret || req.headers.get('x-push-secret') !== secret) return new Response('No autorizado', { status: 401 });
  const vapid = {
    publicKey: env('VAPID_PUBLIC_KEY') ?? VAPID_PUBLIC_KEY,
    privateKey: env('VAPID_PRIVATE_KEY') ?? '',
    subject: env('VAPID_SUBJECT') ?? 'https://github.com/Rodrigo-HM/iron-log',
  };
  if (!vapid.privateKey) return new Response('Falta VAPID_PRIVATE_KEY', { status: 500 });

  let pushes: Push[] = [];
  try {
    const data = await req.json();
    pushes = Array.isArray(data?.pushes) ? data.pushes : [];
  } catch {
    return new Response('JSON no válido', { status: 400 });
  }
  const results = await Promise.all(pushes.slice(0, 50).map(p =>
    sendPush(p, vapid).catch(err => ({ endpoint: p.endpoint, status: 0, error: String(err?.message ?? err) }))));
  // 404/410 = suscripción caducada: la base de datos la borra al leer la respuesta.
  return Response.json({ results });
}

// En Supabase (Deno) se sirve; en Node solo se importa para las pruebas.
declare const Deno: any;
if (typeof Deno !== 'undefined') {
  Deno.serve((req: Request) => handler(req, k => Deno.env.get(k)));
}
