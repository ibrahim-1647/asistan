// Cam ve klima kartı: kartla konuşma ve Türkçe sözden iş çıkarma. Ekrana ve Bluetooth'a dokunmaz, dil README.md'de.
// Kullanım: m = new Modul({ rastgele }); await m.baglan(hat, kod); r = await m.talk(plain(söz)) → {say} | {ask, yes} | null (bizim işimiz değil)
(function (g) {
  // SHA-256: crypto.subtle uygulama içi sayfada her telefonda açık olmadığı için burada.
  const K = [], H0 = [];
  for (let n = 2; K.length < 64; n++) { let asal = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { asal = false; break; }
    if (asal) { const f = x => ((x - Math.floor(x)) * 4294967296) | 0; if (H0.length < 8) H0.push(f(Math.sqrt(n))); K.push(f(Math.cbrt(n))); } }
  function sha(b) {
    const h = H0.slice(), n = b.length, son = new Uint8Array(((n + 72) >> 6) << 6), w = new Int32Array(64), v = new DataView(son.buffer);
    son.set(b); son[n] = 128; v.setUint32(son.length - 4, n * 8);
    const r = (x, k) => (x >>> k) | (x << (32 - k));
    for (let o = 0; o < son.length; o += 64) {
      for (let i = 0; i < 64; i++) w[i] = i < 16 ? v.getInt32(o + i * 4) : (w[i - 16] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10))) | 0;
      let [a, c, d, e, f, x, y, z] = h;
      for (let i = 0; i < 64; i++) {
        const t = (z + (r(f, 6) ^ r(f, 11) ^ r(f, 25)) + ((f & x) ^ (~f & y)) + K[i] + w[i]) | 0, u = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0;
        z = y; y = x; x = f; f = (e + t) | 0; e = d; d = c; c = a; a = (t + u) | 0;
      }
      [a, c, d, e, f, x, y, z].forEach((q, i) => { h[i] = (h[i] + q) | 0; });
    }
    const out = new Uint8Array(32); h.forEach((q, i) => new DataView(out.buffer).setInt32(i * 4, q)); return out;
  }
  const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  function imza(kod, metin) {
    const e = new TextEncoder(), k = new Uint8Array(64), m = e.encode(metin); k.set(e.encode(kod));
    const ic = new Uint8Array(64 + m.length); ic.set(k.map(x => x ^ 0x36)); ic.set(m, 64);
    const dis = new Uint8Array(96); dis.set(k.map(x => x ^ 0x5c)); dis.set(sha(ic), 64);
    return hex(sha(dis)).slice(0, 32);
  }

  const YER = { sol_on: 'sol ön', sag_on: 'sağ ön', sol_arka: 'sol arka', sag_arka: 'sağ arka' };
  // Uygulamanın kabul ettiği işler. Kart başka bir iş bildirse de (motor, fren, kilit) kullanılmaz.
  const tanidik = (is, yer) => is === 'cam.ac' || is === 'cam.kapat' ? yer in YER : (is === 'klima.dugme' || is === 'klima.oto') && yer === 'klima';
  // Sadeleştirilmiş sözden (brain.js plain) iş: {is, yerler} | null
  function niyet(p) {
    if (/\b(neden|niye|nicin|nasil|ne zaman|kac|acik mi|kapali mi|unuttum|acayim|kapatayim|acma|kapatma)\b/.test(p)) return null;
    const ac = /\b(ac|acar|acsana|acabilir|acin|indir|indirir|arala|aralar)\b/.test(p), kapat = /\b(kapat|kapa|kapatir|kapatsana|kapatabilir|kapatin|kaldir|kaldirir)\b/.test(p);
    if (ac === kapat) return null;
    if (/\bcam(i|lar|lari|larin|imi|larimi|ini|larini)?\b/.test(p)) {
      if (/\b(tavan|sunroof|sileceg|silecek)/.test(p)) return null;
      const hepsi = /\bcamlar|\bbutun|\btum\b|\bhepsi/.test(p), sol = /\b(sol|sofor)\b/.test(p), sag = /\b(sag|yolcu)\b/.test(p), arka = /\barka/.test(p), on = /\bon\b/.test(p);
      let y = Object.keys(YER);
      if (sol !== sag) y = y.filter(k => k.startsWith(sol ? 'sol' : 'sag'));
      if (arka !== on) y = y.filter(k => k.endsWith(arka ? 'arka' : 'on'));
      if (!hepsi && !(sol && sag) && !(arka && !on && !sol && !sag)) y = [y.includes('sol_on') ? 'sol_on' : y[0]]; // yön denmediyse şoförün camı
      return { is: ac ? 'cam.ac' : 'cam.kapat', yerler: y };
    }
    if (/\bklima(yi|m|mi)?\b/.test(p) && !/\bderece|\d|\bfan\b/.test(p)) return { is: 'klima', ac };
    return null;
  }

  class Modul {
    constructor({ rastgele, sure = 3000, degisti = () => {} }) { this.rastgele = rastgele; this.sure = sure; this.degisti = degisti; this._sifirla(); }
    _sifirla() { this.hat = null; this.hazir = false; this.yapar = []; this.sira = 0; this.bekle = null; this.kalan = ''; this.suren = 0; this.kuyruk = Promise.resolve(); }
    /** hat: {send(metin), close(), onData, onClose}. Kod yanlışsa ya da kart bizim değilse hata verir. */
    async baglan(hat, kod) {
      if (this.hat) this.kapat();
      kod = kod.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (kod.length !== 20) throw new Error('Kart kodu 20 harf ve rakamdan oluşur. Kontrol edip tekrar yaz.');
      this._sifirla(); this.hat = hat;
      hat.onData = s => { if (this.hat === hat) this._geldi(s); };
      hat.onClose = () => { if (this.hat === hat) this._koptu(); };
      try {
        const ben = hex(this.rastgele(8)), yapar = [];
        let sayi;
        const son = await this._sor(`MERHABA ${ben}`, l => { const p = l.split(' ');
          if (p[0] === 'KART') { if (p[1] !== '1') throw new Error('Kartın sürümü bu uygulamaya uymuyor.'); sayi = p[2]; }
          else if (p[0] === 'YAPAR') yapar.push({ no: +p[1], is: p[2], yer: p[3] });
          return p[0] === 'HAZIR' ? p[1] : undefined; });
        if (son !== imza(kod, `kart|${ben}|${sayi}|${yapar.map(y => `${y.no}:${y.is}:${y.yer}`).join(',')}`)) throw new Error('Kart kodu uymuyor. Kartın üstündeki kodu kontrol et.');
        await this._sor('GIRIS ' + imza(kod, 'telefon|' + sayi), l => l === 'GIRDI' || undefined);
        this.kod = kod; this.sayi = sayi; this.yapar = yapar.filter(y => tanidik(y.is, y.yer)); this.hazir = true; this.degisti(true);
      } catch (e) { if (this.hat === hat) this.kapat(); throw e; }
    }
    kapat() { const h = this.hat; this._koptu(); if (h) h.close(); }
    _koptu() { const b = this.bekle, vardi = this.hazir; this._sifirla(); if (b) b.no(new Error('Kartla bağlantı koptu.')); if (vardi) this.degisti(false); }
    _geldi(s) {
      this.kalan += s;
      for (let i; (i = this.kalan.indexOf('\n')) >= 0;) {
        const l = this.kalan.slice(0, i).trim(); this.kalan = this.kalan.slice(i + 1);
        if (l.startsWith('BITTI')) { this.suren = Math.max(0, this.suren - 1); continue; }
        const b = this.bekle; if (!b) continue;
        try { const r = b.bak(l); if (r !== undefined) b.ok(r); } catch (e) { b.no(e); }
      }
      if (this.kalan.length > 500) this.kapat();
    }
    _sor(satir, bak) {
      return new Promise((ok, no) => {
        const bit = f => v => { clearTimeout(t); if (this.bekle === b) this.bekle = null; f(v); };
        const t = setTimeout(() => b.no(new Error('Kart cevap vermedi.')), this.sure), b = this.bekle = { bak, ok: bit(ok), no: bit(no) };
        this.hat.send(satir + '\n');
      });
    }
    /** Tek iş. true: kart röleyi çekti. 'mesgul': o cam zaten hareket ediyor. */
    yap(no) {
      const is = this.kuyruk.then(() => {
        if (!this.hazir) throw new Error('Kart bağlı değil.');
        const s = ++this.sira;
        return this._sor(`YAP ${s} ${no} ${imza(this.kod, `yap|${this.sayi}|${s}|${no}`)}`, l => { const p = l.split(' '); if (+p[1] !== s) return undefined; if (p[0] === 'TAMAM') { this.suren++; return true; } return p[0] === 'HATA' ? p[2] : undefined; });
      });
      this.kuyruk = is.catch(() => {}); return is;
    }
    /** Hemen bırak. Sıra beklemez. */
    dur() { if (this.hat) { this.hat.send('DUR\n'); this.suren = 0; } }

    sus() { if (this.suren) this.dur(); }

    /** Bu sözü biz mi karşılayacağız (hızlı yol için). */
    peek(p) { return this.hazir && (!!(this.suren && /^(dur|birak|yeter|tamam dur)$/.test(p)) || !!niyet(p)); }
    async talk(p) {
      if (!this.hazir) return null;
      if (this.suren && /^(dur|birak|yeter|tamam dur)$/.test(p)) { this.dur(); return { say: 'Durdurdum.' }; }
      const n = niyet(p); if (!n) return null;
      if (n.is === 'klima') {
        const c = this.yapar.find(y => y.is === 'klima.dugme') || this.yapar.find(y => y.is === 'klima.oto' && n.ac);
        if (!c) return null;
        // Kart düğmeye basar ama klimanın o an açık olup olmadığını göremez.
        return this._dene([c], () => 'Klima düğmesine bastım. Ben ışığını göremiyorum, ters olduysa tekrar söyle.');
      }
      const var_ = this.yapar.filter(y => y.is === n.is && n.yerler.includes(y.yer));
      if (n.is === 'cam.kapat') {
        if (!this.yapar.some(y => y.is === 'cam.kapat')) return { say: 'Camı kapatmıyorum, çünkü bu araçta sıkışma koruması denenmedi. Kapı düğmesinden sen kapat.' };
        if (!var_.length) return { say: 'O camı ben kapatamıyorum, kapı düğmesinden sen kapat.' };
        return { ask: `${adlar(var_)} kapatayım mı? Önce camdan uzanan olmadığına bak.`, yes: () => this._dene(var_, v => `${adlar(v)} kapatıyorum.`) };
      }
      if (!var_.length) return { say: this.yapar.some(y => y.is === 'cam.ac') ? 'O cam karta bağlı değil, kapı düğmesinden açman gerekiyor.' : 'Cam karta bağlı değil, kapı düğmesinden açman gerekiyor.' };
      return this._dene(var_, v => `${adlar(v)} açıyorum.`);
    }
    async _dene(isler, soz) {
      const oldu = []; let mesgul = false;
      try { for (const c of isler) { const r = await this.yap(c.no); if (r === true) oldu.push(c); else mesgul = mesgul || r === 'mesgul'; } }
      catch (e) { return { say: 'Karttan cevap alamadım, iş yarım kalmış olabilir. Lütfen kendin kontrol et.' }; }
      return { say: oldu.length ? soz(oldu) : mesgul ? 'Zaten hareket ediyor, bitince tekrar söyle.' : 'Kart bunu yapamadı.' };
    }
  }
  const adlar = v => v.length > 1 ? (v.length === 4 ? 'Bütün camları' : v.map(y => YER[y.yer]).join(' ve ') + ' camları').replace(/^./, c => c.toLocaleUpperCase('tr')) : YER[v[0].yer].replace(/^./, c => c.toLocaleUpperCase('tr')) + ' camı';
  g.Modul = Modul; g.modulNiyet = niyet; g.modulImza = imza;
  g.MODUL_BLE = { servis: '7c1e0001-5a3b-4d0e-9b52-a7ac0a515a01', yazma: '7c1e0002-5a3b-4d0e-9b52-a7ac0a515a01', okuma: '7c1e0003-5a3b-4d0e-9b52-a7ac0a515a01', ad: 'AracModul-' };
})(typeof window === 'undefined' ? globalThis : window);
