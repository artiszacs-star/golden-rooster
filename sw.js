// Keeps the whole game on the device so it opens without internet. Change VERSION with every update.
const VERSION = 'blackjack-fedb835fa9-2';
const FILES = ["./", "BufferGeometryUtils.js", "GLTFLoader.js", "RoomEnvironment.js", "apple-touch-icon.png", "dealer.js", "icon-192.png", "icon-512.png", "icon-maskable.png", "index.html", "jost-500.woff2", "jost-600.woff2", "jost-700.woff2", "limelight.woff2", "manifest.webmanifest", "oscar.js", "people.js", "ruby.js", "three.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('blackjack-') && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
