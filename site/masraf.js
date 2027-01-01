// Yakıt dışındaki araç masrafları ve aylık özet. Hepsi telefonda kalır.
(function (g) {
  const TUR = [['otopark', 'otopark', /otopark|park (para|ucret)/], ['yikama', 'yıkama', /yika/], ['gecis', 'köprü ve otoyol', /\b(hgs|ogs|kopru|otoyol|otoban|gecis)/], ['sigorta', 'sigorta', /sigorta|kasko/], ['vergi', 'vergi ve muayene', /vergi|mtv|muayene/], ['ceza', 'ceza', /ceza/], ['lastik', 'lastik', /lasti[kg]/],
    ['bakim', 'bakım ve tamir', /bakim|tamir|usta|servis|yag|filtre|balata|buji|aku|parca|disk|triger|debriyaj|antifriz/], ['diger', 'diğer', /masraf|arabaya|araca|arabam icin/]];
  const ay = (t, b) => { const d = new Date(t); return +new Date(d.getFullYear(), d.getMonth() - b, 1); };
  class Masraf {
    // yakit(geri) -> { n, tl }
    constructor(depo, yakit, now) { this.depo = depo; this.yakit = yakit; this.now = now || Date.now; }
    get list() { return this.depo.get('masraf') || []; }
    ekle(tur, tl) { this.depo.set('masraf', [{ t: this.now(), tur, tl }, ...this.list].slice(0, 500)); }
    sil(i) { const l = this.list.slice(), x = l.splice(i, 1)[0]; this.depo.set('masraf', l); return x; }
    ozet(geri = 0) {
      const t = this.now(), a = ay(t, geri), b = ay(t, geri - 1), by = {}; this.list.filter(x => x.t >= a && x.t < b).forEach(x => { by[x.tur] = (by[x.tur] || 0) + x.tl; });
      const y = this.yakit(geri), L = TUR.filter(k => by[k[0]]).map(k => [k[1], by[k[0]]]); if (y.tl) L.push(['yakıt', y.tl]);
      L.sort((x, z) => z[1] - x[1]); return { toplam: L.reduce((s, x) => s + x[1], 0), L };
    }
    metin(geri = 0) {
      const o = this.ozet(geri), w = geri ? 'Geçen ay' : 'Bu ay', s = g.sayiYaz; if (!o.L.length) return `${w} için masraf kaydı yok. "Otoparka 150 lira verdim" gibi söyle, yazarım.`;
      const e = geri ? 0 : this.ozet(1).toplam;
      return `${w} arabaya ${s(o.toplam)} lira harcadın. ${(t => t[0].toLocaleUpperCase('tr') + t.slice(1))(o.L.map(x => `${x[0]} ${s(x[1])}`).join(', '))}.${e ? ` Geçen ayın toplamı ${s(e)} liraydı.` : ''}`;
    }
    komut(p0) {
      const p = g.rakam ? g.rakam(p0) : p0;
      if (/(masraf|gider)\w* (ozet|toplam|ne kadar|kac|goster)|(ne kadar|kac (lira|para|tl)) (masraf|harca)\w*|(aylik|toplam) masraf/.test(p) && !/yakit|benzin|mazot|lpg/.test(p)) return () => ({ say: this.metin(/gecen ay/.test(p) ? 1 : 0) });
      if (/son masraf\w* (sil|iptal)/.test(p)) return () => { const x = this.sil(0); return { say: x ? `Son masrafı sildim, ${g.sayiYaz(x.tl)} liraydı.` : 'Silinecek masraf yok.' }; };
      const m = /(\d[\d.]*) ?(lira|tl)/.exec(p); if (!m || !/verdim|odedim|harcadim|tuttu|yaptirdim|degistirdim|taktirdim|aldim|yikattim|yaz\b/.test(p) || /benzin|mazot|motorin|lpg|yakit|depo/.test(p)) return null;
      const k = TUR.find(x => x[2].test(p)), tl = +m[1].replace(/\./g, ''); if (!k) return null;
      return () => { if (!(tl >= 1 && tl <= 1000000)) return { say: 'Tutarı doğru anlayamadım, bir daha söyler misin?', listen: true }; this.ekle(k[0], tl); return { say: `Yazdım, ${k[1]} için ${g.sayiYaz(tl)} lira. Bu ay toplam ${g.sayiYaz(this.ozet().toplam)} lira oldu.` }; };
    }
    peek(p) { return !!this.komut(p); }
    talk(p) { const f = this.komut(p); return f ? f() : null; }
  }
  Object.assign(g, { Masraf, MASRAF_TUR: TUR });
})(typeof window !== 'undefined' ? window : globalThis);
