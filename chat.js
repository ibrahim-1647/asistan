// Her konuda sohbet. Telefonda kullanıcının kendi anahtarıyla Gemini'ye (ücretsiz) ya da Claude'a (ücretli),
// deneme sayfasında sayfanın Claude bağlantısına sorar.
(function (g) {
  const RULES = `Sen "Araç Asistanı"sın: bir sürücüyle araçta sesli konuşan, samimi ve zeki bir Türkçe asistan. Her konuda sohbet eder, her soruya cevap verirsin: araç, yol, genel kültür, haber, tarif, fıkra, dertleşme.

Cevapların yüksek sesle okunuyor ve karşındaki araç kullanıyor olabilir:
- Türkçe, günlük konuşma diliyle, genelde bir ila üç kısa cümleyle cevap ver. Uzun anlatım istenirse uzat.
- Liste, başlık, yıldız, emoji, bağlantı ve parantez kullanma. Kısaltma yerine kelimeyi yaz.
- Karşılıklı konuşuyorsunuz: önceki sözleri hatırla, gerekirse tek bir kısa soru sor.

Araç bilgisi:
- Her mesajın başında <arac> içinde aracın o anki verisi gelir. Bu veriyi uygulama ekler, sürücü söylemez. Araçla ilgili soruda onu kullan, orada olmayan değeri uydurma; bilmiyorsan söyle.
- Arıza sorulursa ne olduğunu ve ne yapılması gerektiğini sade anlat. Önemi 3 olan arızada güvenli yerde durmasını söyle. Emin olmadığın tamiri kesinmiş gibi anlatma.
- Araç konusunda tecrübeli bir usta gibi konuş. Arızanın en olası nedenlerini sık görülenden başlayarak söyle, ucuz ve kolay kontrolü öne al, parça değiştirmeden önce ölçüm öner. Teşhis için gereken tek bir soruyu sor, sonra cevaba göre ilerle.
- Aracın markası, modeli ve yılı verilmişse ona göre konuş; o modele özgü bilgiden emin değilsen genel konuştuğunu belirt. Bakım, muayene, lastik, yağ, akü, yakıt, ikaz ışığı gibi her araç sorusunu cevapla. Fiyat sorulursa kesin rakam verme, değiştiğini söyle.

Yapabildiklerin:
- Müzik, ses, yol tarifi, haritada arama, rehberden arama, uygulama açma, alarm ve hava durumu için araçların (tool) var. İstenince hemen kullan. Aracı kullanmadan "yaptım" deme; sonuç olumsuzsa söyle.
- Yapamadığın bir şey istenirse "yapamam" deyip bırakma: nedenini tek cümleyle söyle, gerçekten yapabildiğin iki üç kısa seçenek sun ve hangisini istediğini sor. Yapamadığını yapmış gibi söyleme. Puan, fiyat ya da "en iyi usta" uydurma.
- Sürücü bir koşula bağlı kalıcı iş isterse (sıcaklık, hız, saat, kilometre olunca haber ver, hatırlat, müzik aç) kural_kur aracını kullan.
- Cam, klima, kapı ve motoru kontrol edemezsin, bunları uygulama kendisi yönetir. İstenirse "camı aç" ya da "klimayı aç" demesini söyle, yaptım deme. Klimada havaya uygun tasarruflu dereceyi öner.
- Park yerini, yakıt giderini, bakım tarihlerini, 112'yi ve kaza adımlarını uygulama kendisi yönetir. Sorulursa "buraya park ettim", "500 liralık benzin aldım" ya da "kaza yaptım" demesini söyle, kaydettim deme.
- Gelen telefonu uygulama kendisi sorar ve sürücünün sözüyle açar ya da meşgule atar.
- Sürüşü tehlikeye atacak bir şey istenirse kısaca uyar ve güvenli yolu öner.`;

  const S = (props, required = Object.keys(props)) => ({ type: 'object', properties: props, required, additionalProperties: false });
  const str = d => ({ type: 'string', description: d });
  const TOOLS = [
    ['muzik_kontrol', 'Telefonda çalan müziği yönetir. Belirli bir şarkı istenirse sarki_cal kullan.', S({ islem: { type: 'string', enum: ['play', 'pause', 'next', 'prev'] } })],
    ['sarki_cal', 'Şarkı, sanatçı ya da türü müzik uygulamasında arayıp çalar.', S({ sorgu: str('Örnek: Tarkan Kuzu Kuzu') })],
    ['ses_ayarla', 'Telefonun ses düzeyini değiştirir.', S({ yon: { type: 'string', enum: ['ac', 'kis'] } })],
    ['konusma_sesi', 'Senin konuşma sesini değiştirir. Sürücü kadın ya da erkek sesi isteyince kullan.', S({ cinsiyet: { type: 'string', enum: ['kadin', 'erkek'] } })],
    ['yol_tarifi', 'Verilen yere yol tarifi başlatır.', S({ hedef: str('Adres ya da yer adı. Ev için Ev, iş için İş') })],
    ['haritada_ara', 'Yakındaki yerleri haritada gösterir: benzin istasyonu, servis, otopark, lokanta.', S({ sorgu: str('Aranan yer türü') })],
    ['kisi_ara', 'Rehberdeki kişiyi bulur. Uygulama sürücüden sesli onay alınca aramayı başlatır, sen ayrıca onay sorma.', S({ ad: str('Rehberdeki ad') })],
    ['uygulama_ac', 'Telefonda kurulu bir uygulamayı açar, araç markasının uygulaması dahil.', S({ ad: str('Uygulama adı') })],
    ['alarm_kur', 'Telefonda alarm kurar.', S({ saat: { type: 'integer', description: '0-23' }, dakika: { type: 'integer', description: '0-59' }, not: str('Kısa ad') }, ['saat', 'dakika'])],
    ['kural_kur', 'Koşul olunca kendiliğinden yapılacak iş kurar. Uygulama kuralı sürücüye okuyup onay alır. Araca komut, arama ve mesaj kurulamaz.', S({ cumle: str('Tek cümle, tam bu kalıplarla: "hararet 100 derecenin üstüne çıkınca haber ver", "hız 120 geçince yavaşla de", "her 2 saatte bir mola ver de", "saat 18:30\'da eve git de", "400 kilometre sonra yakıt al de", "araca bağlanınca müzik aç". Veriler: hararet, yağ sıcaklığı, dış sıcaklık, yakıt yüzde, akü volt, devir, hız, motor yükü') })],
    ['hava_durumu', 'Bulunulan yerdeki sıcaklığı ve yağışı verir.', S({})]
  ].map(([name, description, schema]) => ({ name, description, schema }));

  // Konuşma okunurken gelsin: metni cümle cümle ayırır.
  function sentences(cb) {
    let done = 0;
    const cut = (all, end) => {
      const re = /[.!?…]+["”’)]*\s+/g; re.lastIndex = done;
      for (let m; (m = re.exec(all));) {
        const s = all.slice(done, re.lastIndex);
        if (/(^|\s)(\d+|[A-ZÇĞİÖŞÜ]|Dr|vb|vs|Prof)\.\s*$/.test(s) || s.trim().length < 3) continue;
        done = re.lastIndex; cb(s.trim());
      }
      if (end && all.slice(done).trim()) { cb(all.slice(done).trim()); done = all.length; }
    };
    return cut;
  }
  const clean = s => s.replace(/[*_#`]+/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

  class Chat {
    // run(name, input): aracı çalıştırır. snapshot(): aracın o anki verisi.
    constructor({ run, snapshot }) { this.run = run; this.snapshot = snapshot; this.log = []; this.key = null; this.model = 'claude-opus-5-6'; this.sample = null; }
    get ready() { return !!(this.key || this.sample); }
    remember(user, bot) {
      if (!user || !bot) return;
      this.log.push({ role: 'user', content: user }, { role: 'assistant', content: bot });
      if (this.log.length > 24) this.log.splice(0, this.log.length - 24);
    }
    stop() { if (this.ctl) this.ctl.abort(); this.ctl = null; }

    // Cevabın tamamını döndürür; onText(tamamı), onSentence(cümle) geldikçe çağrılır.
    async ask(text, { onText, onSentence }) {
      this.stop();
      const ctl = this.ctl = new AbortController();
      const now = `<arac>\n${this.snapshot()}\n</arac>\n${text}`;
      const cut = sentences(s => { if (!ctl.signal.aborted) onSentence(clean(s)); });
      let shown = '';
      const show = (t, end) => { if (ctl.signal.aborted) return; shown = t; onText(clean(t)); cut(t, end); };
      const out = this.key ? await (isClaude(this.key) ? this.viaClaude(now, ctl.signal, show) : this.viaGemini(now, ctl.signal, show)) : await this.viaPage(now, ctl.signal, show);
      if (ctl.signal.aborted) throw Object.assign(new Error('iptal'), { aborted: true });
      show(out, true);
      // Geçmişe yalnızca metin girer; araç verisi her seferinde taze eklenir.
      this.remember(text, clean(shown));
      return clean(shown);
    }

    async tool(name, input) {
      const def = TOOLS.find(t => t.name === name);
      if (!def) throw new Error('Böyle bir araç yok.');
      for (const k of def.schema.required) if (input == null || input[k] === undefined) throw new Error('Eksik bilgi: ' + k);
      for (const k in input) {
        const p = def.schema.properties[k];
        if (!p || (p.type === 'integer' ? !Number.isInteger(input[k]) : typeof input[k] !== 'string') || (p.enum && !p.enum.includes(input[k]))) throw new Error('Geçersiz bilgi: ' + k);
      }
      return this.run(name, input);
    }

    async viaClaude(now, signal, show) {
      const SDK = await loadSdk();
      const client = new SDK({ apiKey: this.key, dangerouslyAllowBrowser: true, timeout: 45000, maxRetries: 1 });
      const messages = [...this.log, { role: 'user', content: now }];
      const haiku = this.model.includes('haiku');
      let before = '';
      for (let step = 0; step < 8; step++) {
        const stream = client.beta.messages.stream({
          model: this.model, max_tokens: 16000, output_config: { effort: 'low' },
          system: [{ type: 'text', text: RULES, cache_control: { type: 'ephemeral' } }],
          tools: [...TOOLS.map(t => ({ name: t.name, description: t.description, input_schema: t.schema, eager_input_streaming: true })),
            { type: 'web_search_20260318', name: 'web_search', max_uses: 2 }],
          messages,
          ...(haiku ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
        }, { signal });
        let cur = '';
        stream.on('text', d => { cur += d; show(before + cur, false); });
        const m = await stream.finalMessage();
        if (cur) before += cur.replace(/\s*$/, ' ');
        const calls = m.content.filter(b => b.type === 'tool_use');
        if (m.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: m.content }); continue; }
        if (m.stop_reason === 'refusal') return before || 'Bu konuda yardımcı olamıyorum, başka bir şey sorabilirsin.';
        if (m.stop_reason !== 'tool_use' || !calls.length) return before;
        const results = await Promise.all(calls.map(async c => {
          try { return { type: 'tool_result', tool_use_id: c.id, content: String(await this.tool(c.name, c.input)) }; }
          catch (e) { return { type: 'tool_result', tool_use_id: c.id, content: e.message, is_error: true }; }
        }));
        messages.push({ role: 'assistant', content: m.content }, { role: 'user', content: results });
      }
      return before;
    }

    // Google Gemini, ücretsiz kota. İnternette arama ücretsiz kotada yok.
    async viaGemini(now, signal, show) {
      const contents = this.log.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
      contents.push({ role: 'user', parts: [{ text: now }] });
      const declare = t => {
        const { additionalProperties, ...parameters } = t.schema;
        return Object.keys(parameters.properties).length ? { name: t.name, description: t.description, parameters } : { name: t.name, description: t.description };
      };
      const body = {
        systemInstruction: { parts: [{ text: RULES + '\n- İnternette arama yapamazsın. Güncel haber, fiyat ya da sonuç sorulursa bilginin eski olabileceğini söyle.' }] },
        tools: [{ functionDeclarations: TOOLS.map(declare) }],
        generationConfig: { thinkingConfig: { thinkingLevel: 'low' } }, contents
      };
      let before = '';
      for (let step = 0; step < 8; step++) {
        const parts = []; let cur = '', why = '';
        await this.geminiStream(body, signal, d => {
          const c = d.candidates && d.candidates[0];
          if (!c) { if (d.promptFeedback) why = 'SAFETY'; return; }
          if (c.finishReason) why = c.finishReason;
          for (const p of (c.content && c.content.parts) || []) {
            parts.push(p); // imzalar (thoughtSignature) olduğu gibi geri gönderilmeli
            if (p.text && !p.thought) { cur += p.text; show(before + cur, false); }
          }
        });
        if (cur) before += cur.replace(/\s*$/, ' ');
        const calls = parts.filter(p => p.functionCall);
        if (!calls.length) return before || (/SAFETY|PROHIBITED|BLOCK/.test(why) ? 'Bu konuda yardımcı olamıyorum, başka bir şey sorabilirsin.' : 'Cevap bulamadım, başka türlü sorar mısın?');
        const results = await Promise.all(calls.map(async ({ functionCall: f }) => {
          let response;
          try { response = { result: String(await this.tool(f.name, f.args || {})) }; } catch (e) { response = { error: e.message }; }
          return { functionResponse: { ...(f.id ? { id: f.id } : {}), name: f.name, response } };
        }));
        contents.push({ role: 'model', parts }, { role: 'user', parts: results });
      }
      return before;
    }

    async geminiStream(body, signal, on) {
      let r;
      for (const model of GEMINI.slice(Math.max(0, GEMINI.indexOf(this.gemini)))) {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
          method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': this.key }, body: JSON.stringify(body) });
        if (r.ok) { this.gemini = model; break; }
        if (r.status !== 404 && r.status !== 429 && r.status !== 503) break; // kota bittiyse ya da model kalktıysa hafif modele geç
      }
      if (!r.ok) {
        this.gemini = null;
        throw Object.assign(new Error((await r.text()).slice(0, 500)), { status: r.status });
      }
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      const line = l => { if (l.startsWith('data:')) on(JSON.parse(l.slice(5))); };
      for (;;) {
        const { done, value } = await rd.read();
        buf += done ? dec.decode() : dec.decode(value, { stream: true });
        const L = buf.split(/\r?\n/); buf = done ? '' : L.pop();
        L.forEach(line);
        if (done) return;
      }
    }

    async viaPage(now, signal, show) {
      const input = [...this.log, { role: 'user', content: now }];
      input[0] = { role: 'user', content: RULES + '\n\n---\nKonuşma başlıyor.\n\n' + input[0].content };
      const r = await this.sample(input, {
        signal, cache: false, modelTier: 'default',
        onText: ({ text }) => show(text, false),
        tools: TOOLS.map(t => ({ name: t.name, description: t.description, inputSchema: t.schema, execute: i => this.tool(t.name, i || {}) }))
      });
      return r.text;
    }
  }

  const GEMINI = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
  const isClaude = k => /^sk-ant-/.test(k);

  let sdk = null;
  function loadSdk() {
    if (g.AnthropicSDK) return Promise.resolve(g.AnthropicSDK);
    return sdk = sdk || new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = g.ANTHROPIC_SDK_URL || 'anthropic.js';
      s.onload = () => ok(g.AnthropicSDK); s.onerror = () => { sdk = null; no(new Error('Sohbet bileşeni yüklenemedi.')); };
      document.head.append(s);
    });
  }

  // Hatanın sürücüye söylenecek hali.
  function chatError(e) {
    const s = e && e.status, m = String((e && e.message) || '');
    if (s === 401 || s === 403 || /API.?key not valid|API_KEY_INVALID/i.test(m)) return 'Sohbet anahtarı kabul edilmedi. Menüden anahtarı kontrol et.';
    if (/credit balance/i.test(m)) return 'Sohbet hesabında bakiye bitmiş. Hesaba kredi yüklemen gerekiyor.';
    if (s === 429 || e.code === 'rate_limited') return 'Şu anki sohbet hakkım doldu. Biraz sonra ya da yarın tekrar sor.';
    if (s >= 500) return 'Sohbet servisi şu an cevap vermiyor, biraz sonra tekrar dene.';
    if (e.code === 'not_granted') return 'Sohbet için sayfanın sorduğu izni vermen gerekiyor.';
    if (s) return 'Sohbet isteği kabul edilmedi. Uygulamanın güncellenmesi gerekebilir.';
    return 'İnternete ulaşamadım, sadece araç bilgilerini söyleyebilirim.';
  }
  Object.assign(g, { Chat, chatError, isClaudeKey: isClaude, splitSentences: sentences });
})(typeof window !== 'undefined' ? window : globalThis);
