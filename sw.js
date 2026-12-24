// Meadow Planner Service Worker — network first, with an offline fallback.
const CACHE_NAME = 'meadow-planner-v20';
const ASSETS_TO_CACHE = [
  './',
  './manifest.json',
  './src/planner.css',
  './src/planner-plan.css',
  './src/planner-grow.css',
  './src/planner-life.css',
  './src/planner-modals.css',
  './src/planner-assistant.css',
  './src/planner-reader.css',
  './src/planner/main.js',
  './src/planner/core.js',
  './src/planner/parsers.js',
  './src/planner/views.js',
  './src/planner/views-core.js',
  './src/planner/views-plan.js',
  './src/planner/views-grow.js',
  './src/planner/views-life.js',
  './src/planner/modals.js',
  './src/planner/jarvis.js',
  './src/planner/jarvis-engine.js',
  './src/planner/book-storage.js',
  './src/planner/book-reader.js',
  './src/planner/sync.js',
  './assets/pdfjs/pdf.min.mjs',
  './assets/pdfjs/pdf.worker.min.mjs',
  './assets/planner-hero.jpg',
  './assets/icon.svg'
];

self.addEventListener('install', () => {
  self.skipWaiting();
  caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE).catch(() => {}));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('meadow-planner-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (!url.protocol.startsWith('http')) return;
  if (url.origin !== self.location.origin && !url.hostname.includes('fonts.g')) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./')))
  );
});
