// Jakorchi offline helper. Only our own files are kept; Supabase, maps and other sites are never touched.
const V = 'jk-v7', SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/logo.svg'];
const APP = ['/css/', '/js/', '/lang/']; // app files carry the version in their address (?v=…)
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const netFirst = (r, key) => fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(key || r, c)); } return res; }).catch(() => caches.match(key || r));
// a versioned app file never changes: the saved copy opens at once (no waiting for slow internet); older versions are removed
const saved = (r, u) => caches.open(V).then(async c => {
  const hit = await c.match(r); if (hit) return hit;
  try {
    const res = await fetch(r);
    if (res.ok) { const copy = res.clone(); c.keys().then(ks => Promise.all(ks.filter(k => new URL(k.url).pathname === u.pathname).map(k => c.delete(k)))).then(() => c.put(r, copy)); }
    return res;
  } catch (x) { return (await c.match(r, { ignoreSearch: true })) || Response.error(); }
});
// the phone keeps at most 250 saved restaurant tiles (about 25 MB); the oldest ones go first
const trim = c => c.keys().then(ks => { const t = ks.filter(k => new URL(k.url).pathname.startsWith('/places/t/')); t.slice(0, Math.max(0, t.length - 250)).forEach(k => c.delete(k)); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  if (r.mode === 'navigate') { e.respondWith(netFirst(r, '/')); return; }
  const app = APP.some(p => u.pathname.startsWith(p));
  if (app && u.searchParams.has('v')) { e.respondWith(saved(r, u)); return; }
  if (app || u.pathname === '/places/_index.json') { e.respondWith(netFirst(r)); return; } // the tile list is always the newest one
  if (u.pathname.startsWith('/places/')) { // restaurant files: saved copy at once; without a version it is also refreshed in the background
    e.respondWith(caches.open(V).then(async c => {
      const hit = await c.match(r);
      if (hit && u.searchParams.has('v')) return hit;
      const net = fetch(r).then(res => { if (res.ok) { c.put(r, res.clone()).then(() => trim(c)); } return res; }).catch(async () => hit || (await c.match(r, { ignoreSearch: true })) || Response.error());
      return hit || net;
    }));
  }
});
