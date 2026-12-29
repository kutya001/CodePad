/* ============================================================
   Просмотр: Markdown (синхронная прокрутка, картинки, Mermaid,
   чек-листы), веб-страницы (iframe, консоль, ширина экрана),
   раскладка «редактор / рядом / просмотр», картинки
   ============================================================ */
const imgUrlCache = new Map();
const web = { width: LS.get('wpWidth', 0), consoleOpen: LS.get('wpConsole', false), token: null, deps: new Set(), pageKey: null, pagePath: null, pageTab: null, scroll: {}, script: null, errors: 0, logs: 0, building: 0 };

/* ---------- Раскладка ---------- */
function previewKind(t) { return !t ? null : t.type === 'md' ? 'md' : (t.type === 'html' || t.type === 'css' || t.type === 'js') ? 'web' : null; }
function applyViewLayout() {
  const t = state.active, work = $('#work');
  const kind = previewKind(t);
  const mode = kind && t.viewMode !== 'editor' ? t.viewMode : 'editor';
  work.dataset.view = mode;
  const md = $('#mdPreview'), wp = $('#webPreview'), sp = $('#splitMd'), host = $('#editorHost');
  const live = kind === 'md' && mode === 'live', design = kind === 'web' && mode === 'design';
  md.hidden = !(kind === 'md' && (mode === 'split' || mode === 'preview'));
  wp.hidden = !(kind === 'web' && (mode === 'split' || mode === 'preview'));
  sp.hidden = mode !== 'split';
  host.hidden = mode !== 'editor' && mode !== 'split';
  host.style.flex = mode === 'split' ? `0 0 ${(settings.mdSplit * 100).toFixed(2)}%` : '';
  sideLayout(mode);
  if (editor) editor.layout();
  if (!md.hidden) renderMdPreview(true);
  if (!wp.hidden) renderWebPreview(false);
  if (live) mdLiveShow(t); else mdLiveHide();
  if (design) designShow(t); else designHide();
  renderToolbarState();
}

/* =================== Markdown =================== */
let mdScrollLock = 0;
function mdLinkTarget(t, href) {
  if (!t.path || !state.project) return null;
  return resolveUrl(t.path, href);
}
async function renderMdPreview(force) {
  const t = state.active;
  if (!t || t.type !== 'md' || (t.viewMode !== 'split' && t.viewMode !== 'preview')) return;
  const box = $('#mdPreview');
  const text = t.model.getValue();
  if (!force && box._src === text && box._tab === t.id && box._theme === settings.theme) return;
  const keepTop = box._tab === t.id ? box.scrollTop : 0;
  box._src = text; box._tab = t.id; box._theme = settings.theme;
  const tpl = document.createElement('template');
  tpl.innerHTML = mdRender(text);
  const frag = tpl.content;
  // заголовкам — id для ссылок вида #раздел
  const slug = mdSlugger();
  for (const h of frag.querySelectorAll('h1,h2,h3,h4,h5,h6')) if (!h.id) h.id = slug(h.textContent);
  // относительные картинки — грузим из проекта
  for (const img of frag.querySelectorAll('img[src]')) {
    const src = img.getAttribute('src');
    if (isRelUrl(src)) { img.dataset.src = src; img.removeAttribute('src'); }
  }
  // чек-листы — кликабельные
  for (const cb of frag.querySelectorAll('input[type=checkbox]')) cb.removeAttribute('disabled');
  // подсветка кода и Mermaid
  const mermaids = [];
  for (const code of frag.querySelectorAll('pre > code')) {
    const lang = (/language-([\w+#-]+)/.exec(code.className) || [])[1];
    if (lang === 'mermaid') { const d = document.createElement('div'); d.className = 'mermaid'; d.textContent = code.textContent; code.parentNode.replaceWith(d); mermaids.push(d); continue; }
    if (window.hljs) { try { if (lang && hljs.getLanguage(lang)) hljs.highlightElement(code); else code.classList.add('hljs'); } catch { } }
  }
  let body = box.querySelector('.md-body');
  if (!body) { body = el('div', { class: 'md-body' }); box.append(body); }
  body.innerHTML = '';
  body.append(frag);
  if (!text.trim()) body.append(el('p', { class: 'md-error', style: { color: 'var(--muted)' }, text: 'Документ пуст — начните писать слева, просмотр обновляется сразу.' }));
  box.scrollTop = keepTop;
  resolveMdImages(body, t);
  if (mermaids.length) renderMermaid(mermaids);
}
const mdPreviewSoon = debounce(() => renderMdPreview(false), 200);
async function resolveMdImages(root, t) {
  for (const img of root.querySelectorAll('img[data-src]')) {
    const path = t.path && state.project ? resolveUrl(t.path, img.dataset.src) : null;
    if (!path) { img.classList.add('broken'); img.title = 'Картинка с относительным путём видна, когда файл открыт из проекта: ' + img.dataset.src; continue; }
    let url = imgUrlCache.get(path);
    if (!url) {
      const bytes = await readProjectBytes(path);
      if (!bytes) { img.classList.add('broken'); img.title = 'Файл не найден: ' + path; continue; }
      url = URL.createObjectURL(new Blob([bytes], { type: mimeOf(path) }));
      imgUrlCache.set(path, url);
    }
    img.src = url;
  }
}
let mermaidMod = null;
async function renderMermaid(nodes) {
  try {
    if (!mermaidMod) mermaidMod = (await import(MERMAID_URL)).default;
    mermaidMod.initialize({ startOnLoad: false, theme: settings.theme === 'dark' ? 'dark' : 'default', securityLevel: 'strict' });
    for (const n of nodes) {
      try { const { svg } = await mermaidMod.render('mm' + uid(), n.textContent); n.innerHTML = svg; }
      catch (e) { n.replaceWith(el('pre', { class: 'md-error', text: 'Ошибка в диаграмме Mermaid: ' + (e.message || e) })); }
    }
  } catch (e) { for (const n of nodes) n.replaceWith(el('pre', { class: 'md-error', text: 'Не удалось загрузить Mermaid (нет доступа к интернету?)' })); }
}
function mdOnPreviewClick(e) {
  const t = state.active;
  if (!t || t.type !== 'md') return;
  const cb = e.target.closest('input[type=checkbox]');
  if (cb) { toggleMdCheckbox(t, cb); return; }
  const a = e.target.closest('a[href]');
  if (!a) return;
  const href = a.getAttribute('href');
  e.preventDefault();
  if (href.startsWith('#')) { const target = document.getElementById(decodeURIComponent(href.slice(1))); if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (!isRelUrl(href)) { window.open(href, '_blank', 'noopener'); return; }
  const p = mdLinkTarget(t, href);
  if (p) openFileByPath(p); else toast('Относительные ссылки работают, когда файл открыт из проекта', 'info');
}
function toggleMdCheckbox(t, cb) {
  const blk = cb.closest('.md-blk');
  if (!blk) return;
  const all = [...blk.querySelectorAll('input[type=checkbox]')];
  const k = all.indexOf(cb);
  const m = t.model;
  let n = -1;
  for (let ln = +blk.dataset.line; ln <= m.getLineCount(); ln++) {
    const s = m.getLineContent(ln);
    const mm = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])\]/.exec(s);
    if (!mm) continue;
    if (++n === k) {
      const col = mm[1].length + 1;
      m.pushEditOperations([], [{ range: new monaco.Range(ln, col, ln, col + 1), text: mm[2] === ' ' ? 'x' : ' ' }], () => null);
      return;
    }
  }
}
/** Синхронная прокрутка: редактор → просмотр */
function syncPreviewFromEditor() {
  const t = state.active;
  if (!t || t.type !== 'md' || t.viewMode !== 'split' || Date.now() < mdScrollLock) return;
  const vr = editor.getVisibleRanges()[0];
  if (!vr) return;
  const top = editor.getScrollTop();
  const line = top <= 1 ? 1 : vr.startLineNumber;
  scrollPreviewToLine(line, true);
}
function scrollPreviewToLine(line, quiet) {
  const box = $('#mdPreview');
  const blocks = $$('#mdPreview .md-blk');
  if (!blocks.length) return;
  let prev = blocks[0], next = null;
  for (const b of blocks) { if (+b.dataset.line <= line) prev = b; else { next = b; break; } }
  const pl = +prev.dataset.line, nl = next ? +next.dataset.line : pl + 1;
  const frac = clamp((line - pl) / Math.max(1, nl - pl), 0, 1);
  const y = prev.offsetTop + (next ? (next.offsetTop - prev.offsetTop) * frac : 0) - 8;
  if (quiet) box._lock = Date.now() + 120;
  box.scrollTop = line <= 1 ? 0 : y;
}
function syncEditorFromPreview() {
  const box = $('#mdPreview');
  const t = state.active;
  if (!t || t.type !== 'md' || t.viewMode !== 'split' || Date.now() < (box._lock || 0)) return;
  const top = box.scrollTop + 8;
  const blocks = $$('#mdPreview .md-blk');
  let line = 1;
  for (const b of blocks) { if (b.offsetTop <= top) line = +b.dataset.line; else break; }
  mdScrollLock = Date.now() + 150;
  editor.setScrollTop(line <= 1 && box.scrollTop < 4 ? 0 : editor.getTopForLineNumber(line));
}

/** Экспорт Markdown в HTML / печать */
async function mdExport(print) {
  const t = state.active;
  if (!t || t.type !== 'md') return;
  const tpl = document.createElement('template');
  tpl.innerHTML = mdRender(t.model.getValue());
  const slug = mdSlugger();
  for (const h of tpl.content.querySelectorAll('h1,h2,h3,h4,h5,h6')) if (!h.id) h.id = slug(h.textContent);
  for (const code of tpl.content.querySelectorAll('pre > code')) { const lang = (/language-([\w+#-]+)/.exec(code.className) || [])[1]; if (window.hljs && lang && hljs.getLanguage(lang)) try { hljs.highlightElement(code); } catch { } }
  for (const img of tpl.content.querySelectorAll('img[src]')) {
    const src = img.getAttribute('src');
    if (!isRelUrl(src) || !t.path || !state.project) continue;
    const p = resolveUrl(t.path, src), bytes = await readProjectBytes(p);
    if (bytes) img.setAttribute('src', 'data:' + mimeOf(p) + ';base64,' + bytesToBase64(bytes));
  }
  const wrap = document.createElement('div'); wrap.append(tpl.content);
  const title = (mdHeadings(t.model.getValue())[0] || {}).text || stemOf(t.name);
  const hl = `<link rel="stylesheet" href="${CDN}@highlightjs/cdn-assets@11.9.0/styles/github.min.css">`;
  const html = `<!DOCTYPE html>\n<html lang="ru">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escHtml(title)}</title>\n${hl}\n<style>${MD_EXPORT_CSS}</style>\n</head>\n<body>\n<article class="markdown-body">\n${wrap.innerHTML}\n</article>\n</body>\n</html>\n`;
  if (print) {
    const w = window.open('', '_blank');
    if (!w) { toast('Браузер заблокировал новое окно — разрешите всплывающие окна для этого сайта', 'warn', 5000); return; }
    w.document.open(); w.document.write(html.replace('</body>', '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body>')); w.document.close();
    return;
  }
  await saveGenerated(stemOf(t.name) + '.html', new Blob([html], { type: 'text/html' }), [{ description: 'Веб-страница', accept: { 'text/html': ['.html'] } }]);
}

/* =================== Веб-просмотр =================== */
function initWebPreview() {
  const wp = $('#webPreview');
  wp.innerHTML = '';
  const devs = el('div', { class: 'wp-devs', id: 'wpDevs' });
  for (const [w, ic, title] of [[0, 'monitor', 'Во всю ширину'], [1280, 'laptop', 'Ноутбук — 1280 px'], [768, 'tablet', 'Планшет — 768 px'], [390, 'smartphone', 'Телефон — 390 px']]) {
    devs.append(el('button', { class: 'wp-dev', type: 'button', title, html: icon(ic), dataset: { w }, onclick: () => setPreviewWidth(w) }));
  }
  const conBtn = el('button', { class: 'wp-con-btn', id: 'wpConBtn', type: 'button', title: 'Консоль страницы (Ctrl+`)', html: icon('terminal') + '<span>Консоль</span>', onclick: () => toggleConsole() });
  conBtn.append(el('span', { class: 'cp-count', id: 'wpConCount', hidden: true }));
  const bar = el('div', { class: 'wp-bar' },
    el('button', { class: 'wp-page link-btn', id: 'wpPage', type: 'button', title: 'Какая страница показывается — нажмите, чтобы выбрать другую', onclick: e => pageMenu(e.currentTarget) }),
    el('div', { class: 'flex1' }),
    devs,
    el('button', { class: 'icon-btn', type: 'button', title: 'Обновить (Ctrl+Enter)', html: icon('refresh'), onclick: () => runCmd('webRefresh') }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Открыть в новой вкладке браузера', html: icon('external'), onclick: () => webOpenInBrowser(state.active) }),
    conBtn);
  const frame = el('iframe', { id: 'wpFrame', title: 'Просмотр страницы', sandbox: 'allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads' });
  const stage = el('div', { class: 'wp-stage', id: 'wpStage' }, frame, el('div', { class: 'wp-empty', id: 'wpEmpty', hidden: true }));
  const split = el('div', { class: 'wp-split', id: 'wpSplit', title: 'Потяните, чтобы изменить высоту консоли' });
  const list = el('div', { class: 'wpc-list', id: 'wpcList' });
  const input = el('input', { class: 'wpc-input', id: 'wpcInput', placeholder: '› JavaScript на странице — Enter выполнить, ↑ прошлая команда', spellcheck: 'false', autocomplete: 'off' });
  const hist = []; let hi = 0;
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && input.value.trim()) {
      const code = input.value; hist.push(code); hi = hist.length; input.value = '';
      consoleAdd('cmd', code);
      postToFrame({ type: 'eval', code });
    } else if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hi = Math.max(0, hi - 1); input.value = hist[hi]; }
    else if (e.key === 'ArrowDown' && hist.length) { e.preventDefault(); hi = Math.min(hist.length, hi + 1); input.value = hist[hi] || ''; }
  });
  const con = el('div', { class: 'wp-console', id: 'wpConsole' },
    el('div', { class: 'wpc-bar' }, el('span', { text: 'Консоль' }), el('span', { class: 'flex1' }),
      el('button', { class: 'icon-btn', type: 'button', title: 'Очистить', html: icon('trash'), onclick: () => consoleClear() }),
      el('button', { class: 'icon-btn', type: 'button', title: 'Скрыть консоль', html: icon('x'), onclick: () => toggleConsole(false) })),
    list, input);
  wp.append(bar, stage, split, con);
  wp.style.setProperty('--con-h', settings.consoleH + 'px');
  setupVSplitter(split, con);
  applyConsoleVisibility();
  applyPreviewWidth();
  window.addEventListener('message', onFrameMessage);
}
function setupVSplitter(split, con) {
  split.addEventListener('mousedown', e => {
    e.preventDefault();
    const startY = e.clientY, startH = con.offsetHeight;
    split.classList.add('dragging'); document.body.classList.add('resizing-v');
    const move = ev => { const h = clamp(startH - (ev.clientY - startY), 60, Math.max(80, $('#webPreview').offsetHeight - 120)); $('#webPreview').style.setProperty('--con-h', h + 'px'); settings.consoleH = h; };
    const up = () => { split.classList.remove('dragging'); document.body.classList.remove('resizing-v'); removeEventListener('mousemove', move); removeEventListener('mouseup', up); saveSettings(); };
    addEventListener('mousemove', move); addEventListener('mouseup', up);
  });
}
function applyConsoleVisibility() {
  const on = !!web.consoleOpen;
  $('#wpSplit').hidden = !on; $('#wpConsole').hidden = !on;
  const b = $('#wpConBtn'); if (b) b.classList.toggle('on', on);
  renderToolbarState();
}
function toggleConsole(force) {
  web.consoleOpen = force != null ? force : !web.consoleOpen;
  LS.set('wpConsole', web.consoleOpen);
  const t = state.active;
  if (web.consoleOpen && t && previewKind(t) === 'web' && (t.viewMode === 'editor' || t.viewMode === 'design')) setViewMode('split');
  applyConsoleVisibility();
  if (web.consoleOpen) setTimeout(() => { const i = $('#wpcInput'); if (i && !$('#webPreview').hidden) i.focus(); }, 30);
}
function setPreviewWidth(w) {
  web.width = w; LS.set('wpWidth', w);
  applyPreviewWidth();
  const t = state.active;
  if (t && previewKind(t) === 'web' && (t.viewMode === 'editor' || t.viewMode === 'design')) setViewMode('split');
}
function applyPreviewWidth() {
  const st = $('#wpStage'), fr = $('#wpFrame');
  if (!st) return;
  st.classList.toggle('framed', !!web.width);
  fr.style.width = web.width ? web.width + 'px' : '100%';
  for (const b of $$('#wpDevs .wp-dev')) b.classList.toggle('on', +b.dataset.w === web.width);
}

/* ---------- Консоль ---------- */
const CON_IC = { log: '›', info: 'ℹ', warn: '⚠', error: '✖', debug: '·', result: '←', cmd: '»', sys: '•' };
function consoleAdd(type, text) {
  const list = $('#wpcList');
  if (!list) return;
  const stick = list.scrollHeight - list.scrollTop - list.clientHeight < 30;
  list.append(el('div', { class: 'wpc-row ' + type }, el('span', { class: 'wpc-ic', text: CON_IC[type] || '›' }), el('span', { text })));
  while (list.childElementCount > 500) list.firstChild.remove();
  if (stick) list.scrollTop = list.scrollHeight;
  if (type === 'error') web.errors++;
  if (type !== 'cmd' && type !== 'sys') web.logs++;
  const c = $('#wpConCount');
  if (c) { c.hidden = !web.logs; c.textContent = web.logs > 99 ? '99+' : web.logs; c.className = 'cp-count' + (web.errors ? ' err' : ''); }
}
function consoleClear() {
  const list = $('#wpcList'); if (list) list.innerHTML = '';
  web.errors = 0; web.logs = 0;
  const c = $('#wpConCount'); if (c) c.hidden = true;
}
function postToFrame(msg) {
  const fr = $('#wpFrame');
  if (!fr || !fr.contentWindow || !web.token) { consoleAdd('error', 'Страница не загружена'); return; }
  fr.contentWindow.postMessage(Object.assign({ __codepad: web.token }, msg), '*');
}

/* ---------- Какая страница показывается ---------- */
async function webTargetPage(t) {
  if (!t) return null;
  const pk = state.project ? state.project.id + ':' : '';
  if (t.type === 'html') return { tab: t, path: t.path, key: t.path ? pk + t.path : 'tab:' + t.id, name: t.path || t.name };
  if (!state.project) return null;
  const idx = await getFileIndex();
  const htmls = idx.filter(f => /\.html?$/i.test(f.name));
  const last = state.webPage && htmls.some(f => f.path === state.webPage) ? state.webPage : null;
  const rank = f => f.path === last ? 0 : f.path === 'index.html' ? 1 : /(^|\/)index\.html?$/i.test(f.path) ? 2 : 3;
  const ordered = htmls.slice().sort((a, b) => rank(a) - rank(b));
  let p = null;
  if (t.path) {
    // страница, которая подключает этот файл (сначала последняя просмотренная, потом index.html)
    for (const f of ordered.slice(0, 30)) { const txt = await readProjectText(f.path); if (txt && txt.includes(baseName(t.path))) { p = f.path; break; } }
  }
  if (!p) p = ordered[0] && ordered[0].path;
  if (!p) return null;
  return { tab: findTabByPath(p), path: p, key: pk + p, name: p };
}
async function pageMenu(anchor) {
  if (!state.project) { toast('Выбор страницы доступен в проекте', 'info'); return; }
  const idx = await getFileIndex();
  const htmls = idx.filter(f => /\.html?$/i.test(f.name));
  if (!htmls.length) { toast('В проекте нет HTML-страниц', 'info'); return; }
  showMenu([{ header: 'Показывать страницу' }, ...htmls.slice(0, 40).map(f => ({ label: f.path, checked: f.path === web.pagePath, badge: 'HTML', badgeColor: '--c-html', run: () => { state.webPage = f.path; saveSessionSoon(); if (state.active && state.active.type === 'html' && state.active.path !== f.path) openFileByPath(f.path); else renderWebPreview(true); } })),
  { sep: true }, { label: 'Открыть эту страницу в редакторе', icon: 'file-code', disabled: !web.pagePath, run: () => openFileByPath(web.pagePath) }], { anchor, minWidth: 260 });
}

/* ---------- Сборка и показ ---------- */
const projectIo = { readText: p => readProjectText(p), readBytes: p => readProjectBytes(p) };
const noIo = { readText: async () => null, readBytes: async () => null };
async function renderWebPreview(force) {
  const t = state.active;
  const wp = $('#webPreview');
  if (!t || previewKind(t) !== 'web' || t.viewMode === 'editor' || t.viewMode === 'design' || wp.hidden) return;
  const build = ++web.building;
  const empty = $('#wpEmpty'), frame = $('#wpFrame'), pageBtn = $('#wpPage');
  // режим «выполнить скрипт отдельно»
  if (t.type === 'js' && web.script === t.id) { runScriptInFrame(t); return; }
  const target = await webTargetPage(t);
  if (build !== web.building) return;
  pageBtn.innerHTML = icon('globe');
  if (!target) {
    pageBtn.append(el('span', { text: 'нет страницы' }));
    empty.hidden = false; empty.innerHTML = '';
    const box = el('div', null, el('b', { text: 'Нет HTML-страницы для просмотра' }), el('br'),
      t.type === 'js' ? 'Скрипт можно выполнить отдельно — вывод появится в консоли.' : 'Стили видны на странице, которая их подключает.', el('br'),
      'Или создайте ', el('b', { text: 'index.html' }), ' в проекте.');
    if (t.type === 'js') box.append(el('br'), el('br'), el('button', { class: 'btn btn-primary', type: 'button', html: icon('play') + '<span>Выполнить скрипт</span>', onclick: () => jsRunStandalone(t) }));
    empty.append(box);
    frame.hidden = true; web.token = null; web.pageKey = null; web.fresh = false;
    return;
  }
  pageBtn.append(el('span', { text: target.name }));
  if (!force && web.pageKey === target.key && web.lastHtmlFor === target.key && web.fresh) return;
  empty.hidden = true; frame.hidden = false;
  const html = target.tab ? target.tab.model.getValue() : await readProjectText(target.path);
  if (build !== web.building) return;
  if (html == null) { empty.hidden = false; empty.textContent = 'Не удалось прочитать ' + target.path; return; }
  if (web.pageKey !== target.key) { consoleClear(); }
  const token = web.pageKey === target.key && web.token ? web.token : uid();
  let res;
  try {
    res = await buildWebPage(html, target.path || '', state.project ? projectIo : noIo, { bridge: previewBridge(token, web.scroll[target.key]) });
  } catch (e) { consoleAdd('error', 'Ошибка сборки страницы: ' + e.message); return; }
  if (build !== web.building) return;
  web.token = token; web.deps = res.deps; web.pageKey = target.key; web.pagePath = target.path; web.pageTab = target.tab;
  web.lastHtmlFor = target.key; web.fresh = true;
  if (frame.srcdoc === res.html && force !== 'reload') return;
  frame.srcdoc = res.html;
  consoleAdd('sys', `Страница ${target.name} обновлена · ${new Date().toLocaleTimeString('ru-RU')}`);
  for (const m of res.missing) consoleAdd('warn', `Файл не найден: ${m}` + (target.path ? '' : ' — относительные пути работают, когда страница сохранена в проекте'));
}
const webRenderSoon = debounce(() => renderWebPreview(true), 450);
function webOnContentChange(tab) {
  const related = (tab === web.pageTab) || (tab.path && web.deps.has(tab.path)) || (tab.type === 'js' && web.script === tab.id);
  if (related) web.fresh = false;
  const t = state.active;
  if (!t || previewKind(t) !== 'web' || t.viewMode === 'editor' || t.viewMode === 'design' || $('#webPreview').hidden) return;
  if (!related && !(tab === t && tab.type === 'html')) return;
  web.fresh = false;
  if (settings.webAutoRefresh) webRenderSoon();
}
function runScriptInFrame(t) {
  const token = uid();
  const code = t.model.getValue();
  const isModule = /^\s*(import|export)\s/m.test(code);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><script>${previewBridge(token, null)}<\/script><style>body{font:14px system-ui,sans-serif;color:#555;padding:12px}</style></head><body><p>Скрипт <b>${escHtml(t.name)}</b> выполнен — вывод смотрите в консоли ниже.</p><script${isModule ? ' type="module"' : ''}>\n${code.replace(/<\/script/gi, '<\\/script')}\n<\/script></body></html>`;
  web.token = token; web.deps = new Set(); web.pageKey = 'script:' + t.id; web.pagePath = null; web.pageTab = t; web.fresh = true;
  $('#wpEmpty').hidden = true; $('#wpFrame').hidden = false;
  const pb = $('#wpPage'); pb.innerHTML = icon('play'); pb.append(el('span', { text: 'скрипт ' + t.name }));
  consoleClear();
  consoleAdd('sys', `Выполняется ${t.name} · ${new Date().toLocaleTimeString('ru-RU')}`);
  $('#wpFrame').srcdoc = html;
}
function jsRunStandalone(t) {
  if (!t || t.type !== 'js') return;
  web.script = t.id;
  if (!web.consoleOpen) { web.consoleOpen = true; LS.set('wpConsole', true); }
  if (t.viewMode !== 'split') { t.viewMode = 'split'; applyViewLayout(); }
  applyConsoleVisibility();
  renderWebPreview(true);
}
async function onFrameMessage(e) {
  const d = e.data;
  if (!d || typeof d !== 'object' || !d.__codepad || d.__codepad !== web.token) return;
  const fr = $('#wpFrame');
  if (!fr || e.source !== fr.contentWindow) return;
  if (['log', 'info', 'warn', 'error', 'debug', 'result'].includes(d.type)) {
    consoleAdd(d.type === 'debug' ? 'log' : d.type, (d.args || []).join(' '));
    if (d.type === 'error' && !web.consoleOpen) setStatusFlash('Ошибка JavaScript на странице — откройте консоль', 'warn');
  } else if (d.type === 'scroll') web.scroll[web.pageKey] = [d.x, d.y];
  else if (d.type === 'nav') {
    const href = d.href;
    if (!web.pagePath) { toast('Ссылки на другие файлы работают, когда страница сохранена в проекте', 'info'); return; }
    const p = resolveUrl(web.pagePath, href);
    if (/\.html?$/i.test(p) && await projectFileExists(p)) { state.webPage = p; await openFileByPath(p); }
    else if (await projectFileExists(p)) await openFileByPath(p);
    else consoleAdd('warn', 'Ссылка ведёт на несуществующий файл: ' + p);
  } else if (d.type === 'fetch') {
    const p = web.pagePath != null && state.project ? resolveUrl(web.pagePath || '', d.url) : null;
    const bytes = p ? await readProjectBytes(p) : null;
    if (!bytes) consoleAdd('warn', `fetch: файл не найден — ${d.url}`);
    if (fr.contentWindow) fr.contentWindow.postMessage({ __codepad: web.token, type: 'fetchResult', id: d.id, ok: !!bytes, body: bytes, mime: p ? mimeOf(p) : 'text/plain', url: d.url }, '*');
  }
}

/* ---------- Открыть в браузере / экспорт одним файлом ---------- */
async function buildStandalone(t) {
  const target = await webTargetPage(t);
  if (!target) { toast('Нет HTML-страницы для этого файла', 'warn'); return null; }
  const html = target.tab ? target.tab.model.getValue() : await readProjectText(target.path);
  const res = await buildWebPage(html, target.path || '', state.project ? projectIo : noIo, {});
  if (res.missing.length) toast('Не найдены файлы: ' + res.missing.slice(0, 3).join(', ') + (res.missing.length > 3 ? '…' : ''), 'warn', 4500);
  return { html: res.html, name: target.path ? baseName(target.path) : t.name };
}
async function webOpenInBrowser(t) {
  if (!t) return;
  const w = window.open('', '_blank');
  if (!w) { toast('Браузер заблокировал новое окно — разрешите всплывающие окна для этого сайта', 'warn', 5000); return; }
  try {
    const r = await buildStandalone(t);
    if (!r) { w.close(); return; }
    const url = URL.createObjectURL(new Blob([r.html], { type: 'text/html' }));
    w.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { w.close(); toast('Не удалось открыть: ' + e.message, 'error'); }
}
async function webExportSingle(t) {
  if (!t) return;
  const r = await buildStandalone(t);
  if (!r) return;
  await saveGenerated(stemOf(r.name) + '.bundle.html', new Blob([r.html], { type: 'text/html' }), [{ description: 'Веб-страница', accept: { 'text/html': ['.html'] } }]);
}

/* ---------- Картинки ---------- */
function previewImage(file) {
  const url = URL.createObjectURL(file);
  const img = el('img', { src: url, alt: file.name });
  const info = el('div', { class: 'field-hint', text: fmtSize(file.size) });
  img.addEventListener('load', () => { info.textContent = `${img.naturalWidth} × ${img.naturalHeight} px · ${fmtSize(file.size)}`; });
  openModal({ title: file.name, width: 'min(900px, 92vw)', body: el('div', { class: 'img-preview' }, img, info), buttons: [{ label: 'Скачать', icon: 'download', onClick: () => { downloadBlob(file.name, file); return false; } }, { spacer: true }, { label: 'Закрыть', primary: true, value: null }] })
    .then(() => setTimeout(() => URL.revokeObjectURL(url), 1000));
}
