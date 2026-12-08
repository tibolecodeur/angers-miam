// Service worker : appli installable + rapide + utilisable avec peu de réseau.
const V = 'am-v5';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
const TILE_HOSTS = ['tiles.openfreemap.org', 'server.arcgisonline.com'];
const LIBS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const MAX_TILES = 600, MAX_ASSETS = 40;

self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => !k.startsWith(V)).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

async function trim(name, max){ const c = await caches.open(name), ks = await c.keys(); for (let i = 0; i < ks.length - max; i++) await c.delete(ks[i]); }
async function cacheFirst(req, name, max){
  const c = await caches.open(name), hit = await c.match(req); if (hit) return hit;
  const res = await fetch(req); if (res.ok || res.type === 'opaque') { c.put(req, res.clone()); if (max) trim(name, max); }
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
  if (u.origin === location.origin) {
    // JS/CSS construits par Vite : leur nom change à chaque version (empreinte) → jamais périmés, cache d'abord.
    if (u.pathname.includes('/assets/')) return e.respondWith(cacheFirst(req, V + '-assets', MAX_ASSETS));
    return e.respondWith(networkFirst(req));                                          // page + data/places.json : frais si possible
  }
  if (TILE_HOSTS.includes(u.host)) {
    // Tuiles, polices et sprites : leur adresse ne change pas de contenu → cache d'abord (tuiles déjà vues = instantané).
    // Styles et description des tuiles (/styles/…, /planet) : ils pointent vers une version datée des tuiles,
    // qu'OpenFreeMap retire au bout de quelques semaines. Gardés en cache, la carte finirait vide : réseau d'abord.
    // (Chez OpenFreeMap, seuls ceux-là n'ont pas d'extension : /styles/positron, /planet.)
    if (u.host === 'tiles.openfreemap.org' && !/\.(pbf|png|webp|json)$/.test(u.pathname)) return e.respondWith(networkFirst(req));
    return e.respondWith(cacheFirst(req, V + '-tiles', MAX_TILES));
  }
  if (LIBS.includes(u.host)) return e.respondWith(cacheFirst(req, V + '-libs'));
});
