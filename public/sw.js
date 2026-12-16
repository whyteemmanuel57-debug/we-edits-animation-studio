/* ============================================================
   WE Edits Animation Studio · service worker (PWA)
   ------------------------------------------------------------
   Offline shell: the app's own files are cached so the studio
   opens without a network. Server APIs (voice / video convert)
   always go to the network — they can't work offline.

   To release an update: bump VERSION below. Old caches are
   deleted on activate, so users pick up new files next visit.
   ============================================================ */
const VERSION = 'we-edits-v7';
const PRECACHE = [
  '/',
  '/studio3d.html',
  '/styles.css',
  '/studio3d.css',
  '/manifest.webmanifest',
  '/icon.svg',
  '/js/audio.js',
  '/js/splitter.js',
  '/js/3d/studio.js',
  '/js/3d/viewer.js',
  '/js/3d/storyboard.js',
  '/js/3d/scriptParser.js',
  '/js/3d/phase4.js',
  '/js/3d/audioModes.js',
  '/js/3d/casting.js',
  '/js/3d/accessories.js',
  '/js/3d/charPreview.js',
  '/js/3d/props.js',
  '/js/3d/character.js',
  '/js/3d/characterGLB.js',
  '/js/3d/refimage.js',
  '/js/3d/animations.js',
  '/js/3d/materials.js',
  '/js/3d/environments.js',
  '/vendor/three/three.module.js',
  '/vendor/three/three.core.js',
  '/vendor/three/addons/controls/OrbitControls.js',
  '/vendor/three/addons/environments/RoomEnvironment.js',
  '/vendor/three/addons/loaders/GLTFLoader.js',
  '/vendor/three/addons/loaders/HDRLoader.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  /* server APIs: network only (voices, converters, assets) */
  if (url.pathname.startsWith('/api/')) return;

  /* navigations: network first, fall back to the cached shell */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => {
          const copy = r.clone();
          caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          return r;
        })
        .catch(() => caches.match(req).then((m) => m || caches.match('/studio3d.html')))
    );
    return;
  }

  /* static files: cache first, refresh quietly in the background */
  e.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((r) => {
          if (r && r.ok) {
            const copy = r.clone();
            caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return r;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
