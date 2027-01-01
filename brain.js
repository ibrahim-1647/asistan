// Türkçe komut anlama ve cevap. Girdi: söylenen cümle. Çıktı: {say, act?} (act: telefonun yapacağı iş)
(function (g) {
  const MAP = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
  const plain = s => s.toLocaleLowerCase('tr').replace(/['’]/g, ' ').replace(/[çğıöşüâîû]/g, c => MAP[c]).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const ONES = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9 };
  const TENS = { on: 10, yirmi: 20, otuz: 30, kirk: 40 };
  // Gelen aramada söylenen: aç mı, meşgule at mı? "Açma" ile "aç" karışmasın.
  function callIntent(text) {
    const p = plain(text);
    if (/\b(mesgul\w*|reddet\w*|red\b|acma\w*|kapat\w*|hayir|istemiyorum|bakma\w*|cevaplama|yanitlama|sonra|sustur|simdi degil|musait degil\w*)/.test(p)) return 'reject';
    if (/\b(ac|acar misin|acalim|aciyorum|acabilirsin|cevapla|yanitla|bagla|kabul( et)?|evet|olur|tamam|alo|konusayim|konusacagim)\b/.test(p)) return 'answer';
    return null;
  }
  // "Erkek sesi istiyorum", "Emre konuşsun", "sesini değiştir": {who: 'kadin'|'erkek'} | {name} | {ask: true}
  const NAMES = 'elif|emre|defne|kaan|zeynep|mert|ada|deniz|derya|baris';
  function voiceIntent(p) {
    const n = new RegExp(`\\b(${NAMES}) ?(?:n?in )?(?:ses\\w*|konussun|olsun|gelsin|sec)\\b|\\b(${NAMES}) ?\\w{0,3} (?:sec|gec|degis)\\w*`).exec(p);
    if (n && !/\b(ara|cal|ac|git|muzi\w*|sarki\w*|neden|nerede|nereden)\b/.test(p)) return { name: n[1] || n[2] };
    if (/\b(muzi|sarki|ariza|motor|telefon|geliyor|cikiyor|duyuyor)\w*|\b(ara|cal)\b/.test(p)) return null;
    const talk = /\bses|konus|asistan|\b(ol|olsun|olarak|istiyorum|isterim|sec|gec|degis|degistir|yap)\b/.test(p);
    const l = [...p.matchAll(/\b(erkek|adam|bay|kadin|bayan|kiz)\b(?! mi\b)/g)].pop();
    if (l && (talk || p === l[1])) {
      const man = /erkek|adam|^bay$/.test(l[1]), not = /istemiyorum|olmasin|yerine|degil|sevmedim|begenmedim/.test(p.slice(l.index));
      return p === l[1] ? { who: man ? 'erkek' : 'kadin', bare: true } : { who: man !== not ? 'erkek' : 'kadin' };
    }
    if (/\b(sesini|sesi|sesin) (degis|baska)|(baska|farkli|diger|oteki) (bir )?ses/.test(p)) return { ask: true };
    return null;
  }
  function number(p) {
    const d = /\b(\d{1,3})\b/.exec(p);
    if (d) return +d[1];
    const m = /\b(on|yirmi|otuz|kirk) ?(bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz)?\b/.exec(p);
    return m ? TENS[m[1]] + (m[2] ? ONES[m[2]] : 0) : null;
  }
  const r0 = Math.round;

  // Dış sıcaklığa göre tasarruflu klima önerisi.
  function climate(out, coolant, rain) {
    let a;
    if (out >= 30) a = { set: 24, text: 'Önce camları bir dakika açıp sıcak havayı at. Sonra klimayı 24 dereceye al ve iç hava dolaşımını aç.' };
    else if (out >= 25) a = { set: 23, text: 'Klimayı 23 dereceye al, düşük fan yeter.' };
    else if (out >= 18) a = { set: null, text: 'Klimaya gerek yok. Kompresörü kapat, sadece havalandırma yeter, yakıttan tasarruf edersin.' };
    else if (out >= 8) a = { set: 21, text: 'Kaloriferi 21 dereceye al, klima kompresörünü kapalı tut.' };
    else a = { set: 21, text: 'Kaloriferi 21 dereceye al.' + (coolant < 60 ? ' Motor daha ısınmadı, birkaç dakika bekle.' : '') };
    if (rain && out < 25) a.text += ' Cam buğulanırsa klimayı kısa süre açıp ön cama ver.';
    return a;
  }

  // ctx: {car, weather(): Promise<{temp, rain, src}|null>, connected(): bool}
  class Brain {
    constructor(ctx) { this.cozum = new g.Cozum(ctx.depo); this.ctx = ctx; this.last = ''; this.ask = null; this.topic = null; }
    // Yapay zekâya gitmeden, anında ve internetsiz yapılacak kısa komutlar.
    quick(text) {
      const p = plain(text);
      if (this.ask || !p) return true;
      if (this.ctx.me && this.ctx.me.peek(p)) return true;
      if (this.ctx.modul && this.ctx.modul.peek(p)) return true;
      if (/^klima(yi|m|mi)? (ac|kapat)/.test(p)) return true;
      if (this.cozum.peek(p) || (this.ctx.kural && this.ctx.kural.peek(p, text)) || (this.ctx.usta && this.ctx.usta.peek(p))) return true;
      if ((this.ctx.masraf && this.ctx.masraf.peek(p)) || (this.ctx.teshis && this.ctx.teshis.peek(p))) return true;
      if (this.ctx.road && this.ctx.road.peek(p)) return true;
      if (this.ctx.help && this.ctx.help.peek(p)) return true;
      if (near(p) || /uygulamasi(ni)? ac$/.test(p)) return true;
      const v = this.ctx.setVoice && voiceIntent(p);
      if (v && (!v.bare || this.wantVoice)) return true;
      if (this.ctx.log && /degistirdim|yaptirdim|degisti\b|bitiyor|yaz\b|kilometrede|ne zaman|kaldi|kac (km|kilometre)|yolculu|gecmis/.test(p) && this.ctx.log.peek(p)) return true;
      if (/^(sus|dur|yeter|tamam|kapat|sessiz ol|gorusuruz|konusmayi bitir)$/.test(p)) return true;
      if (/tekrar (et|soyle)|bir daha soyle/.test(p)) return true;
      if (/\b(ariza|hata)\w*\b.*\b(sil|temizle)/.test(p)) return true; // silme onayı hep burada kalır
      return p.split(' ').length <= 3 && /^(muzi|sarki|ses|sonraki|onceki|siradaki|gec$)/.test(p) && /\b(ac|kapat|durdur|kis|gec|sarki|parca|devam)\b/.test(p);
    }
    async reply(text) {
      let r = await this.think(plain(text), text);
      // Eksik bir izin ya da ayar yüzünden olmadıysa sebebini söyle ve düzeltmeyi öner.
      const e = r.need && this.ctx.help && this.ctx.help.engel(r.need);
      if (e) r = this.fix(e);
      if (r.say && !r.keep) this.last = r.say;
      return r;
    }
    /** Yönlendirme: "açayım mı" sorusuna evet denirse ilgili ayarı açar. */
    fix(h) {
      if (!h.fix) return h;
      this.ask = async () => { h.fix.yap(); return { say: h.fix.son, end: true }; }; this.ask.open = true;
      return { say: h.say, listen: true };
    }
    async think(p, text) {
      const { car, cihazsiz: cz } = this.ctx, has = re => re.test(p);
      const val = (k, f) => {
        if (cz && cz.acik) return cz.deger(k);
        if (!this.ctx.connected()) return { say: 'Şu an araca bağlı değilim. Önce OBD2 cihazına bağlan.', need: 'obd' };
        const v = car.get(k);
        return { say: v !== undefined ? f(v) : car.lacks(k) ? 'Bu araç bu bilgiyi OBD2 üzerinden vermiyor. Aracın kendi göstergesine bakman gerekiyor.' : 'Bu bilgi şu an gelmedi, birazdan tekrar sor.' };
      };
      if (!p) return { say: 'Seni duyamadım, tekrar söyler misin?', keep: true };

      if (!this.ask && !(this.ctx.road && this.ctx.road.flow)) { const me = this.ctx.me && this.ctx.me.talk(p, text); if (me) return me; }
      // Kurallar, seçenekler, usta ve otopark. Kaza ya da yolda kalma sözü hepsinden önce gelir.
      if (!this.ask && this.ctx.modul) {
        const d = await this.ctx.modul.talk(p);
        if (d && d.ask) { this.ask = async () => d.yes(); return { say: d.ask, listen: true }; }
        if (d) return d;
      }
      if (!this.ask && !(this.ctx.road && (this.ctx.road.flow || /kaza (yap|gec|ol)|yolda kal|112|imdat/.test(p)))) {
        const e = this.ctx.masraf && this.ctx.masraf.talk(p); if (e) return e;
        const k = this.ctx.kural && this.ctx.kural.talk(p, text);
        if (k) { if (k.zor) this.cozum.bekle = null; return k; }
        const d = this.ctx.teshis && !this.cozum.bekle && this.ctx.teshis.talk(p); if (d) return d;
        const c = this.cozum.talk(p); if (c) return c;
        const u = this.ctx.usta && this.ctx.usta.talk(p); if (u) return u;
      } else this.cozum.sus();
      if (this.ask) {
        const ask = this.ask; this.ask = null;
        if (has(/\b(evet|onayliyorum|tamam|olur|sil|ara|baslat|yaz)\b/) && !has(/\b(neden|niye|nicin|ne|nasil|kac|mi)\b/) && !has(/\b(hayir|iptal|silme|arama|yazma|vazgec\w*)\b/)) return ask();
        if (ask.open && has(/^(ac|acar misin|hadi ac|goster|izin ver)$/)) return ask();
        if (has(/\b(hayir|iptal|vazgec\w*|silme|arama|yazma|yok|istemiyorum)\b/)) return { say: 'Tamam, iptal ettim.' };
      }
      if (has(/^(sus|dur|yeter|tamam|kapat|sessiz ol|gorusuruz|konusmayi bitir)$/)) return { say: '', end: true };
      if (has(/tekrar (et|soyle)|bir daha soyle|ne dedin/)) return { say: this.last || 'Henüz bir şey söylemedim.', keep: true };

      const help = this.ctx.help && !(this.ctx.road && this.ctx.road.flow) && this.ctx.help.talk(p);
      if (help) return this.fix(help);
      // Yolda yardım: kaza, yolda kalma, park, yakıt gideri
      const road = this.ctx.road && await this.ctx.road.talk(p);
      if (road) return road;
      // Araç defteri: bakım tarihleri, yolculuk, arıza geçmişi
      const note = this.ctx.log && this.ctx.log.talk(p);
      if (note && note.ask) { this.ask = async () => note.yes(); return { say: note.ask, listen: true }; }
      if (note) return note;
      const wanted = this.wantVoice, v = this.ctx.setVoice && voiceIntent(p); this.wantVoice = false;
      if (v && v.ask) { this.wantVoice = true; return { say: 'Kadın sesi mi olsun, erkek sesi mi?', listen: true }; }
      if (v && (!v.bare || wanted)) return { say: this.ctx.setVoice(v) };

      // OBD2 cihazı olmadan kullanım ve servisin söylediği arıza kodu
      const yok = cz && cz.talk(p);
      if (yok) { if (yok.konu) this.topic = yok.konu; return yok; }

      // Arıza ve bakım
      if (has(/\b(ariza|hata|check|motor isig|motor lamba)/) && has(/\b(sil|temizle|sondur)/)) return this.clear();
      if (car.faults.length && has(/\bneden|\bniye|\bnicin|sebeb|sebep|kaynakli|yuzunden/) && (this.topic === 'faults' || has(/ariza|hata|isig|lamba/))) return this.why();
      if (car.faults.length && has(/belirti|ne olur|nasil anlarim|ne yapar/) && (this.topic === 'faults' || has(/ariza|hata/))) return this.signs();
      const t = this.subject(p, text);
      if (t) return t;
      if (has(/\b(ariza|hata|check|motor isig|motor lamba)/)) {
        return this.faults();
      }
      if (cz && cz.acik && has(/devam ed\w* mi|surebilir mi|yola cikabilir/)) return { say: 'Kırmızı bir ışık yanıyorsa devam etme, güvenli bir yerde dur. Sarı ışıkta sakin sürerek servise gidebilirsin. Hangi ışığın yandığını ya da ne duyduğunu söyle, ona göre daha net söyleyeyim.', listen: true };
      if (has(/devam ed|surebilir mi|yola cik(abil|ay|sam)|ne yapmali|ne yapayim|ciddi mi|tehlikeli mi/) && (this.topic === 'faults' || car.faults.length)) return this.advice();
      if (has(/\bbakim|servise git/)) return this.maintenance();
      if (has(/(telefon|arama|cagri)\w* (ac|cevapla|yanitla|reddet|kapat|mesgul)|mesgule at/)) return { say: 'Şu an çalan bir telefon yok. Telefon çalınca aç ya da meşgule at demen yeter.' };

      if (has(/\bklima|kalorifer|\bderece (olsun|yap)|usudum|usuyorum|sicakladim|terledim|cok sicak|cok soguk/)) return this.ac(p);

      // Telefon işleri
      if (has(/\bses(i|ini)? ?\w* ?(ac|yukselt|artir)|daha yuksek/)) return { say: 'Sesi açtım.', act: { type: 'volume', dir: 1 } };
      if (has(/\bses(i|ini)? ?\w* ?(kis|azalt|dusur)/)) return { say: 'Sesi kıstım.', act: { type: 'volume', dir: -1 } };
      if (has(/(sonraki|siradaki|baska) (sarki|parca|muzik)|sarkiyi (gec|degistir)|^(gec|sonraki)$/)) return { say: '', act: { type: 'media', do: 'next' } };
      if (has(/(onceki) (sarki|parca)|basa sar/)) return { say: '', act: { type: 'media', do: 'prev' } };
      if (has(/(muzi|sarki|parca)\w* (kapat|durdur|kes|duraklat)/)) return { say: '', act: { type: 'media', do: 'pause' } };
      if (has(/^(bana )?(bir )?(biraz )?(muzik|sarki|muzigi)( bir sey)? (ac|cal|baslat|devam)/)) return { say: '', act: { type: 'media', do: 'play' } };
      const prog = /^(.+?) (?:uygulamasını|uygulaması|programını) (?:aç|başlat)$/i.exec(text.trim().replace(/[.!?]+$/, ''));
      if (prog) return { say: '', act: { type: 'openApp', q: prog[1] } };
      if (has(/^(whatsapp|youtube|spotify|instagram|harita\w*|navigasyon\w*|telegram|radyo\w*)(i|u|yi|yu)? (ac|baslat)$/)) return { say: '', act: { type: 'openApp', q: has(/harita|navigasyon/) ? 'Haritalar' : has(/radyo/) ? 'Radyo' : upper(text.trim().split(/[ '’]/)[0]) } };
      const who = person(text.trim().replace(/[.!?]+$/, ''));
      if (who) return { say: '', act: { type: 'dial', q: who } };
      let m = /^(.+?) (?:şarkısını |müziğini |parçasını )?(?:çal|dinlet)$/i.exec(text.trim().replace(/[.!?]+$/, ''));
      if (m) return { say: upper(m[1]) + ' açıyorum.', act: { type: 'playSearch', q: m[1] } };
      const yer = near(p);
      if (yer === 'oto çekici') return { say: 'Yakındaki çekicileri haritada açıyorum. Çağırmadan önce arayıp fiyatı sor, plakasını not al.', act: { type: 'mapSearch', q: yer } };
      if (yer && /goster|nerede|neler|hangi|var mi|listele/.test(p)) return { say: `Yakındaki yerleri haritada açıyorum: ${yer}.`, act: { type: 'mapSearch', q: yer } };
      if (yer) return { say: `Yakındaki ${yer} için yol tarifi açıyorum.`, act: { type: 'navigate', q: yer } };
      const dest = destination(text.trim().replace(/[.!?]+$/, ''));
      if (dest) return { say: upper(dest) + ' için yol tarifi açıyorum.', act: { type: 'navigate', q: dest } };

      // Canlı veriler
      if (has(/\b(hararet|motor\w* sicaklig|su sicaklig|motor kac derece|motor isindi)/)) return val('coolant', v => `Motor sıcaklığı ${r0(v)} derece. ` + (v >= 112 ? 'Bu çok yüksek, hemen güvenli bir yerde dur.' : v >= 106 ? 'Biraz yüksek, dikkat et.' : v < 60 ? 'Motor daha ısınmadı.' : 'Normal.'));
      if (has(/\byag\w* sicaklig/)) return val('oil', v => `Motor yağı ${r0(v)} derece.`);
      if (has(/\bhava|disari\w*|yagmur|kar yag|\bbuz/)) return this.weather(p);
      if (has(/\b(hiz|kacla gid)/)) return val('speed', v => `Hızın saatte ${r0(v)} kilometre.`);
      if (has(/\bdevir|\bdevri/)) return val('rpm', v => `Motor devri ${r0(v / 50) * 50}.`);
      if (has(/\b(yakit|benzin|mazot|depo)/) && !has(/\bmi\b.*\bmi\b|dizel/)) return val('fuel', v => `Depoda yüzde ${r0(v)} yakıt var.` + (v < 15 ? ' Yakında yakıt alman iyi olur.' : ''));
      if (has(/\b(aku|voltaj|sarj)/)) return val('volt', v => `Voltaj ${voltText(v)}. ` + (car.get('rpm') > 600 ? (v >= 13 ? 'Şarj sistemi iyi görünüyor.' : v >= 12.3 ? 'Yeni araçlarda normal olabilir, takip ediyorum.' : 'Bu düşük, şarj dinamosuna baktır.') : (v >= 12.2 ? 'Akü iyi görünüyor.' : 'Akü zayıf, kontrol ettir.')));
      if (has(/durum|nasil|ozet|rapor|her sey yolunda/) && has(/arac|araba|durum|ozet|rapor|yolunda/)) return this.summary();

      if (has(/saat kac/)) { const d = new Date(); return { say: `Saat ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}.` }; }
      if (has(/tesekkur|sag ?ol|eyvallah/)) return { say: 'Rica ederim, iyi yolculuklar.' };
      if (has(/sen kimsin|adin ne|hangi yapay|nesin sen|kim yapti/)) return { say: 'Ben arabandaki sesli asistanım, bir yapay zekâyım. Arabanı takip ederim, arızayı anlatırım, yolda yardım ederim.' };
      if (has(/saka (yap|anlat)|fikra/)) return { say: 'Usta arabaya bakmış, sorun direksiyonla koltuk arasında demiş. Merak etme, seni kastetmedi.' };
      if (has(/seni seviyorum|aferin|harikasin|supersin/)) return { say: 'Teşekkür ederim. Sen yola bak, gerisi bende.' };
      if (has(/nasilsin|naber/)) return { say: 'İyiyim, gözüm araçta. Sen yola bak, bana sor.' };
      if (has(/merhaba|selam|gunaydin|iyi aksamlar|\basistan\b/)) return { say: 'Buyur, seni dinliyorum.' };
      if (has(/yardim|neler yap|ne yapabil|komutlar/)) return { say: 'Arabada gördüğün ışığı, duyduğun sesi, arızaları ve bakımı sorabilirsin. Müzik aç, sesi kıs, eve git, annemi ara diyebilirsin. En yakın benzinlik, buraya park ettim, kaza yaptım da de, yardımcı olurum. Telefon çalınca da aç ya da meşgule at demen yeter.' };
      return { say: 'Bunu anlayamadım. Arabadaki sesi, ışığı ya da sorunu anlatırsan yardımcı olurum.', keep: true, unknown: true };
    }

    // İnternetsiz araç bilgisi: konuyu bulur, aracın canlı verisi ve arıza kaydıyla birleştirir, devam sorularını aynı konudan cevaplar.
    subject(p) {
      const { car } = this.ctx, on = this.ctx.connected(), was = this.topic && this.topic.id ? this.topic : null, has = re => re.test(p);
      // Komut, sayı ve genel durum soruları burada değil.
      if (has(/\b(cam|muzi|sarki|radyo)\w* (ac|kapat|cal)\b|en yakin|yol tarifi|\bklima\w* (ac|kapat|kac)\b|derece (olsun|yap)|(hararet|sicaklig|aku|voltaj|yakit|benzin|depo|devir|hiz)\w* (kac|ne kadar|nasil|durum)|^(hararet|voltaj|aku|yakit)$/) && !has(/yapiyor|lamba|isi[gk]|ikaz/)) return null;
      if (has(/\bbuz\w* (var|olur|olabilir|ihtimal)/)) return null;
      const t = findTopic(p), short = p.split(' ').length <= 6;
      if (was && short && (!t || t === was || t.id === 'sanayi')) {
        if (t && t.id === 'sanayi') return { say: `${t.ne} ${t.yap}` };
        if (has(/ne yap|nasil (coz|gec|duzel|yap)|cozum|yapmam lazim|yapmaliyim/)) return { say: was.yap };
        if (has(/devam|surebilir|sureyim|gidebilir|gideyim|yola|tehlike|ciddi|sorun olur|zarar/) && was.git) return { say: was.git };
        if (has(/^(peki )?(neden|niye|nicin|niçin|sebebi|nedeni)|neden (olur|oluyor)|bu ne demek/)) return { say: was.ne };
      }
      if (!t) return null;
      this.topic = t;
      const pre = [];
      const hit = on && t.kod && car.faults.find(c => t.kod.test(c));
      if (hit) { const f = dtcInfo(hit); pre.push(`Araçta bununla ilgili bir kayıt da var, kodu ${hit}: ${f.text}.`); }
      else if (on && car.scanned && t.kod && !car.faults.length) pre.push('Araçta bununla ilgili kayıtlı arıza yok.');
      const c = on ? car.get('coolant') : undefined, v = on ? car.get('volt') : undefined;
      if (/^(hararet|sukaybi|kalorifer)$/.test(t.id) && c !== undefined) pre.push(`Şu an motor ${r0(c)} derece, ${c >= 112 ? 'bu çok yüksek, hemen güvenli bir yerde dur' : c >= 106 ? 'bu yüksek' : c < 60 ? 'daha ısınmamış' : 'bu normal'}.`);
      if (/^(akulamba|akuomru|calismiyor)$/.test(t.id) && v !== undefined) pre.push(`Şu an voltaj ${voltText(v)}${car.get('rpm') > 600 && v < 12.8 ? ', motor çalışırken bu düşük' : ''}.`);
      return { say: [...pre, t.ne, t.yap].join(' ') };
    }

    faults() {
      const { car } = this.ctx;
      if (this.ctx.cihazsiz && this.ctx.cihazsiz.acik) return this.ctx.cihazsiz.ariza();
      if (!this.ctx.connected()) return { say: 'Arızalara bakmam için önce OBD2 cihazına bağlanmam gerekiyor.', need: 'obd' };
      if (!car.scanned) return { say: 'Arıza kodlarını henüz okuyamadım. Birazdan tekrar sor.' };
      this.topic = 'faults';
      const f = car.faults;
      if (!f.length) return { say: 'Motorda kayıtlı arıza yok.' + (car.pending.length ? ` Ama kesinleşmemiş bir şüphe var: ${dtcInfo(car.pending[0]).text}. Takip ediyorum.` : '') };
      // Arızayı söyleyip bırakma: ustayı bulmayı öner.
      const s = this.ctx.usta && this.ctx.usta.sonraki();
      if (s) { this.ask = async () => s.evet(); return { say: `${faultSpeech(f)} ${s.soru}`, listen: true }; }
      return { say: faultSpeech(f) };
    }
    top() { return this.ctx.car.faults.map(dtcInfo).sort((a, b) => b.level - a.level)[0]; }
    why() {
      const f = this.top(); this.topic = 'faults';
      return { say: f.why ? `${upper(f.text)}. Bunun en sık nedenleri şunlar: ${f.why}. Hangisi olduğu ölçülmeden belli olmaz, önce ucuz ve kolay olandan başlansın. İstersen "adım adım bakalım" de, birlikte arayalım.` : `${upper(f.text)}. Bu kodun nedeni markaya göre değişir. Servise ${f.code} kodunu söyle.` };
    }
    signs() {
      const f = this.top(); this.topic = 'faults';
      return { say: f.signs ? `Bu arızada şunları fark edebilirsin: ${f.signs}. ${f.advice}` : `Bu kod için belirti bilgim yok. ${f.advice}` };
    }
    advice() {
      const f = this.ctx.car.faults.map(dtcInfo).sort((a, b) => b.level - a.level)[0];
      if (!f) return { say: 'Kayıtlı arıza yok, normal kullanabilirsin.' };
      return { say: (f.level === 3 ? 'Devam etme. ' : f.level === 2 ? 'Yavaş ve dikkatli kullan, en kısa sürede servise götür. ' : 'Acil değil, gidebilirsin ama ihmal etme. ') + f.advice };
    }
    clear() {
      if (!this.ctx.connected()) return { say: this.ctx.cihazsiz && this.ctx.cihazsiz.acik ? 'Arıza kaydını silmek için OBD2 cihazı gerekiyor. Servis de silebilir, ama önce nedenine baktır.' : 'Araca bağlı değilim, arıza silemem.' };
      if (!this.ctx.car.faults.length) return { say: 'Silinecek kayıtlı arıza yok.' };
      this.ask = async () => {
        try {
          const left = await this.ctx.car.clear();
          return { say: left.length ? 'Sildim ama arıza hemen geri geldi. Sorun sürüyor, servise götür.' : 'Arıza kayıtlarını sildim. Sorun çözülmediyse ışık tekrar yanar.' };
        } catch (e) { return { say: e.message }; }
      };
      return { say: 'Arıza kaydını silmek sorunu çözmez, servisin işine yarayacak bilgiyi de siler. Yine de sileyim mi?', listen: true };
    }
    maintenance() {
      const f = this.ctx.car.faults;
      if (this.ctx.connected() && f.length) return { say: `Evet, bakım gerekiyor. ${faultSpeech(f)}` };
      return { say: (this.ctx.connected() ? 'Kayıtlı arıza yok. ' : this.ctx.cihazsiz && this.ctx.cihazsiz.acik ? '' : 'Araca bağlı değilim, arızalara bakamadım. ') + 'Yağ değişim zamanını araçtan okuyamıyorum, bakım kitapçığındaki kilometreye göre yaptır.' };
    }
    async weather(p = '') {
      const w = await this.ctx.weather();
      if (!w) return { say: 'Hava durumunu alamadım. İnternet ve konum iznini kontrol et.', need: 'hava' };
      if (/\byarin\b/.test(p)) { const y = w.yarin; return { say: y ? `Yarın en düşük ${r0(y.min)}, en yüksek ${r0(y.max)} derece. Yağış ihtimali yüzde ${r0(y.yagis || 0)}.` : 'Yarının havasını alamadım, internetin ve konum iznin açık mı bak.' }; }
      if (/\bbuz/.test(p)) return { say: `Dışarısı ${r0(w.temp)} derece. ${w.temp <= 3 ? 'Yolda buzlanma olabilir. Köprülerde ve gölgede yavaşla, ani fren yapma.' : 'Bu sıcaklıkta buzlanma beklenmez.'}` };
      return { say: `Dışarısı ${r0(w.temp)} derece${w.rain ? ' ve yağış var, takip mesafeni artır' : ''}.` };
    }
    async ac(p) {
      const dolu = this.ctx.modul && this.ctx.modul.hazir;
      if (/\bklima\w* (kapat|kapa|sondur)/.test(p) && !dolu) return { say: 'Klimayı ben kapatamıyorum, arabada klima kartı bağlı değil. Klimanın kendi düğmesinden kapat.' + this.cozum.klimaTeklif(), listen: !!this.cozum.bekle };
      if (/usudum|usuyorum|cok soguk/.test(p)) { const d = await this.ctx.weather(); return { say: d && d.temp >= 20 ? 'Dışarısı sıcak, klima fazla soğutuyor. Dereceyi iki üç derece yükselt ya da üflemeyi kıs, yakıtın da azalır.' : 'Kaloriferi 21, 22 derece arasına al. Motor ısınmadan sıcak hava gelmez, bir iki dakika bekle.' }; }
      const w = await this.ctx.weather(), want = number(p);
      const cmd = /\b(ac|kapa|kapat|calistir|yap|ayarla|olsun|getir)\b/.test(p) && !/\bkac\b/.test(p);
      const kart = this.ctx.modul && this.ctx.modul.hazir, pre = !cmd ? '' : kart ? 'Kart klimanın derecesini ayarlayamıyor, onu elinle ayarla. ' : 'Klimaya ben basamıyorum, arabada klima kartı bağlı değil. ', son = cmd && !kart ? this.cozum.klimaTeklif() : '', listen = !!son;
      if (!w) return { say: pre + 'Dışarıdaki sıcaklığı alamadım, genelde yazın 23, kışın 21 derece hem rahat hem tasarrufludur.' + son, listen };
      const a = climate(w.temp, this.ctx.car.get('coolant'), w.rain);
      let far = '';
      if (want && a.set && w.temp >= 25) far = want >= a.set + 3 ? `${want} derece seni serinletmez. ` : want <= a.set - 3 ? `${want} derece fazla yakıt harcar. ` : '';
      else if (want && a.set && want >= a.set + 3) far = `${want} derece fazla sıcak olur, uykunu getirebilir. `;
      return { say: `${pre}Dışarısı ${r0(w.temp)} derece. ${far}${a.text}${son}`, listen };
    }
    summary() {
      if (this.ctx.cihazsiz && this.ctx.cihazsiz.acik) return this.ctx.cihazsiz.ozet();
      if (!this.ctx.connected()) return { say: 'Araca bağlı değilim. Bağlanınca durumunu söylerim.' };
      const { car } = this.ctx, s = [], c = car.get('coolant'), v = car.get('volt'), f = car.get('fuel');
      s.push(!car.scanned ? 'Arızaları henüz okuyamadım.' : car.faults.length ? `${car.faults.length} arıza var: ${car.faults.map(x => dtcInfo(x).text).slice(0, 2).join(', ')}.` : 'Kayıtlı arıza yok.');
      if (c !== undefined) s.push(`Motor ${r0(c)} derece.`);
      if (v !== undefined) s.push(`Voltaj ${voltText(v)}.`);
      if (f !== undefined) s.push(`Yakıt yüzde ${r0(f)}.`);
      this.topic = 'faults';
      return { say: s.join(' ') };
    }
  }
  function faultSpeech(codes) {
    const l = codes.map(dtcInfo).sort((a, b) => b.level - a.level), f = l[0];
    return (l.length > 1 ? `${l.length} arıza var. En önemlisi: ` : 'Bir arıza var: ') + `${f.text}. ${f.why && f.level < 3 && !(g.nedenGizli && g.nedenGizli()) ? `En sık nedenleri: ${f.why}. ` : ''}${f.advice}`;
  }
  const upper = s => s[0].toLocaleUpperCase('tr') + s.slice(1);
  // "Ahmet'i ara", "annemi ara": aranacak adın olası yazılışları, en olasıdan başlayarak
  function person(t) {
    const m = /^(?:telefonla |bana )?(.+?) (?:ara|arar mısın|arasana|telefon et)$/i.exec(t);
    if (!m || /harita|internet|google|yakın|benzin|servis|numara/i.test(m[1]) || m[1].split(' ').length > 4) return null;
    const w = m[1].trim(), bare = w.replace(/['’][a-zçğıöşü]+$/i, '');
    if (bare !== w) return [bare];
    return [...new Set([w.replace(/(y|n)[ıiuü]$/i, ''), w.replace(/[ıiuüae]$/i, ''), w])].filter(x => x.length > 1).sort((a, b) => b.length - a.length).filter(x => x !== w).concat(w);
  }
  // "En yakın benzinlik", "yakınlarda hastane var mı", "çekici bul": aranacak yer ya da null
  const YER = /benzin(ci|lik|istasyon)?\w*|akaryakit|petrol|hastane\w*|acil servis|eczane\w*|otopark\w*|(oto )?servis\w*|tamirci\w*|lastikci\w*|cekici\w*|sarj istasyon\w*|(dinlenme )?tesis\w*|lokanta\w*|restoran\w*|market\w*|atm\w*|camii?\b|cami\w*|tuvalet\w*|oto yikama|polis merkezi|karakol\w*/;
  function near(p) {
    const m = /en yakin(?:daki)? (.+?)(?: nerede\w*| nereye| bul\w*| goster\w*| git\w*| gotur\w*| icin| yol tarifi| var mi|$)/.exec(p);
    if (m) return nearest(m[1]);
    const y = YER.exec(p);
    return y && /yakin(im)?(lar)?(da|daki|larda)?\b|\bbul\b|\bcagir|\bgonder|\blazim|\bgotur|\bgidelim|cevrede|buralarda/.test(p) && !/\bcam(i|lar|lari)? (ac|kapat)/.test(p) ? nearest(y[0]) : null;
  }
  function nearest(x) {
    if (/hastane|acil/.test(x)) return 'hastane';
    if (/eczane/.test(x)) return 'eczane';
    if (/cekici/.test(x)) return 'oto çekici';
    if (/lastik/.test(x)) return 'lastikçi';
    if (/tesis|mola/.test(x)) return 'dinlenme tesisi';
    if (/yikama/.test(x)) return 'oto yıkama';
    if (/lokanta|restoran|yemek/.test(x)) return 'lokanta';
    if (/karakol|polis/.test(x)) return 'polis merkezi';
    if (/tuvalet/.test(x)) return 'tuvalet';
    if (/^cami/.test(x)) return 'cami';
    if (/market/.test(x)) return 'market';
    if (/benzin|akaryakit|petrol|mazot/.test(x)) return 'benzin istasyonu';
    if (/servis|tamirci|usta/.test(x)) return 'oto servis';
    if (/otopark/.test(x)) return 'otopark';
    if (/sarj/.test(x)) return 'şarj istasyonu';
    return x;
  }
  function destination(t) {
    const l = t.toLocaleLowerCase('tr');
    if (/^(beni )?eve (git|götür|gidelim|gidiyoruz|yol tarifi)/.test(l)) return 'Ev';
    if (/^(beni )?işe (git|götür|gidelim|gidiyoruz|yol tarifi)/.test(l)) return 'İş';
    const m = /^(?:beni )?(.+?)['’]?(?:y|n)?(?:a|e) (?:git|götür|gidelim|gidiyoruz|yol tarifi|navigasyon)/i.exec(t);
    if (!m || m[1].length < 3) return null;
    // "Kadıköye": köy, saray gibi adların sonundaki y ada aittir.
    const d = m[1].trim(), tam = /(köy|saray|çay|koy|bey)e?a?$/i.exec(t.slice(0, d.length + 1));
    return !/['’]/.test(t) && tam ? t.slice(t.indexOf(d), t.indexOf(d) + d.length + 1).trim() : d;
  }
  Object.assign(g, { Brain, yakinYer: near, faultSpeech, climateAdvice: climate, callIntent, voiceIntent, plainTr: plain });
})(typeof window !== 'undefined' ? window : globalThis);
