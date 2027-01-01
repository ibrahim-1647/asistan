// Asistanın doğal sesi: Google Gemini'nin konuşma modeli, kullanıcının kendi ücretsiz anahtarıyla.
// Ses geldikçe çalınır. Kota biterse, internet yoksa ya da servis yavaşsa false döner; telefonun kendi sesi konuşur.
(function (g) {
  const MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
  const VOICES = [['Sulafat', 'Sıcak'], ['Achird', 'Samimi'], ['Vindemiatrix', 'Yumuşak'], ['Kore', 'Net'], ['Charon', 'Ağırbaşlı'], ['Puck', 'Neşeli']];
  const URL_ = 'https://generativelanguage.googleapis.com/v1beta/interactions';
  const FIRST = 7000, STALL = 6000;

  class Natural {
    // out: { open(), push(base64), end() -> Promise, stop() }, store: kalıcı kayıt
    constructor({ key, out, store }) {
      this.key = key; this.out = out; this.store = store; this.voice = VOICES[0][0]; this.on = true;
      this.rest = store.get('ttsRest') || {}; this.count = 0; this.err = ''; this.ctl = null;
    }
    model() { return MODELS.find(m => !(this.rest[m] > Date.now())); }
    get usable() { const k = this.key(); return !!(this.out && k && !/^sk-ant-/.test(k)); }
    get ready() { return this.on && this.usable && !!this.model(); }
    pause(m, ms) { this.rest[m] = Date.now() + ms; this.store.set('ttsRest', this.rest); }
    wake() { this.rest = {}; this.store.set('ttsRest', {}); }
    stop() { if (this.ctl) this.ctl.abort(); this.ctl = null; }

    // keep: kısa ve hep aynı cümleleri telefonda sakla, her seferinde kota harcama
    async speak(text, keep) {
      this.stop();
      const ctl = this.ctl = new AbortController(), id = this.voice + '|' + text;
      const saved = keep && this.store.get('ttsClip');
      if (saved && saved.id === id) { this.out.open(); saved.pcm.forEach(b => this.out.push(b)); await this.out.end(); return true; }
      this.out.open(); // ses yolu cevap gelene kadar açılsın, ilk kelime yutulmasın
      for (let m; (m = this.model());) {
        const r = await this.fetch(m, text, ctl);
        if (ctl.signal.aborted && !r.slow) return true; // susturan zaten sesi de kapattı
        if (r.pcm.length) {
          this.count++;
          if (keep && r.done) this.store.set('ttsClip', { id, pcm: r.pcm });
          await this.out.end();
          return true;
        }
        this.err = r.err;
        (r.next ? [m] : MODELS).forEach(x => this.pause(x, r.rest)); // internet ya da anahtar sorunu iki modelde de aynıdır
      }
      this.out.stop();
      return false;
    }

    async fetch(model, text, ctl) {
      const pcm = []; let slow = false, tm;
      const watch = ms => { clearTimeout(tm); tm = setTimeout(() => { slow = true; ctl.abort(); }, ms); };
      watch(FIRST);
      try {
        const r = await fetch(URL_, {
          method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': this.key() },
          body: JSON.stringify({ model, stream: true, store: false, input: [{ type: 'user_input', content: [{ type: 'text', text }] }],
            response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice: this.voice }] } })
        });
        if (!r.ok) {
          const t = await r.text();
          if (r.status === 429) return { pcm, err: 'ücretsiz ses hakkı doldu', next: true, rest: /per.?day/i.test(t) ? 3 * 3600e3 : 90e3 };
          return { pcm, err: 'hata ' + r.status, next: r.status === 404 || r.status >= 500, rest: r.status >= 500 ? 60e3 : 600e3 };
        }
        const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', bad = '';
        const line = l => {
          if (!l.startsWith('data:') || /^data:\s*\[DONE\]/.test(l)) return;
          const e = JSON.parse(l.slice(5)), d = e.delta;
          if (e.event_type === 'error' || e.error) bad = 'ses servisi: ' + ((e.error && e.error.code) || 'hata');
          if (d && d.type === 'audio' && d.data) { pcm.push(d.data); this.out.push(d.data); }
        };
        for (;;) {
          const { done, value } = await rd.read();
          buf += done ? dec.decode() : dec.decode(value, { stream: true });
          const L = buf.split(/\r?\n/); buf = done ? '' : L.pop();
          L.forEach(line);
          if (pcm.length) watch(STALL);
          if (done) break;
        }
        return { pcm, done: !bad, err: bad || 'ses gelmedi', next: true, rest: 60e3 };
      } catch (e) {
        return { pcm, slow, err: slow ? 'ses geç geldi' : 'internet yok', next: false, rest: 30e3 };
      } finally { clearTimeout(tm); }
    }
  }
  Object.assign(g, { Natural, NATURAL_VOICES: VOICES });
})(typeof window !== 'undefined' ? window : globalThis);
