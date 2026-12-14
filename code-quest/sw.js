/* Code Quest service worker (d413915a5b4b) */
const CACHE = 'pq-code-public-bf7137b7f812';
const FILES = ["./","app.css","app.js","family-wallet.js","index.html","kit/pack.js","manifest.webmanifest","pq-ai.js","pq-nosync.js","pq-prelude.js","pq-sync.js","templates/arcade-shooter.html","templates/platformer.html","templates/puzzle-match.html","templates/temple-adventure.html","trials.js"];
const NETWORK_FIRST = ['./', 'index.html', 'app.js', 'app.css', 'trials.js', 'pq-prelude.js', 'pq-sync.js', 'pq-nosync.js', 'pq-ai.js'];
// First install: the files the page has just loaded come from the browser's HTTP cache (no second download). Updates fetch
// every file fresh. Heavy files that are not listed load on demand and are kept on first use (the last branch below).
self.addEventListener('install', (e) => { e.waitUntil(caches.keys().then((ks) => (ks.some((k) => k.startsWith('pq-code-public-')) ? 'reload' : 'default')).then((mode) => caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: mode }))))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pq-code-public-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  const rel = url.pathname.slice(self.registration.scope.replace(location.origin, '').length) || './';
  const nav = req.mode === 'navigate';
  if (NETWORK_FIRST.includes(rel) || nav) {
    // one copy per file, whatever ?v= the page adds; offline, a page falls back to index.html but a script never gets HTML
    const key = url.origin + url.pathname;
    e.respondWith(fetch(req, { cache: 'no-store' }).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); } return res; })
      .catch(() => caches.open(CACHE).then((c) => c.match(key).then((r) => r || (nav ? c.match('index.html') : Response.error())))));
    return;
  }
  e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })));
});
