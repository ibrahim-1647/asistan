// Gelen mesajı sesle okuma, sesle cevap ve yeni mesaj. Mesajlar yalnızca telefonda kalır: kaydedilmez, sohbete verilmez.
// Hiçbir mesaj, şoför okunan metni açıkça onaylamadan gönderilmez.
(function (g) {
  const plain = g.plainTr;
  const YES = /\b(evet|olur|tamam|gonder|yolla|onayliyorum|aynen|dogru)\b/, NO = /\b(hayir|iptal|vazgec\w*|gonderme\w*|yollama\w*|okuma|yok|istemiyorum|bosver|kalsin|sonra|sus|yazma)\b/;
  const KOD = /(kod|sifre|parola|dogrulama|onay|guvenlik)/;

  /** "Ayşe'ye mesaj yaz geliyorum" -> {names: [...], text, reply}; rehberde denenecek adlar uzundan kısaya. */
  function mesajKime(t) {
    const m = /^(?:bana )?(.+?)\s+(?:whats ?app(?:'?tan)?\s+|sms\s+)?(mesaj|cevap)\w*\s+(?:yaz|at|gönder|yolla)(?:ar mısın|ır mısın|sana|ıver|iver)?(?:[\s:,]+(.*))?$/i.exec(t.trim().replace(/[.!?]+$/, ''));
    if (!m || m[1].split(' ').length > 4) return null;
    const w = m[1].trim(), cut = /^(.+)['’][a-zçğıöşü]+$/i.exec(w), names = [];
    if (cut) names.push(cut[1]);
    else {
      if (!/[ae]$/i.test(w)) return null;
      const a = w.slice(0, -1), hard = { d: 't', b: 'p', c: 'ç', ğ: 'k' }[a.slice(-1).toLowerCase()];
      names.push(a); if (hard) names.push(a.slice(0, -1) + hard); if (/[yn]$/i.test(a)) names.push(a.slice(0, -1));
    }
    return { names: names.filter(x => x.length > 1), text: (m[3] || '').trim().replace(/\s+(de|diye yaz|yaz|diye)$/i, ''), reply: m[2].toLowerCase() === 'cevap', app: /\bsms\b/i.test(t) ? 'sms' : 'whatsapp' };
  }

  class Mesaj {
    constructor() { this.queue = []; this.seen = []; this.now = null; this.stage = ''; this.draft = ''; }
    /** m: {id, from, app, text, can}. Aynı kişiden peş peşe gelenler tek habere toplanır. */
    gelen(m) {
      const last = [...this.queue, ...(this.stage === 'offer' ? [this.now] : [])].find(x => x.id === m.id);
      if (last) { last.texts.push(m.text); last.can = m.can; } else this.queue.push({ id: m.id, from: m.from, app: m.app, can: m.can, texts: [m.text] });
      if (this.queue.length > 20) this.queue.shift();
    }
    get busy() { return !!this.stage; }
    /** Sıradaki mesaj için söylenecek söz. */
    siradaki() {
      const m = this.queue.shift();
      if (!m) return null;
      this.seen = [m, ...this.seen.filter(x => x !== m && x.id !== m.id)].slice(0, 10);
      this.now = m; this.stage = 'offer';
      return { say: m.from ? `${m.from} ${m.texts.length > 1 ? `${m.texts.length} mesaj` : 'mesaj'} gönderdi. Okuyayım mı?` : 'Yeni mesaj var. Okuyayım mı?', listen: true };
    }
    oku() {
      const m = this.now;
      const body = m.texts.slice(-5).map(t => KOD.test(plain(t)) && /\d{4,}/.test(t) ? 'Güvenlik kodu içeren bir mesaj, sesli okumuyorum' : t.replace(/https?:\/\/\S+/g, 'bir bağlantı').slice(0, 400)).join('. ');
      this.stage = m.can ? 'ask' : '';
      return { say: `${m.from ? m.from + ' diyor ki' : 'Mesajda şöyle yazıyor'}: ${body}.`.replace(/([.!?])\.$/, '$1') + (m.can ? ' Cevap yazayım mı?' : ''), listen: m.can };
    }
    yaz(text) { this.draft = text; this.stage = 'confirm'; return { say: `${this.now.from ? this.now.from + ' için şunu' : 'Şunu'} yazdım: ${text}. Göndereyim mi?`, listen: true }; }
    sor() { this.stage = 'dictate'; return { say: 'Söyle, yazıyorum.', listen: true }; }
    bitir(say) { this.stage = ''; this.draft = ''; return { say }; }
    /** Konuşma sürerken söylenen. Sonuç: {say, listen} ya da {send} */
    duy(text) {
      const p = plain(text), st = this.stage;
      if (st === 'dictate') {
        if (/^(iptal|vazgectim|vazgec|gonderme|bosver)$/.test(p)) return this.bitir('Tamam, yazmadım.');
        return text.trim() ? this.yaz(text.trim()) : this.sus();
      }
      if (st === 'confirm') {
        if (/degistir|yeniden|bastan|yanlis|duzelt|oyle degil/.test(p)) return this.sor();
        if (NO.test(p)) return this.bitir('Tamam, göndermedim.');
        if (/tekrar|bir daha|oku/.test(p)) return this.yaz(this.draft);
        if (YES.test(p) && p.split(' ').length <= 4) { const s = { ...this.now, text: this.draft }; this.stage = ''; this.draft = ''; return { send: s }; }
        return { say: 'Gönder, değiştir ya da iptal de.', listen: true };
      }
      if (/tekrar|bir daha/.test(p) && st === 'ask') return this.oku();
      const c = /^(?:evet )?(?:cevap|ona|şunu|sunu)?\s*(?:yaz|de ki)[\s:,]+(.+)$/i.exec(text.trim());
      if (st === 'ask' && c) return this.yaz(c[1].trim());
      if (NO.test(p)) return this.bitir('Tamam.');
      if (YES.test(p) || /\b(oku|yaz|cevapla)\b/.test(p)) return st === 'offer' ? this.oku() : this.sor();
      this.stage = ''; return null; // başka bir şey istedi
    }
    /** Ses gelmedi. */
    sus() { const st = this.stage; this.stage = ''; this.draft = ''; return st === 'confirm' || st === 'dictate' ? { say: 'Duyamadım, mesajı göndermedim.' } : null; }
    /** Yeni mesaj ya da son mesaja cevap için kişi belli olunca. */
    baslat(to, text) { this.now = to; return text ? this.yaz(text) : this.sor(); }
    /** Bu addan gelmiş, sesle cevaplanabilen son mesaj. */
    bul(names) { const n = names.map(plain); return this.seen.concat(this.queue).find(m => m.can && n.some(x => plain(m.from) === x || plain(m.from).split(' ')[0] === x)) || null; }
  }
  Object.assign(g, { Mesaj, mesajKime });
})(typeof window !== 'undefined' ? window : globalThis);
