// Kullanıcının konuşarak kurduğu kurallar: "hararet 100'ü geçince haber ver", "her 2 saatte bir mola hatırlat".
// Yalnızca hazır parçalar birleştirilir: kod çalıştırılmaz, araca komut gitmez, arama ve mesaj kendiliğinden yapılmaz. Hepsi telefonda ve internetsiz çalışır.
(function (g) {
  const plain = g.plainTr, rakam = g.rakam, DK = 60000;
  // ad, tanıma sözü, birim (söylenen), iyelikli birim, en az, en çok, "olunca" yönü, belirsiz söz için değer, geri dönüş payı
  const VERI = {
    oil: ['Motor yağı sıcaklığı', /yag\w* (sicaklig|isi)/, 'derece', 'derecenin', 40, 160, 1, 125, 4], coolant: ['Motor sıcaklığı', /hararet|motor\w* (sicaklig|isi)|su sicaklig/, 'derece', 'derecenin', 30, 130, 1, 105, 3],
    outside: ['Dış sıcaklık', /disari|dis sicaklig|dis isi|hava sicaklig/, 'derece', 'derecenin', -30, 50, -1, 3, 2], intake: ['Emme havası', /emme hava/, 'derece', 'derecenin', -20, 90, 1, 60, 3],
    fuel: ['Yakıt', /yakit|benzin|mazot|\bdepo/, '', 'seviyesinin', 1, 99, -1, 15, 4], volt: ['Akü voltajı', /\baku|voltaj/, 'volt', 'voltun', 9, 16, -1, 12, 0.3],
    rate: ['Anlık tüketim', /tuketim/, 'litre', 'litrenin', 1, 100, 1, 10, 1], run: ['Motorun çalışma süresi', /motor\w* calisma sure/, 'dakika', 'dakikanın', 1, 1000, 1, 120, 5], cat: ['Katalizör sıcaklığı', /katalizor/, 'derece', 'derecenin', 100, 1100, 1, 850, 30],
    throttle: ['Gaz kelebeği', /\bgaz (kelebe|pedal)|gaza/, '', 'seviyesinin', 1, 100, 1, 80, 5], load: ['Motor yükü', /motor\w* yuk/, '', 'seviyesinin', 1, 100, 1, 85, 5],
    rpm: ['Devir', /\bdevir|\bdevri/, 'devir', 'devrin', 400, 9000, 1, 3500, 200], speed: ['Hız', /\bhiz(im|i|imiz|imi)?\b/, 'kilometre', 'kilometrenin', 5, 250, 1, 110, 5]
  };
  const YUZDE = ['fuel', 'throttle', 'load'];
  // Aracın standart OBD2'den vermediği şeyler
  const YOK = [[/lastik|basinc/, 'Lastik basıncını araç standart OBD2\'den vermiyor.', 'Onun yerine belli aralıkla lastiğe bakmanı hatırlatabilirim, "her 1000 kilometrede bir lastik basıncını hatırlat" de.'], [/\bkapi|bagaj|kemer|\bfar\b|farlar|sinyal|silecek/, 'Bunu araç standart OBD2\'den vermiyor.', 'Onun yerine yola çıkınca hatırlatabilirim, "araca bağlanınca farları kontrol et de" gibi söyle.'], [/balata|fren/, 'Balatanın durumunu araç standart OBD2\'den vermiyor.', 'Onun yerine kilometreyle hatırlatabilirim, "her 1000 kilometrede bir balatayı hatırlat" de.'],
    [/yaklas|varinca|gelince|gidince|konum/, 'Yere göre çalışan kural kuramıyorum.', 'Onun yerine saate ya da kilometreye göre kurabilirim.'], [/yagmur|\bkar\b|buz|sis/, 'Havaya göre kural kuramıyorum, ama yoldayken buz, kar, sis ve fırtınada zaten kendim uyarırım.', '']];
  const KOSUL = /\S*(?:ınca|ince|unca|ünce|arsa|erse|ırsa|irse|ursa|ürse|dığında|diğinde|duğunda|düğünde|tığında|tiğinde|tuğunda|tüğünde|dığımda|diğimde|duğumda|düğümde|tığımda|tiğimde|tuğumda|tüğümde|arsam|ersem|ırsam|irsem)(?=\s|$)/i;
  const EYLEM = /olsun$|\bara$|gonder$|haber ver|\buyar|\bsoyle|hatirlat|bildir|diye|\bde$|\bac$|kis$|\bkaydet|\bcal$|goster|ozet|not et|not al|git$|kapat|baslat/;
  const sayiAy = s => s.replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2').replace(/(\d)[.,](\d)/g, '$1q$2');
  // "yüzü", "doksanı", "sekizde": sayı sözünün ekini ayır; sonra rakama çevir
  const duz = s => rakam(plain(sayiAy(s)).replace(/\byuzde\b/g, '').replace(/\b(yuz|bin|yirmi|otuz|kirk|elli|altmis|yetmis|seksen|doksan|iki|uc|dort|bes|alti|yedi|sekiz|dokuz)(yi|ye|nin|nun|i|u|e|a|in|un|te|ta|de|da)\b(?! ?(cik|dus|in|ol))/g, '$1').replace(/\bon(u|da)\b/g, 'on').replace(/\b(sifir)(i|in)?\b/g, '0').replace(/\s+/g, ' ').trim());
  const sayi = p => { const m = /(eksi )?(\d+)(?:q(\d+))?( bucuk)?/.exec(p); return m ? (m[1] ? -1 : 1) * (+m[2] + (m[3] ? +('0.' + m[3]) : 0) + (m[4] ? 0.5 : 0)) : null; };
  const yaz = n => String(Math.round(n * 10) / 10).replace('.', ',');
  const buyuk = s => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);

  function eylem(raw) {
    const t = raw.trim().replace(/^(bana|beni|sen|lütfen)\s+/i, '').replace(/\s+(lütfen|olur mu|tamam mı)$/i, ''), p = plain(t);
    let m;
    if (!p) return null;
    if (/^(sesli |bildirimle )?(haber ver|uyar|bildir|soyle|hatirlat|ses cikar)\w*( misin| sene)?$/.test(p)) return { k: 'uyar' };
    if (m = /^(.+?)\s+(?:de|diye\s+(?:uyar|söyle|hatırlat|haber ver|seslen|bildir))$/i.exec(t)) return { k: 'soz', t: buyuk(m[1].replace(/["“”]/g, '')) };
    if (/\bcam(i|lar|lari)?\b.*(ac|kapat)|klima\w* (ac|kapat|ayarla|\d)|kapi\w* (kilitle|ac|kapat)|motoru (durdur|kapat|calistir)|\bfar\w* (yak|ac|kapat)|(fren|gaz)\w* (yap|bas|kes)/.test(p)) return { hata: 'Cam, klima, kapı, far ve motora komut gönderemem, arabaya bunun için modül takılı değil.', oner: 'Onun yerine sana hatırlatabilirim.' };
    if (/\b(ara|ariver|mesaj|gonder|sms|sil|paylas|112)\w*\b/.test(p) && !/hatirlat/.test(p)) return { hata: 'Arama, mesaj ve silme işlerini kendiliğimden yapmam, sen söyleyince onayını alıp yaparım.', oner: 'Onun yerine sana hatırlatabilirim.' };
    if (/(yolculuk|yol|surus)\w* (ozet|bilgi)|ozet (ver|soyle|gec|cikar)|^ozet|ne kadar yol/.test(p)) return { k: 'ozet' };
    if (/(park yeri|konum|yeri)\w* (kaydet|yaz|hatirla)/.test(p)) return { k: 'komut', t: 'buraya park ettim' };
    if (m = /^(.+?)\s+hatırlat\w*$/i.exec(t)) return { k: 'soz', t: 'Hatırlatmamı istemiştin: ' + m[1] };
    if (/^(bunu )?(gecmise |deftere |listeye )?(kaydet|not et|not al|yaz|say|takip et)$/.test(p)) return { k: 'kayit' };
    if (/(soyle|oku|bildir)$|\bkac\b/.test(p)) { const v = Object.keys(VERI).find(k => VERI[k][1].test(p)); if (v) return { k: 'deger', v }; }
    if (/^(hava\w*( durumu\w*)? (soyle|nasil)|(aracin |arabanin )?durum\w* (soyle|nasil)|klima kac derece olsun|ariza\w* (bak|soyle|var mi))/.test(p)) return { k: 'komut', t: /hava/.test(p) ? 'hava nasıl' : /klima/.test(p) ? t : /ariza/.test(p) ? 'arabada arıza var mı' : 'aracın durumu nasıl' };
    if (/^(muzi\w*|sarki\w*|sonraki sarki\w*|ses\w*) (.*)?(ac|baslat|kapat|durdur|kis|gec|cal|yukselt)$|\b(cal)$|(git|yol tarifi (ac|baslat)|en yakin .+ (bul|goster))$/.test(p)) return { k: 'komut', t: t.replace(/^müziği\s+(başlat|aç)$/i, 'müzik aç').replace(/^müziği\s+(kapat|durdur)$/i, 'müziği durdur') };
    return null;
  }
  const eylemler = raw => { const L = raw.split(/\s+(?:ve|sonra da)\s+/i).slice(0, 4).map(eylem); return L.some(a => !a) ? null : L; };

  /** Sözden kural: {kural} ya da {hata, oner} ya da null (kural değil) */
  function kuralOku(text) {
    const raw = text.replace(/[.!?]+$/, '').replace(/^(hey asistan|kural (kur|ekle)|şöyle bir kural kur)[:,\s]+/i, '').trim(), q = plain(raw);
    if (/\b(nasil|neden|niye|nicin|mi|mu|ne yap\w*|alarm kur|uyandir)\b/.test(q) && !/kac derece olsun/.test(q)) return null;
    let m, T = null, rest = '';
    if (m = /^(?:(her gün|hafta içi|hafta sonu)\s+)?(?:(sabah|öğlen|akşam|gece)\s+)?(?:her gün\s+)?saat\s+(.+?)['’]?\s?(?:de|da|te|ta)\s+(.+)$/i.exec(raw)) {
      const t = duz(m[3].replace(/[:.]/g, ' ')).split(' '), h = +t[0], b = t[1] === 'bucuk' ? 30 : +(t[1] || 0);
      if (!(h >= 0 && h < 24 && b >= 0 && b < 60)) return { hata: 'Saati doğru anlayamadım.', oner: '"Saat 18\'de haber ver" gibi söyle.' };
      T = { k: 'saat', h: /akşam|gece|öğlen/i.test(m[2] || '') && h < 12 && !(/gece/i.test(m[2]) && h < 5) ? h + 12 : h, m: b, gun: /hafta içi/i.test(m[1] || '') ? 'ici' : /hafta sonu/i.test(m[1] || '') ? 'sonu' : 'her' }; rest = m[4];
    } else if (m = /^(?:her\s+)?(.*?)\s*(dakika|saat|kilometre|km)(?:de|da|te|ta)?\s+bir\s+(.+)$/i.exec(raw) || /^her\s+(.*?)\s*(dakika|saat|kilometre|km)(?:de|da|te|ta)?\s+(.+)$/i.exec(raw)) {
      const n = /yarım/i.test(m[1]) ? 0.5 : sayi(duz(m[1] || '')) || (m[1].trim() && !/^(her|bir)$/i.test(m[1].trim()) ? null : 1);
      if (n === null) return null;
      T = /k/i.test(m[2][0]) ? { k: 'km', n, tekrar: true } : { k: 'sure', ms: n * (/saat/i.test(m[2]) ? 60 : 1) * DK, tekrar: true }; rest = m[3];
    } else if (m = /^(.+?)\s*(dakika|saat|kilometre|km)\s+sonra\s+(.+)$/i.exec(raw)) {
      const n = /yarım/i.test(m[1]) ? 0.5 : sayi(duz(m[1])) || (/^bir$/i.test(m[1].trim()) ? 1 : null); if (n === null) return null;
      T = /k/i.test(m[2][0]) ? { k: 'km', n } : { k: 'sure', ms: n * (/saat/i.test(m[2]) ? 60 : 1) * DK }; rest = m[3];
    } else if ((m = KOSUL.exec(raw)) && !/^(deyince|diyince|dersem|dediğimde)$/i.test(m[0])) {
      const c = raw.slice(0, m.index + m[0].length), p = duz(c).replace(/^(eger|ne zaman|her) /, ''); rest = raw.slice(m.index + m[0].length).trim();
      if (!EYLEM.test(plain(rest))) return null;
      const v = Object.keys(VERI).find(k => VERI[k][1].test(p)) || (/\d.*(kilometre|km)\w*.*(gec|as|cik|hiz)/.test(p) ? 'speed' : null);
      if (v && !/yagi? (degis|bit)/.test(p)) {
        const D = VERI[v], n0 = sayi(p), n = n0 === null ? (/yuksel|artin|artar|azal|dus|bit|isin|cok|asiri/.test(p) ? D[7] : null) : v === 'run' && /saat/.test(p) ? n0 * 60 : n0;
        if (n === null) return { hata: `${D[0]} için bir sayı duymadım.`, oner: `"${D[0]} ${YUZDE.includes(v) ? 'yüzde ' : ''}${D[7]} ${D[6] > 0 ? 'olunca' : 'altına düşünce'} haber ver" gibi söyle.` };
        if (n < D[4] || n > D[5]) return { hata: `${D[0]} için ${yaz(n)} uygun bir değer değil.`, oner: `${D[4]} ile ${D[5]} arasında bir sayı söyle.` };
        const alt = /altin|dus|\binince|\binerse|azal|bit(ince|erse)|kalinca|kalirsa/.test(p), ust = /gec|\bas(inca|arsa|tig)|ustun|uzerin|cik|yuksel|art|isin/.test(p);
        T = { k: 'veri', v, n, yon: alt ? -1 : ust ? 1 : D[6] };
      } else if (/ariza|hata|motor (isig|lamba)/.test(p)) T = { k: 'ariza' };
      else if (/(arac|araba)\w* (baglan|bin)|motor\w* calis|yola cik|kontag\w* ac/.test(p)) T = { k: 'basla' };
      else if (/\bpark (ed|et)|motor\w* kapat|(aractan|arabadan) in|kontag\w* kapat|yolculu\w* bit/.test(p)) T = { k: 'bitir' };
      else { const y = YOK.find(r => r[0].test(p)); return y ? { hata: y[1], oner: y[2], zor: true } : /haber ver|uyar|hatirlat/.test(plain(rest)) ? { hata: 'Bu durumu takip edemiyorum.', oner: 'Hararet, devir, hız, akü, yakıt, arıza, saat, süre ya da kilometreye göre kurabilirim.', zor: true } : null; }
    } else return null;
    if ((T.k === 'sure' && (T.ms < DK || T.ms > 24 * 60 * DK)) || (T.k === 'km' && (T.n < 1 || T.n > 20000))) return { hata: 'Bu aralık uygun değil.', oner: 'Bir dakika ile yirmi dört saat ya da bir ile yirmi bin kilometre arasında söyle.' };
    const E = eylemler(rest);
    if (!E) return T.k === 'veri' || T.k === 'ariza' || EYLEM.test(plain(rest)) ? { hata: 'Ne yapmamı istediğini anlayamadım.', oner: 'Haber verebilir, istediğin sözü söyleyebilir, müzik açabilir, yol tarifi başlatabilir ya da geçmişe yazabilirim.', zor: true } : null;
    const bad = E.find(a => a.hata); if (bad) return bad;
    return { kural: { kosul: T, isler: E } };
  }

  function kosulYaz(T) {
    if (T.k === 'veri') { const D = VERI[T.v]; return `${D[0]} ${YUZDE.includes(T.v) ? 'yüzde ' : ''}${yaz(T.n)} ${D[3]} ${T.yon > 0 ? 'üstüne çıkınca' : 'altına düşünce'}`; }
    const sure = ms => ms % (60 * DK) === 0 ? `${ms / 60 / DK} saat` : ms === 30 * DK ? 'yarım saat' : `${yaz(ms / DK)} dakika`;
    return T.k === 'saat' ? `${T.gun === 'ici' ? 'Hafta içi' : T.gun === 'sonu' ? 'Hafta sonu' : 'Her gün'} saat ${String(T.h).padStart(2, '0')}:${String(T.m).padStart(2, '0')} olunca` : T.k === 'sure' ? (T.tekrar ? `Her ${sure(T.ms)} geçtikçe` : `${buyuk(sure(T.ms))} sonra`) : T.k === 'km' ? (T.tekrar ? `Her ${yaz(T.n)} kilometrede bir` : `${yaz(T.n)} kilometre sonra`) : T.k === 'ariza' ? 'Yeni bir arıza çıkınca' : T.k === 'basla' ? 'Araca bağlanınca' : 'Yolculuk bitince';
  }
  const isYaz = a => a.k === 'uyar' ? 'sana haber veririm' : a.k === 'soz' ? `"${a.t}" derim` : a.k === 'ozet' ? 'yolculuğun özetini söylerim' : a.k === 'kayit' ? 'geçmişe yazarım' : a.k === 'deger' ? `${VERI[a.v][0].toLocaleLowerCase('tr')} değerini söylerim` : a.t === 'buraya park ettim' ? 'park yerini yazarım' : `"${a.t}" demişsin gibi yaparım`;
  const kuralYaz = k => `${kosulYaz(k.kosul)} ${k.isler.map(isYaz).join(', ')}`;

  /* x: { get, set, oku(ad) -> canlı değer, yok(ad) -> araç vermiyor mu, still(), yap(kural, metin) } */
  class Kurallar {
    constructor(x, now) { this.x = x; this.now = now || Date.now; this.list = x.get('kurallar') || []; this.hal = {}; this.bekle = null; this.sonHiz = null; }
    save() { this.x.set('kurallar', this.list); }
    istenen() { return new Set(this.list.filter(k => !k.kapali).flatMap(k => [k.kosul.v, ...k.isler.map(a => a.v)]).filter(Boolean)); }
    peek(p, text) { if (this.bekle) return true; if (/(kurallar\w*|kurdugum \w+)( \w+)? ?(ne|neler|say|oku|goster|sil|var)|(bu|son) kurali? (sil|iptal|kapat)|son kurali/.test(p)) return true; const r = kuralOku(text); return !!r && (!!r.kural || !r.zor); }
    talk(p, text) {
      if (this.bekle) {
        const b = this.bekle; this.bekle = null;
        if (b.k === 'hepsi') { if (/^(evet|tamam|olur|sil)\b/.test(p)) { this.list = []; this.save(); return { say: 'Kuralların hepsini sildim.' }; } if (/\b(hayir|yok|iptal|vazgec\w*|istemiyorum)\b/.test(p)) return { say: 'Tamam, silmedim.' }; }
        else if (/\b(hayir|yok|iptal|vazgec\w*|istemiyorum|olmaz)\b/.test(p)) return { say: b.k === 'dene' ? 'Tamam, zamanı gelince yaparım.' : 'Tamam, kurmadım.' };
        else if (/^(evet|tamam|olur|kaydet|dogru|aynen|kur|dene|tabi\w*)\b/.test(p)) return b.k === 'dene' ? { say: 'Deniyorum.', dene: b.kural } : this.ekle(b.kural);
      }
      if (/(kurallar\w*|kurdugum \w+) ?(\w+ )?(hepsini |tumunu )?sil/.test(p)) { this.bekle = null; if (!this.list.length) return { say: 'Kurulu kural yok.' }; this.bekle = { k: 'hepsi' }; return { say: `${this.list.length === 1 ? 'Kuralını' : this.list.length + ' kuralın hepsini'} silmemi istiyor musun?`, listen: true }; }
      if (/(bu|son) kurali? (sil|iptal|kapat)/.test(p)) { const k = this.list.shift(); this.save(); return { say: k ? `Sildim: ${kuralYaz(k)}.` : 'Kurulu kural yok.' }; }
      if (/(kurallar\w*|kurdugum \w+)( \w+)? ?(ne|neler|say|oku|goster|var)/.test(p)) return { say: this.list.length ? `${this.list.length} kuralın var. ${this.list.slice(0, 5).map(kuralYaz).join('. ')}.` : 'Henüz kural kurmadın. "Hararet 100\'ü geçince haber ver" gibi söyle.' };
      const r = kuralOku(text); if (!r) return null;
      return this.oner(r);
    }
    oner(r) {
      if (r.hata) return { say: `${r.hata} ${r.oner}`.trim(), zor: r.zor };
      const k = r.kural, eksik = [k.kosul.v, ...k.isler.map(a => a.v)].find(v => v && this.x.yok(v));
      if (this.x.cihazsiz && this.x.cihazsiz() && (eksik || k.kosul.k === 'ariza')) return { say: 'Bu kural motorun bilgisini istiyor, onu da ancak OBD2 cihazı takılıyken görürüm. Cihazsızken hız, süre, saat ya da kilometreyle kural kurabilirim.' };
      if (eksik) return { say: `Bu araç ${VERI[eksik][0].toLocaleLowerCase('tr')} bilgisini OBD2'den vermiyor, o yüzden bu kuralı kuramam. ${eksik === 'fuel' ? 'Onun yerine depoyu doldurunca "400 kilometre sonra yakıt al de" dersen kilometreyle hatırlatırım.' : 'Motor sıcaklığı, hız, devir, akü, süre ya da kilometreyle kurabilirim.'}` };
      this.bekle = { k: 'onay', kural: k };
      return { say: `Anladığım şu: ${kuralYaz(k)}.${k.kosul.k === 'saat' || k.kosul.k === 'sure' ? ' Bu, uygulama açıkken çalışır.' : ''} Kurayım mı?`, listen: true };
    }
    ekle(k) {
      if (this.list.length >= 30) return { say: 'En çok otuz kural tutabiliyorum. Önce Menü\'den birini sil.' };
      const t = this.now(); k.id = Math.max(t, ...this.list.map(x => x.id + 1)); if (k.kosul.k === 'sure') k.son = t; if (k.kosul.k === 'km') k.km = 0;
      this.list.unshift(k); this.save();
      if (this.x.still() && k.kosul.k !== 'sure') { this.bekle = { k: 'dene', kural: k }; return { say: 'Kurdum. Nasıl olacağını görmek için şimdi bir kez deneyeyim mi?', listen: true }; }
      return { say: 'Kurdum. Menü\'deki Kendi kuralların sayfasından kapatabilir ya da silebilirsin.' };
    }
    sus() { this.bekle = null; }
    /** Kural çalışınca söylenecek söz */
    metin(k, v) { const T = k.kosul; if (T.k === 'veri') { const D = VERI[T.v], n = v === undefined ? T.n : v; return `${D[0]} ${YUZDE.includes(T.v) ? 'yüzde ' : ''}${yaz(['volt', 'rate'].includes(T.v) ? n : Math.round(n))}${D[2] ? ' ' + D[2] : ''}. Haber vermemi istemiştin.`; } return T.k === 'ariza' ? 'Yeni bir arıza çıktı.' : `${kosulYaz(T)} haber vermemi istemiştin.`; }
    deger(v) { const n = this.x.oku(v), D = VERI[v]; return n === undefined ? `${D[0]} bilgisi şu an gelmiyor.` : `${D[0]} ${YUZDE.includes(v) ? 'yüzde ' : ''}${yaz(['volt', 'rate'].includes(v) ? n : Math.round(n))}${D[2] ? ' ' + D[2] : ''}.`; }
    calis(k, v) { const t = this.now(); if (k.isler.some(a => a.k === 'kayit')) k.kayit = [{ t, v: v === undefined ? null : Math.round(v * 10) / 10 }, ...(k.kayit || [])].slice(0, 50); k.say = (k.say || 0) + 1; k.sonT = t; this.save(); this.x.yap(k, this.metin(k, v)); }
    /** Canlı veri geldikçe */
    tick() {
      const t = this.now(), hiz = this.x.oku('speed'), ms = this.sonHiz === null ? 0 : t - this.sonHiz, km = hiz !== undefined && ms > 0 && ms < 10000 ? hiz * ms / 3600000 : 0; this.sonHiz = t;
      for (const k of [...this.list]) {
        if (k.kapali) continue; const T = k.kosul;
        if (T.k === 'km' && km) { k.km = (k.km || 0) + km; if (k.km >= T.n) { k.km -= T.n; if (!T.tekrar) this.cikar(k); this.calis(k); } }
        if (T.k !== 'veri') continue;
        const v = this.x.oku(T.v); if (v === undefined) continue;
        const h = this.hal[k.id] = this.hal[k.id] || { kurulu: !(T.yon < 0 && /speed|rpm/.test(T.v)), since: 0, son: 0 };
        const oldu = T.yon > 0 ? v >= T.n : v <= T.n, geri = T.yon > 0 ? v < T.n - VERI[T.v][8] : v > T.n + VERI[T.v][8];
        if (geri) { h.kurulu = true; h.since = 0; } if (!oldu) { h.since = 0; continue; }
        if (!h.kurulu) continue; if (!h.since) h.since = t;
        // Anlık sıçramaya ve aynı kuralın art arda konuşmasına karşı
        if (t - h.since >= (/speed|rpm/.test(T.v) ? 1500 : 4000) && t - h.son > (T.v === 'speed' ? 1 : 5) * DK) { h.kurulu = false; h.son = t; this.calis(k, v); }
      }
      if (t - (this.kayitT || 0) > 30000) { this.kayitT = t; if (this.list.some(k => k.kosul.k === 'km')) this.save(); }
    }
    /** Saat ve süre kuralları; dakikada birkaç kez çağrılır */
    saat() {
      const t = this.now(), d = new Date(t), gun = d.toDateString(), sonu = d.getDay() === 0 || d.getDay() === 6;
      for (const k of [...this.list]) {
        if (k.kapali) continue; const T = k.kosul;
        if (T.k === 'sure' && t - (k.son || t) >= T.ms) { const gec = t - k.son > T.ms * 1.5 + 10 * DK; k.son = t; if (!T.tekrar) this.cikar(k); if (T.tekrar && gec) this.save(); else this.calis(k); }
        if (T.k === 'saat' && k.gun !== gun && (T.gun === 'her' || (T.gun === 'sonu') === sonu)) { const f = d.getHours() * 60 + d.getMinutes() - T.h * 60 - T.m; if (f >= 0 && f < 10) { k.gun = gun; this.calis(k); } }
      }
    }
    olay(tur) { this.list.filter(k => !k.kapali && k.kosul.k === tur).forEach(k => this.calis(k)); }
    cikar(k) { this.list = this.list.filter(x => x !== k); this.save(); }
  }
  Object.assign(g, { Kurallar, kuralOku, kuralYaz });
})(typeof window !== 'undefined' ? window : globalThis);
