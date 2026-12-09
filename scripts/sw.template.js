/* Card Studio: service worker (generated into dist/sw.js by scripts/postbuild.mjs).
 *
 * Strategy: precache the whole app shell at install (pages, bundles, fonts, icons), so everything
 * works offline from the first visit. The cache name carries a content hash: every deploy that changes
 * a file produces a new worker. The new worker WAITS; the page shows "update available" and sends
 * SKIP_WAITING when the user agrees, so nobody loses typed input to a surprise reload.
 *
 * Nothing user-specific is ever cached: the app makes no API calls and stores no content here.
 */
const VERSION = '__VERSION__';
const CACHE = 'card-studio-' + VERSION;
const PRECACHE = __PRECACHE__;
const OFFLINE = '__BASE__/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // cache:'reload' bypasses the HTTP cache so a deploy never precaches stale files.
      cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('card-studio-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

/** Map a request path to the candidate precached URLs (extensionless URLs are served as .html). */
function candidates(pathname) {
  const p = pathname.replace(/\/{2,}/g, '/');
  if (p.endsWith('/')) return [p, p + 'index.html'];
  const out = [p];
  if (!/\.[a-z0-9]+$/i.test(p)) out.push(p + '.html', p + '/');
  return out;
}

async function fromCache(pathname) {
  const cache = await caches.open(CACHE);
  for (const c of candidates(pathname)) {
    const hit = await cache.match(c, { ignoreSearch: true });
    if (hit) return hit;
  }
  return null;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '__BASE__/sw.js') return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cached = await fromCache(url.pathname);
        if (cached) return cached;
        try {
          return await fetch(req);
        } catch {
          return (await fromCache(OFFLINE)) || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
        }
      })(),
    );
    return;
  }

  // Static assets: cache first, then network (and remember what was fetched).
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    })(),
  );
});
