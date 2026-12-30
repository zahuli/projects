// Servis radnik: sve fajlove igre čuva pri prvom učitavanju. Verziju i spisak fajlova upisuje vite.config.ts.
const CACHE = 'proxy-__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('proxy-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // ignoreVary: serveri često šalju Vary: Origin, a skripte sa crossorigin imaju drugačiji Origin nego upis u keš.
  e.respondWith(caches.match(e.request, { ignoreSearch: true, ignoreVary: true })
    .then((hit) => hit || (e.request.mode === 'navigate' ? caches.match('./') : null) || fetch(e.request)));
});
