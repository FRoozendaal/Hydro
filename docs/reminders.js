// Herinneringen via Web Push. Een webapp kan op de iPhone zelf niets inplannen als hij dicht is,
// dus geeft de app de tijden door aan de meldingsdienst in server/. Drankjes en hoeveelheden gaan niet mee.
import * as L from './logic.js';

// Webadres van de Cloudflare Worker, zonder schuine streep aan het eind. Leeg: herinneringen zijn niet te zien in de app.
// Zet hetzelfde adres in index.html bij connect-src, anders blokkeert de browser het.
const SERVER = 'https://hydro-reminders.frankapps.workers.dev';
const KEY = 'hydro-meldingen'; // { id, jwk }; hoort bij dit toestel en zit daarom niet in de back-up

export const available = SERVER !== '';
export const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const blocked = () => supported() && Notification.permission === 'denied';
export const isOn = () => settings() !== null && supported() && Notification.permission === 'granted';

function settings() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function subscription(jwk) {
  const reg = await navigator.serviceWorker.ready;
  return (await reg.pushManager.getSubscription())
    ?? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array([4, ...b64(jwk.x), ...b64(jwk.y)]) });
}

async function send(data, { id, jwk }, proof = false) {
  const now = new Date(), day = L.dayKey(now), goal = L.goalOn(data, day);
  const stand = { day, total: L.totals(data).get(day) ?? 0, goal, plan: L.reminderPlan(goal) };
  await (await caches.open('stand')).put('stand', new Response(JSON.stringify(stand)));
  const { endpoint } = await subscription(jwk);
  const times = L.reminderTimes(data, now);
  if (proof) times.unshift(now.getTime() + 5000);
  const res = await fetch(`${SERVER}/${id}`, { method: 'PUT', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint, jwk, times }) });
  if (!res.ok) throw new Error(`meldingsdienst: ${res.status}`);
}

// Een voor een versturen, met steeds de nieuwste gegevens, zodat een oudere stand nooit een nieuwere overschrijft.
let running = null, waiting = null;
export function sync(data) {
  if (!available || !isOn()) return;
  waiting = data;
  running ??= (async () => {
    while (waiting) {
      const next = waiting, s = settings();
      waiting = null;
      if (s) await send(next, s).catch(() => {}); // zonder internet: opnieuw zodra de app weer opent of online is
    }
    running = null;
  })();
}

export async function turnOn(data) {
  if (await Notification.requestPermission() !== 'granted') return false;
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const s = { id: crypto.randomUUID(), jwk: { kty, crv, x, y, d } };
  const reg = await navigator.serviceWorker.ready;
  await (await reg.pushManager.getSubscription())?.unsubscribe(); // een oud abonnement hoort bij een oude sleutel
  await send(data, s, true);
  localStorage.setItem(KEY, JSON.stringify(s));
  return true;
}

export async function turnOff() {
  const s = settings();
  localStorage.removeItem(KEY);
  waiting = null;
  await running;
  const reg = await navigator.serviceWorker.ready;
  await (await reg.pushManager.getSubscription())?.unsubscribe(); // hierna komt er niets meer aan, ook als de dienst onbereikbaar is
  if (s) await fetch(`${SERVER}/${s.id}`, { method: 'DELETE' }).catch(() => {});
  return true;
}
