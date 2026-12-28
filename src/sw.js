// Guarda la aplicación en los lentes para usarla sin internet. VERSION cambia en cada compilación.
const CACHE = 'campo-vr-/*VERSION*/', ARCHIVOS = ['./', 'manifest.webmanifest', 'icons/icono-192.png', 'icons/icono-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('campo-vr-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/.well-known/')) return;
  // Primero lo guardado: abre al instante. La versión nueva se baja sola y se usa la próxima vez
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
