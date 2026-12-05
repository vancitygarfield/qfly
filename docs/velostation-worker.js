const scope = new URL(self.registration.scope);
const cacheName = 'velostation-offline:' + scope.pathname;
const offlinePage = new URL('offline.html', scope);

// Refresh the offline page on installation so existing installs receive the dark default.

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  await cache.add(new Request(offlinePage, { cache: 'reload' }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const path = url.pathname.slice(scope.pathname.length);
  if (path === 'api' || path.startsWith('api/')) return;
  event.respondWith(fetch(request, { cache: 'no-store' }).catch(async () => {
    const savedPage = await (await caches.open(cacheName)).match(offlinePage);
    return savedPage ?? Response.error();
  }));
});
