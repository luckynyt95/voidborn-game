/* BONK THE VOID service worker — cache-first app shell, offline play.
   Bump CACHE_VERSION on every release so old shells are purged. */
const CACHE_VERSION = 'bonk-the-void-v13';
const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './game.js',
  './manifest.webmanifest',
  './icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  /* Never cache cross-origin calls (Firebase leaderboard, CrazyGames SDK):
     they must hit the network live, and fail cleanly when offline. */
  if (url.origin !== self.location.origin) return;

  /* Network-first for the app shell so a new deploy (HTML/JS/CSS) is
     never masked by a stale cached shell; cache is the offline fallback. */
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true })
        .then((cached) => cached || caches.match('./index.html')))
  );
});
