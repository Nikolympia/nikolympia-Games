/**
 * Verifies a Firebase Auth ID token (RS256 JWT signed by Google) without any secret:
 * checks the signature against Google's published keys, the project, issuer, expiry and subject.
 * Returns the user's uid, or null.
 */
const PROJECT = 'nikolympia-games';
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let jwksCache = { at: 0, keys: null };

const dec = new TextDecoder();
const b64uBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

async function googleKeys(fetchKeys) {
  if (fetchKeys) return fetchKeys();
  if (jwksCache.keys && Date.now() - jwksCache.at < 3600_000) return jwksCache.keys;
  const res = await fetch(JWKS_URL);
  if (!res.ok) throw new Error('jwks ' + res.status);
  jwksCache = { at: Date.now(), keys: (await res.json()).keys || [] };
  return jwksCache.keys;
}

export async function verifyFirebaseIdToken(token, opts = {}) {
  try {
    if (typeof token !== 'string' || token.length > 4096) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const header = JSON.parse(dec.decode(b64uBytes(parts[0])));
    const p = JSON.parse(dec.decode(b64uBytes(parts[1])));
    if (header.alg !== 'RS256' || !header.kid) return null;
    const project = opts.project || PROJECT, now = Math.floor((opts.now || Date.now()) / 1000);
    if (p.aud !== project || p.iss !== 'https://securetoken.google.com/' + project) return null;
    if (typeof p.sub !== 'string' || !p.sub || p.sub.length > 128) return null;
    if (!(p.exp > now) || !(p.iat <= now + 300) || !(p.auth_time <= now + 300)) return null;
    const jwk = (await googleKeys(opts.fetchKeys)).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64uBytes(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
    return ok ? p.sub : null;
  } catch {
    return null;
  }
}
