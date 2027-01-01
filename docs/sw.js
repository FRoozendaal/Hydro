// Verhoog VERSION bij elke wijziging in docs/, anders blijft een geïnstalleerde app de oude bestanden tonen.
const VERSION = 'hydro-10';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'logic.js', 'reminders.js', 'nunito.woff2', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('hydro-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit ?? fetch(e.request)));
});

// Een push heeft geen inhoud: de tekst komt uit de stand die reminders.js op het toestel bewaart.
// Elke push moet een melding tonen, anders trekt iOS de toestemming in. Vandaar de vaste tekst als het lezen mislukt.
async function reminderText() {
  const hit = await (await caches.open('stand')).match('stand');
  const s = await hit.json(), now = new Date(), nl = (n) => n.toLocaleString('nl-NL');
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const total = s.day === day ? s.total : 0;
  const min = now.getHours() * 60 + now.getMinutes();
  const due = s.plan.reduce((a, p) => (p.min <= min + 5 ? p.due : a), 0), short = due - total;
  const status = `${nl(total)} van ${nl(s.goal)} ml gedronken`;
  if (short <= 0) return ['Je ligt op schema', `${status}.`];
  // Nooit meer dan een halve liter in een keer aanraden, ook niet als je ver achterloopt.
  if (short > 500) return ['Drink ongeveer 500 ml', `${status}, je loopt wat achter.`];
  return [`Drink ongeveer ${nl(Math.ceil(short / 50) * 50)} ml`, `${status}, daarna lig je op schema.`];
}
// iOS zet zelf "from Hydro" tussen titel en tekst; dat is niet weg te halen. Daarom staat het belangrijkste in de titel.
self.addEventListener('push', (e) => {
  e.waitUntil(reminderText().catch(() => ['Tijd om te drinken', 'Neem een glas en houd je dagdoel bij.'])
    .then(([title, body]) => self.registration.showNotification(title, { body, tag: 'drinken', icon: 'icons/icon-192.png', lang: 'nl' })));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => (list[0] ? list[0].focus() : self.clients.openWindow('./'))));
});
