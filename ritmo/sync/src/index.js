/* Ritmo sync service. One Durable Object per sync code (addressed by a hash of the code) holds up to eight
   encrypted blobs, one per profile. The blobs are AES-GCM ciphertext made on the user's device; this service
   never receives the sync code or the key, so it cannot read heart data, names or dates. */
import { DurableObject } from 'cloudflare:workers';
import { handle, MAX_SLOTS } from './handler.js';

export class Channel extends DurableObject {
  async list() { return ((await this.ctx.storage.get('index')) || []); }
  async read(slot) { return (await this.ctx.storage.get('blob:' + slot)) || null; }
  async write(slot, bytes, now) {
    const index = (await this.list()).filter((s) => s.slot !== slot);
    if (index.length >= MAX_SLOTS) return 0;
    index.push({ slot, updated: now, size: bytes.length });
    await this.ctx.storage.put({ ['blob:' + slot]: bytes, index });
    return now;
  }
  async clear() { await this.ctx.storage.deleteAll(); }
}

export default { fetch: (req, env) => handle(req, env).catch(() => new Response(JSON.stringify({ error: 'bad request' }), { status: 400, headers: { 'Content-Type': 'application/json' } })) };
