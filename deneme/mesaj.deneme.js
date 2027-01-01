// iPhone kabuğunu taklit ederek mesaj okuma, cevap ve kurulum rehberini, sonra internet sayfasında mesaj hazırlamayı dener: node test/mesaj.deneme.js <site klasörü> [ekran.png]
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const dir = path.resolve(process.argv[2]), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(dir, path.basename(q.url.split('?')[0]) || 'index.html'); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
function iphone() {
  window.said = []; window.acts = []; window.on = null; let st = 'off';
  const b = { getKey: () => '', setKey() {}, about: () => '{"phone":"deneme","app":"1.1"}', voices: () => '[]', sound: () => '{}', perms: () => '{"mic":true,"contacts":true}', messageState: () => st, messages: v => { window.on = v; }, act: j => acts.push(JSON.parse(j)),
    speak: (t, id) => { said.push(t); setTimeout(() => onNative('spoken', String(id)), 20); }, find: (k, n) => setTimeout(() => onNative('found', { names: /ayşe/i.test(n) ? ['Ayşe Yılmaz'] : [] }), 5) };
  for (const m of ['listen', 'stopListening', 'hush', 'notify', 'devices', 'scan', 'btSettings', 'open', 'send', 'close', 'keep', 'location', 'car', 'voice', 'localVoice', 'pickVoice', 'patience', 'pcmOpen', 'pcmPush', 'pcmEnd', 'wake', 'place']) b[m] = () => {};
  window.IosBridge = b; window.works = () => { st = 'on'; onNative('messageState', null); };
}
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/`, br = await chromium.launch(), bad = [], ok = (v, t, x) => { console.log((v ? 'tamam ' : 'HATA  ') + t, x || ''); if (!v) process.exitCode = 1; };
  const open = async init => { const p = await (await br.newContext({ viewport: { width: 393, height: 760 }, deviceScaleFactor: 2, serviceWorkers: 'block' })).newPage(); p.on('pageerror', e => bad.push(String(e))); await p.addInitScript(init); await p.goto(url); await p.click('#setup .x'); return p; };
  const until = (p, re) => p.waitForFunction(s => new RegExp(s).test(said.join(' ')), re, { timeout: 9000 }).then(() => p.evaluate(() => said.splice(0).join(' ')), () => p.evaluate(() => 'GELMEDİ: ' + said.join(' ')));
  const say = (p, t) => p.evaluate(t => { onNative('heard', t); }, t);
  const p = await open(iphone);
  await p.evaluate(() => { document.getElementById('msgOpt').checked = true; document.getElementById('msgOpt').onchange(); document.getElementById('msgs').showModal(); });
  await p.click('#msgPerm'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => document.getElementById('kestirme').open), 'kurulum adımları açıldı'); if (process.argv[3]) await p.screenshot({ path: process.argv[3] });
  await p.evaluate(() => works()); await p.waitForTimeout(1300);
  ok(await p.evaluate(() => /ulaşıyor/.test(document.querySelector('#kestirme .fine').textContent) && window.on === true), 'ilk mesajla kurulum tamamlandı');
  await p.evaluate(() => { document.getElementById('kestirme').close(); said.length = 0; onNative('message', { id: 'sms:Ayşe', from: 'Ayşe Yılmaz', app: 'sms', text: 'Ne zaman geliyorsun', can: true }); });
  let s = await until(p, 'Okuyayım mı'); ok(/Ayşe Yılmaz mesaj gönderdi/.test(s), 'mesaj haber verildi', s); await p.waitForTimeout(200);
  await say(p, 'evet'); s = await until(p, 'Cevap yazayım'); ok(/Ne zaman geliyorsun/.test(s), 'mesaj okundu', s); await p.waitForTimeout(200);
  await say(p, 'evet'); await until(p, 'yazıyorum'); await p.waitForTimeout(200);
  await say(p, 'on dakikaya oradayım'); s = await until(p, 'Göndereyim mi'); ok(/oradayım/.test(s), 'cevap okunup soruldu', s); await p.waitForTimeout(200);
  ok(await p.evaluate(() => !acts.some(a => a.type === 'message')), 'onaydan önce bir şey açılmadı');
  await say(p, 'gönder'); await p.waitForFunction(() => acts.some(a => a.type === 'message'), null, { timeout: 9000 }).catch(() => {});
  const a = await p.evaluate(() => acts.find(a => a.type === 'message')); ok(a && a.q === 'Ayşe Yılmaz' && a.app === 'sms' && /oradayım/.test(a.text), 'mesaj ekranı hazırlandı', JSON.stringify(a));
  // 1.2: kural kurma, tamirci, cam kartı ve iPhone'a uygun sözler
  for (const [söz, re, ad] of [['hararet 100 derecenin üstüne çıkınca haber ver', 'Kurayım mı', 'kural soruldu'], ['evet', 'Kurdum', 'kural kuruldu'], ['camları kapat', 'kart bağlı değil|kartı bağlı değil', 'cam için neden ve seçenek söylendi'], ['hayır', 'Tamam', 'seçenek kapandı'], ['tamirci bul', '.', 'tamirci arandı']]) {
    await p.evaluate(() => { said.length = 0; }); await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); const b = [...document.querySelectorAll('nav button')].find(x => /Sohbet/.test(x.textContent)); if (b) b.click(); });
    const i = p.locator('#text'); await i.fill(söz); await i.press('Enter'); s = await until(p, re); ok(!/^GELMEDİ/.test(s), ad, s); await p.waitForTimeout(500);
  }
  ok(await p.evaluate(() => acts.some(a => a.type === 'mapSearch')), 'harita açıldı', await p.evaluate(() => JSON.stringify(acts.slice(-2))));
  const w = await open(() => { Object.defineProperty(Navigator.prototype, 'bluetooth', { configurable: true, value: { requestDevice: async () => { throw new Error('yok'); } } }); window.said = []; speechSynthesis.speak = u => { if (u.text) said.push(u.text); setTimeout(() => u.onend && u.onend(), 20); }; });
  await w.evaluate(() => { window.acts = []; const o = WebBridge.act; WebBridge.act = j => { acts.push(JSON.parse(j)); }; });
  await w.waitForTimeout(600);
  await w.evaluate(() => { const b = [...document.querySelectorAll('nav button')].find(x => /Sohbet/.test(x.textContent)); if (b) b.click(); });
  const box = w.locator('input:visible').last(), type = async t => { await box.fill(t); await box.press('Enter'); }; // mikrofon kapalı, yazarak
  await type("Ayşe'ye mesaj yaz geliyorum"); s = await until(w, 'Göndereyim mi'); ok(/geliyorum/.test(s), 'sayfada mesaj soruldu', s); await w.waitForTimeout(200);
  await type('gönder'); await w.waitForFunction(() => acts.some(a => a.type === 'message'), null, { timeout: 9000 }).then(() => ok(true, 'sayfada mesaj hazırlandı'), () => ok(false, 'sayfada mesaj hazırlandı'));
  ok(!bad.length, 'sayfa hatası yok', bad.join(' | '));
  await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
