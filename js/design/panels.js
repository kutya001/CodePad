/* ============================================================
   Конструктор HTML: библиотека, слои, тема, галерея страниц
   ============================================================ */
/** Высота секций при ширине показа — чтобы миниатюра сразу встала по размеру */
const DZ_SIZES = { bar: 69, bar2: 105, side: 449, topbar: 71, tabbar: 70, pagehead: 137, hero: 565, heroapp: 748, herobook: 620, heroperson: 593, bento: 605, features: 444, steps: 394, facts: 304, about: 608, team: 614, gallery: 983, cta: 357, pricing: 749, pricelist: 640, compare: 543, reviews: 472, quote1: 467, faq: 491, leadform: 644, contacts: 548, login: 471, survey: 577, settings: 368, subscribe: 357, footer: 301, footer1: 78, kpi: 132, linechart: 354, barchart: 309, hbars: 348, donut: 166, datatable: 361, kanban: 440, ops: 455, deadlines: 291, timeline: 302, inbox: 300, client: 278, calendar: 528, slots: 327, masters: 444, profile: 429, chat: 400, products: 623, product: 718, cart1: 371, invoice: 787 };
let dzThumbs = null;
const dzThumbSeen = list => { for (const x of list) if (x.isIntersecting && x.target._thumb) { const f = x.target._thumb; x.target._thumb = null; dzThumbs.unobserve(x.target); f(); } };
/** Миниатюра: страница в iframe без скриптов и доступа, уменьшенная до плитки */
function dzThumb(make, w, boxW, boxH) {
  const box = el('div', { class: 'dz-thumb', style: { height: boxH + 'px' } }), k = boxW / w;
  box._thumb = () => { const f = el('iframe', { sandbox: '', tabindex: '-1', 'aria-hidden': 'true', loading: 'lazy' }); f.srcdoc = make(); f.style.cssText = `width:${w}px;height:${Math.ceil(boxH / k)}px;transform:scale(${k})`; box.prepend(f); };
  (dzThumbs || (dzThumbs = new IntersectionObserver(dzThumbSeen, { rootMargin: '300px' }))).observe(box); return box;
}
/** Переменные страницы для миниатюр: блок показывается таким, каким станет */
function dzPreviewVars() {
  const base = dzThemeVars(DZ_THEMES[0]); if (!dz.doc) return base;
  const have = dzVars(dz.doc), out = Object.assign({}, base);
  for (const k in base) if (k.startsWith('--')) { const n = dzVarName(have, k); if (n in have) out[k] = have[n]; }
  if (!('--link' in have) && dzVarName(have, '--accent') in have) out['--link'] = out['--accent'];
  return Object.assign({}, have, out);
}
function dzThumbDoc(html, css = '') {
  html = dzIcons(html); const pieces = [DZ_PIECES.find(p => p.id === 'page'), ...dzPiecesFor(html)];
  return dzSkeleton('', dzPreviewVars(), dzJoinPieces(pieces) + '\n' + css + '\nhtml,body{overflow:hidden}', html.replace(/<script[\s\S]*?<\/script>/g, ''));
}

/* ---------- Библиотека ---------- */
let dzLibQuery = '';
function dzRenderLibrary(force) {
  const box = $('#dzLibrary'); if (!box) return;
  const vars = JSON.stringify(dzPreviewVars()), key = vars + (dz.blocks || []).map(b => b.id + b.name).join() + dz.phone;
  if (!force && box._key === key && box.children.length) return;
  const top = box.scrollTop; box._key = key; box.replaceChildren();
  const q = el('input', { class: 'cp-input', type: 'search', placeholder: 'Найти блок: кнопка, цены, таблица…', 'aria-label': 'Найти блок', spellcheck: 'false' }); q.value = dzLibQuery;
  const list = el('div', { class: 'dz-lib' });
  q.addEventListener('input', () => { dzLibQuery = q.value; filter(); });
  box.append(el('div', { class: 'dz-find' }, q), list);
  const W = Math.max(150, (dz.phone ? (box.clientWidth || innerWidth) / 2 - 18 : (box.clientWidth || 264) - 24));
  const group = (title, open, id, ...items) => { const g = el('details', { class: 'dz-group', open: (dzProp.open['lib' + id] != null ? dzProp.open['lib' + id] : open) }, el('summary', null, el('span', { text: title }), el('i', { html: icon('chevron-down') })), el('div', { class: 'dz-items' + (id === 'e' ? ' small' : '') }, ...items)); g.addEventListener('toggle', () => { if (dzLibQuery) return; dzProp.open['lib' + id] = g.open; LS.set('dzOpen', dzProp.open); }); return g; };
  if (dz.blocks && dz.blocks.length) list.append(group('Мои блоки', true, 'own', ...dz.blocks.map(b => {
    const t = tile(b.name, dzThumb(() => dzThumbDoc(b.html, (b.css || '') + (/^\s*<(section|header|footer)/.test(b.html) ? '' : 'body{padding:24px}')), 900, W, 96), { html: b.html, css: b.css, id: b.id });
    t.append(el('button', { type: 'button', class: 'icon-btn dz-del', title: 'Убрать из моих блоков', html: icon('x'), onclick: async e => { e.stopPropagation(); if (await confirmDialog('Убрать блок?', `«${b.name}» исчезнет из библиотеки. На страницах он останется.`, { okLabel: 'Убрать' })) { dz.blocks = dz.blocks.filter(x => x !== b); IDB.set('design.blocks', dz.blocks); dzRenderLibrary(true); } } })); return t;
  })));
  list.append(group('Элементы', true, 'e', ...DZ_ELEMENTS.flatMap(([, items]) => items.map(b => { const t = tile(b.name, el('span', { class: 'dz-eic', html: icon(b.icon) }), b); t.classList.add('dz-el'); return t; }))));
  for (const g of [...new Set(DZ_SECTIONS.map(s => s.g))]) list.append(group(g, true, g, ...DZ_SECTIONS.filter(s => s.g === g).map(s => { const w = s.w || 1200, h = Math.min(190, Math.max(34, (DZ_SIZES[s.id] || 500) * W / w)); return tile(s.name, dzThumb(() => dzThumbDoc(s.html, `body{${s.w ? 'padding:0' : ''}}`), w, W, Math.round(h)), Object.assign({ section: /ui-sec|<header|<footer|ui-herobook/.test(s.html.slice(0, 90)) }, s)); })));
  const none = el('div', { class: 'dz-hint', text: 'Ничего не нашлось. Попробуйте другое слово.' }); none.hidden = true; list.append(none);
  box.scrollTop = top; filter();
  function tile(name, view, b) { const t = el('div', { class: 'dz-tile', role: 'button', tabindex: '0', title: name + ' — нажмите, чтобы вставить, или перетащите', dataset: { name: (name + ' ' + (b.g || '')).toLowerCase() } }, view, el('span', { class: 'dz-tname', text: name })); dzDragSource(t, b, name); return t; }
  function filter() {
    const w = dzLibQuery.trim().toLowerCase().split(/\s+/).filter(Boolean); let any = false;
    for (const g of list.querySelectorAll('.dz-group')) { let n = 0; for (const t of g.querySelectorAll('.dz-tile')) { const ok = w.every(x => t.dataset.name.includes(x.length > 4 ? x.slice(0, -1) : x)); t.hidden = !ok; if (ok) n++; } g.hidden = !n; if (w.length && n) g.open = true; any = any || !!n; }
    none.hidden = any;
  }
}
/** Вставить блок библиотеки (готовый или свой) */
function designInsertItem(b, spot = null) {
  if (b.css && b.id && String(b.id).startsWith('own')) {
    let ok = false;
    dzEdit(tx => {
      const frag = dzParse(b.html), first = frag.els[0], tags = frag.els.map(n => n.tag), p = spot ? { ref: spot.ref < 0 ? null : dzNode(spot.ref), where: spot.where } : dzPlace(first.tag, tags, { section: /^(section|header|footer)$/.test(first.tag) });
      if (p.ref && !dzFits(/into|first/.test(p.where) ? p.ref : p.ref.parent, first.tag, tags)) { toast('Сюда этот блок не помещается', 'info'); return false; }
      const m = p.ref && tx.keep(p.ref); if (!tx.text.includes(`/* ${b.id} */`)) dzAppendCss(tx, `/* ${b.id} */\n${b.css}`); ok = true;
      return dzInsertBlock(tx, m ? m.node() : null, p.where, b.html);
    }, { reveal: true });
    return ok;
  }
  return designInsert(b.html, { spot, section: b.section });
}
/** Плитка, которую можно нажать или перетащить на страницу (мышью или пальцем после удержания) */
function dzDragSource(t, b, name) {
  let st = null, timer = 0;
  const begin = e => {
    dzClosePops(); dzFlush();
    const frag = dzParse(b.html), first = frag.els[0]; st.on = true; $('#designer').classList.add('dz-dragging');
    st.ghost = el('div', { class: 'dz-ghost', text: name }); document.body.append(st.ghost);
    dzPost('dragStart', { tag: first.tag, tags: frag.els.map(n => n.tag), section: !!b.section }); move(e);
  };
  const move = e => {
    st.ghost.style.transform = `translate(${Math.min(e.clientX + 14, dzVW() - st.ghost.offsetWidth - 6)}px,${e.clientY + 12}px)`;
    const r = dz.frame.getBoundingClientRect(), s = $('#dzStage').getBoundingClientRect(), inside = e.clientX > s.left && e.clientX < s.right && e.clientY > s.top && e.clientY < s.bottom;
    st.in = inside; dzPost('dragMove', inside ? { x: (e.clientX - r.left) / dz.zoom, y: (e.clientY - r.top) / dz.zoom } : { x: -9, y: -9 });
  };
  const end = ok => {
    clearTimeout(timer); const s = st; st = null; if (!s || !s.on) return;
    s.ghost.remove(); $('#designer').classList.remove('dz-dragging');
    dz.drag = { done: spot => { if (spot) { if (designInsertItem(b, spot) && dz.phone) designPanel(null); } else if (ok && s.in) toast('Сюда блок не поместить. Ведите к яркой линии на странице', 'info'); } };
    dzPost('dragEnd', { ok: ok && s.in });
  };
  t.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('.dz-del')) return;
    st = { x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', id: e.pointerId };
    if (st.touch) timer = setTimeout(() => { if (st) { try { t.setPointerCapture(st.id); } catch { } if (navigator.vibrate) navigator.vibrate(12); begin(e); } }, 300);
  });
  t.addEventListener('pointermove', e => {
    if (!st) return; if (st.on) { move(e); return; }
    if (Math.hypot(e.clientX - st.x, e.clientY - st.y) > (st.touch ? 10 : 5)) { if (st.touch) { clearTimeout(timer); st = null; } else { try { t.setPointerCapture(e.pointerId); } catch { } begin(e); } }
  });
  t.addEventListener('pointerup', e => { if (!st) return; const click = !st.on; end(true); if (click && !e.target.closest('.dz-del')) { if (designInsertItem(b) && dz.phone) designPanel(null); } });
  t.addEventListener('pointercancel', () => end(false));
  t.addEventListener('touchmove', e => { if (st && st.on) e.preventDefault(); }, { passive: false });
  t.addEventListener('contextmenu', e => e.preventDefault());
  t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); designInsertItem(b); } else if (e.key === 'Escape' && st) end(false); });
}
/** Сохранить выбранное как свой блок — вместе с правилами CSS для его классов */
async function designSaveBlock() {
  await dzSettle();
  const n = dzSelNode(); if (dzRootish(n)) { toast('Сначала выберите элемент страницы', 'info'); return; }
  const html = dzDedent(dzOuterFull(dz.doc, n), dzLineIndent(dz.text, n.start)), cls = new Set(dz.doc.els.filter(x => dzContains(n, x)).flatMap(dzClasses));
  const kit = dzJoinPieces(DZ_PIECES), css = dzStyles(dz.doc).flatMap(s => s.rules).filter(r => !r.nest).filter(r => { const used = [...r.sel.matchAll(/\.([\w-]+)/g)].map(m => m[1]); return used.length && used.every(c => cls.has(c)); })
    .map(r => ({ at: r.at, text: dz.text.slice(r.start, r.end) })).filter(r => !kit.includes(r.text)).map(r => r.at.length ? `${r.at.join(' { ')} { ${r.text} ${'}'.repeat(r.at.length)}` : r.text).join('\n');
  const name = await promptDialog('Сохранить как блок', 'Название', (dzTextOf(dz.doc, n).trim().replace(/\s+/g, ' ').slice(0, 40) || dzName(n.tag, dzAttr(n, 'class'))), { okLabel: 'Сохранить', hint: 'Блок появится в библиотеке, в разделе «Мои блоки», для всех страниц.' }); if (!name) return;
  dz.blocks = [{ id: 'own-' + uid(), name, html, css }, ...(dz.blocks || [])]; await IDB.set('design.blocks', dz.blocks);
  dzRenderLibrary(true); toast('Блок сохранён в «Мои блоки»', 'ok');
}

/* ---------- Слои ---------- */
const dzClosed = new Set(), dzOpened = new Set();
const dzLayerIcon = n => /^h[1-6]$/.test(n.tag) ? 'dz-heading' : { img: 'image', svg: 'star', a: 'link', button: 'dz-button', input: 'dz-input', textarea: 'dz-input', select: 'dz-select', table: 'table', ul: 'list', ol: 'list', p: 'dz-text', span: 'dz-text', section: 'layout', header: 'layout', footer: 'layout', form: 'dz-input', video: 'play', nav: 'menu' }[n.tag] || 'dz-block';
const dzPathKey = n => { let s = ''; for (let p = n; p && p.id >= 0; p = p.parent) s = p.tag + dzKids(p.parent).indexOf(p) + '/' + s; return s; };
function dzRenderLayers() {
  const box = $('#dzLayers'); if (!box || !dz.doc) return;
  const top = box.scrollTop, sel = dzSelNode(), rows = []; box.replaceChildren();
  for (let p = sel && sel.parent; p && p.id >= 0; p = p.parent) dzClosed.delete(dzPathKey(p));
  const show = n => dzKids(n).filter(k => !DZ_HEAD.has(k.tag) && !k.inert && k.tag !== 'br');
  (function walk(n, d) {
    for (const k of show(n)) {
      if (rows.length > 1500) return;
      const kids = k.tag === 'svg' ? [] : show(k).filter(x => !DZ_INLINE.has(x.tag) || dzClasses(x).length), key = dzPathKey(k), inside = sel && sel !== k && dzContains(k, sel), shut = kids.length && !inside && (dzClosed.has(key) || d > 2 && !dzOpened.has(key));
      if (DZ_INLINE.has(k.tag) && !dzClasses(k).length) continue;
      const text = k.void ? '' : dzDecode(dz.text.slice(k.openEnd, Math.min(k.closeStart, k.openEnd + 900)).replace(/<[^>]*(>|$)/g, ' ')).trim().replace(/\s+/g, ' ').slice(0, 40), hid = dzInlineStyle(k).display === 'none' || dzAttr(k, 'hidden') != null;
      const r = el('div', { class: 'dz-layer' + (k === sel ? ' on' : '') + (hid ? ' off' : ''), role: 'treeitem', tabindex: k === sel ? '0' : '-1', style: { paddingLeft: 6 + Math.min(d, 12) * 13 + 'px' } },
        el('button', { type: 'button', class: 'dz-caret' + (shut ? '' : ' open'), tabindex: '-1', 'aria-label': 'Развернуть', html: kids.length ? icon('chevron-right') : '', onclick: e => { e.stopPropagation(); if (shut) { dzClosed.delete(key); dzOpened.add(key); } else { dzClosed.add(key); dzOpened.delete(key); if (inside) { designSelect(k.id); return; } } dzRenderLayers(); } }),
        el('span', { class: 'dz-lic', html: icon(dzLayerIcon(k)) }), el('span', { class: 'dz-ln', text: dzName(k.tag, dzAttr(k, 'class')) }), el('small', { text }), el('span', { class: 'flex1' }),
        el('button', { type: 'button', class: 'icon-btn dz-eye', title: hid ? 'Показать' : 'Скрыть', 'aria-label': hid ? 'Показать' : 'Скрыть', html: icon(hid ? 'dz-eye-off' : 'eye'), onclick: e => { e.stopPropagation(); dzToggleHide(k.id); } }));
      r._id = k.id; rows.push(r); box.append(r);
      if (kids.length && !shut) walk(k, d + 1);
    }
  })(dzBody(dz.doc), 0);
  if (!rows.length) box.append(el('div', { class: 'dz-hint', text: 'Страница пустая. Добавьте первый блок из библиотеки.' }));
  box.scrollTop = top; const on = box.querySelector('.on'); if (on) { const a = on.offsetTop, b = box.scrollTop; if (a < b || a > b + box.clientHeight - 40) box.scrollTop = a - box.clientHeight / 2; }
}
function dzToggleHide(id) {
  dzEdit(tx => { const n = dzNode(id); if (dzRootish(n)) return false; if (dzAttr(n, 'hidden') != null) tx.apply(dzAttrEdit(tx.doc, n, 'hidden', null)); else dzStyle(tx, tx.keep(n), { display: dzInlineStyle(n).display === 'none' ? null : 'none' }, { device: dzDevice() }); });
}
function dzSetupLayers(box) {
  let st = null, timer = 0; const line = el('div', { class: 'dz-lline', hidden: true });
  const rowAt = e => { const x = document.elementFromPoint(e.clientX, e.clientY); return x && x.closest('.dz-layer'); };
  const move = e => {
    const r = rowAt(e); st.to = null; line.hidden = true; for (const x of box.querySelectorAll('.into')) x.classList.remove('into');
    if (!r || r._id === st.id) return;
    const n = dzNode(st.id), t = dzNode(r._id), b = r.getBoundingClientRect(), k = (e.clientY - b.top) / b.height, tags = dzTags(n); if (dzContains(n, t)) return;
    const inn = !t.unsure && dzFits(t, n.tag, tags) && !t.void, side = dzFits(t.parent, n.tag, tags) && !t.unsure;
    if (inn && (k > .28 && k < .72 || !side)) { st.to = { ref: t.id, where: 'into' }; r.classList.add('into'); }
    else if (side) { st.to = { ref: t.id, where: k < .5 ? 'before' : 'after' }; line.hidden = false; box.append(line); line.style.top = r.offsetTop + (k < .5 ? 0 : r.offsetHeight) - 1 + 'px'; line.style.left = r.style.paddingLeft; }
  };
  box.addEventListener('pointerdown', e => {
    const r = e.target.closest('.dz-layer'); if (!r || e.button || e.target.closest('button')) return;
    st = { id: r._id, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', r, pid: e.pointerId };
    if (st.touch) timer = setTimeout(() => { if (st) { st.on = true; r.classList.add('drag'); if (navigator.vibrate) navigator.vibrate(12); } }, 300);
  });
  box.addEventListener('pointermove', e => {
    if (!st) { if (e.pointerType === 'mouse') { const r = e.target.closest('.dz-layer'); dzPost('hover', { id: r ? r._id : -1 }); } return; }
    if (!st.on && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 5) { if (st.touch) { clearTimeout(timer); st = null; return; } st.on = true; st.r.classList.add('drag'); box.setPointerCapture(e.pointerId); }
    if (st.on) move(e);
  });
  const end = ok => { clearTimeout(timer); const s = st; st = null; line.hidden = true; if (!s) return; s.r.classList.remove('drag'); for (const x of box.querySelectorAll('.into')) x.classList.remove('into'); if (s.on) { if (ok && s.to) dzMoveTo(s.id, s.to.ref, s.to.where); } else if (ok) designSelect(s.id, { reveal: true }); };
  box.addEventListener('pointerup', () => end(true)); box.addEventListener('pointercancel', () => end(false)); box.addEventListener('pointerleave', () => dzPost('hover', { id: -1 }));
  box.addEventListener('touchmove', e => { if (st && st.on) e.preventDefault(); }, { passive: false });
  box.addEventListener('dblclick', e => { const r = e.target.closest('.dz-layer'); if (r) dzPost('edit', { id: r._id }); });
  box.addEventListener('contextmenu', e => { const r = e.target.closest('.dz-layer'); e.preventDefault(); if (r && !(st && st.touch)) { designSelect(r._id, { reveal: true }); dzContextMenu({ x: e.clientX, y: e.clientY }); } });
}

/* ---------- Тема ---------- */
/** Текущая тема страницы: какая из готовых и тёмная ли */
function dzThemeNow() {
  const v = dzPreviewVars(), bg = dzColorParse(v['--bg']).hex, dark = !!bg && dzLum(bg) < .2;
  const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  const t = DZ_THEMES.find(x => { const y = dzThemeVars(x, dark); return same(y['--accent'], v['--accent']) && same(y['--bg'], v['--bg']); });
  return { v, dark, t };
}
/** Записать переменные темы, учитывая имена, принятые на этой странице */
function dzPutVars(props, { live = false } = {}) {
  const have = dzVars(dz.doc), map = {};
  for (const k in props) map[k.startsWith('--') ? dzVarName(have, k) : k] = props[k];
  const run = () => dzEdit(tx => { dzSetVars(tx, map); });
  dzPost('live', { css: `:root{${Object.entries(map).map(([k, v]) => `${k}:${v}!important`).join(';')}}` });
  clearTimeout(dz.varT); if (live) dz.varT = setTimeout(run, 350); else run();
}
const dzAccentVars = a => { const v = dzPreviewVars(), s = dzColorParse(v['--surface']).hex || '#ffffff', t = dzColorParse(v['--text']).hex || '#111111'; return { '--accent': a, '--on-accent': dzOnColor(a), '--link': dzLinkColor(a, s, t) }; };
function dzRenderTheme() {
  const box = $('#dzTheme'); if (!box || !dz.doc) return;
  if (box.contains(document.activeElement) && document.activeElement.type === 'range') return;
  const { v, dark, t } = dzThemeNow(), top = box.scrollTop, have = dzVars(dz.doc), known = dzVarName(have, '--accent') in have; box.replaceChildren();
  const apply = (x, d) => { const vars = dzThemeVars(x, d); if (!known && !dzIsBlank(dz.text)) delete vars['color-scheme']; dzPutVars(vars); };
  box.append(el('div', { class: 'dz-cap', text: 'Готовые темы' }), el('div', { class: 'dz-themes' }, DZ_THEMES.map(x => {
    const c = dark ? dzDark(x) : x, b = el('button', { type: 'button', class: t === x ? 'on' : '', 'aria-pressed': String(t === x), title: x.name, onclick: () => apply(x, dark) }, el('i', null, el('u'), el('s'), el('em')), el('span', { text: x.name })), i = b.firstChild;
    i.style.background = c.bg; i.style.borderRadius = Math.min(10, parseInt(x.radius)) + 'px'; i.children[0].style.background = c.accent; i.children[1].style.background = c.text; i.children[2].style.background = c.surface; i.children[2].style.borderColor = c.border; return b;
  })));
  box.append(dzRow('Вид', dzSeg(dark ? 'dark' : 'light', [['light', 'Светлая', 'Светлая тема'], ['dark', 'Тёмная', 'Тёмная тема']], m => {
    const d = m === 'dark'; if (m == null || d === dark) return; if (t) { apply(t, d); return; }
    const c = k => dzColorParse(v[k]).hex, own = { accent: c('--accent') || '#2457d6', bg: c('--bg') || '#ffffff', surface: c('--surface') || '#ffffff', text: c('--text') || '#111111', muted: c('--muted') || '#666666', radius: v['--radius'] || '10px', shadow: 1, font: 0 };
    const base = d ? dzDark(own) : { accent: own.accent, bg: '#f7f7f9', surface: '#ffffff', tint: dzMix('#ffffff', own.accent, .09), text: '#1a1c22', muted: '#5d616c', border: '#dcdde3' };
    dzPutVars(Object.assign({ '--bg': base.bg, '--surface': base.surface, '--tint': base.tint, '--text': base.text, '--muted': base.muted, '--border': base.border, 'color-scheme': d ? 'dark' : 'light', '--accent': base.accent, '--on-accent': dzOnColor(base.accent), '--link': dzLinkColor(base.accent, base.surface, base.text) }, d ? { '--ok': '#4cc38a', '--warn': '#f0b24a', '--danger': '#ff8a80' } : { '--ok': '#187a4a', '--warn': '#9a5b00', '--danger': '#c0352b' }));
  })));
  const col = (name, k, f) => dzRow(name, dzColor('', { value: v[k], none: false, title: name, set: (x, now) => { const h = dzColorParse(x); dzPutVars(f && h.hex ? f(h.hex) : { [k]: x }, { live: !now }); } }));
  box.append(el('div', { class: 'dz-cap', text: 'Цвета' }), col('Главный', '--accent', dzAccentVars), col('Фон страницы', '--bg'), col('Карточки', '--surface'), col('Подложка', '--tint'), col('Текст', '--text'), col('Приглушённый', '--muted'), col('Линии', '--border'));
  const slide = (name, k, min, max, step, unit) => { const r = el('input', { type: 'range', min, max, step, 'aria-label': name }), o = el('output', { text: String(v[k] || '') }); r.value = parseFloat(v[k]) || 0; r.addEventListener('input', () => { o.textContent = r.value + unit; dzPutVars({ [k]: r.value + unit }, { live: true }); }); return dzRow(name, r, o); };
  box.append(el('div', { class: 'dz-cap', text: 'Форма' }), slide('Скругление', '--radius', 0, 32, 1, 'px'), slide('Простор', '--space', .6, 1.6, .05, ''));
  box.append(dzRow('Шрифт', dzSel(v['--font'], DZ_FONTS.map(f => [f.css, f.name]), x => dzPutVars({ '--font': x }), 'Шрифт страницы')));
  box.append(dzRow('Тени', dzSel(v['--shadow'], DZ_SHADOWS.map(s => [s.css, s.name]), x => dzPutVars({ '--shadow': x }), 'Тени')));
  if (!known) box.append(el('div', { class: 'dz-note', html: icon('info') }, el('span', { text: 'На этой странице нет переменных темы: её собственные цвета записаны прямо в стилях. Тема подействует на блоки из библиотеки.' })), dzBtn('Перекрасить фон, текст и шрифт', 'dz-palette', () => dzEdit(tx => { dzSetVars(tx, dzPreviewVars()); dzSetRule(tx, 'body', { background: 'var(--bg)', color: 'var(--text)', 'font-family': 'var(--font)' }); }), 'btn-block'));
  box.scrollTop = top;
}

/* ---------- Галерея страниц ---------- */
/** Выбор готовой страницы; возвращает HTML, '' — пустая, null — отмена */
function dzPagePicker() {
  const grid = el('div', { class: 'dz-gallery' }), W = dzVW() < 640 ? Math.floor((dzVW() - 74) / 2) : 230, H = Math.round(W * .72); let pick;
  const res = openModal({ title: 'С чего начать?', width: 1010, className: 'dz-modal', body: el('div', null, el('p', { class: 'dz-lead', text: 'Выберите готовую страницу и замените в ней тексты и картинки. Цвета и шрифты меняются одним нажатием.' }), grid), autofocus: false, buttons: [{ label: 'Отмена', value: null }] });
  const close = v => { const x = grid.closest('.modal').querySelector('.modal-head .icon-btn'); pick = v; x.click(); };
  for (const g of [...new Set(DZ_PAGES.map(p => p.g))]) {
    grid.append(el('div', { class: 'dz-gcap', text: g }));
    if (!grid.querySelector('.dz-page')) grid.append(el('button', { type: 'button', class: 'dz-page', onclick: () => close('') }, el('div', { class: 'dz-thumb dz-blank', style: { height: H + 'px' }, html: icon('plus') }), el('b', { text: 'Пустая страница' }), el('small', { text: 'Собрать из блоков самому' })));
    for (const p of DZ_PAGES.filter(x => x.g === g)) { const w = p.w && p.w < 700 ? 620 : p.w || 1280; grid.append(el('button', { type: 'button', class: 'dz-page', dataset: { page: p.id }, onclick: () => close(dzPageHtml(p.id)) }, dzThumb(() => dzPageHtml(p.id).replace('</head>', '<style>html,body{overflow:hidden}</style></head>'), w, W, H), el('b', { text: p.name }), el('small', { text: p.note }))); }
  }
  return res.then(() => pick === undefined ? null : pick);
}
const dzEmptyPage = () => dzSkeleton('Новая страница', dzThemeVars(DZ_THEMES[0]), dzJoinPieces([DZ_PIECES.find(p => p.id === 'page')]), '');
/** Создать страницу из шаблона в новой вкладке */
async function designNewPage() {
  const h = await dzPagePicker(); if (h == null) return;
  const t = newUntitled('html', h || dzEmptyPage()); dz.asked.add(t.id); setViewMode('design');
}
/** Галерея для открытой страницы: пустую заполняет, непустую заменяет только с согласия */
async function designGallery() {
  await dzSettle();
  const tab = dz.tab, h = await dzPagePicker(); if (h == null || !tab || tab !== state.active) return;
  const html = h || dzEmptyPage();
  if (!dzIsBlank(tab.model.getValue())) {
    const v = await choiceDialog('Страница уже не пустая', 'Заменить её выбранной или открыть выбранную в новой вкладке?', [{ label: 'Отмена', value: null }, { label: 'Заменить', value: 'replace' }, { label: 'В новой вкладке', value: 'new', primary: true }]);
    if (!v) return; if (v === 'new') { const t = newUntitled('html', html); dz.asked.add(t.id); setViewMode('design'); return; }
  }
  if (tab !== state.active) return;
  dzEdit(tx => { tx.selMark = null; tx.apply([{ start: 0, end: tx.text.length, text: tx.doc.eol === '\r\n' ? html.replace(/\n/g, '\r\n') : html }]); return null; });
  dzPush({ fresh: true }); if (!h) designPanel('library');
}
