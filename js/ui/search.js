/* ============================================================
   Поиск по файлам проекта (Ctrl+Shift+F) и быстрый переход к файлу (Ctrl+P).
   ============================================================ */
/* ---------- Найти в файлах ---------- */
let fifToken = 0;
function buildSearchRegex(q, { matchCase, word, regex }) {
  let src = regex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let flags = 'g' + (matchCase ? '' : 'i');
  if (word) { src = '(?<![\\p{L}\\p{N}_])(?:' + src + ')(?![\\p{L}\\p{N}_])'; flags += 'u'; }
  return new RegExp(src, flags);
}
function parseMask(s) {
  const inc = [], exc = [];
  for (let p of (s || '').split(/[,;]/).map(x => x.trim()).filter(Boolean)) {
    const neg = p.startsWith('!'); if (neg) p = p.slice(1).trim();
    if (!p.includes('*') && !p.includes('?') && !p.includes('.') && !p.includes('/')) p = '*.' + p;
    const re = new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*').replace(/\?/g, '.') + '$', 'i');
    (neg ? exc : inc).push({ re, path: p.includes('/') });
  }
  return { inc, exc };
}
function maskMatch(mask, f) {
  const t = r => r.re.test(r.path ? f.path : f.name);
  if (mask.exc.some(t)) return false;
  return !mask.inc.length || mask.inc.some(t);
}
function searchText(text, re, max = 300) {
  const hits = [];
  const lines = text.split(/\r\n|\r|\n/);
  for (let i = 0; i < lines.length && hits.length < max; i++) {
    const line = lines[i];
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(line))) {
      hits.push({ line: i + 1, col: m.index + 1, len: m[0].length, text: line });
      if (!m[0].length) re.lastIndex++;
      if (hits.length >= max) break;
    }
  }
  return hits;
}
function hitSnippet(h) {
  const line = h.text;
  const s = Math.max(0, h.col - 1 - 40);
  const lead = s > 0 ? '…' : '';
  const pre = line.slice(s, h.col - 1).replace(/^\s+/, '');
  const mid = line.slice(h.col - 1, h.col - 1 + h.len);
  const post = line.slice(h.col - 1 + h.len, h.col - 1 + h.len + 80);
  return el('span', { class: 'hit-text' }, lead + pre, el('mark', { text: mid }), post);
}
/** Условия поиска из формы; null — искать нечего или ошибка (она уже показана) */
function fifQueryRe() {
  const q = $('#fifQuery').value, st = $('#fifStatus');
  if (!q) { st.textContent = 'Введите, что искать.'; return null; }
  try { return buildSearchRegex(q, { matchCase: $('#fifCase').classList.contains('on'), word: $('#fifWord').classList.contains('on'), regex: $('#fifRegex').classList.contains('on') }); }
  catch (e) { st.textContent = 'Ошибка в регулярном выражении: ' + e.message; return null; }
}
/** Все текстовые файлы, где ищем: проект, а без проекта — открытые вкладки */
async function* fifFiles() {
  const mask = parseMask($('#fifMask').value), seen = new Set();
  if (state.project) for await (const f of walkFiles(state.project.handle)) {
    if (!maskMatch(mask, f) || BINARY_EXT.has(extOf(f.name))) continue;
    const tab = findTabByPath(f.path);
    if (tab) { seen.add(tab); yield { f, tab, text: tab.model.getValue() }; continue; }
    try {
      const file = await f.handle.getFile();
      if (file.size > 4 * 1024 * 1024) continue;
      const bytes = new Uint8Array(await file.arrayBuffer()), enc = detectEncoding(bytes, extOf(f.name));
      if (isProbablyBinary(bytes) && !enc.startsWith('utf-16')) continue;
      yield { f, tab: null, enc, bytes, text: decodeBytes(bytes, enc) };
    } catch { /* файл не читается — пропускаем */ }
  }
  for (const tab of state.tabs) if (!seen.has(tab) && maskMatch(mask, { name: tab.name, path: tab.path || tab.name })) yield { f: { name: tab.name, path: tab.path || tab.name }, tab, text: tab.model.getValue() };
}
async function runFindInFiles() {
  const out = $('#fifResults'), st = $('#fifStatus');
  out.innerHTML = '';
  const re = fifQueryRe();
  if (!re) return;
  const token = ++fifToken;
  st.textContent = 'Поиск…';
  let files = 0, matches = 0, scanned = 0, truncated = false;
  for await (const x of fifFiles()) {
    if (token !== fifToken) return;
    scanned++;
    const hits = searchText(x.text, re, 300);
    if (hits.length) { files++; matches += hits.length; out.append(fifGroup(x.f, hits, x.tab)); }
    if (scanned % 25 === 0) { st.textContent = `Поиск… просмотрено файлов: ${scanned}`; await sleep(0); }
    if (matches >= 5000) { truncated = true; break; }
  }
  if (token !== fifToken) return;
  st.textContent = matches
    ? `${matches} ${plural(matches, 'совпадение', 'совпадения', 'совпадений')} в ${files} ${plural(files, 'файле', 'файлах', 'файлах')}${truncated ? ' (показаны первые 5000)' : ''}`
    : `Ничего не найдено (просмотрено файлов: ${scanned})`;
}
/** Замена с учётом режима: в обычном поиске «$1» — просто текст, в регулярном — группа, \n и \t — перенос и табуляция */
function searchReplaceText(text, re, to, regex) {
  let n = 0;
  const repl = regex ? to.replace(/\\n/g, '\n').replace(/\\t/g, '\t') : to.replace(/\$/g, '$$$$');
  // по строкам, как и сам поиск: «^» и «$» — начало и конец строки
  const out = text.split(/(\r\n|\r|\n)/).map((line, i) => {
    if (i % 2) return line;
    const k = [...line.matchAll(new RegExp(re.source, re.flags))].length;
    n += k;
    return k ? line.replace(new RegExp(re.source, re.flags), repl) : line;
  });
  return { n, text: n ? out.join('') : text };
}
async function runReplaceInFiles() {
  const re = fifQueryRe(), st = $('#fifStatus'), to = $('#fifReplace').value;
  if (!re) return;
  const token = ++fifToken, list = [];
  st.textContent = 'Подсчёт замен…';
  for await (const x of fifFiles()) {
    if (token !== fifToken) return;
    const r = searchReplaceText(x.text, re, to, $('#fifRegex').classList.contains('on'));
    if (r.n && r.text !== x.text) list.push(Object.assign(x, { n: r.n, out: r.text }));
  }
  if (!list.length) { st.textContent = 'Заменять нечего.'; return; }
  const total = list.reduce((a, x) => a + x.n, 0);
  const rows = el('div', { class: 'rep-list' });
  for (const x of list) {
    x.box = el('input', { type: 'checkbox', checked: true });
    rows.append(el('label', { class: 'check', title: x.f.path }, x.box, el('span', { class: 'badge', text: badgeFor(x.f.name), style: { '--bc': `var(${colorVarFor(x.f.name)})` } }), el('span', { class: 'flex1', text: x.f.path }), el('span', { class: 'cp-count', text: x.n })));
  }
  const ok = await openModal({
    title: 'Заменить в файлах', width: 560,
    body: el('div', null, el('div', { class: 'modal-text', text: `«${$('#fifQuery').value}» → «${to}»\nНайдено: ${total}. Открытые файлы можно вернуть через ${kbd('Ctrl+Z')}, остальные будут сразу записаны.` }), rows),
    buttons: [{ label: 'Отмена', value: null }, { label: 'Заменить', primary: true, value: true }],
  });
  if (!ok) { st.textContent = 'Замена отменена.'; return; }
  let files = 0, n = 0;
  const bad = [];
  for (const x of list.filter(x => x.box.checked)) {
    try {
      if (x.tab) {
        if (x.tab.readOnly) throw new Error('открыт только для чтения');
        x.tab.model.pushStackElement();
        x.tab.model.pushEditOperations([], [{ range: x.tab.model.getFullModelRange(), text: x.out }], () => null);
        x.tab.model.pushStackElement();
      } else {
        if (unencodableChars(x.out, x.enc).length) throw new Error('символы не помещаются в ' + ENC_SHORT[x.enc]);
        await writeHandle(x.f.handle, encodeText(x.out, x.enc).bytes);
      }
      files++; n += x.n;
    } catch (e) { console.warn(e); bad.push(x.f.name + ': ' + (e.message || e)); }
  }
  toast(`Заменено: ${n} в ${files} ${plural(files, 'файле', 'файлах', 'файлах')}`, 'ok', 2600);
  if (bad.length) toast('Не удалось: ' + bad.slice(0, 5).join('; '), 'error', 7000);
  if (git.link) gitStatusSoon();
  runFindInFiles();
}
function fifGroup(f, hits, tab) {
  const g = el('div', { class: 'fif-group' });
  const head = el('div', { class: 'fif-head', title: f.path },
    el('span', { class: 'tree-chev open', html: icon('chevron-right') }),
    el('span', { class: 'badge', text: badgeFor(f.name), style: { '--bc': `var(${colorVarFor(f.name)})` } }),
    el('span', { class: 'fif-name', text: f.name }),
    el('span', { class: 'fif-dir', text: dirOf(f.path) }),
    el('span', { class: 'cp-count', text: hits.length }));
  const list = el('div', { class: 'fif-hits' });
  for (const h of hits) {
    list.append(el('div', {
      class: 'fif-hit', tabindex: '0', role: 'button', onkeydown: uiRowKey, title: h.text.trim().slice(0, 300),
      onclick: async () => {
        const t = tab && state.tabs.includes(tab) ? tab : state.project ? await openFileByPath(f.path) : null;
        if (t && t !== state.active) activateTab(t);
        if (t) { if (!VIEW_WITH_EDITOR.has(t.viewMode)) setViewMode('editor'); const r = new monaco.Range(h.line, h.col, h.line, h.col + h.len); editor.setSelection(r); editor.revealRangeInCenterIfOutsideViewport(r); editor.focus(); }
      }
    }, el('span', { class: 'hit-line', text: h.line }), hitSnippet(h)));
  }
  head.addEventListener('click', () => { list.hidden = !list.hidden; head.firstChild.classList.toggle('open', !list.hidden); });
  g.append(head, list);
  return g;
}

/* ---------- Быстрый переход к файлу (Ctrl+P) ---------- */
function fuzzyMatch(q, s) {
  const t = s.toLowerCase();
  let qi = 0, score = 0, last = -2;
  const pos = [];
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) {
      pos.push(i);
      score += (last === i - 1 ? 6 : 1) + (i === 0 || '/\\._- '.includes(t[i - 1]) ? 4 : 0);
      last = i; qi++;
    }
  }
  return qi < q.length ? null : { score, pos };
}
function highlightPositions(text, pos) {
  const set = new Set(pos);
  const frag = document.createDocumentFragment();
  let buf = '', on = false;
  const flush = () => { if (!buf) return; frag.append(on ? el('b', { text: buf }) : document.createTextNode(buf)); buf = ''; };
  [...text].forEach((ch, i) => { const h = set.has(i); if (h !== on) { flush(); on = h; } buf += ch; });
  flush();
  return frag;
}
/** Окно выбора со строкой поиска: find(запрос) → элементы, row(элемент) → содержимое строки, choose(элемент).
    Возвращает функцию перерисовки (данные подгрузились) */
function paletteOpen({ placeholder, hint, empty, find, row, choose }) {
  if ($('.palette-back')) return null;
  const back = el('div', { class: 'palette-back' });
  const input = el('input', { class: 'palette-input', placeholder, spellcheck: 'false', 'aria-label': placeholder });
  const list = el('div', { class: 'palette-list' });
  back.append(el('div', { class: 'palette' }, input, list, el('div', { class: 'palette-hint', text: hint })));
  $('#overlays').append(back);
  const was = document.activeElement;
  let items = [], sel = 0;
  const close = () => {
    back.remove();
    if (state.active && VIEW_WITH_EDITOR.has(state.active.viewMode)) editor.focus();
    else if (was && was.isConnected && was.focus) was.focus();
  };
  const pick = () => { const it = items[sel]; if (it) { close(); choose(it); } };
  const mark = () => { [...list.children].forEach((r, i) => r.classList.toggle('sel', i === sel)); const r = list.children[sel]; if (r && r.scrollIntoView) r.scrollIntoView({ block: 'nearest' }); };
  const render = () => {
    if (!back.isConnected) return;
    items = find(input.value.trim().toLowerCase());
    sel = clamp(sel, 0, Math.max(0, items.length - 1));
    list.innerHTML = '';
    if (!items.length) list.append(el('div', { class: 'palette-empty', text: typeof empty === 'function' ? empty() : empty }));
    items.forEach((it, i) => list.append(el('div', { class: 'palette-row', onclick: () => { sel = i; pick(); } }, ...row(it))));
    mark();
  };
  back.addEventListener('mousedown', e => { if (e.target === back) { e.preventDefault(); close(); } else if (e.target !== input) e.preventDefault(); });
  input.addEventListener('input', () => { sel = 0; render(); });
  input.addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key];
    if (step) { e.preventDefault(); sel = clamp(sel + step, 0, Math.max(0, items.length - 1)); mark(); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
  });
  render();
  input.focus();
  return render;
}
async function quickOpen() {
  const openTabs = state.tabs.map(t => ({ name: t.name, path: t.path || t.name, tab: t }));
  let index = [], loading = !!state.project;
  const render = paletteOpen({
    placeholder: state.project ? 'Начните вводить имя файла…' : 'Имя открытого файла…',
    hint: '↑↓ — выбор · Enter — открыть · Esc — закрыть',
    empty: () => loading ? 'Индексирую файлы проекта…' : state.project ? 'Ничего не найдено' : 'Откройте проект, чтобы искать по всем файлам',
    find: q => {
      const seen = new Set(), scored = [];
      for (const it of [...openTabs, ...index.map(f => ({ name: f.name, path: f.path, file: f }))]) {
        const key = (it.tab && it.tab.projectId == null ? 'tab:' + it.tab.id : it.path);
        if (seen.has(key)) continue; seen.add(key);
        if (!q) { scored.push({ it, score: it.tab ? 1000 : 0, npos: [] }); continue; }
        const mn = fuzzyMatch(q, it.name), mp = mn ? null : fuzzyMatch(q, it.path);
        if (!mn && !mp) continue;
        scored.push({ it, score: (mn ? mn.score * 2 + 50 : mp.score) + (it.tab ? 20 : 0) - it.path.length * 0.02, npos: mn ? mn.pos : [] });
      }
      return scored.sort((a, b) => b.score - a.score).slice(0, 80);
    },
    row: s => [
      el('span', { class: 'badge', text: badgeFor(s.it.name), style: { '--bc': `var(${colorVarFor(s.it.name)})` } }),
      el('span', { class: 'palette-name' }, highlightPositions(s.it.name, s.npos)),
      el('span', { class: 'palette-path', text: dirOf(s.it.path) }),
      s.it.tab ? el('span', { class: 'palette-tag', text: isDirty(s.it.tab) ? 'открыт ●' : 'открыт' }) : null],
    choose: s => s.it.tab ? activateTab(s.it.tab) : openFileHandle(s.it.file.handle, { path: s.it.file.path }),
  });
  if (render && loading) { index = await getFileIndex(); loading = false; render(); }
}
/** Палитра команд: все действия CodePad. Работает в любом виде, даже когда редактор скрыт */
function commandPalette() {
  const recent = LS.get('cmdRecent', []);
  const all = Object.values(CMD).filter(c => c.id !== 'palette' && c.label && (state.active || !c.needsTab));
  paletteOpen({
    placeholder: 'Что сделать? Например: сортировать, экспорт, тема',
    hint: '↑↓ — выбор · Enter — выполнить · Esc — закрыть',
    empty: 'Такой команды нет',
    find: q => {
      if (!q) return [...recent.map(id => all.find(c => c.id === id)).filter(Boolean), ...all.filter(c => !recent.includes(c.id))].map(c => ({ c, pos: [] }));
      const out = [];
      for (const c of all) {
        const l = c.label.toLowerCase(), at = l.indexOf(q), m = at < 0 && q.length > 2 ? fuzzyMatch(q, c.label) : null;
        if (at >= 0) out.push({ c, score: 1000 - at - l.length * 0.1 + (at === 0 || l[at - 1] === ' ' ? 200 : 0), pos: [...q].map((_, i) => at + i) });
        else if (m && m.score > q.length * 3) out.push({ c, score: m.score, pos: m.pos });
      }
      return out.sort((a, b) => b.score - a.score);
    },
    row: x => [el('span', { class: 'palette-name' }, highlightPositions(x.c.label, x.pos)), el('span', { class: 'flex1' }), el('span', { class: 'palette-tag', text: keyLabel(x.c.id) })],
    choose: x => { LS.set('cmdRecent', [x.c.id, ...recent.filter(id => id !== x.c.id)].slice(0, 6)); runCmd(x.c.id); },
  });
}
