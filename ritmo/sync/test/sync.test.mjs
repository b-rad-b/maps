/* Run: node ritmo/sync/test/sync.test.mjs  (Node 20+). Exercises the real client against the real request handler,
   with an in-memory stand-in for the Durable Object. */
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { handle, MAX_BYTES, MAX_SLOTS, okId, okSlot } from '../src/handler.js';
const L = createRequire(import.meta.url)('../../link.js');

function fakeEnv() {
  const store = new Map();
  const obj = (name) => { if (!store.has(name)) store.set(name, { index: [], blobs: new Map() }); const s = store.get(name);
    return { list: async () => s.index, read: async (slot) => s.blobs.get(slot) || null, clear: async () => { s.index = []; s.blobs.clear(); },
      write: async (slot, bytes, now) => { const i = s.index.filter((x) => x.slot !== slot); if (i.length >= MAX_SLOTS) return 0; i.push({ slot, updated: now, size: bytes.length }); s.index = i; s.blobs.set(slot, bytes); return now; } }; };
  return { store, env: { ALLOWED_ORIGINS: 'https://maps.pensadorsolutions.com', CHANNEL: { idFromName: (n) => n, get: obj } } };
}
const viaHandler = (env, origin) => (url, init = {}) => handle(new Request(url, { ...init, headers: { ...(init.headers || {}), ...(origin ? { Origin: origin } : {}) }, duplex: 'half' }), env);
let n = 0; const ok = async (name, f) => { await f(); n++; console.log('ok  ' + name); };
const URL0 = 'https://sync.example';
const payload = { app: 'heart-coherence-trainer', version: 3, profile: 'Brad', keys: { 'coherence.maf.history.v1': JSON.stringify([{ date: '2026-12-22T13:00:00.000Z', dur: 1800, avg: 131 }]) } };

await ok('codes: 16 valid characters, forgiving input, bad codes rejected', async () => {
  const c = L.makeCode(); assert.match(c, /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/);
  assert.strictEqual(L.clean(c).length, 16);
  assert.strictEqual(L.clean('abcd-efgh-jkmn-pqrs'), 'ABCDEFGHJKMNPQRS');
  assert.strictEqual(L.clean('oooo iiii llll 0000'), '0000111111110000');
  assert.strictEqual(L.clean('ABCD-EFGH'), ''); assert.strictEqual(L.clean('UUUU-UUUU-UUUU-UUUU'), '');
  await assert.rejects(L.derive('nope'));
  assert.notStrictEqual(L.makeCode(), L.makeCode());
});

await ok('key derivation is stable, and matches Node crypto.pbkdf2', async () => {
  const { pbkdf2Sync } = await import('node:crypto');
  const a = await L.derive('ABCD-EFGH-JKMN-PQRS'), b = await L.derive('abcdefghjkmnpqrs');
  const ref = pbkdf2Sync('ABCDEFGHJKMNPQRS', 'ritmo-sync-v1', 200000, 64, 'sha256');
  assert.strictEqual(a.id, ref.subarray(0, 32).toString('hex')); assert.strictEqual(a.id, b.id);
  assert.ok(okId(a.id) && okSlot(await L.slotOf(a.id, 'Brad')));
  assert.strictEqual(await L.slotOf(a.id, ' brad '), await L.slotOf(a.id, 'Brad'));
  assert.notStrictEqual((await L.derive('ABCD-EFGH-JKMN-PQRT')).id, a.id);
});

await ok('round trip: push then pull returns the same history, and the server holds no plaintext', async () => {
  const { env, store } = fakeEnv(), f = viaHandler(env, 'https://maps.pensadorsolutions.com'), code = L.makeCode();
  const up = await L.push(URL0, code, payload, f); assert.ok(up.updated > 0);
  const got = await L.pull(URL0, code, 0, f);
  assert.strictEqual(got.found, 1); assert.deepStrictEqual(got.items[0].payload, payload);
  const raw = Buffer.from([...store.values()][0].blobs.values().next().value).toString('latin1');
  assert.ok(!raw.includes('Brad') && !raw.includes('coherence') && !raw.includes('2026'));
  assert.ok(![...store.keys()][0].includes(L.clean(code)));
  assert.strictEqual((await L.pull(URL0, code, got.newest, f)).items.length, 0); // nothing new
  await L.push(URL0, code, { ...payload, profile: 'Linda' }, f);
  assert.strictEqual((await L.pull(URL0, code, 0, f)).found, 2);
  await L.push(URL0, code, payload, f); assert.strictEqual((await L.pull(URL0, code, 0, f)).found, 2); // same profile overwrites
  // Two computers recording the same profile keep separate slots, and a repeat upload from one replaces only its own.
  const d1 = L.makeDevice(), d2 = L.makeDevice(); assert.ok(/^[0-9a-f]{16}$/.test(d1) && d1 !== d2);
  const pc = { ...payload, keys: { 'coherence.maf.history.v1': JSON.stringify([{ date: '2026-12-24T13:00:00.000Z', dur: 1200, avg: 129 }]) } };
  await L.push(URL0, code, payload, f, d1); await L.push(URL0, code, pc, f, d2); await L.push(URL0, code, payload, f, d1);
  const all = await L.pull(URL0, code, 0, f); assert.strictEqual(all.found, 4);
  assert.strictEqual(all.items.filter((i) => JSON.stringify(i.payload) === JSON.stringify(pc)).length, 1);
});

await ok('a different code sees nothing, and a wrong key cannot decrypt', async () => {
  const { env } = fakeEnv(), f = viaHandler(env), code = L.makeCode();
  await L.push(URL0, code, payload, f);
  assert.strictEqual((await L.pull(URL0, L.makeCode(), 0, f)).found, 0);
  const good = await L.derive(code), other = await L.derive(L.makeCode());
  const blob = await L.seal(good.key, payload);
  await assert.rejects(L.open(other.key, blob), /does not match/);
  blob[20] ^= 1; await assert.rejects(L.open(good.key, blob)); // tampering is detected
});

await ok('service rules: origin, ids, size, slot count, delete', async () => {
  const { env } = fakeEnv(), id = 'a'.repeat(64), slot = 'b'.repeat(16);
  const call = (path, init, origin) => viaHandler(env, origin)(URL0 + path, init);
  assert.strictEqual((await call('/', {}, 'https://evil.example')).status, 403);
  assert.strictEqual((await call('/')).status, 200);
  assert.strictEqual((await call('/c/xyz')).status, 400);
  assert.strictEqual((await call('/c/' + id + '/nope')).status, 400);
  assert.strictEqual((await call('/c/' + id + '/' + slot)).status, 404);
  assert.strictEqual((await call('/other')).status, 404);
  assert.strictEqual((await call('/c/' + id + '/' + slot, { method: 'PUT', body: new Uint8Array(0) })).status, 400);
  assert.strictEqual((await call('/c/' + id + '/' + slot, { method: 'PUT', body: new Uint8Array(MAX_BYTES + 1) })).status, 413);
  for (let i = 0; i < MAX_SLOTS; i++) assert.strictEqual((await call('/c/' + id + '/' + String(i).padStart(16, '0'), { method: 'PUT', body: new Uint8Array([1, 2, 3]) })).status, 200);
  assert.strictEqual((await call('/c/' + id + '/' + slot, { method: 'PUT', body: new Uint8Array([1]) })).status, 409);
  assert.strictEqual((await call('/c/' + id, { method: 'DELETE' })).status, 200);
  assert.deepStrictEqual((await (await call('/c/' + id)).json()).slots, []);
  assert.strictEqual((await call('/c/' + id, { method: 'OPTIONS' }, 'https://maps.pensadorsolutions.com')).status, 204);
});
console.log(n + ' tests passed');
