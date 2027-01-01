// OBD2 cihazı olmadan kullanım: hız ve yol telefonun konumundan, arıza yardımı şoförün anlattığından gelir.
// Motorun bilgisi cihazsız bilinemez; hiçbir yerde tahmini motor verisi gösterilmez.
(function (g) {
  const MIN = 60000;

  /** Telefonun konum hızını temizler. Konumun kendisi buraya hiç gelmez, yalnızca hız ve doğruluk. */
  class Surus {
    constructor(saat = () => Date.now()) { this.now = saat; this.sifirla(); }
    sifirla() { this.v = undefined; this.t = 0; this.atla = 0; this.ust = 0; this.hizli = 0; }
    /** kmh: saatte kilometre ya da bilinmiyorsa null, acc: metre */
    gel({ kmh, acc }) {
      const t = this.now();
      if (typeof kmh !== 'number' || !(kmh >= 0) || kmh > 300 || acc > 60) return;
      // Tünel çıkışı gibi anlık sıçramayı bir kez yok say; tekrar gelirse gerçektir.
      if (this.v !== undefined && t - this.t < 3000 && Math.abs(kmh - this.v) > 45 && !this.atla) { this.atla = 1; return; }
      this.atla = 0; this.v = kmh < 2.5 ? 0 : kmh; this.t = t;
      // Yürüyüş yolculuk sayılmasın: sürüş, üst üste iki kez 15'i geçince başlar.
      if (this.v >= 15) { if (++this.ust >= 2) this.hizli = t; } else this.ust = 0;
    }
    /** Eskimiş hız gösterilmez. */
    get hiz() { return this.v !== undefined && this.now() - this.t < 6000 ? this.v : undefined; }
    /** Trafikte beş dakikaya kadar ağır gidiş de sürüştür. */
    get suruyor() { return !!this.hizli && this.now() - this.hizli < 5 * MIN; }
    bitir() { this.hizli = 0; this.ust = 0; }
  }

  const MOTOR = { id: 'motorlamba', ne: 'Sarı motor ışığı motor ya da egzozla ilgili bir arıza kaydı olduğunu gösterir. Gevşek yakıt kapağından bujiye kadar çok nedeni olabilir, hangisi olduğunu arıza kodu söyler.', yap: 'Önce yakıt kapağını sıkıca kapat. Işık sönmezse yakında servise göster, arıza kodunu okuyup sana söylemelerini iste. Kodu bana söylersen anlatırım.', git: 'Işık sabit yanıyor ve araç normalse sakin sürerek gidebilirsin. Yanıp sönüyorsa ya da araç titriyorsa gazı azalt, güvenli bir yerde dur.' };
  // id, ad, söylenecek söz, önem (3: dur, 2: yakında baktır), çizim
  const ISIKLAR = [
    ['yag', 'Yağ', 'Yağ lambası yandı', 3, 'M3 10l4 1 3-2h6l5-2-3 6-2 4H8v-4L3 12zM12 9V6M10 6h4M21 12v2'],
    ['hararet', 'Hararet', 'Hararet lambası yandı', 3, 'M10 14V5a2 2 0 0 1 4 0v9a3.500 3.500 0 1 1-4 0zM14 7h3M14 10h3M3 20c1.500 0 1.500-1 3-1M18 19c1.500 0 1.500 1 3 1'],
    ['fren', 'Fren', 'Fren lambası yandı', 3, 'M12 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM12 9v3.500M12 15v.1M4 6a10 10 0 0 0 0 12M20 6a10 10 0 0 1 0 12'],
    ['aku', 'Akü', 'Akü lambası yandı', 3, 'M3 8h18v10H3zM6 8V5h3v3M15 8V5h3v3M6.500 13h3M14.500 13h3M16 11.500v3'],
    ['motor', 'Motor', 'Motor ışığı yandı', 2, 'M6 9h3V7h6v2h2l2 2h2v6h-2l-2 2H9l-3-3H4v-5h2zM12 7V5M9.500 5h5'],
    ['abs', 'ABS', 'ABS lambası yandı', 2, 'M12 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM9.500 12h5M4 6a10 10 0 0 0 0 12M20 6a10 10 0 0 1 0 12'],
    ['airbag', 'Airbag', 'Airbag lambası yandı', 2, 'M8 5a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3zM6 20v-5l1-5h3l3 4M6 15h5l3 5M17 8a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7z'],
    ['lastik', 'Lastik', 'Lastik basınç lambası yandı', 2, 'M7 5c-4 5-4 9-1 13h12c3-4 3-8-1-13M12 8v5M12 15.500v.1M8 18v2M12 18v2M16 18v2']
  ];
  const BELIRTI = ['Araba çalışmıyor', 'Motor titriyor', 'Hararet yaptı', 'Fren ses yapıyor', 'Araba sağa çekiyor', 'Egzozdan duman geliyor', 'Yanık kokusu var', 'Araba çekmiyor'];

  /* x: { get, set, acik() -> cihazsız görünüm mü, bagli(), hiz(), bugun() -> {km, ms, n}, hava() -> Promise<{temp}|null>, ac() -> cihazsız kullanımı başlat } */
  class Cihazsiz {
    constructor(x) { this.x = x; }
    get acik() { return this.x.acik(); }
    /** Cihazın ne işe yaradığı yalnızca ilk soruda anlatılır, sonra tekrarlanmaz. */
    bir() { if (this.x.get('obdSoz')) return ''; this.x.set('obdSoz', true); return ' Bunu okumak için OBD2 girişine takılan Bluetooth\'lu bir cihaz gerekiyor. Taktığında kendim söylerim.'; }
    deger(k) {
      const h = this.x.hiz();
      if (k === 'speed') return { say: h === undefined ? 'Hızını şu an telefonun konumundan alamıyorum. Konum açık mı, izin verilmiş mi bak. Tünelde ve kapalı otoparkta da gelmez.' : `Hızın saatte yaklaşık ${Math.round(h)} kilometre. Bunu telefonun konumundan hesaplıyorum, göstergeden biraz farklı olabilir.` };
      const N = {
        coolant: 'Motor sıcaklığını göremiyorum. Göstergendeki hararet ibresi ortadaysa normaldir, kırmızıya yaklaşırsa ya da kırmızı termometre ışığı yanarsa güvenli bir yerde dur.',
        oil: 'Motor yağının sıcaklığını göremiyorum. Kırmızı yağdanlık ışığı yanarsa hemen dur ve motoru kapat.',
        fuel: 'Depoda ne kadar yakıt olduğunu göremiyorum, yakıt göstergene bak. Yakıt aldıkça bana söylersen giderini tutarım.',
        volt: 'Akünün voltajını göremiyorum. Marş ağır basıyorsa ya da akü ışığı yanıyorsa aküye baktır.',
        rpm: 'Motor devrini göremiyorum, devir göstergene bak.'
      };
      return { say: (N[k] || 'Bu bilgiyi göremiyorum.') + this.bir() };
    }
    ariza() { return { say: 'Arıza kodlarını göremiyorum ama yine de yardımcı olurum. Yanan bir ışık, duyduğun bir ses ya da bir titreme varsa anlat, ne olduğunu ve yola devam edip edemeyeceğini söyleyeyim.' + this.bir(), listen: true }; }
    async ozet() {
      const h = this.x.hiz(), b = this.x.bugun(), w = await this.x.hava(), s = [];
      if (h !== undefined && h > 0) s.push(`Hızın yaklaşık ${Math.round(h)} kilometre.`);
      if (b.n) s.push(`Bugün ${String(Math.round(b.km * 10) / 10).replace('.', ',')} kilometre yol yaptın.`);
      if (w) s.push(`Dışarısı ${Math.round(w.temp)} derece.`);
      s.push('Motorun durumunu göremiyorum. Göstergede yanan bir ışık varsa söyle, birlikte bakalım.' + this.bir());
      return { say: s.join(' ') };
    }
    talk(p) {
      if (/(obd\w*|cihaz\w*) (cihazim |cihazi )?(yok|olmadan|almadim|takmadan|siz)|\b(cihazsiz|obdsiz)\b/.test(p) && !/kart|modul|android|carplay/.test(p)) {
        if (this.x.bagli()) return { say: 'Şu an bir OBD2 cihazına bağlıyım, yani cihazın var. Cihazsız kullanmak istersen önce bağlantıyı kes.' };
        const once = this.acik; if (!once) this.x.ac();
        return { say: `${once ? 'Zaten cihazsız kullanıyorsun.' : 'Sorun değil, cihazsız da kullanabilirsin.'} Hızını ve yolculuğunu telefonun konumundan takip ederim. Müzik, telefon, yol tarifi, bakım ve yolda yardım da çalışır. Bir ışık yanarsa ya da ses duyarsan bana anlat. Motorun içindeki verileri ve arıza kodlarını ise cihaz olmadan göremem.` };
      }
      if (/(hangi|nasil bir|ne tur) (obd\w* ?)?(cihaz|obd)|obd\w* (cihazi )?(nedir|ne ise|ne demek|nereden|ne kadar|tavsiye|oner)/.test(p) && !/kart|modul/.test(p)) return { say: 'OBD2 cihazı, direksiyonun altındaki girişe takılan küçük bir parça. Bluetooth LE destekleyen, ELM327 uyumlu olanı al, hem Android hem iPhone ile çalışır. Çoğunlukla 2001 sonrası benzinli ve 2004 sonrası dizel arabalarda çalışır. Takınca motorun verilerini ve arıza kodlarını da okurum.' };
      // Servisin söylediği kod: "P0221 ne demek"
      const m = /\b([pbcu]) ?(\d) ?([\da-f]) ?([\da-f]) ?([\da-f])\b/.exec(p);
      if (m && g.dtcInfo) {
        const kod = (m[1] + m[2] + m[3] + m[4] + m[5]).toUpperCase(), f = g.dtcInfo(kod);
        return { say: `${kod} kodu: ${f.text}. ${f.why ? `En sık nedenleri: ${f.why}. ` : ''}${f.advice}` };
      }
      if (!this.x.bagli() && /\b(motor|check|cek) ?(engine )?(isi[gk]|lamba|ikaz)\w*|ariza (isi[gk]|lamba)\w*/.test(p) && !/\b(sil|sondur|temizle)/.test(p)) return { say: `${MOTOR.ne} ${/yanip son/.test(p) ? 'Yanıp sönüyorsa ciddidir: gazı azalt, güvenli bir yerde dur ve motoru zorlama.' : MOTOR.yap}`, konu: MOTOR };
      return null;
    }
  }
  Object.assign(g, { Surus, Cihazsiz, IKAZ_ISIKLARI: ISIKLAR, BELIRTILER: BELIRTI });
})(typeof window !== 'undefined' ? window : globalThis);
