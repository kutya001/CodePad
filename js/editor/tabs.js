/* ============================================================
   Вкладки: открытие, сохранение, закрытие, «грязные» строки,
   черновики, сессия, внешние изменения, автосохранение
   ============================================================ */
function isDirty(tab) { return !!tab && (tab.model.getAlternativeVersionId() !== tab.savedAlt || tab.metaDirty); }
function findTabByPath(path) {
  if (!path || !state.project) return null;
  return state.tabs.find(t => t.path === path && t.projectId === state.project.id) || null;
}
function findTabByModel(model) { return state.tabs.find(t => t.model === model) || null; }
function hashStr(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + ':' + s.length; }
/** Файл открыт без постоянного доступа (телефон, Firefox): вернуться к нему браузер не даст, поэтому храним и содержимое */
const tabIsPlain = t => !t.untitled && !t.handle && !t.projectId;
/** Черновик отдельного файла — по номеру файла (recentTouch), а не по имени: в разных папках бывают одинаковые имена */
function draftKey(tab) { return tab.untitled ? 'draft:u:' + tab.id : tabIsPlain(tab) ? 'draft:p:' + tab.id : tab.projectId ? 'draft:' + tab.projectId + ':' + (tab.path || tab.name) : 'draft:l:' + (tab.fileId || tab.id); }
const normEol = s => s.replace(/\r\n?/g, '\n');
function defaultViewMode(type) {
  if (type === 'md') return settings.mdMode;
  if (type === 'html') return settings.webMode;
  // стили и скрипты проекта — рядом со страницей, которая их подключает
  if ((type === 'css' || type === 'js') && state.project && settings.webMode !== 'editor') return 'split';
  return 'editor';
}
const VIEW_TYPES = new Set(['md', 'html', 'css', 'js']);
/** Режимы, в которых виден сам редактор Monaco (в «живом» Markdown и конструкторе он скрыт) */
const VIEW_WITH_EDITOR = new Set(['editor', 'split']);

function createTab(o) {
  const id = o.id || uid();
  const lang = o.lang || monacoLangFor(o.name);
  const uri = monaco.Uri.from({ scheme: 'codepad', path: '/' + id + '/' + o.name });
  const model = monaco.editor.createModel(o.text, lang, uri);
  model.setEOL(o.eol === 'CRLF' ? monaco.editor.EndOfLineSequence.CRLF : monaco.editor.EndOfLineSequence.LF);
  model.detectIndentation(settings.insertSpaces, settings.tabSize);
  const type = langToType(lang);
  const tab = {
    id, name: o.name, path: o.path || null, handle: o.handle || null, projectId: o.projectId || null,
    type, lang, model, encoding: o.encoding || 'utf-8', eol: o.eol || 'LF',
    savedAlt: model.getAlternativeVersionId(), savedText: model.getValue(), savedLines: null, metaDirty: false,
    lastModified: o.lastModified || 0, rawBytes: o.rawBytes || null, untitled: !!o.untitled,
    viewState: null, viewMode: o.viewMode || defaultViewMode(type), analysis: null, decoIds: [], goDecoIds: [],
    deleted: false, externalChange: null, _wasDirty: false, pinned: !!o.pinned, readOnly: false, auto: !!o.auto, langFixed: !!o.langFixed,
  };
  model.onDidChangeContent(() => onTabContentChange(tab));
  state.tabs.push(tab);
  return tab;
}
function setTabLanguage(tab, lang) {
  lang = lang || monacoLangFor(tab.name);
  tab.lang = lang; tab.type = langToType(lang);
  if (!VIEW_TYPES.has(tab.type)) tab.viewMode = 'editor';
  monaco.editor.setModelLanguage(tab.model, lang);
  monaco.editor.setModelMarkers(tab.model, 'codepad', []);
  tab.goDecoIds = tab.model.deltaDecorations(tab.goDecoIds, []);
  if (tab === state.active) { renderToolbar(); applyViewLayout(); analyzeActive(); updateStatus(); aiRenderContext(); }
}

async function readHandleText(handle) {
  const file = await handle.getFile();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const enc = detectEncoding(bytes, extOf(file.name));
  return { file, bytes, enc, text: decodeBytes(bytes, enc) };
}

/** Модуль VBA не в той кодировке, что ждёт VBE: вкладка помечается изменённой, сохранение переведёт файл */
function tabFixVbaEncoding(tab) {
  const was = tab.encoding, to = encodingForSave(tab.model.getValue(), was, extOf(tab.name), settings.vbaEncoding);
  if (to === was) return;
  tab.encoding = to;
  let ascii = true;
  for (const b of tab.rawBytes || []) if (b > 127) { ascii = false; break; }
  if (ascii) return; // без кириллицы байты файла те же
  tab.metaDirty = true;
  toast(`«${tab.name}» на диске в ${ENC_SHORT[was]} — при импорте в VBE будут «кракозябры». Сохраните файл (${kbd('Ctrl+S')}): он запишется в ${ENC_SHORT[to]}`, 'warn', 8000);
}

const tabOpening = new Map();
/** Открыть файл. Два быстрых щелчка по одному файлу дают одну вкладку */
async function openFileHandle(handle, o = {}) {
  if (!o.path || !state.project) return tabOpenHandle(handle, o);
  const key = state.project.id + ':' + o.path;
  if (tabOpening.has(key)) { const t = await tabOpening.get(key); if (t && o.activate !== false) activateTab(t); return t; }
  const p = tabOpenHandle(handle, o).finally(() => tabOpening.delete(key));
  tabOpening.set(key, p);
  return p;
}
async function tabOpenHandle(handle, o = {}) {
  const pid = o.path ? (state.project ? state.project.id : null) : null;
  for (const t of state.tabs) {
    let same = false;
    if (o.path && t.path) same = t.path === o.path && t.projectId === pid;
    else if (t.handle) { try { same = await t.handle.isSameEntry(handle); } catch { } }
    if (same) { if (o.activate !== false) activateTab(t); return t; }
  }
  let file;
  try { file = await handle.getFile(); }
  catch (e) {
    if (e.name === 'NotAllowedError' && await ensurePermission(handle, 'read')) file = await handle.getFile();
    else { toast('Не удалось открыть файл: ' + e.message, 'error'); return null; }
  }
  const ext = extOf(file.name);
  if (IMAGE_EXT.has(ext)) { previewImage(file); return null; }
  if (isOfficeName(file.name)) { await addinOpenFile(file, handle); return null; }
  if (BINARY_EXT.has(ext)) { toast(`«${file.name}» — двоичный файл, его нельзя открыть как текст`, 'warn'); return null; }
  if (file.size > 25 * 1024 * 1024) { toast(`Файл слишком большой (${fmtSize(file.size)})`, 'warn'); return null; }
  if (file.size > 5 * 1024 * 1024 && !(await confirmDialog('Большой файл', `«${file.name}» занимает ${fmtSize(file.size)}. Открыть? Редактор может работать медленнее.`, { okLabel: 'Открыть' }))) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const enc = detectEncoding(bytes, ext);
  if (isProbablyBinary(bytes) && !enc.startsWith('utf-16')) { toast(`«${file.name}» похож на двоичный файл и не будет открыт`, 'warn'); return null; }
  const text = decodeBytes(bytes, enc);
  const eol = detectEol(text) || fileDefaults(typeFor(file.name)).eol;
  const tab = createTab({ name: file.name, text, handle, path: o.path || null, projectId: pid, encoding: enc, eol, lastModified: file.lastModified, rawBytes: bytes });
  if (o.fileId) tab.fileId = o.fileId;
  await recentTouch(tab);
  let draft = await IDB.get(draftKey(tab));
  if (!draft && !pid) { // черновики прежних версий хранились по имени: берём, только если он от этого текста
    const old = await IDB.get('draft:x:' + tab.name);
    if (old && old.base === hashStr(normEol(tab.savedText))) { draft = old; IDB.del('draft:x:' + tab.name); }
  }
  if (draft && typeof draft.text === 'string' && normEol(draft.text) !== normEol(tab.savedText)) {
    tab.model.pushEditOperations([], [{ range: tab.model.getFullModelRange(), text: draft.text }], () => null);
    if (draft.encoding) tab.encoding = draft.encoding;
    const changed = draft.base && draft.base !== hashStr(normEol(tab.savedText));
    if (changed) tab.externalChange = { bytes, lastModified: file.lastModified }; // автосохранение не затрёт, спросим
    toast(changed
      ? `«${tab.name}»: восстановлен черновик, но файл тоже менялся — проверьте через «Сравнить с сохранённым»`
      : `«${tab.name}»: восстановлены несохранённые изменения`, changed ? 'warn' : 'info', 5000);
  }
  tabFixVbaEncoding(tab);
  if (o.activate !== false) activateTab(tab); else renderTabs();
  renderTreeMarks(); saveSessionSoon();
  return tab;
}
async function openFileByPath(path) {
  const t = findTabByPath(path);
  if (t) { activateTab(t); return t; }
  try { return await openFileHandle(await resolveFileHandle(path), { path }); }
  catch (e) { toast('Файл не найден: ' + path, 'error'); return null; }
}
async function openFileDialog() {
  if (window.showOpenFilePicker) {
    try {
      const opts = { multiple: true, id: 'codepad-open' };
      if (state.project && !state.project.handle.isVirtual) opts.startIn = state.project.handle;
      const hs = await window.showOpenFilePicker(opts);
      for (const h of hs) {
        let path = null;
        if (state.project && !state.project.handle.isVirtual) { try { const rel = await state.project.handle.resolve(h); if (rel) path = rel.join('/'); } catch { } }
        await openFileHandle(h, { path });
      }
    } catch (e) { if (e.name !== 'AbortError') toast('Не удалось открыть файл: ' + e.message, 'error'); }
    return;
  }
  for (const f of await pickFiles()) await openPlainFile(f);
}
async function openPlainFile(file) {
  if (isOfficeName(file.name)) { await addinOpenFile(file); return; }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const enc = detectEncoding(bytes, extOf(file.name));
  if (isProbablyBinary(bytes) && !enc.startsWith('utf-16')) { toast(`«${file.name}» — двоичный файл`, 'warn'); return; }
  const text = decodeBytes(bytes, enc);
  const t = createTab({ name: file.name, text, encoding: enc, eol: detectEol(text) || fileDefaults(typeFor(file.name)).eol, rawBytes: bytes });
  tabFixVbaEncoding(t);
  activateTab(t);
}
function newUntitled(type, text) {
  type = type || (state.active ? state.active.type : 'text');
  const ext = { sql: 'sql', md: 'md', json: 'json', vba: 'bas', html: 'html', css: 'css', js: 'js', text: 'txt' }[type] || 'txt';
  let n = 1;
  while (state.tabs.some(t => t.untitled && !tabIsBlank(t) && stemOf(t.name) === 'Новый ' + n)) n++;
  const name = `Новый ${n}.${ext}`;
  const d = fileDefaults(type);
  const init = text != null ? text : type === 'vba' ? 'Attribute VB_Name = "Module1"\nOption Explicit\n\n' : type === 'html' ? initialContentFor('page.html') : '';
  const t = createTab({ name, text: init, untitled: true, encoding: d.encoding, eol: d.eol });
  if (text) { t.savedAlt = -1; t._wasDirty = true; draftTimers.set(t.id, setTimeout(() => saveDraft(t), 0)); } // готовый текст ещё нигде не сохранён
  activateTab(t);
  if (text == null && type === 'vba') editor.setPosition({ lineNumber: 4, column: 1 });
  if (text == null && type === 'html') editor.setPosition({ lineNumber: 9, column: 5 });
  return t;
}

/** Стартовый файл, в котором ещё ничего не набрали */
function tabIsBlank(t) { return !!t && t.auto && t.untitled && !t.model.getValueLength(); }
function tabDrop(t) {
  const i = state.tabs.indexOf(t);
  if (i < 0) return;
  state.tabs.splice(i, 1);
  sideOnClose(t);
  setTimeout(() => t.model.dispose(), 0);
}
/** Файлов нет — открываем чистый лист, как Notepad++ */
function openBlank() { const t = newUntitled('text', ''); t.auto = true; return t; }

function activateTab(tab, { focus = true } = {}) {
  if (!tab || !editor) return;
  const prev = state.active;
  if (prev && prev !== tab && editor.getModel() === prev.model) {
    prev.viewState = editor.saveViewState();
    if (settings.autosave === 'blur' && prev.handle && isDirty(prev)) saveTab(prev, { quiet: true });
  }
  state.active = tab;
  // пустой стартовый файл не нужен, как только открыли другой
  if (prev && prev !== tab && tabIsBlank(prev)) tabDrop(prev);
  closeDiff(true);
  if (editor.getModel() !== tab.model) editor.setModel(tab.model);
  editor.updateOptions({ readOnly: !!tab.readOnly });
  if (tab.viewState) editor.restoreViewState(tab.viewState);
  else if (tab.restorePos) {
    const p = tab.restorePos; tab.restorePos = null;
    editor.setPosition({ lineNumber: p.line || 1, column: p.col || 1 });
    if (p.top) editor.setScrollTop(p.top); else editor.revealLineInCenterIfOutsideViewport(p.line || 1);
  }
  hideWelcome();
  if (tab.type === 'html' && tab.path) state.webPage = tab.path;
  renderTabs(); renderToolbar(); applyViewLayout(); analyzeActive(); renderTreeMarks(); updateStatus(); updateTitle();
  updateDirtyDiff(tab);
  aiRenderContext();
  if (tab.externalChange) showNotice(tab, 'changed'); else if (tab.deleted) showNotice(tab, 'deleted'); else hideNotice();
  // на телефоне не открываем клавиатуру сами
  if (focus && VIEW_WITH_EDITOR.has(tab.viewMode) && !document.body.classList.contains('phone')) editor.focus();
  saveSessionSoon();
  checkExternal(tab);
  const at = $('#tabbar .tab.active'); if (at) at.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** Новый файл без типа: по набранному или вставленному тексту сами понимаем, что это — SQL, VBA, JSON… */
const tabDetectSoon = debounce(tab => {
  if (!state.tabs.includes(tab) || !tab.untitled || tab.type !== 'text' || tab.langFixed) return;
  const type = smartDetectType(tab.model.getValue().slice(0, 20000));
  if (!type) return;
  const ext = { sql: 'sql', md: 'md', json: 'json', vba: 'bas', html: 'html', css: 'css', js: 'js' }[type], name = tab.name;
  if (/\.txt$/.test(name)) tab.name = stemOf(name) + '.' + ext;
  tab.langFixed = true;
  const mode = tab.viewMode;
  setTabLanguage(tab, monacoLangFor('x.' + ext));
  tab.viewMode = mode;
  renderTabs(); updateTitle(); saveSessionSoon();
  setStatusFlash(`Похоже на ${TYPES[type].label} — включена подсветка`, 'ok');
}, 500);
const draftTimers = new Map();
function onTabContentChange(tab) {
  const dirty = isDirty(tab);
  if (tab._wasDirty !== dirty) { tab._wasDirty = dirty; renderTabs(); renderTreeMarks(); updateTitle(); }
  if (tab.untitled && tab.type === 'text' && !tab.langFixed) tabDetectSoon(tab);
  if (tab === state.active) { analyzeSoon(); dirtyDiffSoon(); updateStatusSoon(); if (tab.type === 'md') mdPreviewSoon(); if (tab.viewMode === 'live') mdLiveOnChange(tab); else if (tab.viewMode === 'design') designOnChange(tab); aiContextSoon(); }
  webOnContentChange(tab);
  clearTimeout(draftTimers.get(tab.id));
  draftTimers.set(tab.id, setTimeout(() => saveDraft(tab), 1200));
  if (settings.autosave === 'delay' && tab.handle && dirty) {
    clearTimeout(tab._autoT); tab._autoT = setTimeout(() => { if (isDirty(tab)) saveTab(tab, { quiet: true }); }, 1500);
  }
}
/** Окно закрывают или прячут (на телефоне его могут выгрузить) — черновики пишем сразу, не дожидаясь таймера */
function draftsFlush() {
  for (const t of state.tabs) if (draftTimers.has(t.id)) { clearTimeout(draftTimers.get(t.id)); saveDraft(t); }
  saveSessionSoon(); saveSessionSoon.flush();
}
async function saveDraft(tab) {
  draftTimers.delete(tab.id);
  if (!state.tabs.includes(tab) || tab.tour) return;
  if (!isDirty(tab)) { await IDB.del(draftKey(tab)); return; }
  const text = tab.model.getValue();
  if (text.length > 5 * 1024 * 1024) return;
  await IDB.set(draftKey(tab), { v: 2, text, base: hashStr(normEol(tab.savedText)), time: Date.now(), name: tab.name, encoding: tab.encoding, eol: tab.eol });
  if (tab.untitled) saveSessionSoon();
}

/* ---------- Подсветка изменённых строк (алгоритм Майерса) ---------- */
function myersOps(A, B, maxD) {
  const N = A.length, M = B.length, MAX = N + M, off = MAX + 1;
  const V = new Int32Array(2 * MAX + 3);
  const trace = [];
  for (let d = 0; d <= Math.min(MAX, maxD); d++) {
    for (let k = -d; k <= d; k += 2) {
      let x = (k === -d || (k !== d && V[off + k - 1] < V[off + k + 1])) ? V[off + k + 1] : V[off + k - 1] + 1;
      let y = x - k;
      while (x < N && y < M && A[x] === B[y]) { x++; y++; }
      V[off + k] = x;
      if (x >= N && y >= M) {
        const ops = [];
        let cx = N, cy = M;
        for (let dd = d; dd > 0; dd--) {
          const Vp = trace[dd - 1], kk = cx - cy, get = q => Vp[q + dd - 1];
          const pk = (kk === -dd || (kk !== dd && get(kk - 1) < get(kk + 1))) ? kk + 1 : kk - 1;
          const px = get(pk), py = px - pk;
          while (cx > px && cy > py) { cx--; cy--; }
          ops.push(cx === px ? { t: 'i', x: px, y: py } : { t: 'd', x: px, y: py });
          cx = px; cy = py;
        }
        return ops.reverse();
      }
    }
    trace.push(V.slice(off - d, off + d + 1));
  }
  return null;
}
function lineDiff(a, b) {
  const na = a.length, nb = b.length;
  let s = 0;
  while (s < na && s < nb && a[s] === b[s]) s++;
  let ea = na, eb = nb;
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
  if (s === ea && s === eb) return [];
  const A = a.slice(s, ea), B = b.slice(s, eb);
  if (!A.length) return [{ start: s + 1, end: eb, kind: 'add' }];
  if (!B.length) return [{ start: Math.max(1, s), end: Math.max(1, s), kind: 'del' }];
  const ops = myersOps(A, B, 700);
  if (!ops) return [{ start: s + 1, end: eb, kind: 'mod' }];
  const res = [];
  for (let i = 0; i < ops.length;) {
    let x = ops[i].x, y = ops[i].y, dels = 0;
    const ins = [];
    let j = i;
    while (j < ops.length && ops[j].x === x && ops[j].y === y) {
      if (ops[j].t === 'd') { dels++; x++; } else { ins.push(y); y++; }
      j++;
    }
    if (ins.length) res.push({ start: s + ins[0] + 1, end: s + ins[ins.length - 1] + 1, kind: dels ? 'mod' : 'add' });
    else res.push({ start: Math.max(1, s + ops[i].y), end: Math.max(1, s + ops[i].y), kind: 'del' });
    i = j;
  }
  return res;
}
const DD_COLORS = { add: '#3fb950', mod: '#d29922', del: '#f85149' };
function updateDirtyDiff(tab) {
  if (!tab || !state.tabs.includes(tab)) return;
  let marks = [];
  if (tab.model.getValueLength() < 3 * 1024 * 1024 && !tab.untitled) {
    if (!tab.savedLines) tab.savedLines = tab.savedText.split(/\r\n|\r|\n/);
    marks = isDirty(tab) || tab.model.getAlternativeVersionId() !== tab.savedAlt ? lineDiff(tab.savedLines, tab.model.getLinesContent()) : [];
  }
  const decos = marks.map(m => ({
    range: new monaco.Range(m.start, 1, m.end, 1),
    options: {
      isWholeLine: true, linesDecorationsClassName: 'dd-' + m.kind,
      overviewRuler: { color: DD_COLORS[m.kind], position: monaco.editor.OverviewRulerLane.Left },
      minimap: { color: DD_COLORS[m.kind], position: monaco.editor.MinimapPosition.Gutter },
    }
  }));
  tab.decoIds = tab.model.deltaDecorations(tab.decoIds, decos);
}
const dirtyDiffSoon = debounce(() => updateDirtyDiff(state.active), 250);

/* ---------- Сохранение ---------- */
function pickerTypes(tab) {
  const map = {
    sql: [{ description: 'SQL-скрипт', accept: { 'text/plain': ['.sql'] } }],
    md: [{ description: 'Markdown', accept: { 'text/markdown': ['.md', '.markdown'] } }],
    json: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }],
    vba: [{ description: 'Модуль VBA', accept: { 'text/plain': ['.bas', '.cls', '.frm', '.vbs'] } }],
    html: [{ description: 'Веб-страница', accept: { 'text/html': ['.html', '.htm'] } }],
    css: [{ description: 'Стили CSS', accept: { 'text/css': ['.css'] } }],
    js: [{ description: 'JavaScript', accept: { 'text/javascript': ['.js', '.mjs'] } }],
  };
  return map[tab.type];
}
/** Куда сохранить новый файл, если открыт проект: путь в проекте или «на компьютер» */
async function askProjectPath(tab, as) {
  const def = tab.path || (tab.untitled ? tab.name.replace(/^Новый (\d+)/, 'новый$1') : tab.name);
  const extra = window.showSaveFilePicker ? [{ label: 'На компьютер…', value: '__disk__' }] : [];
  for (; ;) {
    const r = await promptDialog(as ? 'Сохранить как' : 'Сохранить в проект', `Путь в проекте «${state.project.name}»:`, def,
      { selectBase: true, validate: validatePath, okLabel: 'Сохранить', extraButtons: extra, hint: 'Можно указать папку: css/style.css. Недостающие папки будут созданы.' });
    if (!r || r === '__disk__') return r;
    const path = normalizePath(r);
    const other = findTabByPath(path);
    if (other && other !== tab) { toast(`«${path}» уже открыт в другой вкладке — выберите другое имя`, 'warn'); continue; }
    const parent = await resolveDirHandle(dirOf(path), true);
    if (path !== tab.path && await entryExists(parent, baseName(path)) &&
      !(await confirmDialog('Файл уже есть', `«${path}» уже существует. Заменить его?`, { okLabel: 'Заменить', danger: true }))) continue;
    return { path, handle: await parent.getFileHandle(baseName(path), { create: true }) };
  }
}
async function saveTab(tab, { as = false, quiet = false } = {}) {
  if (!tab) return false;
  let handle = tab.handle, projPath = undefined;
  const oldKey = draftKey(tab);
  if (as || !handle) {
    if (quiet) return false;
    let r = null;
    if (state.project) {
      try { r = await askProjectPath(tab, as); } catch (e) { toast('Не удалось подготовить файл: ' + e.message, 'error'); return false; }
      if (!r) return false;
      if (r !== '__disk__') { handle = r.handle; projPath = r.path; }
    }
    if (!state.project || r === '__disk__') {
      if (!window.showSaveFilePicker) {
        const text = tab.model.getValue();
        downloadBlob(tab.name, new Blob([encodeText(text, tab.encoding).bytes]));
        markSaved(tab, text, null);
        toast(`«${tab.name}» скачан. Чтобы сохранять прямо в папку, откройте CodePad в Chrome или Edge`, 'info', 6000);
        return true;
      }
      try {
        const opts = { suggestedName: tab.name, id: 'codepad-save' };
        const types = pickerTypes(tab); if (types) opts.types = types;
        if (state.project && !state.project.handle.isVirtual) opts.startIn = state.project.handle; else if (tab.handle && !tab.handle.isVirtual) opts.startIn = tab.handle;
        handle = await window.showSaveFilePicker(opts);
      } catch (e) { if (e.name !== 'AbortError') toast('Не удалось сохранить: ' + e.message, 'error'); return false; }
    }
  }
  const isNew = handle !== tab.handle;
  if (isNew && tab.type === 'vba' && /^[A-Za-zЀ-ӿ][\wЀ-ӿ]*$/.test(stemOf(handle.name))) {
    const m = tab.model, first = m.getLineCount() ? m.getLineContent(1) : '';
    if (/^Attribute\s+VB_Name\s*=\s*"Module1"\s*$/i.test(first))
      m.pushEditOperations([], [{ range: new monaco.Range(1, 1, 1, first.length + 1), text: `Attribute VB_Name = "${stemOf(handle.name)}"` }], () => null);
  }
  if (!isNew && tab.lastModified) {
    if (!tab.externalChange) await checkExternal(tab);
    if (quiet && (tab.externalChange || tab.deleted)) return false;
    if (tab.externalChange && !(await confirmDialog('Файл изменён другой программой', `«${tab.name}» изменился на диске. Записать вашу версию поверх?`, { okLabel: 'Записать', danger: true }))) return false;
  }
  const text = tab.model.getValue(), alt = tab.model.getAlternativeVersionId(); // пока идёт запись, могут печатать дальше
  const bad = unencodableChars(text, tab.encoding);
  if (bad.length) {
    if (quiet) { setStatusFlash(`Автосохранение пропущено: в тексте есть символы вне ${ENC_SHORT[tab.encoding]}`, 'warn'); return false; }
    const r = await choiceDialog('Символы не помещаются в кодировку',
      `В тексте есть символы, которых нет в кодировке ${ENC_SHORT[tab.encoding]}: ${bad.join(' ')}\nПри сохранении они превратятся в «?». VBE на русской Windows ожидает Windows-1251.`,
      [{ label: 'Отмена', value: null }, { spacer: true }, { label: 'Сохранить в UTF-8', value: 'utf8' }, { label: 'Сохранить как есть', value: 'keep', primary: true }]);
    if (!r) return false;
    if (r === 'utf8') tab.encoding = 'utf-8';
  }
  const { bytes } = encodeText(text, tab.encoding);
  try { await writeHandle(handle, bytes); }
  catch (e) { toast('Ошибка записи: ' + e.message, 'error'); return false; }
  if (isNew) {
    const wasUntitled = tab.untitled;
    tab.handle = handle; tab.untitled = false;
    if (handle.name !== tab.name) { tab.name = handle.name; setTabLanguage(tab); }
    tab.path = null; tab.projectId = null;
    if (projPath !== undefined) { tab.path = projPath; tab.projectId = state.project.id; }
    else if (state.project && !state.project.handle.isVirtual) { try { const rel = await state.project.handle.resolve(handle); if (rel) { tab.path = rel.join('/'); tab.projectId = state.project.id; } } catch { } }
    if (wasUntitled) IDB.del('draft:u:' + tab.id);
    tab.fileId = null; await recentTouch(tab);
  }
  try { tab.lastModified = (await handle.getFile()).lastModified; } catch { }
  if (!state.tabs.includes(tab)) return true; // вкладку закрыли, пока шла запись
  markSaved(tab, text, bytes, alt);
  if (oldKey !== draftKey(tab)) { IDB.del(oldKey); IDB.del('plain:' + tab.id); }
  if (isNew && tab.path) await treeAfterWrite(tab.path);
  if (tab.type === 'sql' && state.project) indexProjectSqlSoon();
  if (tab.type === 'html' && tab.path) state.webPage = tab.path;
  if (quiet) setStatusFlash('Автосохранено: ' + tab.name, 'ok');
  else toast('Сохранено: ' + tab.name, 'ok', 1500);
  saveSessionSoon();
  return true;
}
function markSaved(tab, text, bytes, alt = tab.model.getAlternativeVersionId()) {
  if (bytes && tail.tab !== tab) histAdd(tab, tab.savedText, text);
  tab.savedAlt = alt;
  tab.savedText = text; tab.savedLines = null; tab.metaDirty = false; tab._wasDirty = isDirty(tab);
  if (bytes) tab.rawBytes = bytes;
  tab.externalChange = null; tab.deleted = false;
  clearTimeout(draftTimers.get(tab.id)); draftTimers.delete(tab.id);
  if (isDirty(tab)) {
    saveDraft(tab);
    if (settings.autosave === 'delay' && tab.handle) { clearTimeout(tab._autoT); tab._autoT = setTimeout(() => { if (isDirty(tab)) saveTab(tab, { quiet: true }); }, 1500); }
  } else IDB.del(draftKey(tab));
  renderTabs(); renderTreeMarks(); updateStatus(); updateTitle();
  if (tab === state.active) { updateDirtyDiff(tab); hideNotice(); }
  if (git.link && tab.projectId && state.project && tab.projectId === state.project.id) gitStatusSoon();
}
async function saveAll() {
  let n = 0;
  for (const t of state.tabs.slice()) if (isDirty(t)) { activateTab(t, { focus: false }); if (await saveTab(t)) n++; else break; }
  if (!n) toast('Нет несохранённых файлов', 'info', 1400);
}

/* ---------- Закрытие ---------- */
async function closeTab(tab, { force = false } = {}) {
  if (!tab || !state.tabs.includes(tab)) return true;
  if (tabIsBlank(tab) && state.tabs.length === 1) return true;
  if (!force && isDirty(tab) && !(tab.untitled && !tab.model.getValueLength())) {
    if (state.active !== tab) activateTab(tab);
    const r = await choiceDialog('Несохранённые изменения', `Сохранить изменения в «${tab.name}» перед закрытием?`,
      [{ label: 'Отмена', value: null }, { spacer: true }, { label: 'Не сохранять', value: 'discard', danger: true }, { label: 'Сохранить', value: 'save', primary: true }]);
    if (!r) return false;
    if (r === 'save' && !(await saveTab(tab))) return false;
  }
  const idx = state.tabs.indexOf(tab);
  if (idx < 0) return true; // уже закрыта, пока ждали ответа или записи
  if (!tabIsBlank(tab) && !tab.tour) {
    state.closed.push(Object.assign({ name: tab.name, path: tab.path, projectId: tab.projectId, handle: tab.handle, lang: tab.lang, encoding: tab.encoding, eol: tab.eol, text: tab.untitled || !tab.handle ? tab.model.getValue() : null }, tabPlace(tab)));
    if (state.closed.length > 20) state.closed.shift();
  }
  sideOnClose(tab); diffOnClose(tab);
  IDB.del('plain:' + tab.id);
  state.tabs.splice(idx, 1);
  clearTimeout(draftTimers.get(tab.id));
  IDB.del(draftKey(tab));
  if (state.active === tab) {
    state.active = null;
    const next = state.tabs[idx] || state.tabs[idx - 1];
    if (next) activateTab(next);
    else openBlank();
  }
  tab.model.dispose();
  renderTabs(); renderTreeMarks(); saveSessionSoon(); updateTitle();
  return true;
}
async function closeTabs(list) { for (const t of list) if (!(await closeTab(t))) return false; return true; }

/* ---------- Сессия ---------- */
/** Место в файле и вид вкладки — чтобы вернуть всё как было */
function tabPlace(t) {
  const vs = t === state.active && editor.getModel() === t.model ? editor.saveViewState() : t.viewState;
  const pos = vs && vs.cursorState && vs.cursorState[0] && vs.cursorState[0].position;
  return { line: pos ? pos.lineNumber : 1, col: pos ? pos.column : 1, top: vs && vs.viewState ? vs.viewState.scrollTop : 0, viewMode: t.viewMode, pinned: !!t.pinned, bm: bmLines(t) };
}
function tabRestorePlace(tab, p) {
  tab.viewMode = (VIEW_TYPES.has(tab.type) && (p.viewMode || p.mdMode)) || tab.viewMode;
  tab.restorePos = p; tab.pinned = !!p.pinned;
  if (p.bm && p.bm.length) bmSet(tab, p.bm);
}
/** Отдельные файлы с диска из прошлого сеанса. Браузер может снова спросить доступ — тогда нужна кнопка */
async function restoreLoose() {
  const list = (await IDB.get('looseFiles')) || [];
  const open = async (items, ask) => {
    const wait = [];
    let target = null;
    for (const x of items) {
      if (!x.handle || !(await ensurePermission(x.handle, 'readwrite', ask).catch(() => false))) { wait.push(x); continue; }
      const tab = await openFileHandle(x.handle, { activate: false, fileId: x.fileId });
      if (!tab) continue;
      tabRestorePlace(tab, x);
      if (x.active || !target) target = tab;
    }
    if (target && (ask || !state.active || tabIsBlank(state.active))) activateTab(target); else renderTabs();
    return wait;
  };
  state.looseWait = list; // пока не открыты — остаются в списке сеанса
  const wait = await open(list, false);
  state.looseWait = wait;
  saveSessionSoon();
  if (!wait.length) return;
  const n = $('#notice');
  n.innerHTML = ''; n.className = 'notice notice-info'; n.hidden = false;
  n.append(el('span', { class: 'notice-ic', html: icon('clock') }),
    el('span', { class: 'notice-text', text: 'В прошлый раз были открыты: ' + wait.slice(0, 4).map(x => x.name).join(', ') + (wait.length > 4 ? ` и ещё ${wait.length - 4}` : '') }),
    el('button', { class: 'btn btn-sm btn-primary', type: 'button', text: 'Открыть снова', onclick: async () => { hideNotice(); state.looseWait = await open(wait, true); saveSessionSoon(); } }),
    el('button', { class: 'btn btn-sm', type: 'button', text: 'Не нужно', onclick: () => { hideNotice(); state.looseWait = []; saveSessionSoon(); } }));
}
function sessionData() {
  const tabs = [];
  for (const t of state.tabs) {
    if (t.untitled || !t.path || !state.project || t.projectId !== state.project.id) continue;
    tabs.push(Object.assign({ path: t.path }, tabPlace(t)));
  }
  return { tabs, active: state.active && state.active.path, expanded: expandedPaths(), webPage: state.webPage };
}
const saveSessionSoon = debounce(async () => {
  if (state.project && !state.closing) await updateRecentSession(state.project.id, sessionData());
  for (const t of state.tabs) if (tabIsPlain(t) && t._plain !== t.savedText && t.savedText.length < 5 * 1024 * 1024) { await IDB.set('plain:' + t.id, { text: t.savedText }); t._plain = t.savedText; }
  await IDB.set('untitled', state.tabs.filter(t => (t.untitled || tabIsPlain(t)) && !t.tour).map(t => ({ id: t.id, plain: tabIsPlain(t), name: t.name, encoding: t.encoding, eol: t.eol, viewMode: t.viewMode, lang: t.lang, langFixed: t.langFixed, pinned: t.pinned })));
  if (!state.looseWait) return; // прошлый список ещё не прочитан (restoreLoose) — не затираем
  const open = state.tabs.filter(t => t.handle && !t.projectId && !t.handle.isVirtual).map(t => Object.assign({ handle: t.handle, name: t.name, fileId: t.fileId, active: t === state.active }, tabPlace(t)));
  const wait = [];
  for (const x of state.looseWait) { let same = false; for (const o of open) if (o.name === x.name && await o.handle.isSameEntry(x.handle).catch(() => false)) same = true; if (!same) wait.push(x); }
  await IDB.set('looseFiles', [...open, ...wait]);
}, 700);
async function restoreSession(s) {
  for (const p of s.expanded || []) await expandPath(p);
  renderTree();
  if (s.webPage) state.webPage = s.webPage;
  let target = null;
  for (const t of s.tabs || []) {
    let h; try { h = await resolveFileHandle(t.path); } catch { continue; }
    const tab = await openFileHandle(h, { path: t.path, activate: false });
    if (!tab) continue;
    tabRestorePlace(tab, t);
    if (t.path === s.active) target = tab;
  }
  target = target || state.tabs[state.tabs.length - 1];
  if (target) activateTab(target);
}
async function restoreUntitled() {
  const list = (await IDB.get('untitled')) || [], known = new Set(list.map(u => 'draft:u:' + u.id));
  // новые файлы другого окна CodePad: в списке их нет, а черновик есть
  for (const [k, d] of await IDB.entries('draft:u:').catch(() => [])) if (d && d.v === 2 && d.text && !known.has(k)) list.push({ id: k.slice(8), name: d.name, encoding: d.encoding, eol: d.eol });
  let last = null;
  for (const u of list) {
    const d = await IDB.get((u.plain ? 'draft:p:' : 'draft:u:') + u.id), p = u.plain ? await IDB.get('plain:' + u.id) : null;
    if (u.plain ? !p : !d || !d.text) continue;
    const t = createTab({ id: u.id, name: u.name, text: p ? p.text : '', untitled: !u.plain, encoding: u.encoding, eol: u.eol, viewMode: u.viewMode || u.mdMode, lang: u.lang, langFixed: u.langFixed, pinned: u.pinned });
    if (d && d.text != null) { t.model.pushEditOperations([], [{ range: t.model.getFullModelRange(), text: d.text }], () => null); t._wasDirty = true; }
    last = t;
  }
  if (last) { renderTabs(); activateTab(last); }
}

/* ---------- Изменения файла на диске ---------- */
async function checkExternal(tab) {
  if (!tab || !tab.handle || tab._checking || !state.tabs.includes(tab)) return;
  tab._checking = true;
  try {
    let file;
    try { file = await tab.handle.getFile(); }
    catch (e) {
      if (e.name === 'NotFoundError' && !tab.deleted) { tab.deleted = true; renderTabs(); if (tab === state.active) showNotice(tab, 'deleted'); }
      return;
    }
    if (tab.deleted) { tab.deleted = false; renderTabs(); if (tab === state.active) hideNotice(); }
    if (!tab.lastModified || file.lastModified === tab.lastModified) return;
    if (tab.externalChange && tab.externalChange.lastModified === file.lastModified) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const text = decodeBytes(bytes, detectEncoding(bytes, extOf(file.name)));
    if (normEol(text) === normEol(tab.savedText)) { tab.lastModified = file.lastModified; return; }
    if (!isDirty(tab)) { reloadTabFromBytes(tab, bytes, file.lastModified); toast(`«${tab.name}» обновлён с диска`, 'info', 2200); }
    else { tab.externalChange = { bytes, lastModified: file.lastModified }; renderTabs(); if (tab === state.active) showNotice(tab, 'changed'); }
  } finally { tab._checking = false; }
}
function reloadTabFromBytes(tab, bytes, lastModified, enc) {
  const auto = !enc;
  enc = enc || detectEncoding(bytes, extOf(tab.name));
  const text = decodeBytes(bytes, enc);
  tab.encoding = enc;
  const eol = detectEol(text); if (eol) { tab.eol = eol; tab.model.setEOL(eol === 'CRLF' ? 1 : 0); }
  // заменяются только изменившиеся строки: курсор и закладки остаются у своего текста
  const ed = mdMinEdit(tab.model.getLinesContent(), text.split(/\r\n|\r|\n/));
  if (ed) {
    const pos = tab === state.active ? editor.getPosition() : null, [l1, c1, l2, c2] = ed.range;
    const inside = pos && (pos.lineNumber > l1 || pos.lineNumber === l1 && pos.column > c1) && (pos.lineNumber < l2 || pos.lineNumber === l2 && pos.column < c2);
    const vs = inside ? editor.saveViewState() : null;
    tab._reloading = true;
    try { tab.model.pushEditOperations([], [{ range: new monaco.Range(l1, c1, l2, c2), text: ed.text }], () => null); } finally { tab._reloading = false; }
    if (vs) editor.restoreViewState(vs);
  }
  if (lastModified) tab.lastModified = lastModified;
  markSaved(tab, tab.model.getValue(), bytes);
  if (auto) { tabFixVbaEncoding(tab); renderTabs(); updateStatus(); }
  if (tab === state.active) analyzeActive();
}
async function checkAllExternal() { for (const t of state.tabs.slice()) await checkExternal(t); }

function showNotice(tab, kind) {
  const n = $('#notice');
  n.innerHTML = '';
  n.className = 'notice notice-' + (kind === 'deleted' ? 'error' : 'warn');
  if (kind === 'changed') {
    n.append(el('span', { class: 'notice-ic', html: icon('alert') }),
      el('span', { class: 'notice-text', text: `«${tab.name}» изменён другой программой, а здесь есть несохранённые правки.` }),
      el('button', { class: 'btn btn-sm', text: 'Сравнить', onclick: () => openDiff({ kind: 'bytes', bytes: tab.externalChange.bytes, tab, title: tab.name + ' — на диске' }, { kind: 'tab', tab, title: tab.name + ' — здесь' }) }),
      el('button', { class: 'btn btn-sm', text: 'Загрузить с диска', onclick: () => { const x = tab.externalChange; reloadTabFromBytes(tab, x.bytes, x.lastModified); hideNotice(); } }),
      el('button', { class: 'btn btn-sm btn-primary', text: 'Оставить мою версию', onclick: () => { tab.lastModified = tab.externalChange.lastModified; tab.externalChange = null; renderTabs(); hideNotice(); } }));
  } else {
    n.append(el('span', { class: 'notice-ic', html: icon('error') }),
      el('span', { class: 'notice-text', text: `«${tab.name}» удалён или перемещён.` }),
      el('button', { class: 'btn btn-sm btn-primary', text: 'Сохранить заново', onclick: async () => {
        if (tab.path && state.project && tab.projectId === state.project.id) {
          try { tab.handle = await (await resolveDirHandle(dirOf(tab.path), true)).getFileHandle(baseName(tab.path), { create: true }); } catch (e) { toast(e.message, 'error'); return; }
        }
        tab.metaDirty = true;
        if (await saveTab(tab)) { hideNotice(); if (tab.path) treeAfterWrite(tab.path); }
      } }),
      el('button', { class: 'btn btn-sm', text: 'Сохранить как…', onclick: () => saveTab(tab, { as: true }) }),
      el('button', { class: 'btn btn-sm', text: 'Закрыть вкладку', onclick: () => closeTab(tab) }));
  }
  n.hidden = false;
}
function hideNotice() { const n = $('#notice'); n.hidden = true; n.innerHTML = ''; }
