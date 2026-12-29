/* ============================================================
   Markdown: общее для просмотра, «Живого» режима и «Кода» —
   оформление готового HTML (код, формулы, картинки, выноски),
   переходы по ссылкам и заметкам, подсказки, вставка из буфера,
   картинки в проект, умные клавиши в Monaco
   ============================================================ */

/* ---------- Оформление блоков после разметки ---------- */
/** root — ещё не в документе (шаблон). opts: live — «Живой» режим, exp — экспорт. Возвращает узлы Mermaid */
function mdHydrate(root, { live = false, exp = false } = {}) {
  const mermaids = [];
  for (const img of root.querySelectorAll('img[src]')) {
    const src = img.getAttribute('src');
    if (!exp && isRelUrl(src)) { img.dataset.src = src; img.removeAttribute('src'); }
    img.loading = 'lazy';
  }
  if (!exp) for (const cb of root.querySelectorAll('input[type=checkbox]')) cb.removeAttribute('disabled');
  for (const s of root.querySelectorAll('.md-callout-ic[data-ic]')) s.innerHTML = icon(s.dataset.ic);
  for (const code of root.querySelectorAll('pre > code')) {
    const lang = (/language-([\w+#-]+)/.exec(code.className) || [])[1], pre = code.parentNode;
    if (lang === 'mermaid') { const d = document.createElement('div'); d.className = 'mermaid'; d.textContent = code.textContent; pre.replaceWith(d); mermaids.push(d); continue; }
    if (window.hljs && code.textContent.length < 60000) { try { if (lang && hljs.getLanguage(lang)) hljs.highlightElement(code); else code.classList.add('hljs'); } catch { } }
    if (exp) continue;
    const box = el('div', { class: 'md-pre' });
    pre.replaceWith(box);
    box.append(pre, el('button', { class: 'md-copy', type: 'button', title: 'Копировать код', 'aria-label': 'Копировать код', tabindex: '-1', dataset: { lang: lang || '' }, html: icon('copy') }));
  }
  if (!live && !exp) for (const h of root.querySelectorAll('h1,h2,h3,h4,h5,h6')) h.append(el('a', { class: 'md-anchor', href: '#', title: 'Скопировать ссылку на раздел', 'aria-hidden': 'true', tabindex: '-1', text: '#' }));
  mdMath(root, exp);
  return mermaids;
}
let katexMod = null;
/** Формулы KaTeX: библиотека грузится, только когда встретилась первая формула; без сети виден исходник */
function mdMath(root, mathml = false) {
  const list = [...root.querySelectorAll('.md-math:not([data-ok])')];
  if (!list.length) return Promise.resolve();
  const draw = () => {
    for (const n of list) {
      const tex = n.dataset.tex || n.textContent; n.dataset.tex = tex;
      try { katexMod.render(tex, n, { displayMode: n.classList.contains('md-math-d'), throwOnError: false, trust: false, output: mathml ? 'mathml' : 'htmlAndMathml', maxExpand: 500 }); n.dataset.ok = '1'; n.title = mathml ? '' : tex; }
      catch { n.textContent = tex; n.classList.add('md-math-err'); }
    }
  };
  if (katexMod) { draw(); return Promise.resolve(); }
  for (const n of list) n.classList.add('md-math-wait');
  if (!$('#katexCss')) document.head.append(el('link', { id: 'katexCss', rel: 'stylesheet', href: KATEX_BASE + 'katex.min.css' }));
  return import(KATEX_BASE + 'katex.mjs').then(m => { katexMod = m.default; for (const n of list) n.classList.remove('md-math-wait'); draw(); })
    .catch(() => { for (const n of list) { n.classList.remove('md-math-wait'); n.classList.add('md-math-err'); n.title = 'Формула показана текстом: нет доступа к интернету'; } });
}
function mdCopyCode(btn) {
  const code = btn.parentNode.querySelector('pre');
  copyText(code.textContent.replace(/\n$/, '')).then(ok => {
    btn.innerHTML = icon(ok ? 'check' : 'x'); btn.classList.add('ok');
    setTimeout(() => { btn.innerHTML = icon('copy'); btn.classList.remove('ok'); }, 1400);
  });
}
/** Картинка во весь экран: щелчок — натуральный размер, Esc или щелчок мимо — закрыть */
function mdZoomImage(src, alt) {
  const old = document.activeElement;
  const img = el('img', { src, alt: alt || '' });
  const box = el('div', { class: 'md-zoom', role: 'dialog', 'aria-label': alt || 'Картинка' }, img, el('button', { class: 'icon-btn md-zoom-x', type: 'button', title: 'Закрыть (Esc)', html: icon('x') }));
  const close = () => { box.remove(); removeEventListener('keydown', key, true); if (old && old.focus) old.focus({ preventScroll: true }); };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
  box.addEventListener('click', e => { if (e.target === img && img.naturalWidth > img.clientWidth + 4 || box.classList.contains('full') && e.target === img) box.classList.toggle('full'); else close(); });
  addEventListener('keydown', key, true);
  document.body.append(box);
}

/* ---------- Ссылки между заметками ---------- */
async function mdFindNote(name, from) {
  const want = normalizePath(name), idx = await getFileIndex();
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const near = resolveUrl(from || '', want);
  const full = [near, near + '.md', want, want + '.md'];
  for (const f of full) { const x = idx.find(k => same(k.path, f)); if (x) return x.path; }
  const byName = idx.filter(k => same(k.path, want) || same(k.name, want) || same(k.name, want + '.md') || k.path.toLowerCase().endsWith('/' + want.toLowerCase()) || k.path.toLowerCase().endsWith('/' + want.toLowerCase() + '.md'));
  byName.sort((a, b) => (dirOf(b.path) === dirOf(from || '')) - (dirOf(a.path) === dirOf(from || '')) || a.path.length - b.path.length);
  return byName[0] ? byName[0].path : null;
}
/** Перейти к разделу по тексту заголовка или якорю */
function mdGoHeading(t, sec) {
  let s = sec; try { s = decodeURIComponent(sec); } catch { }
  const norm = x => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const hs = mdHeadings(t.model.getValue()), last = s.split('#').pop();
  const h = hs.find(x => x.slug === s.toLowerCase()) || hs.find(x => norm(x.text) === norm(last));
  if (!h) { toast(`Раздел «${s}» не найден`, 'info', 2000); return false; }
  mdGoLine(t, h.line);
  return true;
}
function mdGoLine(t, line) {
  if (t !== state.active) return;
  if (t.viewMode === 'live') { mdLiveReveal(line); return; }
  if (t.viewMode !== 'preview') revealLine(line);
  if (t.viewMode !== 'editor') scrollPreviewToLine(line);
}
/** Открыть ссылку документа: { kind: 'wiki'|'url', target } */
async function mdFollow(t, link) {
  const target = link.target;
  if (link.kind === 'url') {
    if (target.startsWith('#')) { mdGoHeading(t, target.slice(1)); return; }
    if (/^(?:https?|mailto|tel):/i.test(target) || target.startsWith('//')) { window.open(target, '_blank', 'noopener'); return; }
    if (!isRelUrl(target)) { toast('Ссылка такого вида не открывается: ' + target.slice(0, 40), 'info'); return; }
    if (!state.project) { toast('Относительные ссылки работают, когда файл открыт из проекта', 'info'); return; }
    const p = resolveUrl(t.path || '', target), sec = target.split('#')[1];
    if (!(await projectFileExists(p)) && /\.md$|\/[^./]+$|^[^./]+$/i.test(p)) { await mdOpenNote(t, p, sec, true); return; }
    const tab = await openFileByPath(p);
    if (tab && sec && tab.type === 'md') mdGoHeading(tab, sec);
    return;
  }
  const [name, ...rest] = target.split('#'), sec = rest.join('#');
  if (!name) { mdGoHeading(t, sec); return; }
  if (!state.project) { toast('Переходы по [[заметкам]] работают в открытом проекте', 'info', 3000); return; }
  await mdOpenNote(t, name, sec, false);
}
async function mdOpenNote(t, name, sec, exact) {
  const found = await mdFindNote(name, exact ? '' : t.path);
  if (found) { const tab = await openFileByPath(found); if (tab && sec && tab.type === 'md') mdGoHeading(tab, sec); return; }
  const path = normalizePath(exact ? name : name.includes('/') ? name : joinPath(dirOf(t.path || ''), name)) + (/\.[a-z0-9]{1,8}$/i.test(name) ? '' : '.md');
  const bad = validatePath(path);
  if (bad) { toast('Заметку с таким именем создать нельзя: ' + bad, 'warn', 4000); return; }
  if (!(await confirmDialog('Заметки пока нет', `Создать «${path}»?`, { okLabel: 'Создать' }))) return;
  await writeFileAt(state.project.handle, path, new TextEncoder().encode('# ' + stemOf(baseName(path)) + '\n\n'));
  await treeAfterWrite(path);
  await openFileByPath(path);
}
/** Относительный путь от файла from к файлу to */
function mdRelPath(from, to) {
  const a = dirOf(from || '').split('/').filter(Boolean), b = to.split('/');
  let i = 0; while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
  return '../'.repeat(a.length - i) + b.slice(i).join('/');
}
const mdBack = { idx: null, at: 0, map: null };
/** Файлы Markdown проекта, которые ссылаются на path: [{ path, line, text }] */
async function mdBacklinks(path) {
  const idx = await getFileIndex();
  if (mdBack.idx !== idx || Date.now() - mdBack.at > 30000) {
    mdBack.idx = idx; mdBack.at = Date.now(); mdBack.map = [];
    for (const f of idx.filter(x => /\.(?:md|markdown)$/i.test(x.name)).slice(0, 400)) {
      const text = await readProjectText(f.path);
      if (!text || text.length > 600000) continue;
      const lines = text.split(/\r\n|\r|\n/);
      lines.forEach((l, i) => {
        for (const m of l.matchAll(/\[\[([^[\]|#\n]+)/g)) mdBack.map.push({ from: f.path, line: i + 1, wiki: m[1].trim().toLowerCase(), text: l.trim() });
        for (const m of l.matchAll(/\]\(\s*<?([^)\s>#]+)/g)) if (isRelUrl(m[1])) mdBack.map.push({ from: f.path, line: i + 1, to: resolveUrl(f.path, m[1]), text: l.trim() });
      });
    }
  }
  const p = path.toLowerCase(), names = new Set([p, p.replace(/\.md$/, ''), baseName(p), baseName(p).replace(/\.md$/, '')]);
  const seen = new Set();
  return mdBack.map.filter(x => x.from !== path && (x.wiki ? names.has(x.wiki) : x.to === path) && !seen.has(x.from + x.line) && seen.add(x.from + x.line)).map(x => ({ path: x.from, line: x.line, text: x.text }));
}

/* ---------- Подсказки ---------- */
/** Команды меню «/»: [подпись, слова для поиска, иконка, текст-заготовка] */
function mdSlashItems() {
  const d = new Date(), p2 = n => String(n).padStart(2, '0');
  const date = `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`, time = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  return [
    ['Заголовок 1', 'h1 title zagolovok', 'H1', '# $0'], ['Заголовок 2', 'h2 zagolovok', 'H2', '## $0'], ['Заголовок 3', 'h3 zagolovok', 'H3', '### $0'],
    ['Список', 'маркированный ul list spisok', 'list', '- $0'], ['Нумерованный список', 'ol list нумерация', 'list-ordered', '1. $0'], ['Чек-лист', 'задача дело todo task check галочка', 'check-square', '- [ ] $0'],
    ['Таблица', 'table tablica', 'table', '| ${1:Столбец 1} | Столбец 2 | Столбец 3 |\n| --------- | --------- | --------- |\n|           |           |           |\n|           |           |           |'],
    ['Блок кода', 'code kod sql', 'code-block', '```${1:sql}\n$0\n```'], ['Цитата', 'quote', 'quote', '> $0'],
    ['Выноска: заметка', 'callout note info', 'info', '> [!note] ${1:Заголовок}\n> $0'], ['Выноска: внимание', 'callout warning важно', 'alert', '> [!warning] ${1:Внимание}\n> $0'], ['Выноска: совет', 'callout tip', 'zap', '> [!tip] ${1:Совет}\n> $0'],
    ['Сворачиваемый блок', 'details спойлер callout fold', 'collapse', '> [!note]- ${1:Подробности}\n> $0'],
    ['Разделитель', 'hr линия черта', 'minus', '---\n\n$0'], ['Ссылка', 'link url', 'link', '[${1:текст}](${2:https://})'], ['Ссылка на заметку', 'wiki заметка', 'note', '[[$0]]'], ['Картинка', 'image рисунок', 'image', '![${1:описание}](${2:images/картинка.png})'],
    ['Дата', 'date сегодня ' + date, 'clock', date + '$0'], ['Дата и время', 'date time сейчас', 'clock', `${date} ${time}$0`],
    ['Формула', 'math katex latex', '∑', '$$\n${1:E = mc^2}\n$$'], ['Схема Mermaid', 'mermaid диаграмма graph', 'network', '```mermaid\nflowchart LR\n  A[${1:Начало}] --> B[Конец]\n```'], ['Сноска', 'footnote', 'comment', '[^${1:1}]$0'],
    ['Свойства документа', 'yaml frontmatter properties теги', 'settings', '---\ntags: [${1:тег}]\n---\n$0'],
  ].map(([label, keys, ic, body]) => ({ label, keys, ic, body }));
}
/** Подсказки по месту курсора → [{ label, detail, ic, insert | body }]; after — текст строки после курсора */
async function mdSuggestItems(ctx, t, after = '') {
  const q = ctx.q.toLowerCase(), hit = s => s.toLowerCase().includes(q);
  const rank = (a, b) => (b.label.toLowerCase().startsWith(q) - a.label.toLowerCase().startsWith(q));
  const text = () => t.model.getValue();
  if (ctx.kind === 'slash') return mdSlashItems().filter(x => !q || hit(x.label) || x.keys.toLowerCase().split(' ').some(k => k.startsWith(q)));
  if (ctx.kind === 'lang') return MD_LANGS.filter(l => hit(l) && l !== q).map(l => ({ label: l, ic: 'code', insert: l }));
  if (ctx.kind === 'callout') return Object.keys(MD_CALLOUTS).filter(k => hit(k) || hit(MD_CALLOUTS[k][2])).map(k => ({ label: MD_CALLOUTS[k][2], detail: k, ic: MD_CALLOUTS[k][1], insert: k + (after.startsWith(']') ? '' : '] ') }));
  if (ctx.kind === 'tag') {
    const tags = new Set(); for (const x of state.tabs) if (x.type === 'md' && x.model.getValueLength() < 500000) for (const g of mdTags(x.model.getValue())) tags.add(g);
    tags.delete(ctx.q);
    return [...tags].filter(hit).slice(0, 40).map(g => ({ label: '#' + g, ic: 'note', insert: g }));
  }
  if (ctx.kind === 'section') {
    let src = null;
    if (!ctx.file) src = text(); else if (state.project) { const p = ctx.link ? resolveUrl(t.path || '', ctx.file) : await mdFindNote(ctx.file, t.path); if (p) src = await readProjectText(p); }
    return src == null ? [] : mdHeadings(src).filter(h => hit(h.text)).slice(0, 60).map(h => ({ label: h.text, detail: 'H' + h.level, ic: 'list', insert: ctx.link ? h.slug : h.text + (after.startsWith(']]') ? '' : ']]') }));
  }
  // файлы проекта
  const heads = ctx.kind === 'link' && (!q || q.startsWith('#')) ? mdHeadings(text()).slice(0, 30).map(h => ({ label: '#' + h.text, detail: 'раздел', ic: 'list', insert: '#' + h.slug })) : [];
  if (!state.project) return heads;
  const idx = await getFileIndex(), names = new Map();
  for (const f of idx) names.set(f.name.toLowerCase(), (names.get(f.name.toLowerCase()) || 0) + 1);
  const isMd = f => /\.(?:md|markdown)$/i.test(f.name);
  return idx.filter(f => f.path !== t.path && hit(f.path)).map(f => {
    const uniq = names.get(f.name.toLowerCase()) === 1, base = uniq ? f.name : f.path;
    const label = isMd(f) ? base.replace(/\.md$/i, '') : base;
    return { label, detail: dirOf(f.path), ic: isMd(f) ? 'note' : MD_IMG_RE.test(f.name) ? 'image' : 'file', md: isMd(f), insert: ctx.kind === 'wiki' ? label + (after.startsWith(']]') ? '' : ']]') : mdRelPath(t.path, f.path).replace(/ /g, '%20') + (after.startsWith(')') ? '' : ')') };
  }).sort((a, b) => b.md - a.md || rank(a, b)).slice(0, 60).concat(heads);
}

/* ---------- Вставка из буфера, картинки ---------- */
/** Сохранить картинки рядом с документом (папка images/) → строка Markdown */
async function mdSaveImages(t, files) {
  const out = [];
  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (!state.project) {
      if (f.size > 400 * 1024 && !(await confirmDialog('Большая картинка', `Проект не открыт, поэтому картинка (${fmtSize(f.size)}) будет записана прямо в текст документа — файл станет тяжелее примерно на ${fmtSize(f.size * 1.37)}.\nЧтобы хранить картинки отдельно, откройте или создайте проект.`, { okLabel: 'Вставить в текст' }))) continue;
      out.push(`![${stemOf(f.name || '').replace(/^image$/, '').replace(/[[\]]/g, '')}](data:${f.type || mimeOf(f.name)};base64,${bytesToBase64(bytes)})`);
      if (f.size <= 400 * 1024) toast(`Картинка (${fmtSize(f.size)}) записана в сам документ. В проекте она сохранялась бы в папку images`, 'info', 4500);
      continue;
    }
    const d = new Date(), p2 = n => String(n).padStart(2, '0');
    const ext = extOf(f.name || '') || ({ 'image/jpeg': 'jpg', 'image/svg+xml': 'svg' }[f.type] || (f.type || 'image/png').split('/')[1]);
    const stem = !f.name || /^image\.\w+$/i.test(f.name) ? `image-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}` : stemOf(f.name).replace(/[\\/:*?"<>|#%()[\]\s]+/g, '-');
    const dir = joinPath(dirOf(t.path || ''), 'images'), folder = await resolveDirHandle(dir, true);
    let name = `${stem}.${ext}`; for (let i = 2; await entryExists(folder, name); i++) name = `${stem}-${i}.${ext}`;
    await writeFileAt(state.project.handle, joinPath(dir, name), bytes);
    await treeAfterWrite(joinPath(dir, name));
    out.push(`![](images/${name})`);
    toast(`Картинка сохранена: ${joinPath(dir, name)}`, 'ok', 2200);
  }
  return out.join('\n');
}
/** Разбор события вставки: { text } | { images: [File] } | null (вставить как обычно) */
function mdReadPaste(e, sel) {
  const cd = e.clipboardData; if (!cd) return null;
  const images = [...cd.files].filter(f => /^image\//.test(f.type));
  const text = cd.getData('text/plain'), html = cd.getData('text/html');
  if (images.length && !text.trim()) return { images };
  return mdPasteText({ text, html: [...cd.types].includes('vscode-editor-data') ? '' : html, sel });
}
/** Картинку перетащили на окно: вставить в открытый документ Markdown. false — не тот файл */
async function mdDropImage(f, x, y) {
  const t = state.active;
  if (!t || t.type !== 'md' || t.viewMode === 'preview' || isDiffOpen()) return false;
  const md = await mdSaveImages(t, [f]);
  if (!md) return true;
  if (t.viewMode === 'live') mdLiveInsertAt(md, x, y);
  else {
    const p = editor.getTargetAtClientPoint(x, y);
    if (p && p.position) editor.setPosition(p.position);
    mdCodeInsert(md);
  }
  return true;
}
function mdCodeInsert(text) {
  editor.pushUndoStop(); editor.executeEdits('md-paste', [{ range: editor.getSelection(), text, forceMoveMarkers: true }]); editor.pushUndoStop();
  editor.focus();
}

/* ---------- Умные клавиши в режиме «Код» (Monaco) ---------- */
/** Применить результат правки строк ({ lines, at, to }) к модели */
function mdCodeApply(old, res) {
  const ed = mdMinEdit(old, res.lines), [l, c] = res.at;
  editor.pushUndoStop();
  if (ed) editor.executeEdits('md-smart', [{ range: new monaco.Range(...ed.range), text: ed.text, forceMoveMarkers: true }]);
  editor.setPosition({ lineNumber: l + 1, column: c + 1 });
  editor.pushUndoStop();
  editor.revealPosition({ lineNumber: l + 1, column: c + 1 });
}
function mdCodeInit() {
  const active = () => { const t = state.active; return t && t.type === 'md' && editor.getModel() === t.model ? t : null; };
  editor.createContextKey('cpMain', true);
  const when = "editorTextFocus && cpMain && editorLangId == 'markdown' && !editorReadonly && !suggestWidgetVisible && !inSnippetMode && !inlineSuggestionVisible && !editorHasMultipleSelections";
  const on = (key, smart, plain) => editor.addCommand(key, () => { if (!(active() && smart())) plain(); }, when);
  const KC = monaco.KeyCode;
  on(KC.Enter, () => {
    const s = editor.getSelection(); if (!s.isEmpty()) return false;
    const line = editor.getModel().getLineContent(s.startLineNumber);
    if (!/^\s*(?:[-*+>]|\d+[.)])/.test(line)) return false;
    const lines = editor.getModel().getLinesContent(), l = s.startLineNumber - 1;
    if (mdInCode(lines, l)) return false;
    const r = mdEnter(lines, l, s.startColumn - 1);
    if (!r) return false;
    mdCodeApply(lines, r); return true;
  }, () => editor.trigger('keyboard', 'type', { text: '\n' }));
  const tab = dir => () => {
    const s = editor.getSelection(), m = editor.getModel();
    if (!mdParseItem(m.getLineContent(s.startLineNumber))) return false;
    const lines = m.getLinesContent(), a = s.startLineNumber - 1, b = s.endLineNumber - 1 - (s.endColumn === 1 && s.endLineNumber > s.startLineNumber ? 1 : 0);
    if (mdInCode(lines, a)) return false;
    const r = mdIndentItems(lines, a, b, dir);
    if (!r) return dir > 0 && s.isEmpty() ? true : false;
    const shift = r.lines[a].length - lines[a].length;
    if (s.isEmpty()) { r.at = [a, Math.max(0, s.startColumn - 1 + shift)]; mdCodeApply(lines, r); }
    else { mdCodeApply(lines, r); editor.setSelection(new monaco.Range(a + 1, 1, b + 1, r.lines[b].length + 1)); }
    return true;
  };
  on(KC.Tab, tab(1), () => editor.trigger('keyboard', 'tab', null));
  on(monaco.KeyMod.Shift | KC.Tab, tab(-1), () => editor.trigger('keyboard', 'outdent', null));
  // знак разметки при выделенном тексте — обернуть, а не заменить
  const PAIR = { '*': '*', '_': '_', '`': '`', '~': '~', '=': '=', '[': ']' };
  editor.onKeyDown(e => {
    const k = e.browserEvent && e.browserEvent.key;
    if (!PAIR[k] || e.ctrlKey || e.metaKey || e.altKey || !active()) return;
    const sels = editor.getSelections(); if (!sels.length || sels.some(s => s.isEmpty() || s.startLineNumber !== s.endLineNumber)) return;
    e.preventDefault(); e.stopPropagation();
    const m = editor.getModel();
    editor.pushUndoStop();
    editor.executeEdits('md-pair', sels.map(s => ({ range: s, text: k + m.getValueInRange(s) + PAIR[k] })),
      sels.map(s => new monaco.Selection(s.startLineNumber, s.startColumn + 1, s.endLineNumber, s.endColumn + 1)));
    editor.pushUndoStop();
  });
  // Ctrl+щелчок по [[заметке]] и относительной ссылке
  editor.onMouseDown(e => {
    const t = active(), ev = e.event;
    if (!t || !(ev.ctrlKey || ev.metaKey) || !e.target.position) return;
    const p = e.target.position, link = mdLinkAt(t.model.getLineContent(p.lineNumber), p.column - 1);
    if (link && (link.kind === 'wiki' || isRelUrl(link.target) || link.target.startsWith('#'))) { ev.preventDefault(); mdFollow(t, link); }
  });
  $('#editorHost').addEventListener('paste', e => {
    const t = active(), tg = e.target;
    if (!t || !(tg.classList && (tg.classList.contains('inputarea') || tg.classList.contains('native-edit-context')))) return;
    const s = editor.getSelection(), sels = editor.getSelections();
    if (sels.length > 1 || mdInCode(t.model.getLinesContent(), s.startLineNumber - 1)) return;
    const r = mdReadPaste(e, s.isEmpty() ? '' : t.model.getValueInRange(s));
    if (!r) return;
    e.preventDefault(); e.stopPropagation();
    if (r.images) mdSaveImages(t, r.images).then(md => { if (md && active() === t) mdCodeInsert(md); }).catch(err => toast('Не удалось сохранить картинку: ' + err.message, 'error'));
    else mdCodeInsert(r.text);
  }, true);
  const L = monaco.languages, K = L.CompletionItemKind;
  L.registerCompletionItemProvider('markdown', {
    triggerCharacters: ['[', '(', '#', '`', '/', '!'],
    async provideCompletionItems(model, pos) {
      const t = findTabByModel(model); if (!t) return { suggestions: [] };
      const line = model.getLineContent(pos.lineNumber), before = line.slice(0, pos.column - 1);
      const ctx = mdSuggestAt(before);
      if (!ctx || ctx.kind !== 'lang' && mdInCode(model.getLinesContent(), pos.lineNumber - 1)) return { suggestions: [] };
      const items = await mdSuggestItems(ctx, t, line.slice(pos.column - 1));
      let range = new monaco.Range(pos.lineNumber, ctx.from + 1, pos.lineNumber, pos.column);
      // Monaco сам ставит закрывающие скобки — не удваиваем
      const kind = { wiki: K.File, link: K.File, section: K.Reference, lang: K.Keyword, tag: K.Keyword, callout: K.EnumMember, slash: K.Snippet }[ctx.kind];
      return {
        incomplete: true, suggestions: items.map((x, i) => ({
          label: x.detail ? { label: x.label, description: x.detail } : x.label, kind, range, sortText: String(i).padStart(4, '0'),
          filterText: ctx.kind === 'slash' ? '/' + ctx.q : ctx.q || x.label,
          insertText: x.body || x.insert, insertTextRules: x.body ? L.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
        }))
      };
    }
  });
}
