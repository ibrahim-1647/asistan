// Asistan kullanıcıyı tanır: denettirerek tanıtım, seyrek kısa sorular, öğretilen sözler, anlaşılmayan sözler ve istekler.
// Hepsi telefonda kalır, Menü'deki "Beni tanı" sayfasından görülür ve silinir. Rapora ancak kullanıcı işaretlerse girer.
(function (g) {
  const plain = g.plainTr, GUN = 86400000;
  const EVET = /^(evet|olur|tamam|isterim|hadi|tabi\w*|anlat|devam|gec|siradaki|dogru|ogren|basla|dene|kaydet|yaz)\b/;
  const HAYIR = /\b(hayir|yok|istemiyorum|istemem|sonra|yeter|dur|sus|birak|bosver|gerek|degil|olmaz)\b/;
  const buyuk = s => s.trim().split(/\s+/).map(x => x.charAt(0).toLocaleUpperCase('tr') + x.slice(1).toLocaleLowerCase('tr')).join(' ');
  const temiz = s => s.replace(/["“”.,!?]/g, '').replace(/\s+/g, ' ').trim();
  // Telefon numarası, plaka ve uzun sayı notlara girmesin.
  const gizle = s => s.replace(/\b\d{2}\s?[A-Za-zÇĞİÖŞÜçğıöşü]{1,3}\s?\d{2,4}\b/g, '(plaka)').replace(/\d(?:[\s-]?\d){5,}/g, '(numara)').slice(0, 200);

  /* x: { help, get, set, connected(), chat(), form(), setForm(f), tune(tür, yön) -> söz ya da null, yol(p) -> acil/yolda yardım sözü mü } */
  class Tanis {
    constructor(x, now) { this.x = x; this.now = now || Date.now; const d = x.get('ben') || {}; this.d = { ad: '', soz: [], eksik: [], istek: [], sor: {}, sayi: 0, ...d }; this.flow = null; this.miss = null; }
    save() { this.x.set('ben', this.d); }
    wipe() { this.d = { ad: '', soz: [], eksik: [], istek: [], sor: {}, sayi: 0 }; this.flow = null; this.miss = null; this.save(); }
    get ad() { return this.d.ad; }

    /* Tanıtım */
    turlar() {
      const H = this.x.help, L = [], ekle = (id, say, dene) => { const k = H.get(id); if (k) L.push({ id, say, dene: H.eksik(id) ? null : dene }); };
      ekle('ariza', 'Arabanın arızalarını okur, nedenini ve ne yapman gerektiğini anlatırım.', 'Arabada arıza var mı');
      ekle('hava', 'Havaya bakıp arabada klimayı kaç dereceye ayarlayacağını söylerim.', 'Hava nasıl');
      ekle('yer', 'Yol tarifi açar, yakındaki benzinliği, servisi ya da hastaneyi bulurum.', null);
      ekle('arama', 'Telefonun çalınca arayanı söylerim, sen aç ya da meşgule at dersin.', null);
      ekle('mesaj', H.get('mesaj') ? H.get('mesaj').nasil : '', null);
      ekle('yakit', 'Yakıt giderini ve bakım tarihlerini tutarım.', 'Bu ay benzine ne kadar verdim');
      ekle('kaza', 'Kaza olursa ya da yolda kalırsan ne yapacağını sırayla anlatırım.', null);
      ekle('ses', 'Sesimi sen seçersin, kadın ya da erkek.', 'Erkek sesi istiyorum');
      L.push({ id: 'ogret', say: 'Bana kendi sözlerini de öğretebilirsin. Örneğin, yola çıkıyorum deyince müzik aç de. Bundan sonra öyle anlarım.', dene: null });
      return L;
    }
    basla(i = 0) { this.d.sor.tur = this.now(); this.d.tur = i; this.save(); return this.adim(i === 0 ? 'Kısa kısa anlatayım. Geçmek için geç, bırakmak için yeter de. ' : ''); }
    adim(pre = '') {
      const L = this.turlar(), i = this.d.tur || 0, a = L[i];
      if (!a) { this.flow = null; this.d.tur = 0; this.d.turBitti = true; this.save(); return { say: pre + 'Hepsi bu kadar. Unutursan "ne yapabilirsin" ya da "bunu nasıl yapacağım" de.' }; }
      this.d.tur = i + 1; this.save(); this.flow = { k: 'tur' };
      const e = this.x.help.eksik(a.id);
      return { say: pre + a.say + (a.dene ? ` Şimdi dene, "${a.dene}" de.` : (e ? ` Bunun için bir ayar eksik, onu sonra Nasıl yapılır sayfasından açarsın.` : '') + ' Devam edeyim mi?'), listen: true };
    }
    /** Tanıtımda kullanıcı bir komut denediyse, cevaptan sonra tanıtıma dönmek için. */
    bekliyor(p) { return !!this.flow && this.flow.k === 'tur' && !EVET.test(p) && !HAYIR.test(p); }
    sonra(ok = true) { this.flow = { k: 'tur' }; return { say: (ok ? 'Bu kadar kolay. ' : '') + (this.d.tur >= this.turlar().length ? 'Son bir şey daha anlatayım mı?' : 'Sıradakine geçeyim mi?'), listen: true }; }

    /* Sorular: günde en çok bir tane, "sonra" denirse üç gün sus. Dururken çağrılır (app.js denetler). */
    soru() {
      const d = this.d, t = this.now(), S = d.sor;
      if (d.sessiz || this.flow) return null;
      if (!S.tur && !d.turBitti) { S.tur = S.son = t; this.save(); this.flow = { k: 'teklif' }; return { say: `Merhaba${d.ad ? ' ' + d.ad : ''}. Neler yapabildiğimi öğrenmek ister misin?`, listen: true }; }
      if (t - (S.son || 0) < (d.ertele ? 3 : 1) * GUN || d.sayi < 3) return null;
      const f = this.x.form() || {};
      const L = [
        ['ad', !d.ad, 'Sana nasıl hitap edeyim?'],
        ['araba', !f.make, 'Arabanın markası, modeli ve yılı ne? Örneğin Fiat Egea 2018 de.'],
        ['acilis', !d.acilis, 'Arabaya bağlanınca ilk neyi söyleyeyim? Arıza durumunu mu, havayı mı, yoksa hiçbirini mi?'],
        ['uzun', !d.uzun && this.x.chat(), 'Sohbette cevaplarım kısa mı olsun, ayrıntılı mı?'],
        ['istek', t - (S.istek || 0) > 14 * GUN && d.sayi >= 10, 'Neyi daha iyi yapmamı istersin? Söyle, not alayım.']
      ];
      const q = L.find(([k, ok]) => ok && !(S[k] && t - S[k] < 14 * GUN)); if (!q) return null;
      S[q[0]] = S.son = t; d.ertele = false; d.sayi = 0; this.save(); this.flow = { k: q[0] };
      return { say: q[2], listen: true };
    }
    /** Cevap gelmedi: üsteleme. */
    sus() { const f = this.flow; this.flow = null; if (f && f.k !== 'tur') { this.d.ertele = true; this.save(); } }

    peek(p) { return !!this.flow && (this.flow.k !== 'tur' || !this.bekliyor(p)) || !!this.komut(p, p); }
    talk(p, raw) {
      if (this.flow) {
        const f = this.flow; this.flow = null;
        if (this.x.yol(p)) return null; // kaza, yolda kalma: soru bekler
        const r = this.cevap(f, p, temiz(raw)); if (r) return r;
      }
      const k = this.komut(p, raw); return k ? k() : null;
    }
    cevap(f, p, raw) {
      const d = this.d, no = HAYIR.test(p), yes = !no && EVET.test(p);
      const ertele = () => { d.ertele = true; this.save(); return { say: 'Tamam, sonra konuşuruz.', end: true }; };
      if (/(soru sorma|bir daha sorma)/.test(p)) return null;
      switch (f.k) {
        case 'teklif': if (no) return { say: 'Tamam. Merak edersen "neler yapabildiğini anlat" de.', end: true }; return yes ? this.basla() : null;
        case 'tur': if (no) return { say: 'Tamam, burada bıraktım. Sürdürmek için "tanıtıma devam et" de.', end: true }; return yes ? this.adim() : null;
        case 'ad': {
          if (no) return ertele();
          const a = temiz(raw.replace(/^(bana|benim adım|adım|ismim|ben)\s+/i, '').replace(/\s+(de|diyebilirsin|diye hitap et|diye seslen)$/i, ''));
          if (!a || a.split(' ').length > 2 || /\d/.test(a)) return null;
          this.flow = { k: 'adOnay', v: buyuk(a) }; return { say: `${buyuk(a)}, doğru mu anladım?`, listen: true };
        }
        case 'adOnay': if (yes) { d.ad = f.v; this.save(); return { say: `Memnun oldum ${f.v}.` }; } this.flow = no && !f.iki ? { k: 'ad' } : null; return no ? { say: 'Özür dilerim, tekrar söyler misin? Ekrandan yazman da olur.', listen: true } : null;
        case 'araba': {
          if (no) return ertele();
          const y = /\b(19|20)\d\d\b/.exec(raw), w = temiz(raw.replace(/\b(19|20)\d\d\b.*$/, '').replace(/^(arabam|aracım|benim arabam)\s+/i, '')).split(' ').filter(Boolean);
          if (!y || !w.length || w.length > 6) { if (f.iki || w.length > 6) return null; this.flow = { k: 'araba', iki: true }; return { say: 'Yılıyla birlikte söyler misin? Örneğin Fiat Egea 2018.', listen: true }; }
          const v = { make: buyuk(w[0]), model: w.slice(1).join(' '), year: y[0] }; this.flow = { k: 'arabaOnay', v }; return { say: `${v.make} ${v.model} ${v.year}, doğru mu?`, listen: true };
        }
        case 'arabaOnay': if (yes) { this.x.setForm(f.v); return { say: 'Tamam, aracını yazdım.' }; } return no ? { say: 'Tamam, yazmadım. Menü\'deki Araç raporu sayfasında elle de yazabilirsin.' } : null;
        case 'acilis': {
          const v = /ariza/.test(p) ? 'ariza' : /hava/.test(p) ? 'hava' : /hic|yok|istemi/.test(p) ? 'yok' : null;
          if (!v) return no ? ertele() : null;
          d.acilis = v; this.save(); return { say: v === 'ariza' ? 'Tamam, bağlanınca arıza durumunu söylerim.' : v === 'hava' ? 'Tamam, bağlanınca havayı söylerim.' : 'Tamam, sen sormadan bir şey söylemem. Yalnızca arıza uyarılarını veririm.' };
        }
        case 'uzun': { const v = /kisa/.test(p) ? 'kisa' : /uzun|ayrinti|detay/.test(p) ? 'uzun' : null; return v ? this.boy(v) : no ? ertele() : null; }
        case 'istek': return no && p.split(' ').length < 4 ? ertele() : raw.split(' ').length < 2 ? null : this.not(raw);
        case 'ogren': if (yes) { this.ekle(f.x, f.y); return { say: 'Tamam, öğrendim.' }; } return no ? { say: 'Tamam, öğrenmedim.' } : null;
        case 'dene': if (yes) return { say: '', run: f.y }; return no ? { say: 'Tamam, sen söyleyince yaparım.' } : null;
        case 'sil': if (yes) { this.wipe(); return { say: 'Hakkında öğrendiklerimin hepsini sildim.' }; } return no ? { say: 'Tamam, silmedim.' } : null;
      }
      return null;
    }
    boy(v) { this.d.uzun = v; this.save(); return { say: (v === 'kisa' ? 'Tamam, kısa konuşacağım.' : 'Tamam, daha ayrıntılı anlatacağım.') + (this.x.chat() ? '' : ' Bu ayar, her konuda sohbet açıkken işler.') }; }
    not(t) { const d = this.d; d.istek = [{ t: gizle(t), at: this.now() }, ...d.istek].slice(0, 30); this.save(); return { say: 'Bunu not aldım. Şu an yapamam, sonraki sürüm için. Araç raporunu gönderirken notlarımı da ekle dersen geliştirene ulaşır.' }; }

    /* Kullanıcının kendi başlattığı sözler */
    komut(p, raw) {
      const d = this.d;
      if (/(tanitima devam)/.test(p)) return () => this.basla(Math.max(0, (d.tur || 1) - 1));
      if (/(tanitim (yap|baslat)|kendini tanit|neler yapabildigini (anlat|ogren)|neler yaptigini anlat|tanitimi baslat)/.test(p)) return () => this.basla();
      if (/(bana )?(bir daha )?soru sorma(yi birak)?$/.test(p)) return () => { d.sessiz = true; this.save(); return { say: 'Tamam, bir daha kendiliğimden soru sormam.' }; };
      if (/(hakkimda|benim hakkimda) (ne|neler) biliyor|beni taniyor musun/.test(p)) return () => ({ say: this.ozet() });
      if (/hakkimda\w* (ogrendik\w*|bildik\w*|her sey\w*)? ?(\w+ )?(sil|unut)|ogrendiklerini (sil|unut)/.test(p)) return () => { this.flow = { k: 'sil' }; return { say: 'Adını, tercihlerini, öğrettiğin sözleri ve notları sileceğim. Emin misin?', listen: true }; };
      // "X deyince Y": öğretilen söz. Birden çok iş "ve" ile ayrılır.
      const m = /^(?:ben\s+)?(.+?)\s+(?:deyince|dediğimde|dersem|diyince)\s+(.+)$/i.exec(temiz(raw));
      if (m && !/\b(ne|neden|niye|nasil|neler|mi|mu|olmuyor|calismiyor)\b/.test(p)) {
        const x = m[1].replace(/^hey asistan\s+/i, ''), y = m[2].replace(/\s+(diye anla|demek istiyorum)$/i, '');
        if (plain(y).split(' ').length >= 2 || /^(sus)$/.test(plain(y))) return () => {
          const q = plain(x);
          if (!q || EVET.test(q) || HAYIR.test(q) || this.x.yol(q)) return { say: 'Bu söz başka bir işe ayrılmış, başka bir söz seç.' };
          this.ekle(x, y); this.flow = { k: 'dene', y }; return { say: `Tamam, "${x}" deyince "${y}" demişsin gibi davranacağım. Şimdi bir kez deneyeyim mi?`, listen: true };
        };
      }
      const u = /^(.+?)\s+(?:sözünü|komutunu)\s+(?:unut|sil)$/i.exec(temiz(raw));
      if (u) return () => { const q = plain(u[1]), n = d.soz.length; d.soz = d.soz.filter(s => plain(s.x) !== q); this.save(); return { say: n > d.soz.length ? `"${u[1]}" sözünü unuttum.` : 'Öyle bir söz öğrenmemişim.' }; };
      // Ayar istekleri hemen yapılır
      if (/daha (kisa|az) (konus|cevap|anlat)|cevaplar\w* kisa|kisa (konus|cevap ver)/.test(p)) return () => this.boy('kisa');
      if (/(daha )?(uzun|ayrintili|detayli) (konus|cevap ver|anlat)/.test(p)) return () => this.boy('uzun');
      const T = [[/(daha |biraz )?yavas konus/, 'hiz', -1], [/(daha |biraz )?hizli konus|cabuk konus/, 'hiz', 1], [/(daha |biraz )?(yuksek|sesli|gur) (sesle )?konus/, 'guc', 1], [/(daha |biraz )?(kisik|alcak|sessiz) (sesle )?konus/, 'guc', -1], [/(beni )?daha uzun (sure )?dinle|dinleme sure\w* uzat|sozumu kes(me|iyorsun)/, 'kulak', 1], [/dinleme sure\w* kisalt/, 'kulak', -1]].find(t => t[0].test(p));
      if (T && !/nasil/.test(p)) return () => ({ say: this.x.tune(T[1], T[2]) || 'Bu ayar burada yok.' });
      const a = /^(?:bana|benim adım|adım)\s+(.+?)(?:\s+(?:de|diye seslen|diye hitap et))?$/i.exec(temiz(raw));
      if (a && !/^adim adim/.test(p) && (/^(benim adim|adim) /.test(p) || / (de|diye (seslen|hitap et))$/.test(p)) && a[1].split(' ').length <= 2 && !/\b(bir|sey|ne)\b/.test(plain(a[1]))) return () => { this.flow = { k: 'adOnay', v: buyuk(a[1]), iki: true }; return { say: `${buyuk(a[1])}, doğru mu anladım?`, listen: true }; };
      // Yeni özellik isteği: not alınır, yapılmış gibi söylenmez.
      const w = /^(?:şunu|bunu)?\s*(?:not al|geliştir)[:\s]+(.{6,})$/i.exec(temiz(raw)) || /^(.{6,}?)(?:\s+(?:özelliği\w*))?\s+(?:geliştir|geliştirilsin|diye not al|özelliği (?:ekle|eklensin|olsun))$/i.exec(temiz(raw));
      if (w) return () => this.not(w[1]);
      if (/^(sunu |bunu |kendini )?gelistir(sene|ir misin)?$/.test(p) || /(bir )?(onerim|istegim|sikayetim) var/.test(p)) return () => { this.flow = { k: 'istek' }; return { say: 'Dinliyorum, neyi geliştirmemizi istersin?', listen: true }; };
      return null;
    }
    ekle(x, y) { const q = plain(x); this.d.soz = [{ x: temiz(x), y: temiz(y) }, ...this.d.soz.filter(s => plain(s.x) !== q)].slice(0, 50); this.save(); }
    /** Öğretilen söz söylendiyse yapılacak işler, yoksa null. */
    cevir(text) {
      if (this.flow && /^(ad|araba|istek)$/.test(this.flow.k)) return null;
      const q = plain(text), s = this.d.soz.find(s => plain(s.x) === q); if (s) this.flow = null;
      return s ? s.y.split(/\s+(?:ve|sonra)\s+/i).map(temiz).filter(Boolean).slice(0, 4) : null;
    }

    /** Her cevaptan sonra: anlaşılmayanı biriktir, hemen ardından doğrusu söylendiyse öğrenmeyi öner. */
    gordu(text, bilinmedi, durgun) {
      const d = this.d, t = this.now(), q = plain(text); d.sayi++;
      if (bilinmedi) {
        const m = gizle(temiz(text)); if (m.split(' ').length <= 12) { const o = d.eksik.find(e => plain(e.t) === plain(m)); if (o) o.n++; else d.eksik = [{ t: m, n: 1 }, ...d.eksik].slice(0, 40); }
        this.miss = q.split(' ').length <= 6 ? { t: temiz(text), at: t } : null; this.save(); return null;
      }
      this.save(); const o = this.miss; this.miss = null;
      if (!o || !durgun || this.flow || t - o.at > 45000 || q === plain(o.t) || q.split(' ').length > 6 || EVET.test(q) || HAYIR.test(q) || EVET.test(plain(o.t)) || HAYIR.test(plain(o.t))) return null;
      // Ortak bir kelime yoksa büyük ihtimalle konu değişmiştir, sorma.
      const kok = s => plain(s).split(' ').filter(w => w.length > 3).map(w => w.slice(0, 4)), A = kok(o.t), B = kok(text);
      if (!A.some(w => B.includes(w))) return null;
      this.flow = { k: 'ogren', x: o.t, y: text }; return { say: `Az önce "${o.t}" demiştin. Bundan sonra bunu "${temiz(text)}" diye anlayayım mı?`, listen: true };
    }
    ozet() {
      const d = this.d, L = [], f = this.x.form() || {};
      if (d.ad) L.push(`adın ${d.ad}`); if (f.make) L.push(`araban ${f.make} ${f.model} ${f.year}`);
      if (d.soz.length) L.push(`bana ${d.soz.length} söz öğrettin`); if (d.istek.length) L.push(`${d.istek.length} isteğini not aldım`);
      return L.length ? 'Bildiklerim şunlar: ' + L.join(', ') + '. Hepsi yalnızca bu telefonda, Menü\'deki Beni tanı sayfasından silebilirsin.' : 'Henüz bir şey bilmiyorum. Adını söylemek istersen "adım" deyip söyle.';
    }
    /** Yapay zekâya giden tek tercih cevap boyu; ad ve notlar gitmez. */
    brief() { return this.d.uzun === 'kisa' ? 'Sürücü kısa cevap istiyor: en çok iki kısa cümle.' : this.d.uzun === 'uzun' ? 'Sürücü ayrıntılı cevap istiyor: gerekirse beş altı cümle.' : ''; }
    rapor() {
      const d = this.d, L = [];
      if (d.eksik.length) L.push('Asistanın anlamadıkları:', ...d.eksik.slice(0, 20).map(e => `- ${e.t}${e.n > 1 ? ` (${e.n} kez)` : ''}`));
      if (d.istek.length) L.push('Kullanıcının istekleri:', ...d.istek.slice(0, 15).map(e => '- ' + e.t));
      return L.join('\n');
    }
  }
  Object.assign(g, { Tanis });
})(typeof window !== 'undefined' ? window : globalThis);
