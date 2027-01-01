{
  const $ = id => document.getElementById(id);
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; };
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  let guide = null, hearing = null;
  const log = new Defter(store);
  const road = new Yol(store, { place: () => Phone.place ? Phone.place() : Promise.resolve(null), odo: () => log.odo() });
  let state = 'off', link = null, demo = null, micOk = false, listening = false, busy = 0;

  // Kadran
  const pt = (a, r) => { const x = (a - 90) * Math.PI / 180; return [160 + r * Math.cos(x), 150 + r * Math.sin(x)]; };
  const arc = (a0, a1, r) => { const [x, y] = pt(a0, r), [X, Y] = pt(a1, r); return `M${x} ${y}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${X} ${Y}`; };
  const MAX = 220, ang = v => -120 + 240 * Math.min(v, MAX) / MAX;
  $('ticks').innerHTML = [0, 40, 80, 120, 160, 200].map(v => { const [x, y] = pt(ang(v), 92); return `<text x="${x}" y="${y}">${v}</text>`; }).join('');
  $('rail').setAttribute('d', arc(-120, 120, 116));
  $('rail2').setAttribute('d', arc(-120, 120, 136));

  const READS = [
    ['Motor', () => car.get('coolant'), v => Math.round(v) + '°C', v => v >= 106, 'coolant'],
    ['Yakıt', () => car.get('fuel'), v => '%' + Math.round(v), v => v < 12, 'fuel'],
    ['Akü', () => car.get('volt'), v => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',') + ' V', v => v < 11.8, 'volt'],
    ['Dışarı', () => car.get('outside'), v => Math.round(v) + '°C', () => false, 'outside']
  ];
  $('reads').append(...READS.map(r => { const d = el('div'); d.append(el('dt', '', r[0]), el('dd', '', '–')); return d; }));

  // OBD2 cihazı olmadan kullanım: hız telefonun konumundan gelir, motor verisi hiç gösterilmez.
  const surus = new Surus();
  let izde = false, izHata = '', izDeneme = null;
  const yalin = () => store.get('cihazsiz') === true && state !== 'connected' && state !== 'connecting';
  const hizi = () => state === 'connected' ? car.get('speed') : yalin() ? surus.hiz : undefined;
  const seyir = () => state === 'connected' || (yalin() && (inCar || surus.suruyor));
  const sureKisa = ms => { const d = Math.round(ms / 60000); return d < 60 ? d + ' dk' : `${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}`; };
  const YALIN = [
    ['Bugün', () => { const k = log.today().km; return (k < 10 ? String(Math.round(k * 10) / 10).replace('.', ',') : Math.round(k)) + ' km'; }],
    ['Yolda', () => sureKisa(log.today().ms)],
    ['Dışarı', () => sky && Date.now() - skyAt < 3600000 ? Math.round(sky.temp) + '°C' : '–'],
    ['Bakım', () => { const d = log.due(); return d.length ? (d[0].now.late ? 'geçti' : 'yakın') : log.list().some(x => x.now) ? 'tamam' : 'yaz'; }, v => v === 'geçti']
  ];
  const izNotu = () => izHata === 'denied' ? 'konum izni kapalı' : izHata === 'off' ? 'konum kapalı' : !Phone.track && !izDeneme ? 'hız alınamıyor' : surus.hiz === undefined ? 'konum bekleniyor' : 'telefondan';

  function paint() {
    const live = state === 'connected', az = yalin(), sp = hizi(), rp = live ? car.get('rpm') : undefined;
    $('speed').textContent = sp === undefined ? '–' : Math.round(sp);
    $('needle').style.transform = `rotate(${ang(sp || 0)}deg)`;
    $('spArc').setAttribute('d', sp > 1 ? arc(-120, ang(sp), 116) : '');
    document.body.classList.toggle('yalin', az);
    $('rpmText').textContent = az ? izNotu() : rp === undefined ? '– devir' : (Math.round(rp / 50) * 50) + ' devir';
    const f = Math.min((rp || 0) / 7000, 1);
    $('rpmArc').setAttribute('d', f > .01 ? arc(-120, -120 + 240 * f, 136) : '');
    $('rpmArc').classList.toggle('hi', rp > 5500);
    READS.forEach((r, i) => {
      const v = live ? r[1]() : undefined, d = $('reads').children[i], Y = az && YALIN[i];
      d.firstChild.textContent = (Y || r)[0];
      if (Y) { const x = Y[1](); d.lastChild.textContent = x; d.classList.toggle('bad', !!(Y[2] && Y[2](x))); return; }
      d.lastChild.textContent = v !== undefined ? r[2](v) : live && car.lacks(r[4]) ? 'yok' : '–';
      d.classList.toggle('bad', v !== undefined && r[3](v));
    });
  }
  const ICON = { ok: 'M12 3l8 3v6c0 4.5-3.3 7.8-8 9-4.7-1.2-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5', bad: 'M12 4 2.8 19.5h18.4zM12 10v4.5M12 17.2v.1', off: 'M7 7l10 10-5 4V3l5 4L7 17' };
  const LEVEL = ['', 'Acil değil', 'Yakında servise göster', 'Hemen dur'];
  function paintFaults() {
    const box = $('faults'), on = state === 'connected', F = on && car.scanned ? car.faults.map(dtcInfo).sort((a, b) => b.level - a.level) : [];
    box.textContent = ''; pastFaults();
    let t, m = '', ic = 'off', lv = 0;
    const az = yalin();
    if (az) { t = 'Işık mı yandı, ses mi geliyor?'; m = 'Dokun, birlikte bakalım'; ic = 'bad'; }
    else if (!on) { t = state === 'connecting' ? 'Bağlanıyorum' : 'Araca bağlı değil'; m = stateText || 'Bağlanmak için dokun'; }
    else if (!car.scanned) { t = 'Arızalara bakıyorum'; ic = 'ok'; }
    else if (F.length) { t = F.length === 1 ? 'Bir arıza var' : F.length + ' arıza var'; m = F[0].text; ic = 'bad'; lv = F[0].level; }
    else { t = 'Kayıtlı arıza yok'; m = car.pending.length ? 'Kesinleşmemiş bir şüphe var' : 'Kontrol edildi'; ic = 'ok'; }
    $('healthText').textContent = t; $('healthMore').textContent = m; $('healthMore').hidden = !m; $('healthIcon').setAttribute('d', ICON[ic]); $('health').className = 'l' + lv;
    $('badge').hidden = !F.length; $('badge').textContent = F.length;
    $('rescan').hidden = !on;
    if (az) isikUi(box); else if (!F.length) box.append(el('p', '', t + '.'));
    F.forEach(f => {
      const a = el('article', 'l' + f.level), top = el('b', '', LEVEL[f.level]), acts = el('div', 'acts');
      top.append(el('span', '', f.code));
      a.append(top, el('h3', '', f.text), el('p', '', f.advice));
      if (f.why) a.append(el('p', '', 'Sık nedenleri: ' + f.why + '.'));
      [['Sesli anlat', `${f.code} arızasının nedeni ne?`], ['Yola devam edebilir miyim?', 'Yola devam edebilir miyim?']].forEach(([n, q]) => { const b = el('button', '', n); b.type = 'button'; b.onclick = () => ask(q); acts.append(b); });
      a.append(acts); box.append(a);
    });
    const no = on ? ['speed', 'rpm', 'coolant', 'fuel', 'outside'].filter(k => car.lacks(k)).map(k => DATA_NAMES[k]) : [];
    if (no.length) box.append(el('p', 'none', 'Bu araç OBD2 üzerinden şunları vermiyor: ' + no.join(', ') + '.'));
  }
  /** Cihazsızken arıza yardımı şoförün gördüğünden başlar. */
  function isikUi(box) {
    const ac = s => { const b = el('button'); b.type = 'button'; b.onclick = () => ask(s); return b; }, G = el('div', 'isik'), C = el('div', 'belirti'), o = el('button', 'wide', 'OBD2 cihazı bağla');
    box.append(el('h3', '', 'Hangi ışık yanıyor?'));
    IKAZ_ISIKLARI.forEach(([, ad, soz, lv, d]) => { const b = ac(soz); b.className = 'l' + lv; b.innerHTML = icon(d); b.append(el('span', '', ad)); G.append(b); });
    BELIRTILER.forEach(s => { const b = ac(s); b.textContent = s; C.append(b); });
    o.type = 'button'; o.onclick = () => $('conn').onclick();
    box.append(G, el('p', 'fine', 'Kırmızı ışık: dur ve bak. Sarı ışık: yakında servise göster.'), el('h3', '', 'Ne oluyor?'), C, el('p', 'fine', 'Arıza kodlarını okumak için OBD2 cihazı gerekir. Servisin söylediği kodu bana sorabilirsin: "P0221 ne demek".'), o);
  }
  function pastFaults() {
    const box = $('past'), H = log.history().filter(x => !(state === 'connected' && car.faults.includes(x.code))); box.textContent = '';
    if (!H.length) return;
    box.append(el('h3', '', 'Daha önce görülenler'));
    H.slice(0, 20).forEach(x => { const r = el('div', 'row'), t = dtcInfo(x.code).text; r.append(el('b', '', t[0].toLocaleUpperCase('tr') + t.slice(1)), el('small', '', `${x.code}, ilk ${gunYaz(x.first, Date.now())}${x.n > 1 ? `, ${x.n} kez` : ''}${x.gone ? `, ${gunYaz(x.gone, Date.now())} silindi` : ''}`)); box.append(r); });
  }
  let stateText = '';
  function setState(s, text) {
    state = s; stateText = text ? text + '.' : '';
    $('conn').className = 'tie' + (s === 'connected' ? ' on' : s === 'lost' ? ' lost' : s === 'connecting' ? ' busy' : '');
    $('connText').textContent = s === 'connected' ? (demo ? 'Deneme aracı' : 'Bağlı') : s === 'connecting' ? 'Bağlanıyor' : s === 'lost' ? 'Koptu' : yalin() ? 'Cihazsız' : 'Bağlan';
    $('demo').hidden = !(demo && s === 'connected') && !(izDeneme && yalin());
    $('demoAd').textContent = izDeneme ? 'Deneme sürüşü, hız gerçek değil' : 'Deneme aracı, veriler gerçek değil'; ['dFault', 'dHot', 'dPark'].forEach(i => { $(i).hidden = !demo; });
    if (s === 'connected' && !demo && store.get('cihazsiz')) { store.set('cihazsiz', false); surus.bitir(); tell('OBD2 cihazı bağlandı', 'OBD2 cihazı bağlandı. Artık motorun verilerini ve arıza kodlarını da okuyorum.'); }
    izle();
    paint(); paintFaults(); carScreen(true);
    if (guide && guide.open) { if (s === 'connected') guide.tell(''); else if (s === 'connecting') guide.refresh(); }
    yolculuk(seyir()); if (s === 'connected' && !demo) modBagla();
    if (s === 'lost') { if (link) link.close(); link = null; say(text + '.'); }
    if (s === 'connected') { clearTimeout(remindAt); if (!demo) { remindAt = setTimeout(() => remind(true), 25000); clearTimeout(skyCheck); skyCheck = setTimeout(watchSky, 60000); } }
    if (s === 'connected') setTimeout(paintFaults, 9000); // vermediği veriler ancak birkaç denemeden sonra belli olur
    keep();
  }
  function write(who, t) {
    const L = $('log'), p = el('p', who, t); L.append(p);
    while (L.children.length > 40) L.firstChild.remove();
    L.scrollTop = L.scrollHeight;
    if (who === 'it') live(t);
    return p;
  }

  // Sohbet dışındaki bölümlerde asistanın son sözü alttaki şeritte görünür.
  let liveT;
  function live(t) {
    clearTimeout(liveT);
    $('liveText').textContent = t; $('live').hidden = !t;
    if (t && !talking && !listening && !busy) liveT = setTimeout(() => live(''), 9000);
  }
  function mood() {
    const m = listening ? 'listen' : talking ? 'talk' : busy ? 'think' : 'idle';
    if (document.body.dataset.voice === m) return;
    document.body.dataset.voice = m;
    $('mic').setAttribute('aria-label', m === 'listen' ? 'Dinlemeyi bitir' : m === 'talk' ? 'Sus ve beni dinle' : 'Konuş');
    if (m === 'listen') live('Seni dinliyorum'); else if (m === 'idle') live($('liveText').textContent === 'Seni dinliyorum' ? '' : $('liveText').textContent);
  }
  function go(page) {
    document.body.dataset.page = page;
    document.querySelectorAll('nav [data-go]').forEach(b => { if (b.dataset.go === page) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    document.querySelector('main').scrollTop = 0; $('log').scrollTop = $('log').scrollHeight;
    if (page === 'menu') menuUi();
  }
  document.querySelectorAll('nav [data-go]').forEach(b => { b.onclick = () => go(b.dataset.go); });
  $('live').onclick = () => go('talk');
  // Geri tuşu: önce açık pencereyi kapat, sonra Sürüş'e dön; ikisi de yoksa uygulama arka plana geçer.
  window.goBack = () => { if (guide && guide.open) { guide.back(); return true; } const d = document.querySelector('dialog[open]'); if (d) { d.close(); return true; } if (document.body.dataset.page !== 'drive') { go('drive'); return true; } return false; };
  $('health').onclick = () => { if (yalin()) go('faults'); else if (state === 'off' || state === 'lost') $('conn').onclick(); else go('faults'); };
  $('rescan').onclick = async () => { const b = $('rescan'); b.disabled = true; b.textContent = 'Bakıyorum'; try { await car.scan(); } catch (e) { write('it', 'Arızalar okunamadı, biraz sonra tekrar dene.'); } b.disabled = false; b.textContent = 'Arızalara yeniden bak'; paintFaults(); };

  // Konuşma sırası: aynı anda tek cümle. Acil uyarı sıradakileri keser.
  let queue = [], talking = false;
  function say(t, urgent, own) {
    if (!t) return Promise.resolve();
    write('it', t);
    return voice(t, urgent, false, own);
  }
  // Doğal ses kullanılamazsa aynı cümleyi telefonun sesi söyler. Acil uyarı internet beklemez.
  // Ses kaynağı: local (telefonun içinde, anahtarsız), google (internetli, anahtarla), phone (telefonun kendi sesi)
  const LOCAL = [[0, 'Elif', 'Kadın, dengeli'], [6, 'Emre', 'Erkek, kalın'], [1, 'Defne', 'Kadın, ince'], [5, 'Kaan', 'Erkek, ince'], [2, 'Zeynep', 'Kadın, tok'], [7, 'Mert', 'Erkek, hızlı'], [3, 'Ada', 'Kadın, hızlı'], [8, 'Deniz', 'Erkek, orta'], [4, 'Derya', 'Kadın, en tok'], [9, 'Barış', 'Erkek, kalın']];
  let source = 'phone', person = 0, localState = { kind: '', text: '' };
  const natural = new Natural({ key: () => chat.key, out: Phone.pcm, store });
  async function utter(q) {
    // Gelen mesajın ve kişi adlarının sesi telefondan çıkmasın: internetli ses kullanılmaz.
    if (!q.urgent && !q.keep && !q.own && natural.ready && await natural.speak(q.t, q.keep)) return;
    if (!q.off) await Phone.speak(source === 'local' ? sayable(q.t) : q.t);
  }
  function voice(t, urgent, keep, own) {
    if (inCall && !urgent) return Promise.resolve(); // telefon görüşmesinin arasına girme
    if (listening) stopMic();
    if (urgent) { queue.forEach(q => q.r()); queue = []; if (talking) hushNow(); }
    return new Promise(r => { queue.push({ t, r, urgent, keep, own }); pump(); });
  }
  async function pump() {
    if (talking) return; talking = true; mood(); carScreen(true);
    while (queue.length) { const q = saying = queue.shift(); await utter(q); q.r(); }
    talking = false; saying = null; mood(); carScreen(true);
  }
  let saying = null;
  function hushNow() { if (saying) saying.off = true; natural.stop(); Phone.hush(); }
  function silence() { queue.forEach(q => q.r()); queue = []; hushNow(); }

  // Android Auto ekranı: en çok 5 saniyede bir yenilenir.
  let carAt = 0;
  function carScreen(now) {
    if (!now && Date.now() - carAt < 5000) return;
    carAt = Date.now();
    if (yalin()) { const rows = YALIN.map(r => `${r[0]}: ${r[1]()}`).filter(x => !/–$/.test(x)); Phone.car('Araç Asistanı', rows.join('  '), rows, talking); return; }
    if (state !== 'connected') { Phone.car('Araç Asistanı', state === 'lost' ? 'Araçla bağlantı koptu' : 'Araca bağlı değil', [], talking); return; }
    const rows = READS.map(r => { const v = r[1](); return v === undefined ? '' : `${r[0]}: ${r[2](v)}`; }).filter(Boolean);
    const f = !car.scanned ? 'Arızalara bakılıyor' : car.faults.length ? 'Arıza: ' + car.faults.map(c => dtcInfo(c).text).join(', ') : 'Kayıtlı arıza yok';
    Phone.car(f, rows.join('  '), [f, ...rows], talking);
  }

  const car = new Car({
    data() { paint(); carScreen(); kural.tick(); if (real && !demo) { log.tick({ rpm: car.get('rpm'), speed: car.get('speed'), coolant: car.get('coolant') }); const m = road.tick(car.get('speed')); if (m) tell('Mola zamanı', m); } },
    state(s, text) { if (s === 'lost' && !demo) dropped(); else setState(s, text); },
    faults(list, fresh) {
      if (real && !demo) log.seen(list);
      paintFaults();
      if (!fresh.length) { greet(); return; }
      kural.olay('ariza');
      hiAt = Date.now();
      const t = faultSpeech(fresh), top = Math.max(...fresh.map(c => dtcInfo(c).level));
      Phone.notify('Araçta arıza: ' + fresh.join(', '), t, top === 3);
      say(t, top === 3);
    },
    alert(a) { Phone.notify(a.title, a.text, a.level === 3); say(a.text, a.level === 3); }
  });

  // Hava: sıcaklık önce aracın kendi sensöründen, yağış internetten. Konum yaklaşık olarak gönderilir.
  let sky = null, skyAt = 0;
  let ahead = [];
  async function weather() {
    if (Phone.native && Date.now() - skyAt > 900000) {
      const l = await Phone.location();
      if (l) try {
        const c = new AbortController(); setTimeout(() => c.abort(), 8000);
        const j = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${(+l.lat).toFixed(1)}&longitude=${(+l.lon).toFixed(1)}&current=temperature_2m,precipitation&hourly=temperature_2m,weather_code,wind_gusts_10m,visibility&forecast_hours=3&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=2&timezone=auto`, { signal: c.signal })).json();
        sky = { temp: j.current.temperature_2m, rain: j.current.precipitation > 0, yarin: j.daily && j.daily.time && j.daily.time.length > 1 ? { max: j.daily.temperature_2m_max[1], min: j.daily.temperature_2m_min[1], yagis: j.daily.precipitation_probability_max[1] } : null }; skyAt = Date.now(); store.set('konumTamam', true);
        const h = j.hourly || {}; ahead = (h.time || []).map((t, i) => ({ temp: h.temperature_2m[i], code: h.weather_code[i], gust: h.wind_gusts_10m[i], see: h.visibility && h.visibility[i] }));
      } catch (e) {}
    }
    const own = state === 'connected' ? car.get('outside') : undefined;
    const net = Date.now() - skyAt < 3600000 ? sky : null;
    return own !== undefined ? { temp: own, rain: !!(net && net.rain), yarin: net && net.yarin } : net;
  }
  // Cam ve klima kartı
  const modul = Phone.openModul ? new Modul({ rastgele: n => crypto.getRandomValues(new Uint8Array(n)), degisti: bagli => { modUi(); if (!bagli && store.get('modul')) { clearTimeout(modTm); modTm = setTimeout(modBagla, 4000); } } }) : null;
  let modTm = 0, modBusy = false, modErr = '';
  const KARTLI = d => String(d.name || '').startsWith(MODUL_BLE.ad);
  async function modBagla() {
    const m = store.get('modul'); clearTimeout(modTm);
    if (!modul || !m || modBusy || modul.hazir) return;
    modBusy = true; modErr = ''; modUi();
    try { await modul.baglan(await Phone.openModul(m.id), m.kod); } catch (e) { modErr = e.message; }
    modBusy = false; modUi();
    // Kart arabadadır: yalnızca arabadayken yeniden dene. Yanlış kodda uğraşma.
    if (!modul.hazir && !/kodu/.test(modErr)) modTm = setTimeout(() => { if (inCar || state === 'connected') modBagla(); }, 30000);
  }
  function modUi() {
    if (!modul) return;
    const m = store.get('modul');
    $('mState').textContent = modul.hazir ? 'Bağlı, hazır.' : modBusy ? 'Bağlanıyor.' : modErr || (m ? 'Kayıtlı, şu an bağlı değil.' : 'Kart bağlı değil.');
    $('mSil').hidden = !m; if (document.body.dataset.page === 'menu') menuUi();
    const b = $('mList'); b.textContent = '';
    [...seen.values()].filter(KARTLI).forEach(d => { const x = el('button', '', d.name); x.type = 'button'; x.onclick = () => {
      const kod = $('mKod').value.trim() || (m && m.id === d.id ? m.kod : ''); if (!kod) { $('mState').textContent = 'Önce kartın üstündeki kodu yaz.'; return; }
      if (modul.hazir) modul.kapat(); store.set('modul', { id: d.id, name: d.name, kod }); $('mKod').value = ''; clearTimeout(modTm); modBagla(); }; b.append(x); });
  }
  $('mAra').onclick = () => { $('mState').textContent = 'Arıyorum, birkaç saniye sürer.'; Phone.devices(); Phone.scan(); };
  $('mSil').onclick = () => { store.set('modul', null); modul.kapat(); clearTimeout(modTm); modErr = ''; modUi(); };
  const cihazsiz = new Cihazsiz({ get: k => store.get(k), set: (k, v) => store.set(k, v), acik: yalin, bagli: () => state === 'connected', hiz: () => surus.hiz, bugun: () => log.today(), hava: async () => store.get('konumTamam') ? weather() : null, ac: () => cihazsizAc() });
  const brain = new Brain({ car, modul, cihazsiz, teshis: { peek: p => teshis.peek(p), talk: p => teshis.talk(p) }, masraf: { peek: p => masraf.peek(p), talk: p => masraf.talk(p) }, depo: store, connected: () => state === 'connected', weather, setVoice: askVoice, log, road, me: { peek: p => me.peek(p), talk: (p, t) => me.talk(p, t) }, kural: { peek: (p, t) => kural.peek(p, t), talk: (p, t) => kural.talk(p, t) }, usta: { peek: p => usta.peek(p), talk: p => usta.talk(p), sonraki: () => usta.sonraki() }, help: { peek: p => help.peek(p), talk: p => help.talk(p), engel: id => help.engel(id) } });
  // Yönlendirme: her özelliğin nasıl kullanıldığı, neyin eksik olduğu ve hangi ayarın açılacağı.
  const show = id => () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); $(id).showModal(); };
  const help = new Yardim({
    can: { wake: !!Phone.wake, read: !!Phone.messages, calls: !!Phone.calls, car: !!Phone.setCar, key: !!Phone.native, act: !!Phone.native, voice: !!Phone.localVoice, setup: !!Phone.messageSetup, onego: !Phone.ios },
    connected: () => state === 'connected' || state === 'connecting', perm: k => Phone.perms ? Phone.perms()[k] : undefined, ask: k => Phone.act({ type: 'permission', q: k }),
    wake: () => !wakeOn ? 'off' : wakeBad ? 'bad' : 'on', msg: () => !store.get('msgs') ? 'off' : canMail() ? 'on' : 'perm', calls: () => store.get('calls') === true,
    car: () => { const a = Phone.about(); return !!a.car && a.overlay !== false; }, key: () => !!chat.key,
    sheet: () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); $('conn').onclick(); }, hands: () => { handsUi(); show('hands')(); }, msgs: () => { if (Phone.messageSetup && store.get('msgs') === true) { document.querySelectorAll('dialog[open]').forEach(d => d.close()); Phone.messageSetup(); return; } msgUi(); show('msgs')(); }, callBox: () => { callUi(); show('calls')(); }, carBox: () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); $('snd').onclick(); }, aiBox: show('ai')
  });
  const usta = new Usta({ faults: () => state === 'connected' ? car.faults : [], araba: () => { const f = store.get('form'); return !demo && f && f.make ? `${f.make} ${f.model} ${f.year}` : ''; }, values: () => READS.map(r => { const v = r[1](); return v === undefined ? '' : `${r[0]} ${r[2](v)}`; }).filter(Boolean) });
  // Paketler ve satın alma. Teklif yalnızca kullanıcı kilitli bir şey istediğinde söylenir, sürüşte kendiliğinden çıkmaz.
  const magaza = new Magaza({ get: k => store.get(k), set: (k, v) => store.set(k, v), hareket: () => hizi() !== undefined ? (hizi() > 0 ? 'git' : 'dur') : inCar || state === 'connected' ? '?' : 'dur', degisti: () => { if ($('paketler').open) openPaketler(); menuUi(); } }, window.PAKETLER, window.Odeme);
  // Sözün hangi paketli özelliği istediği. Güvenlikle ilgili hiçbir söz buraya girmez.
  function istenenOzellik(text) {
    const p = plainTr(text); if (!magaza.kilitli || brain.ask || road.flow || mail.busy || /kaza|yolda kal|112|imdat|cekici|hastane/.test(p)) return '';
    if (/(ariza|hata)\w* gecmis|(onceki|eski|gecmis) (ariza|hata)/.test(p)) return 'ariza_gecmisi';
    if (teshis.peek(p)) return 'teshis';
    if (/ariza/.test(p)) return '';
    const r = kuralOku(text); if (r && r.kural) return 'kural';
    if (/mesaj\w* (oku|var mi)|(son|yeni) mesaj/.test(p)) return 'mesaj';
    if (/(ustaya|servise|tamirciye) gonder/.test(p)) return 'usta_ozeti';
    if (usta.peek(p)) return 'usta';
    if (masraf.peek(p)) return 'masraf_ozeti';
    if (/yakit\w* (gider|masraf)|(benzin|mazot|lpg|yakit)\w* .*(aldim|verdim|harcadim)/.test(p)) return 'gider';
    if (/yolculuk|kac (km|kilometre) (yaptim|gittim)|ne kadar yol/.test(p)) return 'gecmis';
    if (/(degistirdim|yaptirdim|bitiyor|bakim takvimi)/.test(p) && log.peek(p)) return 'bakim';
    return '';
  }
  const kilit = (oz, f) => () => { if (magaza.acik(oz)) return f(); magaza.son = magaza.paketi(oz)[0].id; openPaketler(magaza.son); };
  function openPaketler(vurgu) {
    $('pDeneme').hidden = $('pProvaBox').hidden = !magaza.odeme.deneme; $('pProva').checked = store.get('satisProva') === true; $('pMsg').textContent = '';
    const b = $('pList'); b.textContent = ''; if (!magaza.list.length) b.append(el('p', 'fine', 'Henüz satışta paket yok.'));
    magaza.list.forEach(k => {
      const d = el('div', 'paket' + (k.id === vurgu ? ' one' : '')), v = magaza.var(k.id), x = el('button', v ? '' : 'go', v ? (k.tur === 'ay' ? 'Aboneliği bırak' : 'Açık') : 'Satın al'); x.type = 'button'; x.disabled = v && k.tur !== 'ay';
      x.onclick = () => { if (!v) { if (k.gerekir && !magaza.var(k.gerekir)) { $('pMsg').textContent = `${k.ad} için önce ${magaza.list.find(t => t.id === k.gerekir).ad} paketini alman gerekiyor.`; $('pMsg').scrollIntoView({ block: 'center' }); return; } return openOnay(k); } if (magaza.odeme.yonet) magaza.odeme.yonet(k); else { magaza.birak(k.id); $('pMsg').textContent = `${k.ad} bırakıldı.`; } };
      const u = el('ul'); k.icerik.forEach(i => u.append(el('li', '', i)));
      d.append(el('h3', '', k.ad), el('p', 'buyuk', paketFiyat(k)), ...(paketAcilis(k) ? [el('p', 'fine', paketAcilis(k) + ' Satın aldığın andaki fiyat geçerlidir.')] : []), el('p', '', k.kisa), u, x); b.append(d);
    });
    if (!$('paketler').open) { document.querySelectorAll('dialog[open]').forEach(d => d.close()); $('paketler').showModal(); }
  }
  function openOnay(k) {
    const D = magaza.odeme.deneme; $('oAd').textContent = k.ad; $('oFiyat').textContent = paketFiyat(k); $('oKisa').textContent = [paketAcilis(k), k.kisa].filter(Boolean).join(' '); $('oMsg').textContent = '';
    $('oIcerik').textContent = ''; k.icerik.forEach(i => $('oIcerik').append(el('li', '', i)));
    $('oSart').textContent = (k.tur === 'tek' ? 'Bir kez ödenir, yenilenmez.' : k.yenilenir ? `Sen bırakana kadar her ${k.tur === 'ay' ? 'ay' : 'yıl'} yenilenir.` : 'Süre bitince kendiliğinden yenilenmez, yeniden para çekilmez.') + (D ? ' Bu bir deneme: para çekilmez, kart istenmez.' : '');
    $('oAl').textContent = D ? 'Denemeyi onayla' : `${paketFiyat(k)} öde`; $('oAl').disabled = false;
    $('oAl').onclick = async () => {
      $('oAl').disabled = true; $('oMsg').textContent = 'Bekle.'; const r = await magaza.al(k.id); $('oAl').disabled = false; $('oMsg').textContent = r.say;
      if (r.ok) { $('onay').close(); openPaketler(k.id); $('pMsg').textContent = r.say; say(r.say); }
    };
    if (!$('onay').open) $('onay').showModal();
  }
  $('oYok').onclick = () => $('onay').close();
  $('pProva').onchange = () => { store.set('satisProva', $('pProva').checked); menuUi(); };
  $('pGeri').onclick = async () => { $('pGeri').disabled = true; const r = await magaza.geri(); $('pGeri').disabled = false; $('pMsg').textContent = r.say; };
  async function satisYap(r) { if (r.is === 'sayfa') openPaketler(magaza.son); else if (r.is === 'onay') openOnay(magaza.list.find(k => k.id === r.paket)); else if (r.is === 'geri') await say((await magaza.geri()).say); }
  setInterval(() => { if (document.hidden || busy || talking || listening || inCall || ringing || mail.busy || brain.ask || document.querySelector('dialog[open]')) return; const k = magaza.durdu(); if (k) { openOnay(k); say(`${k.ad} için onay ekranı hazır.`); } }, 3000);
  const teshis = new Teshis({ ariza: () => state === 'connected' && car.faults.length ? car.faults.map(dtcInfo).sort((a, b) => b.level - a.level)[0] : null, hareket: () => magaza.x.hareket() });
  const masraf = new Masraf({ get: k => store.get(k), set: (k, v) => store.set(k, v) }, geri => road.month(geri));
  window.nedenGizli = () => false;
  const kontrol = new Kontrol({ get: k => store.get(k), set: (k, v) => store.set(k, v) }, () => ({ wake: !!Phone.wake, calls: !!Phone.calls, read: !!Phone.messages, car: !!Phone.setCar, kart: !!store.get('modul'), onego: !Phone.ios, cihazsiz: yalin() }));
  // Kullanıcının kurduğu kurallar
  let kTm = 0;
  const kural = new Kurallar({ get: k => store.get(k), set: (k, v) => { store.set(k, v); clearTimeout(kTm); kTm = setTimeout(kSync, 0); }, oku: k => k === 'speed' ? hizi() : state === 'connected' ? car.get(k) : undefined, cihazsiz: yalin, yok: k => state === 'connected' ? car.lacks(k) : yalin() && k !== 'speed', still: () => still(), yap: kuralYap });
  const kSync = () => { car.want = kural.istenen(); if ($('kurallar').open) openKurallar(); if (document.body.dataset.page === 'menu') menuUi(); };
  function kuralYap(k, text, dene) {
    const de = (b, t) => tell(b, t, 0, 2000); // hız uyarısı gecikirse işe yaramaz: şoför konuşmuyorsa dinlemeyi kes
    if (!dene && listening && !brain.ask && !hearing && !mail.busy && $('text').placeholder === 'Seni dinliyorum' && !/^(saat|sure)$/.test(k.kosul.k)) stopMic();
    if (dene && listening) stopMic();
    (k.isler || []).forEach(a => {
      if (a.k === 'uyar') de('Kuralın', text);
      else if (a.k === 'soz') de('Kuralın', a.t + (/[.!?]$/.test(a.t) ? '' : '.'));
      else if (a.k === 'deger') de('Kuralın', kural.deger(a.v));
      else if (a.k === 'ozet') { const T = log.trip || log.trips[0]; de('Yolculuk özeti', T ? `Bu yolculuk ${log.tripText(T)}.${car.faults.length ? ' Kayıtlı arıza: ' + car.faults.join(', ') + '.' : ''}` : 'Henüz kayıtlı yolculuk yok.'); }
      else if (a.k === 'kayit' && dene) de('Kuralın', 'Gerçekleşince saatini ve değerini geçmişe yazacağım.');
      else if (a.k === 'komut') kuralKomut(a.t);
    });
  }
  // Komut, konuşmanın ortasına girmesin: sıra boşalınca yapılır.
  function kuralKomut(t, n = 0) { if (talking || listening || busy || inCall || ringing || mail.busy || brain.ask) { if (n < 20) setTimeout(() => kuralKomut(t, n + 1), 3000); return; } answer(t, false); }
  setInterval(() => kural.saat(), 15000);
  // Yolculuk bitti: arabanın Bluetooth'u gitti ya da bağlantı bir buçuk dakikadır yok. Bir yolculukta bir kez.
  let yolda = false, bitAt = 0;
  function yolculuk(on) { if (demo) return; if (on) { clearTimeout(bitAt); bitAt = 0; if (!yolda) { yolda = true; setTimeout(() => kural.olay('basla'), 6000); } } else if (yolda && !bitAt) bitAt = setTimeout(bitti, 90000); }
  function bitti() { clearTimeout(bitAt); bitAt = 0; if (yolda) { yolda = false; kural.olay('bitir'); } }
  const ORNEK = ['Hararet 100\'ü geçince haber ver', 'Hız 120\'yi geçince yavaşla de', 'Her 2 saatte bir mola ver de', 'Araca bağlanınca müzik aç', 'Yakıt yüzde 15 altına düşünce haber ver', 'Park edince konumu kaydet'];
  function openKurallar() {
    const b = $('kList'); b.textContent = ''; if (!kural.list.length) b.append(el('p', 'fine', 'Henüz kural yok.'));
    kural.list.forEach(k => {
      const d = el('div', 'kural'), r = el('div', 'row'), bt = (t, f) => { const x = el('button', '', t); x.type = 'button'; x.onclick = f; r.append(x); };
      d.append(el('p', '', kuralYaz(k) + '.'));
      if (k.say) d.append(el('p', 'fine', `${k.say} kez çalıştı, son: ${new Date(k.sonT).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`));
      if (k.kayit && k.kayit.length) d.append(el('p', 'fine', 'Kayıtlar: ' + k.kayit.slice(0, 5).map(x => `${new Date(x.t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${x.v === null ? '' : ' → ' + String(x.v).replace('.', ',')}`).join('; ')));
      bt('Dene', () => kuralYap(k, kural.metin(k), true)); bt(k.kapali ? 'Aç' : 'Kapat', () => { k.kapali = !k.kapali; if (k.kosul.k === 'sure') k.son = Date.now(); kural.save(); kSync(); }); bt('Sil', () => { kural.cikar(k); kSync(); });
      if (k.kapali) d.style.opacity = .6; d.append(r); b.append(d);
    });
    $('kOrnek').textContent = ''; ORNEK.forEach(o => { const x = el('button', '', o); x.type = 'button'; x.onclick = () => { $('kurallar').close(); ask(o); }; $('kOrnek').append(x); });
    if (!$('kurallar').open) $('kurallar').showModal();
  }
  // Kullanıcıyı tanıma: tanıtım, seyrek sorular, öğretilen sözler, notlar. Hepsi telefonda kalır.
  const me = new Tanis({
    help, get: k => store.get(k), set: (k, v) => store.set(k, v), connected: () => state === 'connected', chat: () => !!(chat && chat.ready), yol: p => road.peek(p),
    form: () => store.get('form'), setForm: v => store.set('form', { ...(store.get('form') || {}), ...v }),
    tune(k, n) {
      if (!Phone.voice || !Phone.native) return null;
      if (k === 'kulak') { const L = ['short', 'mid', 'long'], i = L.indexOf(ear) + n; if (!L[i]) return n > 0 ? 'Zaten en uzun süre dinliyorum.' : 'Zaten en kısa ayardayım.'; ear = L[i]; store.set('ear', ear); if (Phone.patience) Phone.patience(EARS[ear][2]); return n > 0 ? 'Tamam, seni daha uzun dinleyeceğim.' : 'Tamam, daha kısa dinleyeceğim.'; }
      const s = $(k === 'hiz' ? 'vRate' : 'vLevel'), i = s.selectedIndex + n;
      if (!s.options[i]) return k === 'hiz' ? (n > 0 ? 'En hızlı ayardayım.' : 'En yavaş ayardayım.') : n > 0 ? 'En yüksek ayardayım. Arabanın ya da telefonun sesini de açabilirsin.' : 'Ayarım zaten en düşükte. Telefonun sesini kısabilirsin.';
      s.selectedIndex = i; s.onchange(); return k === 'hiz' ? (n > 0 ? 'Tamam, artık daha hızlı konuşuyorum.' : 'Tamam, artık daha yavaş konuşuyorum.') : n > 0 ? 'Tamam, daha yüksek konuşuyorum.' : 'Tamam, daha kısık konuşuyorum.';
    }
  });
  // Yalnızca araç dururken. Araca bağlı değilken sürülüp sürülmediği bilinemez: arabada sayılıyorsa sorma.
  const still = () => state === 'connected' ? car.get('speed') === 0 : yalin() && surus.hiz !== undefined ? surus.hiz === 0 : !inCar && !surus.suruyor;
  let heardAt = Date.now();
  async function meSay(r) { if (!r) return; const f = me.flow; await say(r.say); if (r.listen && me.flow === f && f && micOk) startMic(); }
  setInterval(() => {
    if (!Phone.native || document.hidden || !store.get('kurulum') || (guide && guide.open) || document.querySelector('dialog[open]')) return;
    if (!still() || busy || talking || listening || inCall || ringing || mail.busy || mail.queue.length || brain.ask || road.flow || hearing || Date.now() - heardAt < 20000) return;
    meSay(me.soru());
  }, 10000);
  // Araca bağlanınca seçilen ilk söz, en çok yarım saatte bir.
  let hiAt = 0;
  async function greet() {
    const k = me.d.acilis; if (demo || Date.now() - hiAt < 1800000) return; hiAt = Date.now();
    if (k === 'ariza') say((me.ad ? `Merhaba ${me.ad}. ` : '') + (yalin() ? 'İyi yolculuklar. Bir ışık yanarsa bana anlat.' : car.faults.length ? 'Kayıtlı arıza: ' + car.faults.map(c => dtcInfo(c).text).join(', ') + '.' : 'Kayıtlı arıza yok, iyi yolculuklar.'));
    else if (k === 'hava') { const w = await weather(); if (w) say((me.ad ? `Merhaba ${me.ad}. ` : '') + `Dışarısı ${Math.round(w.temp)} derece. İyi yolculuklar.`); }
  }
  function openMe() {
    const d = me.d; $('bAd').value = d.ad; $('bAcilis').value = d.acilis || ''; $('bUzun').value = d.uzun || ''; $('bSor').checked = !d.sessiz;
    const fill = (id, L, txt, none) => { const b = $(id); b.textContent = ''; if (!L.length) b.append(el('p', 'fine', none)); L.forEach((x, i) => { const r = el('div', 'line'), k = el('button', '', 'Sil'); k.type = 'button'; k.setAttribute('aria-label', 'Sil: ' + txt(x)); k.onclick = () => { L.splice(i, 1); me.save(); openMe(); }; r.append(el('span', '', txt(x)), k); b.append(r); }); };
    fill('bSoz', d.soz, s => `"${s.x}" deyince "${s.y}"`, 'Henüz yok. "Yola çıkıyorum deyince müzik aç" gibi söyle.');
    fill('bIstek', d.istek, s => s.t, 'Henüz yok. "Bir önerim var" de, not alayım.');
    fill('bEksik', d.eksik, s => s.t + (s.n > 1 ? ` (${s.n} kez)` : ''), 'Henüz yok.');
    if (!$('ben').open) $('ben').showModal();
  }
  $('bAd').onchange = () => { me.d.ad = $('bAd').value.trim().slice(0, 30); me.save(); };
  $('bAcilis').onchange = () => { me.d.acilis = $('bAcilis').value; me.save(); };
  $('bUzun').onchange = () => { me.d.uzun = $('bUzun').value; me.save(); };
  $('bSor').onchange = () => { me.d.sessiz = !$('bSor').checked; me.save(); };
  $('bTur').onclick = () => { $('ben').close(); silence(); meSay(me.basla()); };
  let wipeSure = false;
  $('bSil').onclick = () => { if (!wipeSure) { wipeSure = true; $('bSil').textContent = 'Emin misin? Silmek için tekrar bas'; setTimeout(() => { wipeSure = false; $('bSil').textContent = 'Öğrendiklerinin hepsini sil'; }, 5000); return; } wipeSure = false; $('bSil').textContent = 'Öğrendiklerinin hepsini sil'; me.wipe(); openMe(); };
  function openHelp(only) {
    const box = $('nList'); box.textContent = '';
    help.list.forEach(k => {
      const e = help.eksik(k.id), D = el('details', e ? 'soon' : ''), s = el('summary'); s.append(el('b', '', k.ad), el('small', '', e ? 'Eksik var: ' + e.neden : 'Hazır')); D.append(s, el('p', '', k.nasil)); D.open = only === k.id; D.dataset.id = k.id;
      if (e) { const b = el('button', 'go', e.dugme); b.type = 'button'; const t = el('p', 'fine', e.son); b.onclick = () => { use.fix = (use.fix || 0) + 1; e.yap(); }; D.append(t, b); }
      k.ornek.forEach(o => { const b = el('button', '', `"${o}"`); b.type = 'button'; b.onclick = () => { $('nasil').close(); ask(o); }; D.append(b); });
      const v = el('button', '', 'Sesli anlat'); v.type = 'button'; v.onclick = () => { silence(); voice(k.nasil); }; D.append(v); box.append(D);
    });
    if (!$('nasil').open) $('nasil').showModal();
  }

  // Sohbet: aracın verisi ve telefonda yapılabilecek işler
  let later = [];
  const chat = new Chat({
    snapshot() {
      const L = [`Tarih: ${new Date().toLocaleString('tr-TR', { dateStyle: 'full', timeStyle: 'short' })}`];
      if (yalin()) { L.push('OBD2 cihazı yok: motor verisi, yakıt ve arıza kodu bilinmiyor, bunlar için tahmin yürütme. Şoförün anlattığı ışık ve belirtiye göre yardım et.'); if (surus.hiz !== undefined) L.push(`Hız (telefonun konumundan): ${Math.round(surus.hiz)} km/sa`); const f = store.get('form'); if (f && f.make) L.push(`Araç: ${f.make} ${f.model} ${f.year}`); [me.brief(), log.brief(), road.brief()].forEach(x => { if (x) L.push(x); }); return L.join('\n'); }
      if (state !== 'connected') return L.concat('Araca bağlı değil, canlı veri yok.').join('\n');
      if (demo) L.push('Bu bir deneme aracı, veriler gerçek değil.');
      const f = store.get('form');
      if (!demo && f && f.make) L.push(`Araç: ${f.make} ${f.model} ${f.year}`);
      const add = (k, n, u, d = 0) => { const v = car.get(k); if (v !== undefined) L.push(`${n}: ${v.toFixed(d)} ${u}`); };
      add('speed', 'Hız', 'km/sa'); add('rpm', 'Devir', 'devir/dk'); add('coolant', 'Motor sıcaklığı', '°C'); add('oil', 'Yağ sıcaklığı', '°C');
      add('fuel', 'Yakıt', 'yüzde'); add('volt', 'Voltaj', 'V', 1); add('outside', 'Dış sıcaklık', '°C'); add('load', 'Motor yükü', 'yüzde');
      const no = Object.keys(DATA_NAMES).filter(k => car.lacks(k)).map(k => DATA_NAMES[k]);
      if (no.length) L.push('Bu araç şunları vermiyor: ' + no.join(', '));
      L.push(!car.scanned ? 'Arıza kodları henüz okunamadı.' : car.faults.length ? 'Kayıtlı arızalar:' : 'Kayıtlı arıza yok.');
      car.faults.map(dtcInfo).forEach(f => L.push(`- ${f.code}, önem ${f.level}/3: ${f.text}. ${f.why ? 'Sık nedenleri: ' + f.why + '. ' : ''}${f.advice}`));
      [me.brief(), log.brief(), road.brief()].forEach(x => { if (x) L.push(x); });
      if (car.pending.length) L.push('Kesinleşmemiş kodlar: ' + car.pending.join(', '));
      return L.join('\n');
    },
    async run(name, i) {
      if (name === 'hava_durumu') { const w = await weather(); return w ? `${Math.round(w.temp)} derece, yağış ${w.rain ? 'var' : 'bilinmiyor ya da yok'}` : 'Hava durumu alınamadı. İnternet ya da konum izni yok.'; }
      if (name === 'kural_kur') { const o = kuralOku(i.cumle); if (!o) return 'Kural anlaşılmadı, cümleyi verilen kalıplardan biriyle yaz.'; const s = kural.oner(o); if (!kural.bekle) return s.say; later.push({ type: 'kural', say: s.say }); return 'Yalnızca "Tamam" de, kuralı uygulama okuyup onay alacak.'; }
      if (name === 'konusma_sesi') return askVoice({ who: i.cinsiyet }) + ' Bunu kısaca söyle.';
      if (!Phone.act) return 'Yapılamadı: burası deneme sayfası, bunu yalnızca telefona kurulan uygulama yapar.';
      const act = { muzik_kontrol: () => ({ type: 'media', do: i.islem }), sarki_cal: () => ({ type: 'playSearch', q: i.sorgu }), ses_ayarla: () => ({ type: 'volume', dir: i.yon === 'ac' ? 1 : -1 }),
        yol_tarifi: () => ({ type: 'navigate', q: i.hedef }), haritada_ara: () => ({ type: 'mapSearch', q: i.sorgu }), alarm_kur: () => ({ type: 'alarm', h: i.saat, m: i.dakika, q: i.not || '' }) }[name];
      if (act) { const a = act(); if (Phone.cannot[a.type]) return Phone.cannot[a.type]; later.push(a); return 'Tamam, sen cevabını bitirince yapılacak.'; }
      const kind = name === 'kisi_ara' ? 'contact' : 'app', f = await Phone.has(kind, i.ad);
      if (f.error) return f.error;
      if (!f.names.length) return kind === 'contact' ? 'Rehberde böyle biri yok.' : 'Bu uygulama telefonda kurulu değil.';
      if (f.names.length > 1) return 'Birden fazla eşleşme var, hangisi olduğunu sor: ' + f.names.slice(0, 5).join(', ');
      later.push({ type: kind, q: f.names[0] });
      if (kind === 'contact') return `${f.names[0]} bulundu. Cevap olarak yalnızca "Tamam" de, onayı uygulama soracak.`;
      return `Tamam, ${f.names[0]} sen cevabını bitirince açılacak.`;
    }
  });

  async function converse(text) {
    const p = write('it', 'Düşünüyorum'); let last = Promise.resolve(), any = false; const whole = [];
    later = [];
    try {
      const say = await chat.ask(text, {
        onText(t) { if (t.trim()) { p.textContent = t; $('log').scrollTop = $('log').scrollHeight; live(t); } },
        // Doğal ses cevabı tek parça okur: tonlama bütün kalır, günlük hak da cümle cümle bitmez.
        onSentence(s) { any = true; if (natural.ready) whole.push(s); else last = voice(s); }
      });
      if (!say) p.remove();
      if (whole.length) last = voice(whole.join(' '));
      brain.last = say || brain.last;
      await last;
      return { acts: later };
    } catch (e) {
      if (e.aborted || e.name === 'AbortError' || e.constructor.name === 'APIUserAbortError') { if (p.textContent === 'Düşünüyorum') p.remove(); return { gone: true }; }
      if (any) { if (whole.length) last = voice(whole.join(' ')); await last; return { acts: [] }; }
      p.remove();
      return { error: chatError(e) };
    }
  }

  // Uygulama ekranda değilken Android başka uygulama açtırmaz; açmış gibi yapma.
  function doAct(a) {
    if (a.type === 'kural') { say(a.say).then(() => { if (kural.bekle && micOk) startMic(); }); return; }
    if (a.type === 'contact') { confirmCall(a.q); return; }
    const screen = !['volume', 'media'].includes(a.type);
    if (screen && document.hidden && Phone.wake && !Phone.about().overlay) { say('Bunu açamadım, çünkü şu an ekranda değilim. Menüde "Araba sesi ve ekranı"ndan kendiliğinden açılma iznini verirsen açabilirim.'); return; }
    Phone.act(a);
  }

  // Arama: ad rehberde bulunur, sesli onay alınır, sonra aranır.
  async function dial(names) {
    for (const n of names) {
      const f = await Phone.has('contact', n);
      if (f.error) { say(f.error); return; }
      if (f.names.length === 1) { confirmCall(f.names[0]); return; }
      if (f.names.length) { await say(`Birden fazla kişi var: ${f.names.slice(0, 4).join(', ')}. Hangisini arayayım? Tam adını söyleyip ara de.`); startMic(); return; }
    }
    say(`Rehberde ${names[0]} diye birini bulamadım.`);
  }
  async function confirmCall(name) {
    brain.ask = () => ({ say: name + ' aranıyor.', act: { type: 'call', q: name } });
    await say(name + ' için arama başlatayım mı?');
    if (brain.ask) startMic();
  }

  // Gelen arama: arayanı söyle, cevabı dinle. Telefon susana kadar dinlemeyi sürdür.
  let ringing = null, inCall = false;
  const ringEnd = () => { ringing = null; if (listening) stopMic(); };
  Phone.on('call', async d => {
    if (d.state === 'ring') {
      const me = ringing = { name: d.name }; use.calls = (use.calls || 0) + 1;
      turn++; chat.stop(); silence(); if (listening) stopMic();
      await say(`${d.name || 'Bir numara'} arıyor. Açayım mı, meşgule mi atayım?`);
      if (ringing === me) startMic();
    } else {
      const was = ringing; ringEnd(); silence();
      inCall = d.state === 'talk'; wakeSync();
      if (d.state === 'idle' && was && was.done === 'reject') say('Meşgule attım.');
    }
  });
  async function answerRing(text) {
    const me = ringing, what = callIntent(text);
    write('me', text);
    if (me.done) return;
    if (!what) { await say('Aç ya da meşgule at de.'); if (ringing === me) startMic(); return; }
    me.done = what; use.callOk = (use.callOk || 0) + 1; silence();
    Phone.answer(what === 'answer');
  }
  Phone.on('callFail', () => { if (ringing) ringing.done = null; say('Telefon buna izin vermedi, ekrandan yapman gerekiyor.'); });
  function callUi(t) { if (guide) guide.refresh(); $('callOpt').checked = store.get('calls') === true; $('callState').textContent = t || ''; if (document.body.dataset.page === 'menu') menuUi(); }
  Phone.on('callsOn', v => { const ok = v === 'true', want = $('callOpt').checked || store.get('calls') === true; store.set('calls', ok); callUi(ok ? 'Açık. Uygulama açıkken ya da "Hey asistan" beklerken çalışır.' : want ? 'İzin verilmedi. Telefon ayarlarından uygulamaya telefon izni ver, sonra tekrar aç.' : ''); });
  $('callOpt').onchange = () => Phone.calls($('callOpt').checked, true);

  // Mesajlar: haber ver, onayla oku, cevabı yaz, okuyup onay al, sonra gönder. Metin sohbete ve geçmişe girmez.
  const mail = new Mesaj();
  let mailAt = 0;
  const canMail = () => Phone.messages && magaza.acik('mesaj') && store.get('msgs') === true && Phone.messages.state() === 'on';
  const mailNow = () => seyir() || hold() || inCar || !document.hidden;
  Phone.on('message', m => { if (!canMail() || !mailNow()) return; mail.gelen(m); mailSoon(1200); });
  function mailSoon(ms) { clearTimeout(mailAt); mailAt = setTimeout(mailNext, ms); }
  async function mailNext() {
    if (!mail.queue.length || !canMail()) return;
    if (mail.busy || talking || listening || busy || inCall || ringing || (guide && guide.open)) { mailSoon(3000); return; }
    use.msg = (use.msg || 0) + 1; await mailSay(mail.siradaki());
  }
  async function mailSay(r) {
    if (r && r.send) {
      const s = r.send; mail.stage = '';
      if (s.id && Phone.messages.reply) { const ok = Phone.messages.reply(s.id, s.text); if (ok) use.msgSent = (use.msgSent || 0) + 1; r = { say: ok ? `Cevabını ${s.app || 'mesaj uygulamasına'}${s.app ? ' uygulamasına' : ''} verdim.` : 'Gönderemedim, bu mesajın cevap yolu kapanmış. Durunca telefondan yaz.' }; }
      else { const q = s.contact !== undefined ? s.contact : s.from; await say(`Mesajı hazır açıyorum. ${q ? 'Göndermek için' : 'Kime göndereceğini seçip'} gönder tuşuna sen basacaksın, bunu araç dururken yap.`); doAct({ type: 'message', q, text: s.text, app: s.via || 'sms' }); return; }
    }
    const st = mail.stage;
    if (r && r.say) await say(r.say, false, true);
    if (r && r.listen && mail.stage === st && st) { if (micOk) startMic(); } else if (!mail.busy) mailSoon(2500);
  }
  // Söz mesajla ilgiliyse true döner.
  async function mailAsk(text) {
    if (mail.busy) { const r = mail.duy(text); if (r) { silence(); write('me', text); await mailSay(r); return true; } }
    const p = plainTr(text);
    if (Phone.act && /(mesaj\w* (oku|var mi)|(son|yeni) mesaj)/.test(p)) {
      silence(); write('me', text);
      if (!Phone.messages) await say(Phone.cannot.messages || 'Gelen mesajları bu sürüm okuyamıyor, bunun için mesaj okuyan sürüm gerekiyor. Ama yeni mesaj hazırlayabilirim, Ayşe\'ye mesaj yaz gibi söyle.');
      else if (!canMail()) { const r = brain.fix(help.engel('mesaj')); await say(r.say); if (brain.ask && micOk) startMic(); }
      else if (mail.queue.length) { mail.siradaki(); await mailSay(mail.oku()); }
      else if (mail.seen.length) { mail.now = mail.seen[0]; await mailSay(mail.oku()); }
      else await say('Uygulama açıldığından beri gelen mesaj yok.');
      return true;
    }
    const to = Phone.act && Phone.has && !Phone.cannot.message && mesajKime(text);
    if (!to) return false;
    silence(); write('me', text);
    const back = canMail() && mail.bul(to.names);
    if (back) { await mailSay(mail.baslat(back, to.text)); return true; }
    if (Phone.pickTo) { await mailSay(mail.baslat({ from: '', contact: '', via: to.app }, to.text)); return true; }
    for (const n of to.names) {
      const f = await Phone.has('contact', n);
      if (!f || f.error) { const e = help.engel('mesaj'); await say(e ? brain.fix(e).say : (f && f.error) || 'Rehbere bakamadım.'); if (brain.ask && micOk) startMic(); return true; }
      if (f.names.length > 1) { await say(`Birden fazla kişi buldum: ${f.names.slice(0, 4).join(', ')}. Adını tam söyleyerek tekrar iste.`); return true; }
      if (f.names.length) { await mailSay(mail.baslat({ from: f.names[0], contact: f.names[0], via: to.app }, to.text)); return true; }
    }
    await say(`Rehberde ${to.names[0]} adında birini bulamadım.`); return true;
  }
  Phone.on('sentMsg', d => say(d && d.ok ? 'Mesaj gönderildi.' : 'Mesaj gönderilmedi.'));
  function msgUi() {
    if (!Phone.messages) return;
    const want = store.get('msgs') === true, ok = Phone.messages.state() === 'on';
    $('msgOpt').checked = want; Phone.messages.on(want && ok);
    $('msgState').textContent = !want ? 'Kapalı.' : ok ? 'Açık. Uygulama açıkken ya da "Hey asistan" beklerken çalışır.' : Phone.messageSetup ? 'Son adım: bir kez kurulum yapman gerekiyor.' : 'Son adım: "İzin ver"e bas, listeden Araç Asistanı\'nı bulup aç. Telefon "kısıtlanmış ayar" derse aşağıdaki düğmeye bas.';
    $('msgPerm').hidden = !want || ok; $('msgInfo').hidden = !want || ok || !!Phone.messageSetup; if (Phone.messageSetup) $('msgPerm').textContent = 'Kurulum adımlarını göster';
    if (document.body.dataset.page === 'menu') menuUi();
  }
  $('msgOpt').onchange = () => { store.set('msgs', $('msgOpt').checked); msgUi(); };
  $('msgPerm').onclick = () => { if (Phone.messageSetup) { $('msgs').close(); Phone.messageSetup(); } else Phone.act({ type: 'messageAccess' }); };
  Phone.on('messageState', () => msgUi());
  $('msgInfo').onclick = () => { $('msgState').textContent = 'Açılan sayfada sağ üstteki üç noktaya bas, "Kısıtlanmış ayarlara izin ver"i seç. Sonra geri gelip "İzin ver"e bas.'; Phone.act({ type: 'appInfo' }); };

  let turn = 0;
  // onlyLocal: "Hey asistan" ile aynı nefeste söylenen söz. Telefonun içinde tanındığı için emin olunmazsa yeniden sorulur.
  async function ask(text, spoken, onlyLocal) {
    heardAt = Date.now();
    if (hearing) { const f = hearing; hearing = null; f(text); return; }
    if (ringing) { answerRing(text); return; }
    // Kullanıcının öğrettiği söz: karşılığı olan işleri sırayla yap.
    const todo = !mail.busy && !brain.ask && !road.flow && me.cevir(text);
    if (todo) { write('me', text); const mine = turn; for (let i = 0; i < todo.length; i++) { if (turn !== mine + i) return; await answer(todo[i], spoken && i === todo.length - 1); if (brain.ask || mail.busy) { if (micOk) startMic(); return; } } return; }
    // Tanıtımda bir komut denendi: cevapla, sonra tanıtıma dön.
    const tour = !mail.busy && !brain.ask && me.bekliyor(plainTr(text)); if (tour) me.flow = null;
    const r = await answer(text, spoken && !tour, onlyLocal), mine = turn;
    heardAt = Date.now();
    if (tour) { if (brain.ask || mail.busy || road.flow || me.flow) { if (micOk && !listening) startMic(); } else if (turn === mine && !document.hidden) await meSay(me.sonra(!(r && (r.unknown || r.need)))); return; }
    if (r && !r.gone && !me.flow) { const s = me.gordu(text, !!r.unknown, still() && !brain.ask && !mail.busy && !road.flow && !r.act); if (s) { if (listening) stopMic(); await meSay(s); } }
  }
  async function answer(text, spoken, onlyLocal) {
    if (mail.busy || /mesaj|cevap/i.test(text)) { const t = ++turn; if (await mailAsk(text)) return; if (t !== turn) return; }
    const mine = ++turn;
    silence(); chat.stop(); if (!onlyLocal) write('me', text);
    let note = '';
    const satis = !brain.ask && !road.flow && magaza.talk(plainTr(text)), oz = !satis && istenenOzellik(text), bitti14 = !satis && !brain.ask && !road.flow && magaza.suresiBitti() && !/ariza|hata|lamba|isi[gk]|hararet|sicaklik|hiz|devir|aku|voltaj|kaza|yolda kal|112|imdat|cekici|hastane|devam ed|tehlike|^(sus|dur|yeter|tamam)$/.test(plainTr(text)), t = satis || (bitti14 && { say: 'Deneme süren bitti. Arızaları okumaya, tehlikede uyarmaya ve kazada yardıma devam ederim. Diğerleri için uygulamayı satın alabilirsin, "paketler neler" de.', listen: false }) || (oz && !magaza.acik(oz) && magaza.teklif(oz));
    if (t) { brain.cozum.sus(); kural.sus(); await say(t.say); if (mine !== turn) return; await satisYap(t); if (t.listen && spoken && mine === turn) startMic(); return t; }
    if (!onlyLocal && chat.ready && !brain.quick(text) && magaza.acik('sohbet')) {
      busy++; mood();
      const c = await converse(text);
      busy--; mood();
      if (c.gone || mine !== turn) return;
      if (!c.error) {
        c.acts.forEach(doAct);
        if (spoken && c.acts.every(stays) && $('auto').checked) startMic();
        return;
      }
      note = c.error;
    }
    busy++; mood();
    let r;
    try { r = await brain.reply(text); } catch (e) { r = { say: 'Bir sorun çıktı, tekrar dener misin?' }; }
    busy--; mood();
    if (mine !== turn) return;
    if (r.dene) { await say(r.say); kuralYap(r.dene, kural.metin(r.dene), true); return r; }
    if (r.run) { // seçilen ya da öğretilen iş
      const L = r.butun ? [r.run] : r.run.split(/\s+ve\s+/i); let x;
      for (let i = 0; i < L.length; i++) { x = await answer(L[i], spoken && i === L.length - 1); if (brain.ask || mail.busy || me.flow) break; }
      return x;
    }
    if (onlyLocal) { if (r.unknown || (!r.say && !r.act)) { buyur(); return; } write('me', text); }
    if (r.unknown && !magaza.acik('sohbet')) { const s = magaza.teklif('sohbet'); r.say = 'Buna kendi bilgimle cevap veremedim. ' + s.say; r.listen = true; }
    else if (r.unknown && note) r.say = note;
    else if (r.unknown && Phone.native) {
      const c = brain.cozum.bilinmeyen(text, chat.ready ? null : () => { show('ai')(); return { say: 'Sohbet sayfasını açıyorum. Oradaki adımları araç dururken yap, bir kez yetiyor.', end: true }; });
      if (c) { r.say = c.say; r.listen = true; } else r.say = 'Bunu da anlayamadım. Başka türlü söyler misin?';
    }
    chat.remember(text, r.say);
    if (r.act && Phone.cannot[r.act.type]) r = { say: Phone.cannot[r.act.type] };
    if (r.act && r.act.type === 'dial' && Phone.act) { dial(r.act.q); return; }
    if (r.act && !Phone.act) { say('Bunu telefona kurulan uygulama yapabilir. Bu deneme sayfası müziği ve haritayı açamaz.'); return; }
    if (r.act && r.act.type === 'openApp' && Phone.has) {
      const f = await Phone.has('app', r.act.q), n = f && f.names || [];
      if (mine !== turn) return;
      if (!n.length) { await say(f && f.error || `${r.act.q} telefonunda kurulu görünmüyor. Kurduktan sonra "${r.act.q} uygulamasını aç" dersen açarım.`); return r; }
      r.act = { type: 'app', q: n[0] }; r.say = `${n[0]} açılıyor.`;
    }
    // Harita ve müzik ekranı kapatabilir: önce söyle, sonra yap.
    if (r.say) await say(r.say);
    if (r.act) doAct(r.act);
    if (mine === turn && spoken && !r.end && (!r.act || stays(r.act)) && (r.listen || $('auto').checked)) startMic();
    return r;
  }

  // Müzik çalarken ya da başka uygulama açılınca mikrofonu açma.
  function stays(a) { return a.type === 'volume' || a.type === 'alarm' || a.do === 'pause'; }

  // Mikrofon
  const EARS = { short: ['Kısa', 7000, 1200], mid: ['Orta', 13000, 2200], long: ['Uzun', 22000, 3500] };
  let ear = EARS[store.get('ear')] ? store.get('ear') : 'mid', until = 0, last = '', tries = 0;
  function micUi(on) { listening = on; $('text').placeholder = on ? 'Seni dinliyorum' : 'Yazarak da sorabilirsin'; mood(); }
  function startMic() {
    if (!micOk || listening || inCall || (document.hidden && !hold() && !ringing)) return;
    micUi(true); until = Date.now() + (ringing ? 40000 : EARS[ear][1]); last = ''; tries = 0;
    // "Hey asistan" dinleyicisi mikrofonu bıraksın, sonra konuşma tanıma başlasın.
    const was = wakeRuns; wakeSync();
    if (was) setTimeout(() => { if (listening) Phone.listen(); }, 200); else Phone.listen();
  }
  function stopMic() { micUi(false); Phone.stopListening(); }
  Phone.on('partial', t => { if (listening) { last = t; $('text').placeholder = t; live(t); } });
  Phone.on('level', v => document.body.style.setProperty('--lv', Math.max(0, Math.min(1, (+v + 2) / 12)).toFixed(2)));
  Phone.on('heard', t => { if (!listening) return; use.heard++; micUi(false); ask(t, true); });
  Phone.on('listenEnd', why => {
    if (!listening) return;
    if (why === 'silence') {
      // Telefon sonucu vermeden kesmiş olabilir: duyduğu kadarını kullan.
      if (last.trim().length > 3) { const t = last; use.heard++; micUi(false); ask(t, true); return; }
      // Telefonun dinleyicisi birkaç saniyede pes eder; süre dolana kadar yeniden aç.
      if (Date.now() < until - 1500 && ++tries < 8) { setTimeout(() => { if (listening) Phone.listen(); }, 250); return; }
    }
    micUi(false); if (ringing) { if (why === 'silence') setTimeout(() => { if (ringing && !ringing.done) startMic(); }, 300); return; }
    if (hearing) { const f = hearing; hearing = null; f('', why); return; }
    if (mail.busy) { const r = mail.sus(); if (r) { use.silent++; say(r.say, false, true).then(() => mailSoon(2500)); return; } mailSoon(2500); }
    me.sus(); kural.sus(); brain.cozum.sus(); use.silent++;
    if (why === 'denied') { write('it', Phone.native ? 'Mikrofon izni yok. Telefon ayarlarından uygulamaya mikrofon izni ver.' : 'Burada mikrofon açılamadı. Sorunu yazabilir ya da hazır sorulara basabilirsin.'); if (!Phone.native) { micOk = false; $('mic').hidden = true; } }
    else if (why === 'network') write('it', 'Ses tanıma için internet gerekiyor. Bağlantını kontrol et.');
    else if (why === 'missing') write('it', 'Telefonda ses tanıma bulunamadı. Google uygulamasını kurup güncelle.');
  });
  $('mic').onclick = () => { if (listening) stopMic(); else { turn++; chat.stop(); silence(); startMic(); } };
  Phone.on('carAsk', t => ask(t));
  Phone.on('carPlay', () => { if (micOk && (!document.hidden || hold())) { if (!listening) $('mic').onclick(); } else ask('Aracın durumu nasıl?'); });
  Phone.on('carStop', () => { turn++; chat.stop(); silence(); if (listening) stopMic(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && listening && !hold() && !ringing) stopMic(); wakeSync(); if (!document.hidden) izHata = ''; izle(); if (!document.hidden && Phone.native) { handsUi(); msgUi(); if (guide && guide.open) { Phone.devices(); guide.refresh(); } } });
  Phone.micReady.then(ok => { micOk = ok; $('mic').hidden = !ok; });
  $('form').onsubmit = e => { e.preventDefault(); const t = $('text').value.trim(); if (t) { $('text').value = ''; ask(t); } };
  const chip = (t, f) => { const b = el('button', '', t); b.type = 'button'; b.onclick = f; $('chips').append(b); return b; };
  ['Aracın durumu nasıl?', 'Hararet kaç?', 'Klima kaç derece olsun?', 'Bana bir fıkra anlat'].forEach(c => chip(c, () => ask(c)));
  const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  [['Aracın durumu', 'Aracın durumu nasıl?', 'M4 13l2-5.5h12L20 13v5h-3v-2H7v2H4zM7.5 13h.1M16.5 13h.1'], ['Klima önerisi', 'Klima kaç derece olsun?', 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9'],
    ['Müzik aç', 'Müzik aç', 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z'], ['Yola devam?', 'Yola devam edebilir miyim?', 'M8 21l2-18M16 21 14 3M12 5v2M12 11v2M12 17v2']]
    .forEach(([n, q, d]) => { const b = el('button'); b.type = 'button'; b.innerHTML = icon(d); b.append(el('span', '', n)); b.onclick = () => ask(q); $('quick').append(b); });

  // Bağlantı
  async function connect(open, isDemo) {
    $('sheet').close(); disconnect(true); real = !isDemo;
    const mine = connect.id = (connect.id || 0) + 1;
    demo = null; setState('connecting', '');
    try {
      const l = await open();
      if (connect.id !== mine) { l.close(); return; }
      link = l; if (isDemo) demo = l;
      await car.connect(l);
      if (!isDemo) saveTrial('');
    } catch (e) {
      if (connect.id !== mine) return;
      if (!isDemo) saveTrial(e.message);
      if (guide && guide.open) guide.tell(plainError(e));
      disconnect(); say(plainError(e) + (isDemo ? '' : ' Olmazsa Menü\'den araç raporunu gönder.'));
    }
  }
  function disconnect(quietly) { connect.id = (connect.id || 0) + 1; car.stop(); if (link) link.close(); link = null; demo = null; if (!quietly) { setState('off', ''); keep(); } }
  Phone.on('linkLost', () => { if (state === 'connected' || state === 'connecting') { if (!link) return; if (state === 'connected') dropped(); else car.cut(); } });

  const seen = new Map(), OBD = /obd|elm|vlink|v-link|vgate|icar|viecar|scan/i;
  const useDev = d => { store.set('dev', d); newTrial(d); connect(() => Phone.open(d)); };
  function showDevs(list) {
    for (const d of list) seen.set(d.kind + d.id, d);
    modUi();
    const last = store.get('dev'), box = $('devs'), carId = Phone.wake ? Phone.about().car : ''; box.textContent = ''; $('others').textContent = '';
    const score = d => (last && last.id === d.id ? 2 : 0) + (OBD.test(d.name) ? 1 : 0);
    const any = [...seen.values()].some(d => !KARTLI(d) && score(d) && d.id !== carId);
    [...seen.values()].filter(d => !KARTLI(d)).sort((a, b) => score(b) - score(a)).forEach(d => {
      const b = el('button', '', d.name || 'Adsız cihaz'); b.type = 'button';
      b.append(el('span', '', (d.kind === 'ble' ? 'Bluetooth LE' : 'Eşleşmiş Bluetooth') + (score(d) ? ', büyük ihtimalle bu' : '')));
      b.onclick = () => useDev(d);
      // Teyp ve kulaklık OBD2 sanılmasın diye ayrı durur.
      (d.id === carId || (any && !score(d)) ? $('others') : box).append(b);
    });
  }
  Phone.on('noVoice', () => { write('it', 'Telefonda Türkçe konuşma sesi yok, bu yüzden yalnızca yazıyorum. Menüde "Asistanın sesi"nden Türkçe ses paketini aç.'); });
  Phone.on('devices', l => { showDevs(l); cihazGordum(); carList(); if (guide) guide.refresh(); });
  Phone.on('scanEnd', msg => { $('scan').disabled = false; $('scan').textContent = 'Yakındaki cihazları ara'; if (msg) $('sheetHelp').textContent = msg; if (guide && guide.open && guide.busy && state !== 'connecting') guide.tell(msg || (seen.size ? 'Listeden OBD2 cihazını seç.' : 'Cihaz bulunamadı. Takılı mı, kontak açık mı? Tekrar ara.')); });
  $('conn').onclick = () => {
    const on = state === 'connected' || state === 'connecting';
    $('cut').hidden = !on; $('useDemo').hidden = !!demo; $('noObd').hidden = (on && !demo) || yalin();
    $('sheetHelp').textContent = Phone.ios ? 'Bluetooth LE destekleyen OBD2 cihazını araca tak, kontağı aç ve yakındaki cihazları ara. Eski tip Bluetooth cihazlar iPhone ile çalışmaz.' : Phone.native ? 'OBD2 cihazını araca tak, kontağı aç. Cihaz listede yoksa ara ya da Bluetooth ayarlarından eşleştir (şifre genelde 1234).' : 'Gerçek araca bağlanmak için telefona kurulan uygulama gerekir. Burada deneme aracını kullanabilirsin.';
    $('scan').hidden = !Phone.native; $('btSet').hidden = !Phone.native || Phone.ios;
    if (Phone.native) Phone.devices();
    $('sheet').showModal();
  };
  $('scan').onclick = () => { $('scan').disabled = true; $('scan').textContent = 'Arıyorum'; Phone.scan(); };
  $('btSet').onclick = () => Phone.btSettings();
  document.querySelectorAll('dialog').forEach(d => {
    const b = el('button', 'x'); b.type = 'button'; b.setAttribute('aria-label', 'Kapat'); b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'; b.onclick = () => d.close();
    d.prepend(b);
    d.addEventListener('click', e => { if (e.target === d && e.clientY < d.getBoundingClientRect().top) d.close(); });
    d.addEventListener('close', () => { if (document.body.dataset.page === 'menu') menuUi(); });
  });
  $('cut').onclick = () => { $('sheet').close(); disconnect(); };
  $('noObd').onclick = () => { $('sheet').close(); cihazsizAc(); say('Tamam, cihazsız kullanıyoruz. Hızını ve yolculuğunu telefondan alırım. Bir ışık yanarsa bana anlat.'); };
  const startDemo = () => connect(async () => new DemoLink(), true);
  $('useDemo').onclick = startDemo;
  $('auto').checked = store.get('auto') !== false;
  $('auto').onchange = () => store.set('auto', $('auto').checked);
  if (!Phone.native) $('auto').checked = false;

  // Sohbet ayarı
  function aiUi() {
    $('aiState').textContent = chat.key ? (isClaudeKey(chat.key) ? 'Açık, Claude ile (ücretli).' : 'Açık, Google Gemini ile.') + ' Bana her şeyi sorabilirsin.' : 'Kapalı. Açınca aracınla ilgili ya da başka her soruya cevap veririm. Bir kez yapılır: aşağıdan "Ücretsiz Google anahtarı al"a bas, çıkan anahtarı kopyala, buraya yapıştırıp kaydet. Günlük sınırı vardır. Claude anahtarı da olur ama ücretlidir.';
    $('saveKey').textContent = chat.key ? 'Anahtarı değiştir ya da sil' : 'Anahtarı kaydet';
    $('model').value = chat.model; $('modelRow').hidden = !(chat.key && isClaudeKey(chat.key));
  }
  if (Phone.native) { chat.key = Phone.key.get(); const m = store.get('model'); if ([...$('model').options].some(o => o.value === m)) chat.model = m; }
  else Phone.sample.then(s => { chat.sample = s; });
  $('model').onchange = () => { chat.model = $('model').value; store.set('model', chat.model); };
  $('getKey').onclick = () => Phone.act({ type: 'keyPage' });
  $('saveKey').onclick = () => {
    const k = $('key').value.trim();
    if (k && !/^[\w.-]{25,}$/.test(k)) { $('aiState').textContent = 'Bu bir anahtara benzemiyor. Sayfadaki anahtarın tamamını kopyala.'; return; }
    if (!k && !chat.key) { $('aiState').textContent = 'Önce anahtarı kutuya yapıştır.'; return; }
    Phone.key.set(k); chat.key = k || null; chat.gemini = null; natural.wake(); $('key').value = ''; aiUi();
  };
  aiUi();

  // Kendiliğinden söylenecekler: konuşma ya da telefon görüşmesi bitene kadar bekler.
  function tell(title, text, n = 0, ara = 15000) {
    if (talking || listening || busy || inCall || ringing) { if (n * ara < 300000) setTimeout(() => tell(title, text, n + 1, ara), ara); return; }
    Phone.notify && Phone.notify(title, text, false); say(text);
  }
  // Yoldayken yarım saatte bir hava tahminine bakar. Konum izni daha önce verilmediyse sormaz.
  let skyCheck = 0;
  async function watchSky() {
    clearTimeout(skyCheck);
    if (!seyir() || demo) return;
    skyCheck = setTimeout(watchSky, 1800000);
    const own = state === 'connected' ? car.get('outside') : undefined, rows = own === undefined ? [] : [{ temp: own, code: 0, gust: 0 }];
    if (store.get('konumTamam')) { await weather(); if (Date.now() - skyAt < 3600000) rows.push(...ahead); }
    const t = road.hava(rows); if (t) tell('Hava uyarısı', t);
  }

  function openYardim() {
    const box = $('yaList'); box.textContent = '';
    [['Kaza yaptım', 'hot'], ['Yolda kaldım', 'hot'], ['112\'yi ara', 'hot'], ['Konumumu gönder'], ['En yakın hastane'], ['En yakın benzinlik'], ['En yakın servis'], ['Çekici bul'], ['En yakın otopark'], ['Buraya park ettim'], ['Arabamı bul']].forEach(([t, c]) => { const b = el('button', c || '', t); b.type = 'button'; b.onclick = () => { $('yardim').close(); ask(t, /^(Kaza|Yolda)/.test(t)); }; box.append(b); });
    $('yaPark').textContent = road.park ? `Son park yeri ${gunYaz(road.park.t, Date.now())} günü yazıldı. Telefondan çıkmaz.` : 'Park yeri yalnızca sen isteyince yazılır ve telefondan çıkmaz.';
    $('yardim').showModal();
  }
  function giderUi() {
    const box = $('gList'); box.textContent = ''; $('gSum').textContent = road.fuelText();
    if (magaza.acik('masraf_ozeti')) { $('gSum').textContent = masraf.metin(); masraf.list.slice(0, 20).forEach((x, i) => { const r = el('div', 'row'), b = el('button', '', 'Sil'); b.type = 'button'; b.setAttribute('aria-label', `${sayiYaz(x.tl)} liralık masrafı sil`); b.onclick = () => { masraf.sil(i); giderUi(); }; r.append(el('b', '', `${sayiYaz(x.tl)} lira, ${(MASRAF_TUR.find(k => k[0] === x.tur) || [0, 'diğer'])[1]}`), el('small', '', gunYaz(x.t, Date.now())), b); box.append(r); }); }
    road.fuel.slice(0, 40).forEach((x, i) => { const r = el('div', 'row'), b = el('button', '', 'Sil'); b.type = 'button'; b.setAttribute('aria-label', `${sayiYaz(x.tl)} liralık kaydı sil`); b.onclick = () => { road.dropFuel(i); giderUi(); }; r.append(el('b', '', `${sayiYaz(x.tl)} lira${x.lt ? `, ${String(x.lt).replace('.', ',')} litre` : ''}`), el('small', '', gunYaz(x.t, Date.now()) + (x.km ? `, ${sayiYaz(x.km)} kilometrede` : '')), b); box.append(r); });
  }
  $('gAdd').onclick = () => { const t = Math.round(+$('gTl').value); if (!(t > 0)) { $('gTl').focus(); return; } road.addFuel(t, +$('gLt').value || null); $('gTl').value = $('gLt').value = ''; giderUi(); };

  // Cihazsız kullanım: telefonun hızını izle. Ekran kapalıyken yalnızca yolculukta sürer.
  function cihazsizAc() {
    store.set('cihazsiz', true);
    if (state !== 'off') disconnect();
    if (!Phone.native) denemeSurusu(true);
    setState('off', ''); izle(true); menuUi();
  }
  function izle(sor) {
    const on = yalin() && (inCar || !document.hidden || surus.suruyor);
    if (!Phone.track || (on === izde && !sor) || (on && izHata && !sor)) return; // izin yoksa durmadan yeniden deneme
    izde = on; if (on) izHata = ''; Phone.track(on, !!sor);
  }
  Phone.on('hiz', d => {
    if (!yalin()) return;
    const ilk = surus.hiz === undefined, once = surus.suruyor;
    izHata = ''; surus.gel(d);
    if (ilk && surus.hiz !== undefined) { use.hiz = 1; store.set('konumTamam', true); if (Date.now() - skyAt > 900000) weather().then(() => paint()); }
    yolAl(once);
  });
  function yolAl(once) {
    if (surus.suruyor) {
      if (!once) { remind(true); clearTimeout(skyCheck); skyCheck = setTimeout(watchSky, 60000); keep(); }
      if (surus.hiz !== undefined) { if (!izDeneme) log.tick({ speed: surus.hiz }); const m = road.tick(surus.hiz); if (m) tell('Mola zamanı', m); }
    }
    yolculuk(seyir()); kural.tick(); paint(); carScreen();
  }
  Phone.on('hizYok', k => { izHata = k; izde = false; paint(); });
  Phone.on('perms', () => { if (yalin()) { izde = false; izHata = ''; izle(); } if ($('nasil').open) { const d = $('nList').querySelector('details[open]'); openHelp(d ? d.dataset.id : ''); } });
  setInterval(() => { if (!yalin()) return; if (!inCar && !surus.suruyor) { if (log.trip) log.close(); yolculuk(false); } izle(); paint(); }, 3000);
  $('dial').addEventListener('click', () => { if (yalin() && izHata) Phone.act(izHata === 'off' ? { type: 'permission', q: 'gps' } : { type: 'permission', q: 'location' }); });
  function arabada() {
    if (!yalin()) return;
    izHata = ''; izle(); yolculuk(true); clearTimeout(skyCheck); skyCheck = setTimeout(watchSky, 60000);
    setTimeout(() => { if (yalin() && inCar) greet(); }, 9000); setTimeout(cihazBak, 20000);
  }
  // Sonradan takılan cihazı kendim fark ederim, ama başkasının cihazına bağlanmamak için ilk seferinde sorarım.
  function cihazBak() { if (yalin() && Phone.native && Phone.perms && Phone.perms().bt === true && !(guide && guide.open)) { Phone.devices(); Phone.scan(); } }
  if (Phone.native) setTimeout(cihazBak, 12000);
  async function cihazGordum() {
    if (!yalin() || (guide && guide.open) || document.querySelector('dialog[open]') || brain.ask || busy || talking || listening || inCall || ringing) return;
    const S = store.get('obdSor') || {}, carId = Phone.wake ? Phone.about().car : '', d = [...seen.values()].find(x => OBD.test(x.name) && !KARTLI(x) && x.id !== carId && !(Date.now() - (S[x.id] || 0) < 7 * 86400000));
    if (!d) return;
    store.set('obdSor', { ...S, [d.id]: Date.now() });
    await say(`Yakında bir OBD2 cihazı görüyorum, adı ${d.name}. Senin cihazınsa bağlanayım mı?`);
    if (!yalin() || brain.ask) return;
    brain.ask = async () => { setTimeout(() => useDev(d), 300); return { say: 'Bağlanıyorum, kontak açık olsun.' }; }; brain.ask.open = true;
    if (micOk && !document.hidden) startMic();
  }
  // Tarayıcıdaki deneme: gerçek olmadığı ekranda yazar.
  function denemeSurusu(on) {
    clearInterval(izDeneme); izDeneme = null; if (!on) { surus.sifirla(); return; }
    let i = 0; izDeneme = setInterval(() => { if (!yalin()) { denemeSurusu(false); return; } i++; const once = surus.suruyor; surus.gel({ kmh: Math.max(0, 52 + 38 * Math.sin(i / 14) + 6 * Math.sin(i / 3)), acc: 5 }); yolAl(once); }, 1000);
  }

  // Bakım hatırlatma: arabadayken söyler, değilken yalnızca bildirim bırakır.
  let remindAt = 0;
  function remind(aloud) {
    if (!Phone.native || (guide && guide.open)) return;
    if (aloud && (talking || listening || busy || inCall || ringing)) { remindAt = setTimeout(() => remind(true), 15000); return; }
    const r = log.remind(); if (!r) return;
    Phone.notify(r.late ? 'Bakım zamanı geçti' : 'Bakım yaklaşıyor', r.text, false);
    if (aloud) say(r.text); else write('it', r.text);
  }
  setTimeout(() => { if (state !== 'connected' && state !== 'connecting') remind(false); }, 60000);

  function openBakim() { $('bList').textContent = ''; bakimUi(); $('bakim').showModal(); }
  function bakimUi(open) {
    const km = log.odo(), box = $('bList'), now = Date.now(), was = new Set([...box.querySelectorAll('details[open]')].map(x => x.dataset.id)); box.textContent = '';
    $('bKm').value = km === null ? '' : Math.round(km);
    $('bKmHelp').textContent = log.km ? `${gunYaz(log.km.t, now)} günü girildi, üstüne ${Math.round(log.km.plus)} kilometre saydım. Gösterge farklıysa düzelt.` : 'Girersen kilometreye göre de hatırlatırım, sonrasını bağlıyken kendim sayarım.';
    log.list().forEach(d => {
      const x = log.items[d.id] || {}, D = el('details', d.now && d.now.late ? 'late' : d.now && d.now.soon ? 'soon' : ''), s = el('summary'), f = (t, type, v, save, ph) => {
        const l = el('label', '', t + ' '), i = el('input'); i.type = type; i.value = v === undefined || v === null ? '' : v; if (type === 'number') { i.inputMode = 'numeric'; i.min = 1; } if (ph) i.placeholder = ph;
        i.onchange = () => { save(i.value); bakimUi(d.id); }; l.append(i); D.append(l);
      };
      s.append(el('b', '', d.n), el('small', '', d.now ? d.now.text : 'Yazılı değil')); D.append(s); D.open = open ? open === d.id : was.has(d.id); D.dataset.id = d.id;
      if (d.tarih) f('Son gün', 'date', x.due, v => v ? log.set(d.id, { due: v }) : log.drop(d.id));
      else {
        const b = el('button', 'go', 'Bugün yapıldı'); b.type = 'button'; b.onclick = () => { log.did(d.id); bakimUi(d.id); }; D.append(b);
        f('Son yapıldığı gün', 'date', x.at, v => v ? log.set(d.id, { at: v }) : log.drop(d.id));
        f('O günkü kilometre', 'number', x.km === undefined || x.km === null ? '' : Math.round(x.km), v => log.set(d.id, { km: v ? +v : null }));
        f('Kaç kilometrede bir', 'number', x.every || d.km, v => log.set(d.id, { every: +v || d.km }));
        f('Kaç ayda bir', 'number', x.ay || d.ay, v => log.set(d.id, { ay: +v || d.ay }));
        D.append(el('p', 'fine', 'Bu aralıklar geneldir. Aracının bakım kitapçığında yazanı gir.'));
      }
      box.append(D);
    });
  }
  $('bKm').onchange = () => { const v = +$('bKm').value.replace(/\D/g, ''); if (v) log.setKm(v); else { log.km = null; log.save(); } setTimeout(bakimUi, 300); };
  function openYol() {
    const T = log.today(), box = $('yList'), now = Date.now(); box.textContent = '';
    $('yToday').textContent = T.n ? `Bugün ${(Math.round(T.km * 10) / 10).toLocaleString('tr-TR')} kilometre, ${sureYaz(T.ms)}.` : log.trips.length ? 'Bugün kayıtlı yolculuk yok.' : 'Henüz kayıtlı yolculuk yok. OBD2 cihazına bağlıyken sürdükçe kendim kaydederim.';
    if (!T.n && !log.trips.length && yalin()) $('yToday').textContent = 'Henüz kayıtlı yolculuk yok. Konum izni açıkken sürdükçe kendim kaydederim.';
    log.trips.slice(0, 40).forEach(x => { const r = el('div', 'row'), t = new Date(x.start).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); r.append(el('b', '', log.tripText(x)), el('small', '', `${gunYaz(x.start, now)} ${t}${x.hot !== null ? `, en yüksek motor sıcaklığı ${x.hot} derece` : ''}${x.codes.length ? ', arıza: ' + x.codes.join(', ') : ''}`)); box.append(r); });
    $('yol').showModal();
  }

  // Menü: her satır şu anki ayarı da söyler.
  const open = id => () => { handsUi(); $(id).showModal(); };
  function menuUi() {
    const rate = $('vRate').selectedOptions[0].text.toLowerCase(), rows = [
      ['OBD2 cihazı', $('connText').textContent, 'M5 8h14l-2 8H7zM9 12h.1M12 12h.1M15 12h.1M12 16v4', $('conn').onclick],
      Phone.sound && ['Araba sesi ve ekranı', $('sndText').textContent, 'M4 10v4h4l5 4V6l-5 4zM17 9a4.5 4.5 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11', $('snd').onclick],
      ['Nasıl yapılır?', 'Her özelliği anlatır, eksik ayarı açar', 'M9 9a3 3 0 1 1 4 2.800c-.7.4-1 .9-1 1.700M12 17v.1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', () => openHelp()],
      ['Beni tanı', me.ad ? `${me.ad}, tercihlerin ve öğrettiğin sözler` : 'Adın, tercihlerin, öğrettiğin sözler', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20c.8-4 3.800-6 7.500-6s6.700 2 7.500 6', openMe],
      ['Kendi kuralların', kural.list.length ? `${kural.list.length} kural` : '"Hararet 100\'ü geçince haber ver" gibi', 'M4 7h10M4 12h16M4 17h8M17 5v4M14 15v4', kilit('kural', openKurallar)],
      magaza.list.length && ['Paketler', magaza.odeme.deneme ? 'Deneme, satış başlamadı' : Object.keys(magaza.alinan).length ? `${Object.keys(magaza.alinan).length} paketin açık` : 'Ek özellikler ve fiyatları', 'M4 8h16v12H4zM8 8V6a4 4 0 0 1 8 0v2', () => openPaketler()],
      modul && ['Cam ve klima kartı', modul.hazir ? 'Bağlı' : store.get('modul') ? 'Kayıtlı, şu an bağlı değil' : 'Takılıysa buradan bağla', 'M5 11l3-6h8l3 6v7H5zM5 11h14M9 14.500h6', () => { modUi(); $('modul').showModal(); }],
      ['Yolda yardım', 'Kaza, yolda kalma, 112, park yeri', 'M12 3l9 16H3zM12 9v5M12 16.500v.1', openYardim],
      ['Yakıt ve masraflar', masraf.ozet().toplam ? `Bu ay ${sayiYaz(masraf.ozet().toplam)} lira` : '"500 liralık benzin aldım" de, yazayım', 'M5 20V5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v15M4 20h11M7 9h5M14 11h2a2 2 0 0 1 2 2v3a1.500 1.500 0 0 0 3 0V9l-3-3', kilit('gider', () => { giderUi(); $('gider').showModal(); })],
      [`Bakım takvimi`, (() => { const d = log.due(), n = log.list().filter(x => x.now).length; return d.length ? `${d[0].n}: ${d[0].now.text}` : n ? `${n} kayıt, yaklaşan yok` : 'Yağ, muayene, sigorta hatırlatır'; })(), 'M5 6h14v14H5zM5 10.500h14M9 3.500v4M15 3.500v4M9 15l2 2 4-4', openBakim, log.due().length > 0],
      ['Yolculuklar', (T => T.n ? `Bugün ${Math.round(T.km)} kilometre, ${sureYaz(T.ms)}` : log.trips.length ? 'Son: ' + log.tripText(log.trips[0]) : 'Araca bağlıyken kendim kaydederim')(log.today()), 'M6 20c0-7 12-5 12-12a3 3 0 1 0-6 0c0 3 6 4 6 4M6 20a2 2 0 1 0 0-.1', kilit('gecmis', openYol)],
      Phone.wake && ['Dokunmadan konuş', !wakeOn ? 'Kapalı' : wakeBad ? 'Açılamadı, dokunup bak' : wakeText === 'Dinliyor' ? '"Hey asistan" demeni bekliyor' : 'Hazırlanıyor', 'M8 8a4 4 0 0 1 8 0c0 4-4 4.5-4 8a2.5 2.5 0 0 1-4.5 1.5M4 5a10 10 0 0 0 0 8', open('hands')],
      Phone.voice && ['Asistanın sesi', (source === 'local' && !/no|slow/.test(localState.kind) ? LOCAL.find(v => v[0] === person)[1] + ({ need: ' (indirilmedi)', get: ' (iniyor)', fail: ' (inemedi)' }[localState.kind] || '') : natural.ready ? 'Google, ' + NATURAL_VOICES.find(v => v[0] === natural.voice)[1].toLowerCase() : 'Telefonun sesi') + ', ' + rate, 'M5 10v4M9 7v10M13 4v16M17 8v8M21 11v2', () => { voiceUi(); $('voice').showModal(); }],
      Phone.messages && ['Gelen mesajlar', !store.get('msgs') ? 'Kapalı, açmak için dokun' : canMail() ? 'Sesle oku, sesle cevapla' : 'İzin bekliyor, dokun', 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5', () => { msgUi(); $('msgs').showModal(); }, store.get('msgs') !== true || !canMail()],
      Phone.calls && ['Gelen aramalar', store.get('calls') ? 'Sesle aç, meşgule at' : 'Kapalı, açmak için dokun', 'M6 3h4l2 5-2.500 1.500a11 11 0 0 0 5 5L16 12l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2', () => { callUi(); $('calls').showModal(); }, !store.get('calls')],
      Phone.native && ['Dinleme süresi', EARS[ear][0], 'M12 7v5l3.5 2M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z', () => { earUi(); $('ears').showModal(); }],
      Phone.native && ['Her konuda sohbet', chat.key ? 'Açık' : 'Kapalı, açmak ücretsiz', 'M4 5h16v11H11l-4.5 4v-4H4zM8.5 10.5h.1M12 10.5h.1M15.5 10.5h.1', open('ai'), !chat.key],
      Phone.native && ['Kontrol listesi', kontrol.sayi ? `${kontrol.liste.length} kontrolden ${kontrol.sayi} tanesi yapıldı` : 'Arabada sırayla ne deneyeceğini gösterir', 'M8 6h12M8 12h12M8 18h12M3.500 6l1 1 1.500-2M3.500 12l1 1 1.500-2M3.500 18l1 1 1.500-2', () => openKontrol()],
      Phone.native && ['Araç raporu gönder', 'Sorun olursa nedenini buradan buluruz', 'M12 15V4M7.5 8 12 3.5 16.5 8M5 13v7h14v-7', openReport]
      , Phone.native && ['Kurulum rehberi', store.get('kurulum') === 'bitti' ? 'Baştan gözden geçir' : 'Adım adım, birkaç dakika', 'M5 12.5l4.500 4.500L19 7.500', () => openGuide(), store.get('kurulum') !== 'bitti']
      , Phone.native && ['Hakkında', 'Sesler ve lisanslar', 'M12 11v5M12 8v.1M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z', () => $('info').showModal()]
    ].filter(Boolean);
    if (!Phone.native) rows.push(['Diğer ayarlar', 'Telefona kurulan uygulamada', 'M12 7v5M12 16v.1M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z', () => {}]);
    $('menu').textContent = '';
    rows.forEach(([n, v, d, f, hot]) => {
      const b = el('button', hot ? 'hot' : ''), i = el('span'), t = el('span'); b.type = 'button';
      i.innerHTML = icon(d); t.append(el('b', '', n), el('small', '', v)); b.append(i, t); b.insertAdjacentHTML('beforeend', icon('M9 5l7 7-7 7')); b.onclick = f;
      $('menu').append(b);
    });
  }
  function choose(box, list, now, f) {
    box.textContent = '';
    list.forEach(([id, n, sub]) => { const b = el('button', '', n); b.type = 'button'; if (sub) b.append(el('small', '', sub)); b.setAttribute('aria-pressed', id === now); b.onclick = () => f(id); box.append(b); });
  }
  function earUi() {
    choose($('earList'), Object.entries(EARS).map(([k, e]) => [k, e[0], `Konuşmaya başlaman için ${Math.round(e[1] / 1000)} saniye bekler`]), ear, k => { ear = k; store.set('ear', k); Phone.patience(EARS[k][2]); earUi(); });
  }
  if (Phone.patience) Phone.patience(EARS[ear][2]);

  const press = (id, f) => { $(id).onclick = () => { const on = $(id).getAttribute('aria-pressed') !== 'true'; $(id).setAttribute('aria-pressed', on); f(on); }; };
  press('dFault', on => { if (!demo) return; demo.dtcs = on ? ['P0301', 'P0420'] : []; if (!on) car.known = {}; car.scan().catch(() => {}); });
  press('dHot', on => { if (demo) { demo.hot = on; car.alerts = {}; } });
  press('dPark', on => { if (demo) demo.parked = on; });

  // Kopan ya da bilinen cihaza dokunmadan bağlanma. delays: denemeler arası bekleme.
  const plainError = e => /zaman aşımı|iptal/.test(e.message) ? 'Cihaz cevap vermiyor. Cihazı söküp tak, kontağı aç ve tekrar dene.' : e.message;
  async function reach(dev, delays, again, text) {
    disconnect(true); real = true;
    const mine = connect.id;
    let err = null;
    for (const d of delays) {
      setState('connecting', text);
      await new Promise(r => setTimeout(r, d));
      if (connect.id !== mine) return null;
      try {
        const l = await Phone.open(dev);
        if (connect.id !== mine) { l.close(); return null; }
        link = l;
        await car.connect(l, again);
        saveTrial('');
        return true;
      } catch (e) {
        if (connect.id !== mine) return null;
        err = e; car.stop(); if (link) link.close(); link = null; saveTrial(e.message);
      }
    }
    return err;
  }
  async function dropped() {
    const dev = trial && trial.dev;
    saveTrial('Araçla bağlantı koptu');
    if (!dev) { car.stop(); setState('lost', 'Araçla bağlantı koptu'); return; }
    const r = await reach(dev, [1500, 6000, 15000], true, 'Bağlantı koptu, kendim tekrar bağlanıyorum');
    if (r === true) { use.back++; say('Araca yeniden bağlandım.'); }
    else if (r) setState('lost', 'Araçla bağlantı koptu');
  }
  async function auto(delays) {
    const dev = store.get('dev');
    if (!dev || !dev.id || state === 'connected' || state === 'connecting') return;
    newTrial(dev);
    const r = await reach(dev, delays, false, 'OBD2 cihazına kendim bağlanıyorum');
    if (r && r !== true) { setState('off', ''); write('it', 'OBD2 cihazına kendim bağlanamadım. ' + plainError(r)); }
  }

  // Deneme kaydı: son gerçek bağlantı denemesi, uygulama kapansa da kalır.
  const use = { heard: 0, silent: 0, woke: 0, back: 0, wakeErr: '' };
  let trial = store.get('trial');
  function newTrial(d) {
    if (store.get('sent')) {
      store.set('sent', false);
      Object.assign(use, { heard: 0, silent: 0, woke: 0, wakeErr: '' });
    }
    use.back = 0;
    trial = { dev: { id: d.id, name: d.name, kind: d.kind }, link: [], diag: null, fail: '', use };
    car.diag = null;
  }
  function saveTrial(fail) {
    if (!trial) return;
    if (car.diag) trial.diag = car.diag;
    // Araç değiştiyse (dili ya da verdiği bilgiler farklıysa) önceki aracın adı rapora yapışmasın.
    const D = car.diag, fp = D && D.gives.length ? D.proto + ' ' + D.gives.join() : '';
    if (fp && store.get('fp') && store.get('fp') !== fp) store.set('form', null);
    if (fp) store.set('fp', fp);
    trial.fail = fail; use.natural = natural.count; use.naturalErr = natural.err; trial.use = use; store.set('trial', trial);
  }
  Phone.on('linkInfo', t => { if (trial && trial.link.length < 40) trial.link.push(t); });
  setInterval(() => { if (state === 'connected' && !demo) saveTrial(''); }, 20000);

  const F = { make: 'rMake', model: 'rModel', year: 'rYear', note: 'rNote' };
  const form = () => Object.fromEntries(Object.entries(F).map(([k, id]) => [k, $(id).value.trim()]));
  const repText = () => buildReport(form(), { ...Phone.about(), kip: yalin() ? `OBD2 cihazı olmadan. Telefondan hız: ${izHata === 'denied' ? 'konum izni yok' : izHata === 'off' ? 'konum kapalı' : use.hiz ? 'geldi' : 'gelmedi'}` : '', use }, yalin() ? null : trial, $('rBen').checked ? me.rapor() : '', kontrol.rapor());
  $('rBen').onchange = () => { $('rText').textContent = repText(); };
  // Arabada yapılacak kontroller: sıradaki açık durur, işaretler rapora girer.
  function openKontrol(ac) {
    const L = kontrol.liste, d = kontrol.d, sira = ac || (kontrol.sira || {}).id, b = $('koList'); b.textContent = '';
    $('koSay').textContent = kontrol.sayi === L.length ? 'Hepsi bitti. Şimdi raporu hazırla ve gönder.' : `${L.length} kontrolden ${kontrol.sayi} tanesi yapıldı.`;
    let yer = '';
    L.forEach((x, i) => {
      if (x.yer !== yer) { yer = x.yer; b.append(el('h3', '', yer)); if (i) b.append(el('p', 'fine', 'Sürerken telefona dokunma. İşaretlemeyi durunca yap.')); }
      const k = el('details', 'kon ' + (d[x.id] || '')), s = el('summary', '', `${i + 1}. ${x.ad}`), r = el('div', 'row');
      if (d[x.id]) s.append(el('small', '', d[x.id] === 'oldu' ? 'Oldu' : 'Olmadı'));
      k.open = x.id === sira;
      [['oldu', 'Oldu'], ['olmadi', 'Olmadı']].forEach(([v, t]) => { const q = el('button', '', t); q.type = 'button'; q.setAttribute('aria-pressed', d[x.id] === v); q.onclick = () => { kontrol.isaret(x.id, v); openKontrol(); menuUi(); }; r.append(q); });
      k.append(s, el('p', '', x.nasil), r); b.append(k);
    });
    $('koSil').hidden = !kontrol.sayi;
    if (!$('kontrol').open) $('kontrol').showModal();
  }
  $('koSil').onclick = () => { kontrol.sil(); openKontrol(); menuUi(); };
  $('koRap').onclick = () => { $('kontrol').close(); openReport(); };
  $('rKon').onclick = () => { $('rep').close(); openKontrol(); };
  $('lis').ontoggle = () => { $('lis').querySelector('pre').textContent = window.LISANSLAR || ''; };
  function openReport() {
    if (state === 'connected' && !demo) saveTrial('');
    const f = store.get('form') || {};
    for (const k in F) $(F[k]).value = f[k] || '';
    $('rMsg').textContent = trial || yalin() ? '' : 'Bu telefonda henüz araca bağlanma denenmedi. Önce araçta dene, sonra gönder.';
    $('rBen').checked = false; $('rBenBox').hidden = !me.rapor();
    $('rText').textContent = repText();
    $('rep').showModal();
  }
  for (const k in F) $(F[k]).oninput = () => { $('rMsg').textContent = ''; store.set('form', form()); $('rText').textContent = repText(); };
  $('rSend').onclick = () => {
    const f = form();
    if (!f.make || !f.model || !/^(19|20)\d\d$/.test(f.year)) { $('rMsg').textContent = 'Önce markayı, modeli ve dört haneli yılı yaz.'; return; }
    $('rMsg').textContent = '';
    store.set('sent', true);
    Phone.act({ type: 'share', q: repText() });
  };

  // "Hey asistan" ve arabaya binince açılma. Dinleme telefonun içinde yapılır.
  let wakeOn = !!Phone.wake && store.get('wake') === true, wakeRuns = false, wakeText = '', wakeBad = false, inCar = false;
  // Uygulama ekranda değilken yalnızca yolculuk sürüyorsa dinle.
  function hold() { return wakeOn && !wakeBad && !inCall && (!document.hidden || inCar || seyir() || state === 'connecting'); }
  function wakeSync() {
    if (!Phone.wake) return;
    const w = hold() && !ringing && !listening && !talking && !busy;
    if (w !== wakeRuns) { wakeRuns = w; Phone.wake(w); }
    keep();
  }
  let kept = '', real = false; // real: deneme aracı değil, gerçek cihaz
  function keep() {
    const l = real && (state === 'connected' || state === 'connecting'), k = l + '|' + hold();
    if (k !== kept) { kept = k; Phone.keep(l, hold()); }
  }
  function setWake(on) { wakeOn = on; wakeBad = false; wakeText = on ? 'Hazırlanıyor' : ''; store.set('wake', on); wakeSync(); handsUi(); }
  function handsUi() {
    if (!Phone.wake) return;
    const a = Phone.about();
    $('wakeOpt').checked = wakeOn;
    if (guide && guide.open) { if (guide.steps[guide.at].id === 'hey' && wakeOn) guide.msg = wakeText === 'Dinliyor' ? 'Tamam, artık "Hey asistan" diyebilirsin.' : wakeText; guide.refresh(); }
    if (document.body.dataset.page === 'menu') menuUi();
    $('wakeState').textContent = wakeOn && wakeText ? wakeText + (wakeText.endsWith('.') ? '' : '.') : Phone.wakeNote ? Phone.wakeNote : 'İlk açılışta 35 MB ses modeli bir kez iner. Bu dinleme telefonun içinde kalır, ses hiçbir yere gitmez. "Buyur" dedikten sonra söylediğin Google ses tanımaya gider.';
    if (!Phone.setCar) return;
    $('carHelp').textContent = !a.car ? 'Arabanın müzik ya da telefon Bluetooth\'unu seçersen, arabaya binince uygulama kendiliğinden açılır. OBD2 cihazını seçme.' : a.overlay ? 'Arabaya binince uygulama kendiliğinden açılır ve bağlanır. İnince dinleme durur.' : 'Arabaya binince bildirim gelir, ona dokunursun. Hiç dokunmamak için aşağıdaki izni ver.';
    $('overlay').hidden = $('appInfo').hidden = !a.car || a.overlay;
    $('xiaomi').hidden = !a.car || !/xiaomi|redmi|poco/i.test(a.phone);
  }
  function carList() {
    if (!Phone.setCar) { [...$('car').querySelectorAll('h3, label')].forEach(x => { x.hidden = true; }); $('carHelp').hidden = true; return; }
    const s = $('carBt'), id = Phone.about().car, last = store.get('dev');
    s.textContent = '';
    s.append(new Option('Seçilmedi', ''), ...[...seen.values()].filter(d => d.kind === 'classic' && !(last && last.id === d.id)).map(d => new Option(d.name || 'Adsız cihaz', d.id)));
    s.value = [...s.options].some(o => o.value === id) ? id : '';
  }
  $('wakeOpt').onchange = () => setWake($('wakeOpt').checked);
  $('carBt').onchange = () => { Phone.setCar($('carBt').value); handsUi(); };
  $('xiaomi').onclick = () => { $('carHelp').textContent = 'Xiaomi\'de iki izin daha gerekir. Açılan sayfada "Arka planda çalışırken yeni pencere aç" iznini ver. Bir de uygulama bilgisinden "Otomatik başlatma"yı aç.'; Phone.act({ type: 'xiaomi' }); };
  $('overlay').onclick = () => Phone.act({ type: 'overlay' });
  $('appInfo').onclick = () => { $('carHelp').textContent = 'Açılan sayfada sağ üstteki üç noktaya bas, "Kısıtlanmış ayarlara izin ver"i seç. Sonra geri gelip izni ver.'; Phone.act({ type: 'appInfo' }); };
  Phone.on('wakeState', d => { wakeText = d.text; if (d.kind === 'error') { wakeBad = true; wakeRuns = false; use.wakeErr = d.text; write('it', d.text); keep(); } handsUi(); });
  Phone.on('wakeAgain', () => { wakeRuns = false; wakeSync(); });
  Phone.on('wakeOff', () => { if (listening) stopMic(); setWake(false); });
  function buyur() { voice(me.ad ? `Buyur ${me.ad}.` : 'Buyur.', false, true, true).then(() => { if (!talking) startMic(); }); }
  Phone.on('wake', rest => {
    wakeRuns = false;
    if (guide && guide.open) return;
    if (listening || talking || busy || ringing || inCall) return;
    use.woke++;
    if (rest && rest.trim().length > 2) { use.onego = (use.onego || 0) + 1; ask(rest.trim(), true, true); } else buyur();
  });
  if (Phone.wakeLevel) { const l = store.get('wakeLv'); $('wakeLv').value = l === null ? 1 : l; Phone.wakeLevel(+$('wakeLv').value); $('wakeLv').onchange = () => { store.set('wakeLv', +$('wakeLv').value); Phone.wakeLevel(+$('wakeLv').value); }; } else $('wakeLvRow').hidden = true;
  Phone.on('carHere', () => { inCar = true; modBagla(); wakeSync(); arabada(); auto([0, 8000, 20000, 40000]); });
  Phone.on('carGone', () => { inCar = false; if (yalin()) { surus.bitir(); log.close(); } setTimeout(izle, 0); if (listening) stopMic(); chat.stop(); silence(); if (state !== 'off') disconnect(); wakeSync(); bitti(); });
  if (Phone.wake) setInterval(wakeSync, 500);

  // Araba sesi: OBD2'den ayrı bağlantı, ayrı gösterilir.
  function soundUi() {
    const s = Phone.sound(), t = [s.auto ? 'Android Auto' : '', s.carplay ? 'CarPlay' : '', s.name || ''].filter(Boolean).join(', ');
    $('snd').className = 'tie' + (t ? ' on' : '');
    $('sndText').textContent = t || 'Bağlı değil';
    if (Phone.ios) { $('sndSet').hidden = true; $('sndHelp').textContent = t ? `Şu an bağlı: ${t}. Asistanın sesi arabanın hoparlöründen çıkar.` : 'Şu an bağlı değil, ses telefondan çıkıyor. Arabanı iPhone\'un Bluetooth ayarlarından eşleştir ya da CarPlay\'e bağla.'; return; }
    $('sndHelp').textContent = t ? `Şu an bağlı: ${t}. Sesi duymuyorsan arabanın teybinde kaynak olarak Bluetooth'u${s.auto ? ' ya da Android Auto\'yu' : ''} seç.` : 'Şu an bağlı değil, ses telefondan çıkıyor. Arabanın teybini Bluetooth ayarlarından eşleştir. CarPlay yalnızca iPhone\'da olur, Android\'de karşılığı Android Auto\'dur.';
  }
  if (Phone.sound) {
    $('snd').hidden = false;
    soundUi(); setInterval(() => { if (!document.hidden) soundUi(); }, 4000);
    $('snd').onclick = () => { soundUi(); Phone.devices(); handsUi(); $('car').showModal(); };
    $('sndSet').onclick = () => Phone.btSettings();
  }

  // Ses: doğal (internetli) ya da telefonun kendi sesi
  // Doğal ses dosyası telefonda yok: indirilmeyi bekliyor, iniyor ya da inemedi.
  const AWAY = /need|get|fail/;
  function voiceUi() {
    const bad = /no|slow/.test(localState.kind), K = [];
    if (Phone.localVoice) K.push(['local', 'Telefonun içinde', 'Önerilen. İnternet, anahtar ve ücret istemez']);
    K.push(['google', 'Google sesi', natural.usable || source === 'google' ? 'İnternetle, ücretsiz hak kadar' : 'İnternet ve Google anahtarı ister'], ['phone', 'Telefonun kendi sesi', 'En sade olanı, her telefonda çalışır']);
    choose($('vKind'), K, source, k => { source = k; saveVoice(); voiceUi(); sample(); });
    $('vGet').hidden = source !== 'local' || !/need|fail/.test(localState.kind); $('vGet').textContent = localState.kind === 'fail' ? 'Tekrar dene' : 'Doğal sesi indir';
    $('vKey').hidden = source !== 'google' || natural.usable;
    $('vHelp').textContent = source === 'local' ? (localState.kind === 'slow' ? 'Bu telefon doğal sesi yeterince hızlı üretemiyor, o yüzden telefonun kendi sesi konuşuyor.' : bad ? localState.text + ' Telefonun kendi sesi konuşuyor.' : localState.kind === 'ready' ? 'Beğendiğin sesi seç, seçince örnek okur.' : AWAY.test(localState.kind) ? localState.text + ' O zamana kadar telefonun sesi konuşur.' : 'Ses hazırlanıyor, birkaç saniye sürer.')
      : source === 'phone' ? 'Beğendiğin sesi seç, seçince örnek okur.'
      : !natural.usable ? (chat.key ? 'Bu ses Google anahtarıyla çalışır, sende Claude anahtarı var.' : 'Bu ses için sohbetin Google anahtarı gerekiyor.')
      : !natural.ready ? `Google sesi şu an dinleniyor (${natural.err || 'ücretsiz ses hakkı doldu'}), birazdan döner.`
      : 'Beğendiğin sesi seç, seçince örnek okur. Hak biterse ya da internet giderse telefonun sesi devam eder.';
    if (source === 'local') choose($('vList'), bad ? [] : magaza.acik('sesler') ? LOCAL : LOCAL.slice(0, 2), person, v => { person = v; saveVoice(); voiceUi(); sample(); });
    else if (source === 'google') choose($('vList'), natural.usable ? NATURAL_VOICES : [], natural.voice, v => { natural.voice = v; saveVoice(); voiceUi(); sample(); });
    else { const L = Phone.voices(); choose($('vList'), L.length > 1 ? L.map((n, i) => [n, 'Ses ' + (i + 1)]) : [], store.get('phoneVoice') || L[0], v => { store.set('phoneVoice', v); Phone.pickVoice(v); voiceUi(); sample(); }); }
  }
  const sample = () => { silence(); if (source === 'local' && AWAY.test(localState.kind)) return; const n = source === 'local' ? LOCAL.find(v => v[0] === person)[1] : ''; voice(n ? `Merhaba, ben ${n}, senin araç asistanın. Bugün yolculuk nereye?` : 'Merhaba, ben araç asistanın. Bugün yolculuk nereye?'); };
  // Sesli istek: "erkek sesi istiyorum", "Emre konuşsun". Söylenecek cevabı döndürür, cevap yeni sesle okunur.
  function askVoice(v) {
    if (Phone.localVoice && !/no|slow/.test(localState.kind)) {
      const now = LOCAL.find(x => x[0] === person), man = v.who === 'erkek', fits = x => x[2].startsWith(man ? 'Erkek' : 'Kadın');
      const to = v.name ? LOCAL.find(x => plainTr(x[1]) === v.name) : fits(now) ? now : LOCAL.find(fits);
      const same = source === 'local' && to === now;
      source = 'local'; person = to[0]; saveVoice();
      if (localState.kind === 'get') return `Tamam, ${to[1]} sesini seçtim. Ses dosyası iniyor, bitince o sesle konuşacağım.`;
      if (AWAY.test(localState.kind)) return `Tamam, ${to[1]} sesini seçtim. Bu sesin önce inmesi gerekiyor. Durunca Menü'den Asistanın sesi'ne girip indir.`;
      return same ? `Zaten ${to[1]} sesiyle konuşuyorum.` : `Tamam, artık ben ${to[1]}. Bundan sonra bu sesle konuşacağım.`;
    }
    if (source === 'google' && natural.usable && !v.name) {
      const to = NATURAL_VOICES.find(x => (/Achird|Charon|Puck/.test(x[0]) ? 'erkek' : 'kadin') === v.who);
      if (to) { natural.voice = to[0]; saveVoice(); return 'Tamam, bundan sonra bu sesle konuşacağım.'; }
    }
    return 'Burada yalnızca telefonun kendi sesi çalışıyor, onu değiştiremiyorum.';
  }
  function useVoice() { natural.on = source === 'google'; if (Phone.localVoice) Phone.localVoice(source === 'local' ? person : -1); }
  function saveVoice() { store.set('ses', { source, person, google: natural.voice }); useVoice(); }
  Phone.on('localVoice', d => { localState = d; use.local = { ready: 'çalışıyor', slow: 'telefon yavaş kaldı', no: 'açılamadı', loading: 'hazırlanıyordu', need: 'indirilmedi', get: 'iniyordu', fail: 'inemedi' }[d.kind] + ', ' + d.text; if ($('voice').open) voiceUi(); if (guide) guide.voiceState(d); if (document.body.dataset.page === 'menu') menuUi(); });
  if (Phone.voice) {
    const v = store.get('voice') || { rate: '0.85', level: '1' }, n = store.get('ses') || {};
    source = /^(google|phone)$/.test(n.source) ? n.source : Phone.localVoice ? 'local' : 'phone';
    if (LOCAL.some(x => x[0] === n.person)) person = n.person;
    if (NATURAL_VOICES.some(x => x[0] === n.google)) natural.voice = n.google;
    if (store.get('phoneVoice')) Phone.pickVoice(store.get('phoneVoice'));
    $('vRate').value = v.rate; $('vLevel').value = v.level;
    const put = () => { const n = { rate: $('vRate').value, level: $('vLevel').value }; store.set('voice', n); Phone.voice(+n.rate, +n.level); };
    put(); useVoice();
    $('vRate').onchange = $('vLevel').onchange = put;
    $('vTest').onclick = sample;
    $('vGet').onclick = () => Phone.voiceGet();
    $('vKey').onclick = () => { $('voice').close(); $('ai').showModal(); };
    $('vMore').hidden = Phone.ios;
    $('vMore').onclick = () => Phone.act({ type: 'ttsSettings' });
  }

  if (Phone.calls && store.get('calls')) Phone.calls(true);
  msgUi(); kSync();

  // Kurulum rehberi
  if (Phone.native) guide = new Setup({
    $, el, phone: Phone, get: k => store.get(k), set: (k, v) => store.set(k, v), about: () => Phone.about ? { ...Phone.about() } : {},
    voiceName: () => source === 'local' && /loading|ready/.test(localState.kind) ? LOCAL.find(v => v[0] === person)[1] : '', preparing: () => source === 'local' && localState.kind === 'loading',
    voices: () => Phone.localVoice && !/no|slow/.test(localState.kind) ? LOCAL.slice(0, 2).map(([id, n, s]) => [id, n, s.split(',')[0], source === 'local' && id === person]) : [],
    away: () => source === 'local' && AWAY.test(localState.kind) ? localState : null, getVoice: () => Phone.voiceGet(),
    pickVoice: id => { source = 'local'; person = id; saveVoice(); },
    speak: t => { silence(); voice(t); }, hush: silence,
    hear: f => { hearing = f; turn++; silence(); startMic(); }, hearStop: () => { hearing = null; if (listening) stopMic(); },
    scan: () => { guide.tell('Arıyorum, birkaç saniye sürer.', true); Phone.devices(); Phone.scan(); },
    devices: () => { const last = store.get('dev'), carId = Phone.wake ? Phone.about().car : ''; return [...seen.values()].filter(d => d.id !== carId && !KARTLI(d)).map(d => ({ ...d, now: last && last.id === d.id, best: OBD.test(d.name) })).sort((a, b) => b.best - a.best).filter((d, i, l) => d.best || !l[0].best).slice(0, 6); },
    connected: () => state === 'connected' && !demo, connect: d => useDev(d), cihazsiz: () => cihazsizAc(),
    cars: () => { const last = store.get('dev'); return [...seen.values()].filter(d => d.kind === 'classic' && !(last && last.id === d.id) && !OBD.test(d.name)); },
    setCar: id => { Phone.setCar(id); handsUi(); }, act: type => Phone.act({ type }), bt: () => Phone.btSettings(),
    wake: () => setWake(true), calls: () => Phone.calls(true, true)
  });
  function openGuide() { guide.start(); Phone.devices(); }

  go('drive'); paint(); setState('off', '');
  if (!Phone.native) startDemo();
  else {
    const a = Phone.about(), dev = store.get('dev');
    handsUi();
    if (a.auto) { inCar = true; wakeSync(); modBagla(); arabada(); }
    if (dev && dev.id) auto(a.auto ? [0, 8000, 20000, 40000] : [0, 5000]);
    else if (!store.get('kurulum')) openGuide();
    else if (yalin()) write('it', 'Merhaba, ben araç asistanın. OBD2 cihazı olmadan çalışıyorum. Bir ışık yandıysa ya da ses duyuyorsan anlat.');
    else write('it', 'Merhaba, ben araç asistanın. OBD2 cihazını tak, yukarıdan bağlan.' + (Phone.wake ? ' Dokunmadan konuşmak için Menü\'den "Hey asistan"ı bir kez aç.' : ' Konuşmak için ortadaki mavi düğmeye bas.'));
  }
}
