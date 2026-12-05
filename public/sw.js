const CACHE_NAME = 'gendlez-pwa-v1';
const ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/logo-gendlez-v1.png',
  '/wordmark-gendlez-v1.png',
  '/favicon-gendlez-v1.png',
  '/favicon-32-gendlez-v1.png',
  '/pwa-icon-192-gendlez-v1.png',
  '/pwa-icon-512-gendlez-v1.png',
  '/apple-touch-icon-gendlez-v1.png',
];

self.addEventListener('push', (e) => {
  let payload = {};
  try {
    payload = e.data ? e.data.json() : {};
  } catch {
    payload = { body: e.data ? e.data.text() : '' };
  }
  const title = payload.title || 'Gendlez';
  const body = payload.body || 'Nova atualização do seu agendamento.';
  e.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/pwa-icon-192-gendlez-v1.png',
      badge: '/pwa-icon-192-gendlez-v1.png',
    })
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const c of clients) {
        if ('focus' in c) return c.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('/');
    })
  );
});

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)).catch(() => undefined).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/wpp-api/') ||
    url.pathname.startsWith('/ai-api/')
  ) {
    return;
  }
  const fetchReq =
    e.request.mode === 'navigate'
      ? new Request(e.request, { cache: 'no-store' })
      : e.request;

  e.respondWith(
    fetch(fetchReq)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('/index.html')))
  );
});
