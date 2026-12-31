/* ============================================================
   Проект: папка на диске или проект в браузере — открытие, закрытие,
   недавние проекты, чтение и запись файлов, обход, ZIP, индекс SQL-имён.
   Дерево — ui/tree.js, поиск и быстрый переход — ui/search.js.
   ============================================================ */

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
async function openProject(handle, { restore = true, quiet = false } = {}) {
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
  addinOnProjectChange();
  settings.sidebar = true; applyLayout();
  showSidebarTab('project');
  renderTree();
  LS.set('lastProject', entry.id);
  if (restore && entry.session) await restoreSession(entry.session);
  updateTitle(); renderWelcome();
  aiOnProjectChange(); gitOnProjectChange(); dbOnProjectChange();
  setTimeout(() => indexProjectSql(), 400);
  if (!quiet) toast(`Проект «${handle.name}» открыт`, 'ok', 1800);
}
async function closeProject() {
  if (!state.project) return true;
  if (git.busy) { toast('Дождитесь окончания работы с GitHub', 'warn', 3000); return false; }
  while (adn.hold.size) await Promise.allSettled([...adn.hold]); // идёт запись надстройки: она относится к этому проекту
  if (!state.project) return true;
  saveSessionSoon.flush(); aiChatSettle();
  const pid = state.project.id;
  state.closing = true; // пока закрываются вкладки, сеанс проекта не переписываем
  try { for (const t of state.tabs.filter(t => t.projectId === pid)) if (!(await closeTab(t))) return false; } finally { state.closing = false; }
  for (const url of imgUrlCache.values()) URL.revokeObjectURL(url);
  imgUrlCache.clear();
  state.project = null; state.fileIndex = null; state.sqlNames = null; state.webPage = null;
  LS.set('lastProject', null);
  renderTree(); updateTitle(); renderWelcome();
  aiOnProjectChange(); gitOnProjectChange(); dbOnProjectChange(); addinOnProjectChange();
  return true;
}
async function autoReopenProject() {
  const id = LS.get('lastProject', null);
  if (!id) return;
  const e = (await getRecent()).find(r => r.id === id);
  if (!e) return;
  const panel = settings.sidebar; // при запуске панель остаётся такой, какой её оставили
  if (e.vpid) { const h = await VFS.open(e.vpid); if (h) await openProject(h, { quiet: true }); }
  else if (hasFS && e.handle && await ensurePermission(e.handle, 'readwrite', false)) await openProject(e.handle, { quiet: true });
  settings.sidebar = panel; applyLayout();
}

/* ---------- Обход файлов ---------- */
async function* walkFiles(rootHandle, limit = 50000, { skipIgnored = true, strict = false } = {}) {
  const stack = [{ h: rootHandle, p: '' }];
  let count = 0;
  while (stack.length) {
    const { h, p } = stack.shift();
    const entries = [];
    try { for await (const [name, ch] of h.entries()) entries.push([name, ch]); } catch (e) { if (strict) throw new Error(`Не удалось прочитать папку «${p || rootHandle.name}»: ${e.message}`); continue; }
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
async function collectZipEntries(dirHandle, skip = null) {
  const out = [];
  const walk = async (h, prefix) => {
    let any = false;
    const entries = [];
    for await (const [name, ch] of h.entries()) entries.push([name, ch]);
    entries.sort((a, b) => a[0].localeCompare(b[0]));
    for (const [name, ch] of entries) {
      if (ch.kind === 'directory') { if (IGNORED_DIRS.has(name) || (skip && skip(prefix + name + '/'))) continue; any = true; await walk(ch, prefix + name + '/'); }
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
