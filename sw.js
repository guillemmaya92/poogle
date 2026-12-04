// Poogle service worker: caches the app shell so it loads fast and installs as a PWA.
// Bump CACHE when the static files change.
const CACHE = 'poogle-v34';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './script.js',
  './products.js',
  './geo.js',
  './i18n.js',
  './locales/en.json',
  './locales/es.json',
  './locales/ca.json',
  './locales/it.json',
  './locales/nb.json',
  './locales/de.json',
  './locales/fr.json',
  './locales/zh-Hans.json',
  './locales/zh-Hant.json',
  './product.html',
  './product.js',
  './product.css',
  './toilet.webp',
  './toilet.png',
  './toilet_squat.webp',
  './toilet_squat.png',
  './products/poogle-tshirt-900.webp',
  './products/poogle-tshirt-900.jpg',
  './products/poogle-tshirt-160.webp',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './icons/favicon-16.png',
  './icons/logo-256.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;                 // chat requests (POST) always go to the network
  const url = new URL(req.url);

  // Own images: cache first (instant on repeat visits; bump CACHE when an image changes)
  if (url.origin === self.location.origin && /\.(png|webp|jpe?g|svg)$/i.test(url.pathname)) {
    e.respondWith(
      caches.match(req, { ignoreSearch: true }).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  // Other own files: network first (always fresh when online), cache as offline fallback
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))
        )
    );
    return;
  }

  // Google Fonts: cache first
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
            return res;
          })
      )
    );
  }
});
