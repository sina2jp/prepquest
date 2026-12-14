/* Code Quest service worker (d413915a5b4b) */
const CACHE = 'pq-code-public-5550a96f39d0';
const FILES = ["./","README.md","app.css","app.js","family-wallet.js","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-512.png","index.html","kit/fonts/OFL-licenses.txt","kit/pack.js","manifest.webmanifest","pq-ai.js","pq-nosync.js","pq-prelude.js","pq-sync.js","templates/arcade-shooter.html","templates/platformer.html","templates/puzzle-match.html","templates/temple-adventure.html","trials.js"];
const NETWORK_FIRST = ['./', 'index.html', 'app.js', 'app.css', 'trials.js', 'pq-prelude.js', 'pq-sync.js', 'pq-nosync.js', 'pq-ai.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pq-code-public-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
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
