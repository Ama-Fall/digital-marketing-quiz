'use strict';
/* Digital Marketing Study Guide service worker.
   Strategy: network-first for pages, scripts and styles so a new deploy is
   picked up immediately when online, with the cache as the offline fallback.
   Icons are cache-first (they rarely change).
   Bump VERSION whenever the precache list changes; old caches are deleted
   on activate. All paths are relative so this works under a GitHub Pages
   subpath such as /digital-marketing-quiz/. */
const VERSION = 'dmq-v13';
const PRECACHE = [
  '.',
  'index.html',
  'styles.css',
  'app.js',
  'data.js',
  'visuals.js',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
  'icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isIcon = /\.(png|svg|ico)$/.test(url.pathname);

  if (isIcon) {
    // Cache-first for icons.
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy));
        return res;
      }))
    );
    return;
  }

  // Network-first for HTML / JS / CSS / manifest, cache as offline fallback.
  // no-cache revalidates with the server, so GitHub Pages' 10-minute HTTP
  // cache cannot keep serving an old deploy after a publish.
  event.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() =>
      caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined))
    )
  );
});
