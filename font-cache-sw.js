// Only immutable, fingerprinted font assets belong in this cache.
const CACHE_NAME = "imposter-fonts-ba7d215b4dab-0a44e0bb6ba5";
const FONT_URLS = [
  new URL("assets/fonts/material-symbols-ba7d215b4dab.woff2", self.registration.scope).href,
  new URL("assets/fonts/roboto-latin-0a44e0bb6ba5.woff2", self.registration.scope).href
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      await Promise.allSettled(FONT_URLS.map(async url => {
        const response = await fetch(url);
        if (response.ok) await cache.put(url, response);
      }));
    } catch (_) {
      // Installation still succeeds if font caching is unavailable.
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    try {
      const names = await caches.keys();
      await Promise.all(names.filter(name => name.startsWith("imposter-fonts-") && name !== CACHE_NAME)
        .map(name => caches.delete(name)));
    } catch (_) {
      // Cache storage is optional; the app can still load normally.
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || !FONT_URLS.includes(event.request.url)) return;
  event.respondWith((async () => {
    let cache;
    try {
      cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(event.request);
      if (cached) return cached;
    } catch (_) {
      // Continue to the network when storage is unavailable.
    }
    const response = await fetch(event.request);
    if (cache && response.ok) {
      try {
        await cache.put(event.request, response.clone());
      } catch (_) {
        // A quota or storage error must not block the font response.
      }
    }
    return response;
  })());
});
