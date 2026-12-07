// Service worker : appli installable + rapide + utilisable avec peu de réseau.
const V = 'am-v3';
// Les fichiers JS/CSS construits par Vite ont un nom qui change à chaque version : ils sont mis en cache au premier passage.
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
const TILE_HOSTS = ['tiles.openfreemap.org', 'server.arcgisonline.com'];
const LIBS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const MAX_TILES = 600;

self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => !k.startsWith(V)).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

async function trim(name, max){ const c = await caches.open(name), ks = await c.keys(); for (let i = 0; i < ks.length - max; i++) await c.delete(ks[i]); }
async function cacheFirst(req, name){
  const c = await caches.open(name), hit = await c.match(req); if (hit) return hit;
  const res = await fetch(req); if (res.ok || res.type === 'opaque') { c.put(req, res.clone()); if (name.endsWith('tiles')) trim(name, MAX_TILES); }
  return res;
}
async function networkFirst(req){
  const c = await caches.open(V);
  try { const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; }
  catch (e) { return (await c.match(req)) || Response.error(); }
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) return e.respondWith(networkFirst(req));         // appli + data/places.json : frais si possible
  if (TILE_HOSTS.includes(u.host)) return e.respondWith(cacheFirst(req, V + '-tiles')); // tuiles déjà vues = instantané
  if (LIBS.includes(u.host)) return e.respondWith(cacheFirst(req, V + '-libs'));
});
