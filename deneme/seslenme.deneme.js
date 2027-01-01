// "Hey asistan" bekleyişini Chromium'da kayıtlı sesle dener: node test/seslenme.deneme.js <site klasörü> <wav> <evet|hayir>
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const dir = path.resolve(process.argv[2]), wav = path.resolve(process.argv[3]), want = process.argv[4] === 'evet';
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(dir, path.normalize(u === '/' ? 'index.html' : u)); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': { html: 'text/html', js: 'text/javascript', css: 'text/css' }[f.split('.').pop()] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const br = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + wav] });
  const p = await (await br.newContext({ viewport: { width: 393, height: 760 }, serviceWorkers: 'block', permissions: ['microphone'] })).newPage();
  p.on('pageerror', e => console.log('sayfa hatası', String(e)));
  await p.addInitScript(() => { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; Object.defineProperty(Navigator.prototype, 'bluetooth', { configurable: true, value: { requestDevice: async () => { throw new Error('yok'); } } }); });
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.click('#setup .x');
  await p.evaluate(() => { const on = window.onNative; window.seen = []; window.onNative = (t, d) => { seen.push([t, d]); on(t, d); }; WebBridge.wake(true); });
  const on = await p.waitForFunction(() => seen.some(e => e[0] === 'wakeState' && e[1].kind === 'on'), null, { timeout: 60000 }).then(() => true, () => false);
  const woke = on && await p.waitForFunction(() => seen.some(e => e[0] === 'wake'), null, { timeout: want ? 25000 : 30000 }).then(() => true, () => false);
  console.log('dinledi', on, 'uyandı', woke, JSON.stringify(await p.evaluate(() => seen)));
  await br.close(); srv.close();
  if (!on || woke !== want) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
