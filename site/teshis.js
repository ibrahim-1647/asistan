// Adım adım teşhis: arızanın bilinen nedenlerini ucuz ve kolay kontrolden başlayarak tek tek sorar.
(function (g) {
  // [neden, sıra (küçük olan kolay), ne kontrol edilir]
  const K = [
    [/depo kapagi/, 1, 'Depo kapağını çıkar, contasında çatlak var mı bak ve klik sesi gelene kadar kapat.'],
    [/sigorta/, 1, 'Kitapçıktan bu sistemin sigortasını bul. Kontak kapalıyken çıkarıp içindeki tel kopmuş mu bak. Yerine yalnızca aynı değerde sigorta tak.'],
    [/kutup basi|zayif aku|sase/, 2, 'Kontak kapalıyken akü kutup başlarına bak. Gevşek ya da beyaz, yeşil tortulu olmamalı.'],
    [/soket|gevsek baglanti/, 2, 'Kontak kapalıyken ilgili sensörün soketine bak. Tam oturmuş mu, içinde pas ya da yağ var mı?'],
    [/kablo/, 3, 'Sokete giden kabloyu gözünle izle. Ezik, soyulmuş ya da kopuk yer var mı?'],
    [/motor yagi|sanziman yagi|hidroligi|antifriz|adblue/, 2, 'Motor soğukken ve araç düzdeyken ilgili sıvının seviyesine bak. Alt çizginin altındaysa kitapçıktaki türden tamamla.'],
    [/hava filtresi/, 3, 'Hava filtresi kutusunu aç. Filtre kararmış ya da tozla dolmuşsa değiştir.'],
    [/hortum|hava kacagi|conta|boru/, 4, 'Motor soğukken emme ve vakum hortumlarına bak. Çatlak ya da yerinden çıkmış olan var mı, rölantide tıslama duyuluyor mu?'],
    [/kayis/, 4, 'Motor kapalıyken kayışa bak. Çatlak, parlak ya da gevşek olmamalı.'],
    [/kalitesiz yakit|kirli yakit|agir yuk|yanlis vites|kisa mesafe/, 3, 'Son zamanlarda farklı bir istasyondan yakıt aldın mı ya da hep kısa mesafe mi sürüyorsun, bunu düşün.'],
    [/buji/, 5, 'Bujilerin en son ne zaman değiştiğine bak. Kitapçıktaki süre dolduysa değiştirt.'],
    [/gaz kelebegi|hava akis|egr|enjektor|manifold|tikal/, 6, 'Bu parça kirlenmiş olabilir. Değiştirmeden önce temizletip arızanın geri gelip gelmediğine baktır.'],
    [/sensor|samandira|anahtari/, 7, 'Sensörü ustaya ölçtür. Ölçmeden yenisini alma.'],
    [/role|fan|bobin|pompa|valf|motoru|dinamo/, 8, 'Bu parçanın çalışıp çalışmadığını ustaya ölçtür.']
  ];
  const kontrol = why => {
    const gor = new Set(), L = [];
    (why || '').split(', ').filter(Boolean).forEach(n => { const p = g.plainTr(n), i = K.findIndex(k => k[0].test(p)), k = K[i] || [null, 9, 'Bunu evde anlamak zor, ustaya baktır.']; if (gor.has(i)) return; gor.add(i); L.push({ neden: n, sira: k[1], ne: k[2] }); });
    return L.sort((a, b) => a.sira - b.sira);
  };
  class Teshis {
    // x: { ariza() -> en önemli arızanın bilgisi, hareket() -> 'git' | 'dur' | '?' }
    constructor(x, now) { this.x = x; this.now = now || Date.now; this.flow = null; }
    istek(p) { return /adim adim|teshis|nedenini (bul|ara)|nedenini birlikte|(nasil|neden) (bulurum|bulacagiz)/.test(p) && !/kaza/.test(p); }
    peek(p) { return (!!this.flow && this.now() - this.flow.t < 30 * 60000 && !!this.cevap(p)) || this.istek(p); }
    cevap(p) { if (/\b(ariza|hata|mi|mu|kac|neden|nasil|ne|nerede|lamba|hararet|ac|kapat|ara)\b/.test(p)) return null; return /\b(buldum|bozuk|kopuk|gevsek|kirli|eksik|catlak|var|evet)\b/.test(p) ? 'bul' : /\b(devam|gec|sonraki|saglam|temiz|normal|yok|hayir|baktim|tamam)\b/.test(p) ? 'devam' : /\b(birak|yeter|iptal|sonra|vazgec\w*|dur)\b/.test(p) ? 'birak' : /tekrar/.test(p) ? 'tekrar' : null; }
    talk(p) {
      if (this.flow && this.now() - this.flow.t > 30 * 60000) this.flow = null;
      if (this.flow && !this.istek(p)) {
        const c = p.split(' ').length <= 6 && this.cevap(p); if (!c) return null;
        const f = this.flow; f.t = this.now();
        if (c === 'birak') { this.flow = null; return { say: 'Tamam, kontrolü bıraktım. Sürdürmek istersen "adım adım bakalım" de.' }; }
        if (c === 'tekrar') return this.adim();
        if (c === 'bul') { this.flow = null; return { say: `Güzel, aradığımız bu olabilir: ${f.L[f.i].neden}. Düzelttikten sonra arıza kaydını sildir ve birkaç gün kullan. Geri gelirse kalan kontrollere bakarız.` }; }
        f.i++; if (f.i >= f.L.length) { this.flow = null; return { say: 'Evde bakılabilecekler bitti. Artık ölçüm gerekiyor, "ustaya gönder" dersen bulduklarını özetleyip hazırlarım.' }; }
        return this.adim();
      }
      if (!this.istek(p)) return null;
      if (this.x.hareket() === 'git') return { say: 'Bunu araç dururken yapalım. Durunca "adım adım bakalım" de.' };
      const f = this.x.ariza(); if (!f) return { say: 'Kayıtlı arıza yok. Duyduğun sesi ya da gördüğün ışığı söylersen ona göre yardımcı olurum.' };
      const L = kontrol(f.why); if (!L.length) return { say: `${f.code} kodu markaya özel, evde bakılacak adımlarını bilmiyorum. Servise bu kodu söyle.` };
      if (f.level === 3) return { say: `${f.advice} Bu arızayı evde kurcalama, aracı servise çektir.` };
      this.flow = { L, i: 0, t: this.now() };
      const a = this.adim(); return { ...a, say: `Motoru durdur, el frenini çek ve motorun soğumasını bekle. ${L.length} kontrolümüz var, kolay olandan başlıyorum. ${a.say}` };
    }
    adim() { const s = this.flow.L[this.flow.i]; return { say: `${this.flow.i + 1}. kontrol, olası neden ${s.neden}. ${s.ne} Sorun varsa "buldum", yoksa "devam" de.`, listen: true }; }
  }
  Object.assign(g, { Teshis, teshisAdim: kontrol });
})(typeof window !== 'undefined' ? window : globalThis);
