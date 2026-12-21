/* Matchday single-page offline v6.3. Only cache this app's own document. */
const root = self.registration.scope;
const documentURL = new URL('index.html', root).href;
const prefix = 'matchday-lab-shell-' + new URL(root).pathname + '-';
const name = prefix + 'v6.3';
const accepts = async response => response.ok &&
  response.headers.get('content-type')?.includes('text/html') &&
  (await response.clone().text()).includes('id="interactiveLab"');

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(documentURL, {cache:'reload'});
    if (!(await accepts(response))) throw new Error('Missing Matchday Lab page');
    const cache = await caches.open(name);
    await cache.put(documentURL, response);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key !== name && key.startsWith(prefix)) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.mode !== 'navigate') return;
  const address = new URL(req.url);
  address.search = '';
  address.hash = '';
  if (address.href !== root && address.href !== documentURL) return;
  event.respondWith((async () => {
    const cache = await caches.open(name);
    try {
      const online = await fetch(req, {cache:'no-cache'});
      if (await accepts(online)) {
        try { await cache.put(documentURL, online.clone()); } catch {}
        return online;
      }
      return (await cache.match(documentURL)) || online;
    } catch {
      return (await cache.match(documentURL)) || Response.error();
    }
  })());
});
