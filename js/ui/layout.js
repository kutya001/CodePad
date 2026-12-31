/* ============================================================
   Раскладка окна: боковые панели и разделители, вкладки панелей,
   горячие клавиши, перетаскивание файлов и папок
   ============================================================ */
function applyLayout() {
  const root = document.documentElement;
  root.style.setProperty('--sb-w', settings.sidebarW + 'px');
  root.style.setProperty('--rp-w', settings.rightW + 'px');
  // чат на всё окно — только пока открыта панель ИИ
  if (!settings.rightPanel || settings.rightTab !== 'ai') document.body.classList.remove('ai-wide');
  $('#sidebar').hidden = !settings.sidebar; $('#splitLeft').hidden = !settings.sidebar;
  $('#rightPanel').hidden = !settings.rightPanel; $('#splitRight').hidden = !settings.rightPanel;
  if (settings.rightPanel) {
    const tab = settings.rightTab === 'ai' ? 'ai' : 'outline';
    for (const b of $$('#rightPanel .rp-tab')) b.classList.toggle('on', b.dataset.tab === tab);
    $('#paneOutline').hidden = tab !== 'outline';
    $('#paneAi').hidden = tab !== 'ai';
    $('#rightPanel').classList.toggle('ai-mode', tab === 'ai');
    if (tab === 'ai' && !ai.built) aiBuildPanel();
  }
  $('#toolbar').hidden = !settings.toolbar && !document.body.classList.contains('phone');
  document.body.classList.toggle('has-toolbar', !$('#toolbar').hidden);
  $('#statusbar').hidden = !settings.statusbar;
  if (editor) editor.layout();
  renderToolbarState();
  fitTypeToolsSoon();
}

/* ---------- Разделители ---------- */
function setupSplitters() {
  const drag = (splitter, onMove, onEnd) => splitter.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    try { splitter.setPointerCapture(e.pointerId); } catch { /* указатель уже отпущен */ }
    splitter.classList.add('dragging'); document.body.classList.add('resizing');
    const move = ev => onMove(ev);
    const up = () => { splitter.classList.remove('dragging'); document.body.classList.remove('resizing'); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); saveSettings(); onEnd && onEnd(); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  drag($('#splitLeft'), e => { settings.sidebarW = clamp(e.clientX, 170, Math.min(560, innerWidth * 0.45)); document.documentElement.style.setProperty('--sb-w', settings.sidebarW + 'px'); editor && editor.layout(); }, fitTypeTools);
  drag($('#splitRight'), e => { settings.rightW = clamp(innerWidth - e.clientX, 220, Math.min(760, innerWidth * 0.55)); document.documentElement.style.setProperty('--rp-w', settings.rightW + 'px'); editor && editor.layout(); }, fitTypeTools);
  drag($('#splitMd'), e => {
    const r = $('#work').getBoundingClientRect();
    const col = getComputedStyle($('#work')).flexDirection === 'column'; // на телефоне просмотр снизу
    settings.mdSplit = clamp(col ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width, 0.15, 0.85);
    $('#editorHost').style.flex = `0 0 ${(settings.mdSplit * 100).toFixed(2)}%`;
    editor && editor.layout();
  });
  $('#splitMd').addEventListener('dblclick', () => { settings.mdSplit = 0.5; saveSettings(); applyViewLayout(); });
}

/* ---------- Боковая панель ---------- */
function showSidebarTab(tab) {
  for (const b of $$('#sidebar .sb-tab')) b.classList.toggle('on', b.dataset.tab === tab);
  $('#paneProject').hidden = tab !== 'project';
  $('#paneSearch').hidden = tab !== 'search';
  $('#paneGit').hidden = tab !== 'git';
  if (tab === 'git') gitRefresh();
}
function renderTreeFilter() {
  const box = $('#treeFilter');
  box.innerHTML = '';
  for (const [id, label] of [['all', 'Все'], ['sql', 'SQL'], ['vba', 'VBA'], ['json', 'JSON'], ['md', 'MD'], ['html', 'HTML'], ['css', 'CSS'], ['js', 'JS']]) {
    const c = el('button', { class: 'chip' + (settings.treeFilter === id ? ' on' : ''), type: 'button', text: label, title: id === 'all' ? 'Показать все файлы' : 'Только файлы ' + label });
    if (id !== 'all') c.style.setProperty('--bc', `var(${TYPES[id].color})`);
    c.addEventListener('click', () => { settings.treeFilter = id; saveSettings(); renderTreeFilter(); renderTree(); });
    box.append(c);
  }
}
function setupSidebar() {
  treeKeys();
  for (const b of $$('#sidebar .sb-tab')) b.addEventListener('click', () => { showSidebarTab(b.dataset.tab); if (b.dataset.tab === 'search') $('#fifQuery').focus(); });
  const acts = $('#projActions');
  const ab = (ic, title, run) => el('button', { class: 'icon-btn', type: 'button', title, html: icon(ic), onclick: run });
  const more = ab('more', 'Действия с проектом', () => {
    const p = state.project;
    if (!p) return;
    showMenu([
      { label: 'Загрузить файлы в проект…', icon: 'upload', run: async () => { const f = await pickFiles(); if (f.length) uploadFilesTo(null, f); } },
      { label: 'Скачать проект (ZIP)', icon: 'package', run: () => runCmd('projectZip') },
      p.kind === 'browser' ? { label: 'Сохранить в папку на компьютере…', icon: 'download', run: () => runCmd('exportToDisk') } : null,
      { sep: true },
      { label: 'Найти в файлах проекта', icon: 'search', key: kbd('Ctrl+Shift+F'), run: () => runCmd('findInFiles') },
      { label: 'Свернуть все папки', icon: 'collapse', run: () => { (function walk(n) { for (const c of n.children || []) if (c.kind === 'directory') { c.expanded = false; walk(c); } })(p.root); renderTree(); saveSessionSoon(); } },
      { label: 'Обновить', icon: 'refresh', run: () => refreshTree() },
      { sep: true },
      { label: 'Мои проекты в браузере…', icon: 'app-window', run: () => runCmd('projects') },
      { label: 'Закрыть проект', icon: 'x', run: () => runCmd('closeProject') },
    ], { anchor: more, owner: more, align: 'right', minWidth: 250 });
  });
  acts.append(
    ab('file-plus', 'Новый файл (Alt+Shift+N)', () => nodeNewFile(null)),
    ab('folder-plus', 'Новая папка', () => nodeNewFolder(null)),
    ab('refresh', 'Обновить', () => refreshTree()),
    more);
  // поиск по файлам
  for (const id of ['#fifCase', '#fifWord', '#fifRegex']) $(id).addEventListener('click', e => { e.currentTarget.classList.toggle('on'); if ($('#fifQuery').value) runFindInFiles(); });
  for (const id of ['#fifQuery', '#fifMask']) $(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); runFindInFiles(); } });
  $('#fifGo').addEventListener('click', () => runFindInFiles());
  $('#fifReplaceGo').addEventListener('click', () => runReplaceInFiles());
  $('#fifReplace').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); runReplaceInFiles(); } });
  $('#tree').addEventListener('contextmenu', e => { if (e.target === $('#tree') && state.project) { e.preventDefault(); treeContextMenu(state.project.root, e.clientX, e.clientY); } });
  renderTreeFilter();
}
function setupRightPanel() {
  for (const b of $$('#rightPanel .rp-tab')) b.addEventListener('click', () => showRightTab(b.dataset.tab));
  $('#rpClose').addEventListener('click', () => { settings.rightPanel = false; saveSettings(); applyLayout(); });
}

/* ---------- Горячие клавиши ---------- */
const KEYS_IN_INPUTS = new Set(['save', 'saveAs', 'saveAll', 'quickOpen', 'palette', 'toggleSidebar', 'toggleRight', 'aiChat', 'nextTab', 'prevTab', 'settings', 'findInFiles', 'replaceInFiles', 'openFile', 'openFolder', 'newFile', 'closeTab', 'reopenTab', 'zen']);
const normCombo = s => { const p = s.split('+'); const key = p.pop(); return [...['Ctrl', 'Alt', 'Shift'].filter(m => p.includes(m)), key].join('+'); };
let KEYS_NORM = {};
function keysRebuild() {
  KEYS_NORM = Object.fromEntries(Object.entries(Object.assign({}, KEYMAP, settings.nppKeys ? NPP_KEYS : null)).map(([k, v]) => [normCombo(k), v]));
  const own = settings.keys || {}; // назначенные пользователем важнее (ui/keys.js)
  for (const k in KEYS_NORM) if (Object.hasOwn(own, KEYS_NORM[k])) delete KEYS_NORM[k];
  for (const id in own) if (own[id]) KEYS_NORM[normCombo(own[id])] = id;
}
keysRebuild();
/** Команды, которые правят текст: их клавиши действуют, только когда курсор в редакторе */
const KEYS_IN_EDITOR = new Set([...Object.values(NPP_KEYS), 'bmToggle', 'bmNext', 'bmPrev', 'columnEdit', 'formatDoc', 'overtype', 'clipHistory', 'hideLines', 'selectFromTo', 'changeNext', 'changePrev']);
function comboOf(e) {
  let k = e.code;
  if (/^Key[A-Z]$/.test(k)) k = k.slice(3);
  else if (k === 'NumpadEnter') k = 'Enter';
  else if (!k) k = e.key;
  const mods = [];
  if (e.ctrlKey || e.metaKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  return [...mods, k].join('+');
}
function onGlobalKey(e) {
  if (e.isComposing) return;
  const id = KEYS_NORM[comboOf(e)];
  if (!id) {
    if (e.key === 'Escape' && document.body.classList.contains('zen') && !$('.modal-back') && !openMenuEl && !$('.find-widget.visible, .suggest-widget.visible, .rename-box')) { runCmd('zen'); return; }
    if (e.key === 'Escape' && isDiffOpen() && !$('.modal-back') && !openMenuEl) { e.preventDefault(); closeDiff(); }
    if (e.key === 'Escape' && ai.busy && document.activeElement && document.activeElement.closest && document.activeElement.closest('#paneAi')) aiStop();
    if (e.key === 'F7' && isDiffOpen()) { e.preventDefault(); diffNav(e.shiftKey ? -1 : 1); }
    return;
  }
  if ($('.modal-back')) return;
  const a = document.activeElement;
  const inEditor = a && a.closest && !!a.closest('.monaco-editor');
  const inInput = a && !inEditor && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
  if (inInput && !KEYS_IN_INPUTS.has(id)) return;
  const t = state.active;
  if (id === 'webRun' && !(t && previewKind(t) === 'web')) return;      // в остальных файлах Ctrl+Enter — обычная вставка строки
  if (id === 'viewCycle' && !(t && VIEW_TYPES.has(t.type))) return;
  if (id === 'webConsole' && !(t && previewKind(t) === 'web')) return;
  if (id === 'aiEdit' && !t) return;
  if (id === 'vbaCopyVbe' && !(t && t.type === 'vba')) return;
  if (KEYS_IN_EDITOR.has(id) && (!t || !inEditor && a !== document.body || !VIEW_WITH_EDITOR.has(t.viewMode))) return;
  if (isDiffOpen() && ['formatDoc', 'aiEdit', 'webRun'].includes(id)) return;
  e.preventDefault(); e.stopPropagation();
  runCmd(id);
}

/* ---------- Перетаскивание файлов, папок, ZIP ---------- */
function setupDnD() {
  let depth = 0;
  const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  const ov = $('#dropOverlay');
  addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); depth++; ov.hidden = false; });
  addEventListener('dragleave', e => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) ov.hidden = true; });
  addEventListener('dragover', e => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  addEventListener('drop', async e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0; ov.hidden = true;
    const items = [...(e.dataTransfer.items || [])].filter(i => i.kind === 'file');
    const files = [...e.dataTransfer.files];
    const handlesP = items.map(i => i.getAsFileSystemHandle ? i.getAsFileSystemHandle().catch(() => null) : Promise.resolve(null));
    const handles = await Promise.all(handlesP);
    const dir = handles.find(h => h && h.kind === 'directory');
    if (dir) { await openProject(dir); return; }
    for (let i = 0; i < files.length; i++) {
      const f = files[i], h = handles[i];
      if (extOf(f.name) === 'zip') {
        const ok = await confirmDialog('Архив ZIP', `Распаковать «${f.name}» в новый проект в браузере?`, { okLabel: 'Распаковать' });
        if (ok) await importZipProject(f);
        continue;
      }
      if (IMAGE_EXT.has(extOf(f.name))) { if (!(await mdDropImage(f, e.clientX, e.clientY))) previewImage(f); continue; }
      if (h && h.kind === 'file') {
        let path = null;
        if (state.project && !state.project.handle.isVirtual) { try { const rel = await state.project.handle.resolve(h); if (rel) path = rel.join('/'); } catch { } }
        await openFileHandle(h, { path });
      } else await openPlainFile(f);
    }
  });
}
