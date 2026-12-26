// Run: node test/webpush.test.mjs  (needs `npm i web-push` somewhere on NODE_PATH or alongside)
// Second source: the web-push npm package (http_ece) must decrypt what webpush.js encrypts, and verify its VAPID token.
import { createRequire } from 'module'; import crypto from 'crypto';
import { encryptPayload, generateVapidKeys, vapidAuthorization, unb64u, b64u } from '../src/webpush.js';
import { cleanItems, validSub } from './pure.mjs';
const require = createRequire(process.env.WEBPUSH_FROM || import.meta.url);
let fail = 0, n = 0; const ok = (name, c, d) => { n++; if (!c) { fail++; console.log('FAIL', name, d ?? ''); } };

// 1. RFC 8291 Appendix A style round trip, decrypted by http_ece (independent implementation)
const ece = require('http_ece'), ua = crypto.createECDH('prime256v1'); ua.generateKeys(); const auth = crypto.randomBytes(16);
const sub = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: b64u(ua.getPublicKey()), auth: b64u(auth) } };
for (const msg of ['{"title":"Daymoon","body":"Stop: cover up now"}', 'x', 'ñ'.repeat(300)]) {
  const body = await encryptPayload(msg, sub);
  const plain = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ua, authSecret: auth });
  ok('decrypts ' + msg.length, plain.toString('utf8') === msg, plain.toString('utf8').slice(0, 40));
}
// 2. VAPID: ES256 JWT verifies with the public key, has the right audience and a 12 h expiry
const keys = await generateVapidKeys(), header = await vapidAuthorization(sub.endpoint, keys, 'https://example.org', 1800000000);
const [, jwt, k] = header.match(/^vapid t=([^,]+), k=(.+)$/), [h, c, s] = jwt.split('.');
const pub = await crypto.webcrypto.subtle.importKey('raw', unb64u(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
ok('jwt signature', await crypto.webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, unb64u(s), new TextEncoder().encode(h + '.' + c)));
const claims = JSON.parse(Buffer.from(unb64u(c)).toString());
ok('jwt claims', claims.aud === 'https://web.push.apple.com' && claims.exp === 1800000000 + 43200 && claims.sub === 'https://example.org', claims);
ok('jwt header', JSON.parse(Buffer.from(unb64u(h)).toString()).alg === 'ES256' && unb64u(k).length === 65);
// 3. Input checks
const now = 1800000000000;
ok('validSub accepts Apple and FCM', validSub(sub) && validSub({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: sub.keys }));
ok('validSub rejects other hosts', !validSub({ endpoint: 'https://evil.example/x', keys: sub.keys }) && !validSub({ endpoint: 'http://web.push.apple.com/x', keys: sub.keys }) && !validSub({}) && !validSub(null));
const items = cleanItems([{ t: now + 5000, title: 'b' }, { t: now + 1000, title: 'a', body: 'x'.repeat(500) }, { t: now - 9e6, title: 'old' }, { t: 'x', title: 'bad' }, { t: now + 99 * 86400000, title: 'far' }, null], now);
ok('cleanItems sorts, trims and drops', items.length === 2 && items[0].title === 'a' && items[0].body.length === 200, items);
ok('cleanItems caps at 200', cleanItems(Array.from({ length: 500 }, (_, i) => ({ t: now + i * 1000, title: 't' })), now).length === 200);
console.log(n - fail + ' of ' + n + ' checks passed'); process.exit(fail ? 1 : 0);
