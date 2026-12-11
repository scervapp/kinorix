// Minimal service worker: makes Kinorix installable and keeps the app shell available offline.
// Game state always comes from the server, so /api is never cached.
const CACHE = 'kinorix-shell-v3';
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(['/', '/manifest.webmanifest', '/icon.svg']))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  // Video, sound and 3D files go straight to the network: Safari needs real byte-range (206) answers for them.
  if (e.request.headers.has('range') || /\.(mp4|webm|m4a|mp3|glb)$/.test(u.pathname)) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok && (u.pathname === '/' || u.pathname.startsWith('/assets/') || u.pathname.startsWith('/art/') || u.pathname.startsWith('/audio/'))) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('/'))));
});
