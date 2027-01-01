// Yazıyı okunacak hale getirir: telefonun içindeki ses rakam, birim ve arıza kodunu harfle yazılmış ister.
(function (g) {
  const B = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'], O = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
  function three(n) { const y = Math.floor(n / 100), a = []; if (y) a.push(y > 1 ? B[y] + ' yüz' : 'yüz'); a.push(O[Math.floor(n % 100 / 10)], B[n % 10]); return a.filter(Boolean).join(' '); }
  function words(n) {
    if (n === 0) return 'sıfır';
    if (n >= 1e12) return String(n).split('').map(d => B[+d] || 'sıfır').join(' ');
    const a = [];
    for (const [v, w] of [[1e9, 'milyar'], [1e6, 'milyon'], [1e3, 'bin']]) { const k = Math.floor(n / v); n %= v; if (k) a.push(v === 1e3 && k === 1 ? 'bin' : three(k) + ' ' + w); }
    if (n) a.push(three(n));
    return a.join(' ');
  }
  const LET = { P: 'pe', C: 'ce', B: 'be', U: 'u', A: 'a', D: 'de', E: 'e', F: 'fe' };
  const digits = s => s.split('').map(d => +d ? B[+d] : d === '0' ? 'sıfır' : LET[d] || d).join(' ');
  const ABBR = [[/\bOBD ?-?2\b/gi, 'o be de iki'], [/\bABS\b/g, 'a be se'], [/\bESP\b/g, 'e se pe'], [/\bLPG\b/g, 'le pe ge'], [/\bDPF\b/g, 'de pe fe'], [/\bEGR\b/g, 'e ge re'], [/\bSMS\b/g, 'se me se'], [/\bvb\./g, 've benzeri'], [/\bvs\./g, 've saire'], [/\bör\./gi, 'örneğin']];
  const UNIT = [[/°\s?C(?![\wçğıöşüÇĞİÖŞÜ])|°/g, ' derece'], [/\bkm\/(sa|h|s)(?![\wçğıöşüÇĞİÖŞÜ])/gi, 'kilometre'], [/(\d)\s?km(?![\wçğıöşüÇĞİÖŞÜ])/gi, '$1 kilometre'], [/(\d)\s?(lt|L)(?![\wçğıöşüÇĞİÖŞÜ])/g, '$1 litre'], [/(\d)\s?V(?![\wçğıöşüÇĞİÖŞÜ])/g, '$1 volt'], [/(\d)\s?(TL|₺)/g, '$1 lira'], [/₺\s?(\d[\d.,]*)/g, '$1 lira'], [/(\d)\s?dk(?![\wçğıöşüÇĞİÖŞÜ])/g, '$1 dakika'], [/(\d)\s?sn(?![\wçğıöşüÇĞİÖŞÜ])/g, '$1 saniye'], [/(\d)\s?kg(?![\wçğıöşüÇĞİÖŞÜ])/g, '$1 kilo'], [/(\d)\s?(cm)(?![\wçğıöşüÇĞİÖŞÜ])/g, '$1 santim'], [/(\d)\s?m(?![\wçğıöşüÇĞİÖŞÜ])/g, '$1 metre']];
  function sayable(t) {
    let s = ' ' + t + ' ';
    s = s.replace(/\b([PCBU])([0-3][0-9A-F]{3})\b/g, (m, l, d) => LET[l] + ' ' + digits(d));
    for (const [r, w] of [...ABBR, ...UNIT]) s = s.replace(r, w);
    s = s.replace(/%\s?(\d)/g, 'yüzde $1').replace(/(\d)\s?%/g, '$1 yüzde')
      .replace(/\b(\d{1,2}):(\d{2})\b/g, (m, h, d) => words(+h) + (+d ? ' ' + (+d < 10 ? 'sıfır ' : '') + words(+d) : ''))
      .replace(/\b0(\d{3})[ -]?(\d{3})[ -]?(\d{2})[ -]?(\d{2})\b/g, (m, ...p) => 'sıfır ' + p.slice(0, 4).map(digits).join(', '))
      .replace(/\b(\d{1,3})((?:\.\d{3})+)\b/g, (m, a, b) => a + b.replace(/\./g, ''))
      .replace(/(\d)\s?[-–]\s?(?=\d)/g, '$1 ile ')
      .replace(/(^|\s)-(?=\d)/g, '$1eksi ')
      .replace(/(\d+)[.,](\d+)/g, (m, a, b) => words(+a) + ' virgül ' + (b[0] === '0' ? digits(b) : words(+b)))
      .replace(/(\d+)\.(?=\s+[a-zçğıöşü])/g, (m, a) => ordinal(words(+a)))
      // Rakama gelen ek kelimeye bitişir: 23'e, yirmi üçe
      .replace(/(\d+)['’]([a-zçğıöşü]+)/g, (m, a, e) => join(words(+a), e))
      .replace(/\d+/g, m => m.length > 1 && m[0] === '0' ? digits(m) : words(+m));
    return s.replace(/["“”]/g, '').replace(/[()[\]*_#]/g, ' ').replace(/\s*[;]\s*/g, ', ').replace(/\s*[\n\r]+\s*/g, '. ').replace(/&/g, ' ve ').replace(/\//g, ' ')
      .replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').replace(/\s+([.,!?:])/g, '$1').replace(/\s+/g, ' ').trim();
  }
  const join = (w, e) => (/dört$/.test(w) && /^[aeıiuü]/.test(e) ? w.slice(0, -1) + 'd' : w) + e;
  function ordinal(w) {
    const v = [...w].reverse().find(c => 'aeıioöuü'.includes(c)), i = { a: 'ı', ı: 'ı', e: 'i', i: 'i', o: 'u', u: 'u', ö: 'ü', ü: 'ü' }[v];
    return /[aeıioöuü]$/.test(w) ? w + 'nc' + i : join(w, i + 'nc' + i);
  }
  Object.assign(g, { sayable, numberWords: words });
})(typeof window !== 'undefined' ? window : globalThis);
