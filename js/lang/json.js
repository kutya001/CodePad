/* ============================================================
   JSON: разбор с позициями и понятными ошибками, печать,
   путь по курсору, исправление, табличный вид
   ============================================================ */
class JsonError extends Error { constructor(msg, offset, length = 1) { super(msg); this.offset = offset; this.length = length; } }

function parseJSON(text) {
  const n = text.length;
  let i = 0;
  const warnings = [];
  const fail = (msg, at = i, len = 1) => { throw new JsonError(msg, Math.min(at, n), len); };
  const ws = () => {
    while (i < n) {
      const c = text.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 13 || (c === 0xFEFF && i === 0)) i++;
      else if (c === 47 && (text[i + 1] === '/' || text[i + 1] === '*')) fail('Комментарии в JSON не допускаются (кнопка «Исправить» их уберёт)', i, 2);
      else break;
    }
  };
  const describe = ch => ch === undefined ? 'конец документа' : ch === '\n' || ch === '\r' ? 'перевод строки' : `«${ch}»`;
  function value() {
    ws();
    if (i >= n) fail('Неожиданный конец документа — ожидалось значение');
    const c = text[i];
    if (c === '{') return obj();
    if (c === '[') return arr();
    if (c === '"') return str();
    if (c === '-' || (c >= '0' && c <= '9')) return num();
    if (text.startsWith('true', i)) { i += 4; return { type: 'boolean', raw: 'true', start: i - 4, end: i }; }
    if (text.startsWith('false', i)) { i += 5; return { type: 'boolean', raw: 'false', start: i - 5, end: i }; }
    if (text.startsWith('null', i)) { i += 4; return { type: 'null', raw: 'null', start: i - 4, end: i }; }
    if (c === "'") fail('Строки в JSON должны быть в двойных кавычках, а не в одинарных');
    if (c === '}' || c === ']') fail('Лишняя запятая или пропущено значение перед ' + describe(c));
    if (/[A-Za-z_]/.test(c)) {
      const w = /^[A-Za-z_$][\w$]*/.exec(text.slice(i, i + 40))[0];
      if (/^(True|False|None|undefined|NaN|Infinity)$/.test(w)) fail(`«${w}» не является значением JSON — используйте true, false или null`, i, w.length);
      fail(`Неожиданное слово «${w}» — строки нужно брать в двойные кавычки`, i, w.length);
    }
    fail('Неожиданный символ ' + describe(c) + ' — ожидалось значение');
  }
  function obj() {
    const start = i; i++;
    const node = { type: 'object', start, end: 0, children: [] };
    const seen = new Set();
    ws();
    if (text[i] === '}') { i++; node.end = i; return node; }
    for (; ;) {
      ws();
      if (text[i] !== '"') {
        if (i >= n) fail('Объект не закрыт — не хватает «}» (объект начат здесь)', start);
        if (text[i] === '}') fail('Лишняя запятая перед «}»', i - 1);
        if (text[i] === "'") fail('Имя свойства должно быть в двойных кавычках, а не в одинарных');
        if (/[A-Za-z_$Ѐ-ӿ]/.test(text[i])) fail('Имя свойства должно быть в двойных кавычках');
        fail('Ожидалось имя свойства в двойных кавычках, а встречено ' + describe(text[i]));
      }
      const k = str();
      const key = JSON.parse(k.raw);
      if (seen.has(key)) warnings.push({ message: `Повторяющийся ключ «${key}» — останется только последнее значение`, offset: k.start, length: k.end - k.start });
      seen.add(key);
      ws();
      if (text[i] !== ':') fail('После имени свойства ожидалось «:», а встречено ' + describe(text[i]));
      i++;
      const v = value();
      node.children.push({ key, keyRaw: k.raw, keyStart: k.start, keyEnd: k.end, node: v });
      ws();
      if (text[i] === ',') { i++; continue; }
      if (text[i] === '}') { i++; node.end = i; return node; }
      if (i >= n) fail('Объект не закрыт — не хватает «}» (объект начат здесь)', start);
      if (text[i] === '"') fail('Пропущена запятая между свойствами');
      fail('Ожидалась «,» или «}», а встречено ' + describe(text[i]));
    }
  }
  function arr() {
    const start = i; i++;
    const node = { type: 'array', start, end: 0, items: [] };
    ws();
    if (text[i] === ']') { i++; node.end = i; return node; }
    for (; ;) {
      ws();
      if (text[i] === ']') fail('Лишняя запятая перед «]»', i - 1);
      node.items.push(value());
      ws();
      if (text[i] === ',') { i++; continue; }
      if (text[i] === ']') { i++; node.end = i; return node; }
      if (i >= n) fail('Массив не закрыт — не хватает «]» (массив начат здесь)', start);
      if (/["{\[0-9tfn-]/.test(text[i])) fail('Пропущена запятая между элементами массива');
      fail('Ожидалась «,» или «]», а встречено ' + describe(text[i]));
    }
  }
  function str() {
    const start = i; i++;
    while (i < n) {
      const c = text.charCodeAt(i);
      if (c === 34) { i++; return { type: 'string', raw: text.slice(start, i), start, end: i }; }
      if (c === 92) {
        const e = text[i + 1];
        if (e === 'u') { if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) fail('Неверная escape-последовательность \\u — нужны 4 шестнадцатеричные цифры', i, 2); i += 6; continue; }
        if (!'"\\/bfnrt'.includes(e)) fail(`Недопустимая escape-последовательность «\\${e || ''}»`, i, 2);
        i += 2; continue;
      }
      if (c < 32) fail(c === 10 || c === 13 ? 'Строка не закрыта до конца строки (или внутри строки перевод строки — нужен \\n)' : 'Недопустимый управляющий символ внутри строки', i);
      i++;
    }
    fail('Строка не закрыта — не хватает «"»', start);
  }
  function num() {
    const re = /-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/y;
    re.lastIndex = i;
    const m = re.exec(text);
    if (!m || !m[0] || m[0] === '-') fail('Неверное число');
    const start = i; i += m[0].length;
    if (/[0-9]/.test(text[i] || '') && m[1] === '0') fail('Числа в JSON не могут начинаться с нуля', start, i - start + 1);
    if (text[i] === '.' || /[A-Za-z]/.test(text[i] || '')) fail('Неверное число', start, i - start + 1);
    return { type: 'number', raw: m[0], start, end: i };
  }
  try {
    ws();
    if (i >= n) return { ast: null, error: null, empty: true, warnings };
    const ast = value();
    ws();
    if (i < n) fail('Лишние символы после конца JSON — возможно, пропущена запятая или скобка');
    return { ast, error: null, warnings };
  } catch (e) {
    if (e instanceof JsonError) return { ast: null, error: { message: e.message, offset: e.offset, length: e.length }, warnings };
    throw e;
  }
}

function printJSON(node, indent, sortKeys = false) {
  const unit = indent == null ? null : (indent === 'tab' || indent === '\t' ? '\t' : ' '.repeat(+indent));
  const out = [];
  const nl = (lvl) => { if (unit != null) out.push('\n', unit.repeat(lvl)); };
  (function p(nd, lvl) {
    if (nd.type === 'object') {
      let ch = nd.children;
      if (!ch.length) { out.push('{}'); return; }
      if (sortKeys) ch = ch.slice().sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
      out.push('{');
      ch.forEach((c, k) => { nl(lvl + 1); out.push(c.keyRaw, unit != null ? ': ' : ':'); p(c.node, lvl + 1); if (k < ch.length - 1) out.push(','); });
      nl(lvl); out.push('}');
    } else if (nd.type === 'array') {
      if (!nd.items.length) { out.push('[]'); return; }
      out.push('[');
      nd.items.forEach((it, k) => { nl(lvl + 1); p(it, lvl + 1); if (k < nd.items.length - 1) out.push(','); });
      nl(lvl); out.push(']');
    } else out.push(nd.raw);
  })(node, 0);
  return out.join('');
}

function bsearchItems(items, off) {
  let lo = 0, hi = items.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1, it = items[mid];
    if (off < it.start) hi = mid - 1; else if (off > it.end) lo = mid + 1; else return mid;
  }
  return -1;
}
function jsonPathAt(ast, off) {
  const segs = [], chain = [ast];
  let nd = ast;
  while (nd) {
    if (nd.type === 'object') {
      const c = nd.children.find(c => off >= c.keyStart && off <= c.node.end);
      if (!c) break; segs.push(c.key); nd = c.node; chain.push(nd);
    } else if (nd.type === 'array') {
      const k = bsearchItems(nd.items, off);
      if (k < 0) break; segs.push(k); nd = nd.items[k]; chain.push(nd);
    } else break;
  }
  return { segs, node: nd, chain };
}
function jsonPathString(segs) {
  return '$' + segs.map(s => typeof s === 'number' ? `[${s}]` : /^[A-Za-z_$][\w$]*$/.test(s) ? '.' + s : `[${JSON.stringify(s)}]`).join('');
}
function jsonNodeValue(nd) {
  if (nd.type === 'string') return JSON.parse(nd.raw);
  if (nd.type === 'number') return nd.raw;
  if (nd.type === 'boolean') return nd.raw === 'true';
  if (nd.type === 'null') return null;
  return null;
}

/** Мягкое исправление: комментарии, одинарные кавычки, ключи без кавычек, висячие запятые, True/None и т.п. */
function jsonRepair(src) {
  const n = src.length;
  const stack = [];
  let out = '', i = 0;
  const peekNonSpace = j => { while (j < n && /\s/.test(src[j])) j++; return src[j]; };
  while (i < n) {
    const c = src[i];
    if (c === '"' || c === "'") {
      const q = c; let j = i + 1, s = '';
      while (j < n && src[j] !== q) {
        if (src[j] === '\\' && j + 1 < n) {
          const e = src[j + 1];
          if (q === "'" && e === "'") { s += "'"; j += 2; continue; }
          s += src[j] + e; j += 2; continue;
        }
        const ch = src[j];
        if (ch === '\n') s += '\\n'; else if (ch === '\r') s += '\\r'; else if (ch === '\t') s += '\\t';
        else if (ch === '"' && q === "'") s += '\\"';
        else s += ch;
        j++;
      }
      out += '"' + s + '"'; i = j + 1; continue;
    }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '#' && (i === 0 || src[i - 1] === '\n')) { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '{' || c === '[') { stack.push(c); out += c; i++; continue; }
    if (c === '}' || c === ']') { stack.pop(); out += c; i++; continue; }
    if (/[A-Za-z_$Ѐ-ӿ]/.test(c)) {
      let j = i; while (j < n && /[\w$Ѐ-ӿ-]/.test(src[j])) j++;
      const w = src.slice(i, j);
      if (peekNonSpace(j) === ':' && stack[stack.length - 1] === '{') out += JSON.stringify(w);
      else {
        const map = { True: 'true', False: 'false', None: 'null', undefined: 'null', NaN: 'null', Infinity: 'null', TRUE: 'true', FALSE: 'false', NULL: 'null', Null: 'null' };
        out += map[w] || w;
      }
      i = j; continue;
    }
    out += c; i++;
  }
  // пропущенные запятые между значениями на разных строках
  out = out.replace(/(["\d\]}]|true|false|null)(\s*\n\s*)(?=["{\[\d-]|true|false|null)/g, '$1,$2');
  out = out.replace(/"(?:[^"\\]|\\.)*"|,(\s*[}\]])/g, (m, t) => t === undefined ? m : t);
  return out;
}

/** Выбрать массив объектов для табличного просмотра */
function jsonFindTable(ast, preferred) {
  const isTable = nd => nd && nd.type === 'array' && nd.items.length && nd.items.some(x => x.type === 'object');
  if (preferred) for (let k = preferred.length - 1; k >= 0; k--) if (isTable(preferred[k])) return preferred[k];
  if (isTable(ast)) return ast;
  const q = [ast];
  while (q.length) {
    const nd = q.shift();
    if (!nd) continue;
    if (isTable(nd)) return nd;
    if (nd.type === 'object') nd.children.forEach(c => q.push(c.node));
    else if (nd.type === 'array') nd.items.slice(0, 50).forEach(x => q.push(x));
  }
  return null;
}
function jsonTableData(arrNode, text, maxRows = 5000) {
  const cols = [], colSet = new Set();
  const rows = [];
  for (const it of arrNode.items) {
    if (it.type !== 'object') { if (!colSet.has('(значение)')) { colSet.add('(значение)'); cols.push('(значение)'); } continue; }
    for (const c of it.children) if (!colSet.has(c.key)) { colSet.add(c.key); cols.push(c.key); }
    if (cols.length > 300) break;
  }
  for (const it of arrNode.items.slice(0, maxRows)) {
    const row = {};
    if (it.type === 'object') {
      for (const c of it.children) {
        const v = c.node;
        row[c.key] = (v.type === 'object' || v.type === 'array') ? text.slice(v.start, v.end).replace(/\s+/g, ' ') : jsonNodeValue(v);
      }
    } else row['(значение)'] = (it.type === 'object' || it.type === 'array') ? text.slice(it.start, it.end) : jsonNodeValue(it);
    rows.push(row);
  }
  return { cols, rows, total: arrNode.items.length };
}
