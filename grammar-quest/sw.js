/* Grammar & Spelling Quest service worker (202612061025) */
const CACHE = 'pq-grammar-public-e124c64fd92c';
const FILES = ["./","app.css","app.js","art-1.js","art-2.js","art-3.js","data.js","pq-nosync.js","pq-prelude.js","pq-sync.js","family-wallet.js","games.js","index.html","kit.js","manifest.webmanifest"];
const NETWORK_FIRST = ['./', 'index.html', 'app.js', 'app.css', 'pq-prelude.js', 'pq-sync.js', 'pq-nosync.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pq-grammar-public-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  const rel = url.pathname.slice(self.registration.scope.replace(location.origin, '').length) || './';
  if (NETWORK_FIRST.includes(rel) || req.mode === 'navigate') {
    e.respondWith(fetch(req, { cache: 'no-store' }).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; }).catch(() => caches.match(req).then((r) => r || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })));
});
