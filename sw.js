// Service worker: l'interfaccia funziona offline; i dati meteo vanno sempre
// in rete e, se la rete manca, si usa l'ultima risposta salvata.
const SHELL = 'sumisura-shell-v1';
const DATA = 'sumisura-data-v1';
const FILES = [
  './', 'index.html', 'css/styles.css', 'manifest.webmanifest', 'icons/icon.svg',
  'js/app.js', 'js/api.js', 'js/charts.js', 'js/format.js', 'js/icons.js',
  'js/insights.js', 'js/store.js', 'js/weather-codes.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k !== SHELL && k !== DATA).map((k) => caches.delete(k)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname.endsWith('open-meteo.com')) {
    e.respondWith(fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(DATA).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then((r) => r || Response.error())));
    return;
  }
  if (url.origin === location.origin) {
    // rete prima, cache come riserva: gli aggiornamenti arrivano subito
    e.respondWith(fetch(e.request).then((res) => {
      const copy = res.clone(); caches.open(SHELL).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  }
});
