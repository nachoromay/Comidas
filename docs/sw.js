// Guarda solo el programa (no tus datos) para que la app abra sin internet.
const VERSION = 'comidas-2';
const ARCHIVOS = ['./', 'index.html', 'estilo.css', 'app.js', 'datos.js', 'calculo.js', 'plan.js', 'config.js', 'vendor/supabase.js', 'manifest.webmanifest', 'iconos/180.png', 'iconos/192.png', 'iconos/512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('comidas-') && x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;       // Supabase nunca pasa por acá
  e.respondWith(caches.open(VERSION).then(async (c) => (await c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
