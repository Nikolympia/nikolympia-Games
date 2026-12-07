/* Nikolympia service worker: makes the site installable and loads big game files faster on repeat visits.
   - Never touches /api/ (scores, coins, levels always go to the server) or other websites (ads, Firebase).
   - Pages and scripts: network first, so players always get the newest version; cached copy only when offline.
   - Heavy static files (3D models, textures, covers, libraries): served from cache, refreshed in the background. */
const VERSION = 'nk-v1';
const HEAVY = /\.(glb|gltf|ktx2|hdr|jpg|jpeg|png|webp|svg|mp3|ogg|wav|woff2?)$|\/lib3d\//;
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(VERSION).then((c) => c.addAll(['/offline.html']).catch(() => {}))); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname === '/admin' || url.pathname.startsWith('/admin')) return;
  if (HEAVY.test(url.pathname)) {
    e.respondWith(caches.open(VERSION).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((r) => { if (r.ok && r.type === 'basic') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  e.respondWith(fetch(req).then((r) => {
    if (r.ok && r.type === 'basic') { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return r;
  }).catch(async () => (await caches.match(req)) || (req.mode === 'navigate' ? caches.match('/offline.html') : Response.error())));
});
