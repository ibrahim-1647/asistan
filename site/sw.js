// Sayfa bir kez açıldıktan sonra internetsiz de açılsın. İnternet varsa hep yeni hali gelir.
const C = 'arac-b51563737726', F = ['./', 'anthropic.js', 'app.js', 'bilgi.js', 'brain.js', 'chat.js', 'cihazsiz.js', 'cozum.js', 'defter.js', 'dtc.js', 'index.html', 'kestirme.js', 'kontrol.js', 'kural.js', 'kurulum.js', 'lisanslar.js', 'logo.png', 'masraf.js', 'mesaj.js', 'modul.js', 'obd.js', 'oku.js', 'paketler.js', 'platform.js', 'report.js', 'satis.js', 'style.css', 'tanis.js', 'tarayici.js', 'teshis.js', 'usta.js', 'voice.js', 'vosk.js', 'yardim.js', 'yol.js'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(F))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('arac-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.url.includes('/ses-tanima/') || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
