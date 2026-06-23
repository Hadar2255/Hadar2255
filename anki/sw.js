'use strict';

/* ============================================================
 * sw.js — Service worker. Precaches the entire app shell + vendored
 * pdf.js on install and serves cache-first. The app needs no network
 * after install, so there is no network-update logic.
 *
 * IMPORTANT: bump CACHE_VERSION on every deployed change to any file
 * below — that is what forces iOS Safari to re-install the worker
 * and pick up the new files.
 * ========================================================== */

const CACHE_VERSION = 'anki-v1';

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/db.js',
  './js/srs.js',
  './js/cloze.js',
  './js/heuristics.js',
  './js/pdf-import.js',
  './js/decks.js',
  './js/import.js',
  './js/review-drafts.js',
  './js/study.js',
  './js/stats.js',
  './js/export.js',
  './js/app.js',
  './vendor/pdf.js',
  './vendor/pdf.worker.js',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((n) => n !== CACHE_VERSION).map((n) => caches.delete(n)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
