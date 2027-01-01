// iPhone uygulamasında gelen mesajların okunması için bir kezlik Kestirmeler kurulumu. Android'de ve internet sayfasında bir şey yapmaz.
(function (g) {
  const P = g.Phone;
  if (!g.IosBridge || !P || !g.IosBridge.messageState) return;
  const STEPS = [
    'Aşağıdaki düğmeyle <b>Kestirmeler</b>\'i aç. <b>Otomasyon</b>\'a gir, artıya bas. Otomasyon görünmüyorsa <b>Arşiv</b>\'in içindedir.',
    'Listeden <b>Mesaj</b>\'ı seç.',
    'Gönderen yerine <b>mesajda geçen söz</b> bölümünü seç ve kutuya yalnızca <b>bir boşluk</b> yaz. Böylece içinde boşluk olan her mesaj gelir.',
    '<b>Hemen Çalıştır</b>\'ı seç. Sorulursa "Çalıştırmadan Önce Sor"u kapat.',
    'Yeni boş otomasyonda Araç Asistanı\'nı ara, <b>Gelen mesajı söyle</b>\'yi ekle.',
    '<b>Mesaj</b> kutusunda Kestirme Girişi yazmalı. <b>Gönderen</b> kutusuna da Kestirme Girişi\'ni koy, üstüne basıp <b>Gönderen</b>\'i seç. Bitti\'ye bas.'
  ];
  let d = null;
  const state = () => { if (d) d.querySelector('.fine').textContent = g.IosBridge.messageState() === 'on' ? 'Tamam, mesajlar bana ulaşıyor.' : 'Bitince birinden iki kelimelik bir mesaj iste. Bana ulaşınca burada yazar.'; };
  P.messageSetup = () => {
    if (!d) {
      d = document.createElement('dialog'); d.id = 'kestirme';
      d.innerHTML = `<h2>Mesajları okumam için</h2><p>iPhone mesajları uygulamalara vermez. Bunu bir kez kurunca SMS ve iMessage bana ulaşır. Araç dururken yap.</p><ol>${STEPS.map(s => `<li>${s}</li>`).join('')}</ol><p class="fine" role="status"></p><button type="button" class="go">Kestirmeler'i aç</button><p>Düğme adları iPhone sürümüne göre biraz değişebilir. Tek kelimelik mesajlar bu yolla gelmez.</p><p><b>WhatsApp için:</b> Ayarlar, Bildirimler, Bildirimleri Duyur'u aç. Kulaklık ya da CarPlay bağlıyken Siri okur.</p><button type="button">Kapat</button>`;
      const [a, b] = d.querySelectorAll('button');
      a.onclick = () => P.act({ type: 'messageSetup' });
      b.onclick = () => d.close();
      document.body.append(d);
    }
    state();
    if (!d.open) d.showModal();
  };
  setInterval(() => { if (d && d.open) state(); }, 1000);
  addEventListener('DOMContentLoaded', () => {
    const f = [...document.querySelectorAll('#msgs .fine')].pop();
    if (f) f.textContent = 'Yalnızca SMS ve iMessage gelir, WhatsApp gelmez. Mesajlar kaydedilmez ve sohbete verilmez. Cevabını yazıya iPhone\'un ses tanıması çevirir, bunun için Apple\'a gidebilir. Göndermeye sen basarsın.';
  });
})(window);
