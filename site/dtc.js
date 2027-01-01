// Arıza kodu sözlüğü: kod -> [önem, ne demek, ne yapmalı]
// önem: 1 = acele yok, 2 = yakında servise, 3 = hemen dur
(function (g) {
  const D = {
    P0010: [2, 'eksantrik zamanlama valfi elektrik arızası', 'Motor yağı seviyesini kontrol et, eksantrik valfine baktır.'],
    P0011: [2, 'eksantrik zamanlaması fazla ileride', 'Önce motor yağını kontrol ettir, eski yağ bu arızayı sık çıkarır.'],
    P0014: [2, 'egzoz eksantriği zamanlaması fazla ileride', 'Motor yağını ve eksantrik valfini kontrol ettir.'],
    P0016: [2, 'krank ve eksantrik mili uyumsuz', 'Triger zinciri veya kayışı atlamış olabilir. Aracı zorlamadan servise götür.'],
    P0030: [1, 'oksijen sensörü ısıtıcı devresi arızası', 'Oksijen sensörünü kontrol ettir.'],
    P0068: [2, 'gaz kelebeği ile hava akışı uyumsuz', 'Hava kaçağı ve gaz kelebeği kontrolü yaptır.'],
    P0087: [2, 'yakıt basıncı düşük', 'Yakıt filtresi ve yakıt pompasını kontrol ettir.'],
    P0088: [2, 'yakıt basıncı yüksek', 'Yakıt basınç regülatörünü kontrol ettir.'],
    P0100: [1, 'hava akış sensörü devre arızası', 'Hava akış sensörünü ve soketini kontrol ettir.'],
    P0101: [1, 'hava akış sensörü yanlış ölçüyor', 'Hava filtresini kontrol et, hava akış sensörünü temizlet.'],
    P0102: [1, 'hava akış sensörü sinyali düşük', 'Hava akış sensörünü ve kablosunu kontrol ettir.'],
    P0103: [1, 'hava akış sensörü sinyali yüksek', 'Hava akış sensörünü ve kablosunu kontrol ettir.'],
    P0106: [1, 'emme manifoldu basınç sensörü yanlış ölçüyor', 'Basınç sensörü ve vakum hortumlarını kontrol ettir.'],
    P0110: [1, 'emme havası sıcaklık sensörü arızası', 'Sensörü ve soketini kontrol ettir.'],
    P0113: [1, 'emme havası sıcaklık sensörü sinyali yüksek', 'Sensör soketi çıkmış olabilir, kontrol ettir.'],
    P0115: [2, 'motor sıcaklık sensörü arızası', 'Hararet göstergesine güvenme, sensörü değiştirt.'],
    P0116: [2, 'motor sıcaklık sensörü yanlış ölçüyor', 'Antifriz seviyesini, termostatı ve sensörü kontrol ettir.'],
    P0117: [2, 'motor sıcaklık sensörü sinyali düşük', 'Sıcaklık sensörünü kontrol ettir.'],
    P0118: [2, 'motor sıcaklık sensörü sinyali yüksek', 'Sıcaklık sensörünü ve soketini kontrol ettir.'],
    P0120: [2, 'gaz kelebeği konum sensörü arızası', 'Gaz tepkisi bozulabilir. Gaz kelebeğini kontrol ettir.'],
    P0121: [2, 'gaz kelebeği konum sensörü yanlış ölçüyor', 'Gaz kelebeğini temizlet ve kontrol ettir.'],
    P0122: [2, 'gaz kelebeği konum sensörünün sinyali düşük', 'Gaz tepkisi bozulabilir. Önce sensörün soketini ve kablosunu kontrol ettir.'],
    P0123: [2, 'gaz kelebeği konum sensörünün sinyali yüksek', 'Gaz tepkisi bozulabilir. Önce sensörün soketini ve kablosunu kontrol ettir.'],
    P0220: [2, 'gaz pedalı veya gaz kelebeğinin ikinci konum sensöründe devre arızası', 'Motor gücü birden düşebilir, sollamada dikkatli ol. Parça değiştirmeden önce soketi, kabloyu ve sensörü ölçtür.'],
    P0221: [2, 'gaz pedalı veya gaz kelebeğinin ikinci konum sensörü beklenen aralığın dışında ölçüyor', 'Motor gücü birden düşebilir, sollamada dikkatli ol. Parça değiştirmeden önce soketi ve kabloyu kontrol ettir, sensörü ölçtür, gaz kelebeğine baktır.'],
    P0222: [2, 'gaz pedalı veya gaz kelebeğinin ikinci konum sensöründe sinyal düşük', 'Motor gücü birden düşebilir, sollamada dikkatli ol. Önce soketi ve kabloyu kontrol ettir.'],
    P0223: [2, 'gaz pedalı veya gaz kelebeğinin ikinci konum sensöründe sinyal yüksek', 'Motor gücü birden düşebilir, sollamada dikkatli ol. Önce soketi ve kabloyu kontrol ettir.'],
    P0125: [1, 'motor yeterince ısınmıyor', 'Termostatı kontrol ettir.'],
    P0128: [1, 'motor çalışma sıcaklığına ulaşamıyor', 'Termostat büyük ihtimalle açık kalmış. Antifriz seviyesine de baktır.'],
    P0130: [1, 'oksijen sensörü devre arızası', 'Ön oksijen sensörünü kontrol ettir.'],
    P0131: [1, 'oksijen sensörü sinyali düşük', 'Ön oksijen sensörünü ve egzoz kaçağını kontrol ettir.'],
    P0132: [1, 'oksijen sensörü sinyali yüksek', 'Ön oksijen sensörünü kontrol ettir.'],
    P0133: [1, 'oksijen sensörü yavaş tepki veriyor', 'Sensör yaşlanmış olabilir, yakıt tüketimini artırır. Kontrol ettir.'],
    P0135: [1, 'oksijen sensörü ısıtıcısı arızası', 'Ön oksijen sensörünü kontrol ettir.'],
    P0136: [1, 'arka oksijen sensörü devre arızası', 'Arka oksijen sensörünü kontrol ettir.'],
    P0138: [1, 'arka oksijen sensörü sinyali yüksek', 'Arka oksijen sensörünü kontrol ettir.'],
    P0141: [1, 'arka oksijen sensörü ısıtıcısı arızası', 'Arka oksijen sensörünü kontrol ettir.'],
    P0170: [2, 'yakıt karışımı ayarı bozuk', 'Hava kaçağı ve yakıt sistemini kontrol ettir.'],
    P0171: [2, 'motor fazla hava, az yakıt alıyor', 'Hava kaçağı, hava akış sensörü ve yakıt filtresini kontrol ettir.'],
    P0172: [2, 'motor fazla yakıt yakıyor', 'Hava filtresi, enjektör ve oksijen sensörünü kontrol ettir.'],
    P0174: [2, 'ikinci silindir sırası fazla hava alıyor', 'Hava kaçağını kontrol ettir.'],
    P0175: [2, 'ikinci silindir sırası fazla yakıt yakıyor', 'Enjektörleri ve sensörleri kontrol ettir.'],
    P0190: [2, 'yakıt basınç sensörü arızası', 'Yakıt basınç sensörünü kontrol ettir.'],
    P0200: [2, 'enjektör devre arızası', 'Enjektörleri ve kablolarını kontrol ettir.'],
    P0217: [3, 'motor aşırı ısınmış', 'Güvenli bir yerde dur ve motoru kapat. Radyatör kapağını sıcakken açma, çekici çağır.'],
    P0219: [2, 'motor devri sınırı aşmış', 'Devri zorlamadan kullan, tekrarlarsa servise göster.'],
    P0230: [2, 'yakıt pompası devre arızası', 'Araç yolda kalabilir. Yakıt pompası ve rölesini kontrol ettir.'],
    P0234: [2, 'turbo basıncı fazla yüksek', 'Gaza yüklenme, turbo ve basınç valfini kontrol ettir.'],
    P0299: [2, 'turbo basıncı düşük', 'Turbo hortumlarında kaçak olabilir. Turboyu kontrol ettir.'],
    P0325: [2, 'vuruntu sensörü arızası', 'Vuruntu sensörünü kontrol ettir, kaliteli yakıt kullan.'],
    P0335: [2, 'krank mili sensörü arızası', 'Motor aniden durabilir veya çalışmayabilir. Sensörü en kısa sürede değiştirt.'],
    P0336: [2, 'krank mili sensörü sinyali bozuk', 'Motor aniden durabilir. Sensörü kontrol ettir.'],
    P0340: [2, 'eksantrik mili sensörü arızası', 'Zor çalışma yapabilir. Sensörü kontrol ettir.'],
    P0341: [2, 'eksantrik mili sensörü sinyali bozuk', 'Sensörü ve triger ayarını kontrol ettir.'],
    P0351: [2, 'birinci ateşleme bobini arızası', 'Birinci silindirin bobinini kontrol ettir.'],
    P0352: [2, 'ikinci ateşleme bobini arızası', 'İkinci silindirin bobinini kontrol ettir.'],
    P0353: [2, 'üçüncü ateşleme bobini arızası', 'Üçüncü silindirin bobinini kontrol ettir.'],
    P0354: [2, 'dördüncü ateşleme bobini arızası', 'Dördüncü silindirin bobinini kontrol ettir.'],
    P0380: [1, 'kızdırma bujisi devre arızası', 'Soğukta zor çalışır. Kızdırma bujilerini kontrol ettir.'],
    P0400: [1, 'egzoz gazı geri dönüş sistemi arızası', 'EGR valfini kontrol ettir.'],
    P0401: [1, 'egzoz gazı geri dönüşü yetersiz', 'EGR valfi tıkanmış olabilir, temizlet.'],
    P0402: [1, 'egzoz gazı geri dönüşü fazla', 'EGR valfi açık kalmış olabilir, kontrol ettir.'],
    P0403: [1, 'EGR valfi elektrik arızası', 'EGR valfini ve kablosunu kontrol ettir.'],
    P0420: [1, 'katalitik konvertör verimi düşük', 'Önce oksijen sensörlerine baktır, sonra katalizörü kontrol ettir.'],
    P0430: [1, 'ikinci katalitik konvertörün verimi düşük', 'Oksijen sensörlerini ve katalizörü kontrol ettir.'],
    P0440: [1, 'yakıt buharı sistemi arızası', 'Yakıt deposu kapağını iyice sık, geçmezse kontrol ettir.'],
    P0441: [1, 'yakıt buharı akışı hatalı', 'Kanister valfini kontrol ettir.'],
    P0442: [1, 'yakıt buharı sisteminde küçük kaçak', 'Yakıt deposu kapağını iyice sık.'],
    P0455: [1, 'yakıt buharı sisteminde büyük kaçak', 'Yakıt deposu kapağı açık kalmış olabilir, kontrol et.'],
    P0456: [1, 'yakıt buharı sisteminde çok küçük kaçak', 'Yakıt deposu kapağını ve contasını kontrol et.'],
    P0480: [2, 'radyatör fanı devre arızası', 'Trafikte hararet yapabilir. Fanı ve rölesini hemen kontrol ettir.'],
    P0500: [2, 'araç hız sensörü arızası', 'Hız göstergesi yanlış olabilir. Hız sensörünü kontrol ettir.'],
    P0505: [1, 'rölanti kontrol arızası', 'Gaz kelebeğini temizlet.'],
    P0506: [1, 'rölanti devri düşük', 'Gaz kelebeğini temizlet, hava kaçağına baktır.'],
    P0507: [1, 'rölanti devri yüksek', 'Hava kaçağı ve gaz kelebeği kontrolü yaptır.'],
    P0520: [3, 'yağ basınç sensörü devre arızası', 'Güvenli bir yerde dur, motoru kapat ve yağ seviyesini kontrol et.'],
    P0522: [3, 'yağ basıncı sinyali düşük', 'Güvenli bir yerde dur, motoru kapat. Yağ seviyesine bakmadan devam etme.'],
    P0524: [3, 'motor yağı basıncı çok düşük', 'Hemen güvenli bir yerde dur, motoru kapat ve çekici çağır.'],
    P0560: [2, 'araç voltajı anormal', 'Akü ve şarj dinamosunu kontrol ettir.'],
    P0562: [2, 'araç voltajı düşük', 'Akü veya şarj dinamosu zayıf. Yolda kalmadan kontrol ettir.'],
    P0563: [2, 'araç voltajı yüksek', 'Şarj dinamosu regülatörünü kontrol ettir.'],
    P0601: [2, 'motor beyni hafıza hatası', 'Motor beynini yetkili bir serviste kontrol ettir.'],
    P0606: [2, 'motor beyni işlemci hatası', 'Motor beynini yetkili bir serviste kontrol ettir.'],
    P0700: [2, 'şanzıman beyni arıza bildirmiş', 'Şanzımanı servis cihazıyla okut, zorlamadan kullan.'],
    P0715: [2, 'şanzıman giriş hız sensörü arızası', 'Şanzıman sensörünü kontrol ettir.'],
    P0730: [2, 'vites oranı hatalı', 'Şanzıman yağını ve şanzımanı kontrol ettir.'],
    P0740: [2, 'tork konvertörü kilit arızası', 'Şanzıman yağını ve konvertörü kontrol ettir.'],
    P2002: [2, 'dizel partikül filtresi verimi düşük', 'Filtre tıkanmış olabilir, kontrol ettir.'],
    P2135: [2, 'gaz kelebeğinin iki konum sensörü birbirini tutmuyor', 'Gaz kesilebilir, sollamada dikkatli ol. Soketi, kabloyu ve gaz kelebeğini kontrol ettir.'],
    P2138: [2, 'gaz pedalı sensörleri uyumsuz', 'Gaz kesilebilir. Gaz pedalı sensörünü kontrol ettir.'],
    P2263: [2, 'turbo performansı düşük', 'Turbo ve hortumlarını kontrol ettir.'],
    P2452: [2, 'partikül filtresi basınç sensörü arızası', 'Basınç sensörünü ve hortumlarını kontrol ettir.'],
    P2463: [2, 'partikül filtresinde fazla kurum birikmiş', 'Uzun yolda filtre kendini temizleyebilir. Işık sönmezse servise götür.'],
    U0001: [2, 'araç içi haberleşme hattı arızası', 'Elektrik tesisatını kontrol ettir.'],
    U0100: [2, 'motor beyniyle haberleşme kesilmiş', 'Motor beyni bağlantılarını ve aküyü kontrol ettir.'],
    U0101: [2, 'şanzıman beyniyle haberleşme kesilmiş', 'Şanzıman beyni bağlantılarını kontrol ettir.'],
    U0121: [2, 'ABS beyniyle haberleşme kesilmiş', 'ABS çalışmayabilir, takip mesafesini artır ve servise götür.']
  };
  // Kod ailesi -> [en sık nedenleri (sık olandan aza), sürücünün fark edebileceği belirtiler]
  const WHY = [
    [/^P001|^P002/, 'eski ya da eksik motor yağı, tıkanmış zamanlama valfi, uzamış triger zinciri', 'rölantide titreme, güç kaybı, ilk çalıştırmada tıkırtı'],
    [/^P00[35]|^P0135|^P0141/, 'sensörün içindeki ısıtıcının yanması, atık sigorta, kopuk kablo', 'yakıt tüketiminde biraz artış, çoğu zaman belirti olmaz'],
    [/^P0068|^P010/, 'kirli hava akış sensörü, tıkalı hava filtresi, emme hortumunda kaçak, gevşek soket', 'çekişte düşme, düzensiz rölanti, artan yakıt tüketimi'],
    [/^P008|^P0190/, 'tıkalı yakıt filtresi, zayıflamış yakıt pompası, basınç sensörü ya da regülatörü', 'güç kaybı, zor çalışma, gazda tekleme'],
    [/^P011[0-4]/, 'çıkmış ya da paslanmış soket, bozuk sensör, kopuk kablo', 'soğukta zor çalışma, biraz artan tüketim'],
    [/^P011[5-9]|^P012[58]/, 'açık kalmış termostat, eksik antifriz, bozuk sıcaklık sensörü', 'geç ısınma, zayıf kalorifer, yanlış hararet göstergesi, artan tüketim'],
    [/^P012[0-4]|^P022|^P213[58]/, 'gevşek ya da paslı soket, yıpranmış kablo, aşınmış konum sensörü, kirli gaz kelebeği', 'gazda gecikme, silkeleme, gücün aniden sınırlanması, inip çıkan rölanti'],
    [/^P013|^P014|^P015|^P016/, 'yaşlanmış oksijen sensörü, egzoz kaçağı, hasarlı kablo', 'artan yakıt tüketimi, muayenede egzoz değerlerinin tutmaması'],
    [/^P017[14]/, 'emme tarafında hava kaçağı, kirli hava akış sensörü, zayıf yakıt basıncı, kirli enjektör', 'dalgalı rölanti, kalkışta silkeleme, güç kaybı'],
    [/^P017/, 'tıkalı hava filtresi, sızdıran enjektör, bozuk oksijen sensörü', 'yakıt kokusu, siyah duman, artan tüketim'],
    [/^P020|^P026/, 'enjektör soketi ya da kablosu, bozulmuş enjektör', 'tekleme, titreme, yakıt kokusu'],
    [/^P0217/, 'eksik antifriz, çalışmayan fan, takılı kalmış termostat, bozuk su pompası', 'yükselen hararet, kaputtan buhar'],
    [/^P0219/, 'yanlış vitese geçme, kavrama kaçırması', 'devrin aniden yükselmesi'],
    [/^P023[0-3]/, 'yakıt pompası rölesi, sigorta, kablo ya da pompanın kendisi', 'zor çalışma, yolda stop etme'],
    [/^P023|^P0299|^P2263/, 'turbo hortumunda çatlak, takılan basınç valfi, aşınmış turbo', 'güç kaybı, ıslık sesi, siyah duman'],
    [/^P03[01]/, 'eskimiş buji, zayıf ateşleme bobini, kirli enjektör, düşük kompresyon', 'titreme, tekleme, yanıp sönen motor ışığı'],
    [/^P032/, 'kalitesiz yakıt, gevşek vuruntu sensörü, hasarlı kablo', 'güç kaybı, hızlanırken tıkırtı'],
    [/^P033|^P034/, 'kirli ya da bozulmuş sensör, hasarlı kablo, triger ayarının kayması', 'zor çalışma, aniden stop etme'],
    [/^P035/, 'bozulmuş ateşleme bobini, gevşek soket, eskimiş buji', 'tekleme, titreme, güç kaybı'],
    [/^P038/, 'yanmış kızdırma bujisi, röle ya da kablo', 'soğukta zor çalışma, ilk anda beyaz duman'],
    [/^P040/, 'kurumla tıkanmış EGR valfi, bozuk valf motoru, vakum hortumu', 'düzensiz rölanti, çekiş kaybı, duman'],
    [/^P04[23]/, 'yaşlanmış katalizör, bozuk oksijen sensörü, uzun süre teklemeyle kullanım, egzoz kaçağı', 'çoğu zaman belirti olmaz, ileri durumda güç kaybı ve koku'],
    [/^P04[45]/, 'iyi kapanmamış ya da contası eskimiş depo kapağı, çatlak hortum, bozuk kanister valfi', 'yakıt kokusu, çoğu zaman belirti olmaz'],
    [/^P048/, 'fan rölesi, sigorta, fan motoru, kablo', 'trafikte hararetin yükselmesi, klimanın zayıflaması'],
    [/^P050[0-4]/, 'hız sensörü, soketi ya da kablosu', 'çalışmayan hız göstergesi, sert vites geçişi'],
    [/^P050/, 'kirli gaz kelebeği, hava kaçağı, bozuk rölanti valfi', 'çok düşük ya da yüksek rölanti, stop etme'],
    [/^P052/, 'eksik motor yağı, bozuk yağ basınç sensörü, zayıf yağ pompası', 'yanan yağ lambası, motordan ses'],
    [/^P056/, 'zayıf akü, bozuk şarj dinamosu, gevşek akü kutup başı', 'zor çalışma, zayıf farlar, akü lambası'],
    [/^P06/, 'zayıf akü ya da bozuk şase bağlantısı, motor beyninin kendisi', 'düzensiz çalışma, çalışmama'],
    [/^P0[789]/, 'eksik ya da eski şanzıman yağı, sensör, şanzıman içindeki valfler', 'sert ya da geciken vites geçişi, tek viteste kalma'],
    [/^P2002|^P24/, 'sık kısa mesafe kullanımı yüzünden dolan filtre, bozuk basınç sensörü, eksik yanma', 'güç kaybı, yükselen rölanti, artan tüketim'],
    [/^U/, 'zayıf akü, gevşek soket, hasarlı haberleşme kablosu, cevap vermeyen bir beyin', 'birden fazla uyarı ışığı, bazı sistemlerin çalışmaması']
  ];
  const S = ['', 'birinci', 'ikinci', 'üçüncü', 'dördüncü', 'beşinci', 'altıncı', 'yedinci', 'sekizinci'];

  function dtc(code) {
    const w = WHY.find(x => x[0].test(code)) || [];
    const mk = (a, known) => ({ code, level: a[0], text: a[1], advice: a[2], known, why: w[1] || '', signs: w[2] || '' });
    if (D[code]) return mk(D[code], true);
    if (code === 'P0300') return mk([2, 'birden fazla silindirde ateşleme kaçağı', 'Gaza yüklenme. Motor ışığı yanıp sönüyorsa dur. Buji, bobin ve yakıtı kontrol ettir.'], true);
    let m = /^P030([1-8])$/.exec(code);
    if (m) return mk([2, S[m[1]] + ' silindirde ateşleme kaçağı', 'Gaza yüklenme. Motor ışığı yanıp sönüyorsa dur. O silindirin buji ve bobinini kontrol ettir.'], true);
    m = /^P020([1-8])$/.exec(code);
    if (m) return mk([2, S[m[1]] + ' silindir enjektörü arızası', 'Enjektörü ve kablosunu kontrol ettir.'], true);
    const generic = /^[PU]0|^P2|^P3[4-9]/.test(code);
    const area = !generic && code[0] === 'P' ? 'üreticiye özel bir motor arızası'
      : code[0] === 'C' ? 'fren veya yürüyen aksam arızası'
      : code[0] === 'B' ? 'gövde veya konfor sistemi arızası'
      : code[0] === 'U' ? 'araç içi haberleşme arızası'
      : /^P0[12]/.test(code) ? 'yakıt veya hava sistemi arızası'
      : /^P03/.test(code) ? 'ateşleme sistemi arızası'
      : /^P04/.test(code) ? 'egzoz veya emisyon sistemi arızası'
      : /^P05/.test(code) ? 'hız veya rölanti kontrol arızası'
      : /^P06/.test(code) ? 'motor beyni arızası'
      : /^P0[789]/.test(code) ? 'şanzıman arızası' : 'motor sistemi arızası';
    return mk([2, area, 'Bu kodun ayrıntısı sözlüğümde yok. Kodu servise göster.'], false);
  }
  g.dtcInfo = dtc;
  g.dtcCount = Object.keys(D).length + 17;
})(typeof window !== 'undefined' ? window : globalThis);
