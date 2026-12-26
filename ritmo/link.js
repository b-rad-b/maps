/* Ritmo link: end-to-end encrypted hand-off of session history between the live session page and the phone app.
   A 16 character sync code is stretched with PBKDF2 into two things: a channel id, which the server sees, and an
   AES-GCM key, which never leaves the device. The server stores only ciphertext. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RitmoLink = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32: no I, L, O or U
  const enc = new TextEncoder(), dec = new TextDecoder();
  const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');

  /* 16 characters x 5 bits = 80 bits of randomness. Rejection sampling keeps every character equally likely. */
  function makeCode() {
    let out = '';
    while (out.length < 16) { const b = crypto.getRandomValues(new Uint8Array(32)); for (let i = 0; i < b.length && out.length < 16; i++) if (b[i] < 224) out += ALPHA[b[i] % 32]; }
    return pretty(out);
  }
  /* Forgives lower case, spaces, dashes and the look-alikes O, I and L. Returns '' when the code is not valid. */
  function clean(code) {
    const c = String(code || '').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
    return c.length === 16 && Array.from(c).every((ch) => ALPHA.includes(ch)) ? c : '';
  }
  const pretty = (c) => c.replace(/(.{4})(?=.)/g, '$1-');

  async function derive(code) {
    const c = clean(code); if (!c) throw new Error('That sync code is not valid. It is 16 letters and numbers.');
    const base = await crypto.subtle.importKey('raw', enc.encode(c), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('ritmo-sync-v1'), iterations: 200000 }, base, 512));
    const key = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    return { id: hex(bits.slice(0, 32)), key };
  }
  /* The slot name hides the profile name from the server. */
  async function slotOf(id, name) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(id + '|' + String(name).trim().toLowerCase()))).slice(0, 16); }

  async function seal(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
    const out = new Uint8Array(1 + 12 + ct.length); out[0] = 1; out.set(iv, 1); out.set(ct, 13); return out;
  }
  async function open(key, bytes) {
    const b = new Uint8Array(bytes); if (b.length < 30 || b[0] !== 1) throw new Error('Unreadable data from the sync service.');
    try { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(1, 13) }, key, b.slice(13)))); }
    catch (e) { throw new Error('Could not decrypt. The sync code on this device does not match the one that uploaded.'); }
  }

  function root(url) { const u = String(url || '').trim().replace(/\/+$/, ''); if (!u) throw new Error('Add the sync service address first.'); return u; }
  async function call(f, url, init) {
    let res; try { res = await f(url, init); } catch (e) { throw new Error('Could not reach the sync service. Check the address and your connection.'); }
    if (!res.ok && res.status !== 404) throw new Error('The sync service answered ' + res.status + '.');
    return res;
  }
  /* Upload one profile's history. `payload` is the same object the live page writes to a backup file.
     `device` is a random id kept by each computer, so two computers recording the same profile each keep
     their own slot and neither upload replaces the other. The phone merges the slots. */
  async function push(url, code, payload, f, device) {
    f = f || fetch.bind(globalThis); const k = await derive(code), slot = await slotOf(k.id, (payload.profile || 'Me').trim() + (device ? '|' + device : ''));
    const res = await call(f, root(url) + '/c/' + k.id + '/' + slot, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: await seal(k.key, payload) });
    if (res.status === 404) throw new Error('The sync service address looks wrong.');
    return res.json();
  }
  /* Download and decrypt every profile on the channel. `since` skips slots that have not changed. */
  async function pull(url, code, since, f) {
    f = f || fetch.bind(globalThis); const k = await derive(code), base = root(url) + '/c/' + k.id;
    const res = await call(f, base); if (res.status === 404) throw new Error('The sync service address looks wrong.');
    const slots = (await res.json()).slots || [], out = [];
    for (const s of slots) {
      if (since && s.updated <= since) continue;
      const r = await call(f, base + '/' + s.slot); if (r.status === 404) continue;
      out.push({ updated: s.updated, payload: await open(k.key, await r.arrayBuffer()) });
    }
    return { found: slots.length, items: out, newest: slots.reduce((m, s) => Math.max(m, s.updated), since || 0) };
  }
  async function forget(url, code, f) { f = f || fetch.bind(globalThis); const k = await derive(code); await call(f, root(url) + '/c/' + k.id, { method: 'DELETE' }); }

  function makeDevice() { return hex(crypto.getRandomValues(new Uint8Array(8))); }

  return { ALPHA, makeCode, makeDevice, clean, pretty, derive, slotOf, seal, open, push, pull, forget };
});
