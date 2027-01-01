// Her özellik için yönlendirme: nasıl kullanılır, şu an neden çalışmaz, düzeltmek için ne açılmalı.
// Sesle ("bunu nasıl yapacağım", "neden olmadı") ve Menü'deki "Nasıl yapılır" sayfasından aynı bilgi kullanılır.
(function (g) {
  const plain = g.plainTr;
  const HOW = /\bnasil (yap|kullan|ac|calis|kur\b|kurul|kurar|kuracag|bagla|oku|yaz|ayarla|degis|kayde|sil|ol|sor|eklen|ekle|gonder|cevap|baslat|konus)\w*|\bbunu nasil|nasil yapilir|\b(ogret|yol goster|yonlendir|anlatir misin nasil)\w*|ne demem (lazim|gerek)|ne diyecegim/;
  const WHY = /\b(calismiyor|olmuyor|olmadi|acilmiyor|acilmadi|yapamadim|yapamiyorum|bulamadim|duymuyor|uyanmiyor|okumuyor|baglanmiyor|baglanamadim|inmiyor)\b|neden (olm|calism|acilm|duym|oku|bagl|yapm)|izin (vermiyor|nasil|nerede|yok)/;
  const LIST = /(neler|ne) (yapabil|yapiyorsun|yaparsin|bilirsin)|komutlar\b|(neler|ne) (diyebilirim|sorabilirim|soyleyebilirim)|^(yardim|yardim et|yardim eder misin)$|ozelliklerin/;

  /* Konu: id, ad, tanıma sözü, nasıl (sesle söylenir), örnek sözler, eksik(): null ya da {neden, dugme, yap} */
  // s: uygulamanın durumu ve açabildiği pencereler (app.js verir). Bilinmeyen izin eksik sayılmaz.
  function konular(s) {
    const izin = (k, neden) => s.perm(k) === false ? { neden, dugme: 'İzin ver', soz: 'İzni şimdi isteyeyim mi?', yap: () => s.ask(k), son: 'Ekranda izin sorusu çıkınca izin ver de. Soru çıkmaz da ayarlar açılırsa İzinler bölümüne gir ve oradan aç. Sonra tekrar iste.' } : null;
    const pencere = (neden, dugme, yap, son) => ({ neden, dugme, soz: 'Ayarını şimdi açayım mı?', yap, son });
    const L = [
      { id: 'obd', ad: 'OBD2 cihazını bağlama', re: /\bobd|(cihaz|arac|araba)\w* (nasil )?(bagla\w*|tani\w*)|baglan(mi|ama)\w*/, nasil: 'Cihazı direksiyonun altındaki girişe tak ve kontağı aç. Sonra ekranın üstündeki OBD2 kutusuna dokun, listeden cihazını seç. Bir kez seçince sonra kendim bağlanırım.', ornek: [],
        eksik: () => s.connected() ? null : izin('bt', 'Cihazı bulmam için yakındaki cihazlar iznini vermen gerekiyor.') || pencere('Şu an OBD2 cihazına bağlı değilim.', 'Cihazı bağla', s.sheet, 'Listeden OBD2 cihazını seç. Listede yoksa cihazın ışığı yanıyor mu, kontak açık mı bak ve yeniden ara.') },
      { id: 'hey', ad: 'Dokunmadan konuşma', yok: !s.can.wake, re: /hey asistan|dokunmadan|\b(uyan|duymuyor)\w*|ismini soyle/, nasil: s.can.onego ? 'Bunu bir kez açman yeter. Sonra "Hey asistan" deyip beklemeden devam et, örneğin "Hey asistan, hararet kaç". Duymuyorsa aynı pencereden daha kolay uyanmasını seç.' : 'Bunu bir kez açman yeter. Sonra "Hey asistan" de, ben "Buyur" deyince sorunu sor.', ornek: [],
        eksik: () => izin('mic', 'Seni duymam için mikrofon izni gerekiyor.') || (s.wake() === 'on' ? null : pencere(s.wake() === 'bad' ? 'Seslenmeyi dinleme açılamadı.' : 'Seslenmeyi dinleme şu an kapalı.', 'Dokunmadan konuşmayı aç', s.hands, 'Açılan pencerede kutuyu işaretle, hazır olunca seslenebilirsin.')) },
      { id: 'ariza', ad: 'Arızaya baktırma', re: /\bariza\w* (nasil )?(bak|oku|sor|gor|goster|ogren)\w*/, nasil: 'Araca bağlıyken "arabada arıza var mı" de. Ardından "neden olur", "belirtisi ne" ya da "yola devam edebilir miyim" diye sorabilirsin.', ornek: ['Arabada arıza var mı'], once: 'obd' },
      { id: 'mesaj', ad: 'Mesaj okuma ve yazma', re: /\bmesaj|whats ?app|\bsms/, nasil: (s.can.read ? 'Mesaj gelince sana haber veririm, evet dersen okurum. Cevap yazdırmak istersen söylersin, ben sana okurum, onay vermeden göndermem. ' : 'Gelen mesajları bu sürüm okuyamıyor. ') + 'Yeni mesaj için "Ayşe\'ye mesaj yaz" de, metni hazırlarım, gönder tuşuna sen basarsın.', ornek: s.can.read ? ['Son mesajı oku'] : [],
        eksik: () => s.can.read && s.msg() !== 'on' ? pencere(s.msg() === 'off' ? 'Mesajları okumak şu an kapalı.' : s.can.setup ? 'Mesajların bana ulaşması için bir kezlik kurulum eksik.' : 'Mesajları okumam için telefonda bir izin eksik.', 'Mesaj okumayı ayarla', s.msgs, s.can.setup ? 'Açılan pencerede kutuyu işaretle, sonra kurulum adımlarını sırayla yap. Bunu araç dururken yap.' : 'Açılan pencerede kutuyu işaretle, sonra İzin ver\'e bas ve listeden Araç Asistanı\'nı aç.') : izin('contacts', 'Kime yazacağını bulmam için rehber izni gerekiyor.') },
      { id: 'arama', ad: 'Telefonu sesle yönetme', yok: !s.can.calls, re: /\b(arama|cagri|telefon)\w* (nasil |sesle )?(nasil )?(ac|cevap|yonet|kapat|ara|calis|et)\w*|birini (nasil )?ara\w*|gelen arama/, nasil: 'Telefon çalınca arayanı söylerim, "aç" ya da "meşgule at" demen yeter. Birini aramak için "annemi ara" de, onayını alınca ararım.', ornek: [],
        eksik: () => s.calls() ? null : pencere('Aramaları sesle yönetme kapalı.', 'Aramaları ayarla', s.callBox, 'Açılan pencerede kutuyu işaretle ve telefonun sorduğu izinleri ver.') },
      { id: 'yer', ad: 'Yol tarifi ve yakındaki yerler', re: /yol tarifi|navigasyon|harita|en yakin|benzinlik/, nasil: '"Eve git", "Kadıköy\'e git" ya da "en yakın benzinlik" de, haritada yolu açarım. Ev için haritada ev adresin kayıtlı olmalı.', ornek: ['En yakın benzinlik'] },
      { id: 'park', ad: 'Park yerini hatırlama', re: /\bpark\b|park yer|arabami bul|konumumu/, nasil: 'Park edince "buraya park ettim" de. Dönünce "arabamı bul" dersen yürüyüş yolunu açarım.', ornek: ['Buraya park ettim'],
        eksik: () => izin('location', 'Park yerini yazmam için konum izni gerekiyor.') || (s.perm('gps') === false ? { neden: 'Telefonun konumu kapalı.', dugme: 'Konumu aç', soz: 'Konum ayarını açayım mı?', yap: () => s.ask('gps'), son: 'Açılan sayfada konumu aç, sonra geri gelip tekrar iste.' } : null) },
      { id: 'hava', ad: 'Hava durumu ve klima önerisi', re: /hava (durum|uyari)|klima oneri/, nasil: '"Hava nasıl" ya da "klima kaç derece olsun" de. Yoldayken buz, kar ve siste kendim uyarırım.', ornek: ['Hava nasıl', 'Klima kaç derece olsun'], eksik: () => izin('location', 'Bulunduğun yerin havasına bakmam için konum izni gerekiyor.') },
      { id: 'muzik', ad: 'Müzik', re: /\bmuzi|sarki/, nasil: '"Müzik aç", "sonraki şarkı", "sesi kıs" ya da sevdiğin şarkının adını söyleyip "çal" de. Telefonda bir müzik uygulaması kurulu olmalı.', ornek: ['Müzik aç'] },
      { id: 'yakit', ad: 'Yakıt gideri', re: /yakit gider|benzin (gider|masraf|kayd)|yakit (kayd|masraf)/, nasil: 'Yakıt alınca "beş yüz liralık benzin aldım" de. Sonra "bu ay benzine ne kadar verdim" diye sorabilirsin.', ornek: ['Bu ay benzine ne kadar para verdim'] },
      { id: 'bakim', ad: 'Bakım hatırlatma', re: /bakim (takvim|hatirlat|tarih|kayd)|hatirlatma|(muayene|sigorta)\w* (nasil )?(kaydet|yaz|ekle)/, nasil: '"Yağı değiştirdim" ya da "muayenem 15 Mart\'ta bitiyor" de, yazarım ve yaklaşınca haber veririm. Aracın kilometresini de söylersen kilometreye göre de hatırlatırım.', ornek: [] },
      { id: 'kaza', ad: 'Kaza ve yolda kalma', re: /kaza (aninda|olursa|durum)|yolda kalirsam/, nasil: '"Kaza yaptım" ya da "yolda kaldım" de, ne yapacağını sırayla anlatırım. Yüz on iki için de numarayı ekrana getiririm.', ornek: [] },
      { id: 'kural', ad: 'Kendi kuralını kurma', re: /\bkural|kendi ozelli/, nasil: '"Hararet 100\'ü geçince haber ver" ya da "her 2 saatte bir mola ver de" gibi söyle. Sana geri okurum, evet dersen kurarım. Hepsini Menü\'deki Kendi kuralların sayfasında görürsün.', ornek: [] },
      { id: 'teshis', ad: 'Arızanın nedenini adım adım arama', re: /teshis|adim adim/, nasil: 'Araç dururken "adım adım bakalım" de. Arızanın nedenlerini kolay olandan başlayarak sorarım, sen "buldum" ya da "devam" dersin.', ornek: ['Adım adım bakalım'], once: 'obd' },
      { id: 'masraf', ad: 'Masraf tutma', re: /masraf/, nasil: '"Otoparka 150 lira verdim" ya da "2500 liraya balata taktırdım" de, yazarım. "Bu ay ne kadar masraf ettim" diye sorunca toplamını söylerim.', ornek: ['Masraf özeti'] },
      { id: 'paket', ad: 'Paketler ve satın alma', re: /\bpaket|satin al|abonelik/, nasil: '"Paketler neler" de, fiyatlarını söylerim. "Bunu satın al" dersen fiyatı tekrar söyler, onayı ekranda ve araç dururken alırım.', ornek: ['Paketler neler'] },
      { id: 'usta', ad: 'Usta ve otopark bulma', re: /tamirci|\busta|otopark/, nasil: '"Tamirci bul" de, arabandaki arızaya göre hangi ustanın bakacağını söyler ve haritada yakındakileri açarım. "Ustaya gönder" dersen arıza özetini hazırlarım. Park için "park yeri bul" de.', ornek: ['Park yeri bul'] },
      { id: 'ses', ad: 'Asistanın sesini değiştirme', yok: !s.can.voice, re: /(asistan|senin)\w* ses|sesini (nasil )?degis|kadin sesi|erkek sesi|(hizli|yavas) konus/, nasil: '"Erkek sesi istiyorum" ya da "kadın sesi istiyorum" de. Konuşma hızını ve ses yüksekliğini Menü\'deki Asistanın sesi bölümünden ayarlarsın.', ornek: [] },
      { id: 'kendi', ad: 'Arabaya binince kendiliğinden açılma', yok: !s.can.car, re: /kendi(liginden| kendine) ac|otomatik ac|arabaya binince/, nasil: 'Üstteki Araba sesi kutusuna dokun, listeden arabanın Bluetooth adını seç ve çıkan izni ver. Sonra her binişte kendim açılırım.', ornek: [],
        eksik: () => s.car() ? null : pencere('Araban seçilmemiş ya da açılma izni eksik.', 'Arabanı tanıt', s.carBox, 'Listeden arabanın Bluetooth adını seç, sonra altta çıkan düğmeyle izni ver.') },
      { id: 'sohbet', ad: 'Her konuda sohbet', yok: !s.can.key, re: /sohbet|her (konu|sey|soru)|google anahtar|yapay zeka/, nasil: 'Sohbet açıkken aklına geleni sor, aracının verisini bilerek cevap veririm.', ornek: [], eksik: () => s.key() ? null : pencere('Her konuda sohbet henüz açılmamış. Açmak ücretsiz.', 'Sohbeti aç', s.aiBox, 'Açılan sayfadaki adımları araç dururken yap, bir kez yetiyor.') },
      { id: 'rapor', ad: 'Kontrol listesi ve araç raporu', yok: !s.can.act, re: /\brapor|kontrol liste/, nasil: 'Menü\'deki Kontrol listesi neleri sırayla deneyeceğini gösterir. Araç raporuna girip aracını yaz ve paylaş\'a bas. Raporda konuşmaların ve konumun yer almaz.', ornek: [] }
    ];
    return L.filter(x => !x.yok);
  }

  class Yardim {
    constructor(s) { this.s = s; this.last = null; this.pick = false; }
    get list() { return konular(this.s); }
    get(id) { return this.list.find(x => x.id === id); }
    /** Bu konu için eksik olan ilk şey: {neden, dugme, soz, yap, son} ya da null */
    eksik(id) { const k = this.get(id); return !k ? null : (k.eksik && k.eksik()) || (k.once && this.eksik(k.once)) || null; }
    find(p) { return this.list.find(x => x.re.test(p)); }
    peek(p) { return !!this.match(p); }
    match(p) {
      if (LIST.test(p) && !HOW.test(p)) return { list: true };
      if (this.pick) { const k = this.find(p); if (k && p.split(' ').length <= 5) return { k }; }
      const k = this.find(p), how = HOW.test(p), why = WHY.test(p);
      if (k && (how || why)) return { k, why: why && !how };
      // "Bunu nasıl yapacağım", "neden olmadı": son konuşulan özellik
      if (!k && p.split(' ').length <= 5 && /\b(bunu|bu|neden|niye|nasil|izin)\b|^(olmadi|calismadi|calismiyor|olmuyor)$/.test(p) && (why || /bunu nasil|bu nasil/.test(p)) && this.last) return { k: this.get(this.last), why };
      return null;
    }
    /** Özellik kullanılınca çağrılır ki "bunu nasıl yapacağım" neye ait bilinsin. */
    note(p) { const k = this.find(p); if (k) this.last = k.id; }
    /** Sonuç: {say, fix?} */
    talk(p) {
      const m = this.match(p); this.pick = false;
      if (!m || (!m.list && !m.k)) { this.note(p); return null; }
      if (m.list) { this.pick = true; return { say: 'Araç arızalarını anlatırım, müzik açarım, yol tarif ederim, telefonuna ve mesajlarına yardım ederim, bakımını ve yakıtını takip ederim, kazada adım adım yanında olurum. Hangisini anlatayım? Hepsi Menü\'deki Nasıl yapılır\'da da yazıyor.', listen: true }; }
      return this.anlat(m.k, m.why);
    }
    anlat(k, why) {
      this.last = k.id;
      const e = this.eksik(k.id);
      if (!e) return { say: why ? `Ayarlarda bir eksik görmüyorum. Şöyle dene: ${k.nasil}` : k.nasil };
      return { say: `${why ? '' : k.nasil + ' '}${why ? '' : 'Ama önce: '}${e.neden} ${e.soz}`, fix: e };
    }
    /** Bir iş eksik yüzünden olmadıysa söylenecek söz; eksik bilinmiyorsa null. */
    engel(id) { const e = this.eksik(id); if (!e) return null; this.last = id; return { say: `${e.neden} ${e.soz}`, fix: e }; }
  }
  Object.assign(g, { Yardim });
})(typeof window !== 'undefined' ? window : globalThis);
