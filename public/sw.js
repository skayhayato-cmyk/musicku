// nexamusic service worker — app-shell caching only.
//
// Streaming, lyrics, and API traffic are always passed straight to the
// network untouched: intercepting or caching those could break playback,
// range-request seeking, or lyric freshness. This SW only makes the UI
// shell installable and resilient to flaky connections.

const CACHE_VERSION = 'nexamusic-shell-v1';
const OFFLINE_URL = '/';

const NEVER_CACHE_PATTERNS = [
  /^\/api\//,
  /saavncdn\.com/,
  /googlevideo\.com/,
  /youtube\.com/,
  /ytimg\.com/,
  /ggpht\.com/,
  /lrclib\.net/,
  /music\.163\.com/,
];

function shouldBypass(url) {
  return NEVER_CACHE_PATTERNS.some((re) => re.test(url));
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('nexamusic-shell-') && key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = request.url;
  if (shouldBypass(url)) return; // don't touch — let the browser handle it normally

  const isSameOrigin = url.startsWith(self.location.origin);

  // Navigations: network-first, so users get the latest shell whenever online,
  // falling back to a cached copy (or cached "/") when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          const cache = await caches.open(CACHE_VERSION);
          cache.put(request, fresh.clone());
          return fresh;
        } catch {
          const cache = await caches.open(CACHE_VERSION);
          return (await cache.match(request)) || (await cache.match(OFFLINE_URL)) || Response.error();
        }
      })()
    );
    return;
  }

  // Same-origin static assets (JS/CSS/fonts/icons/manifest): stale-while-revalidate.
  if (isSameOrigin) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_VERSION);
        const cached = await cache.match(request);
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok) cache.put(request, response.clone());
            return response;
          })
          .catch(() => undefined);
        return cached || (await networkFetch) || Response.error();
      })()
    );
  }
});
