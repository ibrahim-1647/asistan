// Deneme raporu: aracın ve cihazın nasıl davrandığını düz yazıya çevirir. Şasi numarası, konum, konuşma, rehber ve anahtar içermez.
(function (g) {
  const NAMES = { speed: 'hız', rpm: 'devir', coolant: 'motor sıcaklığı', fuel: 'yakıt', volt: 'voltaj', outside: 'dış sıcaklık', oil: 'yağ sıcaklığı', load: 'motor yükü', intake: 'emme havası' };
  const PROTO = { 1: 'J1850 PWM', 2: 'J1850 VPW', 3: 'ISO 9141-2', 4: 'KWP2000 (yavaş)', 5: 'KWP2000 (hızlı)', 6: 'CAN 11 bit 500', 7: 'CAN 29 bit 500', 8: 'CAN 11 bit 250', 9: 'CAN 29 bit 250' };
  const STAGE = { cihaz: 'OBD2 cihazı cevap vermedi', araç: 'Cihaz çalıştı, araç cevap vermedi', veri: 'Araç cevap verdi, bağlantı yarıda kaldı', bağlı: 'Araca bağlandı', koptu: 'Araca bağlandı, sonra koptu' };
  const n1 = v => String(Math.round(v * 10) / 10).replace('.', ',');
  const clean = s => String(s).replace(/([0-9A-F]{2}[:-]){5}[0-9A-F]{2}/gi, '(adres silindi)').replace(/[\w-]{30,}/g, '(uzun kod silindi)');

  // form: {make, model, year, note}, about: {phone, app}, trial: {dev, link[], diag, fail, use{}}
  function buildReport(form, about, trial, ben, kontrol) {
    const L = [], D = trial && trial.diag, use = trial && trial.use || about.use || {};
    L.push('ARAÇ ASİSTANI ARAÇ RAPORU', '', `Araç: ${form.make} ${form.model}, ${form.year}`, `Telefon: ${about.phone}`, `Uygulama: ${about.app}`);
    if (about.kip) L.push('Kullanım: ' + about.kip);
    if (!trial && !about.kip) L.push('', 'Bu telefonda henüz gerçek araca bağlanma denenmedi.');
    else if (trial) {
      L.push(`OBD2 cihazı: ${trial.dev.name || 'adsız'}, ${trial.dev.kind === 'ble' ? 'Bluetooth LE' : 'eski Bluetooth'}${D && D.adapter ? ', ' + D.adapter : ''}`, '');
      L.push('Sonuç: ' + (D ? STAGE[D.stage] : 'Cihaza Bluetooth ile bağlanılamadı'));
      if (trial.fail) L.push('Ekrandaki hata: ' + trial.fail);
      if (D) {
        if (D.volt) L.push(`Priz voltajı: ${n1(D.volt)} V`);
        if (D.proto) L.push(`Araç dili: ${PROTO[D.proto] || D.proto}`);
        if (D.live) L.push(`Canlı veri: ${D.live} saniye, saniyede ${n1(D.reads / D.live)} okuma`);
        const got = Object.entries(D.vals);
        if (got.length) {
          L.push('', 'Aracın verdikleri:');
          // Hız için yalnızca gelip gelmediği yazılır.
          got.forEach(([k, s]) => L.push(k === 'speed' ? '- hız: geldi' : `- ${NAMES[k]}: ${n1(s.min)} ile ${n1(s.max)} arası`));
          const no = Object.keys(NAMES).filter(k => !D.vals[k]);
          if (no.length) L.push('Vermedikleri: ' + no.map(k => NAMES[k]).join(', '));
        }
        L.push('Arıza kodları: ' + (!D.faults ? 'okunamadı' : (D.faults.list.join(', ') || 'yok') + (D.faults.pend.length ? '; kesinleşmemiş: ' + D.faults.pend.join(', ') : '')));
      }
      L.push(`Yeniden bağlanma: ${use.back || 0} kez`);
    }
    L.push('', `Ses: ${use.heard || 0} kez anladı, ${use.silent || 0} kez duyamadı. "Hey asistan": ${use.woke || 0} kez uyandı${use.onego ? `, ${use.onego} kez sözün devamını da duydu` : ''}${use.wakeErr ? ', hata: ' + use.wakeErr : ''}`);
    if (use.natural || use.naturalErr) L.push(`Doğal ses: ${use.natural || 0} kez konuştu${use.naturalErr ? ', son hata: ' + use.naturalErr : ''}`);
    if (use.local) L.push('Telefonun içindeki ses: ' + use.local);
    if (use.msg) L.push(`Gelen mesaj: ${use.msg} kez haber verdi, ${use.msgSent || 0} cevap gönderdi`);
    if (use.calls) L.push(`Gelen arama: ${use.calls} kez, sesle yönetilen ${use.callOk || 0}`);
    if (form.note) L.push('', 'Not: ' + form.note);
    if (kontrol) L.push('', kontrol);
    if (ben) L.push('', ben);
    if (trial) {
      L.push('', 'TEKNİK KISIM');
      (trial.link || []).forEach(x => L.push('bt ' + x));
      if (D) {
        D.tries.forEach(x => L.push('deneme ' + x));
        // 010D hızdır; anlık hız rapora girmesin.
        Object.entries(D.first).forEach(([c, r]) => L.push(c + ' > ' + (c.startsWith('010D') ? '(hız)' : r)));
        Object.entries(D.errors).forEach(([c, k]) => L.push(`hata ${c} x${k}`));
      }
    }
    return clean(L.join('\n'));
  }
  Object.assign(g, { buildReport, DATA_NAMES: NAMES });
})(typeof window !== 'undefined' ? window : globalThis);
