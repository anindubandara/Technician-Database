// Offline support: the app files are cached; data always comes fresh from the server when online.
const CACHE = 'techdb-v5';
const FILES = ['./', 'index.html', 'styles.css', 'config.js', 'app.js', 'pta1.js', 'vendor/pdf-lib.min.js', 'vendor/qr.js', 'vendor/pptxgen.bundle.js', 'report.js', 'certfill.js', 'export.js', 'vendor/jszip.min.js',
  'assets/report-bg.jpg', 'assets/yamaha-logo-white.png',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // network first, so updates arrive straight away; fall back to the cache when offline
  e.respondWith(fetch(e.request).then(r => {
    const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
