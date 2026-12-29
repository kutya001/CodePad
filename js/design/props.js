/* ============================================================
   Конструктор HTML: панель свойств выбранного элемента.
   Значение берётся из того места, куда будет записано (элемент,
   класс, ширина экрана, наведение), иначе — вычисленное браузером.
   ============================================================ */
const dzProp = { here: {}, open: LS.get('dzOpen', {}), stale: false, scrub: false };
const DZ_PALETTE = ['#ffffff', '#f4f4f5', '#d4d4d8', '#71717a', '#27272a', '#000000', '#c0352b', '#d9622b', '#e0a100', '#3f8f4f', '#0b7285', '#2457d6', '#6b4fb3', '#b8506a', '#fbe4e1', '#fdeedd', '#fdf3cf', '#e2f1e4', '#dcf0f2', '#e4ebfb', '#ece6f8', '#f8e9ed'];
const DZ_UNITS = ['px', '%', 'rem', 'em', 'vw', 'vh'];
const dzNamed = { 'padding-top': 'paddingTop' };
const dzCamel = p => dzNamed[p] || p.replace(/-([a-z])/g, (m, c) => c.toUpperCase());

/* ---------- Чтение значений ---------- */
function dzComputed(prop) {
  const c = dz.info && dz.info.comp; if (!c) return '';
  const map = { 'border-width': 'borderTopWidth', 'border-style': 'borderTopStyle', 'border-color': 'borderTopColor', 'border-radius': 'borderTopLeftRadius', gap: 'columnGap', 'text-decoration': 'textDecorationLine', overflow: 'overflowX', transition: 'transitionDuration' };
  return c[map[prop] || dzCamel(prop)] || '';
}
const dzHas = (...props) => props.some(p => dzProp.here[p] != null);
/** Значение свойства: заданное здесь или вычисленное */
function dzVal(prop) {
  const h = dzProp.here; if (h[prop] != null) return h[prop];
  const m = /^(padding|margin)-(top|right|bottom|left)$/.exec(prop);
  if (m && h[m[1]]) return dzBox(h[m[1]])[m[2]];
  if (prop === 'background-color' && h.background && !/gradient|url\(/.test(h.background)) return h.background;
  if (/^border-(width|style|color)$/.test(prop) && h.border) { const b = dzBorder(h.border); return b[prop.slice(7)]; }
  return dzComputed(prop);
}
function dzBorder(v) {
  const p = String(v).match(/(?:[^\s(]+\([^)]*(?:\([^)]*\)[^)]*)*\)|\S+)/g) || [], o = { width: '0px', style: 'none', color: 'currentColor' };
  for (const x of p) if (/^[\d.]/.test(x)) o.width = x; else if (/^(none|solid|dashed|dotted|double)$/.test(x)) o.style = x; else o.color = x;
  return o;
}
const dzShortNum = v => { const m = /^(-?[\d.]+)([a-z%]*)$/i.exec(String(v).trim()); return m ? { n: +(+m[1]).toFixed(2), u: m[2] } : null; };

/* ---------- Кирпичики панели ---------- */
const dzRow = (label, ...ctl) => el('div', { class: 'dz-row' }, label instanceof Node ? label : el('span', { class: 'dz-lab', text: label }), el('div', { class: 'dz-ctl' }, ...ctl));
/** Подпись; если свойство задано здесь — точка, по щелчку сбрасывает */
function dzLabel(text, ...props) {
  const set = dzHas(...props), s = el(set ? 'button' : 'span', { class: 'dz-lab' + (set ? ' set' : ''), text, title: set ? 'Задано здесь. Нажмите, чтобы сбросить' : text });
  if (set) { s.type = 'button'; s.addEventListener('click', () => dzSetStyle(Object.fromEntries(props.map(p => [p, null])), { now: true })); }
  return s;
}
/** Поле числа: ввод, стрелки, протягивание по подписи-значку */
function dzNum(prop, { ic = '', title = '', min = -9999, max = 9999, step = 1, unit = 'px', auto = null, set, value } = {}) {
  const raw = value != null ? value : dzVal(prop), v = String(raw || ''), num = dzShortNum(v);
  const own = value != null || dzHas(prop, prop.replace(/-(top|right|bottom|left)$/, ''));
  if (!own && num) num.n = +num.n.toFixed(1);
  const show = !own && auto != null && !num ? '' : num ? String(num.n) + (num.u && num.u !== 'px' ? num.u : '') : v;
  const inp = el('input', { class: 'dz-in', type: 'text', inputmode: 'decimal', spellcheck: 'false', autocomplete: 'off', placeholder: auto || (!num && !show ? '—' : ''), 'aria-label': title || prop, title });
  inp.value = !own && auto != null ? '' : show; if (!own && auto != null && num) inp.placeholder = String(Math.round(num.n));
  const put = (t, now) => {
    t = t.trim().replace(',', '.'); let val = t || null;
    if (t && /^-?[\d.]+$/.test(t)) { const old = own && num && num.u ? num.u : unit; val = clamp(+t, min, max) + (old || ''); }
    else if (t && /^(авто|auto)$/i.test(t)) val = 'auto';
    if (set) set(val, now); else dzSetStyle({ [prop]: val }, { now });
  };
  const bump = (d, now) => { const c = dzShortNum(inp.value || inp.placeholder) || { n: 0, u: '' }; const n = clamp(+(c.n + d).toFixed(3), min, max); inp.value = n + (c.u && c.u !== 'px' ? c.u : ''); put(inp.value, now); };
  inp.addEventListener('focus', () => inp.select());
  inp.addEventListener('change', () => put(inp.value, true));
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); bump((e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1) * step); }
    else if (e.key === 'Enter') { e.preventDefault(); inp.blur(); }
  });
  const g = el('span', { class: 'dz-scrub', title: (title || '') + ' — потяните вправо или влево', html: ic && ICONS[ic] ? icon(ic) : '' }); if (ic && !ICONS[ic]) g.textContent = ic;
  g.addEventListener('pointerdown', e => {
    e.preventDefault(); g.setPointerCapture(e.pointerId); dzProp.scrub = true; let x = e.clientX, rest = 0;
    const mv = m => { rest += (m.clientX - x) * (m.shiftKey ? 5 : .5); x = m.clientX; const d = Math.trunc(rest); if (d) { rest -= d; bump(d * step); } };
    const up = () => { g.removeEventListener('pointermove', mv); dzProp.scrub = false; dzFlush(); };
    g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up, { once: true }); g.addEventListener('pointercancel', up, { once: true });
  });
  const u = el('button', { class: 'dz-unit', type: 'button', tabindex: '-1', text: num && num.u || (num ? unit || '×' : 'авто'), title: 'Единица измерения' });
  u.addEventListener('click', () => { const c = dzShortNum(inp.value || inp.placeholder) || { n: 0 }; showMenu([...(unit ? DZ_UNITS : ['', 'px']).map(x => ({ label: x || 'множитель', run: () => put(c.n + x, true) })), ...(auto != null ? [{ sep: true }, { label: 'авто', run: () => put(auto === 'авто' ? 'auto' : '', true) }] : [])], { anchor: u }); });
  return el('span', { class: 'dz-num' + (own ? ' set' : '') }, g, inp, u);
}
function dzSeg(value, items, set) {
  const box = el('div', { class: 'dz-seg', role: 'group' });
  for (const [v, ic, title] of items) box.append(el('button', { type: 'button', class: v === value ? 'on' : '', title, 'aria-label': title, 'aria-pressed': String(v === value), html: ICONS[ic] ? icon(ic) : '', onclick: () => set(v === value ? null : v) }, ICONS[ic] ? null : ic));
  return box;
}
function dzSel(value, items, set, title = '') {
  const s = el('select', { class: 'dz-in dz-select', title, 'aria-label': title });
  if (!items.some(i => i[0] === value)) items = [[value, value || '—'], ...items];
  for (const [v, t] of items) { const o = el('option', { value: v, text: t }); if (v === value) o.selected = true; s.append(o); }
  s.addEventListener('change', () => set(s.value)); return s;
}
function dzText(value, set, { placeholder = '', area = false, list = null, title = '' } = {}) {
  const i = el(area ? 'textarea' : 'input', { class: 'dz-in dz-txt', type: area ? null : 'text', rows: area ? 3 : null, placeholder, spellcheck: area ? 'true' : 'false', autocomplete: 'off', title, 'aria-label': title || placeholder });
  i.value = value || ''; let t = 0;
  const go = () => { clearTimeout(t); if (i.value !== i._was) { i._was = i.value; set(i.value); } }; i._was = i.value;
  i.addEventListener('input', () => { clearTimeout(t); t = setTimeout(go, 400); }); i.addEventListener('change', go);
  if (!area) i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } });
  if (list && list.length) { const id = 'dzl' + uid(); i.setAttribute('list', id); const d = el('datalist', { id }); for (const v of list) d.append(el('option', { value: v })); return el('span', { class: 'dz-grow' }, i, d); }
  return i;
}
const dzCheck = (label, on, set) => { const c = el('input', { type: 'checkbox' }); c.checked = !!on; c.addEventListener('change', () => set(c.checked)); return el('label', { class: 'dz-check' }, c, el('span', { text: label })); };
const dzBtn = (label, ic, run, cls = '') => el('button', { class: 'btn btn-sm ' + cls, type: 'button', html: ic ? icon(ic) : '', onclick: run }, el('span', { text: label }));

/* ---------- Цвет ---------- */
let dzPopEl = null;
const dzVW = () => document.documentElement.clientWidth;
function dzClosePops() { if (dzPopEl) { dzPopEl.remove(); dzPopEl = null; dzFlush(); } }
function dzPop(anchor, content, width = 252) {
  dzClosePops();
  const p = dzPopEl = el('div', { class: 'dz-pop', style: { width: width + 'px' } }, content); document.body.append(p);
  const r = anchor.getBoundingClientRect(), h = p.offsetHeight;
  p.style.left = clamp(r.right - width, 6, Math.max(6, dzVW() - width - 6)) + 'px'; p.style.top = clamp(r.bottom + 4 + h > innerHeight - 6 ? r.top - h - 4 : r.bottom + 4, 6, Math.max(6, innerHeight - h - 6)) + 'px';
  return p;
}
/** Цвет в понятный вид: переменная, hex, прозрачность */
function dzColorParse(v) {
  v = String(v || '').trim(); const vars = dz.doc ? dzVars(dz.doc) : {};
  let m = /^var\((--[\w-]+)\)$/.exec(v); if (m) { let x = vars[m[1]] || '', k = 0; while (/^var\((--[\w-]+)\)$/.test(x) && k++ < 5) x = vars[/^var\((--[\w-]+)\)$/.exec(x)[1]] || ''; return Object.assign(dzColorParse(x), { name: m[1], css: x }); }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+)(%?))?\s*\)$/.exec(v);
  if (m) return { hex: dzHex([+m[1], +m[2], +m[3]]), a: m[4] == null ? 1 : m[4] / (m[5] ? 100 : 1), css: v };
  m = /^#([\da-f]{6})([\da-f]{2})$/i.exec(v); if (m) return { hex: '#' + m[1], a: +(parseInt(m[2], 16) / 255).toFixed(2), css: v };
  if (dzRgb(v)) return { hex: dzHex(dzRgb(v)), a: 1, css: v };
  return { hex: '', a: v === 'transparent' || !v ? 0 : 1, css: v };
}
const dzColorText = (hex, a) => a >= 1 ? hex : `rgb(${dzRgb(hex).join(' ')} / ${Math.round(a * 100)}%)`;
const DZ_VAR_NAMES = { '--accent': 'Главный', '--on-accent': 'На главном', '--link': 'Ссылка', '--bg': 'Фон', '--surface': 'Карточка', '--tint': 'Подложка', '--text': 'Текст', '--muted': 'Приглушённый', '--border': 'Линия', '--ok': 'Успех', '--warn': 'Внимание', '--danger': 'Ошибка' };
function dzColorPop(anchor, value, set, { none = true, vars = true } = {}) {
  const cur = dzColorParse(value), box = el('div', { class: 'dz-colors' });
  let hex = cur.hex || '#2457d6', a = cur.hex ? cur.a : 1;
  const remember = v => { if (!/^#/.test(v)) return; const r = LS.get('dzColors', []).filter(x => x !== v); r.unshift(v); LS.set('dzColors', r.slice(0, 11)); };
  const chip = (v, title, on) => el('button', { type: 'button', class: 'dz-chip' + (on ? ' on' : ''), title, 'aria-label': title, style: { '--c': '' }, onclick: () => { remember(v); set(v, true); dzClosePops(); } });
  const paint = (c, css) => { c.style.setProperty('--c', css); return c; };
  if (vars) {
    const list = Object.entries(dzVars(dz.doc)).map(([k, v]) => [k, dzColorParse(`var(${k})`)]).filter(([, c]) => c.hex).slice(0, 24);
    if (list.length) { box.append(el('div', { class: 'dz-cap', text: 'Цвета страницы' }), el('div', { class: 'dz-chips' }, list.map(([k, c]) => paint(chip(`var(${k})`, DZ_VAR_NAMES[k] || k, cur.name === k), c.css)))); }
  }
  box.append(el('div', { class: 'dz-cap', text: 'Готовые' }), el('div', { class: 'dz-chips' }, none ? paint(chip('transparent', 'Без цвета', cur.a === 0), 'transparent') : null, DZ_PALETTE.map(c => paint(chip(c, c, !cur.name && cur.hex === c && cur.a === 1), c))));
  const rec = LS.get('dzColors', []); if (rec.length) box.append(el('div', { class: 'dz-cap', text: 'Недавние' }), el('div', { class: 'dz-chips' }, rec.map(c => paint(chip(c, c), c))));
  const pick = el('input', { type: 'color', class: 'dz-pick', title: 'Свой цвет' }), txt = el('input', { class: 'dz-in', type: 'text', spellcheck: 'false', 'aria-label': 'Код цвета' }), op = el('input', { type: 'range', min: 0, max: 100, title: 'Непрозрачность', 'aria-label': 'Непрозрачность' });
  pick.value = hex; txt.value = cur.name ? '' : cur.hex ? dzColorText(cur.hex, cur.a) : ''; txt.placeholder = cur.name || '#2457d6'; op.value = Math.round(a * 100);
  const go = now => { txt.value = dzColorText(hex, a); set(txt.value, now); };
  pick.addEventListener('input', () => { hex = pick.value; if (!a) { a = 1; op.value = 100; } go(false); }); pick.addEventListener('change', () => { remember(hex); go(true); });
  op.addEventListener('input', () => { a = op.value / 100; go(false); });
  txt.addEventListener('change', () => { let v = txt.value.trim(); if (/^[\da-f]{3,8}$/i.test(v)) v = '#' + v; if (!v || !CSS.supports('color', v)) { toast('Не понимаю такой цвет. Пример: #2457d6', 'info'); return; } remember(v); set(v, true); });
  const row = el('div', { class: 'dz-cline' }, pick, txt);
  if (window.EyeDropper) row.append(el('button', { class: 'icon-btn', type: 'button', title: 'Взять цвет с экрана', html: icon('dz-pipette'), onclick: async () => { try { const r = await new EyeDropper().open(); hex = r.sRGBHex; a = 1; remember(hex); go(true); dzClosePops(); } catch { } } }));
  box.append(el('div', { class: 'dz-cap', text: 'Свой' }), row, el('div', { class: 'dz-cline' }, el('span', { class: 'dz-mini', text: 'Плотность' }), op));
  dzPop(anchor, box);
}
function dzColor(prop, { set, value, none = true, title = 'Цвет' } = {}) {
  const v = value != null ? value : dzVal(prop), c = dzColorParse(v), put = set || ((x, now) => dzSetStyle({ [prop]: x }, { now }));
  const b = el('button', { type: 'button', class: 'dz-color', title }, el('i'), el('span', { text: c.name ? DZ_VAR_NAMES[c.name] || c.name.slice(2) : c.a === 0 ? 'нет' : c.hex ? c.hex + (c.a < 1 ? ` ${Math.round(c.a * 100)}%` : '') : v || 'нет' }));
  b.firstChild.style.setProperty('--c', c.a === 0 ? 'transparent' : c.hex ? dzColorText(c.hex, c.a) : c.css);
  b.addEventListener('click', () => dzColorPop(b, v, (x, now) => { b.firstChild.style.setProperty('--c', dzColorParse(x).css || x); put(x, now); }, { none }));
  return b;
}

/* ---------- Разделы ---------- */
function dzSectionBox(id, title, open, ...body) {
  const is = dzProp.open[id] != null ? dzProp.open[id] : open;
  const d = el('details', { class: 'dz-sec', dataset: { sec: id }, open: is }, el('summary', null, el('span', { text: title }), el('i', { html: icon('chevron-down') })), el('div', { class: 'dz-body' }, ...body));
  d.addEventListener('toggle', () => { dzProp.open[id] = d.open; LS.set('dzOpen', dzProp.open); });
  return d;
}
const dzSetAttr = (name, value) => dzEdit((tx, n) => { tx.apply(dzAttrEdit(tx.doc, n, name, value)); });

/** Содержимое — по виду элемента */
function dzContent(n) {
  const doc = dz.doc, out = [], cls = dzClasses(n), a = k => dzAttr(n, k) || '', kids = dzKids(n), page = dzRootish(n);
  if (page) {
    const title = doc.els.find(x => x.tag === 'title' && !x.foreign), desc = doc.els.find(x => x.tag === 'meta' && dzAttr(x, 'name') === 'description');
    out.push(dzRow('Название', dzText(title ? dzTextOf(doc, title).trim() : '', v => dzEdit(tx => { const t = tx.doc.els.find(x => x.tag === 'title' && !x.foreign); if (t) dzSetText(tx, t, v); else if (tx.doc.head) dzInsert(tx, tx.doc.head, 'into', `<title>${dzEscText(v)}</title>`); }), { placeholder: 'Заголовок вкладки браузера' })));
    if (doc.head) out.push(dzRow('Описание', dzText(desc ? dzAttr(desc, 'content') : '', v => dzEdit(tx => { const t = tx.doc.els.find(x => x.tag === 'meta' && dzAttr(x, 'name') === 'description'); if (t) tx.apply(dzAttrEdit(tx.doc, t, 'content', v)); else dzInsert(tx, tx.doc.head, 'into', `<meta name="description" content="${dzEscAttr(v)}">`); }), { area: true, placeholder: 'Для поиска и соцсетей' })));
    out.push(el('div', { class: 'dz-btns' }, dzBtn('Сменить тему', 'dz-palette', () => designPanel('theme')), dzBtn('Готовые страницы', 'app-window', () => designGallery())));
    return out;
  }
  const isText = !n.void && !DZ_RAW.has(n.tag) && !/^(svg|select|table|tbody|thead|tr|ul|ol|dl)$/.test(n.tag) && !n.foreign;
  if (isText && !kids.length && (dzTextOf(doc, n).trim() || /^(p|h[1-6]|a|button|span|li|td|th|b|label|summary)$/.test(n.tag))) out.push(dzText(dzTextOf(doc, n).trim().replace(/[ \t]*\n[ \t]*/g, ' '), v => dzEdit((tx, x) => { dzSetText(tx, x, v); }), { area: true, title: 'Текст' }));
  else if (isText && kids.length && kids.every(k => DZ_INLINE.has(k.tag) || k.tag === 'svg') && dzTextOf(doc, n).trim()) out.push(dzBtn('Править текст на странице', 'pencil', () => dzPost('edit', { id: dz.sel })));
  if (/^h[1-6]$/.test(n.tag) || n.tag === 'p') out.push(dzRow('Вид', dzSeg(n.tag, [['h1', 'H1', 'Главный заголовок'], ['h2', 'H2', 'Заголовок раздела'], ['h3', 'H3', 'Подзаголовок'], ['h4', 'H4', 'Малый заголовок'], ['p', 'dz-text', 'Обычный текст']], t => t && dzEdit((tx, x) => { const c = dzClasses(x), h = c.find(y => /^ui-h[1-4]$/.test(y)); if (h) tx.apply(dzClassEdit(tx.doc, x, /^h[1-4]$/.test(t) ? ['ui-' + t] : [], [h])); dzRetag(tx, tx.selMark.node(), t); }))));
  const link = n.tag === 'a' ? n : null;
  if (link) {
    const ids = doc.els.map(x => dzAttr(x, 'id')).filter(Boolean).map(x => '#' + x);
    out.push(dzRow('Ссылка', dzText(a('href'), v => /^\s*javascript:/i.test(v) ? toast('Такой адрес не поддерживается', 'info') : dzSetAttr('href', v), { placeholder: 'https://…, #раздел, tel:+996…', list: [...ids, 'tel:+996', 'mailto:'] })));
    out.push(dzCheck('Открывать в новой вкладке', a('target') === '_blank', on => dzEdit((tx, x) => { tx.apply([...dzAttrEdit(tx.doc, x, 'target', on ? '_blank' : null)]); tx.apply(dzAttrEdit(tx.doc, tx.selMark.node(), 'rel', on ? 'noopener' : null)); })));
  } else if (!n.unsure && /^(img|svg)$/.test(n.tag) && n.parent.tag !== 'a') out.push(null);
  if (n.tag === 'img') {
    out.push(el('div', { class: 'dz-btns' }, dzBtn('Загрузить', 'upload', dzImageUpload, 'btn-primary'), state.project ? dzBtn('Из проекта', 'folder', e => dzImageProject(e.currentTarget)) : null));
    out.push(dzRow('Адрес', dzText(a('src').startsWith('data:') ? '' : a('src'), v => dzSetAttr('src', v), { placeholder: a('src').startsWith('data:') ? 'Картинка внутри страницы' : 'https://… или путь к файлу' })));
    out.push(dzRow('Описание', dzText(a('alt'), v => dzSetAttr('alt', v), { placeholder: 'Что на картинке' })));
    out.push(dzRow(dzLabel('Вписать', 'object-fit'), dzSel(dzVal('object-fit'), [['cover', 'Заполнить, обрезать'], ['contain', 'Показать целиком'], ['fill', 'Растянуть']], v => dzSetStyle({ 'object-fit': v }, { now: true }))));
  }
  if (cls.includes('ui-photo')) out.push(dzBtn(kids.some(k => k.tag === 'img') ? 'Заменить картинку' : 'Поставить картинку', 'image', dzImageUpload, 'btn-primary btn-block'));
  if (n.tag === 'svg') out.push(dzBtn('Выбрать другой значок', 'star', e => dzIconPop(e.currentTarget), 'btn-primary btn-block'));
  if (cls.includes('ui-progress')) { const v = parseFloat(dzInlineStyle(n)['--value']) || 0, r = el('input', { type: 'range', min: 0, max: 100 }); r.value = v; r.addEventListener('input', () => dzSetStyle({ '--value': r.value + '%' })); out.push(dzRow('Заполнено', r)); }
  if (n.tag === 'input') out.push(dzRow('Что вводят', dzSel(a('type') || 'text', [['text', 'Текст'], ['tel', 'Телефон'], ['email', 'Почта'], ['number', 'Число'], ['date', 'Дата'], ['time', 'Время'], ['password', 'Пароль'], ['search', 'Поиск'], ['url', 'Адрес сайта'], ['file', 'Файл'], ['checkbox', 'Флажок'], ['radio', 'Один из'], ['range', 'Ползунок'], ['color', 'Цвет']], v => dzSetAttr('type', v))));
  if (/^(input|textarea)$/.test(n.tag) && !/^(checkbox|radio|range|color|file)$/.test(a('type'))) out.push(dzRow('Подсказка', dzText(a('placeholder'), v => dzSetAttr('placeholder', v || null), { placeholder: 'Серый текст в пустом поле' })));
  if (/^(input|textarea|select)$/.test(n.tag)) {
    out.push(dzRow('Имя поля', dzText(a('name'), v => dzSetAttr('name', v || null), { placeholder: 'name' })));
    out.push(/^(checkbox|radio)$/.test(a('type')) ? dzCheck('Включено сразу', dzAttr(n, 'checked') != null, on => dzSetAttr('checked', on ? '' : null)) : dzCheck('Обязательно заполнить', dzAttr(n, 'required') != null, on => dzSetAttr('required', on ? '' : null)));
  }
  if (n.tag === 'select') out.push(el('div', { class: 'dz-cap', text: 'Варианты, по одному в строке' }), dzText(kids.filter(k => k.tag === 'option').map(k => dzTextOf(doc, k).trim()).join('\n'), v => dzEdit((tx, x) => { const list = v.split('\n').map(s => s.trim()).filter(Boolean); tx.apply([{ start: x.openEnd, end: x.closeStart, text: list.map(s => `<option>${dzEscText(s)}</option>`).join('') }]); }), { area: true }));
  if (/^(video|iframe|audio)$/.test(n.tag)) out.push(dzRow('Адрес', dzText(a('src'), v => /^\s*javascript:/i.test(v) ? null : dzSetAttr('src', v || null), { placeholder: 'https://…' })));
  if (n.tag === 'video') out.push(dzCheck('Кнопки управления', dzAttr(n, 'controls') != null, on => dzSetAttr('controls', on ? '' : null)), dzCheck('Играть сразу, без звука', dzAttr(n, 'autoplay') != null, on => dzEdit((tx, x) => { tx.apply(dzAttrEdit(tx.doc, x, 'autoplay', on ? '' : null)); tx.apply(dzAttrEdit(tx.doc, tx.selMark.node(), 'muted', on ? '' : null)); })));
  if (n.tag === 'details') out.push(dzCheck('Раскрыто сразу', dzAttr(n, 'open') != null, on => dzSetAttr('open', on ? '' : null)));
  const table = (function up(x) { return !x || x.id < 0 ? null : x.tag === 'table' ? x : up(x.parent); })(n) || (kids.length === 1 && kids[0].tag === 'table' ? kids[0] : null);
  if (table && !table.unsure) out.push(el('div', { class: 'dz-btns' }, dzBtn('Строка', 'plus', () => dzTableEdit(table, 'row')), dzBtn('Столбец', 'plus', () => dzTableEdit(table, 'col')), n !== table && /^(td|th|tr)$/.test(n.tag) ? dzBtn('Строка', 'trash', () => dzTableEdit(table, 'delrow')) : null, n !== table && /^(td|th)$/.test(n.tag) ? dzBtn('Столбец', 'trash', () => dzTableEdit(table, 'delcol')) : null));
  const last = kids[kids.length - 1];
  if (last && !last.unsure && kids.length > 1 && !table && kids.slice(-2).every(k => k.tag === last.tag && dzClasses(k)[0] === dzClasses(last)[0]) && !DZ_INLINE.has(last.tag) && last.tag !== 'svg') out.push(dzBtn('Добавить ещё: ' + dzName(last.tag, dzAttr(last, 'class')).toLowerCase(), 'plus', () => dzEdit((tx, x) => { const k = dzKids(x); dzDuplicate(tx, k[k.length - 1]); }), 'btn-block'));
  return out.filter(Boolean);
}
/** Строки и столбцы таблицы (без объединённых ячеек) */
function dzTableEdit(table, act) {
  dzEdit((tx, n) => {
    const rows = tx.doc.els.filter(x => x.tag === 'tr' && dzContains(table, x)), cell = n && /^(td|th)$/.test(n.tag) ? n : null, row = cell ? cell.parent : n && n.tag === 'tr' ? n : rows[rows.length - 1];
    if (!rows.length) return false;
    const cells = r => dzKids(r).filter(k => /^(td|th)$/.test(k.tag));
    if (act !== 'row' && act !== 'delrow' && rows.some(r => cells(r).some(c => dzAttr(c, 'colspan') || dzAttr(c, 'rowspan')))) { toast('В таблице есть объединённые ячейки — столбцы меняются только в коде', 'info'); return false; }
    if (act === 'row') { dzDuplicate(tx, row); return; }
    if (act === 'delrow') { if (rows.length < 2) return false; const s = rows[rows.indexOf(row) + 1] || rows[rows.indexOf(row) - 1], m = tx.keep(s); dzRemove(tx, row); return m; }
    const i = cell ? cells(row).indexOf(cell) : cells(rows[0]).length - 1, marks = rows.map(r => cells(r)[i]).filter(Boolean).map(c => tx.keep(c));
    if (act === 'delcol' && cells(rows[0]).length < 2) return false;
    const near = act === 'delcol' && cells(row)[i ? i - 1 : 1], keep = near && tx.keep(near);
    for (const m of marks) { const c = m.node(); if (!c) continue; if (act === 'col') dzInsert(tx, c, 'after', `<${c.tag}${dzAttr(c, 'class') ? ` class="${dzEscAttr(dzAttr(c, 'class'))}"` : ''}>${c.tag === 'th' ? 'Столбец' : '—'}</${c.tag}>`); else dzRemove(tx, c); }
    return act === 'delcol' ? keep || null : undefined;
  });
}
function dzIconPop(anchor) {
  const names = ['check', 'star', 'heart', 'phone', 'mail', 'map-pin', 'calendar', 'calendar-check', 'clock', 'user', 'users', 'home', 'briefcase', 'wallet', 'card', 'cart', 'truck', 'package', 'chart', 'trending', 'search', 'filter', 'settings', 'bell', 'lock', 'shield', 'key', 'message', 'send', 'globe', 'link', 'image', 'play', 'download', 'upload', 'file-text', 'folder', 'book', 'info', 'alert', 'help', 'zap', 'leaf', 'coffee', 'scissors', 'car', 'tool', 'plus', 'minus', 'x', 'menu', 'arrow-right', 'arrow-left', 'arrow-up', 'arrow-down', 'chevron-right', 'chevron-down', 'refresh', 'edit', 'trash', 'eye', 'grid', 'list', 'printer', 'database', 'monitor', 'smartphone'].filter(k => ICONS[k]);
  dzPop(anchor, el('div', { class: 'dz-icons' }, names.map(k => el('button', { type: 'button', title: k, 'aria-label': k, html: icon(k), onclick: () => {
    dzClosePops();
    dzEdit((tx, n) => { const old = tx.doc.text.slice(n.start, n.openEnd), fresh = dzIcons(`{{${k}}}`), inner = fresh.slice(fresh.indexOf('>') + 1, fresh.lastIndexOf('<'));
      const own = dzClasses(n).includes('ui-ic'); tx.apply([{ start: n.start, end: n.end, text: own ? old + inner + '</svg>' : `<svg${n.attrs.filter(x => /^(class|style|width|height|id)$/.test(x.name)).map(x => ` ${x.name}="${dzEscAttr(x.value)}"`).join('')} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>` }]); });
  } }))), 264);
}

/* ---------- Картинки ---------- */
/** Файл → data URI; большие фотографии уменьшаем, чтобы страница оставалась лёгкой */
async function dzImageData(file) {
  const raw = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
  if (/svg|gif/.test(file.type) || file.size < 200000) return raw;
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = el('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); const out = c.toDataURL('image/webp', .84); return out.length < raw.length ? out : raw;
  } catch { return raw; }
}
async function dzImageUpload() {
  const [f] = await pickFiles({ multiple: false, accept: 'image/*' }); if (!f) return;
  try { dzImagePut(await dzImageData(f), stemOf(f.name)); } catch { toast('Не удалось прочитать картинку', 'error'); }
}
/** Поставить картинку: в img — адрес, в рамку ui-photo — внутрь, иначе — вставить рядом */
function dzImagePut(src, alt) {
  const n = dzSelNode();
  if (n && n.tag === 'img') { dzEdit((tx, x) => { tx.apply(dzAttrEdit(tx.doc, x, 'src', src)); const y = tx.selMark.node(); if (!dzAttr(y, 'alt')) tx.apply(dzAttrEdit(tx.doc, y, 'alt', alt)); }); return; }
  if (n && dzClasses(n).includes('ui-photo')) { dzEdit((tx, x) => { const old = dzKids(x).find(k => k.tag === 'img'); if (old) { tx.apply(dzAttrEdit(tx.doc, old, 'src', src)); return; } const badge = dzKids(x).filter(k => !/^(svg|span)$/.test(k.tag) || dzClasses(k).includes('ui-badge')).map(k => dzOuter(tx.doc, k)).join(''); tx.apply([{ start: x.openEnd, end: x.closeStart, text: `<img src="${dzEscAttr(src)}" alt="${dzEscAttr(alt)}">` + badge }]); }); return; }
  dzImageInsert(src, alt);
}
function dzImageInsert(src, alt) { designInsert(`<img src="${dzEscAttr(src)}" alt="${dzEscAttr(stemOf(alt || ''))}" style="max-width: 100%">`, { kit: false }); }
async function dzImageProject(anchor) {
  const list = (await getFileIndex()).filter(f => /\.(png|jpe?g|gif|webp|svg|avif|ico)$/i.test(f.path));
  if (!list.length) { toast('В проекте нет картинок', 'info'); return; }
  const from = dz.tab.path || '';
  showMenu(list.slice(0, 60).map(f => ({ label: f.path, icon: 'image', run: () => dzImagePut(dzRelPath(from, f.path), stemOf(baseName(f.path))) })), { anchor, minWidth: 240 });
}
/** Путь к файлу проекта относительно страницы */
function dzRelPath(from, to) {
  const a = from.split('/').slice(0, -1), b = to.split('/'); while (a.length && b.length > 1 && a[0] === b[0]) { a.shift(); b.shift(); }
  return a.map(() => '../').join('') + b.map(encodeURIComponent).join('/');
}

/* ---------- Остальные разделы ---------- */
function dzLayoutSec(n) {
  const disp = String(dzVal('display')), flex = /flex/.test(disp), grid = /grid/.test(disp), dir = String(dzVal('flex-direction') || 'row'), col = flex && dir.startsWith('column');
  const mode = flex ? (col ? 'col' : 'row') : grid ? 'grid' : 'block';
  const out = [dzRow(dzLabel('Дети', 'display', 'flex-direction', 'grid-template-columns'), dzSeg(mode, [['block', 'dz-block', 'Обычный поток'], ['col', 'dz-col', 'Друг под другом'], ['row', 'dz-row', 'В строку'], ['grid', 'grid', 'Сеткой']], m => m && dzSetStyle(m === 'block' ? { display: 'block', 'flex-direction': null, 'grid-template-columns': null } : m === 'grid' ? { display: 'grid', 'flex-direction': null, 'grid-template-columns': 'repeat(3, minmax(0, 1fr))', gap: dzHas('gap') || parseFloat(dzComputed('gap')) ? undefined : '16px' } : { display: 'flex', 'flex-direction': m === 'col' ? 'column' : 'row', 'grid-template-columns': null, gap: dzHas('gap') || parseFloat(dzComputed('gap')) ? undefined : '12px' }, { now: true })))];
  if (flex || grid) {
    const jc = String(dzVal('justify-content')), ai = String(dzVal('align-items')), M = ['flex-start', 'center', 'flex-end'], norm = v => /center/.test(v) ? 1 : /end|right/.test(v) ? 2 : 0;
    const x = col ? norm(ai) : grid ? norm(String(dzVal('justify-items') || '')) : norm(jc), y = col ? norm(jc) : norm(ai), stretch = /normal|stretch/.test(ai);
    const box = el('div', { class: 'dz-nine', title: 'Выравнивание' });
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) box.append(el('button', { type: 'button', class: i === x && j === y && !(stretch && !col && j !== 0) ? 'on' : '', 'aria-label': ['Слева', 'По центру', 'Справа'][i] + ', ' + ['сверху', 'посередине', 'снизу'][j], onclick: () => dzSetStyle(grid ? { 'justify-items': ['start', 'center', 'end'][i], 'align-items': ['start', 'center', 'end'][j] } : { 'justify-content': M[col ? j : i], 'align-items': M[col ? i : j] }, { now: true }) }));
    const side = el('div', { class: 'dz-stackc' }, dzNum('gap', { ic: 'expand', title: 'Промежуток', min: 0 }));
    if (flex) side.append(dzSel(/space-between/.test(jc) ? 'space-between' : /space-around|evenly/.test(jc) ? 'space-evenly' : '', [['', 'Вплотную'], ['space-between', 'По краям'], ['space-evenly', 'Равномерно']], v => dzSetStyle({ 'justify-content': v || null }, { now: true }), 'Распределить'), dzCheck('Переносить строки', dzVal('flex-wrap') === 'wrap', on => dzSetStyle({ 'flex-wrap': on ? 'wrap' : 'nowrap' }, { now: true })), dzCheck('Растянуть', stretch, on => dzSetStyle({ 'align-items': on ? 'stretch' : 'flex-start' }, { now: true })));
    out.push(el('div', { class: 'dz-align' }, box, side));
    if (grid) {
      const cols = String(dzComputed('grid-template-columns')).split(' ').filter(Boolean).length || 1, own = dzProp.here['grid-template-columns'] || '', fit = /auto-fi/.test(own);
      out.push(dzRow(dzLabel('Колонок', 'grid-template-columns'), dzSeg(fit ? 'auto' : String(cols), [['1', '1', 'Одна'], ['2', '2', 'Две'], ['3', '3', 'Три'], ['4', '4', 'Четыре'], ['6', '6', 'Шесть'], ['auto', 'Сами', 'Сколько поместится']], v => v && dzSetStyle({ 'grid-template-columns': v === 'auto' ? 'repeat(auto-fit, minmax(220px, 1fr))' : `repeat(${v}, minmax(0, 1fr))` }, { now: true }))));
    }
  }
  return out;
}
function dzInParent() {
  const p = dz.info && dz.info.parent; if (!p || !/flex|grid/.test(p.display)) return [];
  const row = /flex/.test(p.display) && p.dir.startsWith('row'), cur = String(dzVal('align-self'));
  return [dzRow(dzLabel('В контейнере', 'align-self'), dzSeg(/center/.test(cur) ? 'center' : /end/.test(cur) ? 'flex-end' : /start/.test(cur) ? 'flex-start' : /stretch/.test(cur) ? 'stretch' : '', [['flex-start', row ? 'Верх' : 'Лево', 'К началу'], ['center', 'Центр', 'По центру'], ['flex-end', row ? 'Низ' : 'Право', 'К концу'], ['stretch', 'Тянуть', 'Растянуть']], v => dzSetStyle({ 'align-self': v }, { now: true }))),
    /flex/.test(p.display) ? dzCheck('Занять всё свободное место', +dzVal('flex-grow') > 0, on => dzSetStyle({ 'flex-grow': on ? '1' : null }, { now: true })) : null];
}
/** Схема отступов: внешние снаружи, внутренние внутри */
function dzSpacing() {
  const cell = (kind, side) => {
    const prop = `${kind}-${side}`, n = dzNum(prop, { title: (kind === 'margin' ? 'Снаружи ' : 'Внутри ') + { top: 'сверху', right: 'справа', bottom: 'снизу', left: 'слева' }[side], min: kind === 'padding' ? 0 : -999, set: (v, now) => {
      const here = dzProp.here[kind] || dz.pending && dz.pending.props[kind]; const val = v == null ? '0' : v;
      if (here) { const b = dzBox(here); b[side] = val; if (dzProp.linked) for (const s in b) b[s] = val; dzSetStyle({ [kind]: dzBoxText(b) }, { now }); }
      else dzSetStyle(dzProp.linked ? { [kind]: val } : { [prop]: v }, { now });
    } }); n.classList.add('dz-sp-' + side); return n;
  };
  const link = el('button', { type: 'button', class: 'dz-linkb' + (dzProp.linked ? ' on' : ''), title: 'Менять все стороны вместе', 'aria-pressed': String(!!dzProp.linked), html: icon('link'), onclick: () => { dzProp.linked = !dzProp.linked; designRender('info'); } });
  const S = ['top', 'left', 'right', 'bottom'];
  return [el('div', { class: 'dz-space' }, el('span', { class: 'dz-sp-cap', text: 'снаружи' }), ...S.map(s => cell('margin', s)), el('div', { class: 'dz-space-in' }, el('span', { class: 'dz-sp-cap', text: 'внутри' }), ...S.map(s => cell('padding', s)), link)),
    dzHas('margin', 'padding', ...S.flatMap(s => ['margin-' + s, 'padding-' + s])) ? dzRow(dzLabel('Сбросить отступы', 'margin', 'padding', ...S.flatMap(s => ['margin-' + s, 'padding-' + s]))) : null];
}
function dzTextSec() {
  const fam = String(dzVal('font-family')), vars = dzVars(dz.doc), w = String(dzVal('font-weight')), dec = String(dzVal('text-decoration'));
  const fonts = [...(vars['--font'] ? [['var(--font)', 'Шрифт темы']] : []), ...DZ_FONTS.map(f => [f.css, f.name])], first = fam.split(',')[0].replace(/["']/g, '').trim(), found = dzHas('font-family') ? fam : (fonts.find(f => f[0].split(',')[0].replace(/["']/g, '') === first) || ['', first])[0];
  return [
    dzRow(dzLabel('Цвет', 'color'), dzColor('color', { none: false })),
    dzRow(dzLabel('Размер', 'font-size'), dzNum('font-size', { ic: 'dz-heading', title: 'Размер текста', min: 6, max: 300 }), dzSel(w === 'normal' ? '400' : w === 'bold' ? '700' : w, [['300', 'Тонкий'], ['400', 'Обычный'], ['500', 'Средний'], ['600', 'Плотный'], ['700', 'Жирный'], ['800', 'Чёрный']], v => dzSetStyle({ 'font-weight': v }, { now: true }), 'Насыщенность')),
    dzRow(dzLabel('Выровнять', 'text-align'), dzSeg({ start: 'left', end: 'right' }[dzVal('text-align')] || dzVal('text-align'), [['left', 'dz-al', 'Влево'], ['center', 'dz-ac', 'По центру'], ['right', 'dz-ar', 'Вправо'], ['justify', 'dz-aj', 'По ширине']], v => dzSetStyle({ 'text-align': v }, { now: true }))),
    dzRow(dzLabel('Шрифт', 'font-family'), dzSel(found, fonts, v => dzSetStyle({ 'font-family': v }, { now: true }), 'Шрифт')),
    dzRow(dzLabel('Начертание', 'font-style', 'text-decoration', 'text-transform'), el('div', { class: 'dz-seg' },
      el('button', { type: 'button', class: dzVal('font-style') === 'italic' ? 'on' : '', title: 'Курсив', html: icon('italic'), onclick: () => dzSetStyle({ 'font-style': dzVal('font-style') === 'italic' ? 'normal' : 'italic' }, { now: true }) }),
      ...[['underline', 'Ч', 'Подчёркнутый'], ['line-through', 'З', 'Зачёркнутый']].map(([v, t, title]) => { const b = el('button', { type: 'button', class: dec.includes(v) ? 'on' : '', title, text: t, onclick: () => dzSetStyle({ 'text-decoration': dec.includes(v) ? 'none' : v }, { now: true }) }); b.style.textDecoration = v; return b; }),
      el('button', { type: 'button', class: dzVal('text-transform') === 'uppercase' ? 'on' : '', title: 'Прописными буквами', text: 'АБ', onclick: () => dzSetStyle({ 'text-transform': dzVal('text-transform') === 'uppercase' ? 'none' : 'uppercase' }, { now: true }) }))),
    dzRow(dzLabel('Строки, буквы', 'line-height', 'letter-spacing'), dzNum('line-height', { ic: 'expand', title: 'Высота строки', min: 0, step: .05, unit: '', value: dzProp.here['line-height'] || (parseFloat(dzComputed('line-height')) ? (parseFloat(dzComputed('line-height')) / (parseFloat(dzComputed('font-size')) || 16)).toFixed(2) : '1.2') }), dzNum('letter-spacing', { ic: 'АБ', title: 'Расстояние между буквами', step: .1, auto: '0' })),
  ];
}
const DZ_GRADIENTS = ['linear-gradient(135deg, var(--accent, #2457d6), color-mix(in srgb, var(--accent, #2457d6) 45%, #000))', 'linear-gradient(180deg, #ffffff, #eef2f9)', 'linear-gradient(135deg, #1d3a8a, #2f80c2)', 'linear-gradient(135deg, #0b7285, #63b995)', 'linear-gradient(135deg, #7a3b69, #e07a5f)', 'linear-gradient(135deg, #f2b01e, #e4572e)', 'linear-gradient(135deg, #202431, #4a5170)', 'radial-gradient(circle at 20% 0%, #fdeedd, #f8e9ed 45%, #e4ebfb)'];
function dzBgSec() {
  const img = String(dzProp.here['background-image'] || (/gradient|url\(/.test(dzProp.here.background || '') ? dzProp.here.background : '') || dzComputed('background-image')), grad = /gradient/.test(img), url = /url\(/.test(img);
  const m = /^linear-gradient\(\s*(-?[\d.]+)deg\s*,\s*(#[\da-f]{3,8}|var\(--[\w-]+\)|rgba?\([^)]*\))[^,]*,\s*(#[\da-f]{3,8}|var\(--[\w-]+\)|rgba?\([^)]*\))[^,]*\)$/i.exec(img);
  const setG = (ang, a, b, now) => dzSetStyle({ 'background-image': `linear-gradient(${ang}deg, ${a}, ${b})` }, { now });
  const swatches = el('div', { class: 'dz-grads' }, DZ_GRADIENTS.map(g => { const b = el('button', { type: 'button', title: 'Плавный переход', class: img === g ? 'on' : '', onclick: () => dzSetStyle({ 'background-image': g }, { now: true }) }); b.style.backgroundImage = g; return b; }));
  return [
    dzRow(dzLabel('Цвет', 'background-color', 'background'), dzColor('background-color')),
    dzRow(dzLabel('Переход', 'background-image'), swatches),
    m ? dzRow('Настроить', dzColor('', { value: m[2], none: false, set: (v, now) => setG(m[1], v, m[3], now) }), dzColor('', { value: m[3], none: false, set: (v, now) => setG(m[1], m[2], v, now) }), dzNum('', { value: m[1], ic: 'refresh', title: 'Угол', unit: '', step: 5, set: v => setG(parseFloat(v) || 0, m[2], m[3]) })) : null,
    el('div', { class: 'dz-btns' }, dzBtn(url ? 'Заменить картинку' : 'Картинка на фон', 'image', async () => { const [f] = await pickFiles({ multiple: false, accept: 'image/*' }); if (f) dzSetStyle({ 'background-image': `url("${await dzImageData(f)}")`, 'background-size': 'cover', 'background-position': 'center' }, { now: true }); }),
      grad || url ? dzBtn('Убрать', 'x', () => dzSetStyle({ 'background-image': dzHas('background-image') ? null : 'none', 'background-size': null, 'background-position': null }, { now: true })) : null),
    url ? dzRow('Картинка', dzSel(String(dzVal('background-size') || 'cover'), [['cover', 'Заполнить'], ['contain', 'Целиком'], ['auto', 'Как есть, повторять']], v => dzSetStyle({ 'background-size': v }, { now: true }))) : null,
  ];
}
function dzBorderSec() {
  const w = dzShortNum(dzVal('border-width')) || { n: 0 }, st = String(dzVal('border-style')), on = w.n > 0 && st !== 'none', r = dzShortNum(dzVal('border-radius')) || { n: 0 };
  const put = (o, now = true) => { const c = Object.assign({ width: on ? dzVal('border-width') : '1px', style: on ? st : 'solid', color: on ? dzVal('border-color') : 'var(--border, #d4d4d8)' }, o); dzSetStyle({ border: `${c.width || '1px'} ${c.style} ${c.color}` }, { now }); };
  return [
    dzRow(dzLabel('Линия', 'border', 'border-width', 'border-style', 'border-color'), dzNum('border-width', { ic: 'dz-block', title: 'Толщина', min: 0, max: 40, value: on ? w.n + 'px' : '0px', set: (v, now) => parseFloat(v) ? put({ width: v }, now) : dzSetStyle({ border: 'none' }, { now }) }), dzSel(on ? st : 'none', [['none', 'Нет'], ['solid', 'Сплошная'], ['dashed', 'Пунктир'], ['dotted', 'Точки'], ['double', 'Двойная']], v => v === 'none' ? dzSetStyle({ border: 'none' }, { now: true }) : put({ style: v }))),
    on ? dzRow('Цвет линии', dzColor('border-color', { set: (v, now) => put({ color: v }, now), none: false })) : null,
    dzRow(dzLabel('Скругление', 'border-radius'), dzNum('border-radius', { ic: 'app-window', title: 'Скругление углов', min: 0 })),
    dzRow('', dzSeg(r.u === '%' || r.n > 200 ? '999px' : r.n + 'px', [['0px', '0', 'Без скругления'], ['8px', '8', 'Слегка'], ['16px', '16', 'Заметно'], ['24px', '24', 'Сильно'], ['999px', 'Круг', 'Полностью']], v => dzSetStyle({ 'border-radius': v }, { now: true }))),
  ];
}
function dzShadowSec() {
  const cur = String(dzProp.here['box-shadow'] || ''), none = !cur && dzComputed('box-shadow') === 'none';
  return [el('div', { class: 'dz-shadows' }, [...DZ_SHADOWS, { name: 'Из темы', css: 'var(--shadow)' }].filter(s => s.css !== 'var(--shadow)' || dzVars(dz.doc)['--shadow']).map(s => { const b = el('button', { type: 'button', class: cur === s.css || s.css === 'none' && none ? 'on' : '', onclick: () => dzSetStyle({ 'box-shadow': s.css }, { now: true }) }, el('i'), el('span', { text: s.name })); b.firstChild.style.boxShadow = s.css.replace('var(--border)', 'var(--border2)'); return b; })),
    dzHas('box-shadow') ? dzRow(dzLabel('Сбросить тень', 'box-shadow')) : null];
}
function dzFxSec() {
  const op = el('input', { type: 'range', min: 0, max: 100, 'aria-label': 'Непрозрачность' }); op.value = Math.round((dzVal('opacity') === '' ? 1 : +dzVal('opacity')) * 100); op.addEventListener('input', () => dzSetStyle({ opacity: +op.value === 100 ? null : String(op.value / 100) })); op.addEventListener('change', () => dzFlush());
  const tr = String(dzProp.here.transform || ''), deg = +(/rotate\((-?[\d.]+)deg\)/.exec(tr) || [])[1] || 0, sc = +(/scale\(([\d.]+)\)/.exec(tr) || [])[1] || 1, setT = (d, s, now) => dzSetStyle({ transform: [d ? `rotate(${d}deg)` : '', s !== 1 ? `scale(${s})` : ''].filter(Boolean).join(' ') || null }, { now });
  return [dzRow(dzLabel('Плотность', 'opacity'), op),
    dzRow(dzLabel('Поворот, масштаб', 'transform'), dzNum('', { value: String(deg), ic: 'refresh', title: 'Поворот, градусы', unit: '', set: (v, now) => setT(parseFloat(v) || 0, sc, now) }), dzNum('', { value: String(sc), ic: 'expand', title: 'Масштаб', unit: '', step: .05, min: .1, max: 5, set: (v, now) => setT(deg, parseFloat(v) || 1, now) })),
    dzRow(dzLabel('При наведении', 'transition'), dzSel('', [['', 'Выбрать эффект…'], ['up', 'Приподнять'], ['grow', 'Увеличить'], ['dim', 'Притушить'], ['glow', 'Тень'], ['off', 'Убрать']], v => dzHoverFx(v))),
    dzCheck('Не показывать здесь', dzVal('display') === 'none', on => dzSetStyle({ display: on ? 'none' : null }, { now: true }))];
}
function dzHoverFx(v) {
  const fx = { up: { transform: 'translateY(-4px)', 'box-shadow': '0 12px 28px rgb(15 23 42 / .16)' }, grow: { transform: 'scale(1.04)' }, dim: { opacity: '.75' }, glow: { 'box-shadow': '0 8px 26px rgb(15 23 42 / .22)' }, off: {} }[v]; if (!fx) return;
  dzEdit(tx => {
    const clear = { transform: null, 'box-shadow': null, opacity: null };
    if (v === 'off' && !dzClasses(tx.selMark.node()).some(c => /^dz-/.test(c)) && dz.scope === 'el') return false;
    dzStyle(tx, tx.selMark, Object.assign(clear, fx), { scope: dz.scope, state: ':hover' });
    dzStyle(tx, tx.selMark, { transition: v === 'off' ? null : 'transform .2s, box-shadow .2s, opacity .2s' }, { scope: dz.scope });
  });
  if (v !== 'off') setStatusFlash('Эффект виден в режиме «Проверить»', 'ok');
}
function dzPosSec() {
  const pos = String(dzVal('position') || 'static'), free = /absolute|fixed|sticky/.test(pos);
  return [dzRow(dzLabel('Место', 'position'), dzSel(pos, [['static', 'В потоке'], ['relative', 'В потоке, со сдвигом'], ['absolute', 'Поверх, внутри родителя'], ['sticky', 'Прилипает при прокрутке'], ['fixed', 'Закреплено на экране']], v => dzSetStyle(Object.assign({ position: v === 'static' ? null : v }, v === 'sticky' && !dzHas('top') ? { top: '0' } : v === 'static' ? { top: null, right: null, bottom: null, left: null } : {}), { now: true }))),
    pos !== 'static' ? el('div', { class: 'dz-two' }, ['top', 'right', 'bottom', 'left'].map((s, i) => dzNum(s, { ic: ['↑', '→', '↓', '←'][i], title: ['Сверху', 'Справа', 'Снизу', 'Слева'][i], auto: 'авто' }))) : null,
    free || dzHas('z-index') ? dzRow(dzLabel('Слой', 'z-index'), dzNum('z-index', { ic: 'dz-layers', title: 'Что выше', unit: '', auto: 'авто' })) : null];
}
function dzAttrSec(n) {
  const cls = dzClasses(n), known = [...new Set(dzStyles(dz.doc).flatMap(s => s.rules.flatMap(r => [...r.sel.matchAll(/\.([\w-]+)/g)].map(m => m[1]))))];
  const chips = el('div', { class: 'dz-classes' }, cls.map(c => el('span', { class: 'dz-cls' }, '.' + c, el('button', { type: 'button', title: 'Убрать класс', html: icon('x'), onclick: () => dzEdit((tx, x) => { tx.apply(dzClassEdit(tx.doc, x, [], [c])); }) }))));
  const add = dzText('', v => { v = v.trim().replace(/^\./, ''); if (v) dzEdit((tx, x) => { tx.apply(dzClassEdit(tx.doc, x, v.split(/\s+/))); }); }, { placeholder: 'Добавить класс', list: known });
  const rest = n.attrs.filter(a => !/^(class|style)$/.test(a.name));
  return [chips, add, el('div', { class: 'dz-cap', text: 'Атрибуты' }),
    ...rest.map(a => el('div', { class: 'dz-attr' }, el('span', { text: a.name, title: a.name }), dzText(String(a.value || '').slice(0, 2000), v => /^on/.test(a.name) || !/^\s*javascript:/i.test(v) ? dzSetAttr(a.name, v) : null), el('button', { class: 'icon-btn', type: 'button', title: 'Удалить', html: icon('x'), onclick: () => dzSetAttr(a.name, null) }))),
    dzBtn('Добавить атрибут', 'plus', async () => { const v = await promptDialog('Новый атрибут', 'Имя и значение', '', { placeholder: 'title=Подсказка', validate: x => /^[a-z][\w:-]*(=.*)?$/i.test(x) ? null : 'Пример: title=Подсказка' }); if (v) { const i = v.indexOf('='); dzSetAttr((i < 0 ? v : v.slice(0, i)).toLowerCase(), i < 0 ? '' : v.slice(i + 1)); } })];
}
function dzCssSec() {
  const t = el('textarea', { class: 'dz-in dz-css', rows: 6, spellcheck: 'false', placeholder: 'color: red;\npadding: 10px;' });
  t.value = Object.entries(dzProp.here).map(([k, v]) => `${k}: ${v};`).join('\n');
  t.addEventListener('change', () => { const next = Object.fromEntries(dzDecls(t.value).map(d => [d.prop, d.value])), props = {}; for (const k in dzProp.here) if (!(k in next)) props[k] = null; for (const k in next) if (next[k] !== dzProp.here[k]) props[k] = next[k]; if (Object.keys(props).length) dzSetStyle(props, { now: true }); });
  return [t, el('div', { class: 'dz-hint', text: 'Применяется, когда вы уходите из поля' })];
}

/* ---------- Сборка панели ---------- */
function dzRenderProps() {
  const box = $('#dzProps'); if (!box) return;
  if (dzProp.scrub) return;
  const a = document.activeElement;
  if (a && box.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && dzProp.id === dz.sel && dzProp.scopeWas === dz.scope + dzDevice() + dz.state) {
    dzProp.stale = true; const n0 = dzSelNode(); if (n0) dzProp.here = dzStyleHere(dz.doc, n0, { scope: dz.scope, device: dzDevice(), state: dz.state }); return;
  }
  const top = dzProp.id === dz.sel ? box.scrollTop : 0; dzProp.id = dz.sel; dzProp.stale = false; dzProp.scopeWas = dz.scope + dzDevice() + dz.state;
  const n = dzSelNode(); box.replaceChildren();
  if (!n) { box.append(el('div', { class: 'dz-none' }, el('span', { html: icon('dz-target') }), el('b', { text: 'Ничего не выбрано' }), el('p', { text: 'Нажмите на любой элемент страницы: здесь появятся его текст, цвета, размеры и отступы. Нажмите ещё раз, чтобы править текст прямо на странице.' }), dzBtn('Настроить страницу целиком', 'app-window', () => { const b = dzBody(dz.doc); if (b.id >= 0) designSelect(b.id); }))); return; }
  const classes = dzClassRules(dz.doc, n); if (dz.scope !== 'el' && !classes.includes(dz.scope)) dz.scope = 'el';
  dzProp.here = dzStyleHere(dz.doc, n, { scope: dz.scope, device: dzDevice(), state: dz.state });
  const count = c => dz.doc.els.filter(x => dzClasses(x).includes(c)).length, page = dzRootish(n), kids = dzKids(n), box1 = !n.void && !DZ_RAW.has(n.tag) && n.tag !== 'svg', hasBox = kids.some(k => !DZ_INLINE.has(k.tag) && k.tag !== 'br' && k.tag !== 'svg');
  box.append(el('div', { class: 'dz-who' }, el('b', { text: dzName(n.tag, dzAttr(n, 'class')) }), el('code', { text: `<${n.tag}>` }), el('span', { class: 'flex1' }), el('button', { class: 'icon-btn', type: 'button', title: 'Показать код элемента', 'aria-label': 'Показать код элемента', html: icon('code'), onclick: () => designShowCode() })));
  const scope = el('div', { class: 'dz-scope' });
  if (classes.length) scope.append(dzSel(dz.scope, [['el', 'Менять только этот элемент'], ...classes.map(c => [c, `Менять все «.${c}» (${count(c)})`])], v => { dzFlush(); dz.scope = v; designRender('info'); }, 'Кого менять'));
  if (dz.scope === 'el' ? !page : true) scope.append(dzSeg(dz.state, [['', 'Обычный вид', 'Обычный вид'], [':hover', 'При наведении', 'Как выглядит под указателем']], v => { dzFlush(); dz.state = v || ''; designRender('info'); }));
  if (dz.device !== 'desktop') scope.append(dzSeg(dzOnly() ? 'only' : 'all', [['only', dz.device === 'phone' ? 'Только телефон' : 'Планшет и телефон', 'Правки стилей видны только на узком экране'], ['all', 'Везде', 'Правки стилей действуют на любой ширине']], v => { if (!v) return; dzFlush(); dz.only = v === 'only'; designRender('info'); }));
  if (scope.children.length) box.append(scope);
  if (n.unsure) box.append(el('div', { class: 'dz-note warn', html: icon('alert') }, el('span', { text: 'Рядом ошибка в разметке: переносить и удалять можно только в коде. Текст и стили менять можно.' })));
  if (dz.info && !dz.info.w && !dz.info.h && !page) box.append(el('div', { class: 'dz-note warn', html: icon('dz-eye-off') }, el('span', { text: 'Элемента сейчас не видно на странице: он или его контейнер скрыты стилями или скриптом.' })));
  const content = dzContent(n); if (content.length) box.append(dzSectionBox('content', page ? 'Страница' : 'Содержимое', true, ...content));
  const textual = box1 && !hasBox;
  if (box1 && (hasBox || !kids.length && !dzTextOf(dz.doc, n).trim() || /flex|grid/.test(dzVal('display'))) && !/^(table|tbody|thead|tr)$/.test(n.tag)) box.append(dzSectionBox('layout', 'Раскладка', hasBox, ...dzLayoutSec(n)));
  if (box1 && textual || /^(input|textarea|select)$/.test(n.tag)) box.append(dzSectionBox('text', 'Текст', true, ...dzTextSec()));
  box.append(dzSectionBox('bg', n.tag === 'svg' ? 'Цвет' : 'Фон', true, ...(n.tag === 'svg' ? [dzRow(dzLabel('Цвет', 'color'), dzColor('color', { none: false }))] : dzBgSec())));
  if (!page) box.append(dzSectionBox('size', 'Размер', !textual, el('div', { class: 'dz-two' }, dzNum('width', { ic: 'Ш', title: 'Ширина', min: 0, auto: 'авто' }), dzNum('height', { ic: 'В', title: 'Высота', min: 0, auto: 'авто' })), el('div', { class: 'dz-two' }, dzNum('max-width', { ic: '≤Ш', title: 'Ширина не больше', min: 0, auto: 'нет' }), dzNum('min-height', { ic: '≥В', title: 'Высота не меньше', min: 0, auto: 'нет' })),
    el('div', { class: 'dz-btns' }, dzBtn('На всю ширину', '', () => dzSetStyle({ width: '100%', 'max-width': dzHas('max-width') ? '100%' : undefined }, { now: true })), dzBtn('По содержимому', '', () => dzSetStyle({ width: 'fit-content' }, { now: true })), dzHas('width', 'height', 'max-width', 'min-height') ? dzBtn('Сбросить', '', () => dzSetStyle({ width: null, height: null, 'max-width': null, 'min-height': null, flex: null }, { now: true })) : null), ...dzInParent()));
  box.append(dzSectionBox('space', 'Отступы', true, ...dzSpacing()));
  if (hasBox && box1) box.append(dzSectionBox('text2', 'Текст внутри', false, ...dzTextSec()));
  if (n.tag !== 'svg') box.append(dzSectionBox('border', 'Рамка и углы', false, ...dzBorderSec()));
  if (n.tag !== 'svg' && !page) box.append(dzSectionBox('shadow', 'Тень', false, ...dzShadowSec()));
  if (!page) box.append(dzSectionBox('fx', 'Эффекты', false, ...dzFxSec()), dzSectionBox('pos', 'Положение', false, ...dzPosSec()));
  box.append(dzSectionBox('attr', 'Классы и атрибуты', false, ...dzAttrSec(n)), dzSectionBox('css', 'Свои стили', false, ...dzCssSec()));
  box.scrollTop = top;
}
