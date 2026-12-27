// Template: vite.config.ts fills in VERSION and FILES at build time.
const CACHE = 'loopsketch-1.0.1-e09230c';
const FILES = ["./","./manifest.webmanifest","./icon-192.png","./icon-512.png","./apple-touch-icon.png","./help.html","./rescue.html","./assets/index-BEdeZJSp.js","./assets/analyze.worker-DSined71.js","./assets/export.worker-0crazkcQ.js","./assets/index-B_BPGgHE.css","./assets/player.worklet-iQHkeUkh.js","./assets/stretch.worker-BasEqAWB.js"];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('loopsketch-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    // Newest version when online, cached version when offline or slow. The help and rescue pages are pages of their own.
    e.respondWith((async () => {
      const own = await caches.open(CACHE), cached = await own.match(e.request, { ignoreSearch: true }) ?? await own.match('./');
      const net = fetch(e.request).then(r => (r.ok ? r : cached ?? r));
      if (!cached) return net;
      return Promise.race([net.catch(() => cached), new Promise(r => setTimeout(() => r(cached), 3000))]);
    })());
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => hit ?? fetch(e.request)));
});
