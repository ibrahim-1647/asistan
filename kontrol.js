// Arabada sırayla yapılacak kontroller. Sonuçlar telefonda kalır, araç raporuna eklenir.
(function (g) {
  const DUR = 'Araç dururken', YOL = 'Yolculukta';
  // yok: bu telefonda ya da sürümde olmayan özellik listede görünmez.
  const LISTE = s => [
    ['bagla', DUR, 'OBD2 cihazı bağlanıyor mu?', 'Cihazı tak, kontağı aç, üstteki OBD2 kutusundan cihazını seç.', s.cihazsiz],
    ['isik', DUR, 'İkaz ışığını anlatıyor mu?', 'Arızalar sayfasında bir ışığa dokun, sonra "yola devam edebilir miyim" de. Işığı ve ne yapacağını anlatmalı.', !s.cihazsiz],
    ['veri', DUR, 'Değerler göstergeyle aynı mı?', 'Motoru çalıştır. Devir ve motor sıcaklığını arabanın göstergesiyle karşılaştır.', s.cihazsiz],
    ['ariza', DUR, 'Arızayı doğru söylüyor mu?', '"Arabada arıza var mı" de. Arıza lambası yanıyorsa bir arıza söylemeli, yanmıyorsa yok demeli.', s.cihazsiz],
    ['ses', DUR, 'Ses güzel ve eksiksiz geliyor mu?', 'Telefonu arabanın Bluetooth\'una bağla ve bir soru sor. Ses hoparlörden gelmeli, ilk kelime duyulmalı.'],
    ['hey', DUR, '"Hey asistan" duyuyor mu?', s.onego ? 'Telefona dokunmadan "Hey asistan, hararet kaç" de.' : 'Telefona dokunmadan "Hey asistan" de, "Buyur" deyince "hararet kaç" diye sor.', !s.wake],
    ['kural', DUR, 'Kendi kuralın çalışıyor mu?', '"Devir 2000\'i geçince haber ver" de, sorunca evet de. Vites boştayken gaza hafifçe bas, haber vermeli.', s.cihazsiz],
    ['secenek', DUR, 'Yapamadığında yol gösteriyor mu?', '"Camı aç" de. Cam kartı takılı değilse nedenini ve seçenekleri söylemeli.', s.kart],
    ['kart', DUR, 'Cam ve klima kartı çalışıyor mu?', 'Camın önünde kimse yokken "sol ön camı aç" de, sonra "dur" de. Ardından "klimayı aç" de.', !s.kart],
    ['usta', DUR, 'Harita açılıyor mu?', '"Tamirci bul" de, sonra "park yeri bul" de. Haritada yakındaki yerler çıkmalı.'],
    ['arama', DUR, 'Aramayı sesle yönetiyor mu?', 'Birinden seni aramasını iste. Bir kez "meşgule at", bir kez "aç" de.', !s.calls],
    ['mesaj', DUR, 'Mesajı okuyup cevap yazıyor mu?', 'Birinden mesaj iste. Okumasını söyle, cevap yazdır, sana okuyunca "gönder" de.', !s.read],
    ['hiz', YOL, 'Hız doğru mu?', 'Yanındaki kişi uygulamadaki hızı göstergeyle karşılaştırsın. Birkaç kilometre fark normaldir.'],
    ['yol', YOL, 'Yolculuğu kaydediyor mu?', 'Birkaç kilometre sür. İnince Menü\'deki Yolculuklar sayfasında kilometre ve süre görünmeli.', !s.cihazsiz],
    ['gurultu', YOL, 'Yol gürültüsünde seni anlıyor mu?', 'Telefona bakmadan "Hey asistan" diye seslen ve bir soru sor. Bir de müzik çalarken dene.', !s.wake],
    ['tekrar', YOL, 'Yeniden bağlanıyor mu?', 'Park et, kontağı kapat. Beş dakika sonra yeniden çalıştır. Uygulama cihaza kendisi bağlanmalı.', s.cihazsiz],
    ['acilis', YOL, 'Arabaya binince kendisi açılıyor mu?', 'Uygulamayı kapat, arabadan in. Yeniden binince telefon arabaya bağlanmalı ve uygulama açılmalı.', !s.car],
    ['ekran', YOL, 'Araç ekranında görünüyor mu?', 'Arabanda Android Auto varsa müzik uygulamaları arasında Araç Asistanı\'nı ara.', !s.car]
  ].filter(x => !x[4]).map(([id, yer, ad, nasil]) => ({ id, yer, ad, nasil }));

  class Kontrol {
    constructor(depo, can) { this.depo = depo; this.can = can; }
    get liste() { return LISTE(this.can()); }
    get d() { return this.depo.get('kontrol') || {}; }
    isaret(id, v) { const d = { ...this.d }; if (d[id] === v) delete d[id]; else d[id] = v; this.depo.set('kontrol', d); }
    sil() { this.depo.set('kontrol', null); }
    get sayi() { const d = this.d; return this.liste.filter(x => d[x.id]).length; }
    get sira() { const d = this.d; return this.liste.find(x => !d[x.id]) || null; }
    rapor() {
      const d = this.d, L = this.liste; if (!this.sayi) return '';
      const s = v => L.filter(x => d[x.id] === v).map(x => '- ' + x.ad), a = s('oldu'), b = s('olmadi'), c = L.filter(x => !d[x.id]).length;
      return ['KONTROL LİSTESİ', b.length ? 'Olmadı:' : 'Olmayan yok.', ...b, ...(a.length ? ['Oldu:', ...a] : []), ...(c ? [`Denenmedi: ${c}`] : [])].join('\n');
    }
  }
  g.Kontrol = Kontrol;
})(typeof window !== 'undefined' ? window : globalThis);
