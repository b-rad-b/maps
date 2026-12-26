/* Daymoon push service. One Durable Object per device holds that device's push subscription, its own VAPID
   key pair and a list of scheduled notifications (time, title, body). An alarm fires at the next due time.
   It stores no name, location or health data: only what the app sends, which is message text and times. */
import { DurableObject } from 'cloudflare:workers';
import { generateVapidKeys, sendPush } from './webpush.js';

import { validSub, cleanItems, okId, LATE_MS } from './rules.js';

export class Device extends DurableObject {
  async keys() { let k = await this.ctx.storage.get('vapid'); if (!k) { k = await generateVapidKeys(); await this.ctx.storage.put('vapid', k); } return k; }
  async publicKey() { return (await this.keys()).publicKey; }
  async sync(sub, items) {
    await this.ctx.storage.put('sub', sub); const list = cleanItems(items, Date.now()); await this.ctx.storage.put('items', list);
    await this.arm(list); return list.length;
  }
  async clear() { await this.ctx.storage.deleteAll(); await this.ctx.storage.deleteAlarm(); }
  async test() { return this.deliver({ title: 'Daymoon', body: 'Notifications are working.', tag: 'test' }); }
  async arm(list) { if (list.length) await this.ctx.storage.setAlarm(Math.max(list[0].t, Date.now() + 1000)); else await this.ctx.storage.deleteAlarm(); }
  async deliver(item) {
    const sub = await this.ctx.storage.get('sub'); if (!sub) return 0;
    let status = 0; // 0 = the push service could not be reached
    try { status = await sendPush(sub, { title: item.title, body: item.body, tag: item.tag }, await this.keys(), this.env.CONTACT || 'https://maps.pensadorsolutions.com'); } catch (e) { status = 0; }
    if (status === 404 || status === 410) await this.clear(); // the phone unsubscribed
    return status;
  }
  async alarm() {
    const now = Date.now(), items = (await this.ctx.storage.get('items')) || [];
    const due = items.filter((i) => i.t <= now + 5000), rest = items.filter((i) => i.t > now + 5000);
    await this.ctx.storage.put('items', rest);
    for (const i of due) if (i.t > now - LATE_MS) { const s = await this.deliver(i); if (s === 404 || s === 410) return; }
    await this.arm(rest);
  }
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '', allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim());
    const cors = { 'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0], 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
    const json = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: Object.assign({ 'Content-Type': 'application/json' }, cors) });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (origin && !allowed.includes(origin)) return json({ error: 'origin not allowed' }, 403);
    const url = new URL(req.url);
    try {
      if (req.method === 'GET' && url.pathname === '/') return json({ service: 'daymoon-push', ok: true });
      const body = req.method === 'POST' ? await req.json() : {}, d = req.method === 'GET' ? url.searchParams.get('d') : body.d;
      if (!okId(d)) return json({ error: 'bad device id' }, 400);
      const dev = env.DEVICE.get(env.DEVICE.idFromName(d));
      if (req.method === 'GET' && url.pathname === '/key') return json({ key: await dev.publicKey() });
      if (req.method === 'POST' && url.pathname === '/sync') { if (!validSub(body.sub)) return json({ error: 'bad subscription' }, 400); return json({ scheduled: await dev.sync(body.sub, body.items) }); }
      if (req.method === 'POST' && url.pathname === '/test') return json({ status: await dev.test() });
      if (req.method === 'POST' && url.pathname === '/clear') { await dev.clear(); return json({ cleared: true }); }
      return json({ error: 'not found' }, 404);
    } catch (e) { return json({ error: 'bad request' }, 400); }
  }
};
