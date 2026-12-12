/* Silicore Lab Service Worker — stamped with BUILD_ID & precache list at build time */
const BUILD_ID = '__SILICORE_BUILD_ID__';
const CACHE_NAME = `silicore-lab-${BUILD_ID}`;
const PRECACHE_URLS = __SILICORE_PRECACHE_URLS__;

function isNeverCacheRequest(req, url) {
  if (req.method !== 'GET') return true;
  if (url.hostname === 'generativelanguage.googleapis.com') return true;
  if (req.headers.has('x-goog-api-key')) return true;
  if (url.pathname === '/version.json' || url.pathname === '/sw.js') return true;
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('silicore-lab-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (url.origin !== self.location.origin || isNeverCacheRequest(req, url)) {
    return;
  }

  // Hashed static assets: Cache-first
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  // HTML navigation & pages: Network-first with cache fallback, then /offline.html
  if (req.mode === 'navigate' || req.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(async () => {
          const cached =
            (await caches.match(req)) ||
            (await caches.match(url.pathname)) ||
            (await caches.match('/offline.html'));
          return cached || Response.error();
        })
    );
    return;
  }

  // Other same-origin static files: Cache-first with network fallback
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req))
  );
});
