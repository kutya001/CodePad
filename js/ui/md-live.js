/* ============================================================
   «Живой» режим Markdown: документ виден оформленным, щелчок по
   блоку открывает его исходный текст для правки (как в Obsidian).
   Источник истины — модель Monaco: правка поля → строки документа →
   наименьшая замена в модели; перерисовываются только изменённые блоки.
   Правимый блок — textarea с прозрачным текстом поверх слоя подсветки
   с теми же размерами букв (автокоррекция и диктовка телефона работают).
   ============================================================ */
const ml = {
  tab: null, sub: null, lines: [], blocks: [], act: null, last: null, own: 0, ver: -1, all: false,
  kind: '', at: 0, comp: false, defer: null, pop: null, popN: 0, find: null, touch: false, drag: false, markW: new Map(),
};
const mdLiveOn = () => !!state.active && state.active.type === 'md' && state.active.viewMode === 'live' && ml.tab === state.active;
/** Поле, в котором сейчас идёт правка: textarea или null */
const mdLiveActiveField = () => mdLiveOn() && ml.act ? ml.act.ta : null;

/* ---------- Запуск, показ, скрытие ---------- */
function mdLiveInit() {
  const root = $('#mdLive');
  root.innerHTML = '';
  ml.doc = el('div', { class: 'md-body ml-doc' });
  ml.tail = el('div', { class: 'ml-tail', title: 'Щёлкните, чтобы писать дальше' });
  ml.box = el('div', { class: 'ml-scroll', tabindex: '-1' }, ml.doc, ml.tail);
  ml.bar = mlFindBar();
  root.append(ml.bar, ml.box);
  // раньше общих горячих клавиш: Ctrl+B и Ctrl+I внутри документа — жирный и курсив
  window.addEventListener('keydown', mlOnKey, true);
  let raf = 0;
  ml.box.addEventListener('scroll', () => { mlBarHide(); if (!raf) raf = requestAnimationFrame(() => { raf = 0; mlFill(); }); }, { passive: true });
  ml.box.addEventListener('pointerdown', e => { ml.touch = e.pointerType !== 'mouse'; });
  // касание другого блока: клавиатура телефона не должна закрыться и открыться снова
  ml.box.addEventListener('mousedown', e => { if (ml.all) mlAll(false); if (ml.act && !ml.act.el.contains(e.target) && (ml.touch || e.target.closest('input,button'))) e.preventDefault(); });
  ml.box.addEventListener('click', mlOnClick);
  document.addEventListener('copy', mlOnCopy);
  document.addEventListener('cut', mlOnCopy);
  document.addEventListener('selectionchange', mlOnSel);
  addEventListener('mousedown', e => { ml.drag = !!(ml.act && e.target === ml.act.ta); if (e.target.closest && e.target.closest('#work, #tabbar, #sidebar')) ml.sel = null; if (ml.pop && !ml.pop.box.contains(e.target)) mlPopClose(); if (ml.chip && !ml.chip.contains(e.target)) mlChipHide(); }, true);
  addEventListener('mouseup', () => { if (ml.drag) { ml.drag = false; mlOnSel(); } }, true);
  if (window.visualViewport) visualViewport.addEventListener('resize', debounce(() => { if (ml.act && document.activeElement === ml.act.ta) mlShowCaret(); }, 60));
  new MutationObserver(() => { if (ml.tab) mlRedraw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  mlFontCheck();
}
/** Наклон курсивом прямо в поле возможен, если шрифт интерфейса найден на компьютере: тогда ширина букв не меняется */
async function mlFontCheck() {
  try {
    if (!document.fonts || !(await document.fonts.load('16px MdLive')).length) return;
    const w = f => { const s = el('span', { text: 'Съешь ещё этих мягких булок 123', style: { position: 'absolute', visibility: 'hidden', font: '16px ' + f, whiteSpace: 'nowrap' } }); document.body.append(s); const r = s.getBoundingClientRect().width; s.remove(); return r; };
    if (Math.abs(w('MdLive, var(--font-ui)') - w('var(--font-ui)')) < 0.05) ml.doc.classList.add('ml-oblique');
  } catch { /* останется цветом */ }
}
/** Показать вкладку в #mdLive (вызывается при каждом applyViewLayout) */
function mdLiveShow(tab) {
  $('#mdLive').hidden = false;
  if (ml.tab === tab && ml.ver === tab.model.getVersionId()) { mlFill(); return; }
  mlDetach();
  ml.tab = tab; ml.last = null; ml.act = null; ml.blocks = []; ml.doc.textContent = '';
  ml.lines = tab.model.getLinesContent(); ml.ver = tab.model.getVersionId();
  ml.sub = tab.model.onDidChangeContent(mlOnModel);
  editor.updateOptions({ guides: { bracketPairs: false } }); // скрытый редактор не рисует направляющие скобок: Monaco 0.52 на этом ошибается
  if (!window.marked) { ml.doc.innerHTML = mdRender(''); return; }
  mlSync(null);
  const st = tab._mdLive; ml.box.scrollTop = 0;
  if (st) { mlScrollTo(st.line, st.dy); if (st.at && !ml.touch) mlMove(st.at, null, { quiet: true }); else ml.last = st.at; }
  mlFill();
  if (ml.lines.every(l => !l.trim())) mlMove([0, 0], null, { quiet: true });
}
function mdLiveHide() { $('#mdLive').hidden = true; mlDetach(); }
function mlDetach() {
  if (!ml.tab) return;
  editor.updateOptions({ guides: { bracketPairs: 'active' } });
  const t = ml.tab, top = mlTop();
  t._mdLive = { line: top.line, dy: top.dy, at: ml.act ? mlCaret()[0] : null };
  if (ml.act && !t.model.isDisposed()) mlMirror();
  mlPopClose(); mlBarHide(); mlChipHide(); mlFindClose(false);
  if (ml.sub && ml.sub.dispose) ml.sub.dispose();
  ml.sub = null; ml.sel = null; ml.tab = null; ml.act = null; ml.blocks = []; ml.lines = []; ml.all = false; ml.doc.classList.remove('ml-all'); ml.doc.textContent = '';
}
/** Правки модели приходят через свою подписку (mlOnModel) — она знает, какие именно строки изменились */
function mdLiveOnChange() { }
/** Верхняя видимая строка в текущем режиме просмотра (с единицы) — чтобы не терять место при переключении */
function mdTopLine(t) {
  if (t.viewMode === 'live') return ml.tab === t ? mlTop().line : 1;
  if (t.viewMode === 'preview') { const box = $('#mdPreview'); let line = 1; for (const b of $$('.md-blk', box)) { if (b.offsetTop <= box.scrollTop + 8) line = +b.dataset.line; else break; } return box.scrollTop < 4 ? 1 : line; }
  const v = editor.getVisibleRanges()[0];
  return v && editor.getScrollTop() > 1 ? v.startLineNumber : 1;
}
function mdRestoreTop(t, line) {
  if (t !== state.active || line <= 1) return;
  if (t.viewMode === 'live') { mlScrollTo(line, 0); mlFill(); }
  else if (t.viewMode === 'preview') scrollPreviewToLine(line, true);
  else editor.setScrollTop(editor.getTopForLineNumber(line));
}
function mlTop() {
  const y = ml.box.scrollTop;
  const i = mlIndexAtY(y), b = ml.blocks[i];
  return b ? { line: y < 4 ? 1 : b.s + 1, dy: y - b.el.offsetTop } : { line: 1, dy: 0 };
}
/** Блок, который виден на высоте y */
function mlIndexAtY(y) {
  let a = 0, b = ml.blocks.length - 1, r = 0;
  while (a <= b) { const m = (a + b) >> 1; if (ml.blocks[m].el.offsetTop <= y) { r = m; a = m + 1; } else b = m - 1; }
  return r;
}
function mlScrollTo(line, dy = 0) {
  const b = ml.blocks[Math.max(0, mdBlockAt(ml.blocks, line - 1))];
  if (!b) return;
  for (let k = 0; k < 3; k++) { ml.box.scrollTop = b.el.offsetTop + dy; mlFill(); }
}
/** Прокрутить к строке и подсветить её блок (оглавление, поиск по проекту, ссылки на разделы) */
function mdLiveReveal(line) {
  const b = ml.blocks[Math.max(0, mdBlockAt(ml.blocks, line - 1))];
  if (!b) return;
  mlScrollTo(line, -24);
  ml.last = [b.s, 0];
  editor.setPosition({ lineNumber: clamp(line, 1, ml.lines.length), column: 1 });
  b.el.classList.remove('ml-flash'); void b.el.offsetWidth; b.el.classList.add('ml-flash');
  setTimeout(() => b.el.classList.remove('ml-flash'), 1300);
}
/** Открыть блок со строкой line (с единицы) для правки */
function mdLiveEditLine(line) { if (!mdLiveOn()) return; mlScrollTo(line, -80); const b = ml.blocks[Math.max(0, mdBlockAt(ml.blocks, line - 1))]; if (b) mlMove(mlEdge(b, 'end')); }

/* ---------- Отрисовка блоков ---------- */
function mlSkin(b) {
  b.el.className = 'ml-blk ml-t-' + b.type + (b.tight ? ' ml-tight' : '') + (b.level ? ' ml-h' + b.level : '') + (b.callout ? ' ml-callout' : '') + (ml.act && ml.act.el === b.el ? ' ml-edit' : '');
  if (b.callout) b.el.dataset.co = MD_CALLOUTS[mdCalloutKind(b.callout)][0]; else delete b.el.dataset.co;
  b.el.style.setProperty('--lvl', b.lvl);
}
function mlEstimate(b) {
  const n = b.e - b.s;
  return { fence: n * 20 + 10, code: n * 20 + 28, table: n * 38, head: 40, blank: 27, item: 27 * Math.ceil((b.text.length + 1) / 90), front: n * 30, hr: 20 }[b.type] || 27 * Math.ceil((b.text.length + 1) / 90);
}
function mlMakeEl(b) {
  b.el = document.createElement('div');
  b.el._b = b; b.el._ok = false;
  b.el.style.minHeight = mlEstimate(b) + 'px';
  mlSkin(b);
}
const mlDedent = b => b.ind ? b.text.split('\n').map(l => mdCutIndent(l, b.ind)).join('\n') : b.text;
function mlHtml(b) {
  const src = mlDedent(b);
  const ghost = t => `<div class="ml-ghost">${escHtml(t)}</div>`;
  switch (b.type) {
    case 'blank': return '<div class="ml-empty"><br></div>';
    case 'item': {
      const it = mdParseItem(src), [first, ...rest] = src.split('\n');
      const mark = it.task != null ? `<input type="checkbox"${it.task === ' ' ? '' : ' checked'}>` : it.ordered ? it.num + it.delim : '<i class="ml-dot"></i>';
      const body = first.slice(it.content) + rest.map(l => '\n' + l.trimStart()).join('');
      return `<div class="ml-li${it.task != null && it.task !== ' ' ? ' ml-done' : ''}"><span class="ml-mark${it.ordered && it.task == null ? ' ml-num' : ''}">${mark}</span><div class="ml-li-body">${mdPieceHtml(body, true) || '<br>'}</div></div>`;
    }
    case 'front': return mdFrontHtml(src);
    case 'comment': case 'linkdef': return ghost(src);
    case 'footdef': return `<div class="ml-li ml-foot"><span class="ml-mark ml-num">${mdNoteNum(b.id)}.</span><div class="ml-li-body">${mdPieceHtml(src.replace(MD_FOOT_RE, '').replace(/\n\s+/g, '\n'), true) || '<br>'}</div></div>`;
    case 'table': return mlTableHtml(src);
    case 'html': return /^\s*<!--/.test(src) ? ghost(src) : mdPieceHtml(src);
    case 'head': return /^\s*#+\s*$/.test(src) ? `<h${b.level} class="ml-hint">Заголовок</h${b.level}>` : mdPieceHtml(src);
    default: return mdPieceHtml(src);
  }
}
function mlRender(b) {
  const n = b.el, tpl = document.createElement('template');
  tpl.innerHTML = mdClean(mlHtml(b));
  const mermaids = mdHydrate(tpl.content, { live: true });
  if (b.type === 'table') mlTableChrome(tpl.content.querySelector('.ml-tw'));
  if (b.type === 'html' && !tpl.content.textContent.trim() && !tpl.content.querySelector('img,svg,video,audio,hr,input')) { tpl.innerHTML = ''; tpl.content.append(el('div', { class: 'ml-ghost', text: b.text })); }
  n.replaceChildren(tpl.content);
  n.style.minHeight = ''; n._ok = true;
  if (n.querySelector('img[data-src]')) resolveMdImages(n, ml.tab);
  if (mermaids.length) renderMermaid(mermaids);
}
/** Дорисовать блоки, попавшие на экран (остальные — пустышки с примерной высотой) */
function mlFill() {
  const h = ml.box.clientHeight;
  if (!h || !ml.blocks.length) return;
  for (let pass = 0; pass < 5; pass++) {
    const top = ml.box.scrollTop - 500, bottom = ml.box.scrollTop + h + 700;
    let n = 0;
    for (let i = Math.max(0, mlIndexAtY(top)); i < ml.blocks.length; i++) {
      const b = ml.blocks[i];
      if (b.el._ok || ml.act && ml.act.el === b.el) { if (!(i & 7) && b.el.offsetTop > bottom) break; continue; }
      if (b.el.offsetTop > bottom) break;
      mlRender(b); n++;
    }
    if (!n) break;
  }
  if (ml.find) mlFindPaint();
}
function mlRedraw() { for (const b of ml.blocks) if (b.el._ok && b.el !== (ml.act && ml.act.el) && /mermaid/.test(b.text)) b.el._ok = false; mlFill(); }

/**
 * Привести экран к ml.lines. at — [строка, столбец] курсора (с нуля) или null; to — конец выделения.
 * Без o.move правимое поле остаётся на месте (клавиатура телефона не закрывается).
 */
function mlSync(at, to, o = {}) {
  if (ml.comp && ml.act && !o.move) { ml.defer = true; mlPaint(); return; }
  const n = ml.lines.length;
  const virt = at && at[0] >= n;
  const news = mdBlocks(ml.lines, at && !virt ? at[0] : -1);
  if (virt) news.push({ type: 'blank', s: n, e: n, ind: 0, lvl: 0, text: '', tight: false, virt: true });
  if (news.some(b => b.type === 'linkdef' || b.type === 'footdef') || ml.env) { mdSetEnv(ml.lines.join('\n')); ml.env = true; } else { mdEnv.notes.clear(); mdEnv.defs = ''; }
  for (const b of news) b.key = b.type + '|' + b.lvl + '|' + b.ind + '|' + b.text + (ml.env ? mdEnvSig(b.text) : '');
  const ti = at ? Math.max(0, mdBlockAt(news, at[0])) : -1;
  const act = ml.act, olds = ml.blocks;
  const pin = act && !o.move && ti >= 0 && (act.cell ? news[ti].type === 'table' : true) ? olds.indexOf(act.blk) : -1;
  if (act && pin < 0) mlClose();
  const take = (b, old) => { b.el = old.el; b.el._b = b; if (b.tight !== old.tight || b.type !== old.type) mlSkin(b); };
  const fresh = [];
  const seg = (O, N, after) => {
    let i = 0, a = O.length, b = N.length;
    while (i < a && i < b && O[i].key === N[i].key) { take(N[i], O[i]); i++; }
    while (a > i && b > i && O[a - 1].key === N[b - 1].key) { a--; b--; take(N[b], O[a]); }
    if (i === a && i === b) return;
    const pool = new Map();
    for (let k = i; k < a; k++) { const x = pool.get(O[k].key); if (x) x.push(O[k]); else pool.set(O[k].key, [O[k]]); }
    const ref = a < O.length ? O[a].el : after;
    for (let k = i; k < b; k++) { const x = pool.get(N[k].key); if (x && x.length) take(N[k], x.shift()); else { mlMakeEl(N[k]); fresh.push(N[k]); } }
    for (const x of pool.values()) for (const y of x) y.el.remove();
    for (let k = i; k < b; k++) ml.doc.insertBefore(N[k].el, ref);
  };
  if (pin >= 0) {
    const t = news[ti];
    t.el = act.el; t.el._b = t;
    seg(olds.slice(0, pin), news.slice(0, ti), t.el);
    seg(olds.slice(pin + 1), news.slice(ti + 1), null);
    act.blk = t; mlSkin(t);
  } else seg(olds, news, null);
  ml.blocks = news;
  if (fresh.length <= 40) for (const b of fresh) if (ti < 0 || b !== news[ti]) mlRender(b);
  if (ti >= 0) {
    if (pin >= 0) { if (act.cell) mlCellRefresh(o.keep); else mlRefresh(at, to); } else mlOpen(news[ti], at, to, o);
  }
  if (fresh.length > 40) mlFill();
  if (ml.find) mlFindSoon();
}
/** Поставить курсор в другое место документа */
function mlMove(at, to, o = {}) { mlMirror(at, to); mlSync(at, to, Object.assign({ move: true }, o)); if (!o.quiet) mlShowCaret(); }

/* ---------- Поле правки ---------- */
function mlField(b, cell) {
  const code = b.type === 'fence' || b.type === 'code' || b.type === 'front' || b.type === 'math' || b.type === 'html';
  const hl = el('div', { class: 'ml-hl', 'aria-hidden': 'true' });
  const ta = el('textarea', { class: 'ml-ta', rows: '1', 'aria-label': cell ? 'Ячейка таблицы' : 'Правка блока', spellcheck: code ? 'false' : 'true', autocapitalize: code ? 'off' : 'sentences', autocomplete: 'off', autocorrect: code ? 'off' : 'on' });
  ta.readOnly = !!ml.tab.readOnly;
  ta.addEventListener('input', mlOnInput);
  ta.addEventListener('beforeinput', mlBeforeInput);
  ta.addEventListener('compositionstart', () => { ml.comp = true; });
  ta.addEventListener('compositionend', () => { ml.comp = false; if (ml.defer && ml.act && ml.act.ta === ta) { ml.defer = null; const [a, z] = mlCaret(); mlSync(a, z); mlSuggest(); } });
  ta.addEventListener('paste', mlOnPaste);
  ta.addEventListener('blur', () => { setTimeout(() => { if (!ml.act || document.activeElement !== ml.act.ta) { mlPopClose(); mlBarHide(); } }, 150); });
  return { hl, ta, box: el('div', { class: 'ml-field' }, hl, ta) };
}
/** Текст блока для поля и то, что от строк скрыто (отступ вложенности) */
function mlFieldText(b) {
  const pre = [], out = [];
  for (let i = b.s; i < b.e; i++) { const l = ml.lines[i], c = b.ind ? mdCutIndent(l, b.ind) : l; pre.push(l.slice(0, l.length - c.length)); out.push(c); }
  return { pre: pre.length ? pre : [''], val: out.join('\n') };
}
function mlOpen(b, at, to, o = {}) {
  ml.sel = null;
  if (b.type === 'table' && !o.source) { const p = mlCellAt(b, at); if (to && to[1] > at[1] && to[0] === at[0] && !o.rc) o = Object.assign({ all: true }, o); mlCellOpen(b, p.r, p.c, o.cell ? o.cell[0] : p.off, o.cell ? o.cell[1] : p.off, o); return; }
  const f = mlField(b), v = mlFieldText(b);
  ml.act = { blk: b, el: b.el, ta: f.ta, hl: f.hl, box: f.box, pre: v.pre, val: v.val };
  b.el.replaceChildren(f.box);
  b.el.style.minHeight = ''; b.el._ok = false;
  mlSkin(b);
  f.ta.value = v.val;
  mlPaint();
  if (!o.noFocus) f.ta.focus({ preventScroll: true });
  f.ta.setSelectionRange(mlOff(at), mlOff(to || at));
}
/** Блок под полем мог смениться (новый тип, другие строки) — обновить поле, не трогая фокус */
function mlRefresh(at, to) {
  const a = ml.act, v = mlFieldText(a.blk);
  a.pre = v.pre; a.val = v.val;
  if (a.ta.value !== v.val) a.ta.value = v.val;
  const s = mlOff(at), e = mlOff(to || at);
  if (a.ta.selectionStart !== s || a.ta.selectionEnd !== e) a.ta.setSelectionRange(s, e);
  mlPaint();
}
/** Закрыть правку: блок снова показывается оформленным */
function mlClose() {
  const a = ml.act; if (!a) return;
  ml.last = mlCaret()[0]; ml.act = null; ml.comp = false; ml.defer = null;
  mlPopClose(); mlBarHide(); mlChipHide();
  mlSkin(a.blk);
  if (a.blk.virt) { a.el.remove(); ml.blocks = ml.blocks.filter(b => b !== a.blk); } else mlRender(a.blk);
}
/** Слой подсветки под полем */
function mlPaint() {
  const a = ml.act; if (!a) return;
  const v = a.ta.value, type = a.cell ? 'para' : a.blk.type;
  let html;
  if (type === 'fence' && v.length < 20000 && a.blk.lang) {
    const i = v.indexOf('\n'), j = a.blk.closed ? v.lastIndexOf('\n') : v.length, k = s => `<span class="mh-k">${escHtml(s)}</span>`;
    const src = v.slice(i + 1, j);
    let code = i > 0 && j > i ? syntaxCodeHtml(src, a.blk.lang) : '';
    if (!code && i > 0 && j > i && window.hljs && hljs.getLanguage(a.blk.lang)) { try { code = hljs.highlight(src, { language: a.blk.lang, ignoreIllegals: true }).value; } catch { } }
    if (code) html = k(v.slice(0, i)) + '\n' + code + (j < v.length ? '\n' + k(v.slice(j + 1)) : '');
  }
  a.hl.innerHTML = (html || mdHighlightHtml(type, v)) + '\u200b'; // свой текст: всё экранировано
  a.ta.placeholder = v || a.cell ? '' : ml.lines.length <= 1 ? 'Пишите здесь. «/» — вставить заголовок, список, таблицу…' : 'Текст или «/» для вставки';
  // маркер пункта висит слева — текст стоит там же, где в оформленном виде
  if (type === 'item') {
    const it = mdParseItem(v);
    if (it) { const m = v.slice(0, it.content), key = m + getComputedStyle(a.ta).fontSize; let w = ml.markW.get(key); if (w == null) { a.box.style.setProperty('--mark', '0px'); w = mlRange(0, it.content).getBoundingClientRect().width; ml.markW.set(key, w); } a.box.style.setProperty('--mark', w + 'px'); }
  } else a.box.style.removeProperty('--mark');
}
/** [строка, столбец] документа → место в поле */
function mlOff(p) {
  const a = ml.act, ls = a.val.split('\n');
  const i = clamp(p[0] - a.blk.s, 0, ls.length - 1);
  let o = 0; for (let k = 0; k < i; k++) o += ls[k].length + 1;
  return o + (p[0] < a.blk.s ? 0 : p[0] >= a.blk.s + ls.length ? ls[i].length : clamp(p[1] - (a.pre[i] || '').length, 0, ls[i].length));
}
function mlPos(off) {
  const a = ml.act;
  if (a.cell) return [a.blk.s + (a.r ? a.r + 1 : 0), 0];
  const before = a.ta.value.slice(0, off), i = before.split('\n').length - 1;
  return [a.blk.s + i, off - (before.lastIndexOf('\n') + 1) + (a.pre[Math.min(i, a.pre.length - 1)] || '').length];
}
const mlCaret = () => [mlPos(ml.act.ta.selectionStart), mlPos(ml.act.ta.selectionEnd)];

/** «Только чтение»: сообщить и ничего не менять */
function mlRo() {
  if (!ml.tab || !ml.tab.readOnly) return false;
  if (Date.now() - (ml.roAt || 0) > 2500) { ml.roAt = Date.now(); toast('Файл открыт только для чтения (Правка → Только чтение)', 'info', 2200); }
  return true;
}
/** Переключили «Только чтение»: открытое поле подчиняется сразу */
function mdLiveReadOnly() { if (ml.act) { ml.act.ta.readOnly = !!ml.tab.readOnly; mlPopClose(); } }
/** Записать новые строки в модель одной наименьшей заменой. kind: 'ins' | 'del' — печать (объединяется для отмены), 'op' — действие */
function mlPush(lines, kind) {
  if (mlRo()) return false;
  const ed = mdMinEdit(ml.lines, lines), m = ml.tab.model;
  ml.lines = lines; ml.sel = null;
  if (!ed) return false;
  const now = Date.now();
  if (kind === 'op' || kind !== ml.kind || now - ml.at > 900) m.pushStackElement();
  ml.kind = kind; ml.at = now;
  ml.own++;
  try { m.pushEditOperations([], [{ range: new monaco.Range(...ed.range), text: ed.text }], () => null); } finally { ml.own--; }
  if (kind === 'op') m.pushStackElement();
  ml.ver = m.getVersionId();
  return true;
}
/** Действие над строками документа */
function mlApply(res, o) { if (!res) return false; if (mlRo()) return true; mlPush(res.lines, 'op'); mlSync(res.at, res.to, o); mlShowCaret(); return true; }
/** Новое значение поля → документ */
function mlSetValue(v, s, e = s, kind = 'op') {
  const a = ml.act, b = a.blk;
  if (mlRo()) { if (a.ta.value !== a.val) { a.ta.value = a.val; mlPaint(); } return; }
  if (a.cell) { a.ta.value = v; a.ta.setSelectionRange(s, e); mlCellCommit(kind); return; }
  const nv = v.split('\n'), ov = a.val.split('\n');
  let p = 0, q = 0;
  while (p < nv.length && p < ov.length && nv[p] === ov[p]) p++;
  while (q < nv.length - p && q < ov.length - p && nv[nv.length - 1 - q] === ov[ov.length - 1 - q]) q++;
  const pre = nv.map((_, i) => i < p ? a.pre[i] : i >= nv.length - q ? a.pre[ov.length - (nv.length - i)] : a.pre[Math.min(i, a.pre.length - 1)] || '');
  const body = nv.map((l, i) => l ? pre[i] + l : l);
  const before = b.type === 'blank' && v.trim() && b.s > 0 && ml.lines[b.s - 1].trim() ? [''] : [];
  const after = b.type === 'blank' && v.trim() && ml.lines[b.e] !== undefined && ml.lines[b.e].trim() ? [''] : [];
  const lines = [...ml.lines.slice(0, b.s), ...before, ...body, ...after, ...ml.lines.slice(b.e)];
  const pos = off => { const t = v.slice(0, off), i = t.split('\n').length - 1; return [b.s + before.length + i, off - (t.lastIndexOf('\n') + 1) + (body[i] === '' ? 0 : pre[i].length)]; };
  mlPush(lines, kind);
  if (ml.comp) { a.val = v; a.pre = pre; if (b.virt || before.length) b.s += before.length; b.e = b.s + body.length; b.virt = false; b.text = body.join('\n'); }
  mlSync(pos(s), pos(e));
}
/** Заменить кусок поля */
function mlReplace(s, e, text, s2 = s + text.length, e2 = s2) { const v = ml.act.ta.value; mlSetValue(v.slice(0, s) + text + v.slice(e), s2, e2); }

function mlOnInput(e) {
  const a = ml.act; if (!a || e.target !== a.ta) return;
  const ta = a.ta; let v = ta.value, s = ta.selectionStart;
  if (!a.cell && !ml.comp && !v.slice(s).trim()) {
    const m = /(^|\n)(`{3}|~{3})$/.exec(v.slice(0, s)); // «```» сразу закрывается — остальной документ не превращается в код
    if (m && a.blk.type !== 'fence' && a.val.length < v.length) v = v.slice(0, s) + '\n' + m[2];
    else if (v === '$$' && a.val === '$') { v = '$$\n\n$$'; s = 3; }
  }
  mlChipHide();
  const del = v.length < a.val.length;
  mlSetValue(v, s, v === ta.value ? ta.selectionEnd : s, del ? 'del' : /\s$/.test(e.data || '') ? 'ins2' : 'ins');
  mlShowCaret();
  if (!ml.comp) mlSuggest(); else { ml.defer = true; mlSuggest(); }
}
/** Телефон может прислать Enter без keydown */
function mlBeforeInput(e) {
  if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') { if (ml.pop) { e.preventDefault(); mlPopPick(); return; } e.preventDefault(); ml.comp = false; mlEnter(false); }
  else if (e.inputType === 'historyUndo') { e.preventDefault(); mlHistory('undo'); }
  else if (e.inputType === 'historyRedo') { e.preventDefault(); mlHistory('redo'); }
}
function mlHistory(what) {
  if (mlRo()) return;
  const m = ml.tab.model;
  ml.kind = '';
  if (typeof m[what] === 'function') m[what](); else editor.trigger('codepad', what, null);
}
/** Модель изменили не мы: отмена, ИИ, команды, файл перечитан с диска */
function mlOnModel(e) {
  if (ml.own || !ml.tab) return;
  const act = ml.act, focused = act && document.activeElement === act.ta;
  let at = act ? mlCaret()[0] : null;
  const cell = act && act.cell ? [act.r, act.c] : null;
  if (cell) act.sel = [act.ta.selectionStart, act.ta.selectionEnd];
  const old = ml.lines; ml.sel = null;
  ml.lines = ml.tab.model.getLinesContent(); ml.ver = ml.tab.model.getVersionId();
  const ch = e && e.changes ? [...e.changes] : [];
  if (at && ch.length && (e.isUndoing || e.isRedoing)) {
    const c = ch[0], t = c.text.split(/\r\n|\r|\n/);
    at = [c.range.startLineNumber - 1 + t.length - 1, t.length > 1 ? t[t.length - 1].length : c.range.startColumn - 1 + t[0].length];
  } else if (at) at = mlMapAt(old, at, ch);
  else if (ml.last && !(e && e.isEolChange && !ch.length)) ml.last = mdMapCaret(old, ml.lines, ml.last);
  if (at) at = act.blk.virt ? [ml.lines.length, 0] : [clamp(at[0], 0, ml.lines.length - 1), at[1]];
  ml.comp = false;
  if (act && !at) { mlClose(); ml.last = null; mlSync(null); return; } // правимого абзаца больше нет — не писать в чужой
  if (cell && at) {
    const b = mdBlocks(ml.lines).find(x => x.type === 'table' && x.s <= at[0] && x.e > at[0]);
    if (b) { mlSync(at, null, { move: true, rc: [Math.max(0, at[0] - b.s - 1), cell[1]], cell: act.sel, noFocus: !focused }); if (focused) mlShowCaret(); return; }
  }
  mlSync(at, null, { move: true, noFocus: !focused });
  if (focused) mlShowCaret();
}
/** Место курсора после чужой правки: та же строка на новом месте; null — строка исчезла */
function mlMapAt(old, at, ch) {
  const to = mdMapCaret(old, ml.lines, at);
  if (to || ml.tab._reloading) return to;
  let [l, c] = at;
  for (const x of ch) { // изменена и сама строка (команда над текстом, ИИ)
    const r = x.range, t = x.text.split(/\r\n|\r|\n/), L = l + 1;
    if (L < r.startLineNumber) continue;
    if (L > r.endLineNumber) l += t.length - 1 - (r.endLineNumber - r.startLineNumber);
    else if (t.length - 1 !== r.endLineNumber - r.startLineNumber) return null;
  }
  return [l, c];
}
/** Курсор «Живого» режима → в Monaco: строка состояния, ИИ и команды видят то же место */
function mlMirror(at, to) {
  if (!ml.tab || editor.getModel() !== ml.tab.model) return;
  if (!at) { if (!ml.act || ml.act.blk.virt) return; [at, to] = mlCaret(); }
  const n = ml.lines.length; if (at[0] >= n) return;
  to = to || at;
  editor.setSelection(new monaco.Range(at[0] + 1, at[1] + 1, Math.min(n, to[0] + 1), to[1] + 1));
}
const mlMirrorSoon = debounce(() => mlMirror(), 60);

/* ---------- Геометрия курсора ---------- */
function mlRange(s, e) {
  const r = document.createRange(), w = document.createTreeWalker(ml.act.hl, NodeFilter.SHOW_TEXT);
  let n, p = 0, a = null;
  while ((n = w.nextNode())) {
    const len = n.data.length;
    if (!a && s < p + len) { r.setStart(n, s - p); a = n; }
    if (a && e <= p + len) { r.setEnd(n, e - p); return r; }
    p += len;
  }
  if (!a) r.selectNodeContents(ml.act.hl); else r.setEnd(ml.act.hl, ml.act.hl.childNodes.length);
  return r;
}
/** Прямоугольник курсора в поле */
function mlCaretRect(off = ml.act.ta.selectionEnd) {
  const v = ml.act.ta.value, lh = parseFloat(getComputedStyle(ml.act.ta).lineHeight) || 26;
  const prev = off > 0 && v[off - 1] !== '\n' && (off >= v.length || v[off] === '\n');
  const rs = (prev ? mlRange(off - 1, off) : mlRange(off, off + 1)).getClientRects();
  const r = prev ? rs[rs.length - 1] : rs[0];
  if (!r) { const b = ml.act.hl.getBoundingClientRect(); return { x: b.left, top: b.top, bottom: b.top + lh }; }
  return { x: prev ? r.right : r.left, top: r.top, bottom: Math.max(r.bottom, r.top + 10) };
}
/** Место в поле по точке экрана */
function mlOffAt(x, y) {
  const a = ml.act, b = a.hl.getBoundingClientRect();
  a.ta.style.pointerEvents = 'none';
  const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(clamp(x, b.left + 1, b.right - 1), clamp(y, b.top + 1, b.bottom - 1)) : null;
  a.ta.style.pointerEvents = '';
  if (!r || !a.hl.contains(r.startContainer)) return null;
  const q = document.createRange(); q.setStart(a.hl, 0); q.setEnd(r.startContainer, r.startOffset);
  return Math.min(a.ta.value.length, q.toString().length);
}
/** Прокрутить, чтобы курсор был виден (с учётом клавиатуры телефона) */
function mlShowCaret() {
  if (!ml.act || !ml.box.clientHeight) return;
  const c = mlCaretRect(), b = ml.box.getBoundingClientRect();
  const vv = window.visualViewport, bottom = Math.min(b.bottom, vv ? vv.offsetTop + vv.height : Infinity) - (ml.touch ? 56 : 28), top = b.top + (ml.act.cell ? 50 : 12);
  if (c.bottom > bottom) ml.box.scrollTop += c.bottom - bottom; else if (c.top < top) ml.box.scrollTop -= top - c.top;
}
/** Край блока: [строка, столбец] */
function mlEdge(b, where) {
  if (where === 'end') return b.virt ? [b.s, 0] : [b.e - 1, ml.lines[b.e - 1].length];
  const it = b.type === 'item' ? mdParseItem(ml.lines[b.s]) : null, h = b.type === 'head' ? MD_HEAD_RE.exec(ml.lines[b.s]) : null;
  return [b.s, it ? it.content : h ? h[0].length : b.ind || 0];
}
/** Перейти в соседний блок. x — держать горизонтальное место (стрелки вверх и вниз) */
function mlGo(d, x) {
  const i = ml.blocks.indexOf(ml.act.blk) + d, cur = ml.act.blk;
  if (i < 0) return true;
  if (i >= ml.blocks.length) { if (!ml.act.cell && ['para', 'item', 'head', 'quote', 'blank'].includes(cur.type)) return x == null; mlMove([ml.lines.length, 0]); return true; }
  const b = ml.blocks[i];
  if (b.type === 'table') { const n = mdParseTable(mlDedent(b).split('\n')); mlMove([d > 0 ? b.s : b.e - 1, 0], null, { rc: [d > 0 ? 0 : n.cells.length - 1, d > 0 || x != null ? 0 : n.align.length - 1], end: d < 0 }); return true; }
  mlMove(x == null && d > 0 ? mlEdge(b, 'start') : d > 0 ? [b.s, 0] : mlEdge(b, 'end'));
  if (x != null) { const v = ml.act.ta.value, r = mlCaretRect(d > 0 ? 0 : v.length), o = mlOffAt(x, (r.top + r.bottom) / 2); if (o != null) { ml.act.ta.setSelectionRange(o, o); mlShowCaret(); } }
  return true;
}

/* ---------- Щелчки ---------- */
/** Текст, который на экране стоит до точки (node, off) внутри root; формулы считаются своим исходником */
function mlShown(root, node, off) {
  let s = '', done = false;
  const walk = n => {
    if (done) return;
    if (n.nodeType === 3) { if (n === node) { s += n.data.slice(0, off); done = true; } else s += n.data; return; }
    if (n.nodeType !== 1 || n.classList.contains('md-copy')) return;
    if (n.classList.contains('md-math') && n.dataset.tex) { if (n.contains(node)) done = true; else s += n.dataset.tex; return; }
    const kids = n.childNodes;
    for (let i = 0; i < kids.length && !done; i++) { if (n === node && i === off) { done = true; return; } walk(kids[i]); }
    if (n === node) done = true;
  };
  walk(root);
  return s;
}
/** Точка оформленного документа → { b, at, cell } */
function mlPointPos(node, off) {
  const n = (node.nodeType === 1 ? node : node.parentElement).closest('.ml-blk');
  const b = n && n._b; if (!b) return null;
  if (b.type === 'blank') return { b, at: [b.s, 0] };
  if (b.type === 'table') {
    const td = (node.nodeType === 1 ? node : node.parentElement).closest('[data-r]');
    if (!td) return { b, at: [b.s, 0], cell: null };
    const r = +td.dataset.r, c = +td.dataset.c, txt = mdCellToText(mdParseTable(mlDedent(b).split('\n')).cells[r][c]);
    const o = mdSourceOffset('para', txt, mlShown(td, node, off));
    return { b, at: [b.s + (r ? r + 1 : 0), 0], rc: [r, c], cell: [o, o] };
  }
  if (b.type === 'front') {
    const tr = (node.nodeType === 1 ? node : node.parentElement).closest('tr'), k = tr && tr.querySelector('th').textContent;
    let l = b.s + 1; if (k) for (let i = b.s + 1; i < b.e; i++) if (ml.lines[i].trimStart().startsWith(k + ':')) { l = i; break; }
    return { b, at: [l, ml.lines[l].length] };
  }
  if (b.type === 'math' && b.e - b.s > 1) return { b, at: [b.s + 1, ml.lines[b.s + 1].length] };
  const src = mlDedent(b), root = n.querySelector('.ml-li-body') || n;
  if (!root.contains(node) && root !== n && node.compareDocumentPosition(root) & Node.DOCUMENT_POSITION_FOLLOWING) return { b, at: mlEdge(b, 'start') }; // щелчок по маркеру пункта
  let shown = mlShown(root, node, off);
  if (b.callout && !MD_CALLOUT_RE.exec(src.split('\n')[0])[3]) { const t = n.querySelector('.md-callout-title'); shown = shown.slice(t ? t.textContent.length : 0); }
  if (b.type === 'code') shown = shown.replace(/^/gm, '    ');
  const o = mdSourceOffset(b.type, src, shown), before = src.slice(0, o), i = before.split('\n').length - 1;
  const cut = b.ind ? ml.lines[b.s + i].length - mdCutIndent(ml.lines[b.s + i], b.ind).length : 0;
  return { b, at: [b.s + i, o - (before.lastIndexOf('\n') + 1) + cut] };
}
function mlFromPoint(x, y) {
  const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
  return r && ml.doc.contains(r.startContainer) ? mlPointPos(r.startContainer, r.startOffset) : null;
}
function mlOnClick(e) {
  if (!mdLiveOn() || e.button) return;
  const tg = e.target;
  if (ml.act && ml.act.box.contains(tg)) return;
  if (tg.closest('.ml-tools,.ml-add')) return;
  const cb = tg.closest('input[type=checkbox]');
  if (cb) {
    if (mlRo()) { e.preventDefault(); return; }
    const b = cb.closest('.ml-blk')._b, k = [...b.el.querySelectorAll('input[type=checkbox]')].indexOf(cb), p = mdTaskAt(ml.lines, b.s, k);
    if (p) { const ls = ml.lines.slice(), l = ls[p[0]]; ls[p[0]] = l.slice(0, p[1]) + (l[p[1]] === ' ' ? 'x' : ' ') + l.slice(p[1] + 1); mlPush(ls, 'op'); const a = ml.act; mlSync(a ? mlCaret()[0] : null, a ? mlCaret()[1] : null, { keep: true }); }
    return;
  }
  const copy = tg.closest('.md-copy'); if (copy) { mdCopyCode(copy); return; }
  if (tg.closest('.md-callout-ic') && tg.closest('summary')) return; // значок сворачивает выноску
  const a = tg.closest('a[href]');
  if (a || tg.closest('summary')) e.preventDefault();
  const link = a && (a.dataset.wiki ? { kind: 'wiki', target: a.dataset.wiki } : { kind: 'url', target: a.getAttribute('href') });
  if (link && (e.ctrlKey || e.metaKey)) { if (/^#fn/.test(link.target)) { const b = ml.blocks.find(x => x.type === 'footdef' && x.id === decodeURIComponent(link.target.replace(/^#fn-/, ''))); if (b) mdLiveReveal(b.s + 1); } else mdFollow(ml.tab, link); return; }
  // выделение мышью: внутри одного блока открывается в поле, через несколько блоков остаётся на документе
  const sel = getSelection();
  if (sel && !sel.isCollapsed && ml.doc.contains(sel.anchorNode) && ml.doc.contains(sel.focusNode)) {
    const r = sel.getRangeAt(0), p = mlPointPos(r.startContainer, r.startOffset), q = mlPointPos(r.endContainer, r.endOffset);
    if (!p || !q || p.b !== q.b || p.rc && (!q.rc || p.rc + '' !== q.rc + '')) { if (ml.act) mlClose(); return; }
    if (p.cell) mlMove(p.at, null, { rc: p.rc, cell: [p.cell[0], q.cell[1]] }); else mlMove(p.at, q.at);
    return;
  }
  const blk = tg.closest('.ml-blk');
  let p = blk ? mlFromPoint(e.clientX, e.clientY) : null;
  if (p && blk && p.b !== blk._b) p = null;
  if (!p && blk) {
    const td = tg.closest('[data-r]');
    if (td) p = mlPointPos(td, td.childNodes.length); else if (blk._b.type !== 'table') p = { b: blk._b, at: mlEdge(blk._b, tg.closest('img,.mermaid,hr') ? 'start' : 'end') };
    else p = { b: blk._b, at: [blk._b.s, 0] };
  }
  if (!p) { // поле страницы или пустота внизу
    const last = ml.blocks[ml.blocks.length - 1];
    if (!last || e.clientY > last.el.getBoundingClientRect().bottom) { if (last && last.type === 'blank') mlMove([last.s, 0]); else mlMove([ml.lines.length, 0]); return; }
    const b = ml.blocks[mlIndexAtY(e.clientY - ml.box.getBoundingClientRect().top + ml.box.scrollTop)];
    const r = b.el.getBoundingClientRect(), y = clamp(e.clientY, r.top + 4, r.bottom - 4);
    p = mlFromPoint(clamp(e.clientX, r.left + 2, r.right - 2), y); if (!p || p.b !== b) p = { b, at: mlEdge(b, 'end') };
  }
  mlMove(p.at, null, { rc: p.rc, cell: p.cell });
  if (link) mlChip(link);
}
/** Кнопка «Открыть» рядом со ссылкой, по которой щёлкнули */
function mlChip(link) {
  mlChipHide();
  if (!ml.act) return;
  const r = mlCaretRect();
  ml.chip = el('button', { class: 'ml-chip', type: 'button', title: ml.touch ? '' : 'Ctrl+щелчок по ссылке открывает сразу', html: icon('external') + '<span>Открыть</span>', onmousedown: e => e.preventDefault(), onclick: () => { mlChipHide(); mdFollow(ml.tab, link); } });
  document.body.append(ml.chip);
  mlPlace(ml.chip, r.x - 20, r.top, r.bottom, true);
}
function mlChipHide() { if (ml.chip) { ml.chip.remove(); ml.chip = null; } }
/** Поставить всплывающий элемент у строки: снизу или сверху, в пределах видимой части экрана */
function mlPlace(n, x, top, bottom, below) {
  const vv = window.visualViewport, vt = vv ? vv.offsetTop : 0, vh = vv ? vv.height : innerHeight, vw = document.documentElement.clientWidth;
  const h = n.offsetHeight, w = n.offsetWidth;
  let y = below ? bottom + 6 : top - h - 8;
  if (below && y + h > vt + vh - 6 && top - h - 6 > vt) y = top - h - 6;
  if (!below && y < vt + 4) y = bottom + 8;
  n.style.top = Math.max(vt + 4, y) + 'px'; n.style.left = clamp(x, 6, Math.max(6, vw - w - 6)) + 'px';
}

/* ---------- Клавиши ---------- */
function mlOnKey(e) {
  if (!mdLiveOn() || $('.modal-back') || openMenuEl || isDiffOpen()) return;
  const a = ml.act, field = !!a && e.target === a.ta;
  if (!field && e.target !== ml.box && e.target !== document.body) return;
  if (e.isComposing || e.keyCode === 229) return;
  const done = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  const mod = e.ctrlKey || e.metaKey, k = e.key;
  if (field && ml.pop) {
    if (k === 'ArrowDown' || k === 'ArrowUp') { done(); mlPopSel(k === 'ArrowDown' ? 1 : -1); return; }
    if ((k === 'Enter' || k === 'Tab') && !mod) { done(); mlPopPick(); return; }
    if (k === 'Escape') { done(); mlPopClose(true); return; }
  }
  if (mod && !e.altKey) {
    const c = e.code, sh = e.shiftKey;
    if (c === 'KeyF' && !sh) { done(); mlFindOpen(false); return; }
    if (c === 'KeyH' && !sh) { done(); mlFindOpen(true); return; }
    if (c === 'KeyZ' || c === 'KeyY' && !sh) { done(); mlHistory(c === 'KeyY' || sh ? 'redo' : 'undo'); return; }
    if (c === 'KeyA' && !sh) { if (!field || a.ta.selectionStart === 0 && a.ta.selectionEnd === a.ta.value.length) { done(); if (a) mlClose(); mlAll(true); } return; }
    if (field || mlDocSel()) {
      const run = sh ? { Digit7: 'mdOl', Digit8: 'mdUl', Digit9: 'mdTask', KeyX: 'mdStrike', KeyM: 'mdHighlight' }[c] : { KeyB: 'mdBold', KeyI: 'mdItalic', KeyK: 'mdLink', KeyE: 'mdCode', Digit1: 'mdH1', Digit2: 'mdH2', Digit3: 'mdH3' }[c];
      if (run && field) { done(); runCmd(run); return; }
    }
    if (field && k === 'Enter') { done(); mlCtrlEnter(); return; }
    if (k === 'Home' || k === 'End') { done(); const b = ml.blocks[k === 'Home' ? 0 : ml.blocks.length - 1]; if (b) mlMove(mlEdge(b, k === 'Home' ? 'start' : 'end')); return; }
  }
  if (!field) { mlDocKey(e, done); return; }
  if (e.altKey && !mod && (k === 'ArrowUp' || k === 'ArrowDown')) { done(); if (e.shiftKey) { if (k === 'ArrowDown') mlBlockOp('dup'); } else mlBlockOp(k === 'ArrowUp' ? 'up' : 'down'); return; }
  if (mod || e.altKey) return;
  if (k === 'Escape') { done(); if (ml.chip) { mlChipHide(); return; } mlClose(); mlSync(null); ml.box.focus({ preventScroll: true }); return; }
  if (a.cell && mlCellKey(e, done)) return;
  const ta = a.ta, v = ta.value, s = ta.selectionStart, z = ta.selectionEnd, one = s === z;
  if (k === 'Enter') { done(); mlEnter(e.shiftKey); return; }
  if (k === 'Tab') { done(); mlTab(e.shiftKey ? -1 : 1); return; }
  if (k === 'Backspace' && one && mlBackspace(s)) { done(); return; }
  if (k === 'Delete' && one && s === v.length && !a.cell) { done(); mlDelete(); return; }
  if (!e.shiftKey && !a.cell) {
    if (k === 'ArrowLeft' && one && s === 0) { done(); mlGo(-1); return; }
    if (k === 'ArrowRight' && one && s === v.length) { done(); mlGo(1); return; }
    if (k === 'ArrowUp' || k === 'ArrowDown') {
      const c = mlCaretRect(k === 'ArrowUp' ? s : z), edge = mlCaretRect(k === 'ArrowUp' ? 0 : v.length);
      if (Math.abs(c.top - edge.top) < 8 && mlGo(k === 'ArrowUp' ? -1 : 1, c.x)) done();
      return;
    }
  }
  const pair = { '*': '*', '_': '_', '`': '`', '~': '~', '=': '=', '[': ']', '(': ')', '"': '"' }[k];
  if (pair && !one && a.blk.type !== 'fence') { done(); mlReplace(s, z, k + v.slice(s, z) + pair, s + 1, z + 1); }
}
/** Enter: новый абзац, следующий пункт, строка кода */
function mlEnter(soft) {
  const a = ml.act; if (!a || mlRo()) return;
  if (a.cell) { if (soft) mlReplace(a.ta.selectionStart, a.ta.selectionEnd, '\n'); else mlCellNext('down'); return; }
  let v = a.ta.value, s = a.ta.selectionStart, z = a.ta.selectionEnd;
  if (s !== z) { mlSetValue(v.slice(0, s) + v.slice(z), s); if (!ml.act || ml.act.cell) return; return mlEnter(soft); }
  const b = ml.act.blk, [l, c] = mlCaret()[0], line = ml.lines[l] || '';
  if (b.virt) return;
  const after = () => { const next = ml.blocks[ml.blocks.indexOf(b) + 1]; if (next && next.type === 'blank') { mlMove([next.s, 0]); return true; } const ls = ml.lines.slice(); ls.splice(b.e, 0, '', '', ...(ls[b.e] !== undefined && ls[b.e].trim() ? [''] : [])); if (ls[b.e + 2] === '' && ls[b.e + 3] !== undefined && !ls[b.e + 3].trim()) ls.splice(b.e + 2, 1); return mlApply({ lines: ls, at: [b.e + 1, 0] }, { move: true }); };
  const ins = t => mlReplace(s, s, t);
  if (['fence', 'code', 'front', 'math', 'comment', 'table', 'html'].includes(b.type)) {
    if (s === v.length && !soft && (b.type === 'fence' ? b.closed && l > b.s : b.type !== 'code' && b.type !== 'table')) { after(); return; }
    ins('\n' + (l > b.s || b.type === 'code' ? /^[ \t]*/.exec(v.slice(v.lastIndexOf('\n', s - 1) + 1, s))[0] : '')); return;
  }
  if (b.type === 'item' || b.type === 'quote') {
    if (soft) { const it = b.it; ins(b.type === 'item' ? '  \n' + ' '.repeat(it.inner - it.w) : '\n> '); return; }
    let col = c;
    if (b.type === 'item' && l === b.s) col = Math.max(c, b.it.content);
    else if (b.type === 'quote') col = Math.max(c, /^ {0,3}(?:>[ \t]?)*/.exec(line)[0].length);
    const r = mdEnter(ml.lines, l, col, { own: b.type === 'item' ? b.s : l, para: true });
    if (r) { mlApply(r); return; }
  }
  if (soft && b.type !== 'head') { ins('  \n'); return; }
  if (b.type === 'blank') { const ls = ml.lines.slice(); ls.splice(l, 0, ''); mlApply({ lines: ls, at: [l + 1, 0] }); return; }
  if (b.type === 'head' && (b.setext || /^\s*#+\s*$/.test(line))) { if (b.setext) after(); else { const ls = ml.lines.slice(); ls[l] = ''; mlApply({ lines: ls, at: [l, 0] }); } return; }
  // абзац или заголовок делится на два
  const head = line.slice(0, c).replace(/[ \t]{2,}$/, ''), tail = line.slice(c).trimStart(), below = ml.lines.slice(l + 1, b.e);
  const rest = tail ? [tail, ...below] : below.length ? below : [''];
  const ls = [...ml.lines.slice(0, l), head, '', ...rest, ...(!rest[rest.length - 1].trim() && ml.lines[b.e] !== undefined && ml.lines[b.e].trim() ? [''] : []), ...ml.lines.slice(b.e)];
  mlApply({ lines: ls, at: [l + 2, 0] });
}
function mlCtrlEnter() {
  const a = ml.act, b = a.blk;
  if (b.type === 'item') { // Ctrl+Enter — отметить дело, у обычного пункта — сделать делом
    const ls = ml.lines.slice(), it = b.it, l = ls[b.s], [at, to] = mlCaret();
    ls[b.s] = it.task == null ? l.slice(0, it.content) + '[ ] ' + l.slice(it.content) : l.slice(0, it.taskAt) + (it.task === ' ' ? 'x' : ' ') + l.slice(it.taskAt + 1);
    const d = ls[b.s].length - l.length; mlApply({ lines: ls, at: [at[0], at[1] + d], to: [to[0], to[1] + d] }); return;
  }
  const ls = ml.lines.slice(), nx = ls[b.e];
  ls.splice(b.e, 0, '', '', ...(nx !== undefined && nx.trim() ? [''] : []));
  mlApply({ lines: ls, at: [b.e + 1, 0] }, { move: true });
}
function mlTab(dir) {
  const a = ml.act, b = a.blk, ta = a.ta, s = ta.selectionStart, z = ta.selectionEnd, v = ta.value;
  if (b.type === 'item') {
    const [at, to] = mlCaret(), r = mdIndentItems(ml.lines, b.s, b.s, dir);
    if (!r) return;
    const d = r.lines[b.s].length - ml.lines[b.s].length;
    mlApply({ lines: r.lines, at: [at[0], Math.max(0, at[1] + d)], to: [to[0], Math.max(0, to[1] + d)] }); return;
  }
  if (!['fence', 'code', 'front', 'html', 'math'].includes(b.type)) return;
  const unit = b.type === 'front' ? '  ' : ' '.repeat((ml.tab.model.getOptions().indentSize || 4) > 2 ? 4 : 2);
  if (s === z && dir > 0) { mlReplace(s, s, unit); return; }
  const from = v.lastIndexOf('\n', s - 1) + 1, seg = v.slice(from, z), out = seg.split('\n').map(l => dir > 0 ? unit + l : l.replace(new RegExp('^[ \\t]{1,' + unit.length + '}'), '')).join('\n');
  mlReplace(from, z, out, s === z ? Math.max(from, s + out.length - seg.length) : from, Math.max(from, z + out.length - seg.length));
}
/** Backspace в начале блока или сразу за маркером. true — обработано */
function mlBackspace(s) {
  const a = ml.act, b = a.blk;
  if (a.cell) return s === 0;
  const i = ml.blocks.indexOf(b), prev = ml.blocks[i - 1];
  const strip = line => { // пункт, заголовок, цитата → обычный абзац
    const ls = ml.lines.slice(); ls[b.s] = line;
    let l = b.s;
    if (b.e < ls.length && ls[b.e].trim() && b.type !== 'head') ls.splice(b.e, 0, '');
    if (l > 0 && ls[l - 1].trim()) { ls.splice(l, 0, ''); l++; }
    if (b.type === 'item' && ls[l + 2] && mdParseItem(ls[l + 2])) mdRenumber(ls, l + 2);
    mlApply({ lines: ls, at: [l, 0] }); return true;
  };
  const line = ml.lines[b.s] || '';
  if (b.type === 'item' && s === b.it.content - b.ind) {
    if (b.it.task != null) { const ls = ml.lines.slice(), k = b.it.taskAt - 1; ls[b.s] = line.slice(0, k) + line.slice(b.it.content); return mlApply({ lines: ls, at: [b.s, k] }); }
    if (b.lvl) { const r = mdIndentItems(ml.lines, b.s, b.s, -1); if (r) { r.at = [b.s, mdParseItem(r.lines[b.s]).content]; return mlApply(r); } }
    return strip(line.slice(b.it.content));
  }
  if (b.type === 'head' && !b.setext && s && s === MD_HEAD_RE.exec(line)[0].length) return strip(line.slice(s));
  if (b.type === 'quote' && b.e - b.s === 1 && (m => m && s && s === m[0].length)(/^ {0,3}>[ \t]?/.exec(line))) return strip(line.slice(s));
  if (s) return false;
  if (b.virt) { if (prev) mlMove(mlEdge(prev, 'end')); return true; }
  if (b.type === 'blank') {
    const ls = ml.lines.slice(), next = ml.blocks[i + 1];
    if (!prev) { if (next) { ls.splice(0, next.s); mlApply({ lines: ls, at: [0, 0] }, { move: true }); } return true; }
    if (prev.type === 'blank') ls.splice(b.s, 1); else if (next && next.type !== 'blank') ls.splice(prev.e, next.s - prev.e, ''); else ls.splice(b.s, 1);
    if (!next && prev.type !== 'blank') while (ls.length > prev.e + 1) ls.pop();
    return mlApply({ lines: ls, at: mlEdge(prev, 'end') }, { move: true });
  }
  if (!prev) return b.type === 'item' ? strip(line.slice(b.it.content)) : true;
  return mlGlue(prev, b, -1);
}
function mlDelete() {
  const b = ml.act.blk, i = ml.blocks.indexOf(b), next = ml.blocks[i + 1];
  if (!next || b.virt) return;
  if (b.type === 'blank') { const ls = ml.lines.slice(); ls.splice(b.s, next.s - b.s); mlApply({ lines: ls, at: [b.s, 0] }, { move: true }); return; }
  if (next.type === 'blank') { const ls = ml.lines.slice(), nn = ml.blocks[i + 2]; ls.splice(b.e, (nn ? nn.s : ls.length) - b.e, ...(nn ? [''] : [])); mlApply({ lines: ls, at: mlEdge(b, 'end') }); return; }
  mlGlue(b, next, 1);
}
/** Склеить два соседних блока; если нельзя (таблица, код) — перейти в соседний, черту и служебную строку удалить */
function mlGlue(a, b, dir) {
  const TEXT = ['para', 'head', 'item', 'quote', 'footdef'], other = dir < 0 ? a : b;
  if (TEXT.includes(a.type) && TEXT.includes(b.type) && !a.setext) return mlApply(mdJoin(ml.lines, a.e - 1, b.s));
  if (other.type === 'hr' || other.type === 'linkdef') {
    const ls = ml.lines.slice(), [at] = mlCaret();
    const end = ls[other.e] !== undefined && !ls[other.e].trim() ? other.e + 1 : other.e;
    ls.splice(other.s, end - other.s);
    return mlApply({ lines: ls, at: dir < 0 ? [at[0] - (end - other.s), at[1]] : at });
  }
  mlGo(dir); return true;
}
/** Переместить, удалить, повторить блок */
function mlBlockOp(op) {
  const a = ml.act; if (!a || a.blk.virt) return;
  const b = a.blk, i = ml.blocks.indexOf(b), [at] = mlCaret(), ls = ml.lines;
  const end = x => x.type === 'item' ? mdItemEnd(ls, x.s) : x.e; // пункт едет вместе с вложенными
  const e = end(b);
  if (op === 'del') { const r = ls.slice(); r.splice(b.s, e - b.s); if (b.s > 0 && b.s < r.length && !r[b.s].trim() && !r[b.s - 1].trim()) r.splice(b.s, 1); if (!r.length) r.push(''); mlApply({ lines: r, at: [Math.min(b.s, r.length - 1), 0] }, { move: true }); return; }
  if (op === 'dup') { const r = ls.slice(), gap = b.type === 'item' ? [] : ['']; r.splice(e, 0, ...gap, ...ls.slice(b.s, e)); mlApply({ lines: r, at: [at[0] + e - b.s + gap.length, at[1]] }, { move: true }); return; }
  let o; // сосед, с которым меняемся местами
  if (op === 'up') { let k = i - 1; while (k >= 0 && (ml.blocks[k].type === 'blank' || b.type === 'item' && ml.blocks[k].type === 'item' && ml.blocks[k].lvl > b.lvl)) k--; o = ml.blocks[k]; if (!o || b.type === 'item' && o.type === 'item' && o.lvl < b.lvl) return; }
  else { o = ml.blocks.find((x, k) => k > i && x.s >= e && x.type !== 'blank'); if (!o || b.type === 'item' && o.type === 'item' && o.lvl < b.lvl) return; }
  const [x, y] = op === 'up' ? [o, b] : [b, o], xe = op === 'up' ? Math.min(end(o), b.s) : e, ye = end(y);
  const r = [...ls.slice(0, x.s), ...ls.slice(y.s, ye), ...ls.slice(xe, y.s), ...ls.slice(x.s, xe), ...ls.slice(ye)];
  if (b.type === 'item') mdRenumber(r, x.s);
  mlApply({ lines: r, at: op === 'up' ? [at[0] - (b.s - x.s), at[1]] : [at[0] + (ye - y.s) + (y.s - xe), at[1]] }, { move: true });
}

/* ---------- Выделение через несколько блоков ---------- */
function mlAll(on) { ml.all = on; ml.doc.classList.toggle('ml-all', on); getSelection().removeAllRanges(); if (on) ml.box.focus({ preventScroll: true }); }
/** Выделенный мышью кусок документа: [начало, конец] или null */
/** Выделенный мышью Range оформленного документа или null. saved — помнить его, пока открыты меню или палитра */
function mlDocRange(saved) {
  const s = getSelection();
  if (s && !s.isCollapsed && s.rangeCount && ml.doc.contains(s.anchorNode) && ml.doc.contains(s.focusNode)) return s.getRangeAt(0);
  return saved && ml.sel && ml.doc.contains(ml.sel.r.startContainer) && ml.doc.contains(ml.sel.r.endContainer) ? ml.sel.r : null;
}
const mlSameRange = (a, b) => a.startContainer === b.startContainer && a.startOffset === b.startOffset && a.endContainer === b.endContainer && a.endOffset === b.endOffset;
/** Ячейки таблицы b, попавшие в выделение: { b, list: [[строка, столбец]], full } */
function mlSelCells(b, r) {
  const all = [...b.el.querySelectorAll('[data-r]')], list = all.filter(td => r.intersectsNode(td));
  const edge = (td, end) => { const t = r.cloneRange(); if (end) t.setStart(td, 0); else t.setEnd(td, td.childNodes.length); return !t.toString().trim() && td.textContent.trim(); };
  if (list.length > 1 && list[list.length - 1].contains(r.endContainer) && edge(list[list.length - 1], true)) list.pop();
  if (list.length > 1 && list[0].contains(r.startContainer) && edge(list[0], false)) list.shift();
  return { b, list: list.map(td => [+td.dataset.r, +td.dataset.c]), full: list.length === all.length };
}
/**
 * Выделение документа: [начало, конец] исходника или null. Таблица в нём — особая:
 * only — выделены только её ячейки; parts — таблицы на краях выделения (захвачены частично, если !full)
 */
function mlDocSel(saved) {
  if (ml.all) return [[0, 0], [ml.lines.length - 1, ml.lines[ml.lines.length - 1].length]];
  const r = mlDocRange(saved);
  if (!r) return null;
  if (ml.sel && ml.sel.src && mlSameRange(r, ml.sel.r)) return ml.sel.src;
  const p = mlPointPos(r.startContainer, r.startOffset), q = mlPointPos(r.endContainer, r.endOffset);
  if (!p || !q) return null;
  // блок захвачен с самого начала — вместе с маркером
  const at = p.b.type === 'table' || p.at[0] === p.b.s && p.at[1] <= mlEdge(p.b, 'start')[1] ? [p.b.s, 0] : p.at;
  const res = [at, q.b.type === 'table' || q.b.type === 'fence' && q.at[0] >= q.b.e - 1 ? mlEdge(q.b, 'end') : q.at];
  if (p.b === q.b && p.b.type === 'table') {
    res.only = mlSelCells(p.b, r);
    if (p.rc && q.rc && p.rc + '' === q.rc + '') res.only.at = [p.cell[0], q.cell[1]]; // кусок одной ячейки
  } else res.parts = [p.b, q.b].map(b => b.type === 'table' ? mlSelCells(b, r) : null);
  return res;
}
function mlSelSource(sel) {
  const [a, z] = sel;
  if (sel.only) { // ячейки — с табуляцией, как из Excel
    const t = mlTableOf(sel.only.b), rows = new Map();
    for (const [r, c] of sel.only.list) { const s = mdCellToText(t.cells[r][c]), v = sel.only.at ? s.slice(...sel.only.at) : s; rows.set(r, rows.has(r) ? rows.get(r) + '\t' + v : v); }
    return [...rows.values()].join('\n');
  }
  const ls = ml.lines.slice(a[0], z[0] + 1); ls[ls.length - 1] = ls[ls.length - 1].slice(0, z[1]); ls[0] = ls[0].slice(a[1]); return ls.join('\n');
}
const mlTableOf = b => mdParseTable(mlDedent(b).split('\n'));
function mlSelReplace(sel, text) {
  if (mlRo()) return;
  let [a, z] = sel;
  if (sel.only) { // только ячейки таблицы: очищаются выделенные, шапка и соседние строки остаются
    const { b, list, at: cut } = sel.only, t = mlTableOf(b), hit = cut ? list : list.filter(x => x[0] > 0);
    if (!hit.length) { toast('Шапка таблицы так не удаляется: щёлкните в её ячейку или используйте кнопки над таблицей', 'info', 3000); return; }
    const [r, c] = hit[0], old = mdCellToText(t.cells[r][c]), from = cut ? cut[0] : 0;
    for (const [i, k] of hit) t.cells[i][k] = '';
    t.cells[r][c] = mdTextToCell(cut ? old.slice(0, cut[0]) + text + old.slice(cut[1]) : text.trim());
    mlTableWrite(b, t, 'op');
    const n = from + (cut ? text : text.trim()).length;
    mlSync([b.s + (r ? r + 1 : 0), 0], null, { move: true, rc: [r, c], cell: [n, n] }); mlShowCaret(); return;
  }
  if (sel.parts && sel.parts.some(x => x && !x.full)) {
    // таблица захвачена краем: в ней очищаются ячейки, а текст вне её удаляется как обычно
    const ls = ml.lines.slice(), [p, q] = sel.parts;
    for (const x of [p, q]) if (x && !x.full) {
      const t = mlTableOf(x.b), pre = x.b.ind ? ls[x.b.s].slice(0, x.b.ind) : '';
      for (const [r, c] of x.list) if (r) t.cells[r][c] = '';
      ls.splice(x.b.s, x.b.e - x.b.s, ...mdTableLines(t).map(l => pre + l));
    }
    if (p && !p.full) { let k = p.b.e; while (k < z[0] && !ls[k].trim()) k++; a = [k, 0]; }
    if (q && !q.full) { let k = q.b.s - 1; while (k > a[0] && !ls[k].trim()) k--; z = [k, k < 0 ? 0 : ls[k].length]; }
    if (z[0] < a[0] || z[0] === a[0] && z[1] < a[1]) z = a; // между таблицами ничего нет
    const t = (ls[a[0]].slice(0, a[1]) + text).split('\n'), n = t.length - 1, at = [a[0] + n, t[n].length];
    t[n] += ls[z[0]].slice(z[1]);
    ls.splice(a[0], z[0] - a[0] + 1, ...t);
    mlApply({ lines: ls, at }, { move: true }); return;
  }
  const t = (ml.lines[a[0]].slice(0, a[1]) + text).split('\n'), n = t.length - 1, at = [a[0] + n, t[n].length];
  t[n] += ml.lines[z[0]].slice(z[1]);
  if (ml.all) mlAll(false);
  mlApply({ lines: [...ml.lines.slice(0, a[0]), ...t, ...ml.lines.slice(z[0] + 1)], at }, { move: true });
}
function mlOnCopy(e) {
  if (!mdLiveOn() || ml.act && document.activeElement === ml.act.ta || $('.modal-back')) return;
  const ae = document.activeElement; if (ae && /^(?:INPUT|TEXTAREA)$/.test(ae.tagName)) return;
  const s = mlDocSel(); if (!s) return;
  e.preventDefault(); e.clipboardData.setData('text/plain', mlSelSource(s));
  if (e.type === 'cut') mlSelReplace(s, '');
}
/**
 * Команда над выделенным текстом: выделение берётся из поля или с документа (скрытый Monaco о нём не знает).
 * fn(текст) → новый текст или null. word — без выделения брать слово под курсором, lines — целые строки,
 * whole — текст нужен целиком (сортировка, форматирование), по ячейкам не делится.
 * true — выполнено или отказано с сообщением; false — ничего не выделено, решать вызвавшему
 */
function mdLiveApply(fn, { word = false, lines = false, whole = false } = {}) {
  if (!mdLiveOn()) return false;
  if (mlRo()) return true;
  const run = s => { const r = fn(s); return r == null ? null : String(r).replace(/\r\n?/g, '\n'); }, a = ml.act;
  if (a) {
    const v = a.ta.value; let s = a.ta.selectionStart, e = a.ta.selectionEnd;
    if (s === e) {
      if (!word) return false;
      const w = /[\p{L}\p{N}_]/u; while (s > 0 && w.test(v[s - 1])) s--; while (e < v.length && w.test(v[e])) e++;
      if (s === e) { toast('Выделите текст или поставьте курсор на слово', 'info', 1800); return true; }
    } else if (lines) { s = v.lastIndexOf('\n', s - 1) + 1; if (v[e - 1] === '\n' && e - 1 > s) e--; const n = v.indexOf('\n', e); e = n < 0 ? v.length : n; }
    const r = run(v.slice(s, e));
    if (r === v.slice(s, e)) toast('Изменений нет', 'info', 1200); else if (r != null) mlReplace(s, e, r, s, s + r.length);
    return true;
  }
  const sel = mlDocSel(true);
  if (!sel) { if (word) toast('Выделите текст или поставьте курсор на слово', 'info', 1800); return word; }
  if (sel.only) {
    const { b, list, at } = sel.only;
    if (list.length > 1 && (lines || whole)) { toast('Выделены ячейки таблицы — эта команда работает с обычным текстом. Выделите абзацы или снимите выделение', 'info', 3500); return true; }
    const t = mlTableOf(b); let n = 0;
    for (const [r, c] of list) {
      const s = mdCellToText(t.cells[r][c]), [f, e] = at || [0, s.length]; if (f === e) continue;
      const x = run(s.slice(f, e)); if (x != null && x !== s.slice(f, e)) { t.cells[r][c] = mdTextToCell(s.slice(0, f) + x + s.slice(e)); n++; }
    }
    if (!n) { toast('Изменений нет', 'info', 1200); return true; }
    mlTableWrite(b, t, 'op'); mlSync(null);
    const nb = ml.blocks[mdBlockAt(ml.blocks, b.s)], td = ([r, c]) => nb.el.querySelector(`[data-r="${r}"][data-c="${c}"]`);
    mlSelNodes(td(list[0]), td(list[list.length - 1]), null);
    return true;
  }
  if (sel.parts && sel.parts.some(x => x && !x.full)) { toast('Выделение захватывает часть таблицы — выделите её целиком или только текст', 'info', 3500); return true; }
  let [p, q] = sel;
  if (lines) { if (q[1] === 0 && q[0] > p[0]) q = [q[0] - 1, 0]; p = [p[0], 0]; q = [q[0], ml.lines[q[0]].length]; }
  const src = mlSelSource([p, q]), r = run(src);
  if (r == null) return true;
  if (r === src) { toast('Изменений нет', 'info', 1200); return true; }
  const t = (ml.lines[p[0]].slice(0, p[1]) + r).split('\n'), n = t.length - 1, to = [p[0] + n, t[n].length], all = ml.all;
  t[n] += ml.lines[q[0]].slice(q[1]);
  mlPush([...ml.lines.slice(0, p[0]), ...t, ...ml.lines.slice(q[0] + 1)], 'op'); mlSync(null);
  // выделение остаётся: следующая команда работает с тем же куском, а не со всем файлом
  if (!all) { const x = ml.blocks[Math.max(0, mdBlockAt(ml.blocks, p[0]))], y = ml.blocks[Math.max(0, mdBlockAt(ml.blocks, to[0]))]; for (const k of [x, y]) if (k && !k.el._ok) mlRender(k); if (x) mlSelNodes(x.el, y.el, [p, to]); }
  return true;
}
/** Выделить на экране от узла a до узла b; src — точное место в исходнике */
function mlSelNodes(a, b, src) {
  const r = document.createRange(), s = getSelection();
  r.setStart(a, 0); r.setEnd(b, b.childNodes.length);
  s.removeAllRanges(); s.addRange(r);
  ml.sel = { r: r.cloneRange(), src };
}
/** Выделенный текст для команд, которые только читают (суммы, сводка); '' — ничего не выделено */
function mdLivePicked() { if (ml.act) return mdLiveSelText(); const s = mlDocSel(true); return s ? mlSelSource(s) : ''; }
/** Клавиши, когда поле не открыто */
function mlDocKey(e, done) {
  const sel = mlDocSel(), k = e.key, mod = e.ctrlKey || e.metaKey;
  if (sel) {
    if (k === 'Backspace' || k === 'Delete') { done(); mlSelReplace(sel, ''); return; }
    if (k === 'Enter' && !mod) { done(); mlSelReplace(sel, ''); return; }
    if (k === 'Escape') { mlAll(false); ml.sel = null; return; }
    if (k.length === 1 && !mod && !e.altKey) { done(); mlSelReplace(sel, k); return; }
    if (mod && e.code === 'KeyV') { // вставка вместо выделенного
      done(); navigator.clipboard.readText().then(t => mlSelReplace(sel, t.replace(/\r\n?/g, '\n'))).catch(() => toast('Браузер не дал прочитать буфер обмена: щёлкните в текст и вставьте ещё раз', 'info', 4000)); return;
    }
    return;
  }
  if (mod || e.altKey) return;
  if (k === 'Enter' || k.length === 1 && k !== ' ' && ml.last) {
    done();
    const at = ml.last && ml.last[0] < ml.lines.length ? ml.last : [Math.max(0, mlTop().line - 1), 0];
    const i = mdBlockAt(ml.blocks, at[0]), b = ml.blocks[Math.max(0, i)];
    if (b) { mlMove(at[0] < b.e ? at : mlEdge(b, 'end')); if (k.length === 1 && ml.act) { const s = ml.act.ta.selectionStart; mlReplace(s, s, k); mlSuggest(); } }
  }
}

/* ---------- Вставка ---------- */
function mlOnPaste(e) {
  const a = ml.act; if (!a) return;
  if (mlRo()) { e.preventDefault(); return; }
  const ta = a.ta, s = ta.selectionStart, z = ta.selectionEnd, plain = ['fence', 'code', 'front', 'math', 'html'].includes(a.blk.type) && !a.cell;
  const text = e.clipboardData ? e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n') : '';
  const r = plain ? null : mdReadPaste(e, ta.value.slice(s, z));
  if (r && r.images) {
    e.preventDefault(); const t = ml.tab;
    mdSaveImages(t, r.images).then(md => { if (md && ml.tab === t) { mlEnsure(); const q = ml.act.ta; mlReplace(q.selectionStart, q.selectionEnd, md); mlShowCaret(); } }).catch(err => toast('Не удалось сохранить картинку: ' + err.message, 'error'));
    return;
  }
  const ins = (r ? r.text : text).replace(/\n$/, '');
  if (!ins) return;
  e.preventDefault();
  mdLiveInsertText(a.cell ? (r && r.kind !== 'table' ? r.text : text).trim() : ins, !a.cell && !plain && (r && r.kind === 'table' || /\n/.test(ins) && mdInterrupts(ins.split('\n'), 0)));
}
/** Вставить текст в место курсора (общая панель телефона, вставка). asBlock — отдельным блоком */
function mdLiveInsertText(text, asBlock) {
  mlEnsure();
  const ta = ml.act.ta, s = ta.selectionStart, z = ta.selectionEnd;
  if (asBlock && ml.act.blk.type !== 'item') mlInsertBlock(text, text.length, text.length);
  else mlReplace(s, z, text);
  mlShowCaret(); mlSuggest();
}
/** Команда «Вставить»: вместо выделенного или в место курсора */
function mdLivePaste(text) {
  if (mlRo()) return;
  const t = text.replace(/\r\n?/g, '\n'), sel = ml.act ? null : mlDocSel(true);
  if (sel) mlSelReplace(sel, t); else mdLiveInsertText(t);
}
/** Картинка, перетащенная в точку x, y */
function mdLiveInsertAt(text, x, y) {
  const p = mlFromPoint(x, y);
  if (p && !p.rc) mlMove(mlEdge(p.b, 'end')); else if (!p) mlMove([ml.lines.length, 0]);
  mdLiveInsertText(text, true);
}
/** Сдвинуть курсор на d знаков (в том числе в соседний блок) — для панели телефона */
function mdLiveMoveCaret(d) {
  if (!mdLiveOn() || !ml.act) return;
  const ta = ml.act.ta, p = ta.selectionEnd + d;
  if ((p < 0 || p > ta.value.length) && !ml.act.cell) { mlGo(d < 0 ? -1 : 1); return; }
  const q = clamp(p, 0, ta.value.length); ta.setSelectionRange(q, q); ta.focus({ preventScroll: true }); mlShowCaret();
}
/** Открыть поле, если правка ещё не начата */
function mlEnsure() {
  if (ml.act) { ml.act.ta.focus({ preventScroll: true }); return; }
  const sel = mlDocSel(), last = ml.blocks[ml.blocks.length - 1];
  if (sel && !ml.all) { mlMove(sel[0]); return; }
  if (ml.all) mlAll(false);
  if (ml.last && ml.last[0] < ml.lines.length) { const b = ml.blocks[Math.max(0, mdBlockAt(ml.blocks, ml.last[0]))]; if (b) { mlMove(ml.last[0] < b.e ? ml.last : mlEdge(b, 'end')); return; } }
  mlMove(last && last.type === 'blank' ? [last.s, 0] : [ml.lines.length, 0]);
}
/** Вставить блок: вместо пустой строки, вместо выделенного или после текущего блока; s, e — выделение внутри text */
function mlInsertBlock(text, s, e) {
  const b = ml.act.blk, ls = ml.lines, ta = ml.act.ta;
  let head = ls.slice(0, b.e), tail = ls.slice(b.e);
  if (b.virt || b.type === 'blank') { head = ls.slice(0, b.s); }
  else if (!ml.act.cell && ta.selectionStart !== ta.selectionEnd) { const [p, q] = mlCaret(); const x = ls[p[0]].slice(0, p[1]), y = ls[q[0]].slice(q[1]); head = [...ls.slice(0, p[0]), ...(x.trim() ? [x] : [])]; tail = [...(y.trim() ? [y] : []), ...ls.slice(q[0] + 1)]; }
  const body = text.split('\n');
  if (head.length && head[head.length - 1].trim()) head = [...head, ''];
  if (tail.length && tail[0].trim()) tail = ['', ...tail];
  const pos = off => { const t = text.slice(0, off), i = t.split('\n').length - 1; return [head.length + i, off - (t.lastIndexOf('\n') + 1)]; };
  mlApply({ lines: [...head, ...body, ...tail], at: pos(s), to: pos(e) }, { move: true });
}
/** Заготовка в формате сниппетов: ${1:текст} выделяется, $0 — место курсора */
function mdLiveSnippet(body, asBlock) {
  mlEnsure();
  let text = '', stop = null;
  const re = /\\([$}\\])|\$\{(\d+):?([^}]*)\}|\$(\d)/g; let p = 0, m;
  const add = (n, t) => { const x = [n || 99, text.length, text.length + t.length]; text += t; if (!stop || x[0] < stop[0]) stop = x; };
  while ((m = re.exec(body))) { text += body.slice(p, m.index); p = re.lastIndex; if (m[1]) text += m[1]; else if (m[2]) add(+m[2], m[3]); else add(+m[4], ''); }
  text += body.slice(p);
  const lead = /^\n*/.exec(text)[0].length;
  const block = asBlock || lead > 0 || /^(?:```|> |\||\$\$\n)/.test(text);
  let [, s, e] = stop || [0, text.length, text.length];
  if (!block) { const ta = ml.act.ta, a = ta.selectionStart; mlReplace(a, ta.selectionEnd, text, a + s, a + e); mlShowCaret(); mlSuggest(); return; }
  text = text.slice(lead); s -= lead; e -= lead;
  if (!stop) { const t = text.replace(/\n+$/, ''); text = t + '\n\n'; s = e = text.length; if (/^---$/.test(t)) text = text.slice(0); } else if (stop[2] - lead < text.replace(/\n+$/, '').length || !/\n$/.test(text)) { text = text.replace(/\n+$/, m2 => stop[2] - lead > text.length - m2.length ? m2 : ''); }
  if (/^---\n[^\n]/.test(text)) { // свойства — всегда в начале документа
    if (mdFrontEnd(ml.lines)) { toast('Свойства уже есть в начале документа', 'info', 1800); return; }
    const keep = ml.lines.slice(), l = ml.act.blk; if (l.type === 'blank' && !l.virt) keep.splice(l.s, 1);
    mlApply({ lines: [...text.replace(/\n+$/, '').split('\n'), '', ...keep], at: [1, 7], to: [1, 7 + e - s] }, { move: true }); return;
  }
  mlInsertBlock(text, clamp(s, 0, text.length), clamp(e, 0, text.length));
}
const mdLiveSelText = () => ml.act ? ml.act.ta.value.slice(ml.act.ta.selectionStart, ml.act.ta.selectionEnd) : '';
/** Обернуть выделенное (или слово под курсором) знаками разметки; повторный вызов снимает */
function mdLiveWrap(left, right, placeholder) {
  mlEnsure();
  const ta = ml.act.ta, v = ta.value; let s = ta.selectionStart, e = ta.selectionEnd;
  if (['fence', 'code', 'front'].includes(ml.act.blk.type) && !ml.act.cell) { toast('Внутри кода оформление не применяется', 'info', 1600); return; }
  const caret = s === e ? s : -1;
  if (caret >= 0) { const w = /[\p{L}\p{N}_-]/u; while (s > 0 && w.test(v[s - 1])) s--; while (e < v.length && w.test(v[e])) e++; if (s === caret || e === caret && !/\S/.test(v[caret - 1] || ' ')) s = e = caret; }
  while (s < e && /\s/.test(v[s])) s++; while (e > s && /\s/.test(v[e - 1])) e--;
  const t = v.slice(s, e), n = left.length, k = right.length, run = c => { let q = 0; while (v[s - 1 - q] === c) q++; return q; };
  const single = left === '*' && run('*') === 2; // «**» вокруг — это жирный, а не курсив
  if (t.length >= n + k && t.startsWith(left) && t.endsWith(right) && !(left === '*' && /^\*\*[^*]/.test(t))) { mlReplace(s, e, t.slice(n, t.length - k), s, e - n - k); return; }
  if (t && !single && v.slice(s - n, s) === left && v.slice(e, e + k) === right) { const c = caret >= 0 ? caret - n : null; mlReplace(s - n, e + k, t, c != null ? c : s - n, c != null ? c : e - n); return; }
  const inner = t || placeholder, b = s + n;
  if (caret >= 0 && t) mlReplace(s, e, left + inner + right, caret + n, caret + n); else mlReplace(s, e, left + inner + right, b, b + inner.length);
}
/** Заголовок, список, цитата для строк с выделением */
function mdLivePrefix(kind) {
  mlEnsure();
  const a = ml.act, b = a.blk;
  if (a.cell || ['fence', 'code', 'front', 'math', 'html', 'table'].includes(b.type)) { toast('Здесь это оформление не применяется — поставьте курсор в обычный текст', 'info', 2200); return; }
  const [p, q] = mlCaret();
  if (b.virt) { const t = mdPrefixLines([''], kind)[0]; mlSetValue(t, t.length); return; }
  const ls = ml.lines.slice(), old = ls.slice(p[0], q[0] + 1), out = mdPrefixLines(old, kind);
  ls.splice(p[0], out.length, ...out);
  if (kind === 'ol' && mdParseItem(ls[p[0]])) mdRenumber(ls, p[0]);
  const fix = x => [x[0], Math.max(0, x[1] + ls[x[0]].length - ml.lines[x[0]].length)];
  mlApply({ lines: ls, at: fix(p), to: fix(q) });
}
/** Команды Monaco в «Живом» режиме. true — выполнено здесь; иначе открывается «Код», и команда выполняется там */
function mdLiveTrig(id) {
  const short = id.replace('editor.action.', '');
  switch (short) {
    case 'undo': case 'redo': mlHistory(short); return true;
    case 'actions.find': mlFindOpen(false); return true;
    case 'startFindReplaceAction': mlFindOpen(true); return true;
    case 'copyLinesDownAction': mlEnsure(); mlBlockOp('dup'); return true;
    case 'deleteLines': if (ml.act) mlBlockOp('del'); return true;
    case 'moveLinesUpAction': if (ml.act) mlBlockOp('up'); return true;
    case 'moveLinesDownAction': if (ml.act) mlBlockOp('down'); return true;
    case 'trimTrailingWhitespace': case 'indentationToSpaces': case 'indentationToTabs': { const x = editor.getAction(id); if (x) x.run(); return true; }
    case 'transformToUppercase': case 'transformToLowercase': {
      mdLiveApply(t => short.endsWith('Uppercase') ? t.toLocaleUpperCase('ru') : t.toLocaleLowerCase('ru'), { word: true }); return true;
    }
    case 'selectAll': if (ml.act) mlClose(); mlSync(null); mlAll(true); return true;
    case 'clipboardCopyAction': case 'clipboardCutAction': {
      const s = mdLivePicked(), doc = ml.act ? null : mlDocSel(true), cut = short === 'clipboardCutAction';
      if (!s) { toast('Сначала выделите текст', 'info', 1600); return true; }
      if (cut && mlRo()) return true;
      copyText(s).then(ok => {
        if (!ok) toast('Браузер не дал доступ к буферу обмена', 'warn', 2500);
        else if (cut) { if (doc) mlSelReplace(doc, ''); else if (ml.act && mdLiveSelText() === s) mlReplace(ml.act.ta.selectionStart, ml.act.ta.selectionEnd, ''); }
      });
      return true;
    }
    default: { const s = ml.act ? null : mlDocSel(true); if (s) mlMirror(s[0], s.only || s.parts && s.parts.some(x => x && !x.full) ? null : s[1]); else mlMirror(); setViewMode('editor'); return false; }
  }
}

/* ---------- Таблица: правка ячеек ---------- */
function mlTableHtml(src) {
  const t = mdParseTable(src.split('\n'));
  const cell = (tag, s, r, c) => `<${tag} data-r="${r}" data-c="${c}"${t.align[c] ? ` style="text-align:${{ l: 'left', c: 'center', r: 'right' }[t.align[c]]}"` : ''}>${mdPieceHtml(s, true) || '<br>'}</${tag}>`;
  return `<div class="ml-tw"><div class="ml-ts"><table><thead><tr>${t.cells[0].map((s, c) => cell('th', s, 0, c)).join('')}</tr></thead><tbody>${t.cells.slice(1).map((r, i) => `<tr>${r.map((s, c) => cell('td', s, i + 1, c)).join('')}</tr>`).join('')}</tbody></table></div></div>`;
}
function mlTableChrome(wrap) {
  const add = (cls, title, op) => el('button', { class: 'ml-add ' + cls, type: 'button', title, 'aria-label': title, tabindex: '-1', text: '+', onmousedown: e => e.preventDefault(), onclick: e => { const b = e.target.closest('.ml-blk')._b, t = mdParseTable(mlDedent(b).split('\n')); mlTableOp(op, b, t.cells.length - 1, t.align.length - 1); } });
  wrap.append(add('ml-add-c', 'Добавить столбец', 'colAdd'), add('ml-add-r', 'Добавить строку', 'rowAdd'));
}
/** Ячейка, в которую попадает место [строка, столбец] исходника */
function mlCellAt(b, at) {
  const line = ml.lines[at[0]] || '', r = Math.max(0, at[0] - b.s - 1), t = mdParseTable(mlDedent(b).split('\n'));
  const c = clamp((line.slice(0, at[1]).replace(/\\\|/g, '').match(/\|/g) || []).length - (/^\s*\|/.test(line) ? 1 : 0), 0, t.align.length - 1);
  return { r: at[0] === b.s ? 0 : clamp(r, 0, t.cells.length - 1), c, off: at[1] ? Infinity : 0 };
}
function mlCellOpen(b, r, c, s, e, o = {}) {
  if (o.rc) [r, c] = o.rc;
  if (ml.act) mlCellLeave(); else if (!b.el._ok) { mlRender(b); b.el.style.minHeight = ''; }
  const t = mdParseTable(mlDedent(b).split('\n'));
  r = clamp(r, 0, t.cells.length - 1); c = clamp(c, 0, t.align.length - 1);
  const td = b.el.querySelector(`[data-r="${r}"][data-c="${c}"]`), f = mlField(b, true), val = mdCellToText(t.cells[r][c]);
  const tools = $('.ml-tools', b.el);
  ml.act = { blk: b, el: b.el, ta: f.ta, hl: f.hl, box: f.box, cell: true, r, c, td, t, val, pre: [''] };
  td.replaceChildren(f.box); td.classList.add('ml-cell');
  f.ta.value = val; mlPaint(); mlSkin(b); b.el._ok = false;
  if (!tools) $('.ml-tw', b.el).append(mlTableTools());
  mlTableToolsState();
  const len = val.length, a = o.end ? len : clamp(s === Infinity ? len : s || 0, 0, len), z = o.end ? len : clamp(e === Infinity ? len : e || 0, 0, len);
  if (!o.noFocus) f.ta.focus({ preventScroll: true });
  f.ta.setSelectionRange(o.all ? 0 : a, o.all ? len : z);
  const sc = $('.ml-ts', b.el), tr = td.getBoundingClientRect(), sr = sc.getBoundingClientRect();
  if (tr.right > sr.right) sc.scrollLeft += tr.right - sr.right + 12; else if (tr.left < sr.left) sc.scrollLeft -= sr.left - tr.left + 12;
}
/** Ячейка снова оформлена (таблица остаётся открытой) */
function mlCellLeave() {
  const a = ml.act; if (!a || !a.cell) return;
  const tpl = document.createElement('template'); tpl.innerHTML = mdClean(mdPieceHtml(a.t.cells[a.r][a.c], true) || '<br>');
  mdHydrate(tpl.content, { live: true });
  a.td.replaceChildren(tpl.content); a.td.classList.remove('ml-cell');
  if (a.td.querySelector('img[data-src]')) resolveMdImages(a.td, ml.tab);
}
function mlTableWrite(b, t, kind) {
  const pre = b.ind ? ml.lines[b.s].slice(0, b.ind) : '';
  const ls = ml.lines.slice(); ls.splice(b.s, b.e - b.s, ...mdTableLines(t).map(l => pre + l));
  return mlPush(ls, kind);
}
function mlCellCommit(kind) {
  const a = ml.act;
  a.t.cells[a.r][a.c] = mdTextToCell(a.ta.value.replace(/^ +| +$/g, '')); a.val = a.ta.value;
  mlTableWrite(a.blk, a.t, kind);
  mlSync([a.blk.s + (a.r ? a.r + 1 : 0), 0], null, { keep: true });
}
function mlCellRefresh() { const a = ml.act; a.t = mdParseTable(mlDedent(a.blk).split('\n')); mlPaint(); }
function mlCellGo(r, c, o) { const b = ml.act.blk; mlCellOpen(b, r, c, 0, 0, o || { end: true }); mlShowCaret(); }
/** Tab, Enter: следующая ячейка; за краем — новая строка */
function mlCellNext(dir) {
  const a = ml.act, rows = a.t.cells.length, cols = a.t.align.length;
  if (dir === 'next') { if (a.c + 1 < cols) mlCellGo(a.r, a.c + 1, { all: true }); else if (a.r + 1 < rows) mlCellGo(a.r + 1, 0, { all: true }); else mlTableOp('rowAdd', a.blk, a.r, 0); }
  else if (dir === 'prev') { if (a.c) mlCellGo(a.r, a.c - 1, { all: true }); else if (a.r) mlCellGo(a.r - 1, cols - 1, { all: true }); }
  else if (a.r + 1 < rows) mlCellGo(a.r + 1, a.c, { all: true });
  else if (a.r && a.t.cells[a.r].every(x => !x.trim())) { // Enter в пустой последней строке — выйти из таблицы
    const b = a.blk, t = mdTableEdit(a.t, 'rowDel', a.r, a.c), pre = ml.lines.slice(0, b.s), post = ml.lines.slice(b.e);
    const ls = [...pre, ...mdTableLines(t), '', ...(post.length && !post[0].trim() ? post.slice(1) : post)], at = pre.length + t.cells.length + 1;
    if (ls[at + 1] === undefined || ls[at + 1].trim()) ls.splice(at + 1, 0, '', ...(ls[at + 1] !== undefined ? [''] : []));
    mlApply({ lines: ls, at: [at + 1, 0] }, { move: true });
  } else mlTableOp('rowAdd', a.blk, a.r, a.c);
}
function mlCellKey(e, done) {
  const a = ml.act, k = e.key, ta = a.ta, v = ta.value, s = ta.selectionStart, one = s === ta.selectionEnd, cols = a.t.align.length, rows = a.t.cells.length;
  if (k === 'Tab') { done(); mlCellNext(e.shiftKey ? 'prev' : 'next'); return true; }
  if (e.shiftKey) return false;
  if (k === 'ArrowLeft' && one && !s) { done(); if (a.c) mlCellGo(a.r, a.c - 1); else if (a.r) mlCellGo(a.r - 1, cols - 1); else mlGo(-1); return true; }
  if (k === 'ArrowRight' && one && s === v.length) { done(); if (a.c + 1 < cols) mlCellGo(a.r, a.c + 1, {}); else if (a.r + 1 < rows) mlCellGo(a.r + 1, 0, {}); else mlGo(1); return true; }
  if (k === 'ArrowUp' || k === 'ArrowDown') {
    const c = mlCaretRect(s), edge = mlCaretRect(k === 'ArrowUp' ? 0 : v.length);
    if (Math.abs(c.top - edge.top) > 8) return true;
    done(); const r = a.r + (k === 'ArrowUp' ? -1 : 1);
    if (r < 0) mlGo(-1, c.x); else if (r >= rows) mlGo(1, c.x); else mlCellGo(r, a.c);
    return true;
  }
  return false;
}
function mlTableOp(op, b, r, c, arg) {
  if (mlRo()) return;
  const t = mdTableEdit(mdParseTable(mlDedent(b).split('\n')), op, r, c, arg);
  if (!t) return;
  mlTableWrite(b, t, 'op');
  mlSync([b.s + (t.r ? t.r + 1 : 0), 0], null, { move: true, rc: [t.r, t.c], end: true }); mlShowCaret();
}
function mlTableTools() {
  const box = el('div', { class: 'ml-tools', role: 'toolbar', 'aria-label': 'Таблица' });
  const btn = (title, inner, run, id) => box.append(el('button', { type: 'button', title, 'aria-label': title, tabindex: '-1', html: inner, dataset: { id: id || '' }, onmousedown: e => e.preventDefault(), onclick: () => { if (ml.act && ml.act.cell) run(ml.act); } }));
  const op = (o, arg) => a => mlTableOp(o, a.blk, a.r, a.c, arg);
  const al = w => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="${{ l: 'M3 6h18M3 12h11M3 18h15', c: 'M3 6h18M7 12h10M5 18h14', r: 'M3 6h18M10 12h11M6 18h15' }[w]}"/></svg>`;
  btn('Строка ниже', icon('arrow-down') + '<b>+</b>', op('rowAdd')); btn('Строка выше', icon('arrow-up') + '<b>+</b>', op('rowAdd', 'before'));
  btn('Столбец справа', '→<b>+</b>', op('colAdd')); btn('Столбец слева', '←<b>+</b>', op('colAdd', 'before'));
  box.append(el('i'));
  for (const [w, l] of [['l', 'По левому краю'], ['c', 'По центру'], ['r', 'По правому краю']]) btn(l, al(w), op('align', w), w);
  box.append(el('i'));
  btn('Удалить строку', icon('x') + 'стр.', op('rowDel')); btn('Удалить столбец', icon('x') + 'стб.', op('colDel'));
  btn('Исходный текст таблицы', icon('code'), a => { const at = [a.blk.s + (a.r ? a.r + 1 : 0), 2]; mlMove(at, null, { source: true }); });
  btn('Удалить таблицу', icon('trash'), a => { const ls = ml.lines.slice(), b = a.blk; ls.splice(b.s, b.e - b.s, ''); mlApply({ lines: ls, at: [b.s, 0] }, { move: true }); });
  return box;
}
function mlTableToolsState() { const a = ml.act; for (const b of $$('.ml-tools button', a.el)) if (b.dataset.id) b.classList.toggle('on', a.t.align[a.c] === b.dataset.id); }

/* ---------- Меню «/» и подсказки ---------- */
async function mlSuggest() {
  const a = ml.act, n = ++ml.popN;
  if (!a || a.ta.selectionStart !== a.ta.selectionEnd) { mlPopClose(); return; }
  const v = a.ta.value, pos = a.ta.selectionStart, ls = v.lastIndexOf('\n', pos - 1) + 1;
  const ctx = mdSuggestAt(v.slice(ls, pos));
  const inCode = ['code', 'front', 'math', 'html', 'comment'].includes(a.blk.type) || a.blk.type === 'fence' && ls > 0;
  if (!ctx || inCode && !a.cell || ctx.kind === 'slash' && (a.cell || ls > 0) || ctx.kind === 'lang' && (a.blk.type !== 'fence' || ls > 0) || ml.popNo === ctx.kind + ls) { if (!ctx) ml.popNo = null; mlPopClose(); return; }
  const items = await mdSuggestItems(ctx, ml.tab, v.slice(pos));
  if (n !== ml.popN || ml.act !== a) return;
  if (!items.length) { mlPopClose(); return; }
  mlPopShow(items, ctx, ls + ctx.from, ls);
}
function mlPopShow(items, ctx, from, ls) {
  if (ml.pop) ml.pop.box.remove();
  const box = el('div', { class: 'ml-pop', role: 'listbox' });
  ml.pop = { box, items, i: 0, ctx, from, ls };
  items.forEach((x, i) => box.append(el('div', { class: 'ml-pop-i' + (i ? '' : ' on'), role: 'option', onmousedown: e => e.preventDefault(), onmousemove: () => { if (ml.pop && ml.pop.i !== i) mlPopSel(i - ml.pop.i, true); }, onclick: () => { ml.pop.i = i; mlPopPick(); } },
    el('span', { class: 'ml-pop-ic', html: ICONS[x.ic] ? icon(x.ic) : escHtml(x.ic || '') }), el('span', { class: 'ml-pop-l', text: x.label }), x.detail ? el('span', { class: 'ml-pop-d', text: x.detail }) : null)));
  document.body.append(box);
  const r = mlCaretRect(from);
  mlPlace(box, r.x - 8, r.top, r.bottom, true);
}
function mlPopSel(d, mouse) {
  const p = ml.pop, k = p.box.children; k[p.i].classList.remove('on');
  p.i = (p.i + d + p.items.length) % p.items.length; k[p.i].classList.add('on');
  if (!mouse) k[p.i].scrollIntoView({ block: 'nearest' });
}
function mlPopPick() {
  const p = ml.pop, a = ml.act; if (!p || !a) return;
  const x = p.items[p.i], pos = a.ta.selectionStart; mlPopClose();
  if (x.insert != null) { mlReplace(p.from, pos, x.insert); if (p.ctx.kind === 'callout') return; mlShowCaret(); return; }
  // меню «/»: сначала убрать набранное, потом вставить заготовку
  const v = a.ta.value, inline = /^(?:\[|!\[|\d)/.test(x.body);
  mlSetValue(v.slice(0, p.from) + v.slice(pos), p.from);
  const line = /^(?:#+|-|\d+\.|- \[ \]) \$0$/.test(x.body);
  if (line && ml.act.ta.value) mdLivePrefix(x.body.startsWith('#') ? 'h' + (x.body.length - 3) : x.body.startsWith('- [') ? 'task' : x.body.startsWith('-') ? 'ul' : 'ol');
  else if (line && ['blank'].includes(ml.act.blk.type)) { const t = x.body.slice(0, -2); mlReplace(0, 0, t); mlShowCaret(); }
  else mdLiveSnippet(x.body, !inline);
}
function mlPopClose(user) { if (user && ml.pop) ml.popNo = ml.pop.ctx.kind + ml.pop.ls; if (ml.pop) { ml.pop.box.remove(); ml.pop = null; } ml.popN++; }

/* ---------- Панель над выделенным текстом ---------- */
const mlBarSoon = debounce(() => mlBarShow(), 140);
function mlOnSel() {
  if (mdLiveOn() && !ml.act) { const r = mlDocRange(); if (r && !(ml.sel && mlSameRange(r, ml.sel.r))) ml.sel = { r: r.cloneRange() }; }
  if (!mdLiveOn() || !ml.act || document.activeElement !== ml.act.ta) return;
  mlMirrorSoon();
  if (ml.act.ta.selectionStart === ml.act.ta.selectionEnd) mlBarHide(); else if (!ml.drag) mlBarSoon();
}
function mlBarShow() {
  const a = ml.act;
  if (!a || !mdLiveOn() || document.activeElement !== a.ta || a.ta.selectionStart === a.ta.selectionEnd || ['fence', 'code', 'front', 'math'].includes(a.blk.type) && !a.cell) { mlBarHide(); return; }
  if (!ml.fmt) {
    ml.fmt = el('div', { class: 'ml-fmt', role: 'toolbar', 'aria-label': 'Оформление' });
    for (const [id, ic, title] of [['mdBold', 'bold', 'Жирный (Ctrl+B)'], ['mdItalic', 'italic', 'Курсив (Ctrl+I)'], ['mdStrike', 'strike', 'Зачёркнутый'], ['mdHighlight', '', 'Маркер (==текст==)'], ['mdCode', 'code', 'Код (Ctrl+E)'], ['mdLink', 'link', 'Ссылка (Ctrl+K)'], null, ['mdH1', 'H1', 'Заголовок 1 (Ctrl+1)'], ['mdH2', 'H2', 'Заголовок 2 (Ctrl+2)'], ['mdUl', 'list', 'Список'], ['mdTask', 'check-square', 'Чек-лист'], ['mdQuote', 'quote', 'Цитата']].map(x => x || [])) {
      ml.fmt.append(id ? el('button', { type: 'button', title: kbd(title), 'aria-label': title, tabindex: '-1', dataset: { id }, html: ICONS[ic] ? icon(ic) : ic ? `<b>${ic}</b>` : '<mark>A</mark>', onmousedown: e => e.preventDefault(), onclick: () => runCmd(id) }) : el('i'));
    }
  }
  const sep = $('i', ml.fmt); if (sep) sep.hidden = !!a.cell;
  for (const b of $$('button', ml.fmt)) b.hidden = !!a.cell && /^md(?:H\d|Ul|Task|Quote)$/.test(b.dataset.id);
  if (!ml.fmt.isConnected) document.body.append(ml.fmt);
  const s = mlCaretRect(a.ta.selectionStart), e = mlCaretRect(a.ta.selectionEnd);
  // на телефоне сверху системное меню «Копировать», поэтому панель снизу
  mlPlace(ml.fmt, (Math.abs(s.top - e.top) < 8 ? (s.x + e.x) / 2 : s.x + 60) - ml.fmt.offsetWidth / 2, s.top, e.bottom + (ml.touch ? 24 : 0), ml.touch);
}
function mlBarHide() { if (mlBarSoon.cancel) mlBarSoon.cancel(); if (ml.fmt && ml.fmt.isConnected) ml.fmt.remove(); }

/* ---------- Поиск и замена ---------- */
function mlFindBar() {
  const input = (id, ph) => el('input', { class: 'cp-input', id, type: 'text', placeholder: ph, spellcheck: 'false', autocomplete: 'off' });
  const btn = (ic, title, run) => el('button', { class: 'icon-btn', type: 'button', title, 'aria-label': title, html: icon(ic), onclick: run });
  const q = input('mlFindQ', 'Найти в документе'), r = input('mlFindR', 'Заменить на');
  const cs = el('button', { class: 'cp-toggle', type: 'button', title: 'Учитывать регистр', text: 'Aa', onclick: () => { cs.classList.toggle('on'); mlFindRun(); } });
  const bar = el('div', { class: 'ml-find', hidden: true },
    el('div', { class: 'ml-find-row' }, q, cs, el('span', { class: 'ml-find-n' }), btn('arrow-up', 'Предыдущее (Shift+Enter)', () => mlFindStep(-1)), btn('arrow-down', 'Следующее (Enter)', () => mlFindStep(1)), btn('replace', 'Замена (Ctrl+H)', () => { rep.hidden = !rep.hidden; if (!rep.hidden) r.focus(); }), btn('x', 'Закрыть (Esc)', () => mlFindClose(true))));
  const rep = el('div', { class: 'ml-find-row ml-find-rep', hidden: true }, r, el('button', { class: 'btn btn-sm', type: 'button', text: 'Заменить', onclick: () => mlFindReplace(false) }), el('button', { class: 'btn btn-sm', type: 'button', text: 'Все', onclick: () => mlFindReplace(true) }));
  bar.append(rep);
  q.addEventListener('input', () => mlFindRun());
  const key = e => {
    if (e.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); mlFindClose(true); }
    else if (e.key === 'Enter') { e.preventDefault(); if (e.target === r) mlFindReplace(false); else mlFindStep(e.shiftKey ? -1 : 1); }
    else if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyH' || e.code === 'KeyF')) { e.preventDefault(); e.stopPropagation(); if (e.code === 'KeyH') { rep.hidden = false; r.focus(); } else q.select(); }
  };
  q.addEventListener('keydown', key); r.addEventListener('keydown', key);
  Object.assign(ml, { fq: q, fr: r, fcs: cs, frep: rep });
  return bar;
}
function mlFindOpen(rep) {
  const t = mdLiveSelText();
  ml.find = ml.find || { hits: [], i: -1 };
  ml.find.from = ml.act ? mlCaret()[0] : [mlTop().line - 1, 0];
  if (ml.act) { mlClose(); mlSync(null); }
  ml.bar.hidden = false; ml.frep.hidden = !rep;
  if (t && !t.includes('\n')) ml.fq.value = t;
  ml.fq.focus(); ml.fq.select();
  mlFindRun();
}
function mlFindClose(focus) {
  if (!ml.find) return;
  const h = ml.find.hits[ml.find.i];
  ml.find = null; ml.bar.hidden = true;
  if (window.CSS && CSS.highlights) { CSS.highlights.delete('ml-find'); CSS.highlights.delete('ml-find-cur'); }
  if (focus && h) { const b = ml.blocks[mdBlockAt(ml.blocks, h.l)]; if (b && b.type !== 'table') mlMove([h.l, h.s], [h.l, h.e]); else mlMove([h.l, h.s]); } else if (focus) ml.box.focus({ preventScroll: true });
}
function mlFindScan() {
  const q = ml.fq.value, cs = ml.fcs.classList.contains('on'), hits = [];
  if (q) { const w = cs ? q : q.toLowerCase(); for (let l = 0; l < ml.lines.length && hits.length < 5000; l++) { const s = cs ? ml.lines[l] : ml.lines[l].toLowerCase(); if (s.length !== ml.lines[l].length) continue; for (let i = s.indexOf(w); i >= 0; i = s.indexOf(w, i + w.length)) hits.push({ l, s: i, e: i + q.length }); } }
  ml.find.hits = hits;
}
function mlFindRun() {
  if (!ml.find) return;
  mlFindScan();
  const f = ml.find.from; let i = ml.find.hits.findIndex(h => h.l > f[0] || h.l === f[0] && h.s >= f[1]);
  ml.find.i = i < 0 && ml.find.hits.length ? 0 : i;
  mlFindShow();
}
const mlFindSoon = debounce(() => { if (!ml.find) return; mlFindScan(); ml.find.i = Math.min(ml.find.i, ml.find.hits.length - 1); mlFindCount(); mlFindPaint(); }, 120);
function mlFindCount() { const n = ml.find.hits.length; $('.ml-find-n', ml.bar).textContent = !ml.fq.value ? '' : n ? `${ml.find.i + 1} из ${n}` : 'нет'; }
function mlFindStep(d) { const f = ml.find, n = f && f.hits.length; if (!n) return; f.i = (f.i + d + n) % n; f.from = [f.hits[f.i].l, f.hits[f.i].s]; mlFindShow(); }
function mlFindShow() {
  mlFindCount();
  const h = ml.find.hits[ml.find.i];
  if (h) { const b = ml.blocks[Math.max(0, mdBlockAt(ml.blocks, h.l))], y = b.el.offsetTop - ml.box.scrollTop; if (y < 40 || y + Math.min(b.el.offsetHeight, 200) > ml.box.clientHeight - 20) { mlScrollTo(h.l + 1, -ml.box.clientHeight / 3); return; } }
  mlFindPaint();
}
/** Подсветить найденное в оформленном тексте (CSS Highlight API — сам текст не меняется) */
function mlFindPaint() {
  if (!ml.find || !window.CSS || !CSS.highlights || !window.Highlight) return;
  const q = ml.fcs.classList.contains('on') ? ml.fq.value : ml.fq.value.toLowerCase(), all = new Highlight(), cur = new Highlight(), h = ml.find.hits[ml.find.i];
  const top = ml.box.scrollTop - 300, bottom = ml.box.scrollTop + ml.box.clientHeight + 300;
  if (q) for (let i = mlIndexAtY(Math.max(0, top)); i < ml.blocks.length; i++) {
    const b = ml.blocks[i]; if (b.el.offsetTop > bottom) break;
    if (!b.el._ok && !(ml.act && ml.act.el === b.el)) continue;
    const nodes = [], w = document.createTreeWalker(b.el, NodeFilter.SHOW_TEXT); let n, s = '';
    while ((n = w.nextNode())) { if (n.parentElement.closest('.katex-mathml,button')) continue; nodes.push([n, s.length]); s += n.data; }
    const at = o => { let k = nodes.length - 1; while (k > 0 && nodes[k][1] > o) k--; return [nodes[k][0], Math.min(o - nodes[k][1], nodes[k][0].data.length)]; };
    const src = ml.fcs.classList.contains('on') ? s : s.toLowerCase(), found = [];
    for (let k = src.indexOf(q); k >= 0; k = src.indexOf(q, k + q.length)) { const r = document.createRange(); r.setStart(...at(k)); r.setEnd(...at(k + q.length)); found.push(r); }
    const mine = h && h.l >= b.s && h.l < b.e ? ml.find.hits.filter(x => x.l >= b.s && x.l < b.e && (x.l < h.l || x.l === h.l && x.s < h.s)).length : -1;
    found.forEach((r, k) => (k === Math.min(mine, found.length - 1) ? cur : all).add(r));
    b.el.classList.toggle('ml-hit', mine >= 0 && !found.length);
  }
  CSS.highlights.set('ml-find', all); CSS.highlights.set('ml-find-cur', cur);
}
function mlFindReplace(all) {
  const f = ml.find, h = f.hits; if (!h.length || f.i < 0 || mlRo()) return;
  const to = ml.fr.value, ls = ml.lines.slice(), list = all ? h : [h[f.i]];
  for (let i = list.length - 1; i >= 0; i--) { const x = list[i]; ls[x.l] = ls[x.l].slice(0, x.s) + to + ls[x.l].slice(x.e); }
  f.from = all ? [0, 0] : [list[0].l, list[0].s + to.length];
  mlPush(ls, 'op'); mlSync(null); mlFindRun();
  if (all) toast(`Заменено: ${list.length}`, 'ok', 1600);
}
