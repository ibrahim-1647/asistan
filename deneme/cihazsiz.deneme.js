// İnternet sayfasında OBD2 cihazı olmadan kullanımı sahte konumla dener: node test/cihazsiz.deneme.js <site klasörü> [ekran.png]
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const dir = path.resolve(process.argv[2]), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(dir, path.basename(q.url.split('?')[0]) || 'index.html'); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/`, br = await chromium.launch(), bad = [], ok = (v, t, x) => { console.log((v ? 'tamam ' : 'HATA  ') + t, x || ''); if (!v) process.exitCode = 1; };
  const open = async izin => {
    const c = await br.newContext({ viewport: { width: 393, height: 760 }, deviceScaleFactor: 2, serviceWorkers: 'block', permissions: izin ? ['geolocation'] : [], geolocation: { latitude: 41.01, longitude: 29.05, accuracy: 5 } }), p = await c.newPage();
    p.on('pageerror', e => bad.push(String(e)));
    await p.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'bluetooth', { configurable: true, value: { requestDevice: async () => { throw new Error('yok'); } } });
      window.said = []; speechSynthesis.speak = u => { if (u.text) said.push(u.text); setTimeout(() => u.onend && u.onend(), 20); };
    });
    await p.goto(url); await p.click('#setup .x');
    await p.evaluate(() => { window.olay = []; const o = window.onNative; window.onNative = (t, d) => { if (/^hiz/.test(t)) olay.push([t, d]); o(t, d); }; });
    await p.evaluate(() => { const b = [...document.querySelectorAll('nav button')].find(x => /Sohbet/.test(x.textContent)); if (b) b.click(); });
    return { c, p };
  };
  const yaz = async (p, t) => { await p.evaluate(() => { said.length = 0; }); const i = p.locator('#text'); await i.fill(t); await i.press('Enter'); await p.waitForFunction(() => said.length, null, { timeout: 9000 }).catch(() => {}); await p.waitForTimeout(300); return p.evaluate(() => said.join(' ')); };
  const { c, p } = await open(true);
  let s = await yaz(p, 'obd cihazım yok'); ok(/cihazsız/.test(s), 'cihazsız kullanım açıldı', s);
  let lat = 41.01; for (let i = 0; i < 9; i++) { lat += 0.00018; await c.setGeolocation({ latitude: lat, longitude: 29.05, accuracy: 5 }); await p.waitForTimeout(1000); } // saniyede 20 metre
  const o = await p.evaluate(() => olay); ok(o.some(x => x[0] === 'hiz' && x[1].kmh > 50 && x[1].kmh < 90), 'hız geldi', JSON.stringify(o.slice(-2)));
  ok(o.every(x => x[0] !== 'hiz' || Object.keys(x[1]).sort().join() === 'acc,kmh'), 'konum sayfaya verilmedi');
  await p.evaluate(() => { document.querySelector('nav button').click(); }); await p.waitForTimeout(200);
  if (process.argv[3]) await p.screenshot({ path: process.argv[3] });
  const d = await p.evaluate(() => document.getElementById('dial').textContent.replace(/\s+/g, ' ')); ok(/telefondan/.test(d), 'kadran telefondan okuyor', d);
  await p.evaluate(() => { [...document.querySelectorAll('nav button')].find(x => /Sohbet/.test(x.textContent)).click(); });
  s = await yaz(p, 'arabada arıza var mı'); ok(/göremiyorum/.test(s), 'görmediği arızayı uydurmadı', s);
  const r = await open(false); await yaz(r.p, 'obd cihazım yok'); await r.p.waitForTimeout(700);
  ok(await r.p.evaluate(() => olay.some(x => x[0] === 'hizYok' && x[1] === 'denied')), 'izin yoksa söyledi', await r.p.evaluate(() => document.getElementById('dial').textContent.replace(/\s+/g, ' ')));
  ok(!bad.length, 'sayfa hatası yok', bad.join(' | '));
  await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
