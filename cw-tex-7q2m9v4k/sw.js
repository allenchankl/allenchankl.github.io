// City Walk — offline play. Keeps a copy of the page (and its icons) so it opens with no connection; the maps, ground
// heights and trees of places you've visited are already kept by the page itself (IndexedDB). Online nothing changes: the
// page is always fetched fresh first, and the copy is refreshed each time — the copy is only used when that fails.
const CACHE = 'cw-page-1';
const PAGE = new URL('./', self.location).href;
const FILES = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(f).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && k.startsWith('cw-page-')) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin || !u.href.startsWith(PAGE)) return;   // (only this folder: map data goes straight to the network)
  if (r.cache === 'no-store') return;                                          // (the page's own update check: network only)
  const page = r.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('/index.html');
  e.respondWith((async () => {
    try {
      const res = await fetch(r);
      if (res.ok) { const c = await caches.open(CACHE); await c.put(page ? PAGE : r, res.clone()); }
      return res;
    } catch (err) {
      const c = await caches.open(CACHE);
      return (await c.match(page ? PAGE : r, { ignoreSearch: true })) || Response.error();
    }
  })());
});
