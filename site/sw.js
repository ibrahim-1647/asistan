// Sayfa bir kez açıldıktan sonra internetsiz de açılsın. İnternet varsa hep yeni hali gelir.
const C = 'arac-d0c094037ce5', F = ['./', 'anthropic.js', 'app.js', 'bilgi.js', 'brain.js', 'chat.js', 'defter.js', 'dtc.js', 'index.html', 'kestirme.js', 'kurulum.js', 'logo.png', 'mesaj.js', 'obd.js', 'oku.js', 'platform.js', 'report.js', 'style.css', 'tanis.js', 'tarayici.js', 'voice.js', 'vosk.js', 'yardim.js', 'yol.js'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(F))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('arac-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.url.includes('/ses-tanima/') || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
