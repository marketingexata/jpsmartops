/**
 * JPS Workspace - Service Worker Auto-Update (Khusus index.html)
 * Ubah APP_VERSION setiap kali push update index.html ke GitHub Pages
 * agar perangkat tim langsung mendeteksi versi baru & reload otomatis.
 */
const APP_VERSION = 'v2.15.1';
const CACHE_NAME = 'jps-workspace-' + APP_VERSION;

// File inti yang dicadangkan (fallback jika sinyal terputus)
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json'
];

// Halaman & API yang TIDAK BOLEH disentuh/dicache Service Worker
const BYPASS_PATTERNS = [
  'script.google.com',
  'script.googleusercontent.com',
  'admin.html',
  'lpk.html',
  'bd.html',
  'kartu_qr.html'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS.map((url) => new Request(url, { cache: 'no-store' }))))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('jps-workspace-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = req.url;
  if (BYPASS_PATTERNS.some((p) => url.includes(p))) return;

  const isHtmlNav =
    req.mode === 'navigate' ||
    url.endsWith('/') ||
    url.includes('/index.html') ||
    (req.headers.get('accept') || '').includes('text/html');

  // Khusus index.html: Network-First tanpa HTTP cache agar update langsung tampil
  if (isHtmlNav) {
    event.respondWith(
      fetch(new Request(req.url, { cache: 'no-store' }))
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Aset pendukung (manifest/ikon): Network-First dengan fallback cache
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && new URL(url).origin === self.location.origin) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
