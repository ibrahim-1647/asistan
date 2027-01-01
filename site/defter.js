// Araç defteri: bakım tarihleri, yolculuklar ve arıza geçmişi. Hepsi telefonda kalır, hiçbir yere gönderilmez.
(function (g) {
  const DAY = 86400000, MON = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik'];
  // km/ay: kaç kilometrede ya da ayda bir (sık görülen değerler, kullanıcı kendi kitapçığına göre değiştirir). tarih: yalnızca son gün takip edilir.
  const ITEMS = [
    { id: 'yag', n: 'Motor yağı ve filtresi', soz: 'Motor yağı değişimi', km: 10000, ay: 12, re: /\byag(i|in|im|ini|imi|lari)?\b(?!mur)/, no: /sanziman|fren|lamba|isi[gk]|sicaklig|kacir|daml|eksil|basinc/ },
    { id: 'hava', n: 'Hava filtresi', soz: 'Hava filtresi değişimi', km: 20000, ay: 24, re: /hava filtre/ },
    { id: 'polen', n: 'Polen filtresi', soz: 'Polen filtresi değişimi', km: 15000, ay: 12, re: /polen/ },
    { id: 'triger', n: 'Triger seti', soz: 'Triger seti değişimi', km: 90000, ay: 60, re: /triger/ },
    { id: 'muayene', n: 'Araç muayenesi', soz: 'Araç muayenesi', tarih: true, re: /muayene/ },
    { id: 'sigorta', n: 'Trafik sigortası', soz: 'Trafik sigortası', tarih: true, re: /(?<!kasko )sigorta/, no: /atik|yanm|kutu|attı|atti/ },
    { id: 'kasko', n: 'Kasko', soz: 'Kasko', tarih: true, re: /kasko/ }
  ];
  const iso = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const at = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
  const addMonths = (t, n) => { const d = new Date(t), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return d.getTime(); };
  const days = (a, b) => Math.round((new Date(b).setHours(12, 0, 0, 0) - new Date(a).setHours(12, 0, 0, 0)) / DAY);
  const nice = (t, now) => new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', ...(new Date(t).getFullYear() !== new Date(now).getFullYear() && { year: 'numeric' }) });
  const num = n => Math.round(n).toLocaleString('tr-TR');
  const dur = ms => { const m = Math.max(1, Math.round(ms / 60000)), h = m / 60 | 0; return (h ? h + ' saat' : '') + (h && m % 60 ? ' ' : '') + (m % 60 || !h ? m % 60 + ' dakika' : ''); };
  const n1 = x => (Math.round(x * 10) / 10).toLocaleString('tr-TR');

  // Sesle gelen "yüz kırk beş bin" gibi sayıları rakama çevirir; tek başına "bir" sayı sayılmaz.
  const SAYI = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, yirmi: 20, otuz: 30, kirk: 40, elli: 50, altmis: 60, yetmis: 70, seksen: 80, doksan: 90 };
  function rakam(p) {
    const out = []; let sum = 0, cur = 0, words = [];
    const end = () => { if (words.length) out.push(words.length === 1 && words[0] === 'bir' ? 'bir' : String(sum + cur)); sum = cur = 0; words = []; };
    p.split(' ').forEach(w => {
      if (w === 'yuz') { cur = (cur || 1) * 100; words.push(w); }
      else if (w === 'bin' && words.length) { sum += (cur || 1) * 1000; cur = 0; words.push(w); }
      else if (w === 'bin') { const n = +out[out.length - 1]; if (n) { out.pop(); sum = n * 1000; } else sum = 1000; words.push(w); }
      else if (SAYI[w]) { cur += SAYI[w]; words.push(w); }
      else { end(); out.push(w); }
    });
    end(); return out.join(' ');
  }
  class Defter {
    constructor(store, clock = () => Date.now()) {
      this.store = store; this.now = clock;
      const s = store.get('defter') || {};
      this.km = s.km || null;      // { v: girilen kilometre, t: ne zaman, plus: o günden beri uygulamanın saydığı }
      this.items = s.items || {};  // id -> { km, at, every, ay, due, told }
      this.trips = s.trips || []; this.codes = s.codes || {}; this.trip = s.trip || null; this.saved = 0;
      if (this.trip && this.now() - this.trip.end > 900000) this.close();
    }
    save() { this.saved = this.now(); this.store.set('defter', { km: this.km, items: this.items, trips: this.trips, codes: this.codes, trip: this.trip }); }

    // ---- Kilometre ve bakım ----
    odo() { return this.km ? this.km.v + this.km.plus : null; }
    setKm(v) { this.km = { v: Math.round(v), t: this.now(), plus: 0 }; this.save(); }
    /** Bakım yapıldı. Kilometre bilinmiyorsa yalnızca tarihle izlenir. */
    did(id, when = this.now()) { const x = this.items[id] || (this.items[id] = {}); x.at = iso(when); x.km = this.odo(); delete x.told; this.save(); }
    setDue(id, when) { const x = this.items[id] || (this.items[id] = {}); x.due = iso(when); delete x.told; this.save(); }
    set(id, v) { this.items[id] = { ...this.items[id], ...v }; delete this.items[id].told; this.save(); }
    drop(id) { delete this.items[id]; this.save(); }
    /** { left: gün, leftKm, late, soon, text } ya da kayıt yoksa null */
    status(id) {
      const d = ITEMS.find(i => i.id === id), x = this.items[id], now = this.now();
      if (!x) return null;
      let end = null, left = null, leftKm = null;
      if (d.tarih) { if (!x.due) return null; end = at(x.due); }
      else { if (!x.at) return null; end = addMonths(at(x.at), x.ay || d.ay); if (x.km != null && this.odo() !== null) leftKm = x.km + (x.every || d.km) - this.odo(); }
      left = days(now, end);
      const late = left < 0 || (leftKm !== null && leftKm <= 0), soon = !late && (left <= 30 || (leftKm !== null && leftKm <= 1000));
      let text;
      if (left < 0) text = `${-left} gün geçti`;
      else if (leftKm !== null && leftKm <= 0) text = `${num(Math.max(1, -leftKm))} kilometre geçti`;
      else if (left === 0) text = 'son gün bugün';
      else if (d.tarih) text = left <= 60 ? `${left} gün kaldı, ${nice(end, now)}` : nice(end, now);
      else text = (leftKm !== null ? `${num(leftKm)} kilometre ya da ` : '') + (left <= 60 ? `${left} gün kaldı` : `${Math.round(left / 30.4)} ay kaldı`);
      return { left, leftKm, late, soon, text, end };
    }
    list() { return ITEMS.map(d => ({ ...d, now: this.status(d.id) })); }
    due() { return this.list().filter(x => x.now && (x.now.late || x.now.soon)).sort((a, b) => b.now.late - a.now.late || a.now.left - b.now.left); }
    sentence(x) { return `${x.soz} için ${x.now.text}.`; }
    /** Söylenmesi gerekenler: yaklaşan haftada bir, geçen üç günde bir hatırlatılır. */
    remind() {
      const now = this.now(), l = this.due().filter(x => now - (this.items[x.id].told || 0) > (x.now.late ? 3 : 7) * DAY - 3600000);
      if (!l.length) return null;
      l.forEach(x => { this.items[x.id].told = now; }); this.save();
      return { late: l.some(x => x.now.late), text: l.map(x => this.sentence(x)).join(' ') };
    }

    // ---- Yolculuk ----
    /** Canlı veri geldikçe çağrılır; kilometre hızdan hesaplanır, bu yüzden yaklaşıktır. */
    tick(v) {
      const t = this.now();
      if (!(v.rpm > 300) && !(v.speed > 0)) { if (this.trip && t - this.trip.end > 600000) this.close(); return; }
      if (this.trip && t - this.trip.end > 900000) this.close();
      const T = this.trip || (this.trip = { start: t, end: t, km: 0, move: 0, hot: null, codes: [] });
      const dt = t - T.end;
      if (dt > 0 && dt <= 10000 && v.speed !== undefined) {
        const km = ((v.speed + (this.lastSpeed === undefined ? v.speed : this.lastSpeed)) / 2) * dt / 3600000;
        T.km += km; if (v.speed > 0) T.move += dt;
        if (this.km) this.km.plus += km;
      }
      this.lastSpeed = v.speed; T.end = t;
      if (v.coolant !== undefined && (T.hot === null || v.coolant > T.hot)) T.hot = Math.round(v.coolant);
      if (t - this.saved > 30000) this.save();
    }
    close() {
      const T = this.trip; this.trip = null; this.lastSpeed = undefined;
      if (T && (T.km >= 0.3 || T.end - T.start > 300000)) { T.km = Math.round(T.km * 10) / 10; this.trips.unshift(T); this.trips.length = Math.min(this.trips.length, 100); }
      this.save();
    }
    /** Bugünkü yolculukların toplamı, süren yolculuk dahil. */
    today() { const d = new Date(this.now()).setHours(0, 0, 0, 0), l = [this.trip, ...this.trips].filter(x => x && x.start >= d); return { n: l.length, km: l.reduce((a, x) => a + x.km, 0), ms: l.reduce((a, x) => a + x.end - x.start, 0) }; }
    tripText(x) { return `${n1(x.km)} kilometre, ${dur(x.end - x.start)}`; }

    // ---- Arıza geçmişi ----
    seen(list) {
      const t = this.now();
      for (const c of list) {
        const x = this.codes[c] || (this.codes[c] = { first: t, n: 0 });
        if (!x.on) { x.n++; x.on = true; delete x.gone; }
        x.last = t;
        if (this.trip && !this.trip.codes.includes(c)) this.trip.codes.push(c);
      }
      for (const c in this.codes) if (this.codes[c].on && !list.includes(c)) { this.codes[c].on = false; this.codes[c].gone = t; }
      const k = Object.keys(this.codes); if (k.length > 60) k.sort((a, b) => this.codes[a].last - this.codes[b].last).slice(0, k.length - 60).forEach(c => delete this.codes[c]);
      this.save();
    }
    history() { return Object.entries(this.codes).map(([code, x]) => ({ code, ...x })).sort((a, b) => b.last - a.last); }

    // ---- Sesli sorular ---- p: sadeleştirilmiş söz. Cevap metni ya da {say, ask} döner, konu değilse null.
    talk(p) {
      p = rakam(p).replace(/\bya degisim/g, 'yag degisim');
      const has = re => re.test(p), now = this.now();
      const km = kilometre(p);
      if (km !== null && has(/\b(kilometre|km)\w*/) && has(/\b(arac|araba|kilometrem|kilometresi|kilometreyi|kmm|sayac|gosterge)\w*/) && !has(/\bkac\b|yag|filtre|lastik|triger|bakim|sonra|kaldi/)) { this.setKm(km); return { say: `Tamam, aracın kilometresini ${num(km)} olarak yazdım. Bundan sonrasını ben sayarım.` }; }
      if (has(/(arac|araba)\w* (kac kilometrede|kac km ?de|kilometresi kac)|kilometrem kac|kac kilometredeyim/)) return { say: this.km ? `Yaklaşık ${num(this.odo())} kilometredesin.` : 'Aracın kilometresini bilmiyorum. Göstergedeki sayıyı "aracım 145 bin kilometrede" diye söylersen yazarım.' };
      if (has(/(bugun|son|onceki|gecen|bu)\b.*(yolculu|sefer|surus)|yolculu\w* (ozet|gecmis|ne kadar)|(bugun|su ana kadar) (kac|ne kadar) (km|kilometre|yol|surdum|gittim)|kac (km|kilometre) (yaptim|gittim|surdum|yol)|ne kadar (yol yaptim|gittim|surdum)/)) {
        const T = this.today(), L = this.trips[0];
        if (has(/onceki|gecen|son\b/) && L) return { say: `Son yolculuğun ${nice(L.start, now)} günü: ${this.tripText(L)}.` + (L.codes.length ? ` Yolda ${L.codes.length} arıza kaydı vardı.` : '') };
        if (T.n) return { say: `Bugün ${n1(T.km)} kilometre gittin, ${dur(T.ms)} sürdü.` };
        return { say: L ? `Bugün kayıtlı yolculuk yok. Son yolculuğun ${nice(L.start, now)} günü: ${this.tripText(L)}.` : 'Henüz kayıtlı yolculuk yok. OBD2 cihazına bağlıyken sürdükçe kendim kaydederim.' };
      }
      if (has(/(ariza|hata)\w* gecmis|(onceki|eski|gecmis) (ariza|hata)|daha once .*(ariza|hata)|(ariza|hata)\w* (ne zaman|ilk ne zaman|kac kez|kac kere)/)) {
        const l = this.history();
        if (!l.length) return { say: 'Defterimde kayıtlı arıza yok.' };
        return { say: l.slice(0, 3).map(x => `${g.dtcInfo(x.code).text}, ilk ${nice(x.first, now)} günü görüldü${x.n > 1 ? `, ${x.n} kez çıktı` : ''}${x.on ? ', hâlâ kayıtlı' : ', sonra silindi'}.`).join(' ').replace(/^./, c => c.toLocaleUpperCase('tr')) };
      }
      const d = ITEMS.find(i => i.re.test(p) && !(i.no && i.no.test(p)));
      if (d) {
        const date = tarih(p, now);
        if (d.tarih && date && !has(/\bne zaman|kaldi|gecti/)) { this.setDue(d.id, date); return { say: `Tamam, ${d.soz.toLocaleLowerCase('tr')} için ${nice(date, now)} gününü yazdım. Yaklaşınca haber veririm.` }; }
        if (!d.tarih && has(/degistirdim|degisti\b|degistirttim|yaptirdim|yapildi|yenilendi|yeniledim|degisti(rildi)?$/) && !has(/degistirmedim|\bne zaman|\bmi\b/))
          return { ask: `${d.soz} bugün yapıldı diye yazayım mı?`, yes: () => { this.did(d.id); const s = this.status(d.id); return { say: `Yazdım. Sıradaki için ${s.text}.` + (this.km ? '' : ' Aracın kilometresini de söylersen kilometreye göre de sayarım.') }; } };
        if (has(/ne zaman|kac (gun|km|kilometre|ay)|ne kadar (kaldi|var)|kaldi mi|geldi mi|gecti mi|bitiyor|yaklasti|suresi/)) {
          const s = this.status(d.id);
          if (s) return { say: `${d.soz} için ${s.text}.` };
          if (d.tarih) return { say: `${d.soz} için tarih yazılı değil. "${d.n === 'Kasko' ? 'Kaskom' : d.id === 'muayene' ? 'Muayenem' : 'Trafik sigortam'} 15 Mart'ta bitiyor" dersen yazarım, yaklaşınca haber veririm.` };
          return null; // genel bilgi cevabı versin
        }
      }
      if (has(/\bbakim\w* (ne zaman|takvim|defter|var mi|geldi mi|durum|yaklas)|yaklasan bakim|neyin (zamani|bakimi)/)) {
        const l = this.list().filter(x => x.now);
        if (!l.length) return null;
        const w = this.due();
        return { say: w.length ? w.map(x => this.sentence(x)).join(' ') : 'Yaklaşan bir şey yok. ' + this.sentence(l.sort((a, b) => a.now.left - b.now.left)[0]) };
      }
      return null;
    }
    /** Bu söz defterin işi mi? Hiçbir şey yazmadan bakar. */
    peek(p) { const keep = JSON.stringify(this.store.get('defter')), km = this.km, items = JSON.parse(JSON.stringify(this.items)), r = this.talk(p); this.km = km; this.items = items; this.store.set('defter', JSON.parse(keep)); return !!r; }
    /** Sohbete verilen kısa özet. */
    brief() {
      const L = this.list().filter(x => x.now).map(x => `- ${x.soz}: ${x.now.text}`), T = this.today(), H = this.history().filter(x => !x.on).slice(0, 4);
      if (this.km) L.unshift(`Aracın kilometresi yaklaşık ${num(this.odo())}.`);
      if (T.n) L.push(`Bugün ${n1(T.km)} km, ${dur(T.ms)} sürüş.`);
      if (H.length) L.push('Geçmişte görülüp silinen arızalar: ' + H.map(x => x.code).join(', '));
      return L.length ? 'Araç defteri (bakım, yolculuk):\n' + L.join('\n') : '';
    }
  }

  // "145 bin", "145 bin 300", "145 000", "145300"
  function kilometre(p) {
    let m = /\b(\d{1,3}) ?bin(?: (\d{1,3}))?\b/.exec(p); if (m) return m[1] * 1000 + +(m[2] || 0);
    m = /\b(\d{1,3}) (\d{3})\b/.exec(p); if (m) return m[1] * 1000 + +m[2];
    m = /\b(\d{4,6})\b/.exec(p); return m ? +m[1] : null;
  }
  // "15 mart", "15 mart 2028", "yarın", "3 ay sonra": yıl söylenmezse sıradaki gelecek gün
  function tarih(p, now) {
    let m = new RegExp(`\\b(\\d{1,2}) (${MON.join('|')})\\w*(?: (20\\d\\d))?`).exec(p);
    if (m) {
      const mo = MON.indexOf(m[2]), y = new Date(now).getFullYear(), mk = Y => new Date(Y, mo, +m[1]);
      if (+m[1] < 1 || mk(m[3] ? +m[3] : y).getMonth() !== mo) return null;
      return m[3] ? mk(+m[3]).getTime() : (mk(y).getTime() < new Date(now).setHours(0, 0, 0, 0) ? mk(y + 1) : mk(y)).getTime();
    }
    m = /\b(\d{1,2}) (gun|hafta|ay) sonra\b/.exec(p);
    if (m) return m[2] === 'ay' ? addMonths(now, +m[1]) : now + m[1] * (m[2] === 'hafta' ? 7 : 1) * DAY;
    return null;
  }
  Object.assign(g, { rakam, Defter, BAKIM: ITEMS, gunYaz: nice, sureYaz: dur, sayiYaz: num });
})(typeof window !== 'undefined' ? window : globalThis);
