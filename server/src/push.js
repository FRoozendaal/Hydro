// Controle van de invoer en het versturen van een lege Web Push (VAPID, RFC 8292).
const DAY = 86400000;
const enc = (x) => btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const text = (o) => enc(new TextEncoder().encode(JSON.stringify(o)));
const importKey = (jwk) => crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);

// Geeft schone invoer terug, of null als er iets niet klopt.
export async function parsePlan(raw, now) {
  try {
    const url = new URL(raw.endpoint);
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.push.apple.com') || raw.endpoint.length > 1000) return null;
    if (!Array.isArray(raw.times) || raw.times.length > 400 || !raw.times.every((t) => Number.isInteger(t) && t < now + 31 * DAY)) return null;
    const { x, y, d } = raw.jwk, jwk = { kty: 'EC', crv: 'P-256', x, y, d };
    await importKey(jwk);
    return { endpoint: url.href, jwk, times: raw.times.filter((t) => t > now - 60000).sort((a, b) => a - b) };
  } catch { return null; }
}

export async function sendPush({ endpoint, jwk }, now) {
  const head = `${text({ typ: 'JWT', alg: 'ES256' })}.${text({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: 'https://froozendaal.github.io/Hydro/' })}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await importKey(jwk), new TextEncoder().encode(head));
  const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const key = enc(new Uint8Array([4, ...bytes(jwk.x), ...bytes(jwk.y)]));
  const res = await fetch(endpoint, { method: 'POST', headers: { authorization: `vapid t=${head}.${enc(sig)}, k=${key}`, ttl: '1800', urgency: 'high' } });
  await res.body?.cancel();
  return res.status;
}
