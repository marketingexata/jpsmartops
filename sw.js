/**
 * JPS Workspace - Service Worker Auto-Update (Khusus index.html)
 * Ubah APP_VERSION setiap kali push update index.html ke GitHub Pages
 * agar perangkat tim langsung mendeteksi versi baru & reload otomatis.
 */
const APP_VERSION = 'v2.15.2';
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
  'kartuqr.html',
  'kartu_qr.html',
  'onboarding.html'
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

  let reqUrl;
  try {
    reqUrl = new URL(url);
  } catch (e) {
    return;
  }

  // Biarkan semua halaman .html lain (selain index.html) lewat langsung ke jaringan
  const path = reqUrl.pathname;
  if (reqUrl.origin === self.location.origin && path.endsWith('.html') && !path.endsWith('/index.html')) {
    return;
  }

  const isIndexNav =
    reqUrl.origin === self.location.origin &&
    (path.endsWith('/') || path.endsWith('/index.html'));

  // Khusus index.html: Network-First tanpa HTTP cache agar update langsung tampil
  if (isIndexNav) {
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

  // Aset pendukung (manifest/ikon) pada origin yang sama: Network-First dengan fallback cache
  if (reqUrl.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
  }
});
