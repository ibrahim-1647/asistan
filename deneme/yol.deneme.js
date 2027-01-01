// Sayfada kaza, park yeri ve yakıt giderini dener: node test/yol.deneme.js <site klasörü> [ekran.png]
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const dir = path.resolve(process.argv[2]), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(dir, path.basename(q.url.split('?')[0]) || 'index.html'); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const br = await chromium.launch(), bad = [];
  const p = await (await br.newContext({ viewport: { width: 393, height: 760 }, serviceWorkers: 'block', permissions: ['geolocation'], geolocation: { latitude: 41.01234, longitude: 29.05678, accuracy: 8 } })).newPage();
  p.on('pageerror', e => bad.push(String(e)));
  await p.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'bluetooth', { configurable: true, value: { requestDevice: async () => { throw new Error('yok'); } } });
    window.said = []; window.went = []; window.open = u => { went.push(u); return {}; };
    speechSynthesis.speak = u => { if (u.text) said.push(u.text); setTimeout(() => u.onend && u.onend(), 30); };
  });
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.click('#setup .x');
  await p.evaluate(() => { const b = [...document.querySelectorAll('nav button')].find(x => /Sohbet/.test(x.textContent)); if (b) b.click(); });
  const box = p.locator('input:visible').last(), ok = (v, t, x) => { console.log((v ? 'tamam ' : 'HATA  ') + t, x || ''); if (!v) process.exitCode = 1; };
  const ask = async t => { await p.evaluate(() => { said.length = 0; }); await box.fill(t); await box.press('Enter'); await p.waitForFunction(() => said.length, null, { timeout: 9000 }).catch(() => {}); await p.waitForTimeout(500); return p.evaluate(() => said.join(' ')); };
  let s = await ask('buraya park ettim'); ok(/Park yerini yazdım/.test(s), 'park yeri yazıldı', s);
  s = await ask('arabamı bul'); let w = await p.evaluate(() => went); ok(w.some(u => /dirflg=w&daddr=41\.012340%2C29\.056780/.test(u)), 'yürüyüş tarifi açıldı', w.join());
  s = await ask('500 liralık benzin aldım'); ok(/500 lira|beş yüz lira/i.test(s), 'yakıt yazıldı', s);
  s = await ask('kaza yaptım'); ok(/Yaralı var mı/.test(s), 'kaza adımları başladı', s);
  s = await ask('var'); await p.waitForSelector('#acil[open]', { timeout: 5000 }).catch(() => {});
  ok(await p.evaluate(() => { const a = document.querySelector('#acil[open] a'); return !!a && a.getAttribute('href') === 'tel:112' && a.getBoundingClientRect().height > 50; }), '112 düğmesi ekranda', s);
  await p.waitForTimeout(700); if (process.argv[3]) await p.screenshot({ path: process.argv[3] });
  ok(!bad.length, 'sayfa hatası yok', bad.join(' | '));
  await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
