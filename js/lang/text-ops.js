/* ============================================================
   Операции с текстом (как в Notepad++): строки, регистр, пробелы,
   кодирование и контрольные суммы. Чистые функции без DOM.
   ============================================================ */

/* ---------- Строки ---------- */
/** Применяет fn к массиву строк, сохраняя вид концов строк и пустую последнюю строку */
function textLines(text, fn) {
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r\n|\r|\n/);
  const tail = lines.length > 1 && lines[lines.length - 1] === '' ? lines.pop() : null;
  const out = fn(lines);
  if (tail !== null) out.push('');
  return out.join(nl);
}
const textCmp = (a, b) => a.localeCompare(b, 'ru', { numeric: true, sensitivity: 'base' });
/** Число в строке: первое найденное, запятая — как точка; пробел внутри — только между тысячами (1 200 300) */
function textNumOf(s) {
  const m = /-?(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)|\d+)(?:[.,]\d+)?/.exec(s);
  return m ? parseFloat(m[0].replace(/[\s\u00a0]/g, '').replace(',', '.')) : null;
}
const TEXT_LINE_OPS = {
  sortAsc: l => l.slice().sort(textCmp),
  sortDesc: l => l.slice().sort((a, b) => textCmp(b, a)),
  sortNumAsc: l => textSortNum(l, 1),
  sortNumDesc: l => textSortNum(l, -1),
  sortLen: l => l.slice().sort((a, b) => a.length - b.length || textCmp(a, b)),
  reverse: l => l.slice().reverse(),
  shuffle: l => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
  unique: l => { const seen = new Set(); return l.filter(x => !x.trim() || (!seen.has(x) && seen.add(x))); },
  uniqueNear: l => l.filter((x, i) => !i || x !== l[i - 1]),
  noEmpty: l => l.filter(x => x !== ''),
  noBlank: l => l.filter(x => x.trim()),
  trimStart: l => l.map(x => x.trimStart()),
  trimEnd: l => l.map(x => x.trimEnd()),
  trimBoth: l => l.map(x => x.trim()),
  squeeze: l => l.map(x => x.replace(/(\S)[ \t\u00a0]{2,}/g, '$1 ')),
  join: l => [l.map((x, i) => i ? x.trimStart() : x).map(x => x.trimEnd()).filter((x, i) => x || !i).join(' ')],
};
function textSortNum(lines, dir) {
  return lines.map((s, i) => ({ s, i, n: textNumOf(s) })).sort((a, b) => {
    if (a.n == null || b.n == null) return a.n == null && b.n == null ? a.i - b.i : a.n == null ? 1 : -1; // строки без чисел — в конец
    return (a.n - b.n) * dir || a.i - b.i;
  }).map(x => x.s);
}
function textLineOp(text, id) { return textLines(text, TEXT_LINE_OPS[id]); }
/** Разбить длинные строки по ширине, не разрывая слова */
function textWrapLines(text, width) {
  return textLines(text, lines => lines.flatMap(l => {
    if (l.length <= width) return [l];
    const ind = /^\s*/.exec(l)[0], out = [];
    let cur = '';
    for (const w of l.trim().split(/\s+/)) {
      if (cur && (ind + cur + ' ' + w).length > width) { out.push(ind + cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
    }
    if (cur) out.push(ind + cur);
    return out;
  }));
}
/** Превратить столбец значений в список для IN (…): строки — в кавычки, числа — как есть */
function textToSqlList(text) {
  const vals = text.split(/\r\n|\r|\n|\t/).map(s => s.trim()).filter(Boolean);
  if (!vals.length) return text;
  const num = vals.every(v => /^-?\d+(\.\d+)?$/.test(v) && !/^-?0\d/.test(v));
  return '(' + vals.map(v => num ? v : (/[^\x00-\x7F]/.test(v) ? 'N' : '') + "'" + v.replace(/'/g, "''") + "'").join(', ') + ')';
}

/* ---------- Регистр ---------- */
function textCase(text, mode) {
  switch (mode) {
    case 'upper': return text.toUpperCase();
    case 'lower': return text.toLowerCase();
    case 'proper': return text.toLowerCase().replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
    case 'sentence': return text.toLowerCase().replace(/(^\s*|[.!?…]\s+|\n\s*)(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
    case 'invert': return [...text].map(c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()).join('');
    case 'camel': return textWords(text).map((w, i) => i ? w[0].toUpperCase() + w.slice(1) : w).join('');
    case 'snake': return textWords(text).join('_');
    case 'kebab': return textWords(text).join('-');
  }
  return text;
}
function textWords(s) { return (s.replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1 $2').match(/[\p{L}\p{N}]+/gu) || []).map(w => w.toLowerCase()); }
const TEXT_TRANSLIT = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', ң: 'ng', о: 'o', ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ү: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
function textTranslit(s) {
  return s.replace(/[а-яёңөү]/gi, c => {
    const l = c.toLowerCase(), t = TEXT_TRANSLIT[l];
    return c === l ? t : t.charAt(0).toUpperCase() + t.slice(1);
  });
}
/* Раскладка: «ghbdtn» ↔ «привет» */
const TEXT_KEYS_EN = '`qwertyuiop[]asdfghjkl;\'zxcvbnm,./~QWERTYUIOP{}ASDFGHJKL:"ZXCVBNM<>?@#$^&';
const TEXT_KEYS_RU = 'ёйцукенгшщзхъфывапролджэячсмитьбю.ЁЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮ,"№;:?';
function textSwitchLayout(s) {
  const ru = (s.match(/[а-яё]/gi) || []).length, en = (s.match(/[a-z]/gi) || []).length;
  const [from, to] = ru > en ? [TEXT_KEYS_RU, TEXT_KEYS_EN] : [TEXT_KEYS_EN, TEXT_KEYS_RU];
  return [...s].map(c => { const i = from.indexOf(c); return i < 0 ? c : to[i]; }).join('');
}

/* ---------- Кодирование ---------- */
function textBase64Encode(s) { return utf8ToBase64(s); }
function textBase64Decode(s) {
  const bin = atob(s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}
function textToHex(s) { return [...new TextEncoder().encode(s)].map(b => b.toString(16).padStart(2, '0')).join(' ').toUpperCase(); }
function textFromHex(s) {
  const h = s.replace(/0x|[\s,;:-]+/gi, '');
  if (!h || h.length % 2 || /[^0-9a-f]/i.test(h)) throw new Error('Это не похоже на HEX: нужны пары шестнадцатеричных цифр');
  return new TextDecoder().decode(Uint8Array.from(h.match(/../g), x => parseInt(x, 16)));
}
const textHtmlEncode = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function textHtmlDecode(s) {
  const n = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', laquo: '«', raquo: '»', mdash: '—', ndash: '–', hellip: '…', copy: '©' };
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] !== '#') return n[e.toLowerCase()] || m;
    const c = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1);
    return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : m;
  });
}

/* ---------- Контрольные суммы ---------- */
/** MD5 (в браузере нет встроенной реализации) — от строки в UTF-8 */
function textMd5(str) {
  const b = new TextEncoder().encode(str), n = b.length;
  const words = new Uint32Array((((n + 8) >> 6) + 1) * 16);
  for (let i = 0; i < n; i++) words[i >> 2] |= b[i] << (i % 4 * 8);
  words[n >> 2] |= 0x80 << (n % 4 * 8);
  words[words.length - 2] = n * 8; words[words.length - 1] = Math.floor(n / 0x20000000);
  const S = [[7, 12, 17, 22], [5, 9, 14, 20], [4, 11, 16, 23], [6, 10, 15, 21]];
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0);
  let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
  for (let o = 0; o < words.length; o += 16) {
    let a = a0, bb = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i++) {
      const r = i >> 4;
      let f, g;
      if (r === 0) { f = (bb & c) | (~bb & d); g = i; }
      else if (r === 1) { f = (d & bb) | (~d & c); g = (5 * i + 1) % 16; }
      else if (r === 2) { f = bb ^ c ^ d; g = (3 * i + 5) % 16; }
      else { f = c ^ (bb | ~d); g = (7 * i) % 16; }
      const x = (a + f + K[i] + words[o + g]) | 0, s = S[r][i % 4];
      a = d; d = c; c = bb;
      bb = (bb + ((x << s) | (x >>> (32 - s)))) | 0;
    }
    a0 = (a0 + a) | 0; b0 = (b0 + bb) | 0; c0 = (c0 + c) | 0; d0 = (d0 + d) | 0;
  }
  return [a0, b0, c0, d0].map(v => [0, 8, 16, 24].map(s => ((v >>> s) & 255).toString(16).padStart(2, '0')).join('')).join('');
}

/* ---------- Числа и столбцы ---------- */
/** Значения для редактора столбцов: начало, шаг, повтор, система счисления, ведущие нули */
function textColumnNumbers(count, { start = 1, step = 1, repeat = 1, base = 10, pad = false } = {}) {
  const vals = Array.from({ length: count }, (_, i) => start + Math.floor(i / Math.max(1, repeat)) * step);
  const out = vals.map(v => base === 10 ? String(v) : (v < 0 ? '-' : '') + Math.abs(Math.round(v)).toString(base).toUpperCase());
  if (!pad) return out;
  const w = Math.max(...out.map(s => s.length));
  return out.map(s => s.startsWith('-') ? '-' + s.slice(1).padStart(w - 1, '0') : s.padStart(w, '0'));
}
/** Сумма, среднее, минимум и максимум чисел в выделении */
function textNumStats(text) {
  const nums = (text.match(/-?\d+(?:[ \u00a0]\d{3})*(?:[.,]\d+)?/g) || []).map(s => parseFloat(s.replace(/[ \u00a0]/g, '').replace(',', '.'))).filter(Number.isFinite);
  if (!nums.length) return null;
  const sum = nums.reduce((a, b) => a + b, 0);
  const fix = v => +v.toFixed(6);
  return { count: nums.length, sum: fix(sum), avg: fix(sum / nums.length), min: nums.reduce((a, b) => Math.min(a, b)), max: nums.reduce((a, b) => Math.max(a, b)) };
}
