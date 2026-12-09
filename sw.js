'use strict';
/* VerseCheck service worker (version 1.5.1): cache-first for the app's own bundled files only.
   It never contacts any server except the app's own origin. */
var CACHE = 'versecheck-v1-5-1';  /* bump on every release */
var CORE = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'manifest.webmanifest',
  'data-isa.js',
  'icon-192.png',
  'icon-512.png'
];
var LATER = ['data-gen.js', 'data-deut.js'];  /* saved in the background after the page has loaded */
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(CORE.map(function (u) { return new Request(u, { cache: 'reload' }); }));
    })
  );
});
self.addEventListener('message', function (event) {
  if (event.data === 'skipWaiting') { self.skipWaiting(); return; }
  if (event.data !== 'cacheRest') { return; }
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return Promise.all(LATER.map(function (u) {
      return cache.match(u).then(function (hit) {
        if (hit) { return 0; }
        return cache.add(new Request(u, { cache: 'reload' })).then(function () { return 1; }, function () { return 0; });
      });
    })).then(function (added) {
      var fresh = added.reduce(function (a, b) { return a + b; }, 0);
      return Promise.all(LATER.map(function (u) { return cache.match(u); })).then(function (hits) {
        if (fresh > 0 && hits.every(Boolean)) {
          return self.clients.matchAll().then(function (cs) { cs.forEach(function (c) { c.postMessage('offline-ready'); }); });
        }
      });
    });
  }));
});
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k === CACHE ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});
self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') { return; }
  /* Answers come from this version's cache only. */
  event.respondWith(
    caches.open(CACHE).then(function (c) { return c.match(event.request, { ignoreSearch: true }); }).then(function (hit) {
      if (hit) { return hit; }
      if (event.request.mode === 'navigate') {
        return caches.open(CACHE).then(function (c) { return c.match('index.html'); });
      }
      return new Response('', { status: 404, statusText: 'Not in VerseCheck cache' });
    })
  );
});
