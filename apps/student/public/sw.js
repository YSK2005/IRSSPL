/* Shared IRSSPL worker. Increment the version when changing the offline shell. */
const CACHE_NAME = "irsspl-offline-v3";
const OFFLINE_URL = "/offline.html";
const SHELL_URLS = [OFFLINE_URL, "/pwa/icon-192.png", "/pwa/icon-512.png", "/pwa/icon-maskable-512.png", "/pwa/apple-touch-icon.png"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL_URLS)));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith("irsspl-") && name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      /^\/(api|auth)(\/|$)/.test(url.pathname) || request.headers.has("authorization") ||
      request.headers.has("RSC") || url.searchParams.has("_rsc")) return;

  // No authenticated responses, API data, HTML pages, or development bundles are cached.
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      return await cache.match(OFFLINE_URL) || new Response(
        "You are offline. Reconnect and reload IRSSPL.",
        { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }
      );
    }));
    return;
  }

  if (!url.search && SHELL_URLS.includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      return await cache.match(url.pathname) || fetch(request);
    })());
  }
});
