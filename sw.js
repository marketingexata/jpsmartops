self.addEventListener('fetch', (e) => {
  const url = e.request.url;
  if (url.includes('script.google.com') || url.includes('admin.html') || url.includes('lpk.html')) return;
  e.respondWith(fetch(e.request));
});
