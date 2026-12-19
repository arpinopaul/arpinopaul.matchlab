/* Only project assets belong in this cache. Scores always use the network. */
const root = self.registration.scope;
const prefix = 'matchday-lab-shell-' + new URL(root).pathname + '-';
const cacheName = prefix + 'v6.1.0';
const files = [
  './',
  'index.html',
  'manifest.webmanifest',
  'favicon.svg',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'assets/fonts/Barlow.ttf',
  'assets/fonts/Manrope.ttf',
  'assets/style.css',
  'data/football.js',
  'data/meetings.js',
  'data/comparison.js',
  ...['app', 'feed', 'season', 'record', 'ui', 'model', 'match'].map((k) => 'assets/' + k + '.js'),
].map((s) => new URL(s, root).href);
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(files.map((href) => new Request(href, { cache: 'reload' })));
      await self.skipWaiting();
    })()
  )
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
        if (name === 'matchday-lab-shell-v5-github-1') {
          const old = await caches.open(name);
          if (await old.match(root)) await caches.delete(name);
        }
      }
      await self.clients.claim();
    })()
  )
);
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(root)) return;
  const href = new URL(req.url);
  href.search = '';
  href.hash = '';
  if (!files.includes(href.href)) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      try {
        const reply = await fetch(req);
        if (reply.ok) {
          try {
            await cache.put(href.href, reply.clone());
          } catch {}
          return reply;
        }
        return (await cache.match(href.href)) || reply;
      } catch {
        return (await cache.match(href.href)) || Response.error();
      }
    })()
  );
});
