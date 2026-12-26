/* Request handling, kept free of Cloudflare imports so it can be tested in Node. */
export const MAX_BYTES = 1500000; // one profile's encrypted history; a Durable Object value holds up to 2 MB
export const MAX_SLOTS = 8;       // profiles per sync code
export const okId = (s) => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
export const okSlot = (s) => typeof s === 'string' && /^[0-9a-f]{16}$/.test(s);

export async function handle(req, env) {
  const origin = req.headers.get('Origin') || '', allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim());
  const cors = { 'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0], 'Access-Control-Allow-Methods': 'GET,PUT,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
  const json = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors) });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (origin && !allowed.includes(origin)) return json({ error: 'origin not allowed' }, 403);
  const url = new URL(req.url), parts = url.pathname.split('/').filter(Boolean);
  if (req.method === 'GET' && parts.length === 0) return json({ service: 'ritmo-sync', ok: true });
  if (parts[0] !== 'c' || parts.length < 2 || parts.length > 3) return json({ error: 'not found' }, 404);
  if (!okId(parts[1])) return json({ error: 'bad channel id' }, 400);
  const ch = env.CHANNEL.get(env.CHANNEL.idFromName(parts[1]));
  if (parts.length === 2) {
    if (req.method === 'GET') return json({ slots: await ch.list() });
    if (req.method === 'DELETE') { await ch.clear(); return json({ cleared: true }); }
    return json({ error: 'method not allowed' }, 405);
  }
  if (!okSlot(parts[2])) return json({ error: 'bad slot' }, 400);
  if (req.method === 'GET') {
    const data = await ch.read(parts[2]);
    return data ? new Response(data, { headers: Object.assign({ 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' }, cors) }) : json({ error: 'empty' }, 404);
  }
  if (req.method === 'PUT') {
    if (+req.headers.get('Content-Length') > MAX_BYTES) return json({ error: 'too large' }, 413);
    const body = new Uint8Array(await req.arrayBuffer());
    if (!body.length) return json({ error: 'empty body' }, 400);
    if (body.length > MAX_BYTES) return json({ error: 'too large' }, 413);
    const updated = await ch.write(parts[2], body, Date.now());
    return updated ? json({ updated }) : json({ error: 'too many profiles on this sync code' }, 409);
  }
  return json({ error: 'method not allowed' }, 405);
}
