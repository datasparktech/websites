/* DataSpark portal service worker: makes the portal installable and opens instantly.
   App shell files are cached; data (Supabase) always comes from the network. */
const CACHE = 'ds-portal-v1';
const SHELL = ['./', './index.html', './admin.html', './portal.css', './common.js', './editor.js', './client.js', './admin.js', './icons/icon-192.png', '../assets/img/badge.svg', '../assets/img/logo-lockup-light.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // never touch API calls
  // network first (always fresh), fall back to cache when offline
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((m) => m || caches.match('./index.html'))));
});
