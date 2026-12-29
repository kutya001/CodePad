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
async function renderMdPreview(force) {
  const t = state.active;
  if (!t || t.type !== 'md' || (t.viewMode !== 'split' && t.viewMode !== 'preview')) return;
  const box = $('#mdPreview');
  const ver = t.model.getVersionId();
  if (!force && box._ver === ver && box._tab === t.id && box._theme === settings.theme) return;
  const same = box._tab === t.id && box._theme === settings.theme;
  const keepTop = box._tab === t.id ? box.scrollTop : 0;
  box._ver = ver; box._tab = t.id; box._theme = settings.theme;
  let body = box.querySelector('.md-body');
  if (!body) { body = el('div', { class: 'md-body' }); box.append(body); }
  if (!window.marked) { body.innerHTML = mdRender(''); return; }
  const text = t.model.getValue();
  // блоки, текст которых не изменился, остаются на месте — не мигают картинки и схемы, не прыгает прокрутка
  const pool = new Map();
  if (same) for (const n of $$('.md-blk', body)) { const k = n._key; if (k != null) { if (!pool.has(k)) pool.set(k, []); pool.get(k).push(n); } }
  const blocks = mdRenderBlocks(text), fresh = [];
  const nodes = blocks.map(b => { const old = pool.get(b.key); if (old && old.length) return old.shift(); fresh.push(b); return null; });
  const made = mdMakeBlocks(fresh);
  const mermaids = [];
  let k = 0, cur = body.firstChild;
  for (const list of pool.values()) for (const n of list) { if (n === cur) cur = cur.nextSibling; n.remove(); }
  if (!same) { body.innerHTML = ''; cur = null; }
  blocks.forEach((b, i) => {
    const n = nodes[i] || made[k++];
    if (!nodes[i]) { n._key = b.key; mermaids.push(...mdHydrate(n)); }
    if (n.dataset.line !== String(b.line)) n.dataset.line = b.line;
    if (n === cur) cur = cur.nextSibling; else body.insertBefore(n, cur);
  });
  while (cur) { const x = cur.nextSibling; cur.remove(); cur = x; }
  // заголовкам — id для ссылок вида #раздел
  const slug = mdSlugger();
  for (const h of $$('h1,h2,h3,h4,h5,h6', body)) { const a = h.lastElementChild && h.lastElementChild.classList.contains('md-anchor') ? h.lastElementChild : null; h.id = slug(a ? h.textContent.slice(0, -1) : h.textContent); }
  if (!text.trim()) body.append(el('p', { class: 'md-error', style: { color: 'var(--muted)' }, text: t.viewMode === 'split' ? 'Документ пуст — начните писать слева, просмотр обновляется сразу.' : 'Документ пуст. Чтобы писать, включите режим «Живой» или «Код».' }));
  if (!same || fresh.length) box.scrollTop = keepTop;
  resolveMdImages(body, t);
  if (mermaids.length) renderMermaid(mermaids);
  mdBacklinksSoon();
}
/** HTML блоков → узлы .md-blk; чистка одним проходом, а при неровной разметке в тексте — поблочно */
function mdMakeBlocks(blocks) {
  if (!blocks.length) return [];
  const tpl = document.createElement('template');
  const wrap = b => `<div class="md-blk">${b.html()}</div>`;
  const htmls = blocks.map(wrap);
  tpl.innerHTML = mdClean(htmls.join(''));
  const kids = [...tpl.content.childNodes];
  if (kids.length === blocks.length && kids.every(n => n.nodeType === 1 && n.className === 'md-blk')) return kids;
  return htmls.map(h => { const d = el('div', { class: 'md-blk' }), x = document.createElement('template'); x.innerHTML = mdClean(h); const f = x.content.firstElementChild; if (f && f.className === 'md-blk' && x.content.childNodes.length === 1) return f; d.append(x.content); return d; });
}
const mdBacklinksSoon = debounce(async () => {
  const t = state.active, box = $('#mdPreview');
  if (!t || t.type !== 'md' || t.viewMode !== 'preview' || !t.path || !state.project || t.projectId !== state.project.id) { const o = $('.md-backlinks', box); if (o) o.remove(); return; }
  const list = await mdBacklinks(t.path);
  const old = $('.md-backlinks', box); if (old) old.remove();
  if (t !== state.active || !list.length || !box.querySelector('.md-body')) return;
  box.querySelector('.md-body').after(el('div', { class: 'md-backlinks' }, el('div', { class: 'md-backlinks-h', text: `Ссылаются на эту заметку: ${list.length}` }),
    ...list.slice(0, 30).map(x => el('button', { type: 'button', onclick: async () => { const n = await openFileByPath(x.path); if (n && n.type === 'md') mdGoLine(n, x.line); } }, el('b', { text: x.path }), el('span', { text: x.text.slice(0, 160) })))));
}, 700);
const mdPreviewSoon = debounce(() => renderMdPreview(false), 120);
async function resolveMdImages(root, t) {
  for (const img of root.querySelectorAll('img[data-src]:not([src])')) {
    let path = state.project ? resolveUrl(t.path || '', img.dataset.src) : null;
    if (!path) { mdBrokenImage(img, 'Картинка с относительным путём видна, когда файл открыт из проекта: ' + img.dataset.src); continue; }
    // ![[картинка.png]] ищется по имени во всём проекте
    if (img.classList.contains('md-embed') && !imgUrlCache.has(path) && !(await projectFileExists(path))) path = await mdFindNote(decodeURIComponent(img.dataset.src), t.path) || path;
    let url = imgUrlCache.get(path);
    if (!url) {
      const bytes = await readProjectBytes(path);
      if (!bytes) { mdBrokenImage(img, 'Файл не найден: ' + path); continue; }
      url = URL.createObjectURL(new Blob([bytes], { type: mimeOf(path) }));
      if (/svg/.test(mimeOf(path))) { URL.revokeObjectURL(url); url = 'data:image/svg+xml;base64,' + bytesToBase64(bytes); } // blob: с SVG, открытый вкладкой, получил бы права CodePad
      imgUrlCache.set(path, url);
    }
    img.classList.remove('broken');
    img.src = url;
  }
}
function mdBrokenImage(img, why) { img.classList.add('broken'); img.title = why; if (!img.alt) img.alt = decodeURIComponent(img.dataset.src); }
/* Mermaid рисует в iframe-песочнице без доступа к CodePad: библиотека по пути вставляет текст диаграммы в страницу,
   а файл может быть чужим. Обратно приходит только SVG, и показывается он картинкой — скрипты в ней не работают. */
const MERMAID_FRAME = `<!DOCTYPE html><meta charset="utf-8"><body><script>
addEventListener('message', function first(e) {
  removeEventListener('message', first);
  var port = e.ports[0];
  var s = document.createElement('script'); s.textContent = e.data; document.head.append(s);
  port.onmessage = async function (m) {
    var d = m.data;
    try {
      mermaid.initialize({ startOnLoad: false, theme: d.theme, securityLevel: 'strict' });
      var r = await mermaid.render('mm' + d.id, d.code), box = document.createElement('div');
      box.innerHTML = r.svg;
      var svg = box.querySelector('svg'), vb = (svg.getAttribute('viewBox') || '0 0 600 400').split(/[ ,]+/).map(Number);
      svg.setAttribute('width', Math.ceil(vb[2])); svg.setAttribute('height', Math.ceil(vb[3])); svg.style.maxWidth = '';
      port.postMessage({ id: d.id, svg: new XMLSerializer().serializeToString(svg), w: Math.ceil(vb[2]), h: Math.ceil(vb[3]) });
    } catch (err) { port.postMessage({ id: d.id, error: String(err && err.message || err) }); }
  };
  port.postMessage({ ready: !!window.mermaid });
});
<\/script>`;
const mmd = { port: null, wait: new Map(), n: 0 };
function mermaidPort() {
  return mmd.port || (mmd.port = (async () => {
    const lib = await fetch(MERMAID_URL).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
    const f = el('iframe', { sandbox: 'allow-scripts', title: 'Диаграммы', tabindex: '-1', 'aria-hidden': 'true', style: { position: 'fixed', left: '-3000px', top: '0', width: '1400px', height: '900px', border: '0', visibility: 'hidden' } });
    f.srcdoc = MERMAID_FRAME;
    await new Promise(r => { f.onload = r; document.body.append(f); });
    const ch = new MessageChannel();
    const ready = new Promise((ok, no) => {
      ch.port1.onmessage = e => {
        if (e.data.ready != null) { if (e.data.ready) ok(); else no(new Error('Mermaid не запустился')); return; }
        const w = mmd.wait.get(e.data.id); if (w) { mmd.wait.delete(e.data.id); w(e.data); }
      };
    });
    f.contentWindow.postMessage(lib, '*', [ch.port2]);
    await ready;
    return ch.port1;
  })().catch(e => { mmd.port = null; throw e; }));
}
async function mermaidSvg(code, theme) {
  const port = await mermaidPort(), id = ++mmd.n;
  return new Promise(ok => {
    mmd.wait.set(id, ok);
    port.postMessage({ id, code, theme });
    setTimeout(() => { if (mmd.wait.delete(id)) ok({ error: 'диаграмма рисуется слишком долго' }); }, 15000);
  });
}
async function renderMermaid(nodes, theme) {
  const look = theme || (settings.theme === 'dark' ? 'dark' : 'default');
  await Promise.all(nodes.map(async n => {
    const code = n.textContent;
    let r;
    try { r = await mermaidSvg(code, look); }
    catch { n.replaceWith(el('pre', { class: 'md-error', text: 'Не удалось загрузить Mermaid (нет доступа к интернету?)' })); return; }
    if (r.error || typeof r.svg !== 'string') { n.replaceWith(el('pre', { class: 'md-error', text: 'Ошибка в диаграмме Mermaid: ' + (r.error || '') })); return; }
    n.textContent = '';
    n.append(el('img', { src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(r.svg), alt: 'Диаграмма', width: r.w, height: r.h }));
  }));
}
function mdOnPreviewClick(e) {
  const t = state.active;
  if (!t || t.type !== 'md') return;
  const cb = e.target.closest('input[type=checkbox]');
  if (cb) { toggleMdCheckbox(t, cb); return; }
  const copy = e.target.closest('.md-copy');
  if (copy) { mdCopyCode(copy); return; }
  const anchor = e.target.closest('.md-anchor');
  if (anchor) { e.preventDefault(); const h = anchor.parentNode; copyText(`[${h.textContent.slice(0, -1)}](#${h.id})`).then(() => toast('Ссылка на раздел скопирована', 'ok', 1500)); return; }
  const a = e.target.closest('a[href]');
  if (a) {
    e.preventDefault();
    const href = a.getAttribute('href');
    if (a.dataset.wiki) { mdFollow(t, { kind: 'wiki', target: a.dataset.wiki }); return; }
    if (href.startsWith('#')) {
      const id = href.slice(1); let dec = id; try { dec = decodeURIComponent(id); } catch { }
      const target = [...$('#mdPreview').querySelectorAll('[id]')].find(n => n.id === id || n.id === dec);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    mdFollow(t, { kind: 'url', target: href });
    return;
  }
  const tag = e.target.closest('.md-tag[data-tag]');
  if (tag && state.project) { mdSearchTag(tag.dataset.tag); return; }
  const img = e.target.closest('img');
  if (img && img.src && !img.classList.contains('broken')) mdZoomImage(img.src, img.alt);
}
/** Щелчок по #тегу — поиск по файлам проекта */
function mdSearchTag(tag) { runCmd('findInFiles'); $('#fifQuery').value = '#' + tag; $('#fifGo').click(); }
/** Двойной щелчок в просмотре — править этот блок: в «Просмотре» открывается «Живой» режим, рядом с кодом — строка в редакторе */
function mdOnPreviewDblClick(e) {
  const t = state.active, blk = e.target.closest('.md-blk');
  if (!t || t.type !== 'md' || !blk || e.target.closest('a,input,button,summary,img')) return;
  const line = +blk.dataset.line;
  getSelection().removeAllRanges();
  if (t.viewMode === 'split') { revealLine(line); return; }
  setViewMode('live');
  mdLiveEditLine(line);
}
function toggleMdCheckbox(t, cb) {
  if (t.readOnly) { cb.checked = !cb.checked; toast('Файл открыт только для чтения', 'info', 2200); return; }
  const blk = cb.closest('.md-blk');
  if (!blk) return;
  const k = [...blk.querySelectorAll('input[type=checkbox]')].indexOf(cb);
  const p = mdTaskAt(t.model.getLinesContent(), +blk.dataset.line - 1, k);
  if (!p) return;
  const [l, c] = p, on = t.model.getLineContent(l + 1)[c] !== ' ';
  t.model.pushStackElement();
  t.model.pushEditOperations([], [{ range: new monaco.Range(l + 1, c + 1, l + 1, c + 2), text: on ? ' ' : 'x' }], () => null);
  t.model.pushStackElement();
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

/** Имя файла → относительная ссылка. «./» и кодирование частей: имя вида «javascript:…» не должно стать адресом со схемой */
const mdFileHref = p => (/^\.\.?\//.test(p) ? '' : './') + p.split('/').map(encodeURIComponent).join('/');
/** Экспорт Markdown в HTML / печать */
async function mdExport(print) {
  const t = state.active;
  if (!t || t.type !== 'md') return;
  const tpl = document.createElement('template');
  tpl.innerHTML = mdRender(t.model.getValue());
  const slug = mdSlugger();
  for (const h of tpl.content.querySelectorAll('h1,h2,h3,h4,h5,h6')) if (!h.id) h.id = slug(h.textContent);
  const mermaids = mdHydrate(tpl.content, { exp: true });
  await mdMath(tpl.content, true);
  if (mermaids.length) await renderMermaid(mermaids, 'default');
  for (const a of tpl.content.querySelectorAll('a[data-wiki]')) { // заметка → обычная ссылка на файл
    const [n, sec] = a.dataset.wiki.split('#'), p = n && state.project ? await mdFindNote(n, t.path) : null;
    a.setAttribute('href', (n ? mdFileHref(p ? mdRelPath(t.path, p) : n + '.md') : '') + (sec ? '#' + encodeURIComponent(mdSlugger()(sec)) : ''));
  }
  for (const img of tpl.content.querySelectorAll('img[src]')) {
    const src = img.getAttribute('src');
    if (!isRelUrl(src) || !state.project) continue;
    let p = resolveUrl(t.path || '', src);
    if (img.classList.contains('md-embed') && !(await projectFileExists(p))) p = await mdFindNote(decodeURIComponent(src), t.path) || p;
    const bytes = await readProjectBytes(p);
    if (bytes) img.setAttribute('src', 'data:' + mimeOf(p) + ';base64,' + bytesToBase64(bytes));
  }
  const wrap = document.createElement('div'); wrap.append(tpl.content);
  const title = (mdHeadings(t.model.getValue())[0] || {}).text || stemOf(t.name);
  const hl = `<style>${syntaxExportCss(wrap.innerHTML)}</style>`;
  const html = `<!DOCTYPE html>\n<html lang="ru">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escHtml(title)}</title>\n${hl}\n<style>${MD_EXPORT_CSS}</style>\n</head>\n<body>\n<article class="markdown-body">\n${wrap.innerHTML}\n</article>\n</body>\n</html>\n`;
  if (print) {
    const w = window.open('', '_blank');
    if (!w) { toast('Браузер заблокировал новое окно — разрешите всплывающие окна для этого сайта', 'warn', 5000); return; }
    w.document.open(); // окно печати работает с правами CodePad — скрипты в нём запрещены целиком, печать запускаем отсюда
    w.opener = null;
    w.document.write(html.replace('<head>', `<head>\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src * data: blob:; style-src 'unsafe-inline' https://cdn.jsdelivr.net; font-src https://cdn.jsdelivr.net data:; form-action 'none'">`));
    w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* окно закрыли */ } }, 500);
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
    // страница может быть чужой: показываем в песочнице, без доступа к ключам и файлам CodePad
    const inner = r.html.replace(/<head[^>]*>/i, m => m + '<script>' + WEB_STORAGE_SHIM + '</' + 'script>');
    const url = URL.createObjectURL(new Blob([`<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escHtml(r.name)}</title><style>html,body{margin:0;height:100%}iframe{display:block;border:0;width:100%;height:100%}</style><iframe sandbox="allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads" allow="fullscreen" srcdoc="${escHtml(inner)}"></iframe>`], { type: 'text/html' }));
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
