// Meadow Planner Service Worker — network first, with an offline fallback.
const CACHE_NAME = 'meadow-planner-v60';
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
  './src/planner-extras.css',
  './src/planner-hero.css',
  './src/planner-web.css',
  './src/planner-focus.css',
  './src/planner-delight.css',
  './src/planner-gallery.css',
  './src/planner-atelier.css',
  './src/planner-music.css',
  './src/planner-bio.css',
  './src/planner/main.js',
  './src/planner/core.js',
  './src/planner/parsers.js',
  './src/planner/views.js',
  './src/planner/views-core.js',
  './src/planner/views-plan.js',
  './src/planner/views-grow.js',
  './src/planner/views-life.js',
  './src/planner/views-insights.js',
  './src/planner/views-web.js',
  './src/planner/views-music.js',
  './src/planner/music.js',
  './src/planner/insights.js',
  './src/planner/import-ics.js',
  './src/planner/focus-sounds.js',
  './src/planner/focus-room.js',
  './src/planner/hero-art.js',
  './src/planner/delight.js',
  './src/planner/dayplan.js',
  './src/planner/score.js',
  './src/planner/search.js',
  './src/planner/export-ics.js',
  './src/planner/modals.js',
  './src/planner/jarvis.js',
  './src/planner/jarvis-voice.js',
  './src/planner/jarvis-today.js',
  './src/planner/jarvis-web.js',
  './src/planner/jarvis-extras.js',
  './src/planner/jarvis-bio.js',
  './src/planner/jarvis-more.js',
  './src/planner/jarvis-ai.js',
  './src/planner/jarvis-ai-commands.js',
  './src/planner/jarvis-engine.js',
  './src/planner/jarvis-utils.js',
  './src/planner/jarvis-skills.js',
  './src/planner/book-storage.js',
  './src/planner/book-reader.js',
  './src/planner/sync.js',
  './src/planner/bio-course/index.js',
  './src/planner/bio-course/runtime.js',
  './src/planner/bio-course/sound.js',
  './src/planner/bio-course/player.js',
  './src/planner/bio-course/notes.js',
  './src/planner/bio-course/icons.js',
  './src/planner/bio-course/units.js',
  './src/planner/bio-course/extras.js',
  './src/planner/bio-course/drills.js',
  './src/planner/bio-course/practice.js',
  './assets/pdfjs/pdf.min.mjs',
  './assets/pdfjs/pdf.worker.min.mjs',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-512.png',
  './assets/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => Promise.allSettled(ASSETS_TO_CACHE.map((url) => cache.add(url)))));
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
  // Local course diagrams use the browser HTTP cache directly.
  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/bio/')) return;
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
      .catch(() => caches.match(event.request).then((cached) => cached || (event.request.mode === 'navigate' ? caches.match('./') : Response.error())))
  );
});
