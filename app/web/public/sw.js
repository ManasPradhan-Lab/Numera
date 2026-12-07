// Numera phone app service worker.
// - Keeps the screens' files so the app opens with a weak signal or none (network first, the kept copy when there is no signal).
//   On install it keeps the whole app (the page and every file it loads), not only what was opened.
// - The API is never kept here: figures must always be live. (The phone keeps the last figures it showed itself, marked with their time.)
// - Push: shows Numera's notifications; tapping one opens the app at the right screen.
// - Background sync: asks an open app to send the entries waiting on the phone.
const CACHE = 'numera-shell-v2';
const SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/icon.svg'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(SHELL).catch(() => {});
    try {   // the built page names its script and style files: keep them too
      const html = await (await fetch('/', { cache: 'no-store' })).text();
      const files = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m => m[1]);
      await c.addAll(files);
    } catch { /* offline install: kept as they load */ }
  })());
  self.skipWaiting();
});
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  // Hashed build files never change: the kept copy is used at once.
  if (u.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(e.request).then(m => m || fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })));
    return;
  }
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request).then(m => m || caches.match('/'))));
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Numera', {
    body: d.body || '', icon: '/icon-192.png', badge: '/icon-192.png', tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || '/#/m' },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/#/m', location.origin).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = all.find(c => new URL(c.url).origin === location.origin);
    if (open) { await open.focus(); return open.navigate ? open.navigate(url).catch(() => open.postMessage({ go: url })) : open.postMessage({ go: url }); }
    return self.clients.openWindow(url);
  })());
});

self.addEventListener('sync', e => {
  if (e.tag !== 'numera-queue') return;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => cs.forEach(c => c.postMessage('numera-flush'))));
});
