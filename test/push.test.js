import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePlan, sendPush } from '../server/src/push.js';

const now = Date.UTC(2026, 11, 13, 10);
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
const plan = { endpoint: 'https://web.push.apple.com/abc', jwk, times: [now + 2000, now + 1000, now - 90000] };

test('plan wordt gesorteerd en oude tijden vervallen', async () => {
  assert.deepEqual((await parsePlan(plan, now)).times, [now + 1000, now + 2000]);
});
test('ongeldige plannen worden geweigerd', async () => {
  for (const bad of [null, {}, { ...plan, endpoint: 'https://voorbeeld.nl/x' }, { ...plan, endpoint: 'https://evil.nl/.push.apple.com' },
    { ...plan, endpoint: 'http://web.push.apple.com/x' }, { ...plan, times: ['1'] }, { ...plan, times: Array(401).fill(now) },
    { ...plan, jwk: { ...jwk, x: 'AAAA' } }]) assert.equal(await parsePlan(bad, now), null);
});
test('push is leeg en geldig ondertekend', async (t) => {
  let call;
  t.mock.method(globalThis, 'fetch', async (url, init) => { call = { url, init }; return new Response(null, { status: 201 }); });
  assert.equal(await sendPush(plan, now), 201);
  assert.equal(call.init.body, undefined);
  const [, jwt, k] = call.init.headers.authorization.match(/^vapid t=(\S+), k=(\S+)$/), [h, p, s] = jwt.split('.');
  const pub = await crypto.subtle.importKey('raw', Buffer.from(k, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, Buffer.from(s, 'base64url'), Buffer.from(`${h}.${p}`)));
  const claims = JSON.parse(Buffer.from(p, 'base64url'));
  assert.equal(claims.aud, 'https://web.push.apple.com');
  assert.ok(claims.exp - now / 1000 <= 86400);
});
test('de app mag verbinden met de ingestelde meldingsdienst', () => {
  const read = (f) => readFileSync(new URL(`../docs/${f}`, import.meta.url), 'utf8');
  const server = read('reminders.js').match(/const SERVER = '(.*)'/)[1];
  if (server) assert.match(read('index.html'), new RegExp(`connect-src [^;"]*${server.replace(/[.]/g, '\\.')}(?=[ ;"])`));
});
