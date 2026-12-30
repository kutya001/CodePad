/* ============================================================
   XML без DOM: разбор с местами в тексте, понятные ошибки,
   форматирование отступов. Нужен частям Office и ленте (customUI).
   ============================================================ */
const XML_NAME = /[A-Za-z_:\u00C0-\uFFFD][\w:.\-\u00B7-\uFFFD]*/y;

function xmlUnescape(s) {
  return s.indexOf('&') < 0 ? s : s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(lt|gt|amp|quot|apos));/gi, (m, h, d, n) => {
    if (n) return { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[n.toLowerCase()];
    const c = h ? parseInt(h, 16) : +d; return c <= 0x10FFFF ? String.fromCodePoint(c) : m;
  });
}
function xmlEscape(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/** Текст → { root, error }. Элемент: { name, local, attrs: { имя: значение }, pos: { имя: место }, at, open, close, end, children, text }.
    error: { offset, line, message } — первая ошибка; root при ней может быть неполным */
function xmlParse(text) {
  const top = { name: '#doc', local: '#doc', attrs: {}, pos: {}, children: [], text: false }, stack = [top];
  const lineOf = o => text.slice(0, o).split('\n').length;
  const fail = (offset, message) => ({ root: top.children[0] || null, error: { offset, line: lineOf(offset), message } });
  let p = text.charCodeAt(0) === 0xFEFF ? 1 : 0;
  while (p < text.length) {
    const lt = text.indexOf('<', p), stop = lt < 0 ? text.length : lt;
    const cur = stack[stack.length - 1];
    if (stop > p) {
      const s = text.slice(p, stop);
      if (/\S/.test(s)) {
        if (cur === top) return fail(p + s.search(/\S/), 'Текст вне корневого элемента');
        cur.text = true;
        const bad = /&(?!(?:#x[0-9a-f]+|#\d+|[A-Za-z][\w.]*);)/i.exec(s);
        if (bad) return fail(p + bad.index, 'Знак & в XML пишется как &amp;');
      }
    }
    if (lt < 0) break;
    p = lt;
    if (text.startsWith('<!--', p)) { const e = text.indexOf('-->', p + 4); if (e < 0) return fail(p, 'Комментарий не закрыт: нет -->'); p = e + 3; continue; }
    if (text.startsWith('<![CDATA[', p)) { const e = text.indexOf(']]>', p); if (e < 0) return fail(p, 'Блок CDATA не закрыт: нет ]]>'); cur.text = true; p = e + 3; continue; }
    if (text.startsWith('<?', p)) { const e = text.indexOf('?>', p); if (e < 0) return fail(p, 'Инструкция не закрыта: нет ?>'); p = e + 2; continue; }
    if (text.startsWith('<!', p)) { const e = text.indexOf('>', p); if (e < 0) return fail(p, 'Объявление не закрыто'); p = e + 1; continue; }
    if (text[p + 1] === '/') {
      XML_NAME.lastIndex = p + 2; const m = XML_NAME.exec(text), e = text.indexOf('>', p);
      if (!m || e < 0) return fail(p, 'Закрывающий тег записан с ошибкой');
      if (cur === top) return fail(p, `Лишний закрывающий тег </${m[0]}>`);
      if (cur.name !== m[0]) return fail(p, `Ждали </${cur.name}> (открыт в строке ${lineOf(cur.at)}), а стоит </${m[0]}>`);
      cur.close = p; cur.end = e + 1; stack.pop(); p = e + 1; continue;
    }
    XML_NAME.lastIndex = p + 1;
    const m = XML_NAME.exec(text);
    if (!m) return fail(p, 'После < ждали имя тега; сам знак пишется как &lt;');
    if (cur === top && top.children.length) return fail(p, 'Второй корневой элемент — он может быть только один');
    const n = { name: m[0], local: m[0].replace(/^.*:/, ''), attrs: Object.create(null), pos: Object.create(null), at: p, open: 0, close: 0, end: 0, children: [], text: false };
    let q = p + 1 + m[0].length;
    for (; ;) {
      const gap = /\s*/y; gap.lastIndex = q; const sp = gap.exec(text)[0].length; q += sp;
      if (q >= text.length) return fail(p, `Тег <${n.name}> не закрыт знаком >`);
      if (text[q] === '>') { q++; break; }
      if (text[q] === '/' && text[q + 1] === '>') { q += 2; n.self = true; break; }
      XML_NAME.lastIndex = q; const a = XML_NAME.exec(text);
      if (!a) return fail(q, `Лишний знак «${text[q]}» в теге <${n.name}>`);
      if (!sp) return fail(q, `Перед атрибутом ${a[0]} нужен пробел`);
      const eq = /\s*=\s*(["'])/y; eq.lastIndex = q + a[0].length; const e = eq.exec(text);
      if (!e) return fail(q, `У атрибута ${a[0]} нет значения в кавычках`);
      const vs = eq.lastIndex, ve = text.indexOf(e[1], vs);
      if (ve < 0) return fail(q, `У атрибута ${a[0]} не закрыта кавычка`);
      const raw = text.slice(vs, ve), bad = /<|&(?!(?:#x[0-9a-f]+|#\d+|[A-Za-z][\w.]*);)/i.exec(raw);
      if (bad) return fail(vs + bad.index, bad[0] === '<' ? `Знак < в значении ${a[0]} — возможно, не закрыта кавычка` : 'Знак & в XML пишется как &amp;');
      if (Object.prototype.hasOwnProperty.call(n.attrs, a[0])) return fail(q, `Атрибут ${a[0]} повторяется`);
      n.attrs[a[0]] = xmlUnescape(raw); n.pos[a[0]] = q; q = ve + 1;
    }
    n.open = q; cur.children.push(n);
    if (n.self) n.close = n.end = q; else if (stack.push(n) > 500) return fail(p, 'Слишком большая вложенность элементов');
    p = q;
  }
  if (stack.length > 1) { const c = stack[stack.length - 1]; return fail(c.at, `Тег <${c.name}> не закрыт`); }
  if (!top.children.length) return fail(0, 'Пустой XML: нет корневого элемента');
  return { root: top.children[0], error: null };
}
function* xmlWalk(n) { if (!n) return; yield n; for (const c of n.children) yield* xmlWalk(c); }

/** Расставить переносы и отступы. Содержимое с текстом не трогает: пробелы в нём значимы */
function xmlFormat(text, unit = '  ') {
  const { error } = xmlParse(text);
  if (error) throw Object.assign(new Error(`Строка ${error.line}: ${error.message}`), { line: error.line });
  const { root } = xmlParse(text), out = [];
  const head = text.slice(0, root.at).replace(/^\uFEFF/, '').trim();
  if (head) out.push(...head.split(/\r?\n/).map(s => s.trim()).filter(Boolean).join('\n').replace(/\?>\s*(?=<)/g, '?>\n').split('\n'));
  const emit = (n, lv) => {
    const pad = unit.repeat(lv), tag = text.slice(n.at, n.open);
    if (n.self || n.text || n.attrs['xml:space'] === 'preserve' || (!n.children.length && !/<!--/.test(text.slice(n.open, n.close)))) { out.push(pad + (n.self ? tag : text.slice(n.at, n.end))); return; }
    out.push(pad + tag);
    let p = n.open;
    const gap = to => { for (const c of text.slice(p, to).match(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>/g) || []) out.push(pad + unit + c); };
    for (const c of n.children) { gap(c.at); emit(c, lv + 1); p = c.end; }
    gap(n.close);
    out.push(pad + text.slice(n.close, n.end));
  };
  emit(root, 0);
  const tail = text.slice(root.end).trim(); if (tail) out.push(tail);
  return out.join('\n') + '\n';
}
