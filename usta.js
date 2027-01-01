// Ustayı ve otoparkı bulma. Masrafsız, güvenilir bir puan ya da fiyat kaynağı yok: en ucuz ya da en iyi diye iddia edilmez, haritadaki puana yönlendirilir.
(function (g) {
  const plain = g.plainTr, info = g.dtcInfo;
  // Arıza koduna göre genelde hangi usta bakar
  const KOD = [
    [/^P0(7|8|9)/, 'şanzıman ustası'], [/^P04[23]/, 'egzoz ve katalizör servisi'], [/^P0(11[5-9]|12[568]|217|48)/, 'oto radyatör ustası'], [/^P03/, 'oto motor servisi'],
    [/^P0(1|2[0-46]|3[3-4]|5[6-9]|6)|^[UB]/, 'oto elektrik ustası'], [/^P02/, 'oto motor servisi'], [/^C/, 'fren ve ABS servisi']
  ];
  const SOZ = [
    [/\bklima/, 'oto klima servisi'], [/lastik|jant|balans/, 'lastikçi'], [/kaporta|boya|cizik|gocuk|tampon/, 'oto kaporta ve boya'], [/sanziman|vites|debriyaj/, 'şanzıman ustası'], [/\bfren|balata/, 'fren servisi'],
    [/\baku/, 'akücü'], [/elektri|mars|sarj|sensor|beyin|\bfar\b/, 'oto elektrik ustası'], [/egzoz|katalizor/, 'egzoz ve katalizör servisi'], [/radyator|hararet|su kacir/, 'oto radyatör ustası'], [/\bcam(ci)?\b/, 'oto cam servisi'], [/rot|amortisor|suspansiyon/, 'rot balans ve ön düzen servisi'], [/motorcu/, 'oto motor servisi']
  ];
  const UYARI = 'Puanı yüksek ve yorumu çok olanı seç, gitmeden arayıp fiyat sor. Hangisinin ucuz ya da güvenilir olduğunu ben bilemem.';
  class Usta {
    // x: { faults() -> kodlar, araba() -> "Fiat Egea 2018" ya da '', values() -> ["Motor sıcaklığı 90 derece"] }
    constructor(x) { this.x = x; }
    tur(p) {
      const s = SOZ.find(k => k[0].test(p)); if (s) return { q: s[1], why: '' };
      const l = this.x.faults().map(info).sort((a, b) => b.level - a.level)[0], k = l && KOD.find(r => r[0].test(l.code));
      return k ? { q: k[1], why: `Arabandaki ${l.code} arızasına genelde ${k[1]} bakar. ` } : { q: 'oto servis', why: '' };
    }
    match(p) {
      if (/\b(nasil|neden)\b/.test(p) && !/nasil bulurum/.test(p)) return null;
      if (/(bos )?park yer(i|leri) (bul|ari|lazim|var mi|goster)|otopark\w* (bul|ari|lazim|goster|var mi)|(uygun|ucuz|guvenli) (\w+ )?otopark|nereye park (ed|et)(e|ebilir|ey)/.test(p) && !/ettim|etmis/.test(p)) return () => ({ say: 'Yakındaki otoparkları haritada açıyorum. Boş yer olup olmadığını ve ücretini ben göremiyorum, girmeden tabelaya bak.', act: { type: 'mapSearch', q: 'otopark' } });
      if (/usta\w* (ne diye|ne soyle|goster|gonder|anlat|ozet|icin ozet)|ariza ozeti\w* (gonder|hazirla|paylas)|ozet\w* usta/.test(p)) return () => this.ozet();
      if (/(tamirci|\busta|servis|elektrikci|sanzimanci|lastikci|egzozcu|kaportaci|radyatorcu|klimaci|frenci|akucu|motorcu)\w*/.test(p) && !/en yakin|servise git|servis (zamani|isigi|lambasi|bakimi)/.test(p) && /\b(bul\w*|oner\w*|lazim|ariyorum|goster\w*|uygun|guvenilir|ucuz|iyi|hangi|ara\b|nereye|gerek)/.test(p)
        || /(nereye|kime|hangi usta\w*|hangi servis\w*) (goster|gotur|gid|yaptir)/.test(p)) return () => this.bul(p);
      return null;
    }
    peek(p) { return !!this.match(p); }
    talk(p) { const f = this.match(p); return f ? f() : null; }
    bul(p) { const t = this.tur(p); return { say: `${t.why}Yakındakileri haritada açıyorum: ${t.q}. ${UYARI}`, act: { type: 'mapSearch', q: t.q } }; }
    /** Arıza anlatıldıktan sonra işi sürdürmek için: {soru, evet} */
    sonraki() { const l = this.x.faults().map(info); if (!l.some(f => f.level >= 2)) return null; return { soru: 'Yakındaki ustaları haritada göstereyim mi?', evet: () => this.bul('') }; }
    ozet() {
      const F = this.x.faults().map(info); if (!F.length) return { say: 'Kayıtlı arıza görmüyorum, ustaya gönderecek bir özet yok. Arabada duyduğun sesi ya da gördüğün ışığı anlatman yeter.' };
      const a = this.x.araba(), L = ['Merhaba, aracımda şu arıza kodları var:' + (a ? ` (${a})` : ''), ...F.map(f => `- ${f.code}: ${f.text}`), ...(this.x.values().length ? ['Şu anki değerler: ' + this.x.values().join(', ')] : []), 'Bakması ne kadar tutar? Parça değişmeden önce ölçüm yapılmasını istiyorum.'];
      return { say: 'Ustaya gönderecek özeti hazırladım: arıza kodları, aracın ve fiyat sorusu. Kime göndereceğini ekrandan seç.', act: { type: 'share', title: 'Ustaya gönder', q: L.join('\n') } };
    }
  }
  Object.assign(g, { Usta });
})(typeof window !== 'undefined' ? window : globalThis);
