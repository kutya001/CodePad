/* ============================================================
   ZIP без внешних библиотек: упаковка (deflate через CompressionStream)
   и распаковка (DecompressionStream). Имена файлов — UTF-8;
   архивы из Windows с кириллицей в CP866 тоже читаются.
   ============================================================ */
const ZIP = (() => {
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

  const MAX_OUT = 800e6; // предел распакованного объёма архива: дальше вкладке не хватит памяти
  async function pipe(bytes, stream, limit = Infinity) {
    const rd = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = []; let n = 0;
    for (; ;) {
      const { done, value } = await rd.read(); if (done) break;
      if ((n += value.length) > limit) { rd.cancel().catch(() => { }); throw new Error('В распакованном виде архив слишком большой (больше 800 МБ)'); }
      parts.push(value);
    }
    if (parts.length === 1) return new Uint8Array(parts[0]);
    const out = new Uint8Array(n); let p = 0; for (const x of parts) { out.set(x, p); p += x.length; }
    return out;
  }
  async function deflateRaw(bytes) {
    if (typeof CompressionStream === 'undefined') return null;
    try { return await pipe(bytes, new CompressionStream('deflate-raw')); } catch { return null; }
  }
  async function inflateRaw(bytes, limit) {
    if (typeof DecompressionStream === 'undefined') throw new Error('Браузер не умеет распаковывать ZIP (нужен Chrome, Edge или Firefox свежей версии)');
    return pipe(bytes, new DecompressionStream('deflate-raw'), limit);
  }
  function dosTime(d) {
    return {
      time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
      date: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
    };
  }

  /** files: [{ path, data: Uint8Array, date?: Date }] (папки — path с «/» на конце и без data) → Blob */
  async function pack(files, { compress = true } = {}) {
    const enc = new TextEncoder();
    const parts = [], central = [];
    let offset = 0;
    for (const f of files) {
      const isDir = f.path.endsWith('/');
      const name = enc.encode(f.path);
      const data = isDir ? new Uint8Array(0) : (f.data || new Uint8Array(0));
      const crc = crc32(data), flag = name.length === f.path.length ? 0 : 0x0800; // UTF-8 помечаем только там, где он нужен: латинские имена читает любая программа
      let method = 0, body = data;
      if (compress && data.length > 64) {
        const z = await deflateRaw(data);
        if (z && z.length < data.length) { method = 8; body = z; }
      }
      const { time, date } = dosTime(f.date || new Date());
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, flag, true); lh.setUint16(8, method, true);
      lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true);
      lh.setUint32(18, body.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, body);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, flag, true); ch.setUint16(10, method, true);
      ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true);
      ch.setUint32(20, body.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
      ch.setUint16(30, 0, true); ch.setUint16(32, 0, true); ch.setUint16(34, 0, true); ch.setUint16(36, 0, true);
      ch.setUint32(38, isDir ? 0x10 : 0, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + body.length;
      if (offset > 0xFFFFFFFF) throw new Error('Архив больше 4 ГБ не поддерживается');
    }
    const cdSize = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }

  function decodeName(bytes, utf8) {
    if (utf8) return new TextDecoder('utf-8').decode(bytes);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { return new TextDecoder('ibm866').decode(bytes); }
  }

  /** Uint8Array архива → [{ path, data, dir }] */
  async function unpack(buf) {
    const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Это не ZIP-архив или он повреждён');
    const count = v.getUint16(eocd + 10, true);
    let p = v.getUint32(eocd + 16, true);
    if (p === 0xFFFFFFFF) throw new Error('Архивы ZIP64 (больше 4 ГБ) не поддерживаются');
    const out = []; let left = MAX_OUT;
    for (let k = 0; k < count; k++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error('Повреждённый каталог ZIP-архива');
      const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true);
      const csize = v.getUint32(p + 20, true), nlen = v.getUint16(p + 28, true), xlen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true);
      const lho = v.getUint32(p + 42, true);
      const name = decodeName(buf.subarray(p + 46, p + 46 + nlen), flags & 0x800).replace(/\\/g, '/');
      p += 46 + nlen + xlen + clen;
      if (flags & 1) throw new Error('Зашифрованные архивы не поддерживаются: ' + name);
      if (/(^|\/)__MACOSX\//.test(name) || /(^|\/)\.DS_Store$/.test(name)) continue;
      if (name.endsWith('/')) { out.push({ path: name.slice(0, -1), dir: true }); continue; }
      const start = lho + 30 + v.getUint16(lho + 26, true) + v.getUint16(lho + 28, true);
      const raw = buf.subarray(start, start + csize);
      let data;
      if (method === 0) data = raw.slice();
      else if (method === 8) data = await inflateRaw(raw, left);
      else throw new Error(`Метод сжатия ${method} не поддерживается (${name})`);
      if ((left -= data.length) < 0) throw new Error('В распакованном виде архив слишком большой (больше 800 МБ)');
      out.push({ path: name, data, dir: false });
    }
    return out;
  }

  /** Если все записи лежат в одной общей папке (как в «Download ZIP» с GitHub) — убрать её */
  function stripCommonRoot(entries) {
    const files = entries.filter(e => e.path);
    if (!files.length) return { entries, root: '' };
    const first = files[0].path.split('/')[0];
    const all = files.every(e => e.path === first ? e.dir : e.path.startsWith(first + '/'));
    if (!all) return { entries, root: '' };
    return { root: first, entries: files.filter(e => e.path !== first).map(e => Object.assign({}, e, { path: e.path.slice(first.length + 1) })) };
  }

  return { pack, unpack, stripCommonRoot, crc32 };
})();
