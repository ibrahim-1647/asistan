// Ses tanımayı Chromium'da kayıtlı bir Türkçe cümleyle dener ("Arabada arıza var mı?"): node deneme/mikrofon.deneme.js <site klasörü ya da https adresi>
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const live = /^https:/.test(process.argv[2]) && process.argv[2], dir = path.resolve(process.argv[2]);
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(dir, path.normalize(u === '/' ? 'index.html' : u)); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': { html: 'text/html', js: 'text/javascript', css: 'text/css' }[f.split('.').pop()] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const br = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + path.join(__dirname, 'soru.wav')] });
  const p = await (await br.newContext({ viewport: { width: 393, height: 760 }, serviceWorkers: 'block', permissions: ['microphone'] })).newPage();
  p.on('pageerror', e => console.log('sayfa hatası', String(e))); p.on('console', m => { if (m.type() === 'error') console.log('günlük', m.text()); });
  await p.addInitScript(() => {
    delete window.webkitSpeechRecognition; delete window.SpeechRecognition;
    Object.defineProperty(Navigator.prototype, 'bluetooth', { configurable: true, value: { requestDevice: async () => { throw new Error('yok'); } } });
  });
  await p.goto(live || `http://127.0.0.1:${srv.address().port}/`);
  await p.click('#setup .x');
  await p.evaluate(() => { const on = window.onNative; window.seen = []; window.onNative = (t, d) => { seen.push([t, d]); on(t, d); }; });
  const t0 = Date.now();
  await p.click('#mic');
  await p.waitForFunction(() => /Hazırım|inemedi/.test((document.getElementById('not') || {}).textContent || ''), null, { timeout: 90000 });
  console.log(await p.textContent('#not'), Date.now() - t0, 'ms');
  await p.click('#mic');
  const got = await p.waitForFunction(() => seen.find(e => e[0] === 'heard'), null, { timeout: 40000 }).then(h => h.jsonValue(), () => null);
  console.log('duyulan:', JSON.stringify(got), 'bütün olaylar:', JSON.stringify(await p.evaluate(() => seen.slice(-12))));
  await br.close(); srv.close();
  if (!got || !/arıza/.test(got[1])) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
