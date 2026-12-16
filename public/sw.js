// A versão antiga da app (antes do Angular) registava este service worker.
// Esta versão desliga-se a si própria e limpa a cache antiga; o Angular usa o ngsw-worker.js.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('money-v')) await caches.delete(k);
    await self.registration.unregister();
  })());
});
