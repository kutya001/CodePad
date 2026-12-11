/* ============================================================
   Состояние, настройки, проект (папка на диске или проект в браузере),
   дерево файлов, операции с файлами, поиск по проекту, быстрый переход
   ============================================================ */
const DEFAULT_SETTINGS = {
  theme: 'dark', fontSize: 14, fontFamily: "Consolas, 'Cascadia Code', 'JetBrains Mono', 'Courier New', monospace",
  wordWrap: false, minimap: true, whitespace: false, stickyScroll: true, tabSize: 4, insertSpaces: true,
  autosave: 'off', sqlKeywordCase: 'upper', sqlIndent: '4', sqlCommas: 'trailing', sqlLogical: 'before',
  jsonIndent: '2', mdMode: 'split', webMode: 'split', webAutoRefresh: true, emmet: true,
  vbaEncoding: 'windows-1251', defaultEol: 'LF',
  sidebar: true, rightPanel: true, rightTab: 'outline', sidebarW: 260, rightW: 320, mdSplit: 0.5, treeFilter: 'all', consoleH: 180,
};
let settings = Object.assign({}, DEFAULT_SETTINGS, LS.get('settings', {}));
function saveSettings() { LS.set('settings', settings); }

const state = { project: null, tabs: [], active: null, fileIndex: null, untitledN: 1, sqlNames: null, sqlNamesVer: 0, webPage: null };
let editor = null;

const IGNORED_DIRS = new Set(['node_modules', '.git', '.svn', '.hg', '__pycache__', '.venv', 'venv', '.idea', '.vs']);

function makeNode(name, kind, handle, parent) {
  return { name, kind, handle, parent, path: parent ? (parent.path ? parent.path + '/' + name : name) : '', children: null, expanded: false };
}
async function loadChildren(node) {
  const items = [];
  try { for await (const [name, h] of node.handle.entries()) items.push(makeNode(name, h.kind, h, node)); }
  catch (e) { toast('Не удалось прочитать папку: ' + e.message, 'error'); }
  const old = new Map((node.children || []).map(c => [c.name, c]));
  for (const it of items) { const o = old.get(it.name); if (o && o.kind === it.kind && it.kind === 'directory') { it.expanded = o.expanded; it.children = o.children; for (const c of it.children || []) c.parent = it; } }
  items.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'directory' ? -1 : 1) || a.name.localeCompare(b.name, 'ru', { numeric: true, sensitivity: 'base' }));
  node.children = items;
  return items;
}
async function ensurePermission(handle, mode = 'readwrite', request = true) {
  if (!handle || !handle.queryPermission) return true;
  const o = { mode };
  try { if (await handle.queryPermission(o) === 'granted') return true; } catch { }
  if (!request) return false;
  try { return (await handle.requestPermission(o)) === 'granted'; } catch { return false; }
}
async function writeHandle(handle, bytes) {
  if (!(await ensurePermission(handle, 'readwrite'))) throw new Error('нет разрешения на запись');
  const w = await handle.createWritable();
  await w.write(bytes); await w.close();
}
async function entryExists(dir, name) {
  try { await dir.getFileHandle(name); return true; }
  catch (e) {
    if (e.name === 'TypeMismatchError') return true;
    try { await dir.getDirectoryHandle(name); return true; } catch (e2) { return e2.name === 'TypeMismatchError'; }
  }
}
async function resolveDirHandle(path, create = false) {
  let dir = state.project.handle;
  for (const s of path.split('/').filter(Boolean)) dir = await dir.getDirectoryHandle(s, { create });
  return dir;
}
async function resolveFileHandle(path) {
  if (!state.project) throw new Error('Проект не открыт');
  const segs = path.split('/');
  const dir = await resolveDirHandle(segs.slice(0, -1).join('/'));
  return dir.getFileHandle(segs[segs.length - 1]);
}
/** Создать (или перезаписать) файл по относительному пути внутри папки-дескриптора */
async function writeFileAt(dirHandle, relPath, bytes) {
  const segs = normalizePath(relPath).split('/');
  let dir = dirHandle;
  for (const s of segs.slice(0, -1)) dir = await dir.getDirectoryHandle(s, { create: true });
  const h = await dir.getFileHandle(segs[segs.length - 1], { create: true });
  await writeHandle(h, bytes);
  return h;
}
function validateName(v) {
  if (!v) return 'Введите имя';
  if (/[\\/:*?"<>|]/.test(v)) return 'Имя не может содержать символы \\ / : * ? " < > |';
  if (/^\.+$/.test(v)) return 'Недопустимое имя';
  return null;
}
function validatePath(v) {
  if (!v) return 'Введите имя';
  if (/[\\:*?"<>|]/.test(v)) return 'Имя не может содержать символы \\ : * ? " < > |';
  if (v.split('/').some(s => !s || /^\.+$/.test(s))) return 'Недопустимый путь';
  return null;
}
function initialContentFor(name) {
  const ext = extOf(name), stem = stemOf(baseName(name));
  const id = /^[A-Za-zЀ-ӿ][\wЀ-ӿ]*$/.test(stem) ? stem : 'Module1';
  if (ext === 'bas') return 'Attribute VB_Name = "' + id + '"\nOption Explicit\n\n';
  if (ext === 'cls') return 'VERSION 1.0 CLASS\nBEGIN\n  MultiUse = -1  \'True\nEND\nAttribute VB_Name = "' + id + '"\nAttribute VB_GlobalNameSpace = False\nAttribute VB_Creatable = False\nAttribute VB_PredeclaredId = False\nAttribute VB_Exposed = False\nOption Explicit\n\n';
  if (ext === 'md') return '# ' + stem + '\n\n';
  if (ext === 'json') return '{\n  \n}\n';
  if (ext === 'html' || ext === 'htm') return '<!DOCTYPE html>\n<html lang="ru">\n<head>\n    <meta charset="UTF-8">\n    <meta name="viewport" content="width=device-width, initial-scale=1.0">\n    <title>' + stem + '</title>\n</head>\n<body>\n    \n</body>\n</html>\n';
  return '';
}

/* ---------- Недавние проекты ---------- */
async function getRecent() { return (await IDB.get('recent')) || []; }
async function addRecent(handle) {
  const list = await getRecent();
  let entry = null;
  if (handle.isVirtual) entry = list.find(r => r.vpid === handle.projectId) || null;
  else for (const r of list) { if (r.vpid || !r.handle) continue; try { if (await r.handle.isSameEntry(handle)) { entry = r; break; } } catch { } }
  if (!entry) entry = { id: handle.isVirtual ? 'vp:' + handle.projectId : uid(), session: null };
  Object.assign(entry, { name: handle.name, time: Date.now() });
  if (handle.isVirtual) { entry.vpid = handle.projectId; entry.kind = 'browser'; delete entry.handle; }
  else { entry.handle = handle; entry.kind = 'disk'; }
  await IDB.set('recent', [entry, ...list.filter(r => r !== entry)].slice(0, 14));
  return entry;
}
async function updateRecentSession(id, session) {
  const list = await getRecent();
  const e = list.find(r => r.id === id);
  if (e) { e.session = session; e.time = Date.now(); await IDB.set('recent', list); }
}
async function removeRecent(id) { await IDB.set('recent', (await getRecent()).filter(r => r.id !== id)); }

/* ---------- Открытие / закрытие проекта ---------- */
function infoNoFS() {
  openModal({
    title: 'Работа с папками недоступна',
    body: el('div', { class: 'modal-text' },
      'Этот браузер не даёт доступ к папкам на компьютере (File System Access API). ',
      el('b', { text: 'Откройте CodePad в Google Chrome или Microsoft Edge.' }),
      el('br'), el('br'), 'А пока можно создать проект прямо в браузере — он сохранится здесь, и его можно скачать архивом ZIP.'),
    buttons: [{ label: 'Закрыть', value: null }, { label: 'Новый проект в браузере', primary: true, onClick: () => { setTimeout(() => runCmd('newProject'), 0); } }]
  });
}
async function openProjectDialog() {
  if (!hasFS) { infoNoFS(); return; }
  try {
    const h = await window.showDirectoryPicker({ id: 'codepad-project', mode: 'readwrite' });
    await openProject(h);
  } catch (e) { if (e.name !== 'AbortError') toast('Не удалось открыть папку: ' + e.message, 'error'); }
}
async function openRecentProject(entry) {
  if (entry.vpid) {
    const h = await VFS.open(entry.vpid);
    if (!h) { toast('Проект «' + entry.name + '» больше не существует', 'warn'); await removeRecent(entry.id); renderWelcome(); return; }
    await openProject(h);
    return;
  }
  if (!(await ensurePermission(entry.handle, 'readwrite'))) { toast('Доступ к папке не предоставлен', 'warn'); return; }
  await openProject(entry.handle);
}
async function openProject(handle, { restore = true } = {}) {
  if (state.project) {
    const same = await state.project.handle.isSameEntry(handle).catch(() => false);
    if (same) { toast('Этот проект уже открыт', 'info', 1500); return; }
    if (!(await closeProject())) return;
  }
  const entry = await addRecent(handle);
  const root = makeNode(handle.name, 'directory', handle, null);
  root.expanded = true;
  state.project = { id: entry.id, name: handle.name, handle, root, kind: handle.isVirtual ? 'browser' : 'disk' };
  state.fileIndex = null; state.webPage = null;
  await loadChildren(root);
  settings.sidebar = true; applyLayout();
  showSidebarTab('project');
  renderTree();
  LS.set('lastProject', entry.id);
  if (restore && entry.session) await restoreSession(entry.session);
  updateTitle(); renderWelcome();
  aiOnProjectChange(); gitOnProjectChange(); dbOnProjectChange();
  setTimeout(() => indexProjectSql(), 400);
  toast(`Проект «${handle.name}» открыт`, 'ok', 1800);
}
async function closeProject() {
  if (!state.project) return true;
  saveSessionSoon.flush(); aiSaveChat.flush();
  const pid = state.project.id;
  for (const t of state.tabs.filter(t => t.projectId === pid)) if (!(await closeTab(t))) return false;
  for (const url of imgUrlCache.values()) URL.revokeObjectURL(url);
  imgUrlCache.clear();
  state.project = null; state.fileIndex = null; state.sqlNames = null; state.webPage = null;
  LS.set('lastProject', null);
  renderTree(); updateTitle(); renderWelcome();
  aiOnProjectChange(); gitOnProjectChange(); dbOnProjectChange();
  return true;
}
async function autoReopenProject() {
  const id = LS.get('lastProject', null);
  if (!id) return;
  const e = (await getRecent()).find(r => r.id === id);
  if (!e) return;
  if (e.vpid) { const h = await VFS.open(e.vpid); if (h) await openProject(h); return; }
  if (hasFS && e.handle && await ensurePermission(e.handle, 'readwrite', false)) await openProject(e.handle);
}

/* ---------- Дерево файлов ---------- */
function renderTree() {
  const host = $('#tree');
  host.innerHTML = '';
  const pn = $('#projName');
  pn.innerHTML = '';
  if (state.project) {
    pn.append(document.createTextNode(state.project.name));
    pn.append(el('span', { class: 'proj-kind ' + state.project.kind, text: state.project.kind === 'browser' ? 'в браузере' : 'на диске', title: state.project.kind === 'browser' ? 'Проект хранится в этом браузере. Скачайте ZIP для резервной копии.' : 'Папка на компьютере' }));
  } else pn.textContent = 'Нет проекта';
  pn.title = state.project ? state.project.name : '';
  $('#projActions').hidden = !state.project;
  $('#treeFilter').hidden = !state.project;
  if (!state.project) {
    host.append(el('div', { class: 'cp-empty' },
      el('div', { class: 'empty-ic', html: icon('folder-open') }),
      el('div', { class: 'empty-title', text: 'Проект не открыт' }),
      el('div', { class: 'empty-text', text: 'Откройте папку на компьютере или создайте проект прямо в браузере — с шаблоном сайта, SQL-скриптов или VBA.' }),
      el('button', { class: 'btn btn-primary', type: 'button', html: icon('folder-open') + '<span>Открыть папку</span>', onclick: () => runCmd('openFolder') }),
      el('button', { class: 'btn', type: 'button', html: icon('plus') + '<span>Новый проект</span>', onclick: () => runCmd('newProject') }),
      el('button', { class: 'btn', type: 'button', html: icon('app-window') + '<span>Мои проекты в браузере</span>', onclick: () => runCmd('projects') })));
    return;
  }
  const frag = document.createDocumentFragment();
  const f = settings.treeFilter;
  let shown = 0;
  (function walk(node, depth) {
    for (const ch of node.children || []) {
      if (ch.kind === 'file' && f !== 'all' && typeFor(ch.name) !== f) continue;
      frag.append(treeRow(ch, depth)); shown++;
      if (ch.kind === 'directory' && ch.expanded && ch.children) walk(ch, depth + 1);
    }
  })(state.project.root, 0);
  host.append(frag);
  if (git.link) gitStatusSoon();
  if (!shown) host.append(el('div', { class: 'cp-empty small', text: f === 'all' ? 'Папка пуста — создайте файл кнопкой «+» вверху или перетащите файлы сюда' : 'Нет файлов выбранного типа' }));
}
function treeRow(node, depth) {
  const isDir = node.kind === 'directory';
  const tab = isDir ? null : findTabByPath(node.path);
  const row = el('div', {
    class: 'tree-row ' + (isDir ? 'dir' : 'file') + (tab && tab === state.active ? ' active' : '') + (tab ? ' opened' : '') + (node.name.startsWith('.') ? ' dim' : ''),
    style: { paddingLeft: (6 + depth * 14) + 'px' }, title: node.path, dataset: { path: node.path }, tabindex: '-1'
  });
  if (isDir) row.append(el('span', { class: 'tree-chev' + (node.expanded ? ' open' : ''), html: icon('chevron-right') }), el('span', { class: 'tree-ic', html: icon(node.expanded ? 'folder-open' : 'folder') }));
  else row.append(el('span', { class: 'tree-chev' }), el('span', { class: 'badge', text: badgeFor(node.name), style: { '--bc': `var(${colorVarFor(node.name)})` } }));
  row.append(el('span', { class: 'tree-name', text: node.name }));
  if (tab && isDirty(tab)) row.append(el('span', { class: 'dirty-dot', title: 'Есть несохранённые изменения' }));
  row.addEventListener('click', () => onTreeClick(node));
  row.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); treeContextMenu(node, e.clientX, e.clientY); });
  // перетаскивание файлов с компьютера в папку проекта
  const target = isDir ? node : node.parent;
  row.addEventListener('dragover', e => { if (!e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; row.classList.add('drop-target'); });
  row.addEventListener('dragleave', () => row.classList.remove('drop-target'));
  row.addEventListener('drop', e => {
    if (!e.dataTransfer || !e.dataTransfer.files.length) return;
    e.preventDefault(); e.stopPropagation(); row.classList.remove('drop-target');
    $('#dropOverlay').hidden = true;
    uploadFilesTo(target, [...e.dataTransfer.files]);
  });
  return row;
}
function renderTreeMarks() {
  if (!state.project) return;
  for (const row of $$('#tree .tree-row.file')) {
    const tab = findTabByPath(row.dataset.path);
    row.classList.toggle('active', !!tab && tab === state.active);
    row.classList.toggle('opened', !!tab);
    const dot = row.querySelector('.dirty-dot');
    const dirty = tab && isDirty(tab);
    if (dirty && !dot) row.append(el('span', { class: 'dirty-dot', title: 'Есть несохранённые изменения' }));
    else if (!dirty && dot) dot.remove();
  }
}
async function onTreeClick(node) {
  if (node.kind === 'directory') {
    node.expanded = !node.expanded;
    if (node.expanded && !node.children) await loadChildren(node);
    renderTree(); saveSessionSoon();
    return;
  }
  if (/^AI\/chats\/[^/]+\.json$/i.test(node.path)) { await aiOpenChatFile(node.path); return; }   // чат ИИ — в панели чата
  await openFileHandle(node.handle, { path: node.path });
}
const refreshTreeSoon = debounce(async () => { if (state.project) await refreshTree(); }, 300);
async function refreshTree() {
  if (!state.project) return;
  const reload = async n => { await loadChildren(n); for (const c of n.children) if (c.kind === 'directory' && c.expanded) await reload(c); };
  await reload(state.project.root);
  state.fileIndex = null;
  renderTree();
}
function expandedPaths() {
  const res = [];
  if (!state.project) return res;
  (function walk(n) { for (const c of n.children || []) if (c.kind === 'directory' && c.expanded) { res.push(c.path); walk(c); } })(state.project.root);
  return res.slice(0, 300);
}
async function expandPath(path, expandLast = true) {
  if (!state.project) return null;
  let node = state.project.root;
  const segs = path.split('/');
  for (let i = 0; i < segs.length; i++) {
    if (!node.children) await loadChildren(node);
    const d = node.children.find(c => c.name === segs[i]);
    if (!d) return null;
    if (d.kind === 'directory' && (i < segs.length - 1 || expandLast)) { d.expanded = true; if (!d.children) await loadChildren(d); }
    node = d;
  }
  return node;
}
async function revealInTree(path) {
  if (!state.project || !path) return;
  settings.sidebar = true; applyLayout(); showSidebarTab('project');
  if (settings.treeFilter !== 'all' && typeFor(path) !== settings.treeFilter) { settings.treeFilter = 'all'; saveSettings(); renderTreeFilter(); }
  await expandPath(path, false);
  renderTree();
  const row = $$('#tree .tree-row').find(r => r.dataset.path === path);
  if (row) { row.scrollIntoView({ block: 'nearest' }); row.classList.add('flash'); setTimeout(() => row.classList.remove('flash'), 1000); }
}
function findNodeByPath(path) {
  if (!state.project) return null;
  if (!path) return state.project.root;
  let node = state.project.root;
  for (const s of path.split('/')) { node = (node.children || []).find(c => c.name === s); if (!node) return null; }
  return node;
}
/** После изменений файлов извне дерева: перечитать папку пути и показать */
async function treeAfterWrite(path) {
  if (!state.project) return;
  state.fileIndex = null;
  let node = state.project.root;
  await loadChildren(node);
  for (const s of dirOf(path).split('/').filter(Boolean)) {
    const d = (node.children || []).find(c => c.name === s && c.kind === 'directory');
    if (!d) break;
    d.expanded = true;
    await loadChildren(d);
    node = d;
  }
  renderTree();
}

function treeContextMenu(node, x, y) {
  const isDir = node.kind === 'directory', isRoot = !node.parent;
  const items = isDir ? [
    { label: 'Новый файл…', icon: 'file-plus', run: () => nodeNewFile(node) },
    { label: 'Новая папка…', icon: 'folder-plus', run: () => nodeNewFolder(node) },
    { label: 'Загрузить файлы сюда…', icon: 'upload', run: async () => { const files = await pickFiles(); if (files.length) uploadFilesTo(node, files); } },
    { sep: true },
    { label: 'Найти в этой папке…', icon: 'search', run: () => { showSidebarTab('search'); $('#fifMask').value = (node.path ? node.path + '/' : '') + '**'; $('#fifQuery').focus(); } },
    { label: isRoot ? 'Скачать проект (ZIP)' : 'Скачать папку (ZIP)', icon: 'package', run: () => downloadZip(node.handle, node.name || state.project.name) },
    { label: 'Обновить', icon: 'refresh', run: () => refreshTree() },
    { label: 'Копировать путь', icon: 'copy', run: () => copyText(node.path || node.name).then(() => toast('Путь скопирован', 'ok', 1200)) },
    isRoot ? null : { sep: true },
    isRoot ? null : { label: 'Переименовать…', icon: 'pencil', run: () => nodeRename(node) },
    isRoot ? null : { label: 'Удалить…', icon: 'trash', danger: true, run: () => nodeDelete(node) },
  ] : [
    { label: 'Открыть', icon: 'file', run: () => onTreeClick(node) },
    typeFor(node.name) === 'html' ? { label: 'Открыть в браузере', icon: 'globe', run: async () => { const t = await openFileHandle(node.handle, { path: node.path, activate: false }); if (t) webOpenInBrowser(t); } } : null,
    { label: 'Сравнить с открытым файлом…', icon: 'diff', disabled: !state.active, run: async () => { const t = await openFileHandle(node.handle, { path: node.path, activate: false }); if (t) openCompareDialog(t); } },
    { label: 'Спросить ИИ об этом файле', icon: 'sparkles', run: async () => { const t = await openFileByPath(node.path); if (t) aiOpenPanel({ focus: true }); } },
    { sep: true },
    { label: 'Скачать файл', icon: 'download', run: async () => { const f = await node.handle.getFile(); downloadBlob(node.name, f); } },
    { label: 'Копировать путь', icon: 'copy', run: () => copyText(node.path).then(() => toast('Путь скопирован', 'ok', 1200)) },
    { label: 'Копировать имя', run: () => copyText(node.name).then(() => toast('Имя скопировано', 'ok', 1200)) },
    { sep: true },
    { label: 'Переименовать…', icon: 'pencil', run: () => nodeRename(node) },
    { label: 'Удалить…', icon: 'trash', danger: true, run: () => nodeDelete(node) },
  ];
  showMenu(items, { x, y });
}
async function nodeNewFile(dirNode, suggested) {
  if (!state.project) { newUntitled(); return; }
  dirNode = dirNode || state.project.root;
  const name = await promptDialog('Новый файл', 'Имя файла с расширением — можно с папкой, например css/style.css:', suggested || 'новый.sql', { selectBase: true, validate: validatePath, okLabel: 'Создать', hint: 'Папка: ' + (dirNode.path || state.project.name) + '. Типы: .sql .md .json .bas .html .css .js и любые другие' });
  if (!name) return;
  const path = normalizePath(joinPath(dirNode.path, name));
  try {
    const parent = await resolveDirHandle(dirOf(path), true);
    if (await entryExists(parent, baseName(path))) { toast(`«${name}» уже существует`, 'warn'); return; }
    const init = initialContentFor(path);
    const d = fileDefaults(typeFor(path));
    const txt = d.eol === 'CRLF' ? init.replace(/\n/g, '\r\n') : init;
    const h = await writeFileAt(state.project.handle, path, encodeText(txt, d.encoding).bytes);
    await treeAfterWrite(path);
    const t = await openFileHandle(h, { path });
    if (t && init.includes('<body>\n    \n')) { const ln = txt.split(/\r?\n/).findIndex(l => l === '    '); if (ln >= 0) editor.setPosition({ lineNumber: ln + 1, column: 5 }); }
  } catch (e) { toast('Не удалось создать файл: ' + e.message, 'error'); }
}
async function nodeNewFolder(dirNode) {
  if (!state.project) return;
  dirNode = dirNode || state.project.root;
  const name = await promptDialog('Новая папка', 'Имя папки:', 'Новая папка', { validate: validatePath, okLabel: 'Создать' });
  if (!name) return;
  try {
    const path = normalizePath(joinPath(dirNode.path, name));
    if (await entryExists(await resolveDirHandle(dirOf(path), true), baseName(path))) { toast(`«${name}» уже существует`, 'warn'); return; }
    await resolveDirHandle(path, true);
    dirNode.expanded = true; await treeAfterWrite(path + '/x');
  } catch (e) { toast('Не удалось создать папку: ' + e.message, 'error'); }
}
async function uploadFilesTo(dirNode, files) {
  if (!state.project || !files.length) return;
  dirNode = dirNode || state.project.root;
  let n = 0;
  for (const f of files) {
    try {
      const rel = f.webkitRelativePath || f.name;
      const path = normalizePath(joinPath(dirNode.path, rel));
      const exists = await entryExists(await resolveDirHandle(dirOf(path), true), baseName(path));
      if (exists && !(await confirmDialog('Файл уже есть', `«${path}» уже существует. Заменить?`, { okLabel: 'Заменить' }))) continue;
      await writeFileAt(state.project.handle, path, new Uint8Array(await f.arrayBuffer()));
      const tab = findTabByPath(path);
      if (tab && !isDirty(tab)) checkExternal(tab);
      n++;
    } catch (e) { toast('Не удалось загрузить ' + f.name + ': ' + e.message, 'error'); }
  }
  dirNode.expanded = true;
  await refreshTree();
  if (n) toast(`Добавлено файлов: ${n}`, 'ok', 1600);
}
async function copyEntryTo(handle, destDir, name) {
  if (handle.kind === 'file') {
    const file = await handle.getFile();
    const nh = await destDir.getFileHandle(name, { create: true });
    await writeHandle(nh, new Uint8Array(await file.arrayBuffer()));
    return nh;
  }
  const nd = await destDir.getDirectoryHandle(name, { create: true });
  for await (const [n, h] of handle.entries()) await copyEntryTo(h, nd, n);
  return nd;
}
async function nodeRename(node) {
  if (!node.parent) return;
  const name = await promptDialog('Переименовать', 'Новое имя:', node.name, { selectBase: node.kind === 'file', validate: validateName, okLabel: 'Переименовать' });
  if (!name || name === node.name) return;
  const parent = node.parent;
  try {
    if (name.toLowerCase() !== node.name.toLowerCase() && await entryExists(parent.handle, name)) { toast('Такое имя уже занято', 'warn'); return; }
    const oldPath = node.path;
    let moved = false;
    if (typeof node.handle.move === 'function') { try { await node.handle.move(name); moved = true; } catch (e) { console.warn('move()', e); } }
    if (!moved) {
      if (name.toLowerCase() === node.name.toLowerCase()) throw new Error('браузер не умеет менять только регистр букв в имени');
      await copyEntryTo(node.handle, parent.handle, name);
      await parent.handle.removeEntry(node.name, { recursive: true });
    }
    await loadChildren(parent); state.fileIndex = null;
    const newPath = joinPath(parent.path, name);
    for (const t of state.tabs) {
      if (t.projectId !== state.project.id || !t.path) continue;
      if (t.path === oldPath || t.path.startsWith(oldPath + '/')) {
        const np = newPath + t.path.slice(oldPath.length);
        const oldKey = draftKey(t);
        try { t.handle = await resolveFileHandle(np); } catch { }
        t.path = np;
        if (t.path === newPath && node.kind === 'file') { t.name = name; setTabLanguage(t); }
        IDB.del(oldKey);
      }
    }
    if (state.webPage && (state.webPage === oldPath || state.webPage.startsWith(oldPath + '/'))) state.webPage = newPath + state.webPage.slice(oldPath.length);
    renderTree(); renderTabs(); updateTitle(); saveSessionSoon();
    toast('Переименовано', 'ok', 1400);
  } catch (e) { toast('Не удалось переименовать: ' + e.message, 'error'); }
}
async function nodeDelete(node) {
  if (!node.parent) return;
  const isDir = node.kind === 'directory';
  const where = state.project.kind === 'browser' ? 'из проекта' : 'с диска (минуя корзину)';
  const ok = await confirmDialog('Удалить ' + (isDir ? 'папку' : 'файл'),
    `«${node.name}» будет удалён${isDir ? ' вместе со всем содержимым' : ''} ${where} безвозвратно. Продолжить?`, { okLabel: 'Удалить', danger: true });
  if (!ok) return;
  try {
    for (const t of state.tabs.slice()) if (t.projectId === state.project.id && t.path && (t.path === node.path || t.path.startsWith(node.path + '/'))) await closeTab(t, { force: true });
    await node.parent.handle.removeEntry(node.name, { recursive: isDir });
    await loadChildren(node.parent); state.fileIndex = null; renderTree();
    toast('Удалено: ' + node.name, 'ok', 1400);
  } catch (e) { toast('Не удалось удалить: ' + e.message, 'error'); }
}

/* ---------- Обход файлов ---------- */
async function* walkFiles(rootHandle, limit = 50000, { skipIgnored = true } = {}) {
  const stack = [{ h: rootHandle, p: '' }];
  let count = 0;
  while (stack.length) {
    const { h, p } = stack.shift();
    const entries = [];
    try { for await (const [name, ch] of h.entries()) entries.push([name, ch]); } catch { continue; }
    entries.sort((a, b) => a[0].localeCompare(b[0], 'ru', { numeric: true }));
    for (const [name, ch] of entries) {
      const path = p ? p + '/' + name : name;
      if (ch.kind === 'directory') { if (!skipIgnored || !IGNORED_DIRS.has(name)) stack.push({ h: ch, p: path }); }
      else { yield { name, path, handle: ch }; if (++count >= limit) return; }
    }
  }
}
async function getFileIndex() {
  if (state.fileIndex) return state.fileIndex;
  if (!state.project) return [];
  const list = [];
  for await (const f of walkFiles(state.project.handle, 20000)) list.push(f);
  state.fileIndex = list;
  return list;
}
/** Текст файла проекта: из открытой вкладки (с несохранёнными правками) или с диска */
async function readProjectText(path) {
  const tab = findTabByPath(path);
  if (tab) return tab.model.getValue();
  if (!state.project) return null;
  try { const f = await (await resolveFileHandle(path)).getFile(); return bytesToText(new Uint8Array(await f.arrayBuffer()), path); }
  catch { return null; }
}
async function readProjectBytes(path) {
  const tab = findTabByPath(path);
  if (tab) return encodeText(tab.model.getValue(), 'utf-8').bytes;
  if (!state.project) return null;
  try { const f = await (await resolveFileHandle(path)).getFile(); return new Uint8Array(await f.arrayBuffer()); }
  catch { return null; }
}
async function projectFileExists(path) {
  if (findTabByPath(path)) return true;
  if (!state.project) return false;
  try { await resolveFileHandle(path); return true; } catch { return false; }
}

/* ---------- ZIP ---------- */
async function collectZipEntries(dirHandle) {
  const out = [];
  const walk = async (h, prefix) => {
    let any = false;
    const entries = [];
    for await (const [name, ch] of h.entries()) entries.push([name, ch]);
    entries.sort((a, b) => a[0].localeCompare(b[0]));
    for (const [name, ch] of entries) {
      if (ch.kind === 'directory') { if (IGNORED_DIRS.has(name)) continue; any = true; await walk(ch, prefix + name + '/'); }
      else { any = true; const f = await ch.getFile(); out.push({ path: prefix + name, data: new Uint8Array(await f.arrayBuffer()), date: new Date(f.lastModified || Date.now()) }); }
    }
    if (!any && prefix) out.push({ path: prefix });
  };
  await walk(dirHandle, '');
  return out;
}
async function downloadZip(dirHandle, name) {
  if (!dirHandle) return;
  if (state.project && state.tabs.some(t => isDirty(t) && t.projectId === state.project.id)) {
    const r = await choiceDialog('Несохранённые изменения', 'В открытых файлах проекта есть несохранённые изменения. Сохранить их перед скачиванием?',
      [{ label: 'Отмена', value: null }, { spacer: true }, { label: 'Скачать без них', value: 'skip' }, { label: 'Сохранить и скачать', value: 'save', primary: true }]);
    if (!r) return;
    if (r === 'save') for (const t of state.tabs.filter(t => isDirty(t) && t.projectId === state.project.id)) if (!(await saveTab(t))) return;
  }
  try {
    setStatusFlash('Собираю архив…', 'info');
    const entries = await collectZipEntries(dirHandle);
    const blob = await ZIP.pack(entries);
    downloadBlob((name || 'project') + '.zip', blob);
    toast(`Архив готов: ${entries.filter(e => e.data).length} ${plural(entries.length, 'файл', 'файла', 'файлов')}, ${fmtSize(blob.size)}`, 'ok', 2600);
  } catch (e) { toast('Не удалось собрать архив: ' + e.message, 'error', 5000); }
}

/* ---------- Имена таблиц и объектов из SQL-файлов проекта (для подсказок) ---------- */
async function indexProjectSql() {
  if (!state.project) return;
  const pid = state.project.id, names = new Map();
  let n = 0;
  for await (const f of walkFiles(state.project.handle, 20000)) {
    if (!state.project || state.project.id !== pid) return;
    if (extOf(f.name) !== 'sql') continue;
    if (++n > 500) break;
    try {
      const file = await f.handle.getFile();
      if (file.size > 1024 * 1024) continue;
      const a = sqlAnalyze(bytesToText(new Uint8Array(await file.arrayBuffer()), f.name));
      for (const x of a.tables) if (!names.has(x.name)) names.set(x.name, 'таблица');
      for (const x of a.objects) names.set(x.name, x.kind.toLowerCase());
    } catch { }
    if (n % 20 === 0) await sleep(0);
  }
  if (state.project && state.project.id === pid) { state.sqlNames = names; state.sqlNamesVer++; }
}
const indexProjectSqlSoon = debounce(() => indexProjectSql(), 1500);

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
