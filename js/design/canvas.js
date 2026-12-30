/* ============================================================
   Конструктор HTML: холст. Источник правды — текст вкладки.
   Каждая правка — транзакция dzTx → точечные изменения модели
   Monaco одним шагом отмены → обновлённая разметка уходит
   в iframe, где документ подстраивается без перезагрузки.
   ============================================================ */
const dz = {
  tab: null, doc: null, text: null, ver: 0, sel: -1, info: null, docs: new Map(), own: false,
  token: null, frame: null, ready: false, build: 0, cache: new Map(),
  device: LS.get('dzDevice', 'desktop'), zoom: 1, userZoom: 0, live: false, scroll: {},
  pending: null, timer: 0, scope: 'el', state: '', phone: false, clip: null, editing: false, waits: new Map(), drag: null,
};
const DZ_DEVICES = [
  { id: 'desktop', name: 'Компьютер', icon: 'monitor', width: 1280 },
  { id: 'tablet', name: 'Планшет', icon: 'tablet', width: 820 },
  { id: 'phone', name: 'Телефон', icon: 'smartphone', width: 390 },
];
const DZ_OWN_KEYS = ['Escape', 'Delete', 'Backspace', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Alt+ArrowUp', 'Alt+ArrowDown', 'Alt+ArrowLeft', 'Alt+ArrowRight', 'Ctrl+D', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+Shift+Z', 'Ctrl+G', 'Ctrl+Alt+C', 'Ctrl+Alt+V'];
const dzNode = id => { const n = dz.doc && id >= 0 ? dz.doc.nodes[id] : null; return n && n.type === 'el' ? n : null; };
const dzSelNode = () => dzNode(dz.sel);
const dzPost = (type, data) => { if (dz.frame && dz.frame.contentWindow && dz.ready) dz.frame.contentWindow.postMessage(Object.assign({ __codepad: dz.token, type }, data), '*'); };

/* ---------- Холст ---------- */
/** Пустой документ холста: запрет скриптов страницы и мост */
function dzShell(token) {
  const css = getComputedStyle(document.documentElement);
  const icons = Object.fromEntries(['dz-parent', 'arrow-up', 'arrow-down', 'arrow-left', 'arrow-right', 'copy', 'trash', 'plus', 'more', 'pencil', 'bold', 'italic', 'link', 'eraser', 'check'].map(k => [k, ICONS[k] || '']));
  const cfg = { token, accent: dzRgb(css.getPropertyValue('--accent').trim()) ? css.getPropertyValue('--accent').trim() : '#2b6de0', touch: matchMedia('(pointer: coarse)').matches, icons, keys: Object.keys(KEYS_NORM), own: DZ_OWN_KEYS };
  const code = `(${designFrameMain})(${JSON.stringify(cfg)},${dzName},${dzCanContain});`.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  return `<!DOCTYPE html><html><head><meta charset="utf-8" data-dz-own><meta data-dz-own http-equiv="Content-Security-Policy" content="script-src 'nonce-${token}'; object-src 'none'; form-action 'none'; base-uri 'none'"><meta name="viewport" content="width=device-width, initial-scale=1" data-dz-own></head><body><script nonce="${token}" data-dz-own>document.currentScript.remove();${code}</script></body></html>`;
}
function dzMakeFrame() {
  dz.token = uid() + uid(); dz.ready = false;
  const f = el('iframe', { class: 'dz-frame', sandbox: 'allow-scripts', title: 'Холст страницы' });
  f.srcdoc = dzShell(dz.token);
  if (dz.frame) dz.frame.replaceWith(f); else $('#dzStage').prepend(f);
  dz.frame = f; dz.fresh = true;
}
/** Доступ к файлам проекта с памятью: картинки не перечитываются при каждой правке */
function dzIo() {
  const io = state.project ? projectIo : noIo, get = (kind, p) => { const k = kind + p; if (!dz.cache.has(k)) dz.cache.set(k, io[kind](p)); return dz.cache.get(k); };
  return { readText: p => get('readText', p), readBytes: p => get('readBytes', p) };
}
/** Текст для холста: метки узлов, скрипты без содержимого (они всё равно не выполняются) */
function dzCanvasText(doc) {
  const edits = [];
  for (const n of doc.els) {
    if (n.tag === 'meta' && dzAttr(n, 'http-equiv') || n.tag === 'base' || n.tag === 'link' && /preload|prefetch|modulepreload/i.test(dzAttr(n, 'rel') || '')) { edits.push({ start: n.start, end: n.end, text: '' }); continue; }
    if (n.tag === 'script' && !n.foreign && n.closed) { edits.push({ start: n.start, end: n.end, text: `<script data-dz="${n.id}" type="text/plain"></script>` }); continue; }
    if (n.parent && n.parent.tag === 'script') continue;
    edits.push({ start: n.nameEnd, end: n.nameEnd, text: ` data-dz="${n.id}"` });
  }
  return dzApplyEdits(doc.text, edits);
}
function dzSetDoc(doc) {
  dz.doc = doc; doc.tab = dz.tab; dz.text = doc.text; dz.ver++;
  dz.docs.set(dz.ver, doc); if (dz.docs.size > 24) dz.docs.delete(dz.docs.keys().next().value);
  doc.canvas = dzCanvasText(doc);
  dzVerify(doc, new DOMParser().parseFromString(doc.canvas, 'text/html'));
}
async function dzPush({ fresh = false, reveal = false } = {}) {
  const build = ++dz.build, ver = dz.ver, tab = dz.tab;
  if (fresh) dz.fresh = true;
  let r;
  try { r = await buildWebPage(dz.doc.canvas, tab.path || '', dzIo()); }
  catch (e) { toast('Не удалось собрать страницу: ' + e.message, 'error'); return; }
  if (build !== dz.build || !dz.ready || tab !== dz.tab) return;
  dzPost('html', { html: r.html, ver, sel: dz.sel, fresh: dz.fresh, reveal, scroll: dz.scroll[tab.id] });
  dz.fresh = false;
  if (r.missing.length && dz.missing !== r.missing.join()) { dz.missing = r.missing.join(); toast('Не найдены файлы страницы: ' + r.missing.slice(0, 3).join(', ') + (tab.path ? '' : '. Сохраните страницу в проекте, чтобы работали относительные пути'), 'warn', 5000); }
}
/** Привести холст к тексту вкладки; selNode — кого выбрать (узел нового разбора) */
function dzSync(text, { selNode, doc, fresh, reveal } = {}) {
  const old = dz.doc, was = dzSelNode();
  if (!doc) doc = dzParse(text);
  if (selNode === undefined) { const n = was && old && !fresh ? dzRemap(old, was, doc) : null; selNode = n; }
  dzSetDoc(doc);
  dz.sel = selNode && selNode.id >= 0 ? selNode.id : -1;
  dzPush({ fresh, reveal });
  dzSendSrc(); designRender();
}
function dzSendSrc() { const n = dzSelNode(); if (n && n.end - n.start < 300000) dzPost('src', { id: n.id, html: dzOuter(dz.doc, n) }); }

/* ---------- Запись в текст вкладки ---------- */
/** Применить шаги транзакции к модели одним шагом отмены */
function dzCommit(tx, { select, reveal } = {}) {
  const model = dz.tab.model;
  if (!tx.steps.length) { if (select !== undefined) { const n = select && select.node ? select.node() : select; if (n) designSelect(n.id, { reveal }); } return false; }
  dz.own = true;
  try {
    model.pushStackElement();
    for (const step of tx.steps) model.pushEditOperations([], step.slice().sort((a, b) => a.start - b.start).map(e => {
      const a = model.getPositionAt(e.start), b = model.getPositionAt(e.end);
      return { range: { startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column }, text: e.text, forceMoveMarkers: false };
    }), () => null);
    model.pushStackElement();
  } finally { dz.own = false; }
  const text = model.getValue(), same = text === tx.text;
  const doc = same ? tx.doc : dzParse(text);
  let node; if (select === null) node = null; else if (select) node = same ? (select.node ? select.node() : select) : undefined;
  else if (select === undefined && tx.selMark) node = same ? tx.selMark.node() : undefined;
  dzSync(text, { doc, selNode: node, reveal });
  return true;
}
/** Правка: fn(tx) возвращает закладку нового выбранного элемента, null — снять выбор, false — отменить */
function dzEdit(fn, opts = {}) {
  dzFlush();
  const tx = dzTx(dz.text); tx._doc = dz.doc;
  const cur = dzSelNode(); if (cur) tx.selMark = tx.keep(cur);
  let r;
  try { r = fn(tx, cur); } catch (e) { console.warn(e); toast('Не получилось: ' + e.message, 'error'); return false; }
  if (r === false) return false;
  return dzCommit(tx, Object.assign({ select: r && r.node ? r : r === null ? null : undefined }, opts));
}
/** Дописать накопленные изменения стиля (ползунки, поля) */
function dzFlush() {
  clearTimeout(dz.timer);
  const p = dz.pending; if (!p) return; dz.pending = null;
  const node = dzNode(p.id); if (!node || p.ver !== dz.ver) return;
  const tx = dzTx(dz.text); tx._doc = dz.doc; tx.selMark = tx.keep(node);
  dzStyle(tx, tx.selMark, p.props, p);
  dzCommit(tx);
}
/** Закончить правку текста на холсте и записать всё отложенное */
function dzSettle() {
  dzFlush();
  if (!dz.editing || !dz.ready) return Promise.resolve();
  return new Promise(res => { const n = uid(); dz.waits.set(n, res); dzPost('finish', { n }); setTimeout(() => { if (dz.waits.delete(n)) res(); }, 400); });
}
/** Для какой ширины пишем стили: на компьютере выбор ширины — это и есть область правки, на телефоне по умолчанию правим везде */
const dzOnly = () => dz.only != null ? dz.only : !dz.phone;
const dzDevice = () => dz.device === 'desktop' || !dzOnly() ? null : dz.device;
/** Показать стиль сразу на холсте, в текст записать чуть позже (или сразу, если now) */
function dzSetStyle(props, { now = false } = {}) {
  props = Object.fromEntries(Object.entries(props).filter(([k, v]) => k && v !== undefined));
  const node = dzSelNode(); if (!node) return;
  const same = dz.pending && dz.pending.id === node.id && dz.pending.ver === dz.ver && dz.pending.scope === dz.scope && dz.pending.state === dz.state && dz.pending.device === dzDevice();
  if (dz.pending && !same) dzFlush();
  dz.pending = { id: dzSelNode().id, ver: dz.ver, props: Object.assign({}, same ? dz.pending.props : null, props), scope: dz.scope, device: dzDevice(), state: dz.state };
  const sel = dz.scope === 'el' ? `[data-dz="${dz.pending.id}"][data-dz="${dz.pending.id}"]` : '.' + CSS.escape(dz.scope);
  dzPost('live', { css: `${sel}{${Object.entries(dz.pending.props).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}:${v}!important`).join(';')}}` });
  clearTimeout(dz.timer);
  if (now) dzFlush(); else dz.timer = setTimeout(dzFlush, 350);
}

/* ---------- Действия над элементами ---------- */
const dzRefuse = () => { toast('Здесь в разметке ошибка (незакрытый или лишний тег). Чтобы не испортить код, этот элемент меняется только в режиме «Код»', 'warn', 5000); return false; };
const dzRootish = n => !n || n.tag === 'body' || n.tag === 'html';
const dzSiblings = n => dzKids(n.parent).filter(k => !DZ_HEAD.has(k.tag));
function dzDelete() {
  dzEdit((tx, n) => {
    if (dzRootish(n)) return false; if (n.unsure) return dzRefuse();
    const sib = dzSiblings(n), i = sib.indexOf(n), next = sib[i + 1] || sib[i - 1] || (n.parent.id >= 0 ? n.parent : null), m = next ? tx.keep(next) : null;
    dzRemove(tx, n); return m;
  });
}
function dzDup() { dzEdit((tx, n) => { if (dzRootish(n)) return false; if (n.unsure) return dzRefuse(); return dzDuplicate(tx, n); }, { reveal: true }); }
function dzShift(d) {
  dzEdit((tx, n) => {
    if (dzRootish(n)) return false; if (n.unsure) return dzRefuse();
    const sib = dzSiblings(n), i = sib.indexOf(n), to = sib[i + d];
    if (to) { if (to.unsure) return dzRefuse(); return dzMove(tx, n, to, d < 0 ? 'before' : 'after'); }
    // дальше некуда — выходим из контейнера наружу
    const p = n.parent; if (dzRootish(p) || p.id < 0 || p.unsure || !dzFits(p.parent, n.tag, dzTags(n))) return false;
    return dzMove(tx, n, p, d < 0 ? 'before' : 'after');
  }, { reveal: true });
}
function dzMoveTo(id, refId, where) {
  dzEdit(tx => {
    const n = dzNode(id), ref = refId < 0 ? dzBody(dz.doc) : dzNode(refId); if (!n || !ref) return false;
    if (n.unsure || ref.unsure && where !== 'into') return dzRefuse();
    const host = where === 'into' || where === 'first' ? ref : ref.parent;
    if (!dzFits(host, n.tag, dzTags(n))) { toast(`«${dzName(n.tag, dzAttr(n, 'class'))}» нельзя положить в «${dzName(host.tag, dzAttr(host, 'class'))}»`, 'info'); return false; }
    return dzMove(tx, n, ref, where) || false;
  });
}
function dzCopy(id) { const n = dzNode(id == null ? dz.sel : id); if (dzRootish(n)) return null; dz.clip = dzOuterFull(dz.doc, n); return dz.clip; }
const dzIsMarkup = t => /^\s*<[a-z][\w-]*[\s>/]/i.test(t);
/** Куда вставлять новый блок: рядом с выбранным или внутрь пустого контейнера */
function dzPlace(tag, tags, { section = false } = {}) {
  let n = dzSelNode(); const body = dzBody(dz.doc), root = body.id >= 0 ? body : null;
  if (dzRootish(n)) return { ref: root, where: 'into' };
  if (section) { // секцию — на уровень секций, а не внутрь карточки
    while (n.parent && n.parent.id >= 0 && !/^(body|main)$/.test(n.parent.tag) && !dzKids(n.parent).some(k => k !== n && /^(section|header|footer|main)$/.test(k.tag))) n = n.parent;
    return n.unsure ? { ref: root, where: 'into' } : { ref: n, where: n.tag === 'footer' ? 'before' : 'after' };
  }
  if (!n.void && !n.unsure && !dzKids(n).length && !dzTextOf(dz.doc, n).trim() && dzFits(n, tag, tags) && !/^(p|h[1-6]|span)$/.test(n.tag)) return { ref: n, where: 'into' };
  while (n && n.id >= 0) { if (!n.unsure && n.parent && dzFits(n.parent, tag, tags) && n.tag !== 'body') return { ref: n, where: 'after' }; n = n.parent; }
  return { ref: root, where: 'into' };
}
/** Вставить разметку. Без места — рядом с выбранным */
function designInsert(html, { spot = null, section = false, kit = true } = {}) {
  const frag = dzParse(dzIcons(html).trim()), first = frag.els[0]; if (!first) return;
  const tags = frag.els.map(n => n.tag); let ok = false;
  dzEdit(tx => {
    let place = spot ? { ref: spot.ref < 0 ? null : dzNode(spot.ref), where: spot.where } : dzPlace(first.tag, tags, { section });
    if (place.ref) {
      const hostN = /into|first/.test(place.where) ? place.ref : place.ref.parent;
      if (place.ref.unsure && !/into|first/.test(place.where)) return dzRefuse();
      if (!dzFits(hostN, first.tag, tags)) { toast(`Сюда нельзя вставить «${dzName(first.tag, dzAttr(first, 'class'))}»`, 'info'); return false; }
    }
    ok = true;
    if (kit) return dzInsertBlock(tx, place.ref, place.where, html);
    const clean = dzFreshIds(html.trim(), tx.text);
    return dzInsert(tx, place.ref || dzBody(tx.doc), place.where, clean);
  }, { reveal: true });
  return ok;
}
function dzPaste(d) {
  if (d && d.image) { dzImageInsert(d.image, d.name); return; }
  const text = d && d.text != null && d.text.trim() ? d.text : dz.clip || '';
  if (!text.trim()) return;
  if (dzIsMarkup(text)) designInsert(text, { kit: false });
  else designInsert(text.trim().split(/\r?\n\s*\r?\n/).map(p => `<p>${dzEscText(p.trim()).replace(/\r?\n/g, '<br>')}</p>`).slice(0, 1).join(''), { kit: false });
}
function dzUndo(redo) {
  dzFlush();
  const m = dz.tab.model; if (redo ? m.canRedo && !m.canRedo() : m.canUndo && !m.canUndo()) { setStatusFlash(redo ? 'Повторять нечего' : 'Отменять нечего', 'info'); return; }
  if (m.undo) redo ? m.redo() : m.undo(); else editor.trigger('designer', redo ? 'redo' : 'undo', null);
}
function designSelect(id, { reveal = false, focus = false } = {}) {
  dzFlush();
  dz.sel = dzNode(id) ? id : -1; dz.info = null;
  dzPost('select', { id: dz.sel, reveal }); if (focus) dzPost('focus');
  dzSendSrc(); designRender();
}

/* ---------- Сообщения холста ---------- */
/** Текст дописали на холсте, а вкладку уже сменили: правка всё равно должна попасть в свой файл */
function dzLateText(d) {
  const src = dz.docs.get(d.ver), tab = src && src.tab; if (!tab || tab === dz.tab && tab === state.active) return false;
  const m = tab.model, old = src.nodes[d.id]; if (!m || m.isDisposed && m.isDisposed()) return true;
  if (!old || m.getValue() !== src.text) { toast('Текст на странице изменился снаружи — правка не записана', 'warn'); return true; }
  const a = m.getPositionAt(old.openEnd), b = m.getPositionAt(old.closeStart);
  m.pushStackElement(); m.pushEditOperations([], [{ range: { startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column }, text: dzMergeInner(src, old, d.tree) }], () => null); m.pushStackElement();
  if (tab === dz.tab) dzSync(m.getValue()); return true;
}
/** Номер узла из сообщения (возможно, от прошлой версии) в текущем разборе */
function dzFromVer(id, ver) {
  if (id < 0) return id; if (ver === dz.ver) return id;
  const old = dz.docs.get(ver), n = old && old.tab === dz.tab && old.nodes[id]; const now = n && dzRemap(old, n, dz.doc);
  return now ? now.id : null;
}
function dzOnMessage(e) {
  const d = e.data;
  if (!d || typeof d !== 'object' || !dz.frame || e.source !== dz.frame.contentWindow || d.__codepad !== dz.token) return;
  if (d.type === 'ready') { dz.ready = true; dz.fresh = true; dzPost('zoom', { z: dz.zoom }); if (dz.live) dzPost('clean', { on: true }); if (dz.doc) dzPush(); return; }
  if (d.type === 'text' && dzLateText(d)) return;
  if (!dz.tab || dz.tab !== state.active || !dz.doc) return;
  const at = () => { const r = dz.frame.getBoundingClientRect(); return { x: r.left + (d.x || 0) * dz.zoom, y: r.top + (d.y || 0) * dz.zoom }; };
  switch (d.type) {
    case 'down': closeMenus(); dzClosePops(); if (dz.narrow && dz.panel) designPanel(null); break;
    case 'sel': {
      const id = dzFromVer(d.id, d.ver); if (id == null) return;
      const changed = id !== dz.sel;
      if (changed && d.ver !== dz.ver) { designSelect(id); return; }
      if (changed) { dzFlush(); if (d.ver !== dz.ver) { designSelect(dzFromVer(d.id, d.ver)); return; } dz.sel = id; dzSendSrc(); }
      dz.info = id >= 0 ? d : null; designRender(changed ? undefined : 'info'); break;
    }
    case 'text': {
      const id = dzFromVer(d.id, d.ver), src = dz.docs.get(d.ver), old = src && src.nodes[d.id];
      if (id == null || !old) { toast('Текст на странице изменился снаружи — правка не записана', 'warn'); return; }
      dzFlush();
      const inner = dzMergeInner(src, old, d.tree), node = dzNode(id);
      const tx = dzTx(dz.text); tx._doc = dz.doc; tx.selMark = tx.keep(node);
      tx.apply([{ start: node.openEnd, end: node.closeStart, text: inner }]);
      if (!dzCommit(tx)) dzPush(); break;
    }
    case 'editing': dz.editing = d.on; $('#designer').classList.toggle('dz-typing', d.on); break;
    case 'finished': { const w = dz.waits.get(d.n); dz.waits.delete(d.n); if (w) w(); break; }
    case 'move': { const a = dzFromVer(d.id, d.ver), b = dzFromVer(d.ref, d.ver); if (a != null && b != null) dzMoveTo(a, b, d.where); break; }
    case 'dropped': { const w = dz.drag; dz.drag = null; if (w && w.done) { const ref = d.spot ? dzFromVer(d.spot.ref, d.ver) : null; w.done(d.spot && ref != null ? { ref, where: d.spot.where } : null); } break; }
    case 'style': {
      const id = dzFromVer(d.id, d.ver); if (id == null) return; if (id !== dz.sel) dz.sel = id;
      const p = d.props, cur = dzSelNode(), here = dzStyleHere(dz.doc, cur, { scope: dz.scope, device: dzDevice(), state: '' });
      // короткая запись padding остаётся короткой, если менялись все стороны
      if (here.padding && Object.keys(p).some(k => k.startsWith('padding-'))) { const b = dzBox(here.padding); for (const k in p) { const s = k.slice(8); if (b[s] != null) b[s] = p[k]; } p.padding = dzBoxText(b); for (const s of ['top', 'right', 'bottom', 'left']) delete p['padding-' + s]; }
      const st = dz.state; dz.state = ''; dzSetStyle(p, { now: true }); dz.state = st; break;
    }
    case 'act': designAct(d.act, Object.assign({}, d, at())); break;
    case 'ctx': dzContextMenu(at()); break;
    case 'key': dzKey(d.combo); break;
    case 'copy': dzCopy(dzFromVer(d.id, dz.ver)); setStatusFlash('Элемент скопирован', 'ok'); break;
    case 'cut': dzCopy(); dzDelete(); break;
    case 'paste': dzPaste(d); break;
    case 'link': dzLinkDialog(d.href, d.self); break;
    case 'zoom': dzSetZoom(clamp(dz.zoom * (d.d > 0 ? 1.1 : 1 / 1.1), .15, 3)); break;
    case 'scroll': dz.scroll[dz.tab.id] = [d.x, d.y]; break;
  }
}
/** Отступы «сверху справа снизу слева» → объект и обратно */
function dzBox(v) { const p = String(v || '0').match(/(?:[^\s(]+\([^)]*\)|\S+)/g) || ['0']; return { top: p[0], right: p[1] || p[0], bottom: p[2] || p[0], left: p[3] || p[1] || p[0] }; }
function dzBoxText(b) { return b.top === b.bottom && b.left === b.right ? (b.top === b.left ? b.top : `${b.top} ${b.left}`) : b.left === b.right ? `${b.top} ${b.left} ${b.bottom}` : `${b.top} ${b.right} ${b.bottom} ${b.left}`; }
async function dzLinkDialog(href, self) {
  if (self) { dzPost('link', {}); designAct('content'); return; }
  const v = await dzLinkPrompt(href);
  dzPost('link', { href: v });
}
/** null — отмена, '' — убрать ссылку */
async function dzLinkPrompt(href) {
  const r = await promptDialog('Ссылка', 'Адрес', href || 'https://', { okLabel: 'Готово', validate: v => /^\s*javascript:/i.test(v) ? 'Такой адрес не поддерживается' : null, hint: 'Страница, https://…, #раздел, tel:+996… или mailto:…' });
  return r == null ? null : r.trim() === 'https://' ? '' : r.trim();
}

/* ---------- Масштаб и ширина ---------- */
function dzFit() {
  const stage = $('#dzStage'); if (!stage || !dz.frame) return;
  const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return;
  const dev = DZ_DEVICES.find(d => d.id === dz.device) || DZ_DEVICES[0], pad = dz.phone ? 0 : dz.device === 'desktop' ? 0 : 20;
  let w = dev.width; if (dz.device === 'desktop' && W > w) w = W; if (dz.phone && dz.device === 'phone') w = W;
  const fit = Math.min(1, (W - pad * 2) / w), z = dz.userZoom || fit;
  dz.zoom = z;
  const h = Math.max(200, (H - pad * 2) / z), s = dz.frame.style;
  s.width = w + 'px'; s.height = h + 'px'; s.transform = `scale(${z})`;
  s.left = Math.max(pad, (W - w * z) / 2) + 'px'; s.top = pad + 'px';
  const sp = $('#dzStageSize'); sp.style.width = Math.max(1, w * z + pad) + 'px';
  dz.frame.classList.toggle('dz-dev', pad > 0); const lv = $('#dzLive'); if (lv) lv.style.cssText = s.cssText;
  dzPost('zoom', { z });
  const lb = $('#dzZoom span'); if (lb) lb.textContent = Math.round(z * 100) + ' %';
}
function dzSetZoom(z) { dz.userZoom = z; dzFit(); }
function designDevice(id) {
  dzFlush(); dz.device = id; dz.only = null; dz.userZoom = 0; if (!dz.phone) LS.set('dzDevice', id); dz.state = '';
  dzFit(); designRender('all');
  if (dz.live) dzLiveBuild();
}

/* ---------- «Проверить в действии» ---------- */
async function designLive(on = !dz.live) {
  await dzSettle();
  dz.live = on; $('#designer').classList.toggle('dz-live', on); designRender('all');
  if (on) dzLiveBuild(); else { const f = $('#dzLive'); if (f) f.remove(); }
}
async function dzLiveBuild() {
  const old = $('#dzLive'); if (old) old.remove();
  const token = uid(), r = await buildWebPage(dz.text, dz.tab.path || '', dzIo(), { bridge: previewBridge(token, dz.scroll[dz.tab.id]) });
  if (!dz.live) return;
  const f = el('iframe', { id: 'dzLive', class: 'dz-frame', sandbox: 'allow-scripts allow-modals allow-forms allow-popups', title: 'Страница в действии' });
  f._token = token; f.srcdoc = r.html; f.style.cssText = dz.frame.style.cssText; $('#dzStage').append(f);
}
/** Сообщения живой страницы: запросы файлов, ссылки, ошибки */
async function dzOnLiveMessage(e) {
  const f = $('#dzLive'), d = e.data; if (!f || !d || e.source !== f.contentWindow || d.__codepad !== f._token) return;
  if (d.type === 'error') setStatusFlash('Ошибка JavaScript: ' + String((d.args || [])[0] || '').slice(0, 120), 'warn');
  else if (d.type === 'nav') toast('Ссылка ведёт на ' + String(d.href).slice(0, 100), 'info');
  else if (d.type === 'fetch') {
    const p = resolveUrl(dz.tab.path || '', String(d.url)), io = dzIo(), b = await io.readBytes(p);
    f.contentWindow.postMessage({ __codepad: f._token, type: 'fetchResult', id: d.id, ok: !!b, body: b || null, url: p, mime: mimeOf(p) }, '*');
  }
}
