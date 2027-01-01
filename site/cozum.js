// "Yapamam" deyip bırakma: neden olmadığını söyle, gerçekten yapabildiğin iki üç seçeneği sun, seçileni başlat.
// Her seçeneğin karşılığı uygulamanın zaten yapabildiği bir sözdür (run), böylece olmayan bir şey vaat edilmez.
(function (g) {
  const S = (ad, re, run) => ({ ad, re, run });
  const KART = { ad: 'gereken kartı ve neler yapabileceğini anlatırım', re: /kart|modul|anlat/, kart: true };
  const not = t => S('isteğini not alırım, sonraki sürümde bakılır', /not|istek|surum/, t + ' özelliği eklensin');
  // [söz, neden, seçenekler]
  const KONU = [
    [p => /\bcam(i|lar|lari|larin|imi|larimi)?\b/.test(p) && /\b(ac|kapa|kapat|indir|kaldir|arala)\b/.test(p), 'Camlara komut gönderemem, arabada cam kartı bağlı değil. Şimdilik kapı düğmesinden sen yap.',
      [S('park edince camları sana hatırlatırım', /hatirlat|park/, 'park edince camları kontrol et de'), KART]],
    [p => /(motor|arac|araba|kontak|kontag)\w* (calistir|durdur|kapat|sondur|stop|start|ac)\b|start ?stop|^(start|stop)$|marsa bas$/.test(p), 'Motoru ben çalıştırıp durduramam. Bunu yapan ayrı modüller var, ama uygulamam onlara bağlanmıyor. Hareket halindeyken motoru durdurmayı zaten hiç yapmam.',
      [S('motor çalışmıyorsa nedenini birlikte ararız', /neden|calismiyor|birlikte/, 'araba çalışmıyor'), S('yakındaki oto elektrikçileri haritada açarım', /elektrik|usta|harita/, 'oto elektrikçi bul')]],
    [p => /\b(kapi|bagaj)\w* (ac|kapat|kilitle)\b|\bkilit\w* ?(ac|kapat)|arabayi kilitle/.test(p), 'Kapıları ben kilitleyemem, arabada bunun için modül yok.',
      [S('park edince kilidi sana hatırlatırım', /hatirlat|park/, 'park edince kapıları kilitle de'), S('markanın uygulaması telefonunda kuruluysa adını söyle, açarım', /marka|uygulama/, 'marka uygulaması')]],
    [p => /\b(far|farlar|farlari|sinyal|silece[gk]\w*|dortlu\w*|korna)\b.*\b(yak|ac|kapat|sondur|calistir|cal)\b/.test(p), 'Farlara ve sileceklere komut gönderemem, arabada bunun için modül yok.',
      [S('arabaya bağlanınca farları sana hatırlatırım', /hatirlat|baglan/, 'araca bağlanınca farları kontrol et de'), S('yoldaki havayı söylerim', /hava/, 'hava nasıl')]],
    [p => /lasti[kg]\w* (basinc|hava)\w*.*(kac|ne|olc|bak|goster)|lastik basinci$/.test(p) && !/olmali|olsun|uyari|lamba|isi[gk]/.test(p), 'Lastik basıncını araç standart OBD2\'den vermiyor.',
      [S('en yakın benzinliğe götürürüm, orada hava basarsın', /benzin|hava|gotur/, 'en yakın benzinlik'), S('her bin kilometrede bir hatırlatırım', /hatirlat|kilometre/, 'her 1000 kilometrede bir lastik basıncına bak de'), S('yakındaki lastikçileri açarım', /lastikci|harita/, 'lastikçi bul')]],
    [p => /(en )?(ucuz|uygun)\w* .*\b(benzin|mazot|yakit|akaryakit|lpg)|(benzin|mazot|lpg)\w* fiyat|(benzin|mazot|lpg) (kac|ne kadar) (lira|para|tl)/.test(p) && !/aldim|verdim|gider/.test(p), 'Güncel yakıt fiyatını gösteren masrafsız bir kaynağım yok, en ucuzu şu diyemem.',
      [S('yakındaki istasyonları haritada açarım', /istasyon|benzinlik|harita|yakin/, 'yakınımdaki benzinlikleri göster'), S('yakıt giderini gösteririm', /gider/, 'bu ay benzine ne kadar verdim'), S('tüketimi azaltmanın yollarını anlatırım', /tuketim|azalt|anlat/, 'yakıtı nasıl az yakarım')]],
    [p => /\b(hgs|ogs)\b|trafik ceza|ceza(m|lari|larim) var|\bceza\w* (sorgula|bak|ogren)|\bmtv\b|tasit vergi|(muayene|randevu)\w* randevu|randevu al/.test(p), 'Ceza, geçiş ücreti ve vergi bilgilerine ben giremem, onlar senin resmî hesabında.',
      [S('telefonunda kuruluysa e-Devlet uygulamasını açarım', /devlet|uygulama/, 'e-Devlet uygulamasını aç'), S('muayene ve sigorta tarihini tutup hatırlatırım, tarihi söylemen yeter', /tarih|hatirlat|muayene/, 'muayene ne zaman')]],
    [p => /(menzil|kac kilometre (daha )?(gid|yol)|yakit(im)? yeter mi|benzin(im)? yeter mi)/.test(p), 'Kalan yolu kesin hesaplayamam, araç depo hacmini vermiyor.',
      [S('depodaki yakıtı söylerim', /depo|kalan|yakit/, 'yakıt ne kadar'), S('yakıt azalınca haber veririm', /haber|azal/, 'yakıt yüzde 20 altına düşünce haber ver'), S('en yakın benzinliğe götürürüm', /benzinlik|gotur/, 'en yakın benzinlik')]],
    [p => /\b(sunroof|tavan|ayna|aynalar|koltuk|koltug|direksiyon|ambiyans|tavan lambasi|ic lamba)\w*.*\b(ac|kapat|ayarla|isit|isitma\w*|katla|yak|sondur|calistir)\b/.test(p), 'Buna komut gönderemem, araç bu düğmeleri OBD2\'den açmıyor. Düğmesinden sen yap.',
      [S('arabaya bağlanınca sana hatırlatırım', /hatirlat|baglan/, 'araca bağlanınca koltuk ve ayna ayarını kontrol et de'), not('Koltuk, ayna ya da tavan kontrolü')]],
    [p => /(hedef|varis|eve|ise)\w* (ne kadar|kac).*(kal|sur|var)|ne zaman var(ir|acag)/.test(p), 'Kalan yolu harita biliyor, ben ekranını okuyamıyorum.',
      [S('haritayı açarım', /harita/, 'haritalar uygulamasını aç'), S('bu yolculukta ne kadar gittiğini söylerim', /yolculuk|gittig/, 'bugün kaç kilometre yaptım')]],
    [p => /\b(radar|cevirme|eds)\b/.test(p), 'Radar yerlerini bilemem.',
      [S('hızın 110\'u geçince haber veririm', /hiz|haber|uyar/, 'hız 110 geçince haber ver'), S('harita uygulamasını açarım, orada hız uyarısı olabilir', /harita/, 'haritalar uygulamasını aç')]],
    [p => /\btrafik (nasil|var mi|durumu)|yol(lar)? (acik mi|kapali mi|tikali mi)/.test(p), 'Trafiği ben göremiyorum, harita görüyor.',
      [S('haritayı açarım', /harita/, 'haritalar uygulamasını aç'), S('gideceğin yeri söylersen yol tarifini başlatırım, trafiği orada görürsün', /yol|tarif|git/, 'eve git')]]
  ];
  const SIRA = ['bir', 'iki', 'üç'];
  class Cozum {
    // depo: {get, set}. Kartı istemediğini söyleyene bir daha teklif edilmez.
    constructor(depo) { this.depo = depo || { get() {}, set() {} }; this.bekle = null; this.zorAt = 0; this.kartTeklif = false; }
    get istemez() { return this.depo.get('kartIstemez') === true; }
    konu(p) { return KONU.find(k => k[0](p)) || null; }
    peek(p) { return !!this.bekle || /(kart|modul)\w* (istemiyorum|istemem|onerme)/.test(p) || !!this.konu(p); }
    kart() {
      const s = this.sun('Cam ve klima düğmelerine bağlanan Bluetooth\'lu bir kart gerekiyor, onu oto elektrikçi takar. Takılınca camı sesle açarım, klimanın düğmesine basarım. Camı yalnızca sıkışma koruması arabanda denenmişse kapatırım, derece ayarlayamam. Kart şu an deneme aşamasında, henüz satılmıyor, her araca da uymayabilir.', [S('arabana böyle bir kart bağlanır mı diye sorman için yakındaki oto elektrikçileri haritada açarım', /elektrik|usta|harita/, 'oto elektrikçi bul')]);
      this.kartTeklif = true; return s;
    }
    /** Klima cevabının sonuna eklenir; istemeyene ve kartı az önce duyana eklenmez. */
    klimaTeklif() { if (this.istemez || this.soylendi) return ''; this.soylendi = true; this.bekle = [KART]; this.kartTeklif = true; return ' Klima kartını anlatmamı ister misin?'; }
    sun(neden, L0) { const L = L0.filter(s => !(s.kart && this.istemez)); this.kartTeklif = L.some(s => s.kart); this.bekle = L; return { say: `${neden} ${L.length > 1 ? 'Seçeneklerin var.' : 'Şunu yapabilirim.'} ${L.map((s, i) => `${L.length > 1 ? SIRA[i][0].toLocaleUpperCase('tr') + SIRA[i].slice(1) + ', ' : ''}${L.length > 1 ? s.ad : s.ad[0].toLocaleUpperCase('tr') + s.ad.slice(1)}`).join('. ')}. ${L.length > 1 ? 'Hangisini yapayım?' : 'Yapayım mı?'}`, listen: true }; }
    talk(p) {
      if (/(cam|klima)\w* (kart|modul)\w* (istemiyorum|istemem|onerme|lazim degil)|(kart|modul)\w* (bir daha )?onerme/.test(p)) { this.bekle = null; this.depo.set('kartIstemez', true); return { say: 'Tamam, kartı bir daha önermem.' }; }
      if (this.bekle) {
        const L = this.bekle; this.bekle = null; const w = p.split(' ').length;
        if (/\b(istemem|hicbiri|hayir|gerek yok|istemiyorum|bosver|iptal|vazgec\w*|yok)\b/.test(p) && w <= 6) { const k = this.kartTeklif && /istemiyorum|istemem|gerek yok/.test(p); if (k) this.depo.set('kartIstemez', true); return { say: k ? 'Tamam, kartı bir daha önermem.' : 'Tamam. İhtiyacın olursa seslen.' }; }
        const n = /^(bir|birinci\w*|ilk\w*|1)\b/.test(p) ? 0 : /^(iki|ikinci\w*|2)\b/.test(p) ? 1 : /^((uc|ucuncu\w*|3)\b|(sonuncu\w*|son|en son\w*)$)/.test(p) ? 2 : -1;
        let s = w <= 3 && n >= 0 ? L[Math.min(n, L.length - 1)] : null;
        if (!s && w <= 6 && !this.konu(p)) s = L.find(x => x.re.test(p));
        if (!s && /^(evet|olur|tamam|yap|hadi|tabi\w*)\b/.test(p) && w <= 3) { if (L.length === 1) s = L[0]; else { this.bekle = L; return { say: `Hangisi? ${L.map((x, i) => `${SIRA[i][0].toLocaleUpperCase('tr') + SIRA[i].slice(1)}, ${x.ad}`).join('. ')}.`, listen: true }; } }
        if (s && s.kart) return this.kart();
        if (s) return s.run === 'marka uygulaması' ? { say: 'Uygulamanın adını söyleyip aç de. Örneğin, Fiat uygulamasını aç.', listen: true } : typeof s.run === 'function' ? s.run() : { say: '', run: s.run, butun: true };
      }
      const k = this.konu(p); return k ? this.sun(k[1], k[2]) : null;
    }
    /** Anlaşılmayan ya da kurulamayan istek için. sohbet: kapalıysa açan iş ya da null */
    bilinmeyen(text, sohbet, now = Date.now()) {
      const sik = now - this.zorAt < 120000; this.zorAt = now;
      if (sik) return null; // art arda aynı uzun cevabı okuma
      const t = text.replace(/["“”.,!?]/g, '').trim();
      return this.sun('Bunu kendi başıma çözemedim.', [...(sohbet ? [{ ad: 'sohbeti açarız, ücretsiz, o zaman her konuda cevap veririm', re: /sohbet|\bac/, run: sohbet }] : []), not(t), S('neler yapabildiğimi anlatırım', /anlat|neler/, 'ne yapabilirsin')]);
    }
    sus() { this.bekle = null; }
  }
  Object.assign(g, { Cozum });
})(typeof window !== 'undefined' ? window : globalThis);
