// Telefonla konuşan ince katman. Android'de window.AndroidBridge, iPhone'da window.IosBridge, Bluetooth'lu tarayıcıda window.WebBridge (tarayici.js) vardır; hepsi aynı arayüzdür.
// Kabuk yoksa (tarayıcı) yalnızca deneme aracı, tarayıcı sesi ve varsa tarayıcı mikrofonu çalışır.
(function (g) {
  const N = g.AndroidBridge || g.IosBridge || g.WebBridge, h = {};
  const once = {};
  g.onNative = (type, d) => { (once[type] || h[type] || (() => {}))(d); };
  const P = g.Phone = { native: !!N, ios: !!(g.IosBridge || g.WebBridge), cannot: g.WebBridge ? g.WebBridge.cannot : g.IosBridge ? { volume: 'iPhone uygulamaların ses düzeyini değiştirmesine izin vermiyor. Yandaki tuşu kullan.' } : {}, on(t, f) { h[t] = f; } };

  if (N) {
    P.micReady = Promise.resolve(N.hears !== false);
    P.listen = () => N.listen();
    P.stopListening = () => N.stopListening();
    let done = null, seq = 0;
    P.speak = t => new Promise(r => { if (done) done(); const id = ++seq; const x = done = () => { clearTimeout(tm); if (done === x) done = null; r(); }; const tm = setTimeout(x, 24000 + t.length * 220); once.spoken = d => { if (+d === id) x(); }; N.speak(t, id); });
    P.hush = () => { N.hush(); if (done) done(); };
    if (N.pcmOpen) {
      // Parça parça gelen doğal ses
      let id = 0, over = null;
      const drop = () => { if (over) over(); over = null; };
      P.pcm = {
        open() { drop(); if (done) done(); id = ++seq; N.pcmOpen(id); },
        push: b => N.pcmPush(id, b),
        end: () => new Promise(r => { const mine = id, tm = setTimeout(() => x(), 90000), x = over = () => { clearTimeout(tm); if (over === x) over = null; r(); }; once.spoken = d => { if (+d === mine) x(); }; N.pcmEnd(mine); }),
        stop() { drop(); N.hush(); }
      };
      P.hush = () => { N.hush(); drop(); if (done) done(); };
      P.voices = () => JSON.parse(N.voices()); P.pickVoice = n => N.pickVoice(n); P.patience = ms => N.patience(ms);
      if (N.localVoice) { P.localVoice = v => N.localVoice(v); if (N.voiceGet) P.voiceGet = () => N.voiceGet(); }
      if (N.calls) { P.calls = (on, ask) => N.calls(on, !!ask); P.answer = yes => N.answerCall(yes); }
    }
    P.notify = (t, x, urgent) => N.notify(t, x, !!urgent);
    P.act = a => N.act(JSON.stringify(a));
    P.devices = () => N.devices();
    P.scan = () => N.scan();
    P.car = (t, x, rows, talking) => N.car(t, x, rows.join('\n'), talking);
    P.btSettings = () => N.btSettings();
    P.keep = (on, mic) => N.keep(on, !!mic);
    P.about = () => N.about ? JSON.parse(N.about()) : { phone: /iPhone OS ([\d_]+)/.exec(navigator.userAgent) ? 'iPhone, iOS ' + RegExp.$1.replace(/_/g, '.') : 'iPhone', app: 'iPhone sürümü' };
    if (N.wake) { P.wake = on => N.wake(on); if (N.wakeLevel) P.wakeLevel = l => N.wakeLevel(l); if (N.setCar) P.setCar = id => N.setCar(id);
      P.wakeNote = g.WebBridge ? 'Yalnızca bu sayfa ekranda açıkken dinler, ses telefonun içinde kalır. İlk açılışta 37 MB ses modeli bir kez iner.' : g.IosBridge ? 'Beklerken sesin telefonun içinde kalır. "Buyur" dedikten sonra söylediğini iPhone\'un ses tanıması yazıya çevirir, bunun için Apple\'a gidebilir.' : ''; }
    if (N.sound) { P.sound = () => JSON.parse(N.sound()); P.voice = (r, l) => N.voice(r, l); }
    P.has = (kind, name) => new Promise(r => { once.found = d => r(d); N.find(kind, name); });
    P.key = { get: () => N.getKey() || null, set: k => N.setKey(k || '') };
    P.location = () => new Promise(r => { const t = setTimeout(() => r(null), 12000); once.location = d => { clearTimeout(t); r(d); }; N.location(); });
    // Park yeri için kesin konum; kabuk desteklemiyorsa yaklaşık konumla yetin.
    P.place = () => N.place ? new Promise(r => { const t = setTimeout(() => r(null), 30000); once.place = d => { clearTimeout(t); r(d); }; N.place(); }) : P.location();
    // Cihazsız kullanım: telefonun hızı. Olaylar: hiz {kmh, acc}, hizYok 'denied' | 'off'. ask: izin yoksa sor.
    if (N.track) P.track = (on, ask) => N.track(!!on, !!ask);
    P.perms = () => N.perms ? JSON.parse(N.perms()) : {};
    if (N.pickTo) P.pickTo = true;
    if (N.messageState && N.messageState() !== 'none') P.messages = { state: () => N.messageState(), on: v => N.messages(v), reply: N.replyMessage ? (id, t) => N.replyMessage(id, t) : null };
    // Cam ve klima kartı: OBD2'den ayrı, ikinci bağlantı.
    if (N.modOpen) P.openModul = id => new Promise((ok, no) => {
      const hat = { send: s => N.modSend(s), close: () => N.modClose(), onData: null, onClose: null }, son = () => { delete once.modUp; delete once.modFail; };
      h.modData = s => hat.onData && hat.onData(s); h.modLost = () => hat.onClose && hat.onClose();
      once.modUp = () => { son(); ok(hat); }; once.modFail = e => { son(); no(new Error(e)); };
      N.modOpen(id);
    });
    P.open = dev => new Promise((ok, no) => {
      const link = { send: s => N.send(s), close: () => N.close(), onData: null };
      h.data = s => link.onData && link.onData(s);
      once.linkUp = () => { delete once.linkUp; delete once.linkFail; ok(link); };
      once.linkFail = e => { delete once.linkUp; delete once.linkFail; no(new Error(e)); };
      N.open(dev.id, dev.kind);
    });
    return;
  }

  const SR = g.SpeechRecognition || g.webkitSpeechRecognition;
  let rec = null, tts = null;
  const use = n => (g.claude && g.claude.use ? g.claude.use(n).catch(() => null) : Promise.resolve(null));
  use('tts').then(t => { tts = t; });
  P.sample = use('sample');
  P.micReady = Promise.resolve(!!SR);
  P.listen = () => {
    if (rec) rec.abort();
    const r = rec = new SR();
    r.lang = 'tr-TR'; r.interimResults = true;
    let got = '', err = '';
    r.onresult = e => { got = [...e.results].map(x => x[0].transcript).join(' '); if (e.results[e.results.length - 1].isFinal) return; if (h.partial) h.partial(got); };
    r.onerror = e => { err = e.error; };
    r.onend = () => { if (rec !== r) return; rec = null; if (got) h.heard(got); else h.listenEnd(/not-allowed|audio-capture|service-not-allowed/.test(err) ? 'denied' : 'silence'); };
    try { r.start(); } catch (e) { rec = null; h.listenEnd('denied'); }
  };
  P.stopListening = () => { if (rec) { const r = rec; rec = null; r.abort(); } };
  let stopWeb = null;
  P.speak = t => tts ? tts.speak(t, { language: 'tr' }).catch(() => {}) : new Promise(r => {
    const s = g.speechSynthesis;
    if (!s) return r();
    s.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = 'tr-TR'; u.voice = s.getVoices().find(v => /^tr/i.test(v.lang)) || null;
    const x = () => { clearTimeout(tm); r(); }, tm = setTimeout(x, 3000 + t.length * 130);
    stopWeb = x; u.onend = u.onerror = x; s.speak(u);
  });
  P.hush = () => { if (tts) tts.stop(); else if (g.speechSynthesis) g.speechSynthesis.cancel(); if (stopWeb) stopWeb(); };
  P.notify = P.keep = P.car = () => {};
  P.act = null; // tarayıcıda müzik ve harita açılamaz, app.js bunu açıkça söyler
  P.location = () => Promise.resolve(null);
})(window);
