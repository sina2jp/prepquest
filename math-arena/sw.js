/* Contest Math service worker (ba2b97ba60cf) */
const CACHE = 'pq-math-public-c30b6b5fa2f8';
const FILES = ["./","bank-1fc678ba9c-cx1.js","bank-1fc678ba9c-cx2.js","bank-1fc678ba9c-cx3.js","bank-e23b375d8a-1.js","bank-e23b375d8a-2.js","bank-e23b375d8a-3.js","bank-e23b375d8a-4.js","bank-meta.json","codex-pages-3a3b4bd73b.js","codex-widgets-a443035722.js","icons/apple-touch-icon.png","icons/favicon-32.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","kit/CREDITS.md","kit/fonts.css","kit/kit.js","kit/pack.js","manifest.webmanifest","pq-ai.js","pq-nosync.js","pq-prelude.js","pq-sync.js","rank-swaps.json"];
const NETWORK_FIRST = ['./', 'index.html', 'pq-prelude.js', 'pq-sync.js', 'pq-nosync.js', 'pq-ai.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pq-math-public-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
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
