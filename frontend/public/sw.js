// Service worker Brendy App:
// - Cache app shell & aset build (/assets/*) agar aplikasi tetap jalan saat blank spot.
// - Cache peta vector OpenFreeMap (style, glyphs, tiles) agar peta tetap terlihat saat offline.
// - API (/api/*) dan /uploads/* selalu lewat jaringan (antrean offline dikelola di aplikasi).
const SHELL_CACHE = 'brendy-shell-v2';
const TILE_CACHE = 'brendy-tiles-v1';
const SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/icon-64.png'];
const MAX_TILES = 700;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== TILE_CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  if (keys.length <= max) return;
  const excess = keys.length - max;
  for (let i = 0; i < excess; i++) {
    await cache.delete(keys[i]);
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 1. Peta OpenFreeMap (style, sprite, glyphs, vector tiles): Cache-First agar cepat & jalan saat offline.
  if (url.hostname === 'tiles.openfreemap.org') {
    e.respondWith(
      caches.open(TILE_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok) {
            cache.put(req, res.clone()).then(() => trimCache(TILE_CACHE, MAX_TILES));
          }
          return res;
        } catch {
          return new Response('', { status: 504 });
        }
      }),
    );
    return;
  }

  if (url.origin !== location.origin) return;
  if (/^\/(api|uploads)(\/|$)/.test(url.pathname)) return;

  // 2. Aset build ber-hash (/assets/*) & ikon statis: Cache-First.
  if (url.pathname.startsWith('/assets/') || /\.(png|svg|webmanifest|woff2?)$/.test(url.pathname)) {
    e.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  // 3. Navigasi HTML: Network-First agar update langsung masuk, fallback cache saat offline.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(SHELL_CACHE).then((c) => c.put('/', res.clone()));
          return res;
        })
        .catch(() => caches.match('/')),
    );
  }
});
