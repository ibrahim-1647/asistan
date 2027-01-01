// İnternet sayfası kabuğu: uygulama, Bluetooth'a bağlanabilen bir tarayıcıda (iPhone'da Bluefy) açılınca Android ve iPhone kabuklarının yerini tutar.
// Yöntemler ve olaylar platform.js'teki köprüyle aynıdır. Telefonlara kurulan uygulamada bu dosya hiçbir şey yapmaz.
(function (g) {
  if (g.AndroidBridge || g.IosBridge) return;
  const site = location.protocol === 'https:' && g.top === g;
  if (!g.navigator.bluetooth || !g.navigator.bluetooth.requestDevice) { if (site && /iPhone|iPad/.test(navigator.userAgent)) addEventListener('DOMContentLoaded', guide); return; }

  const emit = (t, d) => g.onNative(t, d === undefined ? null : d);
  const full = s => '0000' + s + '-0000-1000-8000-00805f9b34fb';
  // Yaygın OBD2 cihazlarının servisi, okuma ve yazma kanalı. Tarayıcı yalnızca burada adı geçen servisleri açar.
  const KNOWN = [[full('fff0'), full('fff1'), full('fff2')], [full('ffe0'), full('ffe1'), full('ffe1')], [full('18f0'), full('2af0'), full('2af1')],
    ['e7810a71-73ae-499d-8c15-faa9aef0c3f2', 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f', 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f'],
    ['49535343-fe7d-4ae5-8fa9-9fafd205e455', '49535343-1e4d-4bd9-ba61-23c647249616', '49535343-8841-43f4-a8d4-ecbe34729bb3']];
  const seen = new Map(), row = d => ({ id: d.id, name: d.name || '', kind: 'ble' });
  const reads = c => c.properties.notify || c.properties.indicate, writes = c => c.properties.write || c.properties.writeWithoutResponse;
  let link = null; // { dev, rx, tx, chain, gone, got }

  function drop(l) {
    if (link === l) link = null;
    l.dev.removeEventListener('gattserverdisconnected', l.gone);
    if (l.rx) l.rx.removeEventListener('characteristicvaluechanged', l.got);
    try { l.dev.gatt.disconnect(); } catch (e) { /* zaten kopuk */ }
  }
  function lost(l, why) { if (link !== l) return; drop(l); emit('linkFail', why); emit('linkLost', why); }
  const limit = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('süre')), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); }); });

  async function channels(server) {
    const list = await server.getPrimaryServices(), all = [];
    for (const s of list) { const c = await s.getCharacteristics().catch(() => []); all.push([s.uuid, c]); emit('linkInfo', 'servis ' + [s.uuid, ...c.map(x => x.uuid + (reads(x) ? 'o' : '') + (writes(x) ? 'y' : ''))].join(' ')); }
    for (const [s, r, w] of KNOWN) for (const [u, c] of all) {
      const a = u === s && c.find(x => x.uuid === r && reads(x)), b = u === s && c.find(x => x.uuid === w && writes(x));
      if (a && b) return [a, b];
    }
    for (const [, c] of all) { const a = c.find(reads), b = c.find(writes); if (a && b) return [a, b]; }
    return null;
  }

  async function open(id) {
    if (link) drop(link);
    let dev = seen.get(id);
    if (!dev && navigator.bluetooth.getDevices) dev = (await navigator.bluetooth.getDevices().catch(() => [])).find(d => d.id === id);
    if (!dev) { emit('linkFail', 'Tarayıcı her açılışta cihazı yeniden seçmeni istiyor. OBD2 düğmesine bas, "Yakındaki cihazları ara"dan cihazını seç.'); return; }
    seen.set(id, dev);
    const l = link = { dev, chain: Promise.resolve() }, dec = new TextDecoder('latin1');
    l.gone = () => lost(l, 'Cihazla bağlantı koptu.');
    l.got = e => { if (link === l) emit('data', dec.decode(e.target.value)); };
    dev.addEventListener('gattserverdisconnected', l.gone);
    try {
      const ch = await limit(dev.gatt.connect().then(channels), 20000);
      if (link !== l) return;
      if (!ch) { lost(l, 'Bu cihaz bir OBD2 cihazına benzemiyor.'); return; }
      [l.rx, l.tx] = ch;
      l.rx.addEventListener('characteristicvaluechanged', l.got);
      await limit(l.rx.startNotifications(), 8000);
      if (link === l) emit('linkUp');
    } catch (e) { lost(l, 'Cihaza bağlanamadım. Cihaz takılı mı, kontak açık mı diye bak.'); }
  }

  function send(s) {
    const l = link, b = new TextEncoder().encode(s);
    if (!l || !l.tx) return;
    for (let i = 0; i < b.length; i += 20) {
      const part = b.slice(i, i + 20);
      l.chain = l.chain.then(() => link !== l ? null : l.tx.properties.write ? (l.tx.writeValueWithResponse || l.tx.writeValue).call(l.tx, part) : (l.tx.writeValueWithoutResponse || l.tx.writeValue).call(l.tx, part)).catch(() => lost(l, 'Cihaza yazamadım, bağlantı koptu.'));
    }
  }

  function scan() {
    navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: KNOWN.map(k => k[0]) }).then(d => { seen.set(d.id, d); emit('devices', [row(d)]); emit('scanEnd', 'Cihazını bulduk, bağlanmak için adına dokun.'); },
      e => emit('scanEnd', e && e.name === 'NotFoundError' ? 'Cihaz seçilmedi. OBD2 cihazın listede yoksa kontağı açıp yeniden ara.' : 'Bluetooth açılamadı. Bluetooth açık mı, tarayıcının Bluetooth izni var mı diye bak.'));
  }

  // Konuşma: telefonun kendi Türkçe sesi. iPhone ilk sesi ancak ekrana dokununca çıkarır.
  const S = g.speechSynthesis;
  let now = null;
  const endTalk = () => { if (now) { const n = now; now = null; clearTimeout(n.tm); emit('spoken', String(n.id)); } };
  function speak(t, id) {
    now = null;
    if (!S) { emit('spoken', String(id)); return; }
    S.cancel();
    const u = new SpeechSynthesisUtterance(t), n = now = { id, u };
    u.lang = 'tr-TR';
    u.voice = S.getVoices().find(v => /^tr/i.test(v.lang)) || null;
    n.tm = setTimeout(() => { if (now === n) endTalk(); }, 4000 + t.length * 130);
    u.onend = u.onerror = () => { if (now === n) endTalk(); };
    S.speak(u);
  }
  if (S) addEventListener('pointerdown', () => { if (!now) S.speak(new SpeechSynthesisUtterance('')); }, { once: true });

  // Dinleme: her tarayıcıda yok.
  const SR = g.SpeechRecognition || g.webkitSpeechRecognition;
  let rec = null, patience = 2200;
  function stopListening() { if (ear) ear.stop(); const r = rec; rec = null; if (r) try { r.abort(); } catch (e) { /* başlamamış */ } }
  function listen() {
    stopListening();
    if (!SR) { vosk(); return; }
    const r = rec = new SR(); let got = '', err = '', tm;
    r.lang = 'tr-TR'; r.interimResults = true; r.continuous = true;
    const wait = ms => { clearTimeout(tm); tm = setTimeout(() => { try { r.stop(); } catch (e) { /* bitti */ } }, ms); };
    r.onresult = e => { if (rec !== r) return; got = [...e.results].map(x => x[0].transcript).join(' ').trim(); emit('partial', got); wait(patience); };
    r.onerror = e => { err = e.error; };
    r.onend = () => { clearTimeout(tm); if (rec !== r) return; rec = null; if (got) emit('heard', got); else emit('listenEnd', /not-allowed|service/.test(err) ? 'denied' : err === 'network' ? 'network' : 'silence'); };
    wait(12000);
    try { r.start(); } catch (e) { clearTimeout(tm); rec = null; emit('listenEnd', 'missing'); }
  }

  // Tarayıcıda ses tanıma yoksa (Bluefy gibi) Vosk sayfanın içinde çalışır. Türkçe model bir kez iner, sonra telefonda kalır; ses dışarı gitmez.
  const MODEL = 'ses-tanima/tr.tar.gz';
  let ear = null, model = null, state = '', ctx = null, hearing = 0;
  function note(t, ms) {
    let n = document.getElementById('not');
    if (!n) { n = document.createElement('div'); n.id = 'not'; n.setAttribute('role', 'status'); n.popover = 'manual'; document.body.append(n); }
    n.textContent = t; n.hidden = false;
    if (n.showPopover) { if (n.matches(':popover-open')) n.hidePopover(); n.showPopover(); } // açık pencerelerin de üstünde dursun
    clearTimeout(note.tm); if (ms) note.tm = setTimeout(() => { n.hidden = true; if (n.hidePopover) n.hidePopover(); }, ms);
  }
  const script = src => new Promise((ok, no) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => no(new Error(src)); document.head.append(e); });
  let loading = null;
  const prepare = () => loading || (loading = load().finally(() => { loading = null; }));
  async function load() {
    state = 'loading';
    note('Konuşmanı anlamayı öğreniyorum. Bir kez yaklaşık 35 MB iner, birkaç dakika sürebilir.');
    try {
      await script('vosk.js');
      model = await limit(g.Vosk.createModel(new URL(MODEL, location.href).href), 300000);
      state = 'ready';
      note('Hazırım. Mavi düğmeye bas ve konuş.', 6000);
    } catch (e) { state = ''; note('Ses tanıma inemedi. İnternetini kontrol edip mavi düğmeye yeniden bas. Yazarak da sorabilirsin.', 9000); }
  }
  async function vosk() {
    const mine = ++hearing, mic = navigator.mediaDevices;
    if (!ctx) { ctx = new (g.AudioContext || g.webkitAudioContext)(); } // dokunuşun içinde açılmalı, yoksa iPhone sessiz bırakır
    ctx.resume();
    let over = false, stream, node, src, rec, tm, done = '';
    const close = () => { over = true; clearTimeout(tm); if (node) { node.onaudioprocess = null; node.disconnect(); src.disconnect(); } if (stream) stream.getTracks().forEach(t => t.stop()); if (rec) rec.remove(); if (ear === me) ear = null; };
    const me = ear = { stop() { hearing++; close(); } };
    try { stream = await mic.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } }); }
    catch (e) { if (over) return; close(); emit('listenEnd', 'denied'); return; }
    if (over || mine !== hearing) { close(); return; }
    if (!model) { close(); if (state !== 'loading') prepare(); emit('listenEnd', 'preparing'); return; }
    const finish = () => { if (over) return; const t = (done || me.part || '').trim(); close(); if (t) emit('heard', t); else emit('listenEnd', 'silence'); };
    const wait = ms => { clearTimeout(tm); tm = setTimeout(finish, ms); };
    rec = new model.KaldiRecognizer(ctx.sampleRate);
    rec.on('partialresult', m => { const t = m.result.partial; if (over || !t || t === me.part) return; me.part = t; emit('partial', (done + ' ' + t).trim()); wait(patience); });
    rec.on('result', m => { if (over || !m.result.text) return; done = (done + ' ' + m.result.text).trim(); me.part = ''; emit('partial', done); wait(Math.min(patience, 1200)); });
    src = ctx.createMediaStreamSource(stream);
    node = ctx.createScriptProcessor(4096, 1, 1);
    node.onaudioprocess = e => { if (!over) rec.acceptWaveform(e.inputBuffer); };
    src.connect(node); node.connect(ctx.destination); // çıkışa bağlanmazsa Safari çalıştırmaz, çıkan ses boştur
    wait(12000);
  }

  // "Hey asistan": aynı ses tanıma, yalnızca bu sözü bekler. Benzer sözler ayrıca sayılır ki onlarla yanlış uyanmasın.
  const LIKE = ['hey', 'asistan', 'sistem', 'hey sistem', 'hasan', 'hey hasan', 'arkadaşlar', 'hey arkadaşlar', 'istasyon', 'istasyonda', 'hastane', 'hastaneye', 'hayır', 'istemiyorum', 'pakistan', 'destan', 'resmi', 'haydi', 'millet', 'hey millet', 'asistanım', 'asistanın', 'asistanı', 'bir asistan', 'bu asistan'];
  let watch = null;
  const wakeSay = (kind, text) => emit('wakeState', { kind, text });
  async function wake(on) {
    if (watch) { const w = watch; watch = null; w(); }
    if (!on) return;
    let over = false, stream, node, src, rec, touch;
    const close = watch = () => { over = true; if (touch) removeEventListener('pointerdown', touch); if (node) { node.onaudioprocess = null; node.disconnect(); src.disconnect(); } if (stream) stream.getTracks().forEach(t => t.stop()); if (rec) rec.remove(); };
    const fail = t => { if (over) return; close(); watch = null; wakeSay('error', t); };
    if (!ctx) ctx = new (g.AudioContext || g.webkitAudioContext)();
    if (!model) { wakeSay('wait', 'Türkçe ses modeli iniyor'); await prepare(); if (over) return; if (!model) { fail('Ses modeli inemedi. İnterneti kontrol edip tekrar aç.'); return; } }
    ctx.resume();
    if (ctx.state !== 'running') { // iPhone, sayfa açılınca ekrana dokunulmadan dinletmez
      wakeSay('wait', 'Başlamam için ekrana bir kez dokun');
      await new Promise(r => { touch = () => ctx.resume().then(r, r); addEventListener('pointerdown', touch); ctx.addEventListener('statechange', () => { if (ctx.state === 'running') r(); }); });
      removeEventListener('pointerdown', touch); touch = null;
      if (over) return;
    }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } }); }
    catch (e) { fail('Mikrofon izni yok. Tarayıcının mikrofon iznini aç.'); return; }
    if (over) { stream.getTracks().forEach(t => t.stop()); return; }
    rec = new model.KaldiRecognizer(ctx.sampleRate, JSON.stringify(['hey asistan', ...LIKE, '[unk]']));
    rec.setWords(true);
    rec.on('result', m => {
      const r = m.result;
      if (over || !/(^| )hey asistan( |$)/.test(r.text) || !(r.result || []).some(w => w.word === 'asistan' && w.conf >= 0.9)) return;
      close(); watch = null; emit('wake');
    });
    src = ctx.createMediaStreamSource(stream);
    node = ctx.createScriptProcessor(4096, 1, 1);
    node.onaudioprocess = e => { if (!over) rec.acceptWaveform(e.inputBuffer); };
    src.connect(node); node.connect(ctx.destination);
    wakeSay('on', 'Dinliyor');
  }

  const go = u => { if (!g.open(u, '_blank')) location.href = u; };
  // Tarayıcı aramayı kendiliğinden açmayabilir; düğme ekranda kalsın.
  function help112() {
    let d = document.getElementById('acil');
    if (!d) {
      d = document.createElement('dialog'); d.id = 'acil';
      d.innerHTML = '<h2>Acil yardım</h2><a href="tel:112">112\'yi ara</a><p>Düğme çalışmazsa telefonun arama ekranından 112\'yi kendin ara.</p><button type="button">Kapat</button>';
      d.querySelector('button').onclick = () => d.close();
      document.body.append(d);
    }
    if (!d.open) d.showModal();
    location.href = 'tel:112';
  }
  function act(j) {
    const a = JSON.parse(j), q = encodeURIComponent(a.q || '');
    if (a.type === 'playSearch') go('https://music.apple.com/search?term=' + q);
    else if (a.type === 'navigate') go(`https://maps.apple.com/?dirflg=${a.mode === 'w' ? 'w' : 'd'}&daddr=` + q);
    else if (a.type === 'emergency') help112();
    else if (a.type === 'message') location.href = a.app === 'whatsapp' ? 'https://wa.me/?text=' + encodeURIComponent(a.text || '') : 'sms:?&body=' + encodeURIComponent(a.text || '');
    else if (a.type === 'mapSearch') go('https://maps.apple.com/?q=' + q);
    else if (a.type === 'permission' && /^(location|gps)$/.test(a.q)) track(true, true);
    else if (a.type === 'keyPage') go('https://aistudio.google.com/apikey');
    else if (a.type === 'share') (navigator.share ? navigator.share({ text: a.q }) : navigator.clipboard.writeText(a.q)).catch(() => {});
  }

  // Cihazsız kullanım: hız telefonun konumundan. Konumun kendisi buradan çıkmaz. Sayfa ekranda değilken ölçülemez.
  let iz = 0, izNo = null, izinVar = false;
  function track(on, ask) {
    const geo = navigator.geolocation, n = ++iz;
    if (izNo !== null) { geo.clearWatch(izNo); izNo = null; }
    if (!on) return;
    if (!geo) { emit('hizYok', 'off'); return; }
    let son = null;
    const basla = () => {
      if (n !== iz) return;
      izNo = geo.watchPosition(p => {
        if (n !== iz) return;
        izinVar = true;
        const c = p.coords; let v = typeof c.speed === 'number' && c.speed >= 0 ? c.speed * 3.6 : null;
        if (v === null && son) {
          const s = (p.timestamp - son.t) / 1000, r = Math.PI / 180, x = (c.longitude - son.lon) * r * Math.cos(c.latitude * r), y = (c.latitude - son.lat) * r;
          if (s >= 0.5 && s < 10) v = Math.hypot(x, y) * 6371000 / s * 3.6;
        }
        son = { t: p.timestamp, lat: c.latitude, lon: c.longitude };
        emit('hiz', { kmh: v === null ? null : Math.round(v * 10) / 10, acc: Math.round(c.accuracy) });
      }, e => { if (n === iz && (e.code === 1 || (e.code === 2 && !son))) { track(false); emit('hizYok', e.code === 1 ? 'denied' : 'off'); } }, { enableHighAccuracy: true, maximumAge: 0 });
    };
    if (ask || izinVar) { basla(); return; }
    // İzin penceresi kendiliğinden açılmasın; önce verilmiş mi bak.
    const yok = () => { if (n === iz) emit('hizYok', 'denied'); };
    if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'geolocation' }).then(s => s.state === 'granted' ? basla() : yok(), yok); else yok();
  }

  // Sürerken ekran kapanmasın.
  let lock = null, want = false;
  const hold = () => { if (want && !lock && !document.hidden && navigator.wakeLock) navigator.wakeLock.request('screen').then(l => { lock = l; l.addEventListener('release', () => { lock = null; }); if (!want) l.release(); }).catch(() => {}); };
  document.addEventListener('visibilitychange', hold);

  const no = 'İnternet sayfası bunu yapamıyor, telefona kurulan uygulama gerekiyor.';
  g.WebBridge = {
    cannot: { volume: 'İnternet sayfası telefonun sesini değiştiremez. Yandaki tuşu kullan.', media: no, alarm: no, messages: 'İnternet sayfası gelen mesajları okuyamaz. SMS\'leri telefona kurulan uygulama okuyabilir.' },
    pickTo: true,
    hears: !!(SR || (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && g.WebAssembly)), listen, stopListening, speak, hush() { now = null; if (S) S.cancel(); }, patience(ms) { patience = ms; },
    scan, devices() { emit('devices', [...seen.values()].map(row)); }, open(id) { open(id); }, send, close() { if (link) drop(link); }, act, track,
    notify() {}, car() {}, btSettings() {}, keep(on) { want = on; if (on) hold(); else if (lock) lock.release(); },
    find(kind) { emit('found', { error: kind === 'contact' ? 'İnternet sayfası rehberi göremez, numarayı telefondan araman gerekiyor.' : no }); },
    location() { if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => emit('location', { lat: p.coords.latitude, lon: p.coords.longitude }), () => emit('location'), { maximumAge: 600000, timeout: 10000 }); else emit('location'); },
    place() { if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => emit('place', { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }), () => emit('place', null), { enableHighAccuracy: true, maximumAge: 15000, timeout: 25000 }); else emit('place', null); },
    getKey() { try { return localStorage.getItem('sohbetAnahtari') || ''; } catch (e) { return ''; } },
    setKey(k) { try { if (k) localStorage.setItem('sohbetAnahtari', k); else localStorage.removeItem('sohbetAnahtari'); } catch (e) { /* gizli pencere */ } },
    about() { const m = /iPhone OS ([\d_]+)/.exec(navigator.userAgent); return JSON.stringify({ phone: m ? 'iPhone, iOS ' + m[1].replace(/_/g, '.') : 'Tarayıcı', app: 'internet sayfası' }); }
  };
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && g.WebAssembly) g.WebBridge.wake = on => { wake(on); };
  if (site && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); // arabada internet yokken de açılsın

  // Bluetooth'u olmayan tarayıcı (Safari, Chrome): hangi uygulamayla açılacağını anlat.
  function guide() {
    const b = document.createElement('div');
    b.className = 'bluefy';
    b.innerHTML = '<p><b>Araca bağlanmak için bu sayfayı Bluefy\'de aç.</b> Safari arabanın cihazına bağlanamıyor, Bluefy ücretsiz ve bağlanıyor.</p><a href="https://apps.apple.com/app/id1492822055">1. Bluefy\'yi indir</a><button type="button">2. Bu adresi kopyala</button><p>3. Bluefy\'yi aç, adresi üstteki kutuya yapıştır.</p>';
    b.querySelector('button').onclick = e => navigator.clipboard.writeText(location.href).then(() => { e.target.textContent = 'Kopyalandı'; }, () => { e.target.textContent = location.href; });
    document.querySelector('main').prepend(b);
  }
})(window);
