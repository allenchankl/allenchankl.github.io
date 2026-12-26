// City Walk — offline play. Keeps a copy of the page (and its icons) so it opens with no connection; the maps, ground
// heights and trees of places you've visited are already kept by the page itself (IndexedDB). Online nothing changes: the
// page is fetched fresh first, and the copy is refreshed each time — the copy is used when that fails or takes too long.
const CACHE = 'cw-page-1';
const PAGE = new URL('./', self.location).href;
const FILES = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(new Request(f, { cache: 'force-cache' })).catch(() => {})))));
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
    const c = await caches.open(CACHE), key = page ? PAGE : r, kept = () => c.match(key, { ignoreSearch: true });
    // (passed straight on as it arrives and saved in the background: waiting for the save kept phones on a blank page)
    let saving = null;
    const net = fetch(r).then(res => { if (res.ok) { const copy = res.clone(); saving = c.put(key, copy).catch(() => {}); } return res; });
    e.waitUntil(net.then(() => saving).catch(() => {}));
    try {
      // the page itself: if the network hasn't answered in 3 seconds, open the kept copy (an update is offered once it's running)
      if (page && !u.searchParams.has('u')) { const first = await Promise.race([net, new Promise(ok => setTimeout(ok, 3000, null))]); if (first) return first.status < 500 ? first : (await kept()) || first;
        // (the late answer is only wanted for its copy: its own body is dropped, not held in memory)
        const k = await kept(); if (!k) return await net; net.then(res => res.body?.cancel()).catch(() => {}); return k; }
      const res = await net; return res.status < 500 ? res : (await kept()) || res;
    } catch (err) { return (await kept()) || Response.error(); }
  })());
});
