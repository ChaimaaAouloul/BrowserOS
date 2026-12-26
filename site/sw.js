// The desktop used to live at this address and now lives in app/.
// This replaces its old service worker, which would otherwise keep showing it here.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    self.registration
      .unregister()
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((l) => l.forEach((c) => c.navigate(c.url))),
  ),
);
