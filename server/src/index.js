// Meldingsdienst van Hydro: bewaart per toestel de komende tijden en stuurt op die tijden een lege push.
import { DurableObject } from 'cloudflare:workers';
import { parsePlan, sendPush } from './push.js';

const ORIGIN = 'https://froozendaal.github.io';
const CORS = { 'access-control-allow-origin': ORIGIN, 'access-control-allow-methods': 'PUT, DELETE', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
const reply = (status) => new Response(null, { status, headers: CORS });

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return reply(204);
    // Het id is een willekeurige UUID die alleen het toestel kent.
    const id = new URL(req.url).pathname.match(/^\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/)?.[1];
    if (!id) return reply(404);
    const phone = env.PHONE.get(env.PHONE.idFromName(id));
    if (req.method === 'DELETE') { await phone.clear(); return reply(204); }
    if (req.method !== 'PUT') return reply(405);
    if (Number(req.headers.get('content-length') ?? Infinity) > 20000) return reply(413);
    const plan = await parsePlan(await req.json().catch(() => null), Date.now());
    if (!plan) return reply(400);
    await phone.set(plan);
    return reply(204);
  },
};

export class Phone extends DurableObject {
  async set(plan) {
    await this.ctx.storage.put('plan', plan);
    await this.next(plan);
  }
  async clear() {
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
  async next(plan) {
    if (plan.times.length) await this.ctx.storage.setAlarm(plan.times[0]);
    else await this.clear(); // app twee weken niet geopend: stoppen en alles wissen
  }
  async alarm(info) {
    const plan = await this.ctx.storage.get('plan');
    if (!plan) return;
    const now = Date.now(), due = plan.times.filter((t) => t <= now);
    if (due.length && now - due.at(-1) < 30 * 60000) { // te laat is erger dan niet
      const status = await sendPush(plan, now).catch(() => 503);
      if (status === 404 || status === 410) return this.clear(); // toestemming ingetrokken of app verwijderd
      // Cloudflare probeert het na een fout zelf opnieuw, maar niet eindeloos. Daarna door naar het volgende moment.
      if ((status === 429 || status >= 500) && (info?.retryCount ?? 0) < 4) throw new Error(`push: ${status}`);
      if (status >= 400) console.error(`push geweigerd: ${status}`);
    }
    // Tijdens het versturen kan de app een nieuw plan hebben gestuurd.
    const latest = await this.ctx.storage.get('plan');
    if (!latest) return;
    const rest = { ...latest, times: latest.times.filter((t) => t > now) };
    await this.ctx.storage.put('plan', rest);
    await this.next(rest);
  }
}
