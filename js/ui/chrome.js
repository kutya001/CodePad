/* ============================================================
   «Хром» приложения: главное меню, панели инструментов,
   вкладки, строка состояния, тема, параметры редактора
   ============================================================ */

/* ---------- Горячие клавиши (подписи в меню) ---------- */
const KEYMAP = {
  'Ctrl+S': 'save', 'Ctrl+Shift+S': 'saveAs', 'Ctrl+Alt+S': 'saveAll',
  'Ctrl+O': 'openFile', 'Ctrl+Alt+O': 'openFolder', 'Alt+N': 'newFile', 'Alt+Shift+N': 'newInProject', 'Alt+W': 'closeTab',
  'Ctrl+P': 'quickOpen', 'Ctrl+Shift+P': 'palette', 'F1': 'palette',
  'Ctrl+Shift+F': 'findInFiles', 'Ctrl+B': 'toggleSidebar', 'Ctrl+Alt+B': 'toggleRight',
  'Alt+Z': 'wordWrap', 'Ctrl+Equal': 'zoomIn', 'Ctrl+Shift+Equal': 'zoomIn', 'Ctrl+NumpadAdd': 'zoomIn', 'Ctrl+Minus': 'zoomOut', 'Ctrl+NumpadSubtract': 'zoomOut', 'Ctrl+Digit0': 'zoomReset',
  'Alt+PageDown': 'nextTab', 'Alt+PageUp': 'prevTab',
  'Shift+Alt+F': 'formatDoc', 'Ctrl+Alt+C': 'vbaCopyVbe', 'Ctrl+L': 'aiChat', 'Ctrl+I': 'aiEdit', 'Ctrl+Comma': 'settings',
  'Ctrl+Shift+V': 'viewCycle', 'Ctrl+Shift+G': 'ghPanel', 'Ctrl+Enter': 'webRun', 'Ctrl+Backquote': 'webConsole',
};
/** Клавиши, которые обрабатывает сам Monaco — только для подписей */
const EDITOR_KEYS = {
  find: 'Ctrl+F', replace: 'Ctrl+H', gotoLine: 'Ctrl+G', gotoSymbol: 'Ctrl+Shift+O', comment: 'Ctrl+/', undo: 'Ctrl+Z', redo: 'Ctrl+Y',
  dupLine: 'Shift+Alt+↓', delLine: 'Ctrl+Shift+K', moveUp: 'Alt+↑', moveDown: 'Alt+↓', selectAllOcc: 'Ctrl+Shift+L', foldAll: 'Ctrl+K Ctrl+0', unfoldAll: 'Ctrl+K Ctrl+J',
};
const KEY_PRETTY = { Equal: '+', Minus: '−', Digit0: '0', Comma: ',', Backquote: '`', PageDown: 'PgDn', PageUp: 'PgUp', NumpadAdd: 'Num+', NumpadSubtract: 'Num−' };
function keyLabel(id) {
  if (EDITOR_KEYS[id]) return kbd(EDITOR_KEYS[id]);
  const k = Object.keys(KEYMAP).find(x => KEYMAP[x] === id);
  return k ? kbd(k.split('+').map(p => KEY_PRETTY[p] || p).join('+')) : '';
}
cmd('newFile', 'Новый файл', () => newUntitled(state.active && state.active.type !== 'text' ? state.active.type : 'sql'));
cmd('webRun', 'Обновить просмотр / выполнить', () => { const t = state.active; if (!t) return; if (t.type === 'js') runCmd('jsRun'); else runCmd('webRefresh'); }, { needsTab: true });

/* ---------- Тема и параметры редактора ---------- */
function applyTheme(theme) {
  settings.theme = theme || settings.theme; saveSettings();
  document.documentElement.dataset.theme = settings.theme;
  if (window.monaco) syntaxApply();
  const dark = settings.theme === 'dark';
  const tb = $('#btnTheme'); if (tb) tb.innerHTML = icon(dark ? 'sun' : 'moon');
  if (state.active && state.active.type === 'md' && state.active.viewMode !== 'editor') renderMdPreview(true);
}
function applyEditorOptions() {
  if (!editor) return;
  editor.updateOptions({
    fontSize: settings.fontSize, fontFamily: settings.fontFamily, wordWrap: settings.wordWrap ? 'on' : 'off',
    minimap: { enabled: settings.minimap }, renderWhitespace: settings.whitespace ? 'all' : 'selection',
    stickyScroll: { enabled: settings.stickyScroll },
    lineHeight: settings.lineHeight || 0, fontLigatures: !!settings.fontLigatures,
  });
  syntaxBrackets();
  renderToolbarState();
}

/* ---------- Главное меню ---------- */
function mi(id, extra = {}) {
  const c = CMD[id];
  if (!c) return null;
  return Object.assign({ label: c.label.replace(/^[A-Za-zА-Яа-я ]+: /, ''), key: keyLabel(id), run: () => runCmd(id), disabled: c.needsTab && !state.active }, extra);
}
function newFileMenuItems() {
  return [
    ['newSql', 'sql', 'SQL-скрипт'], ['newMd', 'md', 'Markdown'], ['newJson', 'json', 'JSON'], ['newVba', 'vba', 'Модуль VBA'],
    ['newHtml', 'html', 'HTML-страница'], ['newCss', 'css', 'Стили CSS'], ['newJs', 'js', 'JavaScript'], ['newText', 'text', 'Текстовый файл'],
  ].map(([id, t, label]) => ({ label, badge: TYPES[t].badge, badgeColor: TYPES[t].color, run: () => runCmd(id) }));
}
const MENUS = {
  'Файл': () => [
    mi('newProject', { icon: 'plus' }),
    { header: 'Новый файл' },
    ...newFileMenuItems(),
    state.project ? mi('newInProject', { icon: 'file-plus' }) : null,
    { sep: true },
    mi('openFolder', { icon: 'folder-open' }),
    mi('openFile', { icon: 'file' }),
    mi('projects', { icon: 'app-window' }),
    { label: 'Недавние проекты…', icon: 'clock', run: () => openRecentDialog() },
    { sep: true },
    mi('save', { icon: 'save' }), mi('saveAs'), mi('saveAll', { icon: 'save-all' }),
    { sep: true },
    mi('closeTab'), mi('closeAll'), state.project ? mi('closeProject') : null,
    { sep: true },
    mi('settings', { icon: 'settings' }),
  ],
  'Правка': () => [
    mi('undo', { icon: 'undo' }), mi('redo', { icon: 'redo' }),
    { sep: true },
    mi('formatDoc', { icon: 'wand' }), mi('comment', { icon: 'comment' }),
    { sep: true },
    mi('dupLine'), mi('delLine'), mi('moveUp', { icon: 'arrow-up' }), mi('moveDown', { icon: 'arrow-down' }),
    { sep: true },
    mi('upper'), mi('lower'), mi('sortLines', { icon: 'sort' }), mi('sortLinesDesc'), mi('uniqueLines', { icon: 'list-x' }),
    { sep: true },
    mi('trimTrailing', { icon: 'eraser' }), mi('toSpaces'), mi('toTabs'),
  ],
  'Поиск': () => [
    mi('find', { icon: 'search' }), mi('replace', { icon: 'replace' }), mi('findInFiles'),
    { sep: true },
    mi('quickOpen', { icon: 'file' }), mi('gotoLine'), mi('gotoSymbol'), mi('selectAllOcc'),
    { sep: true },
    mi('compare', { icon: 'diff' }), mi('compareSaved'),
    { sep: true },
    mi('palette', { icon: 'command' }),
  ],
  'Вид': () => [
    mi('toggleSidebar', { icon: 'panel-left', checked: settings.sidebar }),
    mi('toggleRight', { icon: 'panel-right', checked: settings.rightPanel && settings.rightTab === 'outline' }),
    mi('aiChat', { icon: 'sparkles', checked: settings.rightPanel && settings.rightTab === 'ai', label: 'Панель ИИ' }),
    { sep: true },
    mi('wordWrap', { checked: settings.wordWrap }), mi('minimap', { checked: settings.minimap }), mi('whitespace', { checked: settings.whitespace }),
    { sep: true },
    mi('zoomIn'), mi('zoomOut'), mi('zoomReset'),
    { sep: true },
    mi('foldAll', { icon: 'collapse' }), mi('unfoldAll', { icon: 'expand' }),
    { sep: true },
    { header: 'Тема' },
    mi('themeDark', { checked: settings.theme === 'dark', label: 'Тёмная' }),
    mi('themeLight', { checked: settings.theme === 'light', label: 'Светлая' }),
    mi('themeClassic', { checked: settings.theme === 'classic', label: 'Классическая (Notepad++)' }),
    mi('syntaxPick', { icon: 'wand' }), mi('syntaxStyles', { icon: 'settings' }), mi('syntaxInspect', { icon: 'help' }),
  ],
  'Проект': () => [
    mi('newProject', { icon: 'plus' }),
    mi('openFolder', { icon: 'folder-open' }),
    mi('projects', { icon: 'app-window' }),
    { sep: true },
    mi('importZip', { icon: 'upload' }),
    mi('importFolder', { icon: 'hard-drive' }),
    { sep: true },
    mi('projectZip', { icon: 'package', disabled: !state.project }),
    mi('exportToDisk', { icon: 'download', disabled: !state.project || state.project.kind !== 'browser' }),
    { sep: true },
    mi('newInProject', { icon: 'file-plus', disabled: !state.project }),
    { label: 'Новая папка…', icon: 'folder-plus', disabled: !state.project, run: () => nodeNewFolder() },
    { label: 'Загрузить файлы в проект…', icon: 'upload', disabled: !state.project, run: async () => { const f = await pickFiles(); if (f.length) uploadFilesTo(null, f); } },
    mi('revealActive', { disabled: !(state.active && state.active.path) }),
    mi('refreshTree', { icon: 'refresh', disabled: !state.project }),
    { sep: true },
    mi('closeProject', { disabled: !state.project }),
    { sep: true },
    mi('dbSchema', { icon: 'database', label: 'Схема базы данных SQL…' }),
    mi('dbExplore', { icon: 'network', label: 'Обозреватель схемы: граф и ERD', disabled: !dbHasAny() }),
  ],
  'GitHub': () => [
    mi('ghPanel', { icon: 'git-branch', label: 'Панель изменений' }),
    { sep: true },
    mi('ghOpen', { icon: 'github', label: 'Открыть репозиторий…' }),
    mi('ghPublish', { icon: 'cloud-up', label: 'Опубликовать проект…', disabled: !state.project || !!git.link }),
    { sep: true },
    mi('ghPush', { icon: 'cloud-up', label: 'Отправить изменения', disabled: !git.link }),
    mi('ghPull', { icon: 'cloud-down', label: 'Получить изменения', disabled: !git.link }),
    { sep: true },
    mi('ghConnect', { icon: 'key', label: ghConnected() ? 'Подключение и токен…' : 'Подключить GitHub…' }),
  ],
  'ИИ': () => [
    mi('aiChat', { icon: 'message', label: 'Открыть чат' }),
    mi('aiEdit', { icon: 'sparkles', label: 'Изменить выделенное…' }),
    mi('aiExplain', { label: 'Объяснить код' }),
    mi('aiFix', { label: 'Найти ошибки' }),
    { sep: true },
    mi('aiNewChat', { icon: 'plus', label: 'Новый чат' }),
    mi('aiChats', { icon: 'clock', label: 'История чатов…' }),
    mi('aiChatMode', { icon: 'message', label: 'Обычный чат (без кода)', checked: ai.mode === 'chat' }),
    mi('aiDevMode', { icon: 'code', label: 'Разработка (проект и код)', checked: ai.mode === 'dev' }),
    mi('aiWide', { icon: 'maximize', label: 'Чат на всё окно' }),
    { sep: true },
    mi('memSetup', { icon: 'book', label: 'Память проекта…', disabled: !state.project }),
    mi('memClose', { icon: 'save', label: 'Закрыть сессию и обновить буфер', disabled: !state.project }),
    mi('memDecision', { label: 'Записать решение в журнал', disabled: !state.project }),
    mi('aiSettings', { icon: 'key', label: 'Подключение и ключ API…' }),
  ],
  'Справка': () => [
    mi('shortcuts', { icon: 'keyboard' }),
    { label: 'Исходный код на GitHub', icon: 'github', run: () => window.open(REPO_URL, '_blank', 'noopener') },
    mi('installApp', { icon: 'download', label: 'Установить как приложение…', disabled: pwa.installed }),
    { sep: true },
    mi('about', { icon: 'info' }),
  ],
};
function buildMenubar() {
  const host = $('#menus');
  host.innerHTML = '';
  for (const name of Object.keys(MENUS)) {
    const b = el('button', { class: 'menu-top', type: 'button', text: name });
    const open = () => showMenu(MENUS[name](), { anchor: b, owner: b, minWidth: 250 });
    b.addEventListener('mousedown', e => { e.preventDefault(); if (b.classList.contains('open')) closeMenus(); else open(); });
    b.addEventListener('mouseenter', () => { if (openMenuOwner && openMenuOwner !== b && openMenuOwner.classList.contains('menu-top')) open(); });
    host.append(b);
  }
  $('#mbAi').addEventListener('click', () => aiReady() ? runCmd('aiChat') : aiSettingsDialog());
}

/* ---------- Панель инструментов ---------- */
function tbBtn(o) {
  const b = el('button', { class: 'tb-btn' + (o.cls ? ' ' + o.cls : ''), type: 'button', title: o.title || (o.cmd && CMD[o.cmd] ? CMD[o.cmd].label + (keyLabel(o.cmd) ? ' (' + keyLabel(o.cmd) + ')' : '') : o.label || '') });
  if (o.id) b.id = o.id;
  if (o.cmd) b.dataset.cmd = o.cmd;
  if (o.icon) b.insertAdjacentHTML('beforeend', icon(o.icon));
  if (o.text) b.append(el('span', { class: 'tb-text', text: o.text }));
  if (o.label) b.append(el('span', { class: 'tb-label' + (o.optLabel ? ' opt' : ''), text: o.label }));
  if (o.menuOnly) {
    b.insertAdjacentHTML('beforeend', icon('chevron-down', 'tb-caret'));
    b.addEventListener('click', () => { if (b.classList.contains('open')) { closeMenus(); return; } showMenu(o.menuOnly(), { anchor: b, owner: b, minWidth: 220 }); });
  } else if (o.cmd) b.addEventListener('click', () => runCmd(o.cmd));
  else if (o.run) b.addEventListener('click', o.run);
  return b;
}
function tbItem(o) {
  if (o.sep) return el('div', { class: 'tb-sep' });
  if (o.segment) {
    const seg = el('div', { class: 'segment' });
    for (const s of o.segment) {
      const b = el('button', { class: 'seg-btn', type: 'button', title: CMD[s.cmd].label.replace(/^Вид: /, ''), dataset: { cmd: s.cmd } });
      b.innerHTML = icon(s.icon);
      b.append(el('span', { class: 'tb-label', text: s.label }));
      b._active = s.active;
      b.addEventListener('click', () => runCmd(s.cmd));
      seg.append(b);
    }
    seg._item = o;
    return seg;
  }
  if (o.menu) {
    const g = el('div', { class: 'tb-group' });
    const main = tbBtn(Object.assign({}, o, { menu: null }));
    const split = el('button', { class: 'tb-btn tb-split', type: 'button', title: o.menuTitle || 'Параметры', html: icon('chevron-down') });
    split.addEventListener('click', () => { if (split.classList.contains('open')) { closeMenus(); return; } showMenu(o.menu(), { anchor: g, owner: split, minWidth: 220 }); });
    g.append(main, split);
    g._item = o;
    return g;
  }
  const b = tbBtn(o);
  b._item = o;
  return b;
}
function buildMainToolbar() {
  const main = $('#mainTools'), right = $('#rightTools');
  main.innerHTML = ''; right.innerHTML = '';
  const newG = tbItem({ cmd: 'newFile', icon: 'file-plus', title: 'Новый файл (Alt+N)', menu: () => [mi('newProject', { icon: 'plus', label: 'Новый проект…' }), { sep: true }, ...newFileMenuItems(), state.project ? { sep: true } : null, state.project ? mi('newInProject', { icon: 'file-plus' }) : null], menuTitle: 'Новый файл или проект' });
  main.append(el('div', { class: 'tb-row' },
    newG,
    tbBtn({ cmd: 'openFolder', icon: 'folder-open', label: 'Папка', title: 'Открыть папку как проект (Ctrl+Alt+O)' }),
    tbBtn({ cmd: 'openFile', icon: 'file', title: 'Открыть файл (Ctrl+O)' }),
    tbBtn({ cmd: 'save', icon: 'save', title: 'Сохранить (Ctrl+S)' }),
    tbBtn({ cmd: 'saveAll', icon: 'save-all', title: 'Сохранить все (Ctrl+Alt+S)' }),
    el('div', { class: 'tb-sep' }),
    tbBtn({ cmd: 'undo', icon: 'undo', title: 'Отменить (Ctrl+Z)' }),
    tbBtn({ cmd: 'redo', icon: 'redo', title: 'Повторить (Ctrl+Y)' }),
    el('div', { class: 'tb-sep' }),
    tbBtn({ cmd: 'find', icon: 'search', title: 'Найти (Ctrl+F)' }),
    tbBtn({ cmd: 'replace', icon: 'replace', title: 'Заменить (Ctrl+H)' }),
  ));
  right.append(el('div', { class: 'tb-row' },
    tbBtn({ cmd: 'installApp', icon: 'download', label: 'Установить', id: 'btnInstall', title: 'Установить CodePad как приложение на компьютер или телефон' }),
    tbBtn({ cmd: 'aiChat', icon: 'sparkles', label: 'ИИ', cls: 'ai-btn', id: 'btnAi', title: 'ИИ-помощник: чат по коду и проекту (Ctrl+L)' }),
    el('div', { class: 'tb-sep' }),
    tbBtn({ cmd: 'wordWrap', icon: 'wrap', id: 'btnWrap', title: 'Перенос строк (Alt+Z)' }),
    tbBtn({ cmd: 'toggleSidebar', icon: 'panel-left', id: 'btnSidebar', title: 'Панель проекта (Ctrl+B)' }),
    tbBtn({ cmd: 'toggleRight', icon: 'panel-right', id: 'btnRight', title: 'Структура и проблемы (Ctrl+Alt+B)' }),
    tbBtn({ cmd: 'cycleTheme', icon: 'moon', id: 'btnTheme', title: 'Сменить тему: тёмная → светлая → классическая' }),
    tbBtn({ cmd: 'settings', icon: 'settings', title: 'Настройки (Ctrl+,)' }),
  ));
  pwaRenderButton();
}
function renderToolbar() {
  const host = $('#typeTools');
  host.innerHTML = '';
  const t = state.active;
  const wrap = $('#typeWrap');
  if (!t) { wrap.hidden = true; return; }
  wrap.hidden = false;
  const T = TYPES[t.type];
  wrap.style.setProperty('--tc', `var(${T.color})`);
  const chip = el('span', { class: 'type-chip', text: t.type === 'text' ? (MONACO_LABEL[t.lang] || 'Текст') : T.label, title: T.tools });
  host.append(chip);
  const row = el('div', { class: 'tb-row' });
  for (const o of TOOLBARS[t.type] || TOOLBARS.text) row.append(tbItem(o));
  row.append(el('div', { class: 'tb-sep' }), tbItem(AI_TOOL));
  const more = el('button', { class: 'tb-btn tb-more', type: 'button', title: 'Остальные инструменты', html: icon('more') });
  more.append(el('span', { class: 'tb-label', text: 'Ещё' }));
  more.addEventListener('click', () => { if (more.classList.contains('open')) { closeMenus(); return; } showMenu(overflowMenu(row), { anchor: more, owner: more, align: 'right', minWidth: 240 }); });
  more.hidden = true;
  row.append(more);
  host.append(row);
  renderToolbarState();
  fitTypeTools();
}
function overflowMenu(row) {
  const items = [];
  for (const n of row.children) {
    if (!n.classList.contains('tb-hidden') || !n._item) continue;
    const o = n._item;
    if (o.segment) { items.push({ header: 'Вид' }); for (const s of o.segment) items.push({ label: s.label, icon: s.icon, checked: s.active(state.active), run: () => runCmd(s.cmd) }); items.push({ sep: true }); continue; }
    if (o.menuOnly) { items.push({ header: o.label || o.title }); items.push(...o.menuOnly()); items.push({ sep: true }); continue; }
    const label = o.cmd && CMD[o.cmd] ? CMD[o.cmd].label.replace(/^[A-Za-zА-Яа-я ]+: /, '') : (o.label || o.title);
    items.push({ label, icon: o.icon, key: o.cmd ? keyLabel(o.cmd) : '', run: () => o.cmd ? runCmd(o.cmd) : o.run && o.run() });
    if (o.menu) items.push(...o.menu().map(x => x && x.header ? x : x && !x.sep ? Object.assign({}, x, { label: '   ' + x.label }) : x));
  }
  while (items.length && items[items.length - 1].sep) items.pop();
  return items;
}
function fitTypeTools() {
  const host = $('#typeTools');
  const row = host.querySelector('.tb-row');
  if (!row) return;
  const more = row.querySelector('.tb-more');
  const kids = [...row.children].filter(n => n !== more);
  kids.forEach(n => n.classList.remove('tb-hidden'));
  more.hidden = true;
  const fits = () => host.scrollWidth <= host.clientWidth + 1;
  if (fits()) return;
  more.hidden = false;
  const order = [
    ...kids.filter(n => n._item && !n._item.show && !n._item.segment).reverse(),
    ...kids.filter(n => n._item && n._item.show).reverse(),
    ...kids.filter(n => n._item && n._item.segment),
  ];
  for (const n of order) {
    if (fits()) break;
    n.classList.add('tb-hidden');
    // разделители, после которых не осталось видимых кнопок, тоже прячем
    for (let i = 0; i < kids.length; i++) {
      const k = kids[i];
      if (!k.classList.contains('tb-sep')) continue;
      let j = i + 1, any = false;
      while (j < kids.length && !kids[j].classList.contains('tb-sep')) { if (!kids[j].classList.contains('tb-hidden')) any = true; j++; }
      k.classList.toggle('tb-hidden', !any);
    }
  }
}
const fitTypeToolsSoon = debounce(fitTypeTools, 80);
window.addEventListener('resize', fitTypeToolsSoon);
function renderToolbarState() {
  const t = state.active;
  for (const b of $$('#typeTools .seg-btn')) b.classList.toggle('on', !!(t && b._active && b._active(t)));
  const con = $('#typeTools [data-cmd="webConsole"]'); if (con) con.classList.toggle('on', !!web.consoleOpen);
  const tog = (id, on) => { const b = $(id); if (b) b.classList.toggle('on', !!on); };
  tog('#btnWrap', settings.wordWrap);
  tog('#btnSidebar', settings.sidebar);
  tog('#btnRight', settings.rightPanel && settings.rightTab === 'outline');
  tog('#btnAi', settings.rightPanel && settings.rightTab === 'ai');
  const ed = !!t;
  for (const id of ['save', 'undo', 'redo', 'find', 'replace']) { const b = $(`#mainTools [data-cmd="${id}"]`); if (b) b.disabled = !ed; }
}

/* ---------- Вкладки ---------- */
let dragTab = null;
function renderTabs() {
  const bar = $('#tabbar');
  bar.innerHTML = '';
  bar.classList.toggle('no-tabs', !state.tabs.length);
  for (const t of state.tabs) {
    const dirty = isDirty(t);
    const cls = 'tab' + (t === state.active ? ' active' : '') + (dirty ? ' dirty' : '') + (t.deleted ? ' deleted' : '') + (t.externalChange ? ' conflict' : '');
    const tip = (t.path || (t.untitled ? 'Новый файл (не сохранён)' : t.name)) + (dirty ? ' — есть несохранённые изменения' : '') + (t.deleted ? ' — удалён с диска' : '') + (t.externalChange ? ' — изменён другой программой' : '');
    const tab = el('div', { class: cls, title: tip, draggable: 'true', role: 'tab', style: { '--tc': `var(${TYPES[t.type].color})` } },
      el('span', { class: 'badge', text: t.type === 'text' ? badgeFor(t.name) : TYPES[t.type].badge, style: { '--bc': `var(${TYPES[t.type].color})` } }),
      el('span', { class: 'tab-name', text: t.name }));
    const close = el('button', { class: 'tab-close', type: 'button', title: 'Закрыть (Alt+W)', html: icon('x') });
    close.addEventListener('click', e => { e.stopPropagation(); closeTab(t); });
    tab.append(close);
    tab.addEventListener('mousedown', e => { if (e.button === 1) { e.preventDefault(); closeTab(t); } });
    tab.addEventListener('click', () => { if (state.active !== t) activateTab(t); });
    tab.addEventListener('contextmenu', e => { e.preventDefault(); tabContextMenu(t, e.clientX, e.clientY); });
    tab.addEventListener('dragstart', e => { dragTab = t; tab.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-codepad-tab', t.id); });
    tab.addEventListener('dragend', () => { dragTab = null; renderTabs(); });
    tab.addEventListener('dragover', e => {
      if (!dragTab || dragTab === t) return;
      e.preventDefault();
      const r = tab.getBoundingClientRect(), after = e.clientX > r.left + r.width / 2;
      tab.classList.toggle('drop-after', after); tab.classList.toggle('drop-before', !after);
    });
    tab.addEventListener('dragleave', () => tab.classList.remove('drop-after', 'drop-before'));
    tab.addEventListener('drop', e => {
      if (!dragTab || dragTab === t) return;
      e.preventDefault();
      const after = tab.classList.contains('drop-after');
      state.tabs.splice(state.tabs.indexOf(dragTab), 1);
      state.tabs.splice(state.tabs.indexOf(t) + (after ? 1 : 0), 0, dragTab);
      dragTab = null; renderTabs(); saveSessionSoon();
    });
    bar.append(tab);
  }
}
function tabContextMenu(t, x, y) {
  const idx = state.tabs.indexOf(t);
  showMenu([
    { label: 'Закрыть', key: kbd('Alt+W'), run: () => closeTab(t) },
    { label: 'Закрыть остальные', disabled: state.tabs.length < 2, run: () => closeTabs(state.tabs.filter(x => x !== t)) },
    { label: 'Закрыть вкладки справа', disabled: idx === state.tabs.length - 1, run: () => closeTabs(state.tabs.slice(idx + 1)) },
    { label: 'Закрыть сохранённые', run: () => closeTabs(state.tabs.filter(x => !isDirty(x))) },
    { label: 'Закрыть все', run: () => closeTabs(state.tabs.slice()) },
    { sep: true },
    { label: 'Сохранить', icon: 'save', run: () => saveTab(t) },
    { label: 'Сохранить как…', run: () => saveTab(t, { as: true }) },
    { label: 'Сравнить с сохранённым', icon: 'diff', disabled: t.untitled, run: () => { activateTab(t); compareWithSaved(); } },
    { sep: true },
    t.path ? { label: 'Показать в дереве проекта', icon: 'folder-open', run: () => revealInTree(t.path) } : null,
    t.type === 'html' ? { label: 'Открыть в браузере', icon: 'globe', run: () => webOpenInBrowser(t) } : null,
    { label: 'Копировать путь', icon: 'copy', run: () => copyText(t.path || t.name).then(() => toast('Скопировано', 'ok', 1000)) },
    { label: 'Спросить ИИ об этом файле', icon: 'sparkles', run: () => { activateTab(t); aiOpenPanel(); } },
  ], { x, y });
}

/* ---------- Строка состояния ---------- */
function setStatusFlash(msg, kind = 'info') {
  const f = $('#sbFlash');
  if (!f) return;
  f.textContent = msg;
  f.className = 'sb-item sb-flash show ' + kind;
  clearTimeout(f._t);
  f._t = setTimeout(() => f.classList.remove('show'), 3200);
}
function updateStatus() {
  const sb = $('#statusbar');
  const t = state.active;
  sb.classList.toggle('no-file', !t);
  const show = (id, on) => { const n = $(id); if (n) n.hidden = !on; };
  ['#sbType', '#sbPos', '#sbLines', '#sbIndent', '#sbEnc', '#sbEol', '#sbState', '#sbProblems'].forEach(id => show(id, !!t));
  if (!t) {
    show('#sbSel', false);
    $('#sbPath').textContent = state.project ? 'Проект: ' + state.project.name : '';
    return;
  }
  sb.style.setProperty('--tc', `var(${TYPES[t.type].color})`);
  const typeLabel = t.type === 'text' ? (MONACO_LABEL[t.lang] || 'Текст') : TYPES[t.type].label;
  $('#sbType').innerHTML = '<span class="sb-dot"></span>';
  $('#sbType').append(el('span', { class: 'sb-type', text: typeLabel }));
  const m = t.model;
  const pos = editor && editor.getModel() === m ? editor.getPosition() : null;
  $('#sbPos').textContent = pos ? `Стр ${pos.lineNumber}, стб ${pos.column}` : '';
  const sel = editor && editor.getModel() === m ? editor.getSelections() : null;
  let selChars = 0, selLines = 0;
  if (sel) for (const s of sel) if (!s.isEmpty()) { selChars += m.getValueLengthInRange(s); selLines += s.endLineNumber - s.startLineNumber + 1; }
  show('#sbSel', selChars > 0);
  if (selChars) $('#sbSel').textContent = `Выделено: ${selChars} ${plural(selChars, 'символ', 'символа', 'символов')}` + (selLines > 1 ? `, ${selLines} стр.` : '') + (sel.length > 1 ? ` (${sel.length} курсора)` : '');
  const lc = m.getLineCount();
  $('#sbLines').textContent = `${lc} ${plural(lc, 'строка', 'строки', 'строк')}`;
  const o = m.getOptions();
  $('#sbIndent').textContent = o.insertSpaces ? `Пробелы: ${o.indentSize || o.tabSize}` : `Табуляция: ${o.tabSize}`;
  const enc = $('#sbEnc');
  enc.textContent = ENC_SHORT[t.encoding] || t.encoding;
  enc.classList.toggle('accent', t.encoding !== 'utf-8');
  $('#sbEol').textContent = t.eol;
  const st = $('#sbState');
  const dirty = isDirty(t);
  st.className = 'sb-item ' + (t.deleted ? 'st-err' : dirty ? 'st-dirty' : t.untitled ? 'st-new' : 'st-saved');
  st.textContent = t.deleted ? 'Удалён с диска' : dirty ? '● Изменён' : t.untitled ? 'Новый' : '✓ Сохранён';
  const p = $('#sbPath');
  p.textContent = t.path ? (state.project ? state.project.name + '/' : '') + t.path : t.untitled ? 'не сохранён' : t.name;
  p.title = p.textContent;
  const probs = t.problems || [];
  const ne = probs.filter(x => x.severity === 'error').length, nw = probs.length - ne;
  const pb = $('#sbProblems');
  pb.innerHTML = '';
  if (!ne && !nw) pb.append(el('span', { class: 'sb-ok', html: icon('check') + '<span>Нет проблем</span>' }));
  else {
    if (ne) pb.append(el('span', { class: 'sb-err', html: icon('error') + `<span>${ne}</span>` }));
    if (nw) pb.append(el('span', { class: 'sb-warn', html: icon('alert') + `<span>${nw}</span>` }));
  }
  pb.title = ne || nw ? `Ошибок: ${ne}, предупреждений: ${nw} — показать список` : 'Проблем не найдено';
  dbRenderStatus();
}
const updateStatusSoon = debounce(() => updateStatus(), 60);
function updateTitle() {
  const t = state.active;
  const parts = [];
  if (t) parts.push((isDirty(t) ? '● ' : '') + t.name);
  if (state.project) parts.push(state.project.name);
  parts.push(APP_NAME);
  document.title = parts.join(' — ');
}
function statusMenus() {
  $('#sbType').addEventListener('click', e => {
    const t = state.active; if (!t) return;
    const langs = [['sql', 'SQL'], ['markdown', 'Markdown'], ['json', 'JSON'], ['vba', 'VBA'], ['html', 'HTML'], ['css', 'CSS'], ['javascript', 'JavaScript'],
    ['typescript', 'TypeScript'], ['xml', 'XML'], ['python', 'Python'], ['powershell', 'PowerShell'], ['yaml', 'YAML'], ['ini', 'INI'], ['csharp', 'C#'], ['plaintext', 'Обычный текст']];
    showMenu([{ header: 'Язык (подсветка и инструменты)' }, ...langs.map(([id, l]) => ({ label: l, checked: t.lang === id, run: () => { setTabLanguage(t, id); saveSessionSoon(); } })),
    { sep: true }, { label: 'Определить по расширению', run: () => setTabLanguage(t, monacoLangFor(t.name)) }], { anchor: e.currentTarget, above: true, minWidth: 220 });
  });
  $('#sbPos').addEventListener('click', () => runCmd('gotoLine'));
  $('#sbProblems').addEventListener('click', () => { settings.rightPanel = true; saveSettings(); applyLayout(); showRightTab('outline'); const p = $('#rpProblems'); if (p) p.scrollIntoView({ block: 'start' }); });
  $('#sbIndent').addEventListener('click', e => {
    const t = state.active; if (!t) return;
    const o = t.model.getOptions();
    const set = (spaces, size) => () => { t.model.updateOptions({ insertSpaces: spaces, tabSize: size, indentSize: size }); updateStatus(); };
    showMenu([{ header: 'Отступ' },
    ...[2, 4].map(n => ({ label: `Пробелы: ${n}`, checked: o.insertSpaces && o.tabSize === n, run: set(true, n) })),
    ...[2, 4, 8].map(n => ({ label: `Табуляция: ${n}`, checked: !o.insertSpaces && o.tabSize === n, run: set(false, n) })),
    { sep: true }, mi('toSpaces'), mi('toTabs'),
    { label: 'Определить по содержимому', run: () => { t.model.detectIndentation(settings.insertSpaces, settings.tabSize); updateStatus(); } }], { anchor: e.currentTarget, above: true, minWidth: 220 });
  });
  $('#sbEnc').addEventListener('click', e => {
    const t = state.active; if (!t) return;
    showMenu([
      { header: 'Сохранять в кодировке' },
      ...ENCODINGS.map(x => ({ label: x.label, checked: t.encoding === x.id, run: () => { if (t.encoding === x.id) return; t.encoding = x.id; t.metaDirty = true; renderTabs(); updateStatus(); setStatusFlash('Кодировка изменится при сохранении', 'info'); } })),
      { sep: true },
      { header: 'Открыть заново в кодировке' },
      ...ENCODINGS.filter(x => x.id !== 'utf-8-bom').map(x => ({
        label: x.label, disabled: !t.rawBytes, run: async () => {
          if (isDirty(t) && !(await confirmDialog('Перечитать файл', 'Несохранённые изменения будут потеряны. Продолжить?', { okLabel: 'Перечитать', danger: true }))) return;
          reloadTabFromBytes(t, t.rawBytes, null, x.id); toast(`Файл перечитан как ${ENC_SHORT[x.id]}`, 'ok', 1500);
        }
      })),
    ], { anchor: e.currentTarget, above: true, align: 'right', minWidth: 260 });
  });
  $('#sbEol').addEventListener('click', e => {
    const t = state.active; if (!t) return;
    const set = v => () => { if (t.eol === v) return; t.eol = v; t.model.setEOL(v === 'CRLF' ? 1 : 0); t.metaDirty = true; renderTabs(); updateStatus(); };
    showMenu([{ header: 'Конец строки' }, { label: 'CRLF — Windows', checked: t.eol === 'CRLF', run: set('CRLF') }, { label: 'LF — Unix, macOS, веб', checked: t.eol === 'LF', run: set('LF') }], { anchor: e.currentTarget, above: true, align: 'right', minWidth: 200 });
  });
  $('#sbAi').addEventListener('click', () => aiReady() ? runCmd('aiChat') : aiSettingsDialog());
  $('#sbGit').addEventListener('click', () => runCmd('ghPanel'));
  $('#sbDb').addEventListener('click', () => dbDialog());
}
