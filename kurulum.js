// İlk açılış rehberi: her adım bir iş, hepsi atlanabilir, asistan da sesle anlatır.
// Yalnızca telefonun desteklediği adımlar gösterilir; bu yüzden Android ve iPhone aynı dosyayı kullanır.
(function (g) {
  const PIC = {
    ses: '<path d="M30 52v16M46 40v40M62 26v68M78 40v40M94 48v24M110 54v12"/>',
    mik: '<rect x="54" y="22" width="32" height="50" rx="16"/><path d="M42 58a28 28 0 0 0 56 0M70 86v14M56 100h28"/>',
    // Sürücü tarafı: direksiyon, altında OBD2 girişi
    obd: '<path d="M8 34c30-12 94-12 124 0v22H8z"/><circle cx="62" cy="58" r="30"/><circle cx="62" cy="58" r="8"/><path d="M32 58h22M70 58h22M62 66v22"/><path class="hot" d="M98 84h32l-5 16h-22z"/><path class="hot" d="M107 91h.1M114 91h.1M121 91h.1M114 64v12M109 71l5 5 5-5"/>',
    araba: '<path d="M18 76l10-26h56l20 26v20H18zM30 96v8M92 96v8M34 74h.1M88 74h.1"/><path class="hot" d="M104 40a16 16 0 0 1 0 22M113 31a29 29 0 0 1 0 40"/>',
    hey: '<path d="M48 44a22 22 0 0 1 44 0c0 22-22 24-22 44a14 14 0 0 1-25 8"/><path class="hot" d="M30 24a46 46 0 0 0 0 42M18 14a66 66 0 0 0 0 62"/>',
    tel: '<path d="M42 24h16l8 24-12 8a46 46 0 0 0 24 24l8-12 24 8v16a10 10 0 0 1-10 10A68 68 0 0 1 32 34a10 10 0 0 1 10-10"/>',
    son: '<path d="M70 14l44 16v32c0 24-18 42-44 48-26-6-44-24-44-48V30zM50 62l14 14 28-30"/>'
  };

  // app: uygulamanın rehbere açtığı işler (app.js içinde tanımlanır)
  class Setup {
    constructor(app) {
      this.a = app; this.at = 0; this.msg = ''; this.busy = false;
      const P = app.phone;
      this.steps = [
        { id: 'ses', pic: 'ses', t: 'Merhaba, tanışalım', p: 'Birkaç dakikada her şeyi birlikte kuracağız.' + (app.voices().length ? ' Önce sesimi seç.' : ''), say: () => `Merhaba, ben ${app.voiceName() ? app.voiceName() + ', senin ' : ''}araç asistanın. Birlikte kısa bir kurulum yapacağız.${app.voices().length ? ' Önce sesimi seç.' : ''}`, on: () => true, draw: b => this.voices(b), done: () => { const v = app.away(); return !v || v.kind === 'get'; } },
        { id: 'mik', pic: 'mik', t: 'Seni duyayım', p: 'Düğmeye bas, mikrofon izni ver ve "merhaba" de.', say: 'Şimdi seni duymam lazım. Düğmeye bas, izin ver ve merhaba de.', on: () => !(g.WebBridge && !g.WebBridge.hears), act: ['Mikrofonu dene', () => this.hear()], done: () => app.get('mikTamam') === true },
        { id: 'obd', pic: 'obd', t: 'OBD2 cihazını tak', p: 'Girişi genelde direksiyonun altında, dizine yakın bir yerdedir. Cihazı tak, kontağı aç, sonra ara.' + (P.ios ? ' Cihaz Bluetooth LE olmalı.' : ''), say: 'OBD 2 cihazını direksiyonun altındaki girişe tak, kontağı aç ve düğmeye bas. Cihazın yoksa cihazım yok düğmesine bas, onsuz da kullanabilirsin.', on: () => !!P.scan, act: ['Cihazı ara', () => app.scan()], draw: b => this.devs(b), done: () => app.connected() || !!app.get('dev') || app.get('cihazsiz') === true },
        { id: 'araba', pic: 'araba', t: 'Arabanı tanıt', p: 'Listeden arabanın Bluetooth\'unu seç. Arabaya binince kendiliğimden açılırım, sesim de hoparlörden gelir. Listede yoksa önce telefonu arabaya eşleştir.', say: 'Listeden arabanın Bluetooth adını seç. Sonra arabaya her bindiğinde kendiliğimden açılırım.', on: () => !!P.setCar, draw: b => this.cars(b), done: () => { const I = app.about(); return !!I.car && I.overlay; } },
        { id: 'hey', pic: 'hey', t: 'Dokunmadan konuş', p: '"Hey asistan" deyince seni dinlerim. ' + (P.ios ? '' : 'Bunun için bir kez 35 MB ses dosyası iner. ') + 'Beklerken sesin telefondan çıkmaz.', say: 'Hey asistan deyince seni dinlememi istersen bunu aç.', on: () => !!P.wake, act: ['"Hey asistan"ı aç', () => app.wake()], done: () => app.get('wake') === true },
        { id: 'tel', pic: 'tel', t: 'Telefonuna bakayım', p: 'Telefon çalınca arayanı söylerim. "Aç" ya da "meşgule at" demen yeter. Numaralar telefondan çıkmaz.', say: 'Telefonun çalınca kimin aradığını söyleyeyim mi? Aç ya da meşgule at demen yeter.', on: () => !!P.calls, act: ['Aramaları sesle yönet', () => app.calls()], done: () => app.get('calls') === true },
        { id: 'son', pic: 'son', t: 'Hazırız', p: '', say: 'Her şey hazır. Bana arabandaki bir sesi, bir ışığı ya da arızayı sorabilirsin. İyi yolculuklar.', on: () => true, draw: b => this.summary(b), done: () => true }
      ].filter(s => s.on());
      app.$('suNext').onclick = () => this.next();
      app.$('suBack').onclick = () => this.back();
      app.$('suGo').onclick = () => { const s = this.steps[this.at]; if (s.act && !this.busy) s.act[1](); };
      app.$('setup').addEventListener('close', () => { app.hearStop(); app.hush(); app.set('kurulum', this.at === this.steps.length - 1 ? 'bitti' : 'yarim'); });
    }
    get open() { return this.a.$('setup').open; }
    start(at = 0) { this.at = at; this.msg = ''; this.busy = false; this.a.$('setup').showModal(); this.show(true); }
    step(d) { this.a.hearStop(); this.at += d; this.msg = ''; this.busy = false; this.show(true); this.a.$('setup').scrollTop = 0; }
    next() { if (this.at === this.steps.length - 1) this.a.$('setup').close(); else this.step(1); }
    /** Geri tuşu: ilk adımda rehberi kapatır. */
    back() { if (this.at) this.step(-1); else this.a.$('setup').close(); }
    tell(t, busy) { this.msg = t; this.busy = !!busy; this.show(); }
    /** Doğal sesin durumu değişti. Yüzde ilerlerken ekranı baştan çizme, dokunuş kaybolmasın. */
    voiceState(d) {
      const p = this.a.$('suVoice'), was = this.voice; this.voice = d.kind;
      if (!this.open) return;
      if (d.kind === 'get' && was === 'get' && p) p.textContent = d.text;
      else this.show(d.kind === 'ready' && this.came && this.steps[this.at].id === 'ses');
      this.came = d.kind === 'get' || (this.came && d.kind === 'loading');
    }
    refresh() { if (this.open) this.show(); }

    show(speak) {
      const { $, el } = this.a, s = this.steps[this.at], ok = s.done(), last = this.at === this.steps.length - 1;
      $('suPic').innerHTML = `<svg viewBox="0 0 140 118" aria-hidden="true">${PIC[s.pic]}</svg>`;
      $('suBar').style.width = `${Math.round((this.at + 1) / this.steps.length * 100)}%`;
      $('suCount').textContent = `${this.at + 1} / ${this.steps.length}`;
      $('suTitle').textContent = s.t; $('suText').textContent = s.p; $('suText').hidden = !s.p;
      $('suMsg').textContent = this.msg || (ok && s.act ? 'Tamam, bu hazır.' : ''); $('suMsg').classList.toggle('ok', ok && !this.msg);
      const b = $('suGo'); b.hidden = !s.act || (ok && s.id !== 'obd'); if (s.act) b.textContent = this.busy ? 'Bekle' : s.act[0]; b.disabled = this.busy;
      $('suBack').hidden = !this.at;
      const skip = !ok && !last; $('suNext').textContent = last ? 'Başla' : skip ? 'Şimdi değil' : 'Devam'; $('suNext').className = skip ? '' : 'go';
      const box = $('suBox'); box.textContent = ''; if (s.draw) s.draw(box);
      if (speak) { const t = typeof s.say === 'function' ? s.say() : s.say; this.a.speak(t); }
    }
    pick(box, name, sub, on, f) { const b = this.a.el('button', '', name); b.type = 'button'; if (sub) b.append(this.a.el('small', '', sub)); b.setAttribute('aria-pressed', !!on); b.onclick = f; box.append(b); }
    voices(box) {
      const L = this.a.voices(); box.className = 'pick two';
      if (!L.length) box.append(this.a.el('p', '', 'Telefonunun Türkçe sesiyle konuşacağım.'));
      if (this.a.preparing()) { const p = this.a.el('p', 'wide', 'Sesim ilk açılışta hazırlanıyor, birkaç saniye sürer.'); box.append(p); }
      L.forEach(([id, n, sub, on]) => this.pick(box, n, sub, on, () => { this.a.pickVoice(id); this.show(!this.a.away()); }));
      const v = this.a.away(); if (!v || !L.length) return;
      const p = this.a.el('p', 'wide', v.text); p.id = 'suVoice'; box.append(p);
      if (v.kind !== 'get') { const b = this.a.el('button', 'go wide', v.kind === 'fail' ? 'Tekrar dene' : 'Doğal sesi indir'); b.type = 'button'; b.onclick = () => this.a.getVoice(); box.append(b); }
      box.append(this.a.el('p', 'wide', v.kind === 'get' ? 'Sen devam et, inene kadar telefonun sesiyle konuşurum.' : 'Kablosuz ağ önerilir. İnene kadar telefonun sesiyle konuşurum.'));
    }
    devs(box) {
      box.className = 'pick';
      if (!this.a.connected() && this.a.cihazsiz) this.pick(box, 'Cihazım yok', this.a.get('cihazsiz') ? 'Seçildi. Hız ve yolculuk telefondan gelir' : 'Onsuz da kullanabilirsin', this.a.get('cihazsiz') === true, () => { this.a.cihazsiz(); this.tell('Tamam, cihazsız devam ediyoruz. Hızını telefondan almam için konum iznini ver.'); this.a.speak('Sorun değil, cihazsız da kullanabilirsin. Hızını ve yolculuğunu telefondan alırım. Bir ışık yanarsa bana anlat.'); });
      this.a.devices().forEach(d => this.pick(box, d.name || 'Adsız cihaz', d.best ? 'Büyük ihtimalle bu' : d.kind === 'ble' ? 'Bluetooth LE' : 'Eşleşmiş Bluetooth', this.a.connected() && d.now, () => { this.tell('Bağlanıyorum, kontak açık olsun.', true); this.a.connect(d); }));
    }
    cars(box) {
      box.className = 'pick'; const I = this.a.about();
      this.a.cars().forEach(d => this.pick(box, d.name || 'Adsız cihaz', '', d.id === I.car, () => { this.a.setCar(d.id); this.show(); }));
      const more = (t, f) => { const b = this.a.el('button', 'go', t); b.type = 'button'; b.onclick = f; box.append(b); };
      if (I.car && !I.overlay) { box.append(this.a.el('p', '', 'Son bir izin kaldı. Açılan sayfada Araç Asistanı\'nı bul ve izni aç, sonra buraya dön.')); more('Kendiliğinden açılma iznini ver', () => this.a.act('overlay')); }
      if (I.car && /xiaomi|redmi|poco/i.test(I.phone)) { box.append(this.a.el('p', '', 'Xiaomi telefonda bir izin daha var: açılan sayfada "Arka planda çalışırken yeni pencere aç" iznini ver.')); more('Xiaomi iznini aç', () => this.a.act('xiaomi')); }
      if (!I.car) more('Bluetooth ayarlarını aç', () => this.a.bt());
    }
    summary(box) {
      box.className = 'done';
      const N = { ses: 'Ses', mik: 'Mikrofon', obd: 'OBD2 cihazı', araba: 'Arabada kendiliğinden açılma', hey: '"Hey asistan"', tel: 'Gelen aramalar' };
      this.steps.slice(0, -1).forEach((s, i) => { const ok = s.done(), b = this.a.el('button', ok ? 'yes' : '', N[s.id]); b.type = 'button'; b.append(this.a.el('small', '', ok ? 'Hazır' : 'Yapılmadı, dokun')); b.onclick = () => this.step(i - this.at); box.append(b); });
      box.append(this.a.el('p', '', 'Hepsini sonra Menü\'den değiştirebilirsin.'));
    }
    hear() {
      this.tell('Seni dinliyorum, "merhaba" de.', true);
      this.a.hear((text, why) => {
        if (this.steps[this.at].id !== 'mik') return;
        if (text) { this.a.set('mikTamam', true); this.tell(`Seni duydum: "${text}"`); this.a.speak('Seni çok iyi duyuyorum.'); return; }
        this.tell(why === 'preparing' ? 'Konuşma tanıma iniyor, bir kez yaklaşık 35 MB. Hazır olunca yazarım, sonra yeniden dene.' : why === 'denied' ? 'Mikrofon izni verilmedi. Telefon ayarlarından uygulamaya mikrofon izni ver, sonra tekrar dene.' : why === 'network' ? 'İnternet yok. Bağlantını açıp tekrar dene.' : why === 'missing' ? 'Telefonda ses tanıma yok. Google uygulamasını kurup tekrar dene.' : 'Duyamadım, biraz daha yakından tekrar dene.');
      });
    }
  }
  g.Setup = Setup;
})(window);
