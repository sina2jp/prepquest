/* Contest Math service worker (ba2b97ba60cf) */
const CACHE = 'pq-math-public-d10e697e735d';
const FILES = ["./","bank-1fc678ba9c-cx1.js","bank-1fc678ba9c-cx2.js","bank-1fc678ba9c-cx3.js","bank-e23b375d8a-1.js","bank-e23b375d8a-2.js","bank-e23b375d8a-3.js","bank-e23b375d8a-4.js","codex-pages-3a3b4bd73b.js","codex-widgets-a443035722.js","icons/apple-touch-icon.png","icons/favicon-32.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","kit/fonts.css","kit/kit.js","kit/pack.js","manifest.webmanifest","pq-ai.js","pq-nosync.js","pq-prelude.js","pq-sync.js"];
const NETWORK_FIRST = ['./', 'index.html', 'pq-prelude.js', 'pq-sync.js', 'pq-nosync.js', 'pq-ai.js'];
// First install: the files the page has just loaded come from the browser's HTTP cache (no second download). Updates fetch
// every file fresh. Heavy files that are not listed load on demand and are kept on first use (the last branch below).
self.addEventListener('install', (e) => { e.waitUntil(caches.keys().then((ks) => (ks.some((k) => k.startsWith('pq-math-public-')) ? 'reload' : 'default')).then((mode) => caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: mode }))))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pq-math-public-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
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
