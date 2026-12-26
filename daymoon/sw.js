/* Daymoon service worker: offline app shell and lock screen notifications. Bump VERSION with each release. */
const VERSION = 'daymoon-v6';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'sky.js', 'dose.js', 'log.js', 'vendor/astronomy.browser.min.js', 'manifest.webmanifest', 'icon-192.png', 'icon-180.png', 'moon-320.jpg'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Same-origin GETs: answer from cache at once and refresh the cache in the background. Everything else goes to the network.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(caches.open(VERSION).then((cache) => cache.match(e.request, { ignoreSearch: true }).then((hit) => {
    const fresh = fetch(e.request).then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => hit);
    return hit || fresh;
  })));
});
self.addEventListener('push', (e) => {
  let m = { title: 'Daymoon', body: 'Open Daymoon for details.', tag: 'daymoon' };
  try { m = Object.assign(m, e.data.json()); } catch (err) { /* empty or unreadable payload: show the generic text */ }
  e.waitUntil(self.registration.showNotification(m.title, { body: m.body, tag: m.tag, icon: 'icon-192.png', badge: 'icon-192.png' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => (cs.length ? cs[0].focus() : self.clients.openWindow('./'))));
});
