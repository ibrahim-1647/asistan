// Yolda yardım: kaza ve yolda kalma adımları, park yeri, yakıt gideri, mola ve kötü hava uyarısı.
// Hepsi telefonun içinde çalışır ve saklanır; yalnızca hava tahmini için yaklaşık konum gönderilir (app.js).
(function (g) {
  const { rakam, gunYaz, sayiYaz } = g;
  const MIN = 60000, HOUR = 60 * MIN;

  const KAZA = [
    'Kontağı kapat ve sigara içme. Trafiğe dikkat ederek reflektörü aracın arkasına ve önüne en az otuz metre uzağa koy.',
    'Araçları oynatmadan fotoğraf çek: araçların yeri, hasarlar, plakalar ve yolun genel hali.',
    'Yalnızca maddi hasar varsa ve trafik tıkanıyorsa araçları güvenli bir kenara alın. Karşı tarafın ehliyet, ruhsat ve sigorta bilgilerinin fotoğrafını çek.',
    'İkiniz de anlaşıyorsanız kaza tespit tutanağını doldurup imzalayın. Anlaşamazsanız, birinin ehliyeti ya da sigortası yoksa, alkol şüphesi varsa ya da kamu malı zarar gördüyse yüz on ikiyi arayıp polis isteyin.',
    'Son olarak sigorta şirketine haber ver, tutanağı ve fotoğrafları ilet. Başın ağrıyor ya da bir yerin acıyorsa mutlaka doktora görün. Geçmiş olsun.'
  ];
  const KALDI = [
    'Reflektörü aracın arkasına ve önüne en az otuz metre uzağa koy. Otoyoldaysan önce kendi güvenliğini düşün, trafik hızlıysa bunu yapma.',
    'Otoyoldaysan herkes trafiğin olmadığı taraftan insin ve bariyerin arkasında beklesin. Araçta ya da aracın önünde, arkasında durmayın.',
    'Şimdi arabaya ne olduğunu anlat: marş basmıyor, hararet yaptı ya da lastik patladı gibi. Yardım için "çekici bul" ya da "konumumu gönder" diyebilirsin.'
  ];

  /** Önümüzdeki birkaç saatin tahmininden sürücüye söylenecekler, en önemlisi önce. */
  function havaUyari(rows) {
    const any = f => rows.some(f), out = [], code = (...c) => r => c.includes(r.code);
    const ice = any(code(48, 56, 57, 66, 67)), cold = any(r => r.temp <= 3);
    if (ice) out.push({ id: 'buz', text: 'Yolda buzlanma bekleniyor. Yavaş git, ani fren yapma, köprü ve viyadüklerde daha dikkatli ol.' });
    if (any(code(71, 73, 75, 77, 85, 86))) out.push({ id: 'kar', text: 'Kar yağışı bekleniyor. Yavaş git ve takip mesafeni birkaç kat artır.' });
    if (any(code(95, 96, 97, 99))) out.push({ id: 'firtina', text: 'Gök gürültülü fırtına bekleniyor. Su birikintilerine ve doluya dikkat et.' });
    if (any(code(45, 48)) || any(r => r.see !== undefined && r.see !== null && r.see < 1000)) out.push({ id: 'sis', text: 'Sis bekleniyor. Kısa farları ve sis farını yak, hızını düşür.' });
    if (any(code(65, 82))) out.push({ id: 'yagmur', text: 'Kuvvetli yağmur bekleniyor. Hızını düşür, su birikintisinden yavaş geç.' });
    if (any(r => r.gust >= 70)) out.push({ id: 'ruzgar', text: 'Kuvvetli rüzgar bekleniyor. Direksiyonu iki elinle tut, köprülerde ve kamyon geçerken dikkatli ol.' });
    if (cold && !ice) out.push({ id: 'buz', text: 'Hava üç derece ya da altında, yolda gizli buz olabilir. Yavaş git, ani fren yapma.' });
    return out;
  }

  // Konuşmadaki para ve litre: "1 250 lira", "40 litre 2000 lira"
  function tutar(p) {
    const q = p.replace(/\b(\d{1,3})((?: \d{3})+)\b/g, (m, a, b) => a + b.replace(/ /g, '')), tl = /\b(\d+)(?: \d{1,2})? ?(?:tl|lira\w*)\b/.exec(q), lt = /\b(\d+)(?: (\d{1,2}))? ?(?:litre\w*|lt)\b/.exec(q), only = /^(\d+)$/.exec(q.trim());
    return { tl: tl ? +tl[1] : only ? +only[1] : null, lt: lt ? +(lt[1] + (lt[2] ? '.' + lt[2] : '')) : null };
  }

  class Yol {
    // place(): Promise<{lat, lon, acc}|null>, odo(): kilometre ya da null
    constructor(store, { place, odo = () => null, clock = () => Date.now() } = {}) {
      this.store = store; this.place = place; this.odo = odo; this.now = clock;
      const s = store.get('yol') || {};
      this.park = s.park || null; this.fuel = s.fuel || []; this.told = s.told || {};
      this.flow = null; this.drive = null;
    }
    save() { this.store.set('yol', { park: this.park, fuel: this.fuel, told: this.told }); }

    // ---- Kaza ve yolda kalma: adım adım ----
    kaza() { this.flow = { kind: 'kaza', at: -1, t: this.now() }; return { say: 'Sakin ol, yanındayım. Önce dörtlüleri yak. Yaralı var mı?', listen: true }; }
    kaldi() { this.flow = { kind: 'kaldi', at: -1, t: this.now() }; return { say: 'Sakin ol, yanındayım. Dörtlüleri yak ve aracı olabildiğince sağa çek. Hazır olunca devam de.', listen: true }; }
    acil(pre = '') { this.flow = null; return { say: pre + 'Yüz on ikiyi ekrana getiriyorum, aramak için yeşil düğmeye bas. Ekran açılmazsa telefondan kendin ara.', act: { type: 'emergency' }, end: true }; }
    step() {
      const f = this.flow, L = f.kind === 'kaza' ? KAZA : KALDI;
      f.at++;
      f.t = this.now();
      const last = f.at >= L.length - 1, say = L[f.at] + (last ? '' : f.at ? ' Bitince devam de.' : ' Bitince düğmeye bas ya da bana seslen ve devam de.');
      if (last) this.flow = null;
      return { say, listen: true };
    }
    walk(p) {
      const f = this.flow, has = re => re.test(p);
      if (has(/^(iptal|vazgectim|yeter|sus|bitti|gerek yok|tamam kapat)$|yardimi (bitir|kapat)/)) { this.flow = null; return { say: 'Tamam. İhtiyacın olursa seslen.' }; }
      if (f.kind === 'kaza' && f.at < 0) {
        if (has(/\b(yok|hayir|degil|iyiyiz|iyiyim|kimseye bir sey olmadi)\b/)) return this.step();
        if (has(/\b(var|evet|yarali|yaralandi|kanama|kaniyor|bilmiyorum|emin degilim|bayildi|baygin)\b/)) return this.acil('Yaralıyı yerinden oynatma, yangın tehlikesi yoksa araçta kalsın. ');
        return { say: 'Yaralı var mı? Var ya da yok de.', listen: true };
      }
      if (has(/\b(devam|sonraki|tamam|oldu|hazir\w*|yaptim|koydum|cektim|bitti|evet)\b/)) return this.step();
      if (has(/tekrar|bir daha/)) { f.at--; return this.step(); }
      return null;
    }

    // ---- Park yeri ----
    async parkEt() {
      const l = this.place && await this.place();
      if (!l) return { say: 'Konumunu alamadım, park yerini yazamadım. Konum açık mı ve izin verilmiş mi, bir bak.', need: 'park' };
      this.park = { lat: l.lat, lon: l.lon, t: this.now() }; this.save();
      return { say: 'Park yerini yazdım. Dönünce "arabamı bul" de.' + (l.acc > 100 ? ` Konum tam net değil, ${sayiYaz(l.acc)} metre kadar kayabilir, bir de çevrene bak.` : '') };
    }
    arabaNerede() {
      if (!this.park) return { say: 'Kayıtlı park yeri yok. Park edince "buraya park ettim" de, sonra seni oraya götürürüm.' };
      return { say: `Arabayı ${gunYaz(this.park.t, this.now())} günü saat ${saat(this.park.t)} gibi park etmişsin. Yürüyüş yolunu açıyorum.`, act: { type: 'navigate', q: `${this.park.lat.toFixed(6)},${this.park.lon.toFixed(6)}`, mode: 'w' } };
    }
    async konumGonder() {
      const l = this.place && await this.place();
      if (!l) return { say: 'Konumunu alamadım. Konum açık mı ve izin verilmiş mi, bir bak.', need: 'park' };
      return { say: 'Konumunu hazırladım. Kime göndereceğini ekrandan seç.', act: { type: 'share', title: 'Konumu gönder', q: `Konumum: https://maps.google.com/?q=${l.lat.toFixed(6)},${l.lon.toFixed(6)}` } };
    }

    // ---- Yakıt gideri ----
    addFuel(tl, lt) { const o = this.odo(); this.fuel.unshift({ t: this.now(), tl, lt: lt || null, km: o === null ? null : Math.round(o) }); this.fuel.length = Math.min(this.fuel.length, 300); this.save(); }
    dropFuel(i = 0) { const x = this.fuel.splice(i, 1)[0]; this.save(); return x; }
    /** back: kaç ay önce (0: bu ay) */
    month(back = 0) {
      const d = new Date(this.now()), a = +new Date(d.getFullYear(), d.getMonth() - back, 1), b = +new Date(d.getFullYear(), d.getMonth() - back + 1, 1);
      const l = this.fuel.filter(x => x.t >= a && x.t < b);
      return { n: l.length, tl: l.reduce((s, x) => s + x.tl, 0), lt: l.reduce((s, x) => s + (x.lt || 0), 0) };
    }
    /** İki dolum arası kilometre biliniyorsa yüz kilometrelik gider. */
    per100() {
      const l = this.fuel.filter(x => x.km !== null);
      if (l.length < 3) return null;
      const km = l[0].km - l[l.length - 1].km;
      return km >= 200 ? Math.round(l.slice(0, -1).reduce((s, x) => s + x.tl, 0) / km * 100) : null;
    }
    fuelText(back = 0) {
      const m = this.month(back), w = back ? 'Geçen ay' : 'Bu ay', k = this.per100();
      if (!m.n) return back ? 'Geçen ay için yakıt kaydı yok.' : 'Bu ay yakıt kaydı yok. Yakıt alınca "500 liralık benzin aldım" de, yazarım.';
      return `${w} yakıta ${sayiYaz(m.tl)} lira verdin, ${m.n} kez aldın${m.lt ? `, yazdığın litre toplamı ${String(Math.round(m.lt * 10) / 10).replace('.', ',')}` : ''}.` + (!back && k ? ` Yüz kilometre yaklaşık ${sayiYaz(k)} liraya geliyor.` : '');
    }

    // ---- Konuşma ----
    /** Kayıt yapmadan: bu söz buraya mı ait? */
    peek(p) { this.old(); return !!this.flow || !!this.wantFuel || !!this.match(rakam(p)); }
    match(p) {
      const has = re => re.test(p);
      if (has(/(112|110 iki|ambulans|polis|itfaiye|jandarma)\w* ?(yi|i|u)? ?(ara|cagir|cevir)/) || has(/^(112|imdat|ambulans|acil yardim)$/)) return () => this.acil();
      if (has(/kaza (yaptim|yaptik|gecirdim|gecirdik|oldu)|carpistik|carpistim|\b(carptim|carptilar|carptik)\b/)) return () => this.kaza();
      if (has(/yolda kald(im|ik)|yolda birakti|(arac|araba)\w* yolda kaldi|yol yardim(i|ina)? (lazim|istiyorum)|^yol yardim/)) return () => this.kaldi();
      if (has(/konum\w* (gonder|paylas|at\b)|nerede oldugumu (gonder|paylas)/)) return () => this.konumGonder();
      if (has(/park (yerimi|yerini|yeri) (sil|unut)/)) return () => { this.park = null; this.save(); return { say: 'Park yerini sildim.' }; };
      if (has(/nereye park|nerede park|park ettigim yer|arabami bul|(arabam|aracim|araba|arac) nerede|(arabaya|araca|arabama|aracima) (gotur|don|git)|park yer(im|i) nerede/)) return () => this.arabaNerede();
      if (has(/park ettim|park ediyorum|park yer\w* (kaydet|yaz|hatirla|tut)|buraya park/)) return () => this.parkEt();
      const fuel = /\b(benzin|mazot|motorin|dizel|lpg|yakit|depo)\w*/;
      if (has(fuel)) {
        if (has(/(son|yakit|benzin)\w* (kaydi|kaydini|gideri|giderini) (sil|iptal)/)) return () => { const x = this.dropFuel(); return { say: x ? `Son yakıt kaydını sildim, ${sayiYaz(x.tl)} liraydı.` : 'Silinecek yakıt kaydı yok.' }; };
        if (has(/\d[\d.]* ?(lira|tl)\w*/) && has(/\b(verdim|verdik|harcadim|harcadik|odedim|odedik|tuttu|gitti)\b/) && !has(/ne kadar|kac/)) return () => this.fuelIn(p);
        if (has(/gider|masraf|harca|(ne kadar|kac) (para|lira|tl)|para (gitti|verdim)|ne kadar (verdim|harcadim|tuttu|gitti)/) && !has(/aldim|koydum|attim|doldur/)) return () => ({ say: this.fuelText(has(/gecen ay/) ? 1 : 0) });
        if (has(/\b(aldim|aldik|koydum|koydurdum|attim|yaktim|doldurdum|doldurttum|yaz)\b/)) return () => this.fuelIn(p);
      }
      return null;
    }
    fuelIn(p) {
      const a = tutar(p);
      if (a.tl === null) { this.wantFuel = { lt: a.lt, t: this.now() }; return { say: 'Kaç lira tuttu?', listen: true }; }
      if (a.tl < 1 || a.tl > 100000) return { say: 'Tutarı doğru anlayamadım, bir daha söyler misin?', listen: true };
      this.addFuel(a.tl, a.lt);
      return { say: `Yazdım, ${sayiYaz(a.tl)} lira${a.lt ? `, ${String(a.lt).replace('.', ',')} litre` : ''}. ${this.fuelText()}` };
    }
    /** Yarım saat ses gelmediyse adımlar bitmiş sayılır. */
    old() { if (this.flow && this.now() - this.flow.t > 30 * MIN) this.flow = null; }
    talk(p) {
      p = rakam(p); this.old();
      if (this.wantFuel) {
        const w = this.wantFuel; this.wantFuel = null;
        const a = tutar(p);
        if (a.tl !== null && this.now() - w.t < 2 * MIN) { this.addFuel(a.tl, w.lt || a.lt); return { say: `Yazdım, ${sayiYaz(a.tl)} lira. ${this.fuelText()}` }; }
      }
      const m = this.match(p);
      if (this.flow) { const r = this.walk(p); if (r) return r; }
      return m ? m() : null;
    }

    // ---- Mola ----
    /** Hız geldikçe çağrılır. İki saat molasız sürüşte, sonra her saat bir söz döndürür. 10 dakikalık duruş moladır. */
    tick(speed) {
      const t = this.now();
      if (!(speed > 0)) return null;
      const d = this.drive;
      if (!d || t - d.last > 10 * MIN) { this.drive = { since: t, last: t, next: 2 * HOUR }; return null; }
      d.last = t;
      if (t - d.since < d.next) return null;
      const h = Math.round((t - d.since) / HOUR); d.next = (h + 1) * HOUR;
      return `${h} saattir mola vermeden sürüyorsun. Uygun bir yerde on beş dakika dur, yüzünü yıka, biraz yürü. Dinlenme tesisi istersen "en yakın dinlenme tesisi" de.`;
    }

    // ---- Kötü hava ----
    /** Aynı uyarı altı saatte bir söylenir. */
    hava(rows) {
      const t = this.now(), l = havaUyari(rows).filter(x => t - (this.told[x.id] || 0) > 6 * HOUR).slice(0, 2);
      if (!l.length) return null;
      l.forEach(x => { this.told[x.id] = t; }); this.save();
      return l.map(x => x.text).join(' ');
    }
    brief() {
      const m = this.month(), L = [];
      if (m.n) L.push(`Bu ay yakıt gideri ${m.tl} TL, ${m.n} dolum.`);
      if (this.drive && this.now() - this.drive.last < 10 * MIN) L.push(`Molasız sürüş: ${Math.round((this.now() - this.drive.since) / MIN)} dakika.`);
      return L.join('\n');
    }
  }
  const saat = t => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  Object.assign(g, { Yol, havaUyari, tutarBul: tutar });
})(typeof window !== 'undefined' ? window : globalThis);
