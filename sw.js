/* ============================================================
   Daymark — service worker (offline app shell for iOS/Android/desktop)
   Bump VERSION whenever you change any cached file.
   ============================================================ */
const VERSION = 'daymark-v1';
const FONT_CACHE = 'daymark-fonts-v1';

const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.svg',
  './css/styles.css',
  './css/base.css',
  './css/today.css',
  './css/views.css',
  './css/overlays.css',
  './css/responsive.css',
  './js/icons.js',
  './js/core.js',
  './js/views.js',
  './js/views2.js',
  './js/app.js',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/favicon-32.png',
  './splash/splash-750x1334.png',
  './splash/splash-828x1792.png',
  './splash/splash-1125x2436.png',
  './splash/splash-1170x2532.png',
  './splash/splash-1179x2556.png',
  './splash/splash-1206x2622.png',
  './splash/splash-1242x2208.png',
  './splash/splash-1242x2688.png',
  './splash/splash-1284x2778.png',
  './splash/splash-1290x2796.png',
  './splash/splash-1320x2868.png',
  './splash/splash-1536x2048.png',
  './splash/splash-1620x2160.png',
  './splash/splash-1640x2360.png',
  './splash/splash-1668x2388.png',
  './splash/splash-2048x2732.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION)
      .then(cache => cache.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== VERSION && key !== FONT_CACHE).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

function putInCache(request, response) {
  if (!response || !(response.ok || response.type === 'opaque')) return;
  const copy = response.clone();
  caches.open(VERSION).then(cache => cache.put(request, copy)).catch(() => {});
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(FONT_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request).then(response => {
    if (response) cache.put(request, response.clone()).catch(() => {});
    return response;
  }).catch(() => cached);
  return cached || network;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  /* Google Fonts (CSS + woff2): serve cached copy instantly, refresh in the background. */
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  if (url.origin !== self.location.origin) return;

  /* Page navigations: network first so updates arrive, offline falls back to the cached shell. */
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => { putInCache(request, response); return response; })
        .catch(async () => (await caches.match(request, { ignoreSearch: true })) || caches.match('./index.html'))
    );
    return;
  }

  /* Everything else on this origin: cache first, then network (and remember it). */
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(cached => {
      if (cached) return cached;
      return fetch(request).then(response => { putInCache(request, response); return response; });
    })
  );
});
