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
async function runFindInFiles() {
  const q = $('#fifQuery').value;
  const out = $('#fifResults'), st = $('#fifStatus');
  if (!q) { out.innerHTML = ''; st.textContent = ''; return; }
  if (!state.project) { st.textContent = 'Сначала откройте проект.'; return; }
  let re;
  try { re = buildSearchRegex(q, { matchCase: $('#fifCase').classList.contains('on'), word: $('#fifWord').classList.contains('on'), regex: $('#fifRegex').classList.contains('on') }); }
  catch (e) { st.textContent = 'Ошибка в регулярном выражении: ' + e.message; return; }
  const mask = parseMask($('#fifMask').value);
  const token = ++fifToken;
  out.innerHTML = ''; st.textContent = 'Поиск…';
  let files = 0, matches = 0, scanned = 0, truncated = false;
  for await (const f of walkFiles(state.project.handle)) {
    if (token !== fifToken) return;
    if (!maskMatch(mask, f) || BINARY_EXT.has(extOf(f.name))) continue;
    scanned++;
    let text;
    const tab = findTabByPath(f.path);
    if (tab) text = tab.model.getValue();
    else {
      try {
        const file = await f.handle.getFile();
        if (file.size > 4 * 1024 * 1024) continue;
        const bytes = new Uint8Array(await file.arrayBuffer());
        const enc = detectEncoding(bytes, extOf(f.name));
        if (isProbablyBinary(bytes) && !enc.startsWith('utf-16')) continue;
        text = decodeBytes(bytes, enc);
      } catch { continue; }
    }
    const hits = searchText(text, re, 300);
    if (hits.length) { files++; matches += hits.length; out.append(fifGroup(f, hits)); }
    if (scanned % 25 === 0) { st.textContent = `Поиск… просмотрено файлов: ${scanned}`; await sleep(0); }
    if (matches >= 5000) { truncated = true; break; }
  }
  if (token !== fifToken) return;
  st.textContent = matches
    ? `${matches} ${plural(matches, 'совпадение', 'совпадения', 'совпадений')} в ${files} ${plural(files, 'файле', 'файлах', 'файлах')}${truncated ? ' (показаны первые 5000)' : ''}`
    : `Ничего не найдено (просмотрено файлов: ${scanned})`;
}
function fifGroup(f, hits) {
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
      class: 'fif-hit', title: h.text.trim().slice(0, 300),
      onclick: async () => {
        const t = await openFileByPath(f.path);
        if (t) { const r = new monaco.Range(h.line, h.col, h.line, h.col + h.len); editor.setSelection(r); editor.revealRangeInCenterIfOutsideViewport(r); editor.focus(); }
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
async function quickOpen() {
  if ($('.palette-back')) return;
  const back = el('div', { class: 'palette-back' });
  const input = el('input', { class: 'palette-input', placeholder: state.project ? 'Начните вводить имя файла…' : 'Имя открытого файла…', spellcheck: 'false' });
  const list = el('div', { class: 'palette-list' });
  const hint = el('div', { class: 'palette-hint', text: '↑↓ — выбор · Enter — открыть · Esc — закрыть' });
  const box = el('div', { class: 'palette' }, input, list, hint);
  back.append(box);
  $('#overlays').append(back);
  let items = [], sel = 0;
  const close = () => { back.remove(); if (editor && editor.getModel()) editor.focus(); };
  back.addEventListener('mousedown', e => { if (e.target === back) close(); });
  const openTabs = state.tabs.map(t => ({ name: t.name, path: t.path || t.name, tab: t }));
  let index = [];
  const render = () => {
    const q = input.value.trim().toLowerCase();
    const seen = new Set();
    const pool = [...openTabs, ...index.map(f => ({ name: f.name, path: f.path, file: f }))];
    const scored = [];
    for (const it of pool) {
      const key = (it.tab && it.tab.projectId == null ? 'tab:' + it.tab.id : it.path);
      if (seen.has(key)) continue; seen.add(key);
      if (!q) { scored.push({ it, score: it.tab ? 1000 : 0, npos: [] }); continue; }
      const mn = fuzzyMatch(q, it.name), mp = mn ? null : fuzzyMatch(q, it.path);
      if (!mn && !mp) continue;
      scored.push({ it, score: (mn ? mn.score * 2 + 50 : mp.score) + (it.tab ? 20 : 0) - it.path.length * 0.02, npos: mn ? mn.pos : [] });
    }
    scored.sort((a, b) => b.score - a.score);
    items = scored.slice(0, 80);
    sel = Math.min(sel, Math.max(0, items.length - 1));
    list.innerHTML = '';
    if (!items.length) list.append(el('div', { class: 'palette-empty', text: state.project ? 'Ничего не найдено' : 'Откройте проект, чтобы искать по всем файлам' }));
    items.forEach((s, i) => {
      const row = el('div', { class: 'palette-row' + (i === sel ? ' sel' : '') },
        el('span', { class: 'badge', text: badgeFor(s.it.name), style: { '--bc': `var(${colorVarFor(s.it.name)})` } }),
        el('span', { class: 'palette-name' }, highlightPositions(s.it.name, s.npos)),
        el('span', { class: 'palette-path', text: dirOf(s.it.path) }),
        s.it.tab ? el('span', { class: 'palette-tag', text: isDirty(s.it.tab) ? 'открыт ●' : 'открыт' }) : null);
      row.addEventListener('mousedown', e => { e.preventDefault(); sel = i; choose(); });
      list.append(row);
    });
    const r = list.children[sel]; if (r && r.scrollIntoView) r.scrollIntoView({ block: 'nearest' });
  };
  const choose = async () => {
    const s = items[sel]; if (!s) return;
    close();
    if (s.it.tab) activateTab(s.it.tab);
    else await openFileHandle(s.it.file.handle, { path: s.it.file.path });
  };
  input.addEventListener('input', () => { sel = 0; render(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); render(); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  render();
  input.focus();
  if (state.project) { list.prepend(el('div', { class: 'palette-empty', text: 'Индексирую файлы проекта…' })); index = await getFileIndex(); if (back.isConnected) render(); }
}
