/* Vaivén service worker: the whole app is a few small files, so all of it is kept for offline use.
   Network first for the app's own code (so updates arrive), falling back to the saved copy offline. */
const SHELL = 'vaiven-shell-v2';
const PRECACHE = ['./', 'index.html', 'app.css?v=2', 'engine.js?v=2', 'practices.js?v=2', 'app.js?v=2', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'earth.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(SHELL).then((c) => Promise.all(PRECACHE.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('vaiven-shell') && k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(req, { cache: 'no-cache' }).then((res) => {
    if (res.ok && res.status === 200) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then((hit) => hit || caches.match(req, { ignoreSearch: true }))));
});
