/* ============================================================
   vbaProject.bin: контейнер OLE (MS-CFB), сжатие исходников VBA
   и описание проекта (MS-OVBA), элементы форм (MS-OFORMS).
   Только байты и текст — без DOM. Состав надстройки — fs/office.js.
   ============================================================ */

/* ---------- Контейнер OLE ---------- */
const OLE = (() => {
  const FREE = 0xFFFFFFFF, END = 0xFFFFFFFE, FATSECT = 0xFFFFFFFD, DIFSECT = 0xFFFFFFFC, NONE = 0xFFFFFFFF;
  const SIG = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1];
  const isOle = b => b.length > 512 && SIG.every((x, i) => b[i] === x);
  const storage = (name, extra) => Object.assign({ name, type: 1, clsid: new Uint8Array(16), state: 0, times: new Uint8Array(16), children: [] }, extra);
  const stream = (name, data) => ({ name, type: 2, clsid: new Uint8Array(16), state: 0, times: new Uint8Array(16), data });

  /** Байты → дерево { name, type: 1 папка | 2 поток | 5 корень, data | children } */
  function read(buf) {
    if (!isOle(buf)) throw new Error('Это не файл OLE (vbaProject.bin повреждён)');
    const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const ss = 1 << v.getUint16(30, true), mss = 1 << v.getUint16(32, true);
    if ((ss !== 512 && ss !== 4096) || mss !== 64) throw new Error('Неизвестный размер сектора в файле OLE');
    const maxSect = Math.ceil(buf.length / ss), per = ss / 4;
    const at = n => (n + 1) * ss;
    const u32 = o => o + 4 <= buf.length ? v.getUint32(o, true) : FREE;
    const fatSects = [];
    for (let i = 0; i < 109; i++) { const s = u32(76 + i * 4); if (s < DIFSECT) fatSects.push(s); }
    for (let s = u32(68), guard = 0; s < DIFSECT && guard++ < maxSect; s = u32(at(s) + ss - 4))
      for (let i = 0; i < per - 1; i++) { const x = u32(at(s) + i * 4); if (x < DIFSECT) fatSects.push(x); }
    const fat = [];
    for (const s of fatSects.slice(0, maxSect)) for (let i = 0; i < per; i++) fat.push(u32(at(s) + i * 4));
    const chain = (start, table, limit) => {
      const out = [];
      for (let s = start; s < DIFSECT; s = table[s] === undefined ? END : table[s]) { if (out.length > limit) throw new Error('Файл OLE повреждён: зациклена цепочка секторов'); out.push(s); }
      return out;
    };
    let total = 0; // потоки не могут занимать больше самого файла: иначе это общая цепочка секторов
    const readBig = (start, size) => {
      const c = chain(start, fat, maxSect);
      if ((total += c.length * ss) > buf.length * 2 + 65536) throw new Error('Файл OLE повреждён: потоки больше самого файла');
      const out = new Uint8Array(c.length * ss);
      c.forEach((s, i) => { const p = buf.subarray(at(s), at(s) + ss); out.set(p, i * ss); });
      return size == null ? out : out.slice(0, size);
    };
    const dir = readBig(u32(48)), dv = new DataView(dir.buffer), raw = [];
    for (let o = 0; o + 128 <= dir.length; o += 128) {
      const nl = Math.min(64, dv.getUint16(o + 64, true)); let name = '';
      for (let i = 0; i + 2 < nl; i += 2) name += String.fromCharCode(dv.getUint16(o + i, true));
      raw.push({ name, type: dir[o + 66], left: dv.getUint32(o + 68, true), right: dv.getUint32(o + 72, true), child: dv.getUint32(o + 76, true),
        clsid: dir.slice(o + 80, o + 96), state: dv.getUint32(o + 96, true), times: dir.slice(o + 100, o + 116), start: dv.getUint32(o + 116, true), size: dv.getUint32(o + 120, true) });
    }
    if (!raw.length || raw[0].type !== 5) throw new Error('Файл OLE повреждён: нет корневой записи');
    const mini = readBig(raw[0].start, raw[0].size);
    const mf = readBig(u32(60)), mfv = new DataView(mf.buffer), miniFat = [];
    for (let i = 0; i + 4 <= mf.length; i += 4) miniFat.push(mfv.getUint32(i, true));
    const seen = new Set();
    const build = id => {
      const r = raw[id], n = { name: r.name, type: r.type, clsid: r.clsid, state: r.state, times: r.times };
      if (r.type === 2) {
        if (r.size >= 4096) n.data = readBig(r.start, r.size);
        else {
          n.data = new Uint8Array(r.size);
          if (r.size) chain(r.start, miniFat, miniFat.length + 1).forEach((s, i) => { const p = mini.subarray(s * 64, Math.min((s + 1) * 64, s * 64 + r.size - i * 64)); if (i * 64 < r.size) n.data.set(p, i * 64); });
        }
        return n;
      }
      n.children = [];
      const stack = [r.child];
      while (stack.length) {
        const c = stack.pop();
        if (c === NONE || !raw[c] || seen.has(c) || !raw[c].type) continue;
        seen.add(c); stack.push(raw[c].right, raw[c].left);
        n.children.push(build(c));
      }
      return n;
    };
    seen.add(0);
    return build(0);
  }

  const cmp = (a, b) => a.name.length - b.name.length || (a.name.toUpperCase() < b.name.toUpperCase() ? -1 : a.name.toUpperCase() > b.name.toUpperCase() ? 1 : 0);

  /** Дерево → байты (версия 3, секторы по 512) */
  function write(root) {
    const entries = [];
    const add = n => { const e = { n, id: entries.length, left: NONE, right: NONE, child: NONE, color: 1, start: 0, size: 0 }; entries.push(e); return e; };
    const link = parent => { // сбалансированное дерево соседей; неполный нижний уровень — красный
      const kids = [...parent.n.children].sort(cmp).map(add);
      const depth = Math.floor(Math.log2(kids.length + 1)), full = kids.length === 2 ** depth - 1;
      const mid = (lo, hi, lv) => {
        if (lo > hi) return NONE;
        const m = (lo + hi) >> 1, e = kids[m];
        e.color = !full && lv === depth ? 0 : 1;
        e.left = mid(lo, m - 1, lv + 1); e.right = mid(m + 1, hi, lv + 1);
        return e.id;
      };
      parent.child = mid(0, kids.length - 1, 0);
      for (const k of kids) if (k.n.type !== 2) link(k);
    };
    link(add(root));
    const body = [], fat = [];
    const put = data => {
      if (!data.length) return END;
      const start = fat.length, cnt = Math.ceil(data.length / 512);
      for (let i = 0; i < cnt; i++) { const s = new Uint8Array(512); s.set(data.subarray(i * 512, (i + 1) * 512)); body.push(s); fat.push(i === cnt - 1 ? END : start + i + 1); }
      return start;
    };
    const miniParts = [], miniFat = [];
    for (const e of entries) {
      if (e.n.type !== 2) continue;
      const d = e.n.data; e.size = d.length;
      if (!d.length) { e.start = END; continue; }
      if (d.length >= 4096) { e.start = put(d); continue; }
      e.start = miniFat.length;
      const cnt = Math.ceil(d.length / 64);
      for (let i = 0; i < cnt; i++) { const s = new Uint8Array(64); s.set(d.subarray(i * 64, (i + 1) * 64)); miniParts.push(s); miniFat.push(i === cnt - 1 ? END : e.start + i + 1); }
    }
    const words = (arr, fill) => { const n = Math.ceil(arr.length / 128) * 128, o = new Uint8Array(n * 4), w = new DataView(o.buffer); for (let i = 0; i < n; i++) w.setUint32(i * 4, i < arr.length ? arr[i] : fill, true); return o; };
    const mini = ovConcat(miniParts);
    entries[0].start = put(mini); entries[0].size = mini.length;
    const miniFatStart = put(words(miniFat, FREE)), miniFatCount = Math.ceil(miniFat.length / 128);
    const dir = new Uint8Array(Math.ceil(entries.length / 4) * 512), dv = new DataView(dir.buffer);
    for (let i = 0; i * 128 < dir.length; i++) {
      const o = i * 128, e = entries[i];
      if (!e) { dv.setUint32(o + 68, NONE, true); dv.setUint32(o + 72, NONE, true); dv.setUint32(o + 76, NONE, true); continue; }
      const name = e.n.name.slice(0, 31);
      for (let k = 0; k < name.length; k++) dv.setUint16(o + k * 2, name.charCodeAt(k), true);
      dv.setUint16(o + 64, (name.length + 1) * 2, true);
      dir[o + 66] = e.n.type; dir[o + 67] = e.color;
      dv.setUint32(o + 68, e.left, true); dv.setUint32(o + 72, e.right, true); dv.setUint32(o + 76, e.child, true);
      dir.set(e.n.clsid, o + 80); dv.setUint32(o + 96, e.n.state, true); dir.set(e.n.times, o + 100);
      dv.setUint32(o + 116, e.n.type === 1 ? 0 : e.start, true); dv.setUint32(o + 120, e.size, true);
    }
    const dirStart = put(dir);
    // таблица секторов описывает и саму себя
    let nFat = 0, nDif = 0;
    for (; ;) { const f = Math.ceil((fat.length + nFat + nDif) / 128), d = Math.max(0, Math.ceil((f - 109) / 127)); if (f === nFat && d === nDif) break; nFat = f; nDif = d; }
    const fatStart = fat.length, difStart = fatStart + nFat;
    for (let i = 0; i < nFat; i++) fat.push(FATSECT);
    for (let i = 0; i < nDif; i++) fat.push(DIFSECT);
    const fatBytes = words(fat, FREE);
    const dif = new Uint8Array(nDif * 512), fv = new DataView(dif.buffer);
    for (let i = 0; i < nDif; i++) {
      for (let k = 0; k < 127; k++) { const x = 109 + i * 127 + k; fv.setUint32(i * 512 + k * 4, x < nFat ? fatStart + x : FREE, true); }
      fv.setUint32(i * 512 + 508, i === nDif - 1 ? END : difStart + i + 1, true);
    }
    const head = new Uint8Array(512), h = new DataView(head.buffer);
    head.set(SIG);
    h.setUint16(24, 0x3E, true); h.setUint16(26, 3, true); h.setUint16(28, 0xFFFE, true); h.setUint16(30, 9, true); h.setUint16(32, 6, true);
    h.setUint32(44, nFat, true); h.setUint32(48, dirStart, true); h.setUint32(56, 4096, true);
    h.setUint32(60, miniFatStart, true); h.setUint32(64, miniFatCount, true); h.setUint32(68, nDif ? difStart : END, true); h.setUint32(72, nDif, true);
    for (let i = 0; i < 109; i++) h.setUint32(76 + i * 4, i < nFat ? fatStart + i : FREE, true);
    return ovConcat([head, ...body, fatBytes, dif]);
  }
  /** Найти запись по пути «VBA/dir»; имена в OLE — без учёта регистра */
  function find(root, path) {
    let n = root;
    for (const s of path.split('/')) { n = (n.children || []).find(c => c.name.toUpperCase() === s.toUpperCase()); if (!n) return null; }
    return n;
  }
  return { isOle, read, write, find, storage, stream };
})();

function ovConcat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/* ---------- Сжатие исходников (MS-OVBA 2.4.1) ---------- */
function ovDecompress(buf, pos = 0) {
  if (buf[pos] !== 1) throw new Error('Исходник модуля повреждён (нет признака сжатия)');
  const out = []; let p = pos + 1;
  while (p + 2 <= buf.length) {
    const head = buf[p] | buf[p + 1] << 8;
    if ((head >> 12 & 7) !== 3) break;
    const end = Math.min(buf.length, p + (head & 0xFFF) + 3), start = out.length;
    p += 2;
    if (!(head & 0x8000)) { while (p < end) out.push(buf[p++]); continue; }
    while (p < end) {
      const flags = buf[p++];
      for (let bit = 0; bit < 8 && p < end; bit++) {
        if (!(flags >> bit & 1)) { out.push(buf[p++]); continue; }
        if (p + 1 >= end) { p = end; break; }
        const tok = buf[p] | buf[p + 1] << 8; p += 2;
        const bits = ovBits(out.length - start), len = (tok & 0xFFFF >> bits) + 3, off = (tok >> 16 - bits) + 1;
        let src = out.length - off;
        if (src < start) throw new Error('Исходник модуля повреждён (ссылка за границу блока)');
        if (out.length - start + len > 4096) throw new Error('Исходник модуля повреждён (блок больше 4 КБ)');
        for (let k = 0; k < len; k++) out.push(out[src++]);
      }
    }
  }
  return Uint8Array.from(out);
}
/** Сколько бит занимает смещение на позиции pos внутри блока */
function ovBits(pos) { let b = 4; while (1 << b < pos) b++; return b; }

function ovCompress(data) {
  const parts = [Uint8Array.of(1)];
  for (let s = 0; s < data.length; s += 4096) parts.push(ovCompressChunk(data.subarray(s, s + 4096)));
  return ovConcat(parts);
}
function ovCompressChunk(d) {
  const out = [0, 0], n = d.length, heads = new Map(), prev = new Int32Array(n).fill(-1);
  const key = i => d[i] | d[i + 1] << 8 | d[i + 2] << 16;
  const index = i => { if (i + 2 < n) { const k = key(i); prev[i] = heads.has(k) ? heads.get(k) : -1; heads.set(k, i); } };
  let p = 0;
  while (p < n) {
    const at = out.length; let flags = 0; out.push(0);
    for (let bit = 0; bit < 8 && p < n; bit++) {
      const bits = ovBits(p), max = Math.min((0xFFFF >> bits) + 3, n - p);
      let best = 0, off = 0;
      if (p + 2 < n) for (let c = heads.has(key(p)) ? heads.get(key(p)) : -1, tries = 0; c >= 0 && tries++ < 64; c = prev[c]) {
        let l = 0; while (l < max && d[c + l] === d[p + l]) l++;
        if (l > best) { best = l; off = p - c; if (l === max) break; }
      }
      if (best >= 3) { const tok = off - 1 << 16 - bits | best - 3; out.push(tok & 255, tok >> 8 & 255); flags |= 1 << bit; for (let k = 0; k < best; k++) index(p++); }
      else { out.push(d[p]); index(p++); }
    }
    out[at] = flags;
  }
  if (out.length > 4098) { const raw = new Uint8Array(4098); raw[0] = 0xFF; raw[1] = 0x3F; raw.set(d, 2); return raw; } // не сжалось: блок как есть
  const h = out.length - 3 | 0xB000; out[0] = h & 255; out[1] = h >> 8;
  return Uint8Array.from(out);
}

/* ---------- Кодовая страница проекта ---------- */
const OV_CP = { 874: 'windows-874', 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5', 10000: 'macintosh', 10007: 'x-mac-cyrillic', 65001: 'utf-8', 866: 'ibm866', 20866: 'koi8-r' };
const ovLabel = cp => OV_CP[cp] || (cp >= 1250 && cp <= 1258 ? 'windows-' + cp : 'windows-1252');
const ovDecode = (bytes, cp) => new TextDecoder(ovLabel(cp)).decode(bytes);
/** Текст → байты кодовой страницы; bad — символы, которых в ней нет */
function ovEncode(text, cp) {
  const out = new Uint8Array(text.length), bad = new Set(); let j = 0;
  const map = /^(shift_jis|gbk|euc-kr|big5|utf-8)$/.test(ovLabel(cp)) ? new Map() : singleByteTable(ovLabel(cp));
  for (const ch of text) {
    const c = ch.codePointAt(0);
    if (c < 128) { out[j++] = c; continue; }
    const b = map.get(ch);
    if (b === undefined) { bad.add(ch); out[j++] = 63; } else out[j++] = b;
  }
  return { bytes: out.slice(0, j), bad: [...bad] };
}

/* ---------- Проект VBA ---------- */
/** Записи потока dir: [{ id, data }] */
function ovRecords(dir) {
  const v = new DataView(dir.buffer, dir.byteOffset, dir.byteLength), out = [];
  for (let p = 0; p + 6 <= dir.length;) {
    const id = v.getUint16(p, true), size = id === 9 ? 6 : v.getUint32(p + 2, true); // у PROJECTVERSION длина записана неверно — так в самом формате
    if (p + 6 + size > dir.length) throw new Error('Описание проекта VBA повреждено');
    out.push({ id, data: dir.subarray(p + 6, p + 6 + size) }); p += 6 + size;
  }
  return out;
}
function ovRecord(id, data) {
  const o = new Uint8Array(6 + data.length), v = new DataView(o.buffer);
  v.setUint16(0, id, true); v.setUint32(2, id === 9 ? 4 : data.length, true); o.set(data, 6);
  return o;
}
const ovU16 = n => Uint8Array.of(n & 255, n >> 8 & 255);
const ovUni = s => { const o = new Uint8Array(s.length * 2); for (let i = 0; i < s.length; i++) { o[i * 2] = s.charCodeAt(i) & 255; o[i * 2 + 1] = s.charCodeAt(i) >> 8; } return o; };

/** vbaProject.bin → { name, codepage, modules, references, locked, … }.
    Модуль: { name, kind: 'bas'|'cls'|'frm'|'doc', source, frame (описание формы), controls } */
function vbaProjectRead(bytes) {
  const root = OLE.read(bytes);
  const dirNode = OLE.find(root, 'VBA/dir');
  if (!dirNode) throw new Error('В vbaProject.bin нет проекта VBA');
  const recs = ovRecords(ovDecompress(dirNode.data));
  const u16 = d => d[0] | d[1] << 8, u32 = d => (u16(d) | d[2] << 16 | d[3] << 24) >>> 0;
  const cpRec = recs.find(r => r.id === 3), cp = cpRec ? u16(cpRec.data) : 1252;
  const str = d => ovDecode(d, cp), uni = d => new TextDecoder('utf-16le').decode(d);
  const prj = { root, codepage: cp, name: '', modules: [], references: [], locked: false };
  let m = null, ref = '';
  for (const { id, data } of recs) {
    if (id === 4) prj.name = str(data);
    else if (id === 0x16) ref = str(data);
    else if (id === 0x0D || id === 0x0E || id === 0x2F) { // библиотека, другой проект, элемент ActiveX
      const lib = str(data.subarray(4, 4 + u32(data)));
      if (ref && !prj.references.some(r => r.name === ref)) prj.references.push({ name: ref, path: id === 0x0E ? lib.replace(/^\*\\[A-Z]/, '') : (lib.split('#')[3] || ''), title: id === 0x0E ? 'другой проект VBA' : (lib.split('#')[4] || '') });
    }
    else if (id === 0x19) { m = { name: str(data), recs: [] }; prj.modules.push(m); }
    if (!m || id === 0x10) continue;
    m.recs.push({ id, data: data.slice() });
    if (id === 0x47) m.name = uni(data) || m.name;
    else if (id === 0x1A) m.stream = str(data);
    else if (id === 0x32) m.stream = uni(data) || m.stream;
    else if (id === 0x31) m.offset = u32(data);
    else if (id === 0x22) m.other = true;
  }
  const prjNode = OLE.find(root, 'PROJECT');
  prj.text = prjNode ? str(prjNode.data) : '';
  const kinds = new Map();
  for (const [, k, n] of prj.text.matchAll(/^(Module|Class|BaseClass|Document)=([^\r\n/]+)/gm)) kinds.set(n.toLowerCase(), { Module: 'bas', Class: 'cls', BaseClass: 'frm', Document: 'doc' }[k]);
  const dpb = /^DPB="([^"]*)"/m.exec(prj.text);
  prj.locked = !!dpb && dpb[1].length > 40; // при пароле вместо одного байта хранится его хеш
  for (const x of prj.modules) {
    x.kind = kinds.get(x.name.toLowerCase()) || (x.other ? 'cls' : 'bas');
    const s = OLE.find(root, 'VBA/' + (x.stream || x.name));
    x.source = s ? str(ovDecompress(s.data, x.offset || 0)) : '';
    if (x.kind !== 'frm') continue;
    const st = OLE.find(root, x.name), fr = st && OLE.find(st, '\x03VBFrame');
    x.frame = fr ? str(fr.data) : '';
    x.form = st ? ofRead(st, cp) : null;
  }
  return prj;
}

const OV_CLASS_HEAD = 'VERSION 1.0 CLASS\r\nBEGIN\r\n  MultiUse = -1  \'True\r\nEND\r\n';
const OV_CLASS_ATTRS = ['VB_Base = "0{FCFB3D2A-A0FA-1068-A738-08002B3371B5}"', 'VB_GlobalNameSpace = False', 'VB_Creatable = False', 'VB_PredeclaredId = False', 'VB_Exposed = False', 'VB_TemplateDerived = False', 'VB_Customizable = False'];

/** Модуль → текст файла .bas / .cls / .frm, как при экспорте из VBE */
function vbaModuleFile(m) {
  if (m.kind === 'cls') return OV_CLASS_HEAD + m.source;
  if (m.kind === 'frm' && m.frame) return m.frame.trimEnd() + '\r\n' + m.source;
  return m.source;
}
/** Служебные строки «Attribute VB_…» в начале исходника → [[имя, строка]] */
function ovHeadAttrs(source) {
  const out = [];
  for (const l of source.split(/\r\n|\r|\n/)) { const m = /^Attribute\s+(VB_\w+)\s*=/i.exec(l); if (m) out.push([m[1].toLowerCase(), l]); else if (l.trim()) break; }
  return out;
}
/** Текст файла → { name, frame, source }: то, что хранится в проекте.
    find(имя) — прежний модуль: код часто вставляют без строк Attribute, недостающие берём у него */
function vbaModuleParse(text, kind, stem, find = () => null) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  let i = 0, depth = 0, open = 0;
  for (; i < lines.length; i++) { // заголовок VERSION … Begin … End
    const t = lines[i].trim();
    if (depth) { if (/^(Begin|BeginProperty)\b/i.test(t)) depth++; else if (/^(End|EndProperty)$/i.test(t)) depth--; continue; }
    if (/^Begin\b/i.test(t)) { depth = 1; open = i + 1; continue; }
    if (/^VERSION\s/i.test(t) || /^Object\s*=/i.test(t)) continue;
    break;
  }
  if (depth) throw Object.assign(new Error(`блок Begin в строке ${open} не закрыт: нет End — весь код оказался бы в заголовке`), { line: open });
  const frame = lines.slice(0, i).filter(l => !/^\s*OleObjectBlob\s*=/i.test(l)).join('\r\n'), body = lines.slice(i);
  let name = '';
  for (const l of body) { const m = /^Attribute\s+VB_Name\s*=\s*"([^"]*)"/i.exec(l); if (m) { name = m[1]; break; } if (l.trim() && !/^Attribute\s/i.test(l)) break; }
  if (!name) { name = stem; body.unshift(`Attribute VB_Name = "${stem}"`); }
  const was = find(name), need = was ? ovHeadAttrs(was.source) : kind === 'cls' ? OV_CLASS_ATTRS.map(a => [a.split(' ')[0].toLowerCase(), 'Attribute ' + a]) : [];
  if (need.length) {
    const have = new Set(ovHeadAttrs(body.join('\n')).map(a => a[0])), at = body.findIndex(l => /^Attribute\s+VB_Name\b/i.test(l));
    body.splice(at + 1, 0, ...need.filter(a => !have.has(a[0])).map(a => a[1]));
  }
  while (body.length && !body[body.length - 1].trim()) body.pop();
  return { name, frame: frame ? frame + '\r\n' : '', source: body.join('\r\n') + '\r\n' };
}
const ovSame = (a, b) => { const n = s => s.replace(/\r\n?/g, '\n').trimEnd(); return n(a) === n(b); };

/** Записать модули обратно. files: [{ path, kind, text }].
    → { bytes, changed: ['имя'], added, removed, kept } — kept: модули листов, у которых нет файла; без правок bytes — исходные байты */
function vbaProjectWrite(bytes, files) {
  const prj = vbaProjectRead(bytes), cp = prj.codepage;
  const old = new Map(prj.modules.map(m => [m.name.toLowerCase(), m]));
  const next = [], seen = new Map(), changed = [], added = [], removed = [], kept = [];
  const fail = (f, msg) => { throw Object.assign(new Error(msg), { path: f.path }); };
  const enc = (f, text) => {
    const r = ovEncode(text, cp);
    if (r.bad.length) {
      const line = f.text.split(/\r\n|\r|\n/).findIndex(l => l.includes(r.bad[0])) + 1;
      throw Object.assign(new Error(`«${f.path}»: символов ${r.bad.slice(0, 8).join(' ')} нет в кодировке проекта (${ovLabel(cp)}). Замените их${line ? ' — первый в строке ' + line : ''} или соберите текст через ChrW(…).`), { path: f.path, line });
    }
    return r.bytes;
  };
  for (const f of files) {
    const was0 = old.get(stemOf(baseName(f.path)).toLowerCase());
    let p; try { p = vbaModuleParse(f.text, f.kind, stemOf(baseName(f.path)), n => old.get(n.toLowerCase())); } catch (e) { throw Object.assign(new Error(`«${f.path}»: ${e.message}`), { path: f.path, line: e.line }); }
    const id = p.name.toLowerCase(), was = old.get(id);
    if (!/^[A-Za-z\u0400-\u04FF][\w\u0400-\u04FF]*$/.test(p.name) || p.name.length > 31) fail(f, `«${f.path}»: имя модуля «${p.name}» не подходит — нужны буквы, цифры и «_», начиная с буквы, не длиннее 31 символа`);
    if (seen.has(id)) fail(f, `Имя модуля «${p.name}» занято дважды: «${seen.get(id)}» и «${f.path}»`);
    seen.set(id, f.path);
    if (!was && f.kind === 'frm') fail(f, was0 ? `«${f.path}»: форму нельзя переименовать здесь — верните Attribute VB_Name = "${was0.name}" и переименуйте её в Excel` : `«${f.path}»: новую форму можно создать только в Excel — здесь меняется код уже существующих форм`);
    if (!was && f.kind === 'doc') fail(f, `«${f.path}»: модуля «${p.name}» нет в книге — модули листов появляются только вместе с листом`);
    if (was && (was.kind === 'bas') !== (f.kind === 'bas')) fail(f, `«${f.path}»: в надстройке «${was.name}» — ${was.kind === 'bas' ? 'обычный модуль' : 'класс, форма или лист'}, тип сменился`);
    if (!was) { added.push(p.name); next.push({ name: p.name, kind: f.kind, stream: p.name, bytes: enc(f, p.source) }); continue; }
    const srcNew = !ovSame(p.source, was.source), frNew = was.kind === 'frm' && !!p.frame && !ovSame(p.frame, was.frame || '');
    if (srcNew || frNew) changed.push(was.name);
    next.push(Object.assign({}, was, { bytes: srcNew ? enc(f, /\r\n/.test(was.source) || !was.source ? p.source : p.source.replace(/\r\n/g, '\n')) : null, frameBytes: frNew ? enc(f, p.frame) : null }));
  }
  for (const m of prj.modules) if (!seen.has(m.name.toLowerCase())) {
    if (m.kind === 'doc') { next.push(Object.assign({}, m, { bytes: null })); kept.push(m.name); } // модуль листа живёт вместе с листом
    else removed.push(m.name);
  }
  if (!changed.length && !added.length && !removed.length) return { bytes, changed, added, removed, kept, project: prj };

  const root = prj.root, vba = OLE.find(root, 'VBA');
  const drop = (st, name) => { st.children = st.children.filter(c => c.name.toUpperCase() !== name.toUpperCase()); };
  const setStream = (st, name, data) => { const s = OLE.find(st, name); if (s) s.data = data; else st.children.push(OLE.stream(name, data)); };
  // порядок модулей — как был, новые в конце
  next.sort((a, b) => { const i = x => { const k = prj.modules.findIndex(m => m.name === x.name); return k < 0 ? 1e9 : k; }; return i(a) - i(b); });
  for (const m of prj.modules) if (removed.includes(m.name)) { drop(vba, m.stream || m.name); if (m.kind === 'frm') drop(root, m.name); }
  // имя потока нового модуля: файл может называться как чужой поток или как служебный «dir»
  const busy = new Set(['DIR', '_VBA_PROJECT', ...next.filter(m => m.recs).map(m => (m.stream || m.name).toUpperCase()), ...vba.children.map(c => c.name.toUpperCase())]);
  for (const m of next) if (!m.recs) { let s = m.name, i = 1; while (busy.has(s.toUpperCase())) s = m.name.slice(0, 27) + '_' + ++i; busy.add(s.toUpperCase()); m.stream = s; }
  for (const m of next) {
    const s = OLE.find(vba, m.stream || m.name);
    const packed = m.bytes ? ovCompress(m.bytes) : s ? s.data.slice(m.offset || 0) : null; // нетронутый исходник остаётся в прежнем сжатии
    if (packed) setStream(vba, m.stream || m.name, packed);
    if (m.frameBytes) setStream(OLE.find(root, m.name), '\x03VBFrame', m.frameBytes);
  }
  // скомпилированный код и кэш выбрасываем: Excel соберёт их заново из исходников
  vba.children = vba.children.filter(c => !/^__SRP_/i.test(c.name));
  setStream(vba, '_VBA_PROJECT', Uint8Array.of(0xCC, 0x61, 0xFF, 0xFF, 0, 0, 0));

  const dirNode = OLE.find(root, 'VBA/dir'), recs = ovRecords(ovDecompress(dirNode.data));
  const cut = recs.findIndex(r => r.id === 0x0F), out = recs.slice(0, cut).map(r => ovRecord(r.id, r.data));
  const cookie = recs[cut + 1] && recs[cut + 1].id === 0x13 ? recs[cut + 1].data : ovU16(0xFFFF);
  out.push(ovRecord(0x0F, ovU16(next.length)), ovRecord(0x13, cookie));
  const zero = new Uint8Array(4);
  for (const m of next) {
    if (m.recs) { for (const r of m.recs) out.push(ovRecord(r.id, r.id === 0x31 ? zero : r.data)); continue; }
    const nb = ovEncode(m.name, cp).bytes, nu = ovUni(m.name), sb = ovEncode(m.stream, cp).bytes, su = ovUni(m.stream), no = new Uint8Array(0);
    out.push(ovRecord(0x19, nb), ovRecord(0x47, nu), ovRecord(0x1A, sb), ovRecord(0x32, su), ovRecord(0x1C, no), ovRecord(0x48, no),
      ovRecord(0x31, zero), ovRecord(0x1E, zero), ovRecord(0x2C, ovU16(0xFFFF)), ovRecord(m.kind === 'bas' ? 0x21 : 0x22, no), ovRecord(0x2B, no));
  }
  out.push(ovRecord(0x10, new Uint8Array(0)));
  dirNode.data = ovCompress(ovConcat(out));

  if (added.length || removed.length) {
    const gone = new Set(removed.map(n => n.toLowerCase()));
    let lines = prj.text.split(/\r\n/);
    lines = lines.filter(l => { const m = /^(?:Module|Class|BaseClass)=(.+)$/.exec(l) || /^([^=[\]"]+)=[-\d, ]+[A-Z, \d-]*$/.exec(l); return !(m && gone.has(m[1].trim().toLowerCase())); });
    let at = lines.findIndex(l => /^(Name|HelpFile|HelpContextID|ExeName32)=/.test(l));
    if (at < 0) at = 1;
    const fresh = next.filter(m => !m.recs);
    lines.splice(at, 0, ...fresh.map(m => (m.kind === 'bas' ? 'Module=' : 'Class=') + m.name));
    if (lines.includes('[Workspace]')) { while (lines.length && !lines[lines.length - 1]) lines.pop(); lines.push(...fresh.map(m => m.name + '=0, 0, 0, 0, C'), ''); }
    OLE.find(root, 'PROJECT').data = ovEncode(lines.join('\r\n'), cp).bytes;
    const wm = []; // имена модулей: в кодировке проекта и в Юникоде
    for (const m of next) wm.push(ovEncode(m.name, cp).bytes, Uint8Array.of(0), ovUni(m.name), Uint8Array.of(0, 0));
    wm.push(Uint8Array.of(0, 0));
    if (OLE.find(root, 'PROJECTwm')) setStream(root, 'PROJECTwm', ovConcat(wm));
  }
  return { bytes: OLE.write(root), changed, added, removed, kept, project: prj };
}

/* ---------- Элементы формы (MS-OFORMS): имена, подписи, место ---------- */
const OF_KIND = { 7: 'Form', 12: 'Image', 14: 'Frame', 15: 'MorphData', 16: 'SpinButton', 17: 'CommandButton', 18: 'TabStrip', 21: 'Label', 23: 'TextBox', 24: 'ListBox', 25: 'ComboBox', 26: 'CheckBox', 27: 'OptionButton', 28: 'ToggleButton', 47: 'ScrollBar', 57: 'MultiPage' };
/** Поля блока: [бит, размер]; '*' — длина строки, её данные идут после блока */
const OF_FIELDS = {
  CommandButton: { mask: 4, f: [[0, 4], [1, 4], [2, 4], [3, '*caption'], [4, 4], [6, 1], [7, 2], [8, 2], [10, 2]], order: ['caption', 'size'] },
  Label: { mask: 4, f: [[0, 4], [1, 4], [2, 4], [3, '*caption'], [4, 4], [6, 1], [7, 4], [8, 2], [9, 2], [10, 2], [11, 2], [12, 2]], order: ['caption', 'size'] },
  Morph: { mask: 8, f: [[0, 4], [1, 4], [2, 4], [3, 4], [4, 1], [5, 1], [6, 1], [7, 1], [9, 2], [10, 4], [11, 2], [12, 2], [13, 2], [14, 2], [15, 2], [16, 1], [17, 1], [18, 1], [20, 1], [21, 1], [22, '*value'], [23, '*caption'], [24, 4], [25, 4], [26, 4], [27, 2], [28, 2], [29, 2], [32, '*group']], order: ['size', 'value', 'caption', 'group'] },
  Image: { mask: 4, f: [[3, 4], [4, 4], [5, 1], [6, 1], [7, 1], [8, 1], [10, 2], [11, 1], [13, 4], [14, 2]], order: ['size'] },
  SpinButton: { mask: 4, f: [[0, 4], [1, 4], [2, 4], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [11, 4], [12, 4], [13, 2], [14, 1]], order: ['size'] },
  ScrollBar: { mask: 4, f: [[0, 4], [1, 4], [2, 4], [4, 1], [5, 4], [6, 4], [7, 4], [9, 4], [10, 4], [11, 4], [12, 4], [13, 4], [14, 2], [15, 4], [16, 2]], order: ['size'] },
  TabStrip: { mask: 4, f: [[0, 4], [1, 4], [2, 4], [5, '*items'], [6, 1], [8, 4], [9, 4], [11, 4], [12, 4], [15, 4], [17, 4], [18, 4], [20, 4], [21, 4], [22, 4], [23, 4], [24, 2]], order: ['size', 'items'] },
  Form: { mask: 4, f: [[1, 4], [2, 4], [3, 4], [6, 4], [7, 1], [8, 1], [9, 1], [13, 4], [15, 2], [16, 1], [17, 1], [18, 4], [19, '*caption'], [20, 2], [21, 2], [22, 4], [23, 1], [25, 1], [26, 4], [27, 4]], order: ['size', 'logical', 'scroll', 'caption'] },
};
/** Разбор одного блока: data с заголовком «версия, длина, маска» */
function ofBlock(data, pos, type, cp) {
  const T = OF_FIELDS[type], v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const cb = v.getUint16(pos + 2, true), base = pos + 4, end = base + cb;
  const lo = v.getUint32(base, true), hi = T.mask === 8 ? v.getUint32(base + 4, true) : 0, has = b => b < 32 ? lo >>> b & 1 : hi >>> b - 32 & 1;
  let p = base + T.mask; const len = {}, out = { end, mask: lo };
  const align = n => { while ((p - base) % n) p++; };
  for (const [bit, size] of T.f) {
    if (!has(bit)) continue;
    if (typeof size === 'string') { align(4); len[size.slice(1)] = v.getUint32(p, true); p += 4; continue; }
    align(size);
    if (type === 'Form' && bit === 6) out.flags = v.getUint32(p, true);
    p += size;
  }
  const sizeBit = { CommandButton: 5, Label: 5, Morph: 8, Image: 9, SpinButton: 3, ScrollBar: 3, TabStrip: 4, Form: 10 }[type];
  align(4);
  for (const k of T.order) {
    if (k === 'size' || k === 'logical' || k === 'scroll') {
      if (!has(k === 'size' ? sizeBit : k === 'logical' ? 11 : 12)) continue;
      if (k === 'size') { out.w = v.getInt32(p, true); out.h = v.getInt32(p + 4, true); }
      p += 8; continue;
    }
    if (len[k] === undefined) continue;
    const n = len[k] & 0x7FFFFFFF;
    if (p + n > end) break;
    if (k !== 'items') out[k] = ofStr(data.subarray(p, p + n), len[k] >>> 31, cp);
    else { const list = []; for (let q = p; q + 4 <= p + n;) { const c = v.getUint32(q, true), l = c & 0x7FFFFFFF; if (q + 4 + l > p + n) break; list.push(ofStr(data.subarray(q + 4, q + 4 + l), c >>> 31, cp)); q += 4 + l + 3 & ~3; } out.items = list; }
    p += n + 3 & ~3; if ((p - base) % 4) align(4);
  }
  return out;
}
/** «Сжатая» строка хранит по байту на символ */
const ofStr = (b, packed, cp) => packed ? (b.some(x => x > 127) ? ovDecode(b, cp) : String.fromCharCode(...b)) : new TextDecoder('utf-16le').decode(b);

/** Папка формы → { caption, w, h, controls: [{ name, kind, caption, tip, x, y, w, h, controls }] } (в пунктах). Не разобралось — null */
function ofRead(st, cp, depth = 0, seen = new Set()) {
  if (seen.has(st) || seen.size > 500) return null; // каждая вложенная папка читается один раз
  seen.add(st);
  try {
    const f = OLE.find(st, 'f'), o = OLE.find(st, 'o');
    if (!f || depth > 6) return null;
    const d = f.data, v = new DataView(d.buffer, d.byteOffset, d.byteLength), pt = x => Math.round(x / 2540 * 72 * 10) / 10;
    const F = ofBlock(d, 0, 'Form', cp);
    let p = F.end;
    const picture = () => { p += 20; p += 4 + v.getUint32(p, true); };
    if (F.mask >>> 15 & 1) picture();
    if (F.mask >>> 20 & 1) { const g = v.getUint32(p, true); p += 16; if (g === 0x0BE35203) { p += 10; p += 1 + d[p]; } else p += 4 + v.getUint16(p + 2, true); }
    if (F.mask >>> 21 & 1) picture();
    if (!((F.flags || 0) >>> 15 & 1)) { const n = v.getUint16(p, true); p += 2; for (let i = 0; i < n; i++) p += 4 + v.getUint16(p + 2, true); }
    const count = v.getUint32(p, true); p += 8;
    const start = p; let left = count;
    while (left > 0 && p < d.length) { const t = d[p + 1]; if (t & 0x80) { left -= t & 0x7F; p += 3; } else { left--; p += 2; } }
    while ((p - start) % 4) p++;
    const controls = []; let op = 0;
    for (let i = 0; i < count && i < 5000 && p + 8 <= d.length; i++) {
      const cb = v.getUint16(p + 2, true), base = p + 4, m = v.getUint32(base, true), has = b => m >>> b & 1;
      let q = base + 4; const c = { name: '', kind: '', x: 0, y: 0, w: 0, h: 0 };
      const u4 = () => { while ((q - base) % 4) q++; q += 4; return v.getUint32(q - 4, true); }, u2 = () => { while ((q - base) % 2) q++; q += 2; return v.getUint16(q - 2, true); };
      const nl = has(0) ? u4() : 0, tl = has(1) ? u4() : 0, id = has(2) ? u4() : 0;
      if (has(3)) u4(); if (has(4)) u4();
      const osz = has(5) ? u4() : 0;
      if (has(6)) c.tab = u2();
      const cls = has(7) ? u2() : 0; if (has(9)) u2();
      const tip = has(11) ? u4() : 0; if (has(12)) u4(); const cs = has(13) ? u4() : 0, rs = has(14) ? u4() : 0;
      while ((q - base) % 4) q++;
      const s = n => { const l = n & 0x7FFFFFFF, r = ofStr(d.subarray(q, q + l), n >>> 31, cp); q += l + 3 & ~3; return r; };
      if (nl) c.name = s(nl); if (tl) c.tag = s(tl);
      if (has(8)) { c.x = pt(v.getInt32(q, true)); c.y = pt(v.getInt32(q + 4, true)); q += 8; }
      if (tip) c.tip = s(tip); if (cs) c.source = s(cs); if (rs) c.rows = s(rs);
      c.kind = OF_KIND[cls & 0x7FFF] || 'Control';
      if (cls & 0x8000) c.kind = 'Control'; // элемент ActiveX не из стандартного набора
      const sub = OLE.find(st, 'i' + String(id).padStart(2, '0'));
      if (sub) {
        const g = ofRead(sub, cp, depth + 1, seen);
        if (g) { c.caption = g.caption; c.w = g.w; c.h = g.h; c.controls = g.controls; }
      } else if (o && osz) {
        const T = { CommandButton: 'CommandButton', Label: 'Label', Image: 'Image', SpinButton: 'SpinButton', ScrollBar: 'ScrollBar', TabStrip: 'TabStrip' }[c.kind] || (/Box|Button|Morph/.test(c.kind) ? 'Morph' : '');
        if (T) try { const B = ofBlock(o.data.subarray(op, op + osz), 0, T, cp); c.w = pt(B.w || 0); c.h = pt(B.h || 0); if (B.caption) c.caption = B.caption; if (B.items) c.items = B.items; } catch { /* размер неизвестен — элемент всё равно показываем */ }
      }
      op += osz;
      controls.push(c); p = base + cb;
    }
    return { caption: F.caption || '', w: pt(F.w || 0), h: pt(F.h || 0), controls };
  } catch { return null; }
}
