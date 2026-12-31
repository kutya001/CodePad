/* ============================================================
   Дерево проекта в боковой панели: отрисовка, раскрытие, выделение,
   контекстное меню и операции над узлами (создать, переименовать,
   удалить, загрузить файлы).
   ============================================================ */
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
  const frag = document.createDocumentFragment(), bar = adnTreeBar();
  if (bar) host.append(bar);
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
  pwaAfterOpen();
}
const refreshTreeSoon = debounce(async () => { if (state.project) await refreshTree(); }, 300);
async function refreshTree() {
  if (!state.project) return;
  const reload = async n => { await loadChildren(n); for (const c of n.children) if (c.kind === 'directory' && c.expanded) await reload(c); };
  await reload(state.project.root);
  state.fileIndex = null; adkFiles();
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
  state.fileIndex = null; adkFiles();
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
    typeFor(node.name) === 'vba' ? { label: 'Связи модуля', icon: 'network', run: async () => { await adnLoad(); const m = adn.G.modules.find(x => x.path === node.path); await adnShow({ sel: m && m.id }); } } : null,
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
    histMove(state.project.id, oldPath, newPath);
    for (const t of state.tabs) {
      if (t.projectId !== state.project.id || !t.path) continue;
      if (t.path === oldPath || t.path.startsWith(oldPath + '/')) {
        const np = newPath + t.path.slice(oldPath.length);
        const oldKey = draftKey(t);
        try { t.handle = await resolveFileHandle(np); } catch { }
        t.path = np;
        if (t.path === newPath && node.kind === 'file') { t.name = name; setTabLanguage(t); }
        IDB.del(oldKey); if (isDirty(t)) saveDraft(t);
      }
    }
    if (state.webPage && (state.webPage === oldPath || state.webPage.startsWith(oldPath + '/'))) state.webPage = newPath + state.webPage.slice(oldPath.length);
    renderTree(); renderTabs(); updateTitle(); saveSessionSoon();
    adkFiles();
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
    await node.parent.handle.removeEntry(node.name, { recursive: isDir }); // сначала файл: если он занят, вкладка с правками останется
    for (const t of state.tabs.slice()) if (t.projectId === state.project.id && t.path && (t.path === node.path || t.path.startsWith(node.path + '/'))) await closeTab(t, { force: true });
    await loadChildren(node.parent); state.fileIndex = null; renderTree(); adkFiles();
    toast('Удалено: ' + node.name, 'ok', 1400);
  } catch (e) { toast('Не удалось удалить: ' + e.message, 'error'); }
}

/** Дерево с клавиатуры: стрелки, Enter, F2, Del, клавиша меню */
function treeKeys() {
  const rowOf = p => $$('#tree .tree-row').find(x => x.dataset.path === p);
  $('#tree').addEventListener('keydown', e => {
    const rows = $$('#tree .tree-row'), i = rows.indexOf(document.activeElement), r = rows[i], n = r && findNodeByPath(r.dataset.path), d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); const x = rows[clamp(i + d, 0, rows.length - 1)]; if (x) x.focus(); return; }
    if (!n) return;
    if (e.key === 'Enter' || n.kind === 'directory' && e.key === (n.expanded ? 'ArrowLeft' : 'ArrowRight')) { e.preventDefault(); Promise.resolve(onTreeClick(n)).then(() => { const x = rowOf(n.path); if (x && n.kind === 'directory') x.focus(); }); }
    else if (e.key === 'F2') { e.preventDefault(); e.stopPropagation(); nodeRename(n); }
    else if (e.key === 'Delete') { e.preventDefault(); nodeDelete(n); }
    else if (e.key === 'ContextMenu' || e.shiftKey && e.key === 'F10') { e.preventDefault(); const b = r.getBoundingClientRect(); treeContextMenu(n, b.left + 20, b.bottom); }
  });
}
