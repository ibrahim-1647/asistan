// ELM327 konuşması, veri çözme, izleme. Telefondan bağımsızdır: Android ve iPhone aynı dosyayı kullanır.
(function (g) {
  const b = (h, i) => parseInt(h.substr(i * 2, 2), 16);
  // pid: [ad, byte sayısı, çözücü]
  const PIDS = {
    '04': ['load', 1, h => b(h, 0) * 100 / 255],
    '05': ['coolant', 1, h => b(h, 0) - 40],
    '0C': ['rpm', 2, h => (b(h, 0) * 256 + b(h, 1)) / 4],
    '0D': ['speed', 1, h => b(h, 0)],
    '0F': ['intake', 1, h => b(h, 0) - 40],
    '2F': ['fuel', 1, h => b(h, 0) * 100 / 255],
    '42': ['volt', 2, h => (b(h, 0) * 256 + b(h, 1)) / 1000],
    '46': ['outside', 1, h => b(h, 0) - 40],
    '5C': ['oil', 1, h => b(h, 0) - 40],
    // Yalnızca bir kural isterse sorulur (car.want), ekranı ve eski araçları yavaşlatmasın.
    '11': ['throttle', 1, h => b(h, 0) * 100 / 255],
    '1F': ['run', 2, h => (b(h, 0) * 256 + b(h, 1)) / 60],
    '3C': ['cat', 2, h => (b(h, 0) * 256 + b(h, 1)) / 10 - 40],
    '5E': ['rate', 2, h => (b(h, 0) * 256 + b(h, 1)) / 20]
  };
  const FAST = ['0C', '0D'], EK = ['11', '1F', '3C', '5E'];
  const ERR = /NO DATA|UNABLE TO CONNECT|STOPPED|ERROR|BUFFER FULL|BUS BUSY|\?/;

  const ORDER = ['6', '7', '8', '9', '5', '4', '3', '1', '2'];
  const tidy = r => r.replace(/[>\0]/g, '').replace(/\s+/g, ' ').trim();

  // Cevabı mesajlara ayırır. Çok parçalı CAN cevapları "014", "0:...", "1:..." diye gelir.
  function messages(raw) {
    const out = [];
    let multi = null, len = 0;
    const flush = () => { if (multi !== null) out.push(multi.slice(0, len * 2)); multi = null; };
    for (let l of raw.toUpperCase().split(/[\r\n]+/)) {
      l = l.replace(/SEARCHING\.*|BUS INIT:?\s*\.*\s*(OK)?/g, '').replace(/[\s>\0]/g, '');
      if (!l) continue;
      const seg = /^([0-9A-F]):([0-9A-F]*)$/.exec(l);
      if (/^[0-9A-F]{3}$/.test(l)) { flush(); multi = ''; len = parseInt(l, 16); }
      else if (seg && multi !== null) multi += seg[2];
      else if (/^[0-9A-F]+$/.test(l) && l.length % 2 === 0) { flush(); out.push(l); }
    }
    flush();
    return out;
  }

  // İki beyin aynı anda uzun cevap verirse parçalar karışır; bu durumda cevap başlıklı istenip beyinlere ayrılır.
  const tangled = raw => (raw.match(/(^|[\r\n])\s*0:/g) || []).length > 1;
  function untangle(raw) {
    const by = {};
    for (let l of raw.toUpperCase().split(/[\r\n]+/)) {
      l = l.replace(/[\s>\0]/g, '');
      if (!/^[0-9A-F]{6,}$/.test(l)) continue;
      const n = l.length % 2 ? 3 : 8; // 11 bit başlık 3, 29 bit başlık 8 hane
      const e = by[l.slice(0, n)] = by[l.slice(0, n)] || { out: [], cur: null };
      const d = l.slice(n), kind = d[0];
      if (kind === '0') e.out.push(d.slice(2, 2 + parseInt(d[1], 16) * 2));
      else if (kind === '1') { e.cur = { len: parseInt(d.slice(1, 4), 16) * 2, s: d.slice(4), next: 1 }; }
      else if (kind === '2' && e.cur && parseInt(d[1], 16) === e.cur.next % 16) { e.cur.s += d.slice(2); e.cur.next++; }
      else if (kind === '2') e.cur = null;
      if (e.cur && e.cur.s.length >= e.cur.len) { e.out.push(e.cur.s.slice(0, e.cur.len)); e.cur = null; }
    }
    return Object.values(by).flatMap(e => e.out).join('\r');
  }

  // isCan bilinmiyorsa (null) cevabın uzunluğundan anlaşılır: eski protokollerde hep 7 bayttır.
  function decodeDtcs(raw, mode, isCan) {
    const head = (0x40 + mode).toString(16).toUpperCase(), found = [];
    for (const m of messages(raw)) {
      if (!m.startsWith(head)) continue;
      let d = m.slice(2);
      if (isCan === null ? m.length !== 14 : isCan) { const n = parseInt(d.slice(0, 2), 16) || 0; d = d.slice(2, 2 + n * 4); }
      for (let i = 0; i + 4 <= d.length; i += 4) {
        const h = d.substr(i, 4);
        if (h === '0000') continue;
        const x = parseInt(h[0], 16);
        const c = 'PCBU'[x >> 2] + (x & 3) + h.slice(1);
        if (!found.includes(c)) found.push(c);
      }
    }
    return found;
  }

  class Elm {
    // log(komut, cevap | null): her alışverişi deneme raporuna bildirir
    constructor(link, log) { this.link = link; this.log = log || (() => {}); this.buf = ''; this.chain = Promise.resolve(); this.wait = null; this.late = false; link.onData = s => this.data(s); }
    data(s) {
      this.buf += s.replace(/[^\x20-\x7E\r\n]/g, ''); // ucuz cihazlar açılırken bozuk karakter yollar
      const i = this.buf.lastIndexOf('>');
      if (i >= 0 && this.wait) { const r = this.buf.slice(0, i); this.buf = ''; const w = this.wait; this.wait = null; w(r); }
    }
    // Bluetooth koptu: bekleyen ve sıradaki soruları bekletmeden bitir.
    cut() { this.dead = true; if (this.wait) { const w = this.wait; this.wait = null; w(null); } }
    ask(s, ms) {
      if (this.dead) return Promise.resolve(null);
      return new Promise(ok => {
        this.buf = '';
        const t = setTimeout(() => { this.wait = null; ok(null); }, ms);
        this.wait = r => { clearTimeout(t); ok(r); };
        this.link.send(s);
      });
    }
    cmd(c, ms = 4000) {
      const p = this.chain.then(async () => {
        // Geciken cevap bir sonraki sorunun cevabı sanılmasın: önce cihazı durdur, kalanı at.
        if (this.late) { this.late = false; await this.ask(' ', 700); }
        const r = await this.ask(c + '\r', ms);
        this.log(c, r);
        if (r === null) { this.late = true; throw new Error('zaman aşımı: ' + c); }
        return r;
      });
      this.chain = p.catch(() => {});
      return p;
    }
  }

  class Car {
    // on: {data(values), faults(list, yeniler), alert({key,level,title,text}), state(s, text)}
    constructor(on) { this.on = on; this.reset(); }
    reset() {
      this.v = {}; this.at = {}; this.pids = []; this.miss = {}; this.retry = {}; this.faults = []; this.known = {}; this.pending = []; this.can = null; this.alerts = {}; this.fails = 0; this.scanned = false; this.one = '';
      this.diag = null;
    }

    // again: kopan bağlantıyı yenilerken. Bilinen arızalar yeniden anlatılmaz, uzun protokol araması yapılmaz.
    async connect(link, again) {
      const { known, alerts } = this;
      this.stop(); this.reset();
      if (again) { this.known = known; this.alerts = alerts; }
      const run = this.run = {};
      const D = this.diag = { at: Date.now(), stage: 'cihaz', adapter: '', volt: null, proto: '', tries: [], gives: [], reads: 0, vals: {}, first: {}, errors: {}, live: 0 };
      const elm = this.elm = new Elm(link, (c, r) => this.note(D, c, r));
      const alive = () => { if (this.run !== run) throw new Error('iptal'); };
      this.on.state('connecting', 'Cihazla konuşuyorum');
      const hello = await elm.cmd('ATZ', 6000).catch(() => elm.cmd('ATZ', 6000)).catch(() => elm.cmd('ATI')).catch(() => {
        throw new Error('Cihaza bağlandım ama cevap vermiyor. Cihazı söküp tak. Düzelmezse bu bir OBD2 cihazı olmayabilir.');
      });
      D.adapter = hello.replace(/ATZ|ATI|>|[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
      // Ucuz cihazlar bu ayarların bazılarını tanımaz; tanımaması bağlantıyı durdurmaz.
      for (const c of ['ATE0', 'ATL0', 'ATS0', 'ATH0', 'ATAT1']) await elm.cmd(c, 2000).catch(() => {});
      const rv = /(\d+\.\d+)/.exec(await elm.cmd('ATRV', 2000).catch(() => ''));
      if (rv) D.volt = +rv[1];
      alive();

      D.stage = 'araç';
      this.on.state('connecting', 'Aracın beynini arıyorum');
      const talk = async p => {
        await elm.cmd('ATSP' + p, 2000).catch(() => {});
        const r = await elm.cmd('0100', p === '0' ? 20000 : 10000).catch(() => '');
        D.tries.push(p + ': ' + (tidy(r) || 'cevap yok'));
        alive();
        return messages(r).some(m => m.startsWith('4100')) ? r : null;
      };
      let first = await talk('0') || await talk('0');
      // Otomatik arama bazı cihazlarda eksik çalışır; yolları tek tek dene.
      if (!first && !again) for (let i = 0; i < ORDER.length && !first; i++) {
        this.on.state('connecting', `Araç hemen cevap vermedi, başka bağlantı yolları deniyorum (${i + 1}/${ORDER.length})`);
        first = await talk(ORDER[i]);
      }
      if (!first) throw new Error('Cihaz çalışıyor ama araç cevap vermedi. Kontağı aç, gerekirse motoru çalıştır ve tekrar dene.');
      const m = /^A?([1-9A-C])$/.exec(tidy(await elm.cmd('ATDPN').catch(() => '')).toUpperCase());
      D.proto = m ? m[1] : '';
      this.can = m ? parseInt(m[1], 16) >= 6 : null;
      D.stage = 'veri';
      await this.readSupported(first);
      // Tek beyin varsa "bir cevap yeter" demek (sondaki 1) bekleme süresini kaldırır; eski araçlarda okuma belirgin hızlanır.
      const p1 = this.pids.find(p => FAST.includes(p)) || this.pids[0];
      if (p1 && messages(first).length === 1) {
        const r = await elm.cmd('01' + p1 + '1').catch(() => '');
        if (messages(r).some(m => m.startsWith('41' + p1))) this.one = '1';
      }
      alive();
      D.gives = this.pids.filter(p => !EK.includes(p)).map(p => PIDS[p][0]);
      D.stage = 'bağlı';
      this.on.state('connected', 'Araca bağlı');
      this.loop(run);
    }

    // Rapor için: her komutun ilk cevabı ve hataların sayısı.
    note(D, c, r) {
      if (!(c in D.first) && Object.keys(D.first).length < 60) D.first[c] = r === null ? 'CEVAP YOK' : tidy(r).slice(0, 160);
      const e = r === null ? 'cevap yok' : (ERR.exec(r.toUpperCase()) || [])[0];
      if (e) { const k = c + ' ' + e; if (k in D.errors || Object.keys(D.errors).length < 40) D.errors[k] = (D.errors[k] || 0) + 1; }
    }

    async readSupported(first) {
      const sup = new Set();
      let raw = first;
      for (let base = 0; base <= 0x60; base += 0x20) {
        const p = base.toString(16).toUpperCase().padStart(2, '0');
        if (base) { if (!sup.has(p)) break; raw = await this.elm.cmd('01' + p).catch(() => ''); }
        for (const m of messages(raw)) {
          if (!m.startsWith('41' + p) || m.length < 12) continue;
          for (let i = 0; i < 32; i++)
            if (b(m, 2 + (i >> 3)) & (0x80 >> (i & 7))) sup.add((base + i + 1).toString(16).toUpperCase().padStart(2, '0'));
        }
      }
      // Bazı araçlar listede göstermediği temel verileri yine de verir.
      for (const p of ['0C', '0D', '05', '2F']) if (!sup.has(p) && await this.readPid(p).catch(() => false)) sup.add(p);
      this.pids = Object.keys(PIDS).filter(p => sup.has(p));
    }

    async readPid(p) {
      const [name, n, f] = PIDS[p];
      const r = await this.elm.cmd('01' + p + this.one);
      const m = messages(r).find(x => x.startsWith('41' + p) && x.length >= 4 + n * 2);
      if (m) { this.put(name, f(m.slice(4))); this.miss[p] = 0; return true; }
      // Destekliyorum deyip vermediği veriyi her turda sorup diğerlerini yavaşlatma.
      if (/NO DATA/i.test(r)) { this.miss[p] = (this.miss[p] || 0) + 1; if (this.miss[p] >= 5) this.retry[p] = Date.now() + 30000; }
      return false;
    }
    put(name, v) {
      this.v[name] = v; this.at[name] = Date.now();
      const D = this.diag;
      if (!D) return;
      D.reads++;
      const s = D.vals[name] = D.vals[name] || { n: 0, min: v, max: v };
      s.n++; s.min = Math.min(s.min, v); s.max = Math.max(s.max, v);
    }
    // Araç bu veriyi hiç vermiyor mu? Bağlantı kurulmadan bilinmez.
    lacks(name) {
      if (name === 'volt' || !this.diag || this.diag.stage !== 'bağlı') return false;
      const p = Object.keys(PIDS).find(k => PIDS[k][0] === name);
      return !this.pids.includes(p) || (this.miss[p] >= 5 && !this.at[name]);
    }

    // Eskimiş değeri canlıymış gibi verme.
    get(name) { return Date.now() - (this.at[name] || 0) < 15000 ? this.v[name] : undefined; }

    async loop(run) {
      const fast = this.pids.filter(p => FAST.includes(p)), base = this.pids.filter(p => !FAST.includes(p) && !EK.includes(p)), slow = base;
      if (!slow.includes('42')) slow.push('RV');
      const D = this.diag, since = Date.now(), due = p => !(this.retry[p] > Date.now());
      let i = 0, turn = 0, nextScan = 0;
      while (this.run === run) {
        if (Date.now() >= nextScan) {
          // Arıza okuması başarısız olsa da canlı veri sürsün.
          nextScan = Date.now() + 60000;
          await this.scan().catch(() => { nextScan = Date.now() + 15000; });
        }
        try {
          let ok = false;
          for (const p of fast.filter(due)) ok = await this.readPid(p) || ok;
          // Yavaş değişen değerleri iki turda bir sor; hız ve devir daha sık yenilensin.
          const ek = this.pids.filter(p => EK.includes(p) && this.want && this.want.has(PIDS[p][0])), all = ek.length ? slow.concat(ek) : slow;
          const s = fast.length && turn++ % 2 ? null : all[i++ % all.length];
          if (!s) { /* bu tur yalnızca hız ve devir */ } else if (s === 'RV') {
            const m = /(\d+\.\d+)V?/.exec(await this.elm.cmd('ATRV'));
            if (m && +m[1] > 5) this.put('volt', +m[1]); // bazı ucuz cihazlar hep 0 gösterir
            if (!this.pids.length) ok = true;
          } else if (due(s)) ok = await this.readPid(s) || ok;
          this.fails = ok ? 0 : this.fails + 1;
        } catch (e) { this.fails += 3; }
        if (this.run !== run) return;
        D.live = Math.round((Date.now() - since) / 1000);
        if (this.fails >= 12) { this.stop(); D.stage = 'koptu'; this.on.state('lost', 'Araçla bağlantı koptu'); return; }
        this.check();
        this.on.data(this.v);
        await new Promise(r => setTimeout(r, 20));
      }
    }

    async readDtcs(mode) {
      const c = '0' + mode;
      let r = await this.elm.cmd(c, 8000);
      if (tangled(r)) {
        await this.elm.cmd('ATH1');
        try { r = untangle(await this.elm.cmd(c, 8000)); } finally { await this.elm.cmd('ATH0').catch(() => this.elm.cmd('ATH0')); }
      }
      const u = r.toUpperCase();
      // Okuma başarısızsa hata verir; "arıza yok" ile karışmasın.
      if (!messages(r).some(m => m.startsWith('4' + mode)) && !/NO DATA/.test(u)) throw new Error('Arıza kodları okunamadı');
      return decodeDtcs(r, mode, this.can);
    }
    async scan() {
      const list = await this.readDtcs(3);
      const pend = (await this.readDtcs(7).catch(() => [])).filter(c => !list.includes(c));
      const fresh = list.filter(c => !this.known[c]);
      fresh.forEach(c => { this.known[c] = 1; });
      this.faults = list; this.pending = pend; this.scanned = true;
      if (this.diag) this.diag.faults = { list, pend };
      this.on.faults(list, fresh, pend);
      return list;
    }

    async clear() {
      const speed = this.get('speed');
      if (speed === undefined) throw new Error('Aracın durduğundan emin olamadım, bu yüzden silmedim.');
      if (speed > 0) throw new Error('Araç hareket halindeyken arıza silmem. Önce dur.');
      const r = await this.elm.cmd('04', 10000);
      if (!messages(r).some(m => m.startsWith('44'))) throw new Error('Araç silme isteğini kabul etmedi. Kontak açık, motor kapalıyken tekrar dene.');
      this.known = {};
      return this.scan();
    }

    check() {
      const c = this.get('coolant'), v = this.get('volt'), rpm = this.get('rpm'), oil = this.get('oil');
      const now = Date.now(), A = this.alerts;
      const rule = (key, bad, hold, level, title, text) => {
        const s = A[key] = A[key] || { since: 0, last: 0 };
        if (!bad) { s.since = 0; return; }
        if (!s.since) s.since = now;
        if (now - s.since >= hold && (!s.last || now - s.last > 600000)) { s.last = now; this.on.alert({ key, level, title, text }); }
      };
      rule('hot', c >= 112, 2000, 3, 'Motor aşırı ısındı', `Dikkat, motor sıcaklığı ${Math.round(c)} derece. Güvenli bir yerde dur ve motoru kapat. Radyatör kapağını sıcakken açma.`);
      rule('warm', c >= 106 && c < 112, 10000, 2, 'Motor ısınıyor', `Motor sıcaklığı ${Math.round(c)} dereceye çıktı. Klimayı kapat, gaza yüklenme ve göstergeyi takip et.`);
      rule('oil', oil >= 135, 5000, 2, 'Motor yağı çok sıcak', `Motor yağı ${Math.round(oil)} derece. Biraz yavaşla, soğumasını bekle.`);
      rule('charge', rpm > 600 && v < 12.3, 30000, 2, 'Akü şarj olmuyor olabilir', `Motor çalışırken voltaj ${volt(v)}. Şarj dinamosunu ve aküyü kontrol ettir.`);
      rule('battery', rpm === 0 && v < 11.8, 15000, 2, 'Akü zayıf', `Akü voltajı ${volt(v)}. Araç bir sonraki sefere çalışmayabilir, aküyü kontrol ettir.`);
    }
    stop() { this.run = null; }
    cut() { if (this.elm) this.elm.cut(); }
  }
  const volt = v => String(Math.round(v * 10) / 10).replace('.', ',') + ' volt';

  // Araç olmadan deneme: gerçek cihaz gibi ELM327 cevapları üretir, uygulamanın geri kalanı farkı bilmez.
  class DemoLink {
    constructor() { this.t0 = Date.now(); this.dtcs = []; this.hot = false; this.parked = false; this.temp = 88; }
    send(s) { const c = s.trim().toUpperCase(); setTimeout(() => this.onData && this.onData(this.reply(c) + '\r\r>'), 25); }
    close() { this.onData = null; }
    reply(c) {
      const h = (n, l = 2) => Math.max(0, Math.round(n)).toString(16).toUpperCase().padStart(l, '0');
      const t = (Date.now() - this.t0) / 1000;
      const speed = this.parked ? 0 : 62 + 24 * Math.sin(t / 9) + 6 * Math.sin(t / 2.7);
      this.temp += ((this.hot ? 116 : 90) - this.temp) * 0.04;
      if (c === 'ATZ') return 'ELM327 v1.5';
      if (c === 'ATDPN') return 'A6';
      if (c === 'ATRV') return '14.1V';
      if (c.startsWith('AT')) return 'OK';
      if (c === '0100') return 'SEARCHING...\r4100181A8001';
      if (c === '0120') return '412000020001';
      if (c === '0140') return '414044000010';
      if (c === '010C') return '410C' + h((this.parked ? 820 : 900 + speed * 24) * 4, 4);
      if (c === '010D') return '410D' + h(speed);
      if (c === '0104') return '4104' + h(80 + 30 * Math.sin(t / 5));
      if (c === '0105') return '4105' + h(this.temp + 40);
      if (c === '010F') return '410F' + h(36 + 40);
      if (c === '012F') return '412F' + h(255 * 0.58);
      if (c === '0142') return '4142' + h(14100, 4);
      if (c === '0146') return '4146' + h(33 + 40);
      if (c === '015C') return '415C' + h(this.temp + 46);
      if (c === '03') return '43' + h(this.dtcs.length) + this.dtcs.map(d => h('PCBU'.indexOf(d[0]) * 4 + +d[1], 1) + d.slice(2)).join('');
      if (c === '07') return '4700';
      if (c === '04') { this.dtcs = []; return '44'; }
      return 'NO DATA';
    }
  }
  Object.assign(g, { Car, Elm, DemoLink, obdMessages: messages, decodeDtcs, voltText: volt });
})(typeof window !== 'undefined' ? window : globalThis);
