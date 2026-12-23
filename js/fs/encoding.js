/* ============================================================
   Кодировки: определение, декодирование, кодирование (вкл. Windows-1251)
   ============================================================ */
const ENCODINGS = [
  { id: 'utf-8', label: 'UTF-8' },
  { id: 'utf-8-bom', label: 'UTF-8 с BOM' },
  { id: 'windows-1251', label: 'Windows-1251 (ANSI, кириллица)' },
  { id: 'utf-16le', label: 'UTF-16 LE (с BOM)' },
  { id: 'utf-16be', label: 'UTF-16 BE (с BOM)' },
  { id: 'cp866', label: 'OEM 866 (DOS)' },
];
const ENC_SHORT = { 'utf-8': 'UTF-8', 'utf-8-bom': 'UTF-8 BOM', 'windows-1251': 'Windows-1251', 'utf-16le': 'UTF-16 LE', 'utf-16be': 'UTF-16 BE', 'cp866': 'OEM 866' };
const VBA_EXTS = new Set(['bas', 'cls', 'frm', 'vba', 'vbs', 'dcm']);
/** Файлы, которые импортирует редактор VBA (VBE): он читает их только в ANSI */
const VBE_IMPORT_EXTS = new Set(['bas', 'cls', 'frm', 'dcm']);

const _sbTables = {};
function singleByteTable(label) {
  if (_sbTables[label]) return _sbTables[label];
  const bytes = new Uint8Array(256);
  for (let i = 0; i < 256; i++) bytes[i] = i;
  const str = new TextDecoder(label).decode(bytes);
  const map = new Map();
  for (let i = 0; i < str.length && i < 256; i++) {
    const ch = str[i];
    if (ch !== '�' && !map.has(ch)) map.set(ch, i);
  }
  return (_sbTables[label] = map);
}

function isProbablyBinary(bytes) {
  const n = Math.min(bytes.length, 8000);
  let zeros = 0;
  for (let i = 0; i < n; i++) if (bytes[i] === 0) zeros++;
  return zeros > 0 && zeros / Math.max(1, n) > 0.002;
}

function detectEncoding(bytes, ext = '') {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) return 'utf-8-bom';
  if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) return 'utf-16le';
  if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) return 'utf-16be';
  // UTF-16 без BOM: много нулей на чётных/нечётных позициях
  if (b.length >= 4) {
    const n = Math.min(b.length, 2000);
    let ze = 0, zo = 0;
    for (let i = 0; i < n; i++) if (b[i] === 0) (i % 2 ? zo++ : ze++);
    if (zo > n * 0.2 && ze < n * 0.02) return 'utf-16le';
    if (ze > n * 0.2 && zo < n * 0.02) return 'utf-16be';
  }
  let ascii = true;
  for (let i = 0; i < b.length; i++) if (b[i] > 127) { ascii = false; break; }
  if (ascii) return VBA_EXTS.has(ext) ? 'windows-1251' : 'utf-8';
  try { new TextDecoder('utf-8', { fatal: true }).decode(b); return 'utf-8'; }
  catch { return looksLikeCp866(b) ? 'cp866' : 'windows-1251'; }
}
/** DOS или Windows: строчные «а–п» в 866 — байты A0–AF, в 1251 там редкие знаки; заглавные 1251 (C0–DF) в 866 — рамки */
function looksLikeCp866(b) {
  let dos = 0, win = 0;
  for (let i = 0; i < b.length; i++) {
    const c = b[i];
    if (c === 0xA0 || c === 0xA7 || c === 0xA8 || c === 0xA9 || c === 0xAB || c === 0xAE) continue; // в 1251: неразрывный пробел § Ё © « ®
    if (c >= 0xA1 && c <= 0xAF) dos++;
    else if (c >= 0xC0 && c <= 0xDF || c >= 0xF2) win++;
  }
  return dos >= 4 && dos > win * 2;
}
/** В какой кодировке сохранять файл: модули VBA — в той, что ждёт VBE (настройка), если все символы в неё помещаются */
function encodingForSave(text, enc, ext, vbaEncoding) {
  if (!VBE_IMPORT_EXTS.has(ext) || vbaEncoding !== 'windows-1251' || enc === 'windows-1251') return enc;
  return unencodableChars(text, 'windows-1251').length ? enc : 'windows-1251';
}

function decodeBytes(bytes, enc) {
  switch (enc) {
    case 'utf-8-bom':
    case 'utf-8': return new TextDecoder('utf-8').decode(bytes); // BOM отбрасывается декодером
    case 'utf-16le': return new TextDecoder('utf-16le').decode(bytes);
    case 'utf-16be': return new TextDecoder('utf-16be').decode(bytes);
    case 'cp866': return new TextDecoder('ibm866').decode(bytes);
    case 'windows-1251': return new TextDecoder('windows-1251').decode(bytes);
    default: return new TextDecoder('utf-8').decode(bytes);
  }
}

/** Возвращает {bytes, lossy} — lossy: сколько символов не поместилось в однобайтовую кодировку */
function encodeText(text, enc) {
  if (enc === 'utf-8' || enc === 'utf-8-bom' || !enc) {
    const body = new TextEncoder().encode(text);
    if (enc !== 'utf-8-bom') return { bytes: body, lossy: 0 };
    const out = new Uint8Array(body.length + 3);
    out.set([0xEF, 0xBB, 0xBF]); out.set(body, 3);
    return { bytes: out, lossy: 0 };
  }
  if (enc === 'utf-16le' || enc === 'utf-16be') {
    const out = new Uint8Array(text.length * 2 + 2);
    const le = enc === 'utf-16le';
    out[0] = le ? 0xFF : 0xFE; out[1] = le ? 0xFE : 0xFF;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      out[2 + i * 2] = le ? c & 0xFF : c >> 8;
      out[3 + i * 2] = le ? c >> 8 : c & 0xFF;
    }
    return { bytes: out, lossy: 0 };
  }
  const map = singleByteTable(enc === 'cp866' ? 'ibm866' : 'windows-1251');
  const out = new Uint8Array(text.length);
  let lossy = 0, j = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code < 128) { out[j++] = code; continue; }
    const v = map.get(ch);
    if (v === undefined) { out[j++] = 0x3F; lossy++; } else out[j++] = v;
  }
  return { bytes: out.slice(0, j), lossy };
}

/** Символы, которых нет в однобайтовой кодировке (для предупреждения) */
function unencodableChars(text, enc) {
  if (enc !== 'windows-1251' && enc !== 'cp866') return [];
  const map = singleByteTable(enc === 'cp866' ? 'ibm866' : 'windows-1251');
  const bad = new Set();
  for (const ch of text) if (ch.codePointAt(0) >= 128 && !map.has(ch)) { bad.add(ch); if (bad.size > 12) break; }
  return [...bad];
}

function detectEol(text) {
  let crlf = 0, lf = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) { if (i > 0 && text.charCodeAt(i - 1) === 13) crlf++; else lf++; }
  }
  if (!crlf && !lf) return null;
  return crlf >= lf ? 'CRLF' : 'LF';
}

/** Текст файла по байтам: кодировка определяется автоматически */
function bytesToText(bytes, name = '') { return decodeBytes(bytes, detectEncoding(bytes, extOf(name))); }
/** Текст для вставки в VBE (почему так — в js/lang/vba.js): при латинской раскладке — такой, чтобы после перевода в 1252 получились байты 1251 */
function vbaClipText(text, layout) {
  if (layout !== 'lat') return text;
  return new TextDecoder('windows-1252').decode(encodeText(text, 'windows-1251').bytes);
}
