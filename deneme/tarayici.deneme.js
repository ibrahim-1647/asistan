// İnternet sayfasını Chromium'da, taklit Bluetooth OBD2 cihazıyla dener: node test/tarayici.deneme.js <site klasörü> [ekran.png]
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const dir = path.resolve(process.argv[2]), shot = process.argv[3];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(dir, path.basename(q.url.split('?')[0]) || 'index.html'); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
function fake() {
  const full = s => '0000' + s + '-0000-1000-8000-00805f9b34fb';
  class Ch extends EventTarget { constructor(u, p) { super(); this.uuid = full(u); this.properties = p; } async startNotifications() { return this; } }
  const rx = new Ch('fff1', { notify: true }), tx = new Ch('fff2', { write: true }); let buf = '', demo, writing = false;
  window.mockWrites = []; 
  tx.writeValueWithResponse = async b => {
    if (writing) throw new Error('üst üste yazma'); if (b.length > 20) throw new Error('uzun'); writing = true; await new Promise(r => setTimeout(r, 4)); writing = false;
    buf += new TextDecoder().decode(b); demo = demo || new DemoLink();
    let i; while ((i = buf.indexOf('\r')) >= 0) { const c = buf.slice(0, i).trim().toUpperCase(); buf = buf.slice(i + 1); mockWrites.push(c); const o = new TextEncoder().encode(demo.reply(c) + '\r\r>'); for (let k = 0; k < o.length; k += 20) { rx.value = new DataView(o.slice(k, k + 20).buffer); rx.dispatchEvent(new Event('characteristicvaluechanged')); } }
  };
  const dev = new EventTarget(); dev.id = 'x1'; dev.name = 'OBDII';
  const s = { uuid: full('fff0'), getCharacteristics: async () => [rx, tx] };
  dev.gatt = { connect: async () => ({ getPrimaryServices: async () => [s] }), disconnect() {} };
  window.mockDev = dev;
  Object.defineProperty(Navigator.prototype, 'bluetooth', { configurable: true, value: { requestDevice: async o => { if (!o.optionalServices.includes(full('fff0'))) throw new Error('servis izni yok'); return dev; } } });
}
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/`, br = await chromium.launch(), bad = [];
  const open = async setup => { const c = await br.newContext({ viewport: { width: 393, height: 760 }, deviceScaleFactor: 2, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => bad.push(String(e))); await p.addInitScript(setup); await p.goto(url); return p; };
  const ok = (v, t) => { console.log((v ? 'tamam ' : 'HATA  ') + t); if (!v) process.exitCode = 1; };
  const p = await open(fake);
  await p.click('#setup .x');
  await p.click('#conn'); await p.click('#scan');
  await p.click('#sheet button:has-text("OBDII")');
  await p.waitForFunction(() => /\d/.test(document.querySelector('#speed').textContent) && document.querySelector('#connText').textContent !== 'Bağlan', null, { timeout: 30000 });
  ok(true, 'bağlandı ve canlı veri geldi: ' + await p.textContent('#speed') + ' km/sa, ' + await p.textContent('#rpmText'));
  await p.waitForFunction(() => mockWrites.includes('03'), null, { timeout: 20000 }).then(() => ok(true, 'arıza sorgusu gitti'), () => ok(false, 'arıza sorgusu gitti'));
  if (shot) await p.screenshot({ path: shot });
  await p.evaluate(() => mockDev.dispatchEvent(new Event('gattserverdisconnected')));
  await p.waitForFunction(n => mockWrites.length > n, await p.evaluate(() => mockWrites.length), { timeout: 30000 }).then(() => ok(true, 'kopunca yeniden bağlandı'), () => ok(false, 'kopunca yeniden bağlandı'));
  ok(!bad.length, 'sayfa hatası yok ' + bad.join(' | '));
  await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
