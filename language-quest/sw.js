/* Spanish & Farsi quest service worker (77a68a0f0e08) */
const CACHE = 'pq-language-public-463316723300';
const FILES = ["./","app.css","app.js","audio/fa-1.js","audio/fa-10.js","audio/fa-11.js","audio/fa-12.js","audio/fa-2.js","audio/fa-3.js","audio/fa-4.js","audio/fa-5.js","audio/fa-6.js","audio/fa-7.js","audio/fa-8.js","audio/fa-9.js","fpath.js","index.html","kit/kitpack-1.js","manifest.webmanifest","pq-ai.js","pq-nosync.js","pq-prelude.js","pq-sync.js","vocabpics/vocabpics_pack1.js","vocabpics/vocabpics_pack2.js","vocabpics/vocabpics_pack3.js"];
const NETWORK_FIRST = ['./', 'index.html', 'app.js', 'fpath.js', 'app.css', 'pq-prelude.js', 'pq-sync.js', 'pq-nosync.js', 'pq-ai.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pq-language-public-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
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
