/* ============================================================
   Конструктор HTML: модель страницы (без DOM).
   Разбор исходника с точными позициями тегов, атрибутов и текста,
   точечные правки: атрибуты, стили, классы, вставка, перенос,
   удаление, правила CSS в <style>, @media, переменные темы.
   Главное правило: всё, чего правка не касается, остаётся
   в исходнике символ в символ.
   ============================================================ */

/* ---------- Справочники тегов ---------- */
const DZ_RAW = new Set(['script', 'style', 'textarea', 'title', 'iframe', 'noembed', 'noframes', 'xmp']);
const DZ_CLOSES_P = new Set(['address', 'article', 'aside', 'blockquote', 'center', 'details', 'dialog', 'dir', 'div', 'dl', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'main', 'menu', 'nav', 'ol', 'p', 'pre', 'search', 'section', 'summary', 'table', 'ul', 'li', 'dd', 'dt', 'plaintext', 'xmp']);
const DZ_SCOPE = new Set(['html', 'table', 'td', 'th', 'caption', 'template', 'object', 'applet', 'marquee', 'foreignobject', 'svg', 'math']);
const DZ_FORMAT = new Set(['a', 'b', 'big', 'code', 'em', 'font', 'i', 'nobr', 's', 'small', 'strike', 'strong', 'tt', 'u']);
const DZ_INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'big', 'br', 'cite', 'code', 'data', 'dfn', 'em', 'font', 'i', 'kbd', 'label', 'mark', 'q', 's', 'samp', 'small', 'span', 'strike', 'strong', 'sub', 'sup', 'time', 'tt', 'u', 'var', 'wbr', 'img', 'svg', 'input', 'button', 'select', 'textarea']);
const DZ_SPECIAL = new Set([...DZ_CLOSES_P, 'body', 'button', 'caption', 'col', 'colgroup', 'embed', 'frame', 'head', 'html', 'iframe', 'img', 'input', 'link', 'meta', 'object', 'script', 'select', 'source', 'style', 'tbody', 'td', 'template', 'textarea', 'tfoot', 'th', 'thead', 'title', 'tr', 'track', 'wbr', 'area', 'base', 'br']);

/* ---------- Разбор исходника ---------- */
/** Открывающий тег с позиции lt: имя, атрибуты с диапазонами, конец. По правилам HTML: кавычки значимы только после «=» */
function dzReadTag(text, lt) {
  const n = text.length;
  let i = lt + 1;
  while (i < n && !/[\s/>]/.test(text[i])) i++;
  const tag = { name: text.slice(lt + 1, i), nameEnd: i, attrs: [], selfClose: false, end: n, broken: false };
  while (i < n) {
    while (i < n && /[\s/]/.test(text[i])) { if (text[i] === '/' && text[i + 1] === '>') { tag.selfClose = true; tag.end = i + 2; return tag; } i++; }
    if (i >= n) break;
    if (text[i] === '>') { tag.end = i + 1; return tag; }
    const a = { start: i };
    if (text[i] === '=') i++;
    while (i < n && !/[\s/>=]/.test(text[i])) i++;
    a.name = text.slice(a.start, i).toLowerCase(); a.end = i;
    let j = i;
    while (j < n && /\s/.test(text[j])) j++;
    if (text[j] === '=') {
      j++;
      while (j < n && /\s/.test(text[j])) j++;
      const q = text[j];
      if (q === '"' || q === "'") {
        const e = text.indexOf(q, j + 1);
        if (e < 0) { tag.broken = true; tag.end = n; return tag; }
        a.quote = q; a.vStart = j + 1; a.vEnd = e; a.end = i = e + 1;
      } else {
        a.quote = ''; a.vStart = j;
        while (j < n && !/[\s>]/.test(text[j])) j++;
        a.vEnd = a.end = i = j;
      }
      a.raw = text.slice(a.vStart, a.vEnd);
    } else a.raw = '';
    a.value = dzDecode(a.raw);
    if (!tag.attrs.some(x => x.name === a.name)) tag.attrs.push(a);
  }
  tag.broken = true;
  return tag;
}
/**
 * Дерево страницы. Узел: { id, type: 'el'|'text'|'cm', tag, parent, children, start, openEnd, closeStart, end, attrs, closed }.
 * root — виртуальный корень. Правила неявного закрытия p, li, td… — как в браузере (в объёме реальных страниц).
 */
function dzParse(text) {
  const root = { id: -1, type: 'el', tag: '#root', parent: null, children: [], start: 0, openEnd: 0, closeStart: text.length, end: text.length, attrs: [], closed: true };
  const doc = { text, root, nodes: [], els: [], eol: /\r\n/.test(text) ? '\r\n' : '\n' };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const add = node => { node.parent = top(); node.id = doc.nodes.length; doc.nodes.push(node); node.parent.children.push(node); if (node.type === 'el') doc.els.push(node); return node; };
  const popTo = (k, at) => { while (stack.length > k) { const e = stack.pop(); if (e.closeStart < 0) { e.closeStart = e.end = at; } } };
  const findUp = (names, bounds) => { for (let k = stack.length - 1; k > 0; k--) { if (names.has(stack[k].tag)) return k; if (bounds.has(stack[k].tag)) return -1; } return -1; };
  const inForeign = () => { for (let k = stack.length - 1; k > 0; k--) { const t = stack[k].tag; if (t === 'foreignobject' || (t === 'title' || t === 'desc') && stack.some(e => e.tag === 'svg')) return false; if (t === 'svg' || t === 'math') return true; } return false; };
  const set = (...a) => new Set(a);
  const LI = set('li'), DD = set('dd', 'dt'), P = set('p'), CELL = set('td', 'th'), TR = set('tr'), SECT = set('tbody', 'thead', 'tfoot'), OPT = set('option'), OPTG = set('optgroup'), BTN = set('button');
  const LIST_B = set('ul', 'ol', 'dl', 'menu', ...DZ_SCOPE), P_B = set('button', ...DZ_SCOPE), TBL_B = set('table', 'template', 'html');
  const n = text.length;
  let i = 0;
  const addText = (a, b) => { if (b > a) add({ type: 'text', tag: '#text', start: a, end: b, children: [] }); };
  while (i < n) {
    let lt = text.indexOf('<', i);
    while (lt >= 0 && !/[A-Za-z!?/]/.test(text[lt + 1] || '')) lt = text.indexOf('<', lt + 1);
    if (lt < 0) { addText(i, n); break; }
    addText(i, lt);
    // комментарии, doctype, CDATA
    if (text[lt + 1] === '!' || text[lt + 1] === '?') {
      let e;
      if (text.startsWith('<!--', lt)) { if (/^<!--(?:-?>)/.test(text.slice(lt, lt + 6))) e = text.indexOf('>', lt) + 1; else { const c = /--!?>/g; c.lastIndex = lt + 4; const m = c.exec(text); e = m ? m.index + m[0].length : n; } }
      else if (text.startsWith('<![CDATA[', lt) && inForeign()) { const c = text.indexOf(']]>', lt); e = c < 0 ? n : c + 3; }
      else { const c = text.indexOf('>', lt); e = c < 0 ? n : c + 1; }
      add({ type: 'cm', tag: /^<!doctype/i.test(text.slice(lt, lt + 9)) ? '#doctype' : '#comment', start: lt, end: e, children: [] });
      i = e; continue;
    }
    // закрывающий тег
    if (text[lt + 1] === '/') {
      const m = /^<\/([A-Za-z][^\s/>]*)/.exec(text.slice(lt, lt + 80));
      const gt = text.indexOf('>', lt), e = gt < 0 ? n : gt + 1;
      if (!m) { i = e; continue; }
      const name = m[1].toLowerCase();
      i = e;
      if (name === 'body' || name === 'html') {
        // содержимое после </body> браузер всё равно кладёт в body
        const b = stack.find(x => x.tag === name);
        if (b && b.closeStart < 0) { b.closeStart = lt; b.end = e; b.closed = true; }
        continue;
      }
      let k = -1;
      const foreign = inForeign();
      for (let j = stack.length - 1; j > 0; j--) {
        const t = stack[j].tag;
        if (t === name) { k = j; break; }
        if (foreign) continue;
        if (DZ_SPECIAL.has(name) ? DZ_SCOPE.has(t) && !(TBL_B.has(name) || CELL.has(name) || TR.has(name) || SECT.has(name) || name === 'caption') || (CELL.has(name) || TR.has(name) || SECT.has(name)) && t === 'table' : DZ_FORMAT.has(name) ? DZ_SCOPE.has(t) : DZ_SPECIAL.has(t)) break;
      }
      if (k < 0) continue; // лишний закрывающий тег — остаётся в тексте как есть
      for (let j = stack.length - 1; j > k; j--) if (!DZ_NOEND.has(stack[j].tag)) stack[j].loose = true;
      popTo(k + 1, lt);
      const node = stack.pop();
      node.closeStart = lt; node.end = e; node.closed = true;
      continue;
    }
    // открывающий тег
    const t = dzReadTag(text, lt), tag = t.name.toLowerCase();
    if (t.broken) { // тег не закончен — дальше ничего разобрать нельзя, трогать не будем
      add({ type: 'cm', tag: '#broken', start: lt, end: n, children: [] });
      doc.broken = true; i = n; break;
    }
    const foreign = inForeign();
    if (!foreign) {
      if (tag === 'body' || tag === 'html' || tag === 'head') {
        if (doc[tag]) { i = t.end; add({ type: 'cm', tag: '#extra', start: lt, end: t.end, children: [] }); continue; }
        if (tag === 'body') popTo(doc.html ? stack.indexOf(doc.html) + 1 : 1, lt);
      } else if (doc.head && stack.includes(doc.head) && top() === doc.head && !DZ_HEAD.has(tag)) popTo(stack.indexOf(doc.head), lt);
      if (DZ_CLOSES_P.has(tag)) { const k = findUp(P, P_B); if (k > 0) popTo(k, lt); }
      if (tag === 'li') { const k = findUp(LI, LIST_B); if (k > 0) popTo(k, lt); }
      else if (tag === 'dd' || tag === 'dt') { const k = findUp(DD, LIST_B); if (k > 0) popTo(k, lt); }
      else if (CELL.has(tag)) { const k = findUp(CELL, TBL_B); if (k > 0) popTo(k, lt); }
      else if (tag === 'tr') { const k = findUp(TR, TBL_B); if (k > 0) popTo(k, lt); else { const c = findUp(set('caption', 'colgroup'), TBL_B); if (c > 0) popTo(c, lt); } }
      else if (SECT.has(tag)) { const k = findUp(set('tbody', 'thead', 'tfoot', 'caption', 'colgroup'), TBL_B); if (k > 0) popTo(k, lt); }
      else if (tag === 'option') { if (top().tag === 'option') popTo(stack.length - 1, lt); }
      else if (tag === 'optgroup') { const k = findUp(OPTG, set('select')); if (k > 0) popTo(k, lt); else if (findUp(OPT, set('select')) > 0) popTo(findUp(OPT, set('select')), lt); }
      else if (tag === 'button') { const k = findUp(BTN, DZ_SCOPE); if (k > 0) popTo(k, lt); }
      else if (/^h[1-6]$/.test(tag) && /^h[1-6]$/.test(top().tag)) popTo(stack.length - 1, lt);
    }
    const node = add({ type: 'el', tag, name: t.name, start: lt, nameEnd: t.nameEnd, openEnd: t.end, closeStart: -1, end: -1, attrs: t.attrs, children: [], closed: false, foreign });
    if (!foreign && (tag === 'body' || tag === 'html' || tag === 'head')) doc[tag] = node;
    i = t.end;
    if ((!foreign && HTML_VOID.has(tag)) || (foreign || tag === 'svg' || tag === 'math') && t.selfClose) { node.void = true; node.closeStart = node.end = t.end; node.closed = true; continue; }
    if (DZ_RAW.has(tag) && !(foreign && tag !== 'script' && tag !== 'style')) {
      const re = new RegExp('</' + tag + '(?=[\\s/>])', 'ig'); re.lastIndex = i;
      const m = re.exec(text), cs = m ? m.index : n;
      if (cs > i) node.children.push(doc.nodes[doc.nodes.push({ type: 'text', tag: '#text', raw: true, id: doc.nodes.length, parent: node, start: i, end: cs, children: [] }) - 1]);
      node.closeStart = cs;
      const gt = m ? text.indexOf('>', cs) : -1;
      node.end = i = gt < 0 ? n : gt + 1; node.closed = !!m;
      continue;
    }
    stack.push(node);
  }
  for (let j = stack.length - 1; j > 0; j--) if (stack[j].closeStart < 0 && !DZ_NOEND.has(stack[j].tag)) stack[j].loose = true;
  popTo(1, n);
  return doc;
}
/** Закрывающий тег не обязателен */
const DZ_NOEND = new Set(['p', 'li', 'dt', 'dd', 'tr', 'td', 'th', 'thead', 'tbody', 'tfoot', 'option', 'optgroup', 'colgroup', 'caption', 'html', 'head', 'body']);
const DZ_HEAD = new Set(['title', 'meta', 'link', 'style', 'script', 'base', 'noscript', 'template']);

/* ---------- Сущности ---------- */
const DZ_ENT = { quot: '"', apos: "'", amp: '&', lt: '<', gt: '>', nbsp: '\u00a0', laquo: '«', raquo: '»', mdash: '—', ndash: '–', copy: '©', hellip: '…', times: '×', middot: '·', bull: '•', rarr: '→', larr: '←', shy: '\u00ad', reg: '®', trade: '™', deg: '°', euro: '€', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', bdquo: '„', check: '✓', minus: '−' };
function dzDecode(s) {
  if (!s.includes('&')) return s;
  return s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));?/gi, (m, h, d, name) => {
    if (name) return name in DZ_ENT && m.endsWith(';') ? DZ_ENT[name] : m;
    const c = parseInt(h || d, h ? 16 : 10);
    return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : m;
  });
}
const dzEscText = s => s.replace(/&(?=#|[a-z]+;)/gi, '&amp;').replace(/</g, '&lt;').replace(/\u00a0/g, '&nbsp;');
const dzEscAttr = (s, q = '"') => s.replace(/&(?=#|[a-z]+;)/gi, '&amp;').replace(q === "'" ? /'/g : /"/g, q === "'" ? '&#39;' : '&quot;');

/* ---------- Запросы к дереву ---------- */
const dzAttr = (node, name) => { const a = node.attrs && node.attrs.find(x => x.name === name); return a ? a.value : null; };
const dzClasses = node => (dzAttr(node, 'class') || '').split(/\s+/).filter(Boolean);
const dzKids = node => node.children.filter(c => c.type === 'el');
/** Ближайший предок-элемент, который есть в тексте */
const dzParent = node => node && node.parent && node.parent.id >= 0 ? node.parent : null;
const dzBody = doc => doc.body || doc.root;
const dzOuter = (doc, node) => doc.text.slice(node.start, node.end);
const dzInner = (doc, node) => doc.text.slice(node.openEnd, node.closeStart);
function dzNodeAt(doc, start) { return doc.els.find(n => n.start === start) || null; }
function dzContains(a, b) { for (let p = b; p; p = p.parent) if (p === a) return true; return false; }
/** Видимый текст элемента */
function dzTextOf(doc, node) {
  let s = '';
  (function walk(x) { for (const c of x.children) { if (c.type === 'text' && !c.raw) s += dzDecode(doc.text.slice(c.start, c.end)); else if (c.type === 'el' && !DZ_RAW.has(c.tag)) walk(c); } })(node);
  return s.replace(/\s+/g, ' ').trim();
}
/** Самый глубокий элемент под позицией курсора в коде */
function dzNodeAtOffset(doc, pos) {
  let best = null;
  for (const n of doc.els) if (n.start <= pos && pos < n.end) best = n; else if (n.start > pos) break;
  return best;
}
/** Страница пустая или почти пустая — предложить шаблоны */
function dzIsBlank(text) {
  const doc = dzParse(text), b = dzBody(doc);
  let els = 0, chars = 0;
  (function walk(x) { for (const c of x.children) { if (c.type === 'text' && !c.raw) chars += text.slice(c.start, c.end).trim().length; else if (c.type === 'el' && !DZ_HEAD.has(c.tag) && c.tag !== 'html' && c.tag !== 'head') { els++; walk(c); } else if (c.tag === 'html') walk(c); } })(b);
  return els <= 3 && chars < 60 && !doc.els.some(n => n.tag === 'script' && n.closeStart - n.openEnd > 40);
}
/** Найти в новом дереве тот же элемент, что в старом: по неизменённому началу/концу текста, затем по пути */
function dzRemap(oldDoc, node, newDoc) {
  if (!node || !oldDoc) return null;
  const a = oldDoc.text, b = newDoc.text;
  if (a === b) return newDoc.nodes[node.id] || null;
  let p = 0; const max = Math.min(a.length, b.length);
  while (p < max && a[p] === b[p]) p++;
  let s = 0;
  while (s < max - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  let hit = null;
  if (node.start < p) hit = dzNodeAt(newDoc, node.start);
  else if (node.start >= a.length - s) hit = dzNodeAt(newDoc, node.start + b.length - a.length);
  if (hit && hit.tag === node.tag) return hit;
  const path = [];
  for (let x = node; x && x.id >= 0; x = x.parent) path.unshift(dzKids(x.parent).indexOf(x));
  let cur = newDoc.root;
  for (const k of path) { const kids = dzKids(cur); cur = kids[Math.min(k, kids.length - 1)]; if (!cur) return null; }
  return cur.tag === node.tag ? cur : null;
}
/** Названия элементов по-русски (передаётся и в мост холста — без внешних имён) */
function dzName(tag, cls) {
  const C = { 'ui-btn': 'Кнопка', 'ui-card': 'Карточка', 'ui-row': 'Строка', 'ui-stack': 'Колонка', 'ui-grid': 'Сетка', 'ui-box': 'Контейнер', 'ui-wrap': 'Контейнер', 'ui-badge': 'Бейдж', 'ui-avatar': 'Аватар', 'ui-ic': 'Иконка', 'ui-sec': 'Секция', 'ui-hero': 'Первый экран', 'ui-kpi': 'Показатель', 'ui-progress': 'Прогресс', 'ui-switch': 'Переключатель', 'ui-check': 'Флажок', 'ui-field': 'Поле', 'ui-alert': 'Уведомление', 'ui-side': 'Боковое меню', 'ui-tabbar': 'Нижняя панель', 'ui-bar': 'Шапка', 'ui-divider': 'Разделитель' };
  for (const c of String(cls || '').split(/\s+/)) if (C[c]) return C[c];
  const T = { html: 'Документ', body: 'Страница', header: 'Шапка', footer: 'Подвал', nav: 'Меню', main: 'Содержимое', section: 'Секция', article: 'Карточка', aside: 'Боковая панель', div: 'Блок', p: 'Текст', span: 'Фрагмент', h1: 'Заголовок 1', h2: 'Заголовок 2', h3: 'Заголовок 3', h4: 'Заголовок 4', h5: 'Заголовок 5', h6: 'Заголовок 6', a: 'Ссылка', button: 'Кнопка', img: 'Картинка', picture: 'Картинка', svg: 'Рисунок', video: 'Видео', audio: 'Звук', iframe: 'Вставка', ul: 'Список', ol: 'Список', li: 'Пункт', table: 'Таблица', thead: 'Шапка таблицы', tbody: 'Строки', tr: 'Строка таблицы', td: 'Ячейка', th: 'Заголовок ячейки', form: 'Форма', label: 'Подпись', input: 'Поле', textarea: 'Поле текста', select: 'Список выбора', option: 'Вариант', details: 'Раскрывашка', summary: 'Заголовок', dialog: 'Окно', figure: 'Иллюстрация', figcaption: 'Подпись', blockquote: 'Цитата', hr: 'Разделитель', pre: 'Код', code: 'Код', strong: 'Жирный', b: 'Жирный', em: 'Курсив', i: 'Курсив', small: 'Мелкий текст', br: 'Перенос', style: 'Стили', script: 'Скрипт', template: 'Заготовка', progress: 'Прогресс', fieldset: 'Группа полей', legend: 'Подпись группы', dl: 'Список', dt: 'Термин', dd: 'Описание', canvas: 'Холст', time: 'Время' };
  return T[tag] || tag;
}
/** Может ли элемент parent содержать child (передаётся и в мост холста — без внешних имён) */
function dzCanContain(parent, child) {
  if (/^(img|input|br|hr|video|audio|iframe|select|textarea|svg|canvas|progress|meter|embed|object|picture|script|style|title|option|p|h[1-6]|area|col|source|track|wbr|template|noscript|pre)$/.test(parent)) return /^(p|h[1-6]|pre)$/.test(parent) && /^(a|b|i|em|strong|span|img|svg|br|small|code|mark|button|input|label|select)$/.test(child) || parent === 'select' && child === 'option';
  if (child === 'li') return parent === 'ul' || parent === 'ol' || parent === 'menu';
  if (/^(ul|ol|menu)$/.test(parent)) return false;
  if (child === 'tr') return /^(table|tbody|thead|tfoot)$/.test(parent);
  if (child === 'td' || child === 'th') return parent === 'tr';
  if (/^(tbody|thead|tfoot|caption|colgroup)$/.test(child)) return parent === 'table';
  if (/^(table|tbody|thead|tfoot|tr|colgroup)$/.test(parent)) return false;
  if (child === 'option') return parent === 'select' || parent === 'optgroup' || parent === 'datalist';
  if (child === 'dt' || child === 'dd') return parent === 'dl';
  if (parent === 'dl') return child === 'div';
  if (child === 'summary') return parent === 'details';
  if (/^(b|i|em|strong|small|code|mark|u|s)$/.test(parent)) return /^(a|b|i|em|strong|span|img|svg|br|small|code|mark)$/.test(child);
  if (parent === 'button' || parent === 'a') return !/^(a|button|input|select|textarea|form|table)$/.test(child);
  if (parent === 'span' || parent === 'label' || parent === 'summary') return /^(a|b|i|em|strong|span|img|svg|br|small|code|mark|input|select|textarea|button|progress|div)$/.test(child);
  if (parent === 'form' && child === 'form') return false;
  return parent !== 'html' && parent !== 'head';
}

/** Подходит ли поддерево с тегами tags в узел parent: ссылка в ссылке, кнопка в кнопке, форма в форме ломают разметку */
function dzFits(parent, tag, tags = [tag]) {
  if (!dzCanContain(parent.id < 0 ? 'body' : parent.tag, tag)) return false;
  for (let p = parent; p && p.id >= 0; p = p.parent) {
    if (p.foreign || p.tag === 'svg') return false;
    if ((p.tag === 'a' || p.tag === 'button') && tags.some(t => t === 'a' || t === 'button')) return false;
    if (p.tag === 'form' && tags.includes('form') || p.tag === 'p' && tags.some(t => DZ_CLOSES_P.has(t))) return false;
  }
  return true;
}
const dzTags = node => { const out = []; (function walk(n) { out.push(n.tag); for (const c of dzKids(n)) walk(c); })(node); return out; };

/* ---------- Правки ---------- */
function dzApplyEdits(text, edits) {
  let out = '', at = 0;
  for (const e of edits.slice().sort((a, b) => a.start - b.start || a.end - b.end)) {
    if (e.start < at) throw new Error('Правки пересекаются');
    out += text.slice(at, e.start) + e.text; at = e.end;
  }
  return out + text.slice(at);
}
/** Новая позиция после правок; позиция внутри заменённого куска — его начало */
function dzMapPos(pos, edits) {
  let d = 0;
  for (const e of edits.slice().sort((a, b) => a.start - b.start || a.end - b.end)) {
    if (e.end <= pos && !(e.start === pos && e.end === pos && e.after)) d += e.text.length - (e.end - e.start);
    else if (e.start < pos) return e.start + d;
  }
  return pos + d;
}
/**
 * Последовательность правок одним шагом отмены: каждая считается от текущего текста.
 * tx.doc — свежий разбор, tx.keep(узел) — «закладка», которая переживает правки.
 */
function dzTx(text) {
  const tx = { text, steps: [], marks: [], select: null, _doc: null };
  Object.defineProperty(tx, 'doc', { get() { return tx._doc || (tx._doc = dzParse(tx.text)); } });
  tx.apply = edits => {
    edits = edits.filter(e => tx.text.slice(e.start, e.end) !== e.text);
    if (!edits.length) return tx;
    const next = dzApplyEdits(tx.text, edits);
    for (const m of tx.marks) m.pos = dzMapPos(m.pos, edits);
    tx.steps.push(edits); tx.text = next; tx._doc = null;
    return tx;
  };
  tx.keep = node => { const m = { pos: node.start }; tx.marks.push(m); m.node = () => dzNodeAt(tx.doc, m.pos); return m; };
  return tx;
}

/* ---------- Атрибуты ---------- */
function dzAttrEdit(doc, node, name, value) {
  const a = node.attrs.find(x => x.name === name);
  if (value == null) {
    if (!a) return [];
    let s = a.start; while (s > node.nameEnd && /\s/.test(doc.text[s - 1])) s--;
    return [{ start: s, end: a.end, text: '' }];
  }
  value = String(value);
  if (a && a.value === value && (a.vStart != null || value === '')) return [];
  if (a && a.quote) return [{ start: a.vStart, end: a.vEnd, text: dzEscAttr(value, a.quote) }];
  if (a) return [{ start: a.start, end: a.end, text: `${doc.text.slice(a.start, a.start + a.name.length)}="${dzEscAttr(value)}"` }];
  const last = node.attrs[node.attrs.length - 1], at = last ? last.end : node.nameEnd;
  return [{ start: at, end: at, text: value === '' && DZ_BOOL.has(name) ? ' ' + name : ` ${name}="${dzEscAttr(value)}"`, after: true }];
}
const DZ_BOOL = new Set(['disabled', 'checked', 'required', 'readonly', 'multiple', 'hidden', 'open', 'controls', 'loop', 'muted', 'autoplay', 'novalidate', 'selected', 'autofocus', 'popover', 'download']);
function dzClassEdit(doc, node, add = [], remove = []) {
  const cur = dzClasses(node), next = [...cur.filter(c => !remove.includes(c)), ...add.filter(c => !cur.includes(c))];
  if (next.join(' ') === cur.join(' ')) return [];
  return dzAttrEdit(doc, node, 'class', next.length ? next.join(' ') : null);
}

/* ---------- Объявления CSS: «свойство: значение» ---------- */
/** Составные свойства: запись целого убирает его части */
const DZ_SHORT = {
  padding: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'padding-inline', 'padding-block'],
  margin: ['margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'margin-inline', 'margin-block'],
  background: ['background-color', 'background-image', 'background-size', 'background-position', 'background-repeat'],
  border: ['border-width', 'border-style', 'border-color', 'border-top', 'border-right', 'border-bottom', 'border-left'],
  'border-radius': ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius'],
  gap: ['row-gap', 'column-gap'], flex: ['flex-grow', 'flex-shrink', 'flex-basis'], inset: ['top', 'right', 'bottom', 'left'], overflow: ['overflow-x', 'overflow-y'],
};
function dzDecls(css, base = 0) {
  const { m } = cssMask(css);
  const out = [];
  let s = 0, depth = 0;
  const push = e => {
    const seg = m.slice(s, e), c = seg.indexOf(':');
    const lead = /^\s*/.exec(seg)[0].length;
    if (c > 0 && seg.trim()) {
      const prop = seg.slice(lead, c).trim();
      let vs = s + c + 1; while (vs < e && /\s/.test(css[vs])) vs++;
      let ve = e; while (ve > vs && /\s/.test(css[ve - 1])) ve--;
      let value = css.slice(vs, ve); const imp = /\s*!\s*important\s*$/i.exec(value);
      if (imp) value = value.slice(0, imp.index);
      if (/^[-\w]+$/.test(prop)) out.push({ prop: prop.startsWith('--') ? prop : prop.toLowerCase(), value: value.trim(), important: !!imp, start: base + s + lead, end: base + e, vStart: base + vs, vEnd: base + ve });
    }
    s = e + 1;
  };
  for (let i = 0; i < m.length; i++) {
    const c = m[i];
    if (c === '(') depth++; else if (c === ')') depth--; else if (c === ';' && depth <= 0) { push(i); depth = 0; }
  }
  push(m.length);
  return out;
}
/** Изменить объявления в тексте блока: props = { свойство: значение|null }. Остальное не трогается */
function dzSetDecls(css, props, { important = false } = {}) {
  let text = css;
  for (const prop in props) {
    const value = props[prop], decls = dzDecls(text);
    const same = decls.filter(d => d.prop === prop), keep = value != null && value !== '' ? same[same.length - 1] : null;
    const drop = decls.filter(d => d !== keep && (d.prop === prop || value != null && (DZ_SHORT[prop] || []).includes(d.prop)));
    const edits = drop.map(d => {
      let a = d.start, b = d.end; if (text[b] === ';') b++;
      while (a > 0 && /[^\S\n]/.test(text[a - 1])) a--;
      if (text[a - 1] === '\n' && /^[^\S\n]*(\r?\n|$)/.test(text.slice(b))) { a--; if (text[a - 1] === '\r') a--; }
      return { start: a, end: b, text: '' };
    });
    const val = v => v + (important ? ' !important' : '');
    if (keep) edits.push({ start: keep.vStart, end: keep.vEnd, text: val(value) });
    text = dzApplyEdits(text, edits);
    if (value != null && value !== '' && !keep) {
      const rest = dzDecls(text), last = rest[rest.length - 1];
      const nl = /\r?\n/.exec(text);
      if (!last) text = nl ? text.replace(/\s*$/, m => `${nl[0]}${/[^\S\n]*$/.exec(m)[0]}  ${prop}: ${val(value)};` + m) : (text.trim() ? text.replace(/\s*$/, '') + ' ' : (text ? ' ' : '')) + `${prop}: ${val(value)};` + (text ? ' ' : '');
      else {
        const semi = text[last.end] === ';', at = last.end + (semi ? 1 : 0);
        const ls = text.lastIndexOf('\n', last.start - 1), lead = ls >= 0 && !text.slice(ls + 1, last.start).trim() ? (nl ? nl[0] : '\n') + text.slice(ls + 1, last.start) : ' ';
        // точка с запятой ставится сразу за значением, а не после пробелов и переносов
        let end = at; if (!semi) end = last.vEnd;
        text = text.slice(0, end) + (semi ? '' : ';') + `${lead}${prop}: ${val(value)};` + text.slice(end);
      }
    }
  }
  return text;
}
/** Стиль элемента (атрибут style) */
function dzStyleEdit(doc, node, props) {
  const cur = dzAttr(node, 'style') || '';
  let next = dzSetDecls(cur, props).trim();
  if (!next.includes('\n') && next.endsWith(';') && !/;\s*$/.test(cur)) next = next.replace(/;$/, '');
  if (next === cur.trim()) return [];
  return dzAttrEdit(doc, node, 'style', next || null);
}
const dzInlineStyle = node => Object.fromEntries(dzDecls(dzAttr(node, 'style') || '').map(d => [d.prop, d.value]));

/* ---------- Правила CSS в <style> ---------- */
/** Плоский список правил: { sel, sels, at: [условия], bodyStart, bodyEnd, start, end } — позиции от начала css */
function dzCssRules(css, base = 0) {
  const { m } = cssMask(css);
  const out = [];
  (function block(i, end, at, nest) {
    let s = i;
    while (i < end) {
      const c = m[i];
      if (c === ';') { s = ++i; continue; }
      if (c === '}') { s = ++i; continue; }
      if (c !== '{') { i++; continue; }
      let d = 1, j = i + 1;
      while (j < end && d) { if (m[j] === '{') d++; else if (m[j] === '}') d--; j++; }
      const close = d ? end : j - 1;
      let a = s; while (a < i && /\s/.test(m[a])) a++;
      const head = m.slice(a, i).trim().replace(/\s+/g, ' ');
      if (/^@(media|supports|layer|container|scope)/i.test(head)) block(i + 1, close, [...at, css.slice(a, i).trim().replace(/\s+/g, ' ')], nest);
      else if (!head.startsWith('@')) {
        out.push({ sel: head, sels: head.split(',').map(x => x.trim()), at, nest, start: base + a, bodyStart: base + i + 1, bodyEnd: base + close, end: base + (d ? end : j) });
        if (m.slice(i + 1, close).includes('{')) block(i + 1, close, at, true);
      }
      s = i = d ? end : j;
    }
  })(0, m.length, [], false);
  return out;
}
/** Все <style> документа с правилами */
function dzStyles(doc) {
  return doc.els.filter(n => n.tag === 'style' && !n.foreign && n.closed).map(node => ({ node, own: node.attrs.some(a => a.name === 'data-codepad'), css: dzInner(doc, node), rules: dzCssRules(dzInner(doc, node), node.openEnd) }));
}
const DZ_BREAK = { tablet: 1024, phone: 640 };
const dzMediaOf = device => DZ_BREAK[device] ? `@media (max-width: ${DZ_BREAK[device]}px)` : null;
const dzMediaIs = (at, device) => device && DZ_BREAK[device] ? at.length === 1 && new RegExp(`^@media\\s*(?:screen and\\s*)?\\(\\s*max-width\\s*:\\s*${DZ_BREAK[device]}px\\s*\\)$`, 'i').test(at[0]) : at.length === 0;
/** Последнее правило ровно с таким селектором на нужной ширине */
function dzFindRule(doc, sel, device) {
  let hit = null;
  for (const st of dzStyles(doc)) for (const r of st.rules) if (!r.nest && dzMediaIs(r.at, device) && r.sels.includes(sel)) hit = r;
  return hit;
}
const dzRuleDecls = (doc, r) => r ? Object.fromEntries(dzDecls(doc.text.slice(r.bodyStart, r.bodyEnd)).map(d => [d.prop, d.value])) : {};
/** Классы элемента, для которых в <style> страницы есть правила */
function dzClassRules(doc, node) {
  const all = dzStyles(doc).flatMap(s => s.rules);
  return dzClasses(node).filter(c => !/^dz-/.test(c) && all.some(r => r.sels.includes('.' + c)));
}
/** Добавить CSS в конец <style data-codepad>; нет такого — создать в конце head */
function dzAppendCss(tx, css) {
  const doc = tx.doc, nl = doc.eol;
  const own = dzStyles(doc).filter(s => s.own).pop();
  css = css.replace(/\r?\n/g, nl);
  if (own) {
    const at = own.node.closeStart, before = doc.text.slice(own.node.openEnd, at), tail = /[^\S\n]*$/.exec(before)[0];
    const pos = at - tail.length, ind = tail;
    return tx.apply([{ start: pos, end: pos, text: (/\n$/.test(before.slice(0, before.length - tail.length)) || !before.trim() && before.includes('\n') ? '' : nl) + dzIndent(css, ind, nl, true) + nl }]);
  }
  const wrap = `<style data-codepad>${nl}${css}${nl}</style>`;
  if (doc.head && doc.head.closed) {
    const at = doc.head.closeStart, ls = doc.text.lastIndexOf('\n', at - 1) + 1, alone = !doc.text.slice(ls, at).trim() && ls > doc.head.openEnd;
    return tx.apply([{ start: alone ? ls : at, end: alone ? ls : at, text: wrap + nl }]);
  }
  // head без закрывающего тега или его нет: перед body, иначе — в начало, после doctype и html
  let at = 0;
  if (doc.body) at = doc.body.start;
  else if (doc.html) at = doc.html.openEnd;
  else { const dt = doc.nodes.find(n => n.tag === '#doctype'); if (dt) at = dt.end; }
  return tx.apply([{ start: at, end: at, text: (at && !doc.body ? nl : '') + wrap + nl }]);
}
/** Записать свойства в правило sel (для ширины device); правила нет — создать */
function dzSetRule(tx, sel, props, { device = null, important = false } = {}) {
  const doc = tx.doc, r = dzFindRule(doc, sel, device);
  if (r && r.sels.length === 1) {
    const body = doc.text.slice(r.bodyStart, r.bodyEnd), next = dzSetDecls(body, dzMergeBg(body, props), { important });
    if (!next.trim() && dzStyles(doc).some(s => s.own && s.rules.some(x => x.start === r.start))) {
      let a = r.start, b = r.end; while (/[^\S\n]/.test(doc.text[a - 1])) a--; if (doc.text[b] === '\r') b++; if (doc.text[b] === '\n') b++;
      return tx.apply([{ start: a, end: b, text: '' }]);
    }
    return tx.apply([{ start: r.bodyStart, end: r.bodyEnd, text: next }]);
  }
  const set = Object.fromEntries(Object.entries(props).filter(([, v]) => v != null && v !== ''));
  if (!Object.keys(set).length) return tx;
  const rule = `${sel} { ${dzSetDecls('', set, { important }).trim()} }`;
  const media = dzMediaOf(device);
  if (!media) return dzAppendCss(tx, rule);
  // дописать в последний такой же @media своего <style>
  const own = dzStyles(doc).filter(s => s.own).pop();
  const last = own && own.rules.filter(x => dzMediaIs(x.at, device)).pop();
  if (last && last === own.rules[own.rules.length - 1]) {
    const ls = doc.text.lastIndexOf('\n', last.start - 1), ind = doc.text.slice(ls + 1, last.start);
    return tx.apply([{ start: last.end, end: last.end, text: ind.trim() ? ' ' + rule : doc.eol + ind + rule }]);
  }
  return dzAppendCss(tx, `${media} {\n  ${rule}\n}`);
}
/** background: <простой цвет> и новый background-color — заменить одно другим, а не копить */
function dzMergeBg(body, props) {
  if (!props['background-color']) return props;
  const bg = dzDecls(body).filter(d => d.prop === 'background').pop();
  if (!bg || !/^(#[\da-f]{3,8}|[a-z]+|var\(--[\w-]+\)|(?:rgb|hsl)a?\([^()]*\)|color-mix\(.*\))$/i.test(bg.value)) return props;
  const { 'background-color': c, ...rest } = props;
  return Object.assign({ background: c }, rest);
}
/** Личный класс элемента dz-xxxxx — для @media и :hover */
function dzOwnClass(tx, mark, seed) {
  const node = mark.node(), has = dzClasses(node).find(c => /^dz-[a-z0-9]{3,8}$/.test(c));
  if (has && tx.doc.els.filter(n => dzClasses(n).includes(has)).length === 1) return has;
  let c; do c = 'dz-' + (seed || Math.random().toString(36).slice(2, 7)); while (tx.text.includes(c) && !(seed = null));
  tx.apply(dzClassEdit(tx.doc, node, [c], has ? [has] : []));
  if (has) { // копия элемента: личные стили переносим на новый класс
    const extra = dzStyles(tx.doc).flatMap(s => s.rules).filter(r => !r.nest && r.sels.some(s => s === '.' + has || s === `.${has}:hover`));
    for (const r of extra.map(r => ({ sel: r.sel, at: r.at, css: tx.doc.text.slice(r.bodyStart, r.bodyEnd).trim() }))) dzAppendCss(tx, (r.at.length ? r.at[0] + ' {\n  ' : '') + `${r.sel.split(has).join(c)} { ${r.css} }` + (r.at.length ? '\n}' : ''));
  }
  return c;
}
/**
 * Стиль элемента с учётом того, у кого и на какой ширине менять.
 * scope: 'el' — только этот элемент, 'имя-класса' — все с этим классом; device: null | 'tablet' | 'phone'; state: '' | ':hover'
 */
function dzStyle(tx, mark, props, { scope = 'el', device = null, state = '' } = {}) {
  if (scope !== 'el') return dzSetRule(tx, '.' + scope + state, props, { device });
  if (!device && !state) return tx.apply(dzStyleEdit(tx.doc, mark.node(), dzMergeBg(dzAttr(mark.node(), 'style') || '', props)));
  return dzSetRule(tx, '.' + dzOwnClass(tx, mark) + state, props, { device, important: true });
}
/** Какие свойства заданы прямо здесь (для отметок и сброса в панели) */
function dzStyleHere(doc, node, { scope = 'el', device = null, state = '' } = {}) {
  if (scope !== 'el') return dzRuleDecls(doc, dzFindRule(doc, '.' + scope + state, device));
  if (!device && !state) return dzInlineStyle(node);
  const own = dzClasses(node).find(c => /^dz-[a-z0-9]{3,8}$/.test(c));
  return own ? dzRuleDecls(doc, dzFindRule(doc, '.' + own + state, device)) : {};
}

/* ---------- Переменные темы ---------- */
/** Переменные страницы: { '--имя': значение } из :root / html / body вне @media */
function dzVars(doc) {
  const out = {};
  for (const st of dzStyles(doc)) for (const r of st.rules) if (!r.at.length && !r.nest && r.sels.some(s => s === ':root' || s === 'html' || s === 'body'))
    for (const d of dzDecls(doc.text.slice(r.bodyStart, r.bodyEnd))) if (d.prop.startsWith('--')) out[d.prop] = d.value;
  return out;
}
/** Записать переменные: где уже есть — там и меняем, новые — в :root */
function dzSetVars(tx, vars, extra = {}) {
  const rest = Object.assign({}, vars, extra), doc = tx.doc, edits = [];
  const seen = {};
  for (const st of dzStyles(doc)) for (const r of st.rules) if (!r.at.length && !r.nest && r.sels.some(s => s === ':root' || s === 'html' || s === 'body'))
    for (const d of dzDecls(doc.text.slice(r.bodyStart, r.bodyEnd), r.bodyStart)) if (d.prop in rest && (d.prop.startsWith('--') || r.sels.includes(':root'))) seen[d.prop] = d;
  for (const k in seen) { edits.push({ start: seen[k].vStart, end: seen[k].vEnd, text: String(rest[k]) }); delete rest[k]; }
  tx.apply(edits);
  if (Object.keys(rest).length) {
    const r = dzFindRule(tx.doc, ':root', null);
    if (r) { const body = tx.doc.text.slice(r.bodyStart, r.bodyEnd); tx.apply([{ start: r.bodyStart, end: r.bodyEnd, text: dzSetDecls(body, rest) }]); }
    else dzAppendCss(tx, ':root {\n' + Object.entries(rest).map(([k, v]) => `  ${k}: ${v};`).join('\n') + '\n}');
  }
  return tx;
}

/* ---------- Вставка, удаление, перенос ---------- */
/** Отступ строки, на которой стоит позиция (если до неё только пробелы) */
function dzLineIndent(text, pos) {
  const ls = text.lastIndexOf('\n', pos - 1) + 1;
  return /^[^\S\n]*/.exec(text.slice(ls, pos))[0];
}
const dzAlone = (text, pos) => !text.slice(text.lastIndexOf('\n', pos - 1) + 1, pos).trim();
/** Сдвинуть строки под отступ; содержимое pre/textarea/script с переносами не трогаем */
function dzIndent(html, indent, nl = '\n', first = false) {
  const lines = html.replace(/\r\n/g, '\n').split('\n');
  if (lines.length === 1 || /<(pre|textarea|script)\b[^>]*>[^<]*\n/i.test(html)) return (first ? indent : '') + (nl === '\n' ? html : html.replace(/\r?\n/g, nl));
  const rest = lines.slice(first ? 0 : 1).filter(l => l.trim());
  const cut = rest.length ? Math.min(...rest.map(l => /^\s*/.exec(l)[0].length)) : 0;
  return lines.map((l, i) => i === 0 && !first ? l : l.trim() ? indent + l.slice(cut) : '').join(nl);
}
const dzUnit = doc => { const m = /\n([ \t]+)</.exec(doc.text); return m ? (m[1][0] === '\t' ? '\t' : m[1].length >= 4 && !/\n {2}</.test(doc.text) ? '    ' : '  ') : '  '; };
/** Вставить HTML относительно узла: where = 'before' | 'after' | 'into' (в конец) | 'first'. Возвращает закладку на вставленный элемент */
function dzInsert(tx, ref, where, html) {
  const doc = tx.doc, text = doc.text, nl = doc.eol;
  html = html.trim();
  const inline = DZ_INLINE.has(((/^<([a-z][\w-]*)/i.exec(html) || [])[1] || '').toLowerCase());
  let at, body, lead = 0;
  const kids = where === 'into' || where === 'first' ? dzKids(ref) : [];
  if (where === 'into' && kids.length) { const last = kids.filter(k => k.end <= ref.closeStart && !(ref.tag === 'body' && k.tag === 'script')).pop(); if (last && text.slice(last.end, ref.closeStart).trim() && !kids.some(k => k.start >= last.end)) { /* после элемента идёт текст — дописываем в самый конец */ } else if (last) { ref = last; where = 'after'; } else { ref = kids[0]; where = 'before'; } }
  else if (where === 'first' && kids.length) { ref = kids[0]; where = 'before'; }
  const touching = where === 'before' ? !dzAlone(text, ref.start) : where === 'after' ? !/^[^\S\n]*(\r?\n|$)/.test(text.slice(ref.end)) && !dzAlone(text, ref.start) : false;
  if (where === 'before') {
    const ind = dzLineIndent(text, ref.start);
    at = ref.start; body = dzIndent(html, ind, nl) + (touching ? (inline ? ' ' : '') : nl + ind);
  } else if (where === 'after') {
    const ind = dzLineIndent(text, ref.start);
    at = ref.closed || ref.void ? ref.end : dzTrimEnd(text, ref);
    const pre = touching ? (inline ? ' ' : '') : nl + ind;
    body = pre + dzIndent(html, ind, nl); lead = pre.length;
  } else {
    const inner = text.slice(ref.openEnd, ref.closeStart), base = ref.id < 0 ? '' : dzLineIndent(text, ref.start), ind = ref.id < 0 ? '' : base + dzUnit(doc);
    if (!inner.trim()) {
      const pre = ref.id < 0 && !ref.openEnd ? '' : nl + ind;
      body = pre + dzIndent(html, ind, nl) + nl + base; lead = pre.length;
      const m = { pos: ref.openEnd + lead }; m.node = () => dzNodeAt(tx.doc, m.pos);
      tx.apply([{ start: ref.openEnd, end: ref.closeStart, text: body }]); tx.marks.push(m);
      return m;
    }
    // внутри только текст: дописываем после него
    const end = ref.openEnd + inner.replace(/\s+$/, '').length, oneLine = !inner.includes('\n');
    const pre = oneLine && inline ? ' ' : nl + ind;
    at = end; body = pre + dzIndent(html, ind, nl) + (oneLine && !inline ? nl + base : ''); lead = pre.length;
  }
  tx.apply([{ start: at, end: at, text: body }]);
  const m = { pos: at + lead }; m.node = () => dzNodeAt(tx.doc, m.pos); tx.marks.push(m);
  return m;
}
/** Конец незакрытого элемента без хвостовых пробелов */
function dzTrimEnd(text, node) { let e = node.end; while (e > node.openEnd && /\s/.test(text[e - 1])) e--; return e; }
/** Диапазон удаления: элемент стоит на своих строках — вместе с ними */
function dzRemoveRange(doc, node) {
  const text = doc.text;
  let a = node.start, b = node.closed ? node.end : dzTrimEnd(text, node);
  const ls = text.lastIndexOf('\n', a - 1) + 1, tail = /^[^\S\n]*(\r?\n|$)/.exec(text.slice(b));
  if (!text.slice(ls, a).trim() && tail && (ls > 0 || tail[1])) {
    if (tail[1]) { a = ls; b += tail[0].length; } else { a = ls - 1; if (text[a - 1] === '\r') a--; b += tail[0].length; }
    if (node.parent.id >= 0 && a < node.parent.openEnd) { a = node.parent.openEnd; }
    if (node.parent.id >= 0 && node.end <= node.parent.closeStart && b > node.parent.closeStart) b = node.parent.closeStart;
  }
  return { start: a, end: b, text: '' };
}
function dzRemove(tx, node) { return tx.apply([dzRemoveRange(tx.doc, node)]); }
/** Перенести элемент к другому узлу; возвращает закладку или null, если нельзя */
function dzMove(tx, node, ref, where) {
  if (dzContains(node, ref)) return null;
  const src = dzOuterFull(tx.doc, node), mark = tx.keep(ref);
  // отступ исходного места: первая строка вырезана без него
  const html = dzDedent(src, dzLineIndent(tx.text, node.start));
  const el = ref;
  if (where === 'into' && dzKids(el).filter(k => k.end <= el.closeStart).pop() === node) return tx.keep(node);
  dzRemove(tx, node);
  const target = ref.id < 0 ? tx.doc.root : mark.node();
  if (!target) return null;
  return dzInsert(tx, target, where, html);
}
/** Исходник элемента; незакрытый li/p — без хвостовых пробелов */
function dzOuterFull(doc, node) { return doc.text.slice(node.start, node.closed ? node.end : dzTrimEnd(doc.text, node)); }
function dzDedent(html, indent) {
  if (!indent || !html.includes('\n') || /<(pre|textarea|script)\b[^>]*>[^<]*\n/i.test(html)) return html;
  return html.split('\n').map((l, i) => i && l.startsWith(indent) ? l.slice(indent.length) : l).join('\n');
}
/** Сделать id в копии уникальными, вместе со ссылками на них (for, href="#…", aria-…) */
function dzFreshIds(html, usedText) {
  const doc = dzParse(html), map = {}, used = new Set(dzParse(usedText).els.flatMap(n => [dzAttr(n, 'id'), n.tag === 'input' ? dzAttr(n, 'name') : null]).filter(Boolean));
  const fresh = v => { if (!used.has(v)) return v; const b = v.replace(/-\d+$/, ''); let k = 2; while (used.has(b + '-' + k)) k++; used.add(b + '-' + k); return b + '-' + k; };
  for (const n of doc.els) { const id = dzAttr(n, 'id'); if (id && !map[id]) map[id] = fresh(id); }
  const names = {};
  for (const n of doc.els) if (n.tag === 'input' && /^radio$/i.test(dzAttr(n, 'type') || '')) { const v = dzAttr(n, 'name'); if (v && !names[v]) names[v] = fresh(v); }
  const edits = [];
  for (const n of doc.els) for (const a of n.attrs) {
    if (a.vStart == null) continue;
    let v = a.value;
    if (['id', 'for', 'popovertarget', 'list', 'form', 'aria-controls', 'aria-labelledby', 'aria-describedby'].includes(a.name)) v = v.split(/\s+/).map(x => map[x] || x).join(' ');
    else if (a.name === 'href' && v[0] === '#' && map[v.slice(1)]) v = '#' + map[v.slice(1)];
    else if (a.name === 'name' && names[v]) v = names[v];
    if (v !== a.value) edits.push({ start: a.vStart, end: a.vEnd, text: dzEscAttr(v, a.quote || '"') });
  }
  return dzApplyEdits(html, edits);
}
function dzDuplicate(tx, node) {
  const src = dzDedent(dzOuterFull(tx.doc, node), dzLineIndent(tx.text, node.start));
  const m = dzInsert(tx, node, 'after', dzFreshIds(src, tx.text));
  const own = dzClasses(m.node()).find(c => /^dz-[a-z0-9]{3,8}$/.test(c));
  if (own) dzOwnClass(tx, m);
  return m;
}
/** Завернуть элемент: open — открывающий тег, например <div class="ui-box"> */
function dzWrap(tx, node, open) {
  const doc = tx.doc, nl = doc.eol, tag = /^<([\w-]+)/.exec(open)[1], ind = dzLineIndent(doc.text, node.start), end = node.closed ? node.end : dzTrimEnd(doc.text, node);
  const block = dzAlone(doc.text, node.start) && !DZ_INLINE.has(node.tag) || dzAlone(doc.text, node.start) && /^\s*(\r?\n|$)/.test(doc.text.slice(end));
  const src = doc.text.slice(node.start, end);
  const m = { pos: node.start }; m.node = () => dzNodeAt(tx.doc, m.pos);
  const inner = block ? nl + ind + dzUnit(doc) + dzIndent(dzDedent(src, ind), ind + dzUnit(doc), nl) + nl + ind : src;
  tx.apply([{ start: node.start, end, text: open + inner + `</${tag}>` }]); tx.marks.push(m);
  return m;
}
/** Убрать обёртку, оставив содержимое */
function dzUnwrap(tx, node) {
  const doc = tx.doc, ind = dzLineIndent(doc.text, node.start), inner = dzInner(doc, node);
  const first = dzKids(node)[0];
  const body = dzDedent(inner.trim(), first ? dzLineIndent(doc.text, first.start) : ''), text = dzIndent(body, ind, doc.eol);
  const m = { pos: node.start }; m.node = () => dzNodeAt(tx.doc, m.pos);
  tx.apply([{ start: node.start, end: node.end, text }]); tx.marks.push(m);
  return m;
}
/** Сменить тег (h2 → h3, div → section) */
function dzRetag(tx, node, tag) {
  const e = [{ start: node.start + 1, end: node.nameEnd, text: tag }];
  if (node.closed && !node.void) e.push({ start: node.closeStart + 2, end: node.closeStart + 2 + node.name.length, text: tag });
  else if (!node.void) e.push({ start: dzTrimEnd(tx.text, node), end: dzTrimEnd(tx.text, node), text: `</${tag}>` });
  return tx.apply(e);
}
/** Текст элемента без вложенных тегов */
function dzSetText(tx, node, value) {
  const inner = dzInner(tx.doc, node), a = /^\s*/.exec(inner)[0], b = inner.trim() ? /\s*$/.exec(inner)[0] : '';
  const esc = node.tag === 'textarea' || node.tag === 'title' ? value.replace(/</g, '&lt;') : dzEscText(value).replace(/\r?\n/g, '<br>');
  return tx.apply([{ start: node.openEnd, end: node.closeStart, text: a + esc + b }]);
}

/* ---------- Правка текста на холсте ---------- */
/**
 * Собрать исходник содержимого элемента из того, что получилось на холсте.
 * tree: [{ t: 'текст' } | { id, tag, attrs, c: [...] } | { cm: 'комментарий' }]. Нетронутые куски берутся из исходника как есть.
 */
function dzMergeInner(doc, node, tree) {
  const srcText = c => dzDecode(doc.text.slice(c.start, c.end)).replace(/\r\n/g, '\n');
  const pool = [];
  (function walk(x) { for (const c of x.children) { if (c.type === 'text') pool.push({ c, s: srcText(c), used: false }); else if (c.type === 'cm') pool.push({ c, cm: true, used: false }); else walk(c); } })(node);
  const hadNbsp = pool.some(p => p.s && p.s.includes('\u00a0'));
  const render = list => list.map(x => {
    if (x.t != null) {
      const hit = pool.find(p => !p.used && p.s === x.t);
      if (hit) { hit.used = true; return doc.text.slice(hit.c.start, hit.c.end); }
      return dzEscText(hadNbsp ? x.t : x.t.replace(/\u00a0/g, ' '));
    }
    if (x.cm != null) { const hit = pool.find(p => p.cm && !p.used); if (hit) { hit.used = true; return doc.text.slice(hit.c.start, hit.c.end); } return ''; }
    const src = x.id != null ? doc.nodes[x.id] : null;
    if (src && src.type === 'el' && src.tag === x.tag && dzContains(node, src)) {
      if (src.void || src.tag === 'svg' || DZ_RAW.has(src.tag)) return dzOuter(doc, src);
      return doc.text.slice(src.start, src.openEnd) + render(x.c) + (src.closed ? doc.text.slice(src.closeStart, src.end) : '');
    }
    const at = Object.entries(x.attrs || {}).filter(([k]) => /^(href|target|rel|class|style|title)$/.test(k) && !/^javascript:/i.test(x.attrs[k])).map(([k, v]) => ` ${k}="${dzEscAttr(v)}"`).join('');
    if (HTML_VOID.has(x.tag)) return `<${x.tag}${at}>`;
    if (x.tag === 'div' || x.tag === 'p') return (x.c.length && node.tag !== 'div' ? '<br>' : '') + render(x.c);
    if (x.tag === 'span' && !at || x.tag === 'font') return render(x.c);
    return `<${x.tag}${at}>${render(x.c)}</${x.tag}>`;
  }).join('');
  return render(tree).replace(/\n/g, doc.eol).replace(/\r\r\n/g, '\r\n');
}

/* ---------- Разметка для холста ---------- */
/** Текст с метками data-dz="номер" у каждого элемента; meta http-equiv убираются (чужая CSP не даст работать мосту) */
function dzAnnotate(doc) {
  const edits = [];
  for (const n of doc.els) {
    if (n.tag === 'meta' && dzAttr(n, 'http-equiv')) { edits.push({ start: n.start, end: n.end, text: '' }); continue; }
    edits.push({ start: n.nameEnd, end: n.nameEnd, text: ` data-dz="${n.id}"` });
  }
  return dzApplyEdits(doc.text, edits);
}
/**
 * Сверка с настоящим разбором браузера: где родители не совпали (ошибки вложенности),
 * узел помечается unsure — его нельзя переносить и удалять, чтобы не испортить код.
 */
function dzVerify(doc, dom) {
  const map = new Map();
  for (const e of dom.querySelectorAll('[data-dz]')) if (!map.has(+e.getAttribute('data-dz'))) map.set(+e.getAttribute('data-dz'), e); else doc.nodes[+e.getAttribute('data-dz')].unsure = true;
  let bad = 0;
  for (const n of doc.els) {
    if (n.tag === 'html' || n.tag === 'head' || n.tag === 'body') continue;
    let p = n.parent, inert = false; for (let q = p; q; q = q.parent) if (q.tag === 'template' || DZ_RAW.has(q.tag)) inert = true;
    if (inert) { n.inert = true; continue; }
    if (n.tag === 'meta') continue;
    const e = map.get(n.id);
    if (!e) { n.unsure = true; bad++; continue; }
    let d = e.parentElement; while (d && !d.hasAttribute('data-dz')) d = d.parentElement;
    const want = d ? +d.getAttribute('data-dz') : -1;
    while (p && (p.tag === 'html' || p.tag === 'head' || p.tag === 'body')) p = p.parent;
    const got = d && /^(html|head|body)$/i.test(d.tagName) ? -1 : want;
    if ((p ? p.id : -1) !== got) { n.unsure = true; bad++; }
  }
  for (const n of doc.els) if (n.unsure) for (let p = n.parent; p && p.id >= 0 && !/^(html|body|head)$/.test(p.tag); p = p.parent) p.unsure = true;
  doc.bad = bad;
  return bad;
}

/* ---------- Аккуратная разметка своих блоков ---------- */
/** Переносы и отступы для HTML из библиотеки (для чужого кода не применяется) */
function dzPretty(html, unit = '  ') {
  const doc = dzParse(html.trim());
  const flat = n => doc.text.slice(n.start, n.end).replace(/\s+/g, ' ');
  const onlyInline = n => n.children.every(c => c.type === 'text' || c.type === 'el' && DZ_INLINE.has(c.tag) && onlyInline(c));
  const out = [];
  (function walk(node, d) {
    const ind = unit.repeat(d);
    let line = '';
    const flush = () => { if (line.trim()) out.push(ind + line.trim()); line = ''; };
    for (const c of node.children) {
      if (c.type === 'text') { line += doc.text.slice(c.start, c.end).replace(/\s+/g, ' '); continue; }
      if (c.type === 'cm') { flush(); out.push(ind + doc.text.slice(c.start, c.end)); continue; }
      const s = flat(c);
      if (c.void || c.tag === 'svg' || DZ_RAW.has(c.tag)) {
        if (c.tag === 'script') { flush(); const m = doc.text.slice(c.openEnd, c.closeStart).replace(/^\n+|\s+$/g, ''); out.push(ind + doc.text.slice(c.start, c.openEnd), ...dzIndent(m, ind + unit, '\n', true).split('\n'), ind + '</script>'); continue; }
        if (DZ_INLINE.has(c.tag) || c.tag === 'br') { line += s; if (node.children.every(k => k.type !== 'text' || !doc.text.slice(k.start, k.end).trim())) flush(); } else { flush(); out.push(ind + s); }
        continue;
      }
      const hasText = node.children.some(k => k.type === 'text' && doc.text.slice(k.start, k.end).trim());
      if (DZ_INLINE.has(c.tag) && hasText && onlyInline(c)) { line += s; continue; }
      flush();
      if (onlyInline(c) && s.length < 150 || !c.children.length) { out.push(ind + s.replace(/^(<[^>]+>) /, '$1').replace(/ (<\/[\w-]+>)$/, '$1')); continue; }
      out.push(ind + doc.text.slice(c.start, c.openEnd).replace(/\s+/g, ' '));
      walk(c, d + 1);
      out.push(ind + `</${c.tag}>`);
    }
    flush();
  })(doc.root, 0);
  return out.join('\n');
}
