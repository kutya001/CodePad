/* ============================================================
   «Хром» приложения: главное меню, панели инструментов,
   вкладки, строка состояния, тема, параметры редактора
   ============================================================ */

/* ---------- Горячие клавиши (подписи в меню) ---------- */
const KEYMAP = {
  'Ctrl+S': 'save', 'Ctrl+Shift+S': 'saveAs', 'Ctrl+Alt+S': 'saveAll',
  'Ctrl+O': 'openFile', 'Ctrl+Alt+O': 'openFolder', 'Alt+N': 'newFile', 'Ctrl+N': 'newFile', 'Alt+Shift+N': 'newInProject', 'Alt+W': 'closeTab', 'Ctrl+W': 'closeTab',
  'Alt+Shift+T': 'reopenTab', 'Ctrl+Shift+T': 'reopenTab',
  'Ctrl+P': 'quickOpen', 'Ctrl+Shift+P': 'palette', 'F1': 'palette',
  'Ctrl+Shift+F': 'findInFiles', 'Ctrl+Shift+H': 'replaceInFiles', 'Ctrl+B': 'toggleSidebar', 'Ctrl+Alt+B': 'toggleRight',
  'Alt+Z': 'wordWrap', 'Ctrl+Equal': 'zoomIn', 'Ctrl+Shift+Equal': 'zoomIn', 'Ctrl+NumpadAdd': 'zoomIn', 'Ctrl+Minus': 'zoomOut', 'Ctrl+NumpadSubtract': 'zoomOut', 'Ctrl+Digit0': 'zoomReset',
  'Alt+PageDown': 'nextTab', 'Alt+PageUp': 'prevTab', 'Ctrl+Tab': 'nextTab', 'Ctrl+Shift+Tab': 'prevTab',
  'Shift+Alt+F': 'formatDoc', 'Ctrl+Alt+C': 'vbaCopyVbe', 'Ctrl+L': 'aiChat', 'Ctrl+I': 'aiEdit', 'Ctrl+Comma': 'settings',
  'Ctrl+Shift+V': 'viewCycle', 'Ctrl+Shift+G': 'ghPanel', 'Ctrl+Enter': 'webRun', 'Ctrl+Backquote': 'webConsole',
  'Ctrl+F2': 'bmToggle', 'F2': 'bmNext', 'Shift+F2': 'bmPrev', 'Alt+C': 'columnEdit', 'Shift+F11': 'zen', 'Alt+Shift+R': 'macroRec', 'Alt+Shift+P': 'macroPlay',
  'Alt+F3': 'findAllHere', 'Alt+Shift+F3': 'findAllOpen', 'Insert': 'overtype', 'Alt+Shift+V': 'clipHistory', 'Alt+F5': 'changeNext', 'Alt+Shift+F5': 'changePrev', 'Ctrl+Alt+P': 'printFile', 'Alt+Shift+H': 'fileHistory',
};
/** Клавиши Notepad++ (включаются в настройках): заменяют одноимённые клавиши Monaco */
const NPP_KEYS = {
  'Ctrl+D': 'dupLine', 'Ctrl+Shift+D': 'addNextOcc', 'Ctrl+Shift+ArrowUp': 'moveUp', 'Ctrl+Shift+ArrowDown': 'moveDown', 'Ctrl+J': 'lnJoin',
  'Ctrl+U': 'lower', 'Ctrl+Shift+U': 'upper', 'Ctrl+Q': 'comment',
};
/** Клавиши, которые обрабатывает сам Monaco — только для подписей */
const EDITOR_KEYS = {
  find: 'Ctrl+F', replace: 'Ctrl+H', gotoLine: 'Ctrl+G', gotoSymbol: 'Ctrl+Shift+O', comment: 'Ctrl+/', undo: 'Ctrl+Z', redo: 'Ctrl+Y',
  dupLine: 'Shift+Alt+↓', delLine: 'Ctrl+Shift+K', moveUp: 'Alt+↑', moveDown: 'Alt+↓', selectAllOcc: 'Ctrl+Shift+L', foldAll: 'Ctrl+K Ctrl+0', unfoldAll: 'Ctrl+K Ctrl+J',
  cut: 'Ctrl+X', copy: 'Ctrl+C', paste: 'Ctrl+V', selectAll: 'Ctrl+A', findNext: 'F3', findPrev: 'Shift+F3', goDef: 'F12', suggest: 'Ctrl+Пробел', paramHints: 'Ctrl+Shift+Пробел',
  bracketGo: 'Ctrl+Shift+\\', addNextOcc: 'Ctrl+D', indentMore: 'Tab', indentLess: 'Shift+Tab', lnInsertBelow: 'Ctrl+Enter', foldHere: 'Ctrl+Shift+[', unfoldHere: 'Ctrl+Shift+]',
};
const KEY_PRETTY = { Equal: '+', Minus: '−', Digit0: '0', Comma: ',', Backquote: '`', PageDown: 'PgDn', PageUp: 'PgUp', NumpadAdd: 'Num+', NumpadSubtract: 'Num−', ArrowUp: '↑', ArrowDown: '↓' };
/** Клавиши, которые заняты браузером во вкладке: подписываем ими только в установленном приложении */
const KEYS_APP_ONLY = new Set(['Ctrl+N', 'Ctrl+W', 'Ctrl+Shift+T', 'Ctrl+Tab', 'Ctrl+Shift+Tab']);
function keyLabel(id) {
  if (settings.keys && Object.hasOwn(settings.keys, id)) return keysPretty(settings.keys[id]);
  const find = map => Object.keys(map).find(x => map[x] === id && !KEYS_APP_ONLY.has(x));
  const k = settings.nppKeys && id !== 'comment' && find(NPP_KEYS);
  if (!k && EDITOR_KEYS[id]) return kbd(EDITOR_KEYS[id]);
  const c = k || find(KEYMAP);
  if (c && KEYS_NORM[normCombo(c)] !== id) return ''; // клавишу забрала другая команда
  return c ? kbd(c.split('+').map(p => KEY_PRETTY[p] || p).join('+')) : '';
}
cmd('newFile', 'Новый файл', () => {
  if (state.active) state.active.auto = false; // пустой стартовый файл остаётся: пользователь попросил ещё один
  newUntitled('text');
});
cmd('webRun', 'Обновить просмотр / выполнить', () => { const t = state.active; if (!t) return; if (t.type === 'js') runCmd('jsRun'); else runCmd('webRefresh'); }, { needsTab: true });

/* ---------- Тема и параметры редактора ---------- */
function applyTheme(theme) {
  settings.theme = theme || settings.theme; saveSettings();
  document.documentElement.dataset.theme = settings.theme;
  if (window.monaco) syntaxApply();
  const mt = $('meta[name="theme-color"]'); if (mt) mt.content = getComputedStyle(document.documentElement).getPropertyValue('--chrome').trim() || '#f0f0f0';
  if (state.active && state.active.type === 'md' && state.active.viewMode !== 'editor') renderMdPreview(true);
}
function applyEditorOptions() {
  if (!editor) return;
  editor.updateOptions(editorLook());
  if (side.ed) side.ed.updateOptions(editorLook());
  syntaxBrackets();
  renderToolbarState();
}

/* ---------- Главное меню ---------- */
function mi(id, extra = {}) {
  const c = CMD[id];
  if (!c) return null;
  return Object.assign({ label: c.label.replace(/^[A-Za-zА-Яа-я ]+: /, ''), key: keyLabel(id), run: () => runCmd(id), disabled: c.needsTab && !state.active }, extra);
}
/** Вложенное меню */
const msub = (label, sub, extra = {}) => Object.assign({ label, sub: () => sub().filter(Boolean) }, extra);
const SEP = { sep: true };
function newFileMenuItems() {
  return [
    ['newText', 'text', 'Текстовый файл'], ['newSql', 'sql', 'SQL-скрипт'], ['newMd', 'md', 'Markdown'], ['newJson', 'json', 'JSON'], ['newVba', 'vba', 'Модуль VBA'],
    ['newHtml', 'html', 'HTML-страница'], ['newCss', 'css', 'Стили CSS'], ['newJs', 'js', 'JavaScript'],
  ].map(([id, t, label]) => ({ label, badge: TYPES[t].badge, badgeColor: TYPES[t].color, run: () => runCmd(id) })).concat(SEP, mi('designNewPage', { icon: 'layout', label: 'Страница из шаблона…' }));
}
const LANG_LIST = [['plaintext', 'Обычный текст'], ['sql', 'SQL'], ['vba', 'VBA'], ['json', 'JSON'], ['markdown', 'Markdown'], ['html', 'HTML'], ['css', 'CSS'], ['javascript', 'JavaScript'],
  ['typescript', 'TypeScript'], ['xml', 'XML'], ['python', 'Python'], ['powershell', 'PowerShell'], ['yaml', 'YAML'], ['ini', 'INI'], ['csharp', 'C#']];
function langMenu() {
  const t = state.active;
  return [
    ...LANG_LIST.map(([id, l]) => ({ label: l, checked: !!t && t.lang === id, disabled: !t, run: () => { t.langFixed = true; setTabLanguage(t, id); saveSessionSoon(); } })),
    msub('Другие языки', () => { const own = new Set(LANG_LIST.map(x => x[0])), seen = new Set(); return monaco.languages.getLanguages().filter(l => l.aliases && l.aliases[0] && !own.has(l.id) && !seen.has(l.id) && !/^cp-|freemarker|^json|^wgsl/.test(l.id) && seen.add(l.id)).map(l => ({ label: l.aliases[0], checked: !!t && t.lang === l.id, run: () => { t.langFixed = true; setTabLanguage(t, l.id); saveSessionSoon(); } })).sort((a, b) => a.label.localeCompare(b.label)); }, { disabled: !t }),
    SEP, { label: 'Определить по расширению', disabled: !t, run: () => { t.langFixed = false; setTabLanguage(t, monacoLangFor(t.name)); } },
  ];
}
function encodingMenu() {
  const t = state.active, off = !t;
  const save = ENCODINGS.map(x => ({
    label: x.label, checked: !!t && t.encoding === x.id, disabled: off,
    run: () => { if (t.encoding === x.id) return; t.encoding = x.id; t.metaDirty = true; renderTabs(); updateStatus(); toast(`При сохранении файл будет записан в ${ENC_SHORT[x.id]}`, 'info', 2500); },
  }));
  const open = ENCODINGS.filter(x => x.id !== 'utf-8-bom').map(x => ({
    label: x.label, disabled: off || !t.rawBytes, run: async () => {
      if (isDirty(t) && !(await confirmDialog('Перечитать файл', 'Несохранённые изменения будут потеряны. Продолжить?', { okLabel: 'Перечитать', danger: true }))) return;
      reloadTabFromBytes(t, t.rawBytes, null, x.id); toast(`Файл перечитан как ${ENC_SHORT[x.id]}`, 'ok', 1500);
    },
  }));
  return { save, open };
}
/** Режимы текущего файла: редактор, живой, конструктор, рядом, просмотр */
function viewMenuItems() {
  const t = state.active, seg = t && (TOOLBARS[t.type] || []).find(o => o.segment);
  return seg ? [...seg.segment.map(s => mi(s.cmd, { icon: s.icon, label: s.label, checked: s.active(t) })), SEP] : [];
}
const MENUS = {
  'Файл': () => [
    mi('newFile', { icon: 'file-plus' }),
    msub('Новый файл с типом', newFileMenuItems),
    mi('designNewPage', { icon: 'layout' }),
    mi('openFile', { icon: 'file' }),
    mi('openFolder', { icon: 'folder-open', label: 'Открыть папку…' }),
    msub('Недавние файлы', recentMenu, { icon: 'clock' }),
    { label: 'Недавние проекты…', run: () => openRecentDialog() },
    mi('reopenTab', { disabled: !state.closed.length }),
    SEP,
    mi('save', { icon: 'save' }), mi('saveAs'), mi('saveCopy'), mi('saveAll', { icon: 'save-all' }),
    SEP,
    mi('fileHistory', { icon: 'refresh' }),
    msub('Действия с файлом', () => [mi('renameFile', { icon: 'pencil', label: 'Переименовать…' }), mi('reload', { icon: 'refresh', disabled: !(state.active && state.active.handle) }), mi('tailFile', { icon: 'eye', checked: !!tail.tab && tail.tab === state.active }), mi('readOnly', { icon: 'lock', checked: !!(state.active && state.active.readOnly) }), SEP, mi('copyName'), mi('copyPath'), SEP, mi('deleteFile', { icon: 'trash', danger: true })], { disabled: !state.active }),
    mi('printFile', { icon: 'printer' }),
    SEP,
    mi('newProject', { icon: 'plus' }), mi('projects', { icon: 'app-window' }), mi('sessions'),
    SEP,
    mi('closeTab', { icon: 'x', label: 'Закрыть' }), mi('closeAll', { label: 'Закрыть все' }), msub('Закрыть несколько', closeManyMenu, { disabled: state.tabs.length < 2 }), state.project ? mi('closeProject') : null,
    SEP,
    mi('installApp', { icon: 'download', label: 'Установить как приложение…', disabled: pwa.installed }),
  ],
  'Правка': () => [
    mi('undo', { icon: 'undo' }), mi('redo', { icon: 'redo' }),
    SEP,
    mi('cut', { icon: 'scissors' }), mi('copy', { icon: 'copy' }), mi('paste', { icon: 'clipboard' }), mi('clipHistory', { label: 'Вставить из истории…' }), mi('selectAll'),
    SEP,
    msub('Вставить', () => [mi('charMap', { icon: 'keyboard', label: 'Символ…' }), mi('snippets', { icon: 'code', label: 'Готовый фрагмент…' }), SEP, { header: 'Дата и время' }, ...textDateMenu()], { icon: 'plus', disabled: !state.active }),
    msub('Выделение', () => [mi('selectFromTo', { label: nppMark ? 'До этого места' : 'От этого места…' }), mi('columnMode', { icon: 'columns', checked: settingsColumn.on }), mi('bracketSelect'), SEP, mi('addNextOcc'), mi('selectAllOcc')], { disabled: !state.active }),
    msub('Строки', () => [
      mi('dupLine'), mi('delLine'), mi('moveUp', { icon: 'arrow-up' }), mi('moveDown', { icon: 'arrow-down' }), mi('lnInsertAbove'), mi('lnInsertBelow'), SEP,
      mi('lnJoin'), mi('lnSplit'), mi('lnReverse'), mi('lnShuffle'), SEP,
      mi('uniqueLines', { icon: 'list-x' }), mi('lnUniqueNear'), mi('lnNoEmpty'), mi('lnNoBlank')], { icon: 'list' }),
    msub('Сортировка строк', () => [mi('sortLines', { icon: 'sort', label: 'По алфавиту (А→Я)' }), mi('sortLinesDesc', { label: 'По алфавиту (Я→А)' }), mi('lnSortNum', { label: 'По числам: по возрастанию' }), mi('lnSortNumDesc', { label: 'По числам: по убыванию' }), mi('lnSortLen', { label: 'По длине' })], { icon: 'sort' }),
    msub('Регистр', () => [mi('upper'), mi('lower'), mi('caseProper'), mi('caseSentence'), mi('caseInvert'), SEP, mi('caseCamel'), mi('caseSnake'), mi('caseKebab')]),
    msub('Пробелы и отступы', () => [mi('trimTrailing', { icon: 'eraser' }), mi('lnTrimStart'), mi('lnTrimBoth'), mi('lnSqueeze'), SEP, mi('indentMore', { icon: 'indent' }), mi('indentLess'), mi('toSpaces'), mi('toTabs')]),
    SEP,
    mi('comment', { icon: 'comment' }), mi('formatDoc', { icon: 'wand' }), mi('columnEdit', { icon: 'columns' }), mi('fixLayout', { icon: 'keyboard' }),
    SEP,
    mi('suggest', { icon: 'zap' }), mi('paramHints'), mi('overtype', { checked: over.on, label: 'Режим замены' }),
  ],
  'Поиск': () => [
    mi('find', { icon: 'search' }), mi('findNext'), mi('findPrev'), mi('replace', { icon: 'replace' }),
    SEP,
    mi('findAllHere', { icon: 'list', label: 'Найти всё в файле' }), mi('findAllOpen', { label: 'Найти всё в открытых' }), mi('findInFiles', { label: 'Найти в файлах…' }), mi('replaceInFiles', { label: 'Заменить в файлах…' }),
    SEP,
    mi('gotoLine'), mi('gotoSymbol', { label: 'К процедуре / заголовку…' }), mi('goDef'), mi('quickOpen', { icon: 'file' }), mi('bracketGo'),
    SEP,
    mi('changeNext'), mi('changePrev'),
    msub('Пометить слово цветом', () => [...Array.from({ length: MARK_COLORS }, (_, i) => mi('mark' + (i + 1), { label: 'Цвет ' + (i + 1), swatch: 'mark-' + (i + 1) })), SEP, mi('markClear')], { icon: 'highlighter', disabled: !state.active }),
    msub('Закладки', () => [mi('bmToggle', { icon: 'bookmark' }), mi('bmNext', { icon: 'arrow-down' }), mi('bmPrev', { icon: 'arrow-up' }), mi('bmFromSel'), SEP, mi('bmCopy'), mi('bmCut'), mi('bmDelete'), mi('bmKeep'), SEP, mi('bmClear')], { icon: 'bookmark', disabled: !state.active }),
    SEP,
    mi('webSearch', { icon: 'globe' }), mi('palette', { icon: 'command' }),
  ],
  'Вид': () => [
    mi('toggleSidebar', { icon: 'panel-left', checked: settings.sidebar, label: 'Проект и файлы' }),
    mi('toggleRight', { icon: 'panel-right', checked: settings.rightPanel && settings.rightTab === 'outline', label: 'Структура и проблемы' }),
    mi('aiChat', { icon: 'sparkles', checked: settings.rightPanel && settings.rightTab === 'ai', label: 'ИИ-помощник' }),
    SEP,
    mi('toggleToolbar', { checked: settings.toolbar }), mi('toggleTypeBar', { checked: settings.typeBar }), mi('toggleStatusbar', { checked: settings.statusbar }),
    SEP,
    ...viewMenuItems(),
    mi('sideOpen', { icon: 'columns', checked: !!side.tab, label: 'Второе окно рядом' }), side.tab ? mi('sideTurn') : null,
    mi('zen', { icon: 'maximize' }), mi('fullscreen'),
    SEP,
    mi('wordWrap', { icon: 'wrap', checked: settings.wordWrap }), mi('whitespace', { icon: 'pilcrow', checked: settings.whitespace, label: 'Пробелы и табуляция' }), mi('lineNumbers', { checked: settings.lineNumbers }), mi('minimap', { checked: settings.minimap }), mi('stickyScroll', { checked: settings.stickyScroll }), msub('Граница строки', rulerMenu),
    SEP,
    mi('hideLines', { icon: 'eye' }), mi('showLines', { disabled: !(state.active && state.active.hidden) }),
    SEP,
    msub('Масштаб', () => [mi('zoomIn', { icon: 'zoom-in' }), mi('zoomOut', { icon: 'zoom-out' }), mi('zoomReset')], { icon: 'zoom-in' }),
    msub('Свернуть и развернуть', () => [mi('foldHere'), mi('unfoldHere'), SEP, mi('foldAll', { icon: 'collapse' }), mi('unfoldAll', { icon: 'expand' }), SEP, ...[1, 2, 3, 4, 5].map(n => mi('foldLevel' + n))], { icon: 'collapse', disabled: !state.active }),
  ],
  'Кодировка': () => {
    const e = encodingMenu();
    return [{ header: 'Сохранять в кодировке' }, ...e.save, SEP, msub('Открыть заново в кодировке', () => e.open, { icon: 'refresh', disabled: !(state.active && state.active.rawBytes) }), SEP,
      mi('eolCrlf', { checked: !!state.active && state.active.eol === 'CRLF' }), mi('eolLf', { checked: !!state.active && state.active.eol === 'LF' })];
  },
  'Синтаксис': () => langMenu(),
  'Инструменты': () => {
    const t = state.active;
    return [
      t ? msub(t.type === 'text' ? 'Текст' : TYPES[t.type].label, () => typeMenu(t), { badge: TYPES[t.type].badge, badgeColor: TYPES[t.type].color }) : null,
      SEP,
      mi('compare', { icon: 'diff' }), mi('compareSaved'),
      SEP,
      msub('Кодирование', () => [mi('b64Enc', { label: 'Base64: кодировать' }), mi('b64Dec', { label: 'Base64: раскодировать' }), SEP, mi('urlEnc', { label: 'Адрес URL: кодировать' }), mi('urlDec', { label: 'Адрес URL: раскодировать' }), SEP, mi('htmlEnc', { label: 'HTML: знаки → коды' }), mi('htmlDec', { label: 'HTML: коды → знаки' }), SEP, mi('hexEnc'), mi('hexDec')], { icon: 'braces' }),
      mi('hashes', { icon: 'shield' }), mi('textStats', { icon: 'info' }), mi('tableView', { icon: 'table', label: 'CSV таблицей…' }),
      SEP,
      mi('sqlInList', { icon: 'database' }), mi('translit'), mi('fixLayout', { icon: 'keyboard' }),
      SEP,
      mi('dbSchema', { icon: 'database', label: 'Схема базы данных SQL…' }), mi('dbExplore', { icon: 'network', label: 'Обозреватель схемы: граф и ERD', disabled: !dbHasAny() }),
    ];
  },
  'Макрос': () => macroMenu(),
  'Проект': () => [
    mi('newProject', { icon: 'plus' }), mi('openFolder', { icon: 'folder-open' }), mi('projects', { icon: 'app-window' }),
    SEP,
    mi('importZip', { icon: 'upload' }), mi('importFolder', { icon: 'hard-drive' }),
    mi('projectZip', { icon: 'package', disabled: !state.project }), mi('exportToDisk', { icon: 'download', disabled: !state.project || state.project.kind !== 'browser' }),
    SEP,
    mi('newInProject', { icon: 'file-plus', disabled: !state.project }),
    { label: 'Новая папка…', icon: 'folder-plus', disabled: !state.project, run: () => nodeNewFolder() },
    { label: 'Загрузить файлы в проект…', icon: 'upload', disabled: !state.project, run: async () => { const f = await pickFiles(); if (f.length) uploadFilesTo(null, f); } },
    mi('revealActive', { disabled: !(state.active && state.active.path) }), mi('refreshTree', { icon: 'refresh', disabled: !state.project }),
    SEP,
    msub('Надстройка Excel', () => [mi('addinOpen', { icon: 'folder-open', label: 'Открыть .xlam…' }), mi('addinUnpack', { icon: 'folder', label: 'Разложить в папку…' }), SEP, mi('addinSave', { icon: 'save', label: 'Сохранить в файл Excel', disabled: !adnIs() }), mi('addinEdit', { icon: 'layout', label: 'Редактор надстройки', checked: adk.on }), mi('addinLinks', { icon: 'network', label: 'Связи ленты, форм и макросов' }), mi('addinRibbon', { icon: 'layout', label: 'Лента: создать или открыть', disabled: !adnIs() }), mi('addinReport', { icon: 'file', label: 'Описание связей в Markdown' }), SEP, mi('addinBuild', { icon: 'package', label: 'Собрать файл…', disabled: !adnIs() }), mi('addinRefresh', { icon: 'refresh', label: 'Обновить из файла Excel…', disabled: !adnIs() })], { icon: 'package' }),
    msub('GitHub', () => MENUS_GIT(), { icon: 'github' }),
    SEP,
    mi('closeProject', { disabled: !state.project }),
  ],
  'ИИ': () => [
    mi('aiChat', { icon: 'message', label: 'Открыть чат' }), mi('aiEdit', { icon: 'sparkles', label: 'Изменить выделенное…' }), mi('aiExplain', { label: 'Объяснить код' }), mi('aiFix', { label: 'Найти ошибки' }),
    SEP,
    mi('aiNewChat', { icon: 'plus', label: 'Новый чат' }), mi('aiChats', { icon: 'clock', label: 'История чатов…' }),
    mi('aiChatMode', { icon: 'message', label: 'Обычный чат (без кода)', checked: ai.mode === 'chat' }), mi('aiDevMode', { icon: 'code', label: 'Разработка (проект и код)', checked: ai.mode === 'dev' }), mi('aiWide', { icon: 'maximize', label: 'Чат на всё окно' }),
    SEP,
    mi('memSetup', { icon: 'book', label: 'Память проекта…', disabled: !state.project }), mi('memClose', { icon: 'save', label: 'Закрыть сессию и обновить буфер', disabled: !state.project }), mi('memDecision', { label: 'Записать решение в журнал', disabled: !state.project }),
    SEP,
    mi('aiSettings', { icon: 'key', label: 'Подключение и ключ API…' }),
  ],
  'Опции': () => [
    mi('settings', { icon: 'settings' }),
    { header: 'Тема окна' },
    mi('themeClassic', { checked: settings.theme === 'classic', label: 'Классическая (Notepad++)' }), mi('themeLight', { checked: settings.theme === 'light', label: 'Светлая' }), mi('themeDark', { checked: settings.theme === 'dark', label: 'Тёмная' }),
    { header: 'Подсветка кода' },
    mi('syntaxPick', { icon: 'palette' }), mi('syntaxStyles', { icon: 'highlighter' }), mi('syntaxInspect', { icon: 'help' }),
    SEP,
    mi('keysEdit', { icon: 'keyboard' }), mi('shortcuts', { label: 'Список клавиш' }),
    { label: 'Клавиши как в Notepad++', checked: settings.nppKeys, run: () => { settings.nppKeys = !settings.nppKeys; saveSettings(); keysRebuild(); buildMainToolbar(); } },
  ],
  'Окна': () => [
    mi('nextTab'), mi('prevTab'), mi('tabMoveLeft'), mi('tabMoveRight'), mi('pinTab', { icon: 'pin', checked: !!(state.active && state.active.pinned) }),
    msub('Сортировать вкладки', () => [{ label: 'По имени', run: () => tabsSort('name') }, { label: 'По типу', run: () => tabsSort('type') }], { icon: 'sort', disabled: state.tabs.length < 2 }),
    SEP,
    ...state.tabs.slice(0, 30).map(t => ({ label: (isDirty(t) ? '● ' : '') + t.name, checked: t === state.active, badge: TYPES[t.type].badge, badgeColor: TYPES[t.type].color, title: t.path || '', run: () => activateTab(t) })),
  ],
  'Справка': () => [
    mi('tour', { icon: 'graduation', label: 'Обучение…' }), mi('shortcuts', { icon: 'keyboard' }), mi('welcome', { icon: 'app-window' }),
    SEP,
    { label: 'Исходный код на GitHub', icon: 'github', run: () => window.open(REPO_URL, '_blank', 'noopener') },
    mi('about', { icon: 'info' }),
  ],
};
function MENUS_GIT() {
  return [
    mi('ghPanel', { icon: 'git-branch', label: 'Панель изменений' }),
    SEP,
    mi('ghOpen', { icon: 'github', label: 'Открыть репозиторий…' }), mi('ghPublish', { icon: 'cloud-up', label: 'Опубликовать проект…', disabled: !state.project || !!git.link }),
    SEP,
    mi('ghPush', { icon: 'cloud-up', label: 'Отправить изменения', disabled: !git.link }), mi('ghPull', { icon: 'cloud-down', label: 'Получить изменения', disabled: !git.link }),
    SEP,
    mi('ghConnect', { icon: 'key', label: ghConnected() ? 'Подключение и токен…' : 'Подключить GitHub…' }),
  ];
}
cmd('snippets', 'Вставить готовый фрагмент…', () => {
  const t = state.active, list = { sql: SQL_SNIPPETS, vba: VBA_SNIPPETS, html: HTML_SNIPPETS, css: CSS_SNIPPETS, js: JS_SNIPPETS }[t.type];
  if (!list) { toast('Готовые фрагменты есть для SQL, VBA, HTML, CSS и JavaScript', 'info', 2500); return; }
  const r = $('#editorHost').getBoundingClientRect(), p = editor.getScrolledVisiblePosition(editor.getPosition());
  showMenu(snippetMenu(list), { x: r.left + (p ? p.left : 60), y: r.top + (p ? p.top + p.height : 60), focus: true, title: 'Готовые фрагменты' });
}, { needsTab: true });

function buildMenubar() {
  const host = $('#menus');
  host.innerHTML = '';
  const add = (name, cls, items, html) => {
    const b = el('button', { class: 'menu-top ' + cls, type: 'button', title: html ? 'Меню' : null, 'aria-haspopup': 'menu' });
    if (html) b.innerHTML = html; else b.textContent = name;
    const next = d => { const all = $$('#menus .menu-top').filter(x => x.offsetParent); return all[(all.indexOf(b) + d + all.length) % all.length]; };
    const dir = e => e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const open = focus => {
      const m = showMenu(items(), { anchor: b, owner: b, minWidth: 250, focus, title: name });
      // стрелки влево и вправо — в соседнее меню
      if (m && !uiSheetMode()) m.addEventListener('keydown', e => { const d = dir(e); if (d && !e.defaultPrevented) { e.preventDefault(); next(d)._open(true); } });
    };
    b._open = open;
    b.addEventListener('mousedown', e => { if (uiSheetMode()) return; e.preventDefault(); b._t = Date.now(); if (b.classList.contains('open')) closeMenus(); else open(false); });
    // щелчок без нажатия мыши — клавиатура или касание
    b.addEventListener('click', () => { if (!uiSheetMode() && Date.now() - (b._t || 0) < 700) return; if (b.classList.contains('open')) closeMenus(); else open(true); });
    b.addEventListener('mouseenter', () => { if (openMenuOwner && openMenuOwner !== b && openMenuOwner.classList.contains('menu-top')) open(false); });
    b.addEventListener('keydown', e => {
      const d = dir(e);
      if (d) next(d).focus();
      else if (e.key === 'Escape' && editor) { e.preventDefault(); editor.focus(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); open(true); }
    });
    host.append(b);
  };
  add('Меню', 'menu-all', () => Object.keys(MENUS).map(n => msub(n, MENUS[n])), icon('menu'));
  for (const name of Object.keys(MENUS)) add(name, 'menu-one', MENUS[name]);
  $('#mbAi').addEventListener('click', () => aiReady() ? runCmd('aiChat') : aiSettingsDialog());
  // Alt — перейти в меню, как в программах Windows
  let altAlone = false;
  addEventListener('keydown', e => { altAlone = e.key === 'Alt' && !e.ctrlKey && !e.shiftKey && !e.repeat; }, true);
  addEventListener('mousedown', () => { altAlone = false; }, true);
  addEventListener('keyup', e => { if (e.key !== 'Alt' || !altAlone || !isWindows || $('.modal-back')) return; altAlone = false; e.preventDefault(); const f = $$('#menus .menu-top').find(x => x.offsetParent); if (f) f.focus(); });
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
  const newG = tbItem({ cmd: 'newFile', icon: 'file-plus', menu: () => [...newFileMenuItems(), SEP, mi('newProject', { icon: 'plus' }), state.project ? mi('newInProject', { icon: 'file-plus' }) : null], menuTitle: 'Новый файл с типом' });
  const sep = cls => el('div', { class: 'tb-sep ' + (cls || '') });
  const b = (c, ic, cls, title) => tbBtn({ cmd: c, icon: ic, cls, title });
  main.append(el('div', { class: 'tb-row' },
    newG, b('openFile', 'folder-open'), b('save', 'save'), b('saveAll', 'save-all', 'w2'),
    sep('w2'), b('cut', 'scissors', 'w3'), b('copy', 'copy', 'w3'), b('paste', 'clipboard', 'w3'),
    sep(), b('undo', 'undo'), b('redo', 'redo'),
    sep(), b('find', 'search'), b('replace', 'replace', 'w2'),
    sep('w3'), b('zoomIn', 'zoom-in', 'w3'), b('zoomOut', 'zoom-out', 'w3'),
    sep('w2'), tbBtn({ cmd: 'wordWrap', icon: 'wrap', id: 'btnWrap', cls: 'w2' }), tbBtn({ cmd: 'whitespace', icon: 'pilcrow', id: 'btnSpaces', cls: 'w3' }),
    sep('w3'), tbBtn({ cmd: 'macroRec', icon: 'record', id: 'btnRec', cls: 'w3 rec' }), b('macroPlay', 'play', 'w3'),
  ));
  right.append(el('div', { class: 'tb-row' },
    tbBtn({ cmd: 'installApp', icon: 'download', label: 'Установить', id: 'btnInstall', title: 'Установить CodePad как приложение на компьютер или телефон' }),
    tbBtn({ cmd: 'toggleSidebar', icon: 'panel-left', id: 'btnSidebar', title: 'Проект и файлы (Ctrl+B)' }),
    tbBtn({ cmd: 'toggleRight', icon: 'panel-right', id: 'btnRight', title: 'Структура и проблемы (Ctrl+Alt+B)' }),
    tbBtn({ cmd: 'aiChat', icon: 'sparkles', cls: 'ai-btn', id: 'btnAi', title: 'ИИ-помощник: чат по коду и проекту (Ctrl+L)' }),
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
  const T = TYPES[t.type], list = TOOLBARS[t.type] || TOOLBARS.text;
  wrap.style.setProperty('--tc', `var(${T.color})`);
  wrap.classList.toggle('compact', !settings.typeBar);
  const name = t.type === 'text' ? (MONACO_LABEL[t.lang] || 'Текст') : T.label;
  if (!settings.typeBar) { renderTypeCompact(host, t, name, list); renderToolbarState(); return; }
  host.append(el('span', { class: 'type-chip', text: name, title: T.tools }));
  const row = el('div', { class: 'tb-row' });
  for (const o of list) row.append(tbItem(o));
  row.append(el('div', { class: 'tb-sep' }), tbItem(AI_TOOL));
  const more = el('button', { class: 'tb-btn tb-more', type: 'button', title: 'Остальные инструменты', html: icon('more') });
  more.append(el('span', { class: 'tb-label', text: 'Ещё' }));
  more.addEventListener('click', () => { if (more.classList.contains('open')) { closeMenus(); return; } showMenu(toolMenuItems([...row.children].filter(n => n.classList.contains('tb-hidden') && n._item).map(n => n._item)), { anchor: more, owner: more, align: 'right', minWidth: 240, title: name }); });
  more.hidden = true;
  row.append(more);
  host.append(row);
  renderToolbarState();
  fitTypeTools();
}
/** Простой вид: переключатель режимов, главное действие и одна кнопка со всеми инструментами типа */
function renderTypeCompact(host, t, name, list) {
  const row = el('div', { class: 'tb-row' });
  const seg = list.find(o => o.segment), first = list.find(o => o.show && o.cmd);
  if (seg) row.append(tbItem(seg));
  if (first) row.append(tbItem(Object.assign({}, first, { menu: null })));
  const b = el('button', { class: 'tb-btn type-btn', type: 'button', id: 'btnTypeMenu', title: 'Инструменты: ' + (TYPES[t.type].tools || name) }, el('span', { class: 'type-chip', text: name }));
  b.insertAdjacentHTML('beforeend', icon('chevron-down', 'tb-caret'));
  b.addEventListener('click', () => { if (b.classList.contains('open')) { closeMenus(); return; } showMenu(typeMenu(t), { anchor: b, owner: b, minWidth: 250, title: name }); });
  row.append(b);
  host.append(row);
}
/** Все инструменты типа файла — пунктами меню */
function typeMenu(t) {
  const list = (TOOLBARS[t.type] || TOOLBARS.text).filter(o => !o.segment);
  return [...toolMenuItems(list), SEP, msub('ИИ-помощник', () => [mi('aiEdit', { label: 'Изменить выделенное…' }), mi('aiExplain', { label: 'Объяснить код' }), mi('aiFix', { label: 'Найти ошибки' }), mi('aiChat', { label: 'Открыть чат' })], { icon: 'sparkles' }), SEP, mi('toggleTypeBar', { checked: settings.typeBar, label: 'Показать кнопками на панели' })];
}
function toolMenuItems(list) {
  const items = [];
  for (const o of list) {
    if (o.sep) { items.push(SEP); continue; }
    if (o.segment) { items.push({ header: 'Вид' }); for (const s of o.segment) items.push({ label: s.label, icon: s.icon, checked: s.active(state.active), run: () => runCmd(s.cmd) }); items.push(SEP); continue; }
    if (o.menuOnly) { items.push(msub(o.label || o.title, o.menuOnly, { icon: o.icon })); continue; }
    const label = o.cmd && CMD[o.cmd] ? CMD[o.cmd].label.replace(/^[A-Za-zА-Яа-я ]+: /, '') : (o.label || o.title);
    items.push({ label, icon: o.icon, key: o.cmd ? keyLabel(o.cmd) : '', run: () => o.cmd ? runCmd(o.cmd) : o.run && o.run() });
    if (o.menu) items.push(msub(o.menuTitle || 'Параметры', o.menu));
  }
  return items;
}
function fitTypeTools() {
  const host = $('#typeTools');
  const row = host.querySelector('.tb-row');
  const more = row && row.querySelector('.tb-more');
  if (!more) return; // простой вид: кнопок мало, помещаются всегда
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
  mobNavRender();
  const con = $('#typeTools [data-cmd="webConsole"]'); if (con) con.classList.toggle('on', !!web.consoleOpen);
  const tog = (id, on) => { const b = $(id); if (b) b.classList.toggle('on', !!on); };
  tog('#btnWrap', settings.wordWrap);
  tog('#btnSpaces', settings.whitespace);
  tog('#btnRec', macro.rec);
  tog('#btnSidebar', settings.sidebar);
  tog('#btnRight', settings.rightPanel && settings.rightTab === 'outline');
  tog('#btnAi', settings.rightPanel && settings.rightTab === 'ai');
  const ed = !!t;
  for (const id of ['save', 'cut', 'copy', 'paste', 'undo', 'redo', 'find', 'replace', 'macroRec', 'macroPlay']) { const b = $(`#mainTools [data-cmd="${id}"]`); if (b) b.disabled = !ed; }
}

/* ---------- Вкладки ---------- */
let dragTab = null;
function renderTabs() {
  const bar = $('#tabbar');
  bar.innerHTML = '';
  bar.classList.toggle('no-tabs', !state.tabs.length);
  mobNavRender();
  for (const t of state.tabs) {
    if (t.quiet && t !== state.active) continue; // открыт панелью надстройки: правится там
    const dirty = isDirty(t);
    const cls = 'tab' + (t === state.active ? ' active' : '') + (dirty ? ' dirty' : '') + (t.pinned ? ' pinned' : '') + (t.deleted ? ' deleted' : '') + (t.externalChange ? ' conflict' : '');
    const tip = (t.path || (t.untitled ? 'Новый файл (не сохранён)' : t.name)) + (dirty ? ' — есть несохранённые изменения' : '') + (t.deleted ? ' — удалён с диска' : '') + (t.externalChange ? ' — изменён другой программой' : '');
    const tab = el('div', { class: cls, title: tip, draggable: 'true', role: 'tab', style: { '--tc': `var(${TYPES[t.type].color})` } },
      el('span', { class: 'badge', text: t.type === 'text' ? badgeFor(t.name) : TYPES[t.type].badge, style: { '--bc': `var(${TYPES[t.type].color})` } }),
      el('span', { class: 'tab-name', text: t.name }),
      t.readOnly ? el('span', { class: 'tab-ro', title: 'Только чтение', html: icon('lock') }) : null);
    const close = el('button', { class: 'tab-close', type: 'button', title: t.pinned ? 'Открепить' : 'Закрыть (Alt+W)', html: icon(t.pinned ? 'pin' : 'x') });
    close.addEventListener('click', e => { e.stopPropagation(); if (t.pinned) tabPin(t); else closeTab(t); });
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
  if (state.tabs.length) bar.append(el('button', { class: 'tab-new', type: 'button', title: 'Новый файл (Alt+N)', html: icon('plus'), onclick: () => runCmd('newFile') }));
}
function tabContextMenu(t, x, y) {
  const idx = state.tabs.indexOf(t);
  showMenu([
    { label: 'Закрыть', icon: 'x', key: kbd('Alt+W'), run: () => closeTab(t) },
    msub('Закрыть несколько', () => [
      { label: 'Остальные', disabled: state.tabs.length < 2, run: () => closeTabs(state.tabs.filter(x => x !== t && !x.pinned)) },
      { label: 'Слева', disabled: !idx, run: () => closeTabs(state.tabs.slice(0, idx).filter(x => !x.pinned)) },
      { label: 'Справа', disabled: idx === state.tabs.length - 1, run: () => closeTabs(state.tabs.slice(idx + 1).filter(x => !x.pinned)) },
      { label: 'Без изменений', run: () => closeTabs(state.tabs.filter(x => !isDirty(x) && !x.pinned)) },
      { label: 'Все', run: () => closeTabs(state.tabs.slice()) },
    ]),
    { label: t.pinned ? 'Открепить' : 'Закрепить', icon: 'pin', run: () => tabPin(t) },
    { label: 'Показать во втором окне', icon: 'columns', run: () => { if (state.active.viewMode !== 'editor') setViewMode('editor'); sideOpen(t); } },
    { sep: true },
    { label: 'Сохранить', icon: 'save', run: () => saveTab(t) },
    { label: 'Сохранить как…', run: () => saveTab(t, { as: true }) },
    { label: 'Переименовать…', icon: 'pencil', run: () => { activateTab(t); runCmd('renameFile'); } },
    { label: 'История версий…', icon: 'clock', disabled: t.untitled, run: () => { activateTab(t); runCmd('fileHistory'); } },
    { label: 'Сравнить с сохранённым', icon: 'diff', disabled: t.untitled, run: () => { activateTab(t); compareWithSaved(); } },
    { sep: true },
    t.path ? { label: 'Показать в дереве проекта', icon: 'folder-open', run: () => revealInTree(t.path) } : null,
    t.type === 'html' ? { label: 'Открыть в браузере', icon: 'globe', run: () => webOpenInBrowser(t) } : null,
    { label: 'Копировать путь', icon: 'copy', run: () => copyText(t.path || t.name).then(() => toast('Скопировано', 'ok', 1000)) },
    { label: 'Спросить ИИ об этом файле', icon: 'sparkles', run: () => { activateTab(t); aiOpenPanel(); } },
  ], { x, y });
}

/** Markdown: вместо числа строк — слова и время чтения. Считается не чаще раза в 0,4 с */
const sbMdStats = debounce(() => {
  const t = state.active;
  if (!t || t.type !== 'md' || t.model.getValueLength() > 2e6) return;
  const s = mdStats(t.model.getValue());
  $('#sbLines').textContent = `${s.words} ${plural(s.words, 'слово', 'слова', 'слов')}` + (s.minutes > 1 ? ` · ${s.minutes} мин чтения` : '');
}, 400);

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
  ['#sbType', '#sbPos', '#sbLines', '#sbIndent', '#sbIns', '#sbEnc', '#sbEol', '#sbState', '#sbProblems'].forEach(id => show(id, !!t));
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
  if (t.type === 'md') sbMdStats(); // слова — чуть позже, без мигания
  else $('#sbLines').textContent = `${lc} ${plural(lc, 'строка', 'строки', 'строк')}`;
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
    showMenu([{ header: 'Язык (подсветка и инструменты)' }, ...langMenu()], { anchor: e.currentTarget, above: true, minWidth: 220 });
  });
  $('#sbPos').addEventListener('click', () => runCmd('gotoLine'));
  $('#sbIns').addEventListener('click', () => { runCmd('overtype'); editor.focus(); });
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
    if (!state.active) return;
    const m = encodingMenu();
    showMenu([{ header: 'Сохранять в кодировке' }, ...m.save, SEP, { header: 'Открыть заново в кодировке' }, ...m.open], { anchor: e.currentTarget, above: true, align: 'right', minWidth: 260 });
  });
  $('#sbEol').addEventListener('click', e => {
    const t = state.active; if (!t) return;
    showMenu([{ header: 'Конец строки' }, { label: 'CRLF — Windows', checked: t.eol === 'CRLF', run: () => setTabEol('CRLF') }, { label: 'LF — Unix, macOS, веб', checked: t.eol === 'LF', run: () => setTabEol('LF') }], { anchor: e.currentTarget, above: true, align: 'right', minWidth: 200 });
  });
  $('#sbAi').addEventListener('click', () => aiReady() ? runCmd('aiChat') : aiSettingsDialog());
  $('#sbGit').addEventListener('click', () => runCmd('ghPanel'));
  $('#sbDb').addEventListener('click', () => dbDialog());
}
