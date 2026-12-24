/* ============================================================================
 * JPS Workspace Service Worker (Network-First + Auto-Purge Cache Lama)
 * Naikkan CACHE_VERSION setiap kali ingin memaksa pembaruan di semua perangkat.
 * ============================================================================ */
const CACHE_VERSION = 'jps-ws-v2.22.6';
const SHELL_CACHE = CACHE_VERSION;
const SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

// 1. INSTALL: Ambil versi terbaru langsung dari jaringan (tanpa cache HTTP lama)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) =>
        Promise.all(
          SHELL_FILES.map((url) =>
            fetch(new Request(url, { cache: 'reload' }))
              .then((res) => {
                if (res && res.ok) return cache.put(url, res.clone());
              })
              .catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

// 2. ACTIVATE: Hapus seluruh cache versi lama & langsung ambil alih webapp terinstal
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// 3. MESSAGE: Tetap dukung tombol "Muat Ulang" dari bar notifikasi update
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// 4. FETCH:
//    - Request non-GET & API Google Apps Script -> SELALU langsung ke jaringan (jangan pernah di-cache)
//    - Halaman HTML / navigasi (index.html, dll.) -> Network-First (cache: 'no-cache'), fallback cache saat offline
//    - Aset statis lain (font/gambar/ikon) -> Stale-While-Revalidate
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // Jangan pernah cache panggilan API Apps Script atau chrome-extension
  if (
    url.protocol !== 'http:' && url.protocol !== 'https:'
  ) {
    return;
  }
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com')
  ) {
    return;
  }

  const isNavigation =
    req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html') ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('/');

  // HTML & Navigasi: Utamakan versi terbaru dari internet (Network-First)
  if (isNavigation && url.origin === self.location.origin) {
    event.respondWith(
      fetch(new Request(req, { cache: 'no-cache' }))
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const copy = networkRes.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return networkRes;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match('./index.html'))
        )
    );
    return;
  }

  // Manifest: selalu cek terbaru dulu
  if (url.origin === self.location.origin && url.pathname.endsWith('manifest.json')) {
    event.respondWith(
      fetch(new Request(req, { cache: 'no-cache' }))
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const copy = networkRes.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return networkRes;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Aset statis (font, logo, CSS, JS): tampilkan cepat & perbarui di latar belakang
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((networkRes) => {
          if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
            const copy = networkRes.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return networkRes;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
