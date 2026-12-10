// Offline support: always try the network first (so updates arrive right away), fall back to the last copy.
const CACHE = 'ridgeline-xc';
const CORE = [
  './',
  'index.html',
  'three.min.js',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'fonts/fonts.css',
  'css/game.css',
  'js/1-core.js',
  'js/2-course.js',
  'js/2f-fences.js',
  'js/3-world.js',
  'js/3h-horsefield.js',
  'js/4-horse.js',
  'js/4a-horse-shape.js',
  'js/4b-horse-rig.js',
  'js/4c-horse-color.js',
  'js/4d-horse-motion.js',
  'js/4e-horse-init.js',
  'js/5-effects.js',
  'js/5a-atmos.js',
  'js/5s-samples.js',
  'js/6-game.js',
  'js/6b-approach.js',
  'js/7-online.js',
  'js/7a-analysis.js',
  'js/7r-replay.js',
  'js/7s-stable.js',
  'js/7m-medals.js',
  'js/7w-walk.js',
  'js/7p-riders.js',
  'js/8-main.js',
];
self.addEventListener('install', e => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then(c => c.addAll(CORE))
      .catch(() => {}),
  );
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api')) return;
  e.respondWith(
    fetch(e.request)
      .then(r => {
        if (r.ok) {
          const copy = r.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))),
  );
});
