// Minimal offline cache so the PWA / TWA build keeps working without a network.
const V = 'thursday-vr-0.0.7';
const FILES = ['./', './index.html', './manifest.webmanifest', './vendor/three.module.js', './js/main.js', './js/config.js', './js/util.js', './js/textures.js', './js/materials.js', './js/world.js', './js/audio.js', './js/entities.js', './js/player.js', './js/fx.js', './js/maps.js'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => e.respondWith(fetch(e.request).catch(() => caches.match(e.request))));
