/* Krea · Service Worker local/offline (propio, sin dependencias) */
const CACHE_NAME = 'krea-offline-v357';
const CORE = [
  './', './index.html',
  './styles.css?v=357', './reskin.css?v=357', './layout.css?v=357',
  './android/layout.css?v=357', './tablet/layout.css?v=357', './desktop/layout.css?v=357',
  './android-bridge.js?v=357', './qrcode.min.js?v=357', './app.js?v=357', './features.js?v=357', './features-io.js?v=357', './drive-config.js?v=357', './drive-backup.js?v=357',
  './features-special.js?v=357', './features-transform.js?v=357', './features-3d.js?v=357',
  './reskin.js?v=357', './parity-layers.js?v=357', './parity-tools.js?v=357', './parity-text.js?v=357',
  './parity-canvas.js?v=357', './jsQR.min.js?v=357', './parity-brush-qr.js?v=357', './tablet-detect.js?v=357', './changelog.js?v=357', './parity-welcome.js?v=357', './native-engine.js?v=357', './react.production.min.js?v=357', './react-dom.production.min.js?v=357', './adaptive-engine.js?v=357', './lang-zh.js?v=357', './krea-wasm.js?v=357', './krea-rust.wasm',
  './manifest.webmanifest', './assets/logo.png', './assets/logo-32.png', './assets/logo-48.png',
  './assets/logo-192.png', './assets/favicon.ico', './assets/sRGB.icc',
  './assets/ranking/rank-1.jpg', './assets/ranking/rank-2.jpg', './assets/ranking/rank-3.jpg', './assets/ranking/rank-4.jpg',
  './assets/ranking/rank-5.jpg', './assets/ranking/rank-6.jpg', './assets/ranking/rank-7.jpg', './assets/ranking/rank-8.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(CORE.map(async (url) => {
      try {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (res && res.ok) await cache.put(url, res.clone());
      } catch (err) { /* se reintentará en la siguiente carga */ }
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE_NAME && k.indexOf('krea-offline-') === 0).map((k) => caches.delete(k)));
    } catch (err) {}
    try { await self.clients.claim(); } catch (err) {}
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') { try { self.skipWaiting(); } catch (err) {} }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Navegación: red primero (para recibir versiones nuevas) con respaldo offline en caché
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(new Request(req, { cache: 'no-store' }));
        if (res && res.ok) {
          try { const cache = await caches.open(CACHE_NAME); await cache.put('./index.html', res.clone()); } catch (err) {}
        }
        return res;
      } catch (err) {
        try {
          const cache = await caches.open(CACHE_NAME);
          const hit = (await cache.match('./index.html')) || (await cache.match('./')) || (await cache.match('index.html'));
          if (hit) return hit;
        } catch (e2) {}
        return new Response('<!doctype html><html lang="es"><meta charset="utf-8"><title>Krea sin conexión</title><body style="font-family:system-ui;background:#1f2226;color:#eef1f4;padding:32px"><h1>Krea sin conexión</h1><p>Abre Krea al menos una vez con conexión para guardar la app y usarla offline.</p></body></html>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  // Recursos locales: caché primero, luego red y se guarda en caché
  event.respondWith((async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      const hit = (await cache.match(req)) || (await cache.match(url.pathname));
      if (hit) return hit;
      try {
        const res = await fetch(new Request(req, { cache: 'no-store' }));
        if (res && res.ok && (res.type === 'basic' || res.type === 'default')) {
          try { await cache.put(req, res.clone()); } catch (err) {}
        }
        return res;
      } catch (err) {
        return new Response('', { status: 504, statusText: 'Sin conexión' });
      }
    } catch (err) {
      try { return await fetch(req); } catch (e2) { return new Response('', { status: 504, statusText: 'Sin conexión' }); }
    }
  })());
});
