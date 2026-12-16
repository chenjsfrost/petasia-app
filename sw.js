/*
 * Petasia service worker: makes the game playable offline.
 * tools/build-site.js stamps VERSION (a content hash) and FILES (every file of the site) at deploy time.
 * Unstamped (local development) it does nothing, so you never see stale files while editing.
 *
 * Strategy: precache everything on install, serve from the cache first, fall back to the network.
 * A new deploy = a new VERSION = a new service worker, which waits until the page says "update now".
 */
const VERSION = '46f6929b478e';
const FILES = ["./","css/style.css","icons/icon-maskable.svg","icons/icon.svg","js/art.js","js/audio.js","js/cloud.js","js/data.js","js/engine.js","js/firebase-config.js","js/ui.js","manifest.webmanifest"];
const CACHE = 'pt-' + VERSION;

self.addEventListener('install', (e) => {
  if (!FILES.length) return;
  // cache: 'reload' skips the HTTP cache so a new version never precaches stale files.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('pt-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (!FILES.length || req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') { const page = await cache.match('./'); if (page) return page; }
      throw err;
    }
  })());
});
