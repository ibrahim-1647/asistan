// Uygulama içi satış: paketler, hangi özelliğin hangi pakette olduğu, satın alma akışı.
// Paketler paketler.js dosyasından, ödeme Odeme parçasından gelir; satış yolu seçilince yalnızca Odeme değişir.
(function (g) {
  const plain = s => g.plainTr(s);
  // Deneme ödemesi: para çekmez, kart sormaz. Google Play bağlanınca yerine aynı biçimde bir parça gelir:
  // { deneme: false, al(paket) -> {ok, iptal, no}, geri() -> [paket kimliği], yonet(paket) -> mağazanın abonelik sayfası }.
  // al, mağaza satın almayı doğrulayıp onayladıktan sonra dönmeli; bekleyen ödemede ok false olmalı.
  const DenemeOdeme = {
    deneme: true, ad: 'Deneme ödemesi',
    async al(paket) { return { ok: true, no: 'DENEME-' + paket.id }; },
    async geri() { return []; }
  };
  const AD = { sohbet: 'Her konuda sohbet', kural: 'Kendi kuralların', mesaj: 'Mesajları sesle okuma', arama: 'Aramaları sesle yönetme', gecmis: 'Yolculuk geçmişi', teshis: 'Adım adım arıza bulma', ariza_gecmisi: 'Arıza geçmişi', usta_ozeti: 'Ustaya gönderilecek özet', masraf_ozeti: 'Aylık masraf özeti', gider: 'Yakıt gideri', bakim: 'Bakım takvimi', usta: 'Usta ve otopark bulma', sesler: 'Ek sesler' };
  const para = n => String(Math.round(n * 100) / 100).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const fiyat = k => (k.tur === 'ay' ? 'ayda ' : k.tur === 'yil' ? (k.yenilenir ? 'yılda ' : '12 ay için ') : 'bir kez ') + para(k.fiyat) + ' TL';
  // Açılış fiyatı: eski fiyat gibi gösterilmez, yalnızca sonra ne olacağı yazılır (üstü çizili fiyat ve indirim sözü yok).
  const acilis = k => k.acilis && k.acilis.sonra > k.fiyat ? `Açılış fiyatı ${para(k.fiyat)} TL. ${k.acilis.adet} müşteriden sonra ${para(k.acilis.sonra)} TL.` : '';
  const soyle = k => acilis(k) ? `${k.ad}, bir kez ödenir. ${acilis(k)}` : `${k.ad}, ${fiyat(k)}.`;
  const DENE = 14 * 86400000, SUS = 30 * 86400000;
  const gecerli = k => k && /^[a-z0-9_-]+$/.test(k.id) && k.ad && k.fiyat > 0 && /^(tek|ay|yil)$/.test(k.tur);

  /* x: { get, set, hareket() -> 'dur' | 'git' | '?', ac(paket) -> onay ekranını aç, liste() -> paket sayfasını aç, degisti() } */
  class Magaza {
    constructor(x, paketler, odeme) { this.x = x; this.odeme = odeme || DenemeOdeme; this.list = (paketler || []).filter(gecerli).map(k => ({ icerik: [], ozellik: [], soz: [], kisa: '', ...k, ozellik: (k.ozellik || []).filter(o => AD[o]) })).filter(k => this.odeme.deneme || !(k.hazirDegil && k.hazirDegil.length)); this.son = null; this.bekleyen = null; this.soru = null; this.teklifAt = 0; }
    get alinan() { return this.x.get('alinan') || {}; }
    /** Denemede her şey açıktır; "satıştaki gibi" açılırsa kilitler gerçekten işler. */
    get kilitli() { return !this.odeme.deneme || this.x.get('satisProva') === true; }
    var(id) { const a = this.alinan; return !!a[id] || this.list.some(k => a[k.id] && (k.icerir || []).includes(id)); }
    /** Gerçek satışta 14 günlük deneme bitti ve temel alınmadıysa yalnızca güvenlik özellikleri açık kalır. */
    suresiBitti(now = Date.now()) { if (this.odeme.deneme || !this.list.some(k => k.id === 'temel') || this.var('temel')) return false; let t = this.x.get('ilkGun'); if (!t) { t = now; this.x.set('ilkGun', t); } return now - t > DENE; }
    paketi(oz) { return this.list.filter(k => k.ozellik.includes(oz)); }
    acik(oz) { const L = this.paketi(oz); return !this.kilitli || !L.length || L.some(k => this.var(k.id)); }
    /** Kilitli özellik istendi: kısa söz, fiyat ve nasıl alınacağı. Satın almayı kendiliğinden başlatmaz. */
    teklif(oz) {
      const k = this.paketi(oz).sort((a, b) => a.fiyat - b.fiyat)[0]; this.son = k.id;
      if (Date.now() - ((this.x.get('paketSus') || {})[k.id] || 0) < SUS) return { say: `${AD[oz]} ${k.ad} paketinde, o şu an sende yok.` };
      this.teklifAt = Date.now(); return { say: `${AD[oz]} ${k.ad} paketinde, ${fiyat(k)}. İstersen "bunu satın al" de, istemezsen diğer her şey çalışmaya devam eder.`, listen: true, satis: true };
    }
    bul(p) {
      const L = this.list.map(k => ({ k, a: [k.ad, k.id, ...k.soz].map(plain).filter(a => a && (' ' + p + ' ').includes(' ' + a) ) })).filter(e => e.a.length).sort((a, b) => Math.max(...b.a.map(s => s.length)) - Math.max(...a.a.map(s => s.length)));
      return L[0] ? L[0].k : null;
    }
    peek(p) { return !!this.komut(p) || !!this.soru; }
    komut(p) {
      if (!this.list.length) return null;
      if (/(satin aldiklarim\w*|aldigim paket\w*) (geri|yukle|getir)|satin almalari (geri|yukle)/.test(p)) return 'geri';
      if (/\b(abonelig\w*|paket\w*) (iptal|birak|sonlandir)|abonelikten (cik|ayril)/.test(p)) return 'iptal';
      if (/\bsatin (al|alayim|alabilir|almak)|\bpaket\w* (al|alayim|almak)\b|abone (ol|olayim|olmak)/.test(p) || (this.son && /^(bunu|onu) al$/.test(p))) return 'al';
      if (/\b(paketler\w*|abonelikler\w*)\b.*(ne|neler|goster|say|ac|kac|var|fiyat)|^(paketler|abonelikler|magaza)$|(paket\w*|abonelik\w*|uygulama\w*) (ne kadar|kac (lira|para|tl)|fiyat)|hangi paket/.test(p)) return 'liste';
      return null;
    }
    talk(p) {
      if (this.soru) { const k = this.list.find(x => x.id === this.soru); this.soru = null; if (/^(evet|duruyor|durdum|duruyorum|park)/.test(p)) return this.onay(k); if (/hayir|yok|suruyorum|gidiyor/.test(p)) { this.bekleyen = k.id; return { say: 'Tamam, sonra bakarız. Durunca "bunu satın al" de.' }; } }
      if (this.son && Date.now() - this.teklifAt < 60000 && /^(hayir|istemiyorum|istemem|gerek yok|yok)\b/.test(p)) { this.teklifAt = 0; this.x.set('paketSus', { ...(this.x.get('paketSus') || {}), [this.son]: Date.now() }); return { say: 'Tamam, bir ay önermem.' }; }
      const is = this.komut(p); if (!is) return null;
      if (is === 'geri') return { say: 'Satın aldıklarını kontrol ediyorum.', is: 'geri' };
      if (is === 'iptal') { const A = this.list.filter(k => k.tur !== 'tek' && this.var(k.id)); return { say: A.length ? `${A.map(k => k.ad).join(', ')} aboneliğin açık. İptal için paket sayfasını açıyorum, araç dururken oradan bırakabilirsin.` : 'Açık bir aboneliğin yok.', is: A.length ? 'sayfa' : '' }; }
      const k = this.bul(p) || (is === 'al' && this.son && this.list.find(x => x.id === this.son)) || (is === 'al' && this.list.length === 1 && this.list[0]) || null;
      if (is === 'liste' && !k) { this.son = null; return { say: `${this.list.map(x => `${x.ad}, ${fiyat(x)}${this.var(x.id) ? ', sende var' : ''}`).join('. ')}. Hangisini merak ediyorsan adını söyle.`, is: 'sayfa', listen: true }; }
      if (is === 'al' && !k) return { say: `Hangi paketi istersin? ${this.list.map(x => x.ad).join(', ')}.`, listen: true };
      this.son = k.id;
      if (this.var(k.id)) return { say: `${k.ad} sende zaten açık.` };
      if (is === 'liste') return { say: `${soyle(k)} ${k.kisa} Almak istersen "bunu satın al" de.`, listen: true };
      return this.iste(k);
    }
    /** Fiyatı söyler, onayı ekranda ve araç dururken alır. Sesle onay para harcamaz. */
    iste(k) {
      const e = k.gerekir && !this.var(k.gerekir) && this.list.find(x => x.id === k.gerekir); if (e) { this.son = e.id; return { say: `${k.ad} paketi için önce ${e.ad} gerekiyor. ${soyle(e)} Önce onu almak istersen "bunu satın al" de.`, listen: true }; }
      const h = this.x.hareket(); if (h === 'git') { this.bekleyen = k.id; return { say: `${soyle(k)} Ödemeyi sürerken yapmayalım. Araç durunca onay ekranını açarım.` }; }
      if (h === '?') { this.soru = k.id; return { say: `${soyle(k)} Araç şu an duruyor mu?`, listen: true }; }
      return this.onay(k);
    }
    onay(k) {
      this.bekleyen = null; return { say: `${soyle(k)} ${k.tur !== 'tek' && k.yenilenir ? 'Sen bırakana kadar yenilenir. ' : ''}Onay ekranını açıyorum, istersen oradan onayla.`, is: 'onay', paket: k.id };
    }
    /** Sürerken istenen satın alma: araç durunca bir kez. */
    durdu() { if (!this.bekleyen || this.x.hareket() !== 'dur') return null; const k = this.list.find(x => x.id === this.bekleyen); this.bekleyen = null; return k && !this.var(k.id) ? k : null; }
    async al(id) {
      const k = this.list.find(x => x.id === id); if (!k) return { ok: false, say: 'Bu paketi bulamadım.' };
      if (this.var(id)) return { ok: true, say: `${k.ad} sende zaten açık.` };
      if (k.gerekir && !this.var(k.gerekir)) return { ok: false, say: `Önce ${(this.list.find(x => x.id === k.gerekir) || { ad: k.gerekir }).ad} paketini alman gerekiyor.` };
      if (this.x.hareket() === 'git') return { ok: false, say: 'Önce aracı güvenli bir yerde durdur.' };
      if (this.surer) return { ok: false, say: 'Bir satın alma zaten sürüyor.' };
      this.surer = true;
      try {
        const r = await this.odeme.al(k);
        if (!r || !r.ok) return { ok: false, say: r && r.iptal ? 'Satın almadan vazgeçtin, para çekilmedi.' : 'Ödeme tamamlanamadı, paket açılmadı.' };
        this.yaz(id, r.no); return { ok: true, say: `${k.ad} açıldı.${this.odeme.deneme ? ' Bu bir denemeydi, para çekilmedi.' : ''}` };
      } catch (e) { return { ok: false, say: 'Ödeme tamamlanamadı, paket açılmadı.' }; } finally { this.surer = false; }
    }
    yaz(id, no) { this.x.set('alinan', { ...this.alinan, [id]: { no: no || '', t: Date.now() } }); this.x.degisti && this.x.degisti(); }
    birak(id) { const a = { ...this.alinan }; delete a[id]; this.x.set('alinan', a); this.x.degisti && this.x.degisti(); }
    async geri() { let L = []; try { L = await this.odeme.geri(); } catch (e) { return { say: 'Satın aldıklarına bakamadım, internetini kontrol et.' }; } L.filter(i => this.list.some(k => k.id === i)).forEach(i => this.yaz(i)); const n = L.length || Object.keys(this.alinan).length; return { say: n ? 'Satın aldıkların açık.' : 'Daha önce satın alınmış bir paket bulamadım.' }; }
  }
  Object.assign(g, { Magaza, DenemeOdeme, paketFiyat: fiyat, paketAcilis: acilis, OZELLIK_AD: AD });
})(typeof window !== 'undefined' ? window : globalThis);
