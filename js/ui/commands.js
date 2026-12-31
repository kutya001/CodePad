/* ============================================================
   Команды редактора и наборы инструментов для каждого типа файла
   ============================================================ */
const CMD = {};
function cmd(id, label, run, o = {}) { CMD[id] = Object.assign({ id, label, run }, o); }
function runCmd(id, ...args) {
  const c = CMD[id];
  if (!c) return;
  if (c.needsTab && !state.active) { toast('Нет открытого файла', 'warn', 1500); return; }
  try {
    if (side.focused && sideRunCmd(c)) return;
    macroOnCmd(id);
    macro.depth++; // то, что команда делает внутри, в макрос отдельно не пишется
    let r;
    try { r = c.run(...args); } finally { macro.depth--; }
    if (r && r.catch) r.catch(e => { console.error(e); toast(e.message || String(e), 'error', 5000); });
    return r;
  } catch (e) { console.error(e); toast(e.message || String(e), 'error', 5000); }
}
const trig = id => Object.assign(() => { if (!state.active || !editor.getModel()) return; if (mdLiveOn() && mdLiveTrig(id)) return; editor.focus(); editor.trigger('codepad', id, null); }, { trig: true });
const kbd = s => isMac ? s.replace(/Ctrl/g, '⌘').replace(/Alt/g, '⌥') : s;

/* ---------- Правки текста ---------- */
function replaceAllText(text, label = 'codepad') {
  const model = editor.getModel();
  if (!model || model.getValue() === text) return false;
  const pos = editor.getPosition(), top = editor.getScrollTop();
  editor.pushUndoStop();
  editor.executeEdits(label, [{ range: model.getFullModelRange(), text, forceMoveMarkers: true }]);
  editor.pushUndoStop();
  if (pos) editor.setPosition({ lineNumber: Math.min(pos.lineNumber, model.getLineCount()), column: 1 });
  editor.setScrollTop(top);
  return true;
}
function transformSelOrAll(fn, label) {
  const model = editor.getModel(); if (!model) return;
  if (mdLiveApply(t => fn(t, true), { whole: true })) return;
  const sel = mdLiveOn() ? null : editor.getSelection(); // в «Живом» режиме выделение Monaco устарело
  if (sel && !sel.isEmpty()) {
    const r = fn(model.getValueInRange(sel), true);
    if (r == null) return;
    editor.pushUndoStop();
    editor.executeEdits(label, [{ range: sel, text: r, forceMoveMarkers: true }]);
    editor.pushUndoStop();
    return;
  }
  const r = fn(model.getValue(), false);
  if (r == null) return;
  if (!replaceAllText(r, label)) toast('Изменений нет', 'info', 1200);
}
function insertSnippet(body) {
  if (!state.active) return;
  if (mdLiveOn()) { mdLiveSnippet(body); return; }
  editor.focus();
  const c = editor.getContribution('snippetController2');
  if (c) c.insert(body); else editor.trigger('codepad', 'type', { text: body.replace(/\$\{\d+:?([^}]*)\}|\$\d/g, '$1') });
}
function eolStr() { return state.active && state.active.eol === 'CRLF' ? '\r\n' : '\n'; }
function revealOffset(offset, length = 0) {
  const m = editor.getModel(); if (!m) return;
  if (mdLiveOn()) { mdLiveReveal(m.getPositionAt(offset).lineNumber); return; }
  const a = m.getPositionAt(offset), b = m.getPositionAt(offset + length);
  const r = new monaco.Range(a.lineNumber, a.column, b.lineNumber, b.column);
  editor.setSelection(r); editor.revealRangeInCenterIfOutsideViewport(r); editor.focus();
}
function revealLine(line, select = false) {
  const m = editor.getModel(); if (!m) return;
  line = clamp(line, 1, m.getLineCount());
  if (mdLiveOn()) { mdLiveReveal(line); return; }
  const col = m.getLineFirstNonWhitespaceColumn(line) || 1;
  if (select) editor.setSelection(new monaco.Range(line, col, line, m.getLineMaxColumn(line)));
  else editor.setPosition({ lineNumber: line, column: col });
  editor.revealLineInCenterIfOutsideViewport(line); editor.focus();
}
function sortLines(desc) {
  textApplyLines(t => {
    const nl = t.includes('\r\n') ? '\r\n' : '\n';
    const lines = t.split(/\r\n|\n/);
    const trailing = lines[lines.length - 1] === '' ? lines.pop() : null;
    lines.sort((a, b) => a.localeCompare(b, 'ru', { numeric: true, sensitivity: 'base' }) * (desc ? -1 : 1));
    if (trailing !== null) lines.push('');
    return lines.join(nl);
  });
}
function uniqueLines() {
  let removed = 0;
  const one = t => {
    const nl = t.includes('\r\n') ? '\r\n' : '\n';
    const seen = new Set(), out = [];
    for (const l of t.split(/\r\n|\n/)) { if (l.trim() && seen.has(l)) { removed++; continue; } seen.add(l); out.push(l); }
    return removed ? out.join(nl) : t;
  };
  textApplyLines(one);
  if (removed) toast(`Удалено повторов: ${removed}`, 'ok', 1600);
}
function cycleTab(d) {
  if (!state.tabs.length) return;
  const i = state.tabs.indexOf(state.active);
  activateTab(state.tabs[(i + d + state.tabs.length) % state.tabs.length]);
}
function setFontSize(n) {
  settings.fontSize = clamp(n, 9, 32); saveSettings(); applyEditorOptions();
  setStatusFlash('Размер шрифта: ' + settings.fontSize, 'info');
}
function setViewMode(mode) {
  const t = state.active; if (!t || !VIEW_TYPES.has(t.type)) return;
  if (mode === 'preview' && (t.type === 'css' || t.type === 'js')) mode = 'split';
  if (mode === 'live' && t.type !== 'md' || mode === 'design' && t.type !== 'html') return;
  const topLine = t.type === 'md' && t.viewMode !== mode ? mdTopLine(t) : 0;
  t.viewMode = mode;
  if (t.type === 'md') settings.mdMode = mode; else if (t.type === 'html') settings.webMode = mode;
  saveSettings();
  applyViewLayout(); renderToolbarState(); saveSessionSoon();
  if (topLine) mdRestoreTop(t, topLine);
  if (VIEW_WITH_EDITOR.has(mode)) editor.focus();
}

/* ---------- Файл / правка / поиск / вид ---------- */
cmd('newSql', 'Новый SQL-файл', () => newUntitled('sql'));
cmd('newMd', 'Новый Markdown', () => newUntitled('md'));
cmd('newJson', 'Новый JSON', () => newUntitled('json'));
cmd('newVba', 'Новый модуль VBA', () => newUntitled('vba'));
cmd('newHtml', 'Новая HTML-страница', () => newUntitled('html'));
cmd('newCss', 'Новый CSS', () => newUntitled('css'));
cmd('newJs', 'Новый JavaScript', () => newUntitled('js'));
cmd('newText', 'Новый текстовый файл', () => newUntitled('text'));
cmd('newInProject', 'Новый файл в проекте…', () => nodeNewFile(state.project && state.project.root));
cmd('newProject', 'Новый проект…', () => newProjectDialog());
cmd('projects', 'Мои проекты в браузере…', () => projectsDialog());
cmd('importZip', 'Импорт проекта из ZIP…', () => importZipProject());
cmd('importFolder', 'Импорт папки в браузер…', () => importFolderProject());
cmd('projectZip', 'Скачать проект (ZIP)', () => state.project ? downloadZip(state.project.handle, state.project.name) : toast('Проект не открыт', 'info'));
cmd('exportToDisk', 'Сохранить проект в папку на компьютере…', () => state.project && state.project.kind === 'browser' ? exportProjectToDisk() : toast('Откройте проект из браузера', 'info'));
cmd('openFolder', 'Открыть папку (проект)…', () => openProjectDialog());
cmd('openFile', 'Открыть файл…', () => openFileDialog());
cmd('save', 'Сохранить', () => adnSaves(state.active) ? addinSave() : saveTab(state.active), { needsTab: true });
cmd('saveAs', 'Сохранить как…', () => saveTab(state.active, { as: true }), { needsTab: true });
cmd('saveAll', 'Сохранить все', async () => { await saveAll(); if (adnSaves(state.active) && adn.rec && adn.rec.handle) await addinSave(); });
cmd('closeTab', 'Закрыть вкладку', () => closeTab(state.active), { needsTab: true });
cmd('closeAll', 'Закрыть все вкладки', () => closeTabs(state.tabs.slice()));
cmd('closeProject', 'Закрыть проект', () => closeProject());
cmd('refreshTree', 'Обновить дерево файлов', () => refreshTree());
cmd('revealActive', 'Показать файл в дереве', () => state.active && state.active.path ? revealInTree(state.active.path) : toast('Файл не из открытого проекта', 'info'), { needsTab: true });
cmd('undo', 'Отменить', trig('undo'), { needsTab: true });
cmd('redo', 'Повторить', trig('redo'), { needsTab: true });
cmd('dupLine', 'Дублировать строку', trig('editor.action.copyLinesDownAction'), { needsTab: true });
cmd('delLine', 'Удалить строку', trig('editor.action.deleteLines'), { needsTab: true });
cmd('moveUp', 'Переместить строку вверх', trig('editor.action.moveLinesUpAction'), { needsTab: true });
cmd('moveDown', 'Переместить строку вниз', trig('editor.action.moveLinesDownAction'), { needsTab: true });
cmd('comment', 'Закомментировать / раскомментировать', trig('editor.action.commentLine'), { needsTab: true });
cmd('upper', 'В ВЕРХНИЙ РЕГИСТР', trig('editor.action.transformToUppercase'), { needsTab: true });
cmd('lower', 'в нижний регистр', trig('editor.action.transformToLowercase'), { needsTab: true });
cmd('sortLines', 'Сортировать строки (А→Я)', () => sortLines(false), { needsTab: true });
cmd('sortLinesDesc', 'Сортировать строки (Я→А)', () => sortLines(true), { needsTab: true });
cmd('uniqueLines', 'Удалить повторяющиеся строки', () => uniqueLines(), { needsTab: true });
cmd('trimTrailing', 'Удалить пробелы в конце строк', trig('editor.action.trimTrailingWhitespace'), { needsTab: true });
cmd('toSpaces', 'Отступы → пробелы', trig('editor.action.indentationToSpaces'), { needsTab: true });
cmd('toTabs', 'Отступы → табуляция', trig('editor.action.indentationToTabs'), { needsTab: true });
cmd('formatDoc', 'Форматировать документ', () => formatActive(), { needsTab: true });
cmd('find', 'Найти', trig('actions.find'), { needsTab: true });
cmd('replace', 'Заменить', trig('editor.action.startFindReplaceAction'), { needsTab: true });
cmd('findInFiles', 'Найти в файлах проекта', () => { settings.sidebar = true; applyLayout(); showSidebarTab('search'); const s = editor && editor.getModel() && editor.getSelection(); if (s && !s.isEmpty() && s.startLineNumber === s.endLineNumber) $('#fifQuery').value = editor.getModel().getValueInRange(s); $('#fifQuery').focus(); $('#fifQuery').select(); });
cmd('gotoLine', 'Перейти к строке…', trig('editor.action.gotoLine'), { needsTab: true });
cmd('gotoSymbol', 'Перейти к процедуре / объекту…', trig('editor.action.quickOutline'), { needsTab: true });
cmd('quickOpen', 'Перейти к файлу…', () => quickOpen());
cmd('selectAllOcc', 'Выделить все вхождения', trig('editor.action.selectHighlights'), { needsTab: true });
cmd('palette', 'Палитра команд', () => commandPalette());
cmd('toggleSidebar', 'Панель проекта', () => { settings.sidebar = !settings.sidebar; saveSettings(); applyLayout(); });
cmd('toggleRight', 'Панель структуры', () => { if (settings.rightPanel && settings.rightTab !== 'outline') { showRightTab('outline'); return; } settings.rightPanel = !settings.rightPanel; saveSettings(); applyLayout(); if (settings.rightPanel) showRightTab('outline'); });
cmd('wordWrap', 'Перенос строк', () => { settings.wordWrap = !settings.wordWrap; saveSettings(); applyEditorOptions(); renderToolbarState(); });
cmd('minimap', 'Миникарта', () => { settings.minimap = !settings.minimap; saveSettings(); applyEditorOptions(); });
cmd('whitespace', 'Показывать пробелы и табуляцию', () => { settings.whitespace = !settings.whitespace; saveSettings(); applyEditorOptions(); });
cmd('zoomIn', 'Увеличить шрифт', () => setFontSize(settings.fontSize + 1));
cmd('zoomOut', 'Уменьшить шрифт', () => setFontSize(settings.fontSize - 1));
cmd('zoomReset', 'Обычный размер шрифта', () => setFontSize(14));
cmd('themeDark', 'Тема: тёмная', () => applyTheme('dark'));
cmd('themeLight', 'Тема: светлая', () => applyTheme('light'));
cmd('themeClassic', 'Тема: классическая (Notepad++)', () => applyTheme('classic'));
cmd('cycleTheme', 'Сменить тему', () => applyTheme({ dark: 'light', light: 'classic', classic: 'dark' }[settings.theme] || 'dark'));
cmd('compare', 'Сравнить файлы…', () => openCompareDialog(), { needsTab: true });
cmd('compareSaved', 'Сравнить с сохранённым', () => compareWithSaved(), { needsTab: true });
cmd('settings', 'Настройки…', () => openSettings());
cmd('shortcuts', 'Горячие клавиши', () => openShortcuts());
cmd('about', 'О программе', () => openAbout());
cmd('installApp', 'Установить как приложение', () => pwaInstall());
cmd('nextTab', 'Следующая вкладка', () => cycleTab(1));
cmd('prevTab', 'Предыдущая вкладка', () => cycleTab(-1));
cmd('foldAll', 'Свернуть всё', trig('editor.foldAll'), { needsTab: true });
cmd('unfoldAll', 'Развернуть всё', trig('editor.unfoldAll'), { needsTab: true });

/* ---------- Форматирование активного документа ---------- */
function sqlFormatOpts() { return { keywordCase: settings.sqlKeywordCase, indent: settings.sqlIndent, commas: settings.sqlCommas, logical: settings.sqlLogical }; }
function formatActive() {
  const t = state.active; if (!t) return;
  if (t.type === 'sql') return runCmd('sqlFormat');
  if (t.type === 'json') return runCmd('jsonFormat');
  if (t.type === 'vba') return runCmd('vbaIndent');
  if (t.type === 'md') return runCmd('mdTableFormat');
  if (t.lang === 'xml') return runCmd('xmlFormat');
  editor.focus();
  const a = editor.getAction('editor.action.formatDocument');
  if (a && a.isSupported()) a.run(); else toast('Для этого типа файла форматирование недоступно', 'info');
}

/* ---------- SQL ---------- */
cmd('sqlFormat', 'SQL: Форматировать', () => {
  try { transformSelOrAll(t => formatSQL(t, sqlFormatOpts()), 'sql-format'); }
  catch (e) { toast(e.message, 'error', 6000); if (e.line) revealLine(e.line, true); }
}, { needsTab: true });
cmd('sqlMinify', 'SQL: Сжать в одну строку', () => transformSelOrAll(t => sqlMinify(t), 'sql-minify'), { needsTab: true });
cmd('sqlUpper', 'SQL: Ключевые слова в ВЕРХНИЙ регистр', () => transformSelOrAll(t => sqlChangeCase(t, true), 'sql-upper'), { needsTab: true });
cmd('sqlLower', 'SQL: Ключевые слова в нижний регистр', () => transformSelOrAll(t => sqlChangeCase(t, false), 'sql-lower'), { needsTab: true });
cmd('sqlCheck', 'SQL: Проверить', () => showCheckResult(), { needsTab: true });
cmd('dbSchema', 'SQL: Схема базы данных…', () => dbDialog());
cmd('dbExplore', 'SQL: Обозреватель схемы — граф и ERD', () => dbExplorer());
cmd('sqlFromVba', 'SQL: Извлечь SQL из VBA-кода', () => {
  transformSelOrAll(t => { const r = vbaToSql(t); if (r == null) { toast('В тексте не найдено строк VBA вида "…"', 'warn'); return null; } return r; }, 'vba2sql');
}, { needsTab: true });
function sqlCopyAs(lang) {
  const m = editor.getModel(), s = editor.getSelection();
  const sql = s && !s.isEmpty() ? m.getValueInRange(s) : m.getValue();
  if (!sql.trim()) { toast('Нечего копировать', 'info'); return; }
  copyText(sqlToCode(sql, lang)).then(ok => toast(ok ? 'Скопировано в буфер обмена как ' + { vba: 'строка VBA', csharp: 'строка C#', js: 'строка JavaScript', python: 'строка Python' }[lang] : 'Не удалось скопировать', ok ? 'ok' : 'error', 2000));
}
cmd('sqlCopyVba', 'SQL: Копировать как строку VBA', () => sqlCopyAs('vba'), { needsTab: true });
cmd('sqlCopyCs', 'SQL: Копировать как строку C#', () => sqlCopyAs('csharp'), { needsTab: true });
cmd('sqlCopyJs', 'SQL: Копировать как строку JavaScript', () => sqlCopyAs('js'), { needsTab: true });
cmd('sqlCopyPy', 'SQL: Копировать как строку Python', () => sqlCopyAs('python'), { needsTab: true });
function sqlFormatMenu() {
  const set = (k, v) => () => { settings[k] = v; saveSettings(); toast('Настройка форматирования сохранена', 'ok', 1200); };
  const c = (k, v) => settings[k] === v;
  return [
    { header: 'Ключевые слова' },
    { label: 'ВЕРХНИЙ регистр', checked: c('sqlKeywordCase', 'upper'), run: set('sqlKeywordCase', 'upper') },
    { label: 'нижний регистр', checked: c('sqlKeywordCase', 'lower'), run: set('sqlKeywordCase', 'lower') },
    { label: 'Не менять', checked: c('sqlKeywordCase', 'preserve'), run: set('sqlKeywordCase', 'preserve') },
    { header: 'Отступ' },
    { label: '2 пробела', checked: c('sqlIndent', '2'), run: set('sqlIndent', '2') },
    { label: '4 пробела', checked: c('sqlIndent', '4'), run: set('sqlIndent', '4') },
    { label: 'Табуляция', checked: c('sqlIndent', 'tab'), run: set('sqlIndent', 'tab') },
    { header: 'Запятые в списках' },
    { label: 'В конце строки  (a,  b)', checked: c('sqlCommas', 'trailing'), run: set('sqlCommas', 'trailing') },
    { label: 'В начале строки  (, b)', checked: c('sqlCommas', 'leading'), run: set('sqlCommas', 'leading') },
    { header: 'AND / OR' },
    { label: 'Перенос перед AND/OR', checked: c('sqlLogical', 'before'), run: set('sqlLogical', 'before') },
    { label: 'Перенос после AND/OR', checked: c('sqlLogical', 'after'), run: set('sqlLogical', 'after') },
  ];
}
function snippetMenu(list) { return list.map(s => ({ label: s.name, key: s.prefix, run: () => insertSnippet(s.body) })); }

/* ---------- JSON ---------- */
function jsonWithAst(fn) {
  const t = state.active, text = t.model.getValue();
  const r = parseJSON(text);
  if (r.empty) { toast('Документ пуст', 'info'); return; }
  if (r.error) {
    const p = t.model.getPositionAt(r.error.offset);
    toast(`Ошибка JSON (стр. ${p.lineNumber}, стб. ${p.column}): ${r.error.message}`, 'error', 6000);
    revealOffset(r.error.offset, r.error.length);
    return;
  }
  return fn(r.ast, text);
}
cmd('jsonFormat', 'JSON: Форматировать', (indent) => jsonWithAst(ast => { if (!replaceAllText(printJSON(ast, indent || settings.jsonIndent) + '\n', 'json-format')) toast('Уже отформатирован', 'info', 1200); }), { needsTab: true });
cmd('jsonMinify', 'JSON: Сжать', () => jsonWithAst(ast => replaceAllText(printJSON(ast, null), 'json-minify')), { needsTab: true });
cmd('jsonSort', 'JSON: Сортировать ключи', () => jsonWithAst(ast => { replaceAllText(printJSON(ast, settings.jsonIndent, true) + '\n', 'json-sort'); toast('Ключи отсортированы по алфавиту', 'ok', 1500); }), { needsTab: true });
cmd('jsonCheck', 'JSON: Проверить', () => showCheckResult(), { needsTab: true });
cmd('jsonFix', 'JSON: Исправить ошибки', () => {
  const text = state.active.model.getValue();
  const before = parseJSON(text);
  if (!before.error) { toast('JSON корректен — исправлять нечего', 'ok', 1600); return; }
  const fixed = jsonRepair(text);
  const r = parseJSON(fixed);
  if (r.error) { toast('Автоматически исправить не удалось: ' + r.error.message, 'error', 6000); return; }
  replaceAllText(printJSON(r.ast, settings.jsonIndent) + '\n', 'json-fix');
  toast('JSON исправлен и отформатирован (Ctrl+Z — отменить)', 'ok', 3000);
}, { needsTab: true });
cmd('jsonTable', 'JSON: Показать как таблицу', () => jsonWithAst((ast, text) => {
  const off = editor.getModel().getOffsetAt(editor.getPosition());
  const { chain } = jsonPathAt(ast, off);
  const node = jsonFindTable(ast, chain);
  if (!node) { toast('Не найден массив объектов — табличный вид недоступен', 'info', 3000); return; }
  openJsonTable(node, text);
}), { needsTab: true });
cmd('jsonEscape', 'JSON: Экранировать в строку', () => transformSelOrAll(t => JSON.stringify(t), 'json-escape'), { needsTab: true });
cmd('jsonUnescape', 'JSON: Разэкранировать строку', () => transformSelOrAll(t => {
  const s = t.trim();
  try { const v = JSON.parse(s.startsWith('"') ? s : '"' + s + '"'); if (typeof v !== 'string') throw 0; return v; }
  catch { toast('Выделите строку JSON в кавычках, например "{\\"a\\":1}"', 'warn', 3500); return null; }
}, 'json-unescape'), { needsTab: true });
cmd('jsonCopyPath', 'JSON: Копировать путь к элементу', () => { const p = $('#jsonPathText') && $('#jsonPathText').textContent; if (p) copyText(p).then(() => toast('Путь скопирован: ' + p, 'ok', 1500)); }, { needsTab: true });

/* ---------- VBA ---------- */
cmd('vbaIndent', 'VBA: Форматировать отступы', () => {
  const t = state.active, m = t.model;
  const opts = m.getOptions();
  const res = vbaIndent(m.getValue(), extOf(t.name), opts.indentSize || opts.tabSize || 4, !opts.insertSpaces);
  if (!replaceAllText(res, 'vba-indent')) toast('Отступы уже в порядке', 'info', 1400);
  else toast('Отступы выровнены', 'ok', 1200);
}, { needsTab: true });
cmd('vbaComment', 'VBA: Закомментировать блок', () => vbaCommentLines(true), { needsTab: true });
cmd('vbaUncomment', 'VBA: Раскомментировать блок', () => vbaCommentLines(false), { needsTab: true });
cmd('vbaCheck', 'VBA: Проверить', () => showCheckResult(), { needsTab: true });
cmd('vbaOptionExplicit', 'VBA: Добавить Option Explicit', () => {
  const t = state.active, a = t.analysis;
  if (a && a.hasOptionExplicit) { toast('Option Explicit уже есть', 'info', 1400); return; }
  const { line } = vbaAddOptionExplicit(t.model.getValue());
  editor.pushUndoStop();
  editor.executeEdits('vba-opt', [{ range: new monaco.Range(line + 1, 1, line + 1, 1), text: 'Option Explicit' + eolStr() }]);
  editor.pushUndoStop();
  toast('Добавлено «Option Explicit»', 'ok', 1400);
}, { needsTab: true });
const vbaClip = { layout: null, at: 0, hinted: false };
/** Следит за раскладкой по нажатиям букв и предупреждает, если обычное копирование испортит кириллицу в VBE */
function vbaClipInit() {
  window.addEventListener('keydown', e => { const l = vbaKeyLayout(e); if (l) { vbaClip.layout = l; vbaClip.at = Date.now(); } }, true);
  document.addEventListener('copy', () => {
    const t = state.active, a = document.activeElement;
    if (!isWindows || vbaClip.hinted || !t || t.type !== 'vba' || vbaClip.layout !== 'lat' || !(a && a.closest && a.closest('.monaco-editor'))) return;
    if (!/[^\x00-\x7F]/.test(t.model.getValueInRange(editor.getSelection()))) return;
    vbaClip.hinted = true;
    toast('Раскладка английская: в редакторе VBA кириллица вставится «кракозябрами». Для вставки в VBE копируйте через Ctrl+Alt+C', 'warn', 8000);
  }, true);
}
/** Раскладка сейчас: по только что нажатой клавише, иначе просим нажать Ctrl+C (после щелчка мышью её не узнать) */
function vbaAskLayout() {
  if (vbaClip.layout && Date.now() - vbaClip.at < 1500) return Promise.resolve(vbaClip.layout);
  let onKey;
  return openModal({
    title: 'Копировать для VBE',
    body: el('div', { class: 'modal-text', text: 'Нажмите Ctrl+C — раскладка клавиатуры определится сама, и русский текст вставится в редактор VBA правильно.\nВ следующий раз можно сразу нажать Ctrl+Alt+C.' }),
    buttons: [{ label: 'Отмена', value: null }],
    onOpen: ({ close }) => {
      onKey = e => { if (e.code !== 'KeyC' || !(e.ctrlKey || e.metaKey)) return; e.preventDefault(); const l = vbaKeyLayout(e); if (l) close(l); };
      window.addEventListener('keydown', onKey, true);
    }
  }).finally(() => window.removeEventListener('keydown', onKey, true));
}
cmd('vbaCopyVbe', 'VBA: Копировать для VBE', async () => {
  const t = state.active, sel = editor.getSelection();
  if (t.type !== 'vba') { toast('Команда — для модулей VBA', 'info', 1800); return; }
  const code = vbaCodeForVbe(sel && !sel.isEmpty() ? t.model.getValueInRange(sel) : t.model.getValue());
  const layout = isWindows && /[^\x00-\x7F]/.test(code) ? await vbaAskLayout() : 'cyr';
  if (!layout) return;
  const bad = unencodableChars(code, 'windows-1251');
  if (!await copyText(vbaClipText(code, layout))) { toast('Не удалось скопировать', 'error'); return; }
  if (bad.length) toast(`Скопировано, но этих символов нет в Windows-1251, в VBE вместо них будет «?»: ${bad.join(' ')}`, 'warn', 7000);
  else if (layout === 'lat') toast('Скопировано для VBE. Вставляйте только в редактор VBA — в других программах русский текст будет нечитаемым', 'ok', 5000);
  else toast('Скопировано для VBE', 'ok', 1500);
}, { needsTab: true });
function vbaCommentLines(add) {
  const m = editor.getModel(), sel = editor.getSelection();
  const s = sel.startLineNumber, e = sel.endColumn === 1 && sel.endLineNumber > s ? sel.endLineNumber - 1 : sel.endLineNumber;
  const edits = [];
  let minInd = Infinity;
  for (let l = s; l <= e; l++) { const t = m.getLineContent(l); if (t.trim()) minInd = Math.min(minInd, t.search(/\S/)); }
  if (minInd === Infinity) minInd = 0;
  for (let l = s; l <= e; l++) {
    const t = m.getLineContent(l);
    if (!t.trim()) continue;
    if (add) edits.push({ range: new monaco.Range(l, minInd + 1, l, minInd + 1), text: "'" });
    else { const k = t.search(/\S/); if (t[k] === "'") edits.push({ range: new monaco.Range(l, k + 1, l, k + 2), text: '' }); }
  }
  if (edits.length) { editor.pushUndoStop(); editor.executeEdits('vba-comment', edits); editor.pushUndoStop(); }
}

/* ---------- Markdown ---------- */
function mdWrap(left, right = left, placeholder = 'текст') {
  if (mdLiveOn()) { mdLiveWrap(left, right, placeholder); return; }
  const m = editor.getModel(), sels = editor.getSelections();
  const edits = [], newSel = [];
  for (const s of sels) {
    const t = m.getValueInRange(s);
    if (t.startsWith(left) && t.endsWith(right) && t.length >= left.length + right.length) { edits.push({ range: s, text: t.slice(left.length, t.length - right.length) }); continue; }
    const before = m.getValueInRange(new monaco.Range(s.startLineNumber, Math.max(1, s.startColumn - left.length), s.startLineNumber, s.startColumn));
    const after = m.getValueInRange(new monaco.Range(s.endLineNumber, s.endColumn, s.endLineNumber, s.endColumn + right.length));
    if (before === left && after === right && t) { edits.push({ range: new monaco.Range(s.startLineNumber, s.startColumn - left.length, s.endLineNumber, s.endColumn + right.length), text: t }); continue; }
    const inner = t || placeholder;
    edits.push({ range: s, text: left + inner + right });
    if (!t) newSel.push(new monaco.Selection(s.startLineNumber, s.startColumn + left.length, s.startLineNumber, s.startColumn + left.length + inner.length));
  }
  editor.pushUndoStop(); editor.executeEdits('md-wrap', edits); editor.pushUndoStop();
  if (newSel.length) editor.setSelections(newSel);
  editor.focus();
}
function mdLinePrefix(kind) {
  if (mdLiveOn()) { mdLivePrefix(kind); return; }
  const m = editor.getModel(), sel = editor.getSelection();
  const s = sel.startLineNumber, e = sel.endColumn === 1 && sel.endLineNumber > s ? sel.endLineNumber - 1 : sel.endLineNumber;
  const lines = [];
  for (let l = s; l <= e; l++) lines.push(m.getLineContent(l));
  const range = new monaco.Range(s, 1, e, m.getLineMaxColumn(e));
  editor.pushUndoStop(); editor.executeEdits('md-prefix', [{ range, text: mdPrefixLines(lines, kind).join(eolStr()) }]); editor.pushUndoStop();
  editor.focus();
}
/** Выделенный текст документа Markdown — в редакторе или в «Живом» режиме */
const mdSelText = () => mdLiveOn() ? mdLiveSelText() : editor.getModel().getValueInRange(editor.getSelection());
cmd('mdH1', 'Markdown: Заголовок 1', () => mdLinePrefix('h1'), { needsTab: true });
cmd('mdH2', 'Markdown: Заголовок 2', () => mdLinePrefix('h2'), { needsTab: true });
cmd('mdH3', 'Markdown: Заголовок 3', () => mdLinePrefix('h3'), { needsTab: true });
cmd('mdBold', 'Markdown: Жирный', () => mdWrap('**', '**', 'жирный'), { needsTab: true });
cmd('mdItalic', 'Markdown: Курсив', () => mdWrap('*', '*', 'курсив'), { needsTab: true });
cmd('mdStrike', 'Markdown: Зачёркнутый', () => mdWrap('~~', '~~', 'зачёркнутый'), { needsTab: true });
cmd('mdCode', 'Markdown: Код в строке', () => mdWrap('`', '`', 'код'), { needsTab: true });
/** Блок (код, выноска) посреди строки в «Коде» начинается с нового абзаца */
const mdBlockLead = () => { if (mdLiveOn()) return ''; const p = editor.getSelection().getStartPosition(); return editor.getModel().getLineContent(p.lineNumber).slice(0, p.column - 1).trim() ? '\n\n' : ''; };
cmd('mdHighlight', 'Markdown: Выделить маркером (==текст==)', () => mdWrap('==', '==', 'важное'), { needsTab: true });
cmd('mdUl', 'Markdown: Маркированный список', () => mdLinePrefix('ul'), { needsTab: true });
cmd('mdOl', 'Markdown: Нумерованный список', () => mdLinePrefix('ol'), { needsTab: true });
cmd('mdTask', 'Markdown: Чек-лист', () => mdLinePrefix('task'), { needsTab: true });
cmd('mdQuote', 'Markdown: Цитата', () => mdLinePrefix('quote'), { needsTab: true });
cmd('mdLink', 'Markdown: Ссылка', () => {
  const t = mdSelText();
  if (t && /^https?:\/\//.test(t)) insertSnippet('[${1:текст ссылки}](' + t.replace(/[$}\\]/g, '\\$&') + ')');
  else insertSnippet('[' + (t ? t.replace(/[$}\\]/g, '\\$&') : '${1:текст ссылки}') + '](${2:https://})');
}, { needsTab: true });
cmd('mdImage', 'Markdown: Картинка', () => insertSnippet('![${1:описание}](${2:images/картинка.png})'), { needsTab: true });
cmd('mdCodeBlock', 'Markdown: Блок кода', () => {
  const t = mdSelText();
  insertSnippet(mdBlockLead() + '```${1:sql}\n' + (t ? t.replace(/[$}\\]/g, '\\$&') : '$0') + '\n```\n');
}, { needsTab: true });
cmd('mdHr', 'Markdown: Горизонтальная линия', () => insertSnippet('\n---\n\n'), { needsTab: true });
cmd('mdWikiLink', 'Markdown: Ссылка на заметку [[…]]', () => { const t = mdSelText(); insertSnippet('[[' + (t ? t.replace(/[$}\\]/g, '\\$&') : '${1:Заметка}') + ']]'); }, { needsTab: true });
cmd('mdCallout', 'Markdown: Выноска (заметка, внимание, совет)', () => { const t = mdSelText(); insertSnippet(mdBlockLead() + '> [!${1:note}] ${2:Заголовок}\n> ' + (t ? t.replace(/[$}\\]/g, '\\$&').replace(/\n/g, '\n> ') : '${3:Текст}') + '\n'); }, { needsTab: true });
cmd('mdMath', 'Markdown: Формула', () => { const t = mdSelText(); insertSnippet('$' + (t ? t.replace(/[$}\\]/g, '\\$&') : '${1:E = mc^2}') + '$'); }, { needsTab: true });
cmd('mdFootnote', 'Markdown: Сноска', () => {
  const m = state.active.model, nums = [...m.getValue().matchAll(/\[\^(\d+)\]/g)].map(x => +x[1]), n = nums.length ? Math.max(...nums) + 1 : 1;
  insertSnippet(`[^${n}]`);
  const last = m.getLineCount(), txt = m.getLineContent(last);
  m.pushEditOperations([], [{ range: new monaco.Range(last, txt.length + 1, last, txt.length + 1), text: (txt.trim() ? '\n\n' : '\n').replace(/^\n$/, /^\[\^/.test(last > 1 ? m.getLineContent(last - 1) : '') ? '' : '\n') + `[^${n}]: Текст сноски` }], () => null);
}, { needsTab: true });
cmd('mdTable', 'Markdown: Вставить таблицу…', () => openTablePicker(), { needsTab: true });
cmd('mdTableFormat', 'Markdown: Выровнять таблицу', () => {
  const m = editor.getModel(), p = editor.getPosition();
  const isRow = l => /^\s*\|.*\|\s*$/.test(m.getLineContent(l)) || /^\s*[^|]+\|/.test(m.getLineContent(l)) && m.getLineContent(l).includes('|');
  if (!isRow(p.lineNumber)) { toast('Поставьте курсор внутрь таблицы Markdown', 'info', 2200); return; }
  let s = p.lineNumber, e = p.lineNumber;
  while (s > 1 && isRow(s - 1)) s--;
  while (e < m.getLineCount() && isRow(e + 1)) e++;
  const lines = []; for (let l = s; l <= e; l++) lines.push(m.getLineContent(l));
  const out = mdFormatTable(lines);
  editor.pushUndoStop(); editor.executeEdits('md-table', [{ range: new monaco.Range(s, 1, e, m.getLineMaxColumn(e)), text: out.join(eolStr()) }]); editor.pushUndoStop();
  toast('Таблица выровнена', 'ok', 1200);
}, { needsTab: true });
cmd('mdToc', 'Markdown: Вставить / обновить оглавление', () => {
  const m = editor.getModel(), text = m.getValue();
  const toc = mdTocText(text);
  if (!toc) { toast('В документе нет заголовков', 'info'); return; }
  const s = text.indexOf('<!-- TOC -->'), e = text.indexOf('<!-- /TOC -->');
  const out = toc.replace(/\n/g, eolStr());
  if (s >= 0 && e > s) { const a = m.getPositionAt(s), b = m.getPositionAt(e + '<!-- /TOC -->'.length); editor.executeEdits('md-toc', [{ range: new monaco.Range(a.lineNumber, a.column, b.lineNumber, b.column), text: out }]); toast('Оглавление обновлено', 'ok', 1400); }
  else { editor.pushUndoStop(); editor.executeEdits('md-toc', [{ range: editor.getSelection(), text: out + eolStr() }]); editor.pushUndoStop(); toast('Оглавление вставлено', 'ok', 1400); }
}, { needsTab: true });
cmd('viewEditor', 'Вид: только редактор', () => setViewMode('editor'), { needsTab: true });
cmd('viewSplit', 'Вид: редактор и просмотр рядом', () => setViewMode('split'), { needsTab: true });
cmd('viewPreview', 'Вид: только просмотр', () => setViewMode('preview'), { needsTab: true });
cmd('viewLive', 'Вид: живой — смотреть и править сразу', () => setViewMode('live'), { needsTab: true });
cmd('viewDesign', 'Вид: конструктор страницы', () => setViewMode('design'), { needsTab: true });
/** Порядок режимов просмотра для типа файла */
function viewModesFor(type) { return { md: ['editor', 'live', 'split', 'preview'], html: ['editor', 'design', 'split', 'preview'], css: ['editor', 'split'], js: ['editor', 'split'] }[type] || ['editor']; }
cmd('viewCycle', 'Переключить режим просмотра', () => { const t = state.active; if (!t || !VIEW_TYPES.has(t.type)) return; const m = viewModesFor(t.type); setViewMode(m[(m.indexOf(t.viewMode) + 1) % m.length]); }, { needsTab: true });
cmd('mdExportHtml', 'Markdown: Экспорт в HTML', () => mdExport(false), { needsTab: true });
cmd('mdPrint', 'Markdown: Печать / PDF', () => mdExport(true), { needsTab: true });

/* ---------- Веб: HTML / CSS / JS ---------- */
cmd('webRefresh', 'Веб: Обновить просмотр', () => { web.script = null; web.fresh = false; if (state.active && (state.active.viewMode === 'editor' || state.active.viewMode === 'design')) setViewMode('split'); else renderWebPreview('reload'); }, { needsTab: true });
cmd('webOpenTab', 'Веб: Открыть страницу в новой вкладке браузера', () => webOpenInBrowser(state.active), { needsTab: true });
cmd('webConsole', 'Веб: Консоль', () => toggleConsole(), { needsTab: true });
cmd('webExportSingle', 'Веб: Скачать страницу одним HTML-файлом', () => webExportSingle(state.active), { needsTab: true });
cmd('htmlCheck', 'HTML: Проверить', () => showCheckResult(), { needsTab: true });
cmd('cssMinify', 'CSS: Сжать', () => transformSelOrAll(t => cssMinify(t), 'css-minify'), { needsTab: true });
cmd('jsRun', 'JavaScript: Выполнить отдельно', () => jsRunStandalone(state.active), { needsTab: true });
cmd('jsCheck', 'JavaScript: Проверить', () => showCheckResult(), { needsTab: true });
function widthMenu() {
  const set = w => () => setPreviewWidth(w);
  const cur = web.width;
  return [
    { header: 'Ширина просмотра' },
    { label: 'Во всю ширину', icon: 'monitor', checked: cur === 0, run: set(0) },
    { label: 'Ноутбук — 1280 px', checked: cur === 1280, run: set(1280) },
    { label: 'Планшет — 768 px', checked: cur === 768, run: set(768) },
    { label: 'Телефон — 390 px', checked: cur === 390, run: set(390) },
  ];
}

/* ---------- GitHub ---------- */
cmd('ghPanel', 'GitHub: Панель изменений', () => { settings.sidebar = true; saveSettings(); applyLayout(); showSidebarTab('git'); });
cmd('ghConnect', 'GitHub: Подключение и токен…', () => ghConnectDialog());
cmd('ghOpen', 'GitHub: Открыть репозиторий…', () => ghOpenRepoDialog());
cmd('ghPublish', 'GitHub: Опубликовать проект…', () => ghPublishDialog());
cmd('ghPush', 'GitHub: Отправить изменения', () => { runCmd('ghPanel'); gitPush(); });
cmd('ghPull', 'GitHub: Получить изменения', () => { runCmd('ghPanel'); gitPull(); });

/* ---------- ИИ ---------- */
cmd('aiChat', 'ИИ: Открыть чат', () => aiOpenPanel());
cmd('aiEdit', 'ИИ: Изменить выделенное…', () => aiEditSelection(), { needsTab: true });
cmd('aiExplain', 'ИИ: Объяснить код', () => aiAsk('Объясни, что делает этот код — кратко и по шагам.'), { needsTab: true });
cmd('aiFix', 'ИИ: Найти ошибки', () => aiAsk('Найди ошибки и слабые места в этом коде и предложи исправления.'), { needsTab: true });
cmd('aiSettings', 'ИИ: Настройки и ключ…', () => aiSettingsDialog());
cmd('aiNewChat', 'ИИ: Новый чат', () => { aiOpenPanel(); aiNewChat(); });
cmd('memSetup', 'ИИ: Память проекта…', () => memSetupDialog());
cmd('memClose', 'ИИ: Закрыть сессию и обновить буфер', () => memCloseSession());
cmd('memDecision', 'ИИ: Записать решение в журнал', () => memAddDecision());
cmd('aiChats', 'ИИ: История чатов…', () => { aiOpenPanel({ focus: false }); aiChatsDialog(); });
cmd('aiChatMode', 'ИИ: Обычный чат (без кода)', () => { aiOpenPanel(); aiSetMode('chat'); });
cmd('aiDevMode', 'ИИ: Разработка (с проектом и кодом)', () => { aiOpenPanel(); aiSetMode('dev'); });
cmd('aiWide', 'ИИ: Чат на всё окно', () => aiToggleWide());
cmd('memMigrate', 'ИИ: Перенести память в папку AI', () => memMigrate());

/* ---------- Наборы инструментов по типам ---------- */
const VIEW_SEGMENT = (full, special) => ({
  segment: [
    { cmd: 'viewEditor', icon: 'code', label: 'Код', active: t => t.viewMode === 'editor' },
    special === 'live' ? { cmd: 'viewLive', icon: 'pencil', label: 'Живой', active: t => t.viewMode === 'live' } : null,
    special === 'design' ? { cmd: 'viewDesign', icon: 'layout', label: 'Конструктор', active: t => t.viewMode === 'design' } : null,
    { cmd: 'viewSplit', icon: 'columns', label: 'Рядом', active: t => t.viewMode === 'split' },
    full ? { cmd: 'viewPreview', icon: 'eye', label: 'Просмотр', active: t => t.viewMode === 'preview' } : null,
  ].filter(Boolean)
});
const AI_TOOL = { cmd: 'aiEdit', icon: 'sparkles', label: 'ИИ', show: true, cls: 'ai-btn', title: 'Изменить выделенный код (или весь файл) с помощью ИИ (Ctrl+I)' };
const TOOLBARS = {
  sql: [
    { cmd: 'sqlFormat', icon: 'wand', label: 'Форматировать', show: true, title: 'Форматировать SQL (Shift+Alt+F). Если есть выделение — только его', menu: sqlFormatMenu, menuTitle: 'Настройки форматирования' },
    { cmd: 'sqlMinify', icon: 'compress', label: 'Сжать', title: 'Сжать запрос в одну строку (убрать комментарии и лишние пробелы)' },
    { cmd: 'sqlUpper', text: 'AA', title: 'Ключевые слова — в ВЕРХНИЙ регистр' },
    { cmd: 'sqlLower', text: 'aa', title: 'Ключевые слова — в нижний регистр' },
    { cmd: 'comment', icon: 'comment', title: 'Закомментировать / раскомментировать строки (Ctrl+/)' },
    { sep: true },
    { icon: 'code', label: 'Сниппеты', show: true, title: 'Вставить готовый шаблон', menuOnly: () => snippetMenu(SQL_SNIPPETS) },
    {
      icon: 'copy', label: 'Копировать как', show: true, title: 'Скопировать SQL как строку для кода', menuOnly: () => [
        { label: 'Строка VBA  (sql = sql & "…")', run: () => runCmd('sqlCopyVba') },
        { label: 'Строка C#  (@"…")', run: () => runCmd('sqlCopyCs') },
        { label: 'Строка JavaScript  (`…`)', run: () => runCmd('sqlCopyJs') },
        { label: 'Строка Python  ("""…""")', run: () => runCmd('sqlCopyPy') },
        { sep: true },
        { label: 'Извлечь SQL из VBA-кода (замена выделения)', icon: 'replace', run: () => runCmd('sqlFromVba') },
      ]
    },
    { sep: true },
    { cmd: 'sqlCheck', icon: 'shield', label: 'Проверить', title: 'Проверить скобки, кавычки, BEGIN/END и имена таблиц по схеме базы' },
    { icon: 'database', label: 'База', show: true, title: 'Схема базы данных: подсказки таблиц и столбцов, проверка имён, помощь ИИ', menuOnly: () => dbMenu() },
  ],
  md: [
    VIEW_SEGMENT(true, 'live'),
    { sep: true },
    { cmd: 'mdH1', text: 'H1', title: 'Заголовок 1' }, { cmd: 'mdH2', text: 'H2', title: 'Заголовок 2' }, { cmd: 'mdH3', text: 'H3', title: 'Заголовок 3' },
    { cmd: 'mdBold', icon: 'bold', title: 'Жирный (**текст**)' }, { cmd: 'mdItalic', icon: 'italic', title: 'Курсив (*текст*)' },
    { cmd: 'mdStrike', icon: 'strike', title: 'Зачёркнутый (~~текст~~)' }, { cmd: 'mdCode', icon: 'code', title: 'Код в строке (`код`)' }, { cmd: 'mdHighlight', icon: 'highlighter', title: 'Маркер (==текст==)' },
    { sep: true },
    { cmd: 'mdUl', icon: 'list', title: 'Маркированный список' }, { cmd: 'mdOl', icon: 'list-ordered', title: 'Нумерованный список' },
    { cmd: 'mdTask', icon: 'check-square', title: 'Чек-лист (- [ ])' }, { cmd: 'mdQuote', icon: 'quote', title: 'Цитата' },
    { sep: true },
    { cmd: 'mdLink', icon: 'link', title: 'Ссылка' }, { cmd: 'mdImage', icon: 'image', title: 'Картинка' }, { cmd: 'mdCodeBlock', icon: 'code-block', title: 'Блок кода' },
    { icon: 'table', label: 'Таблица', title: 'Таблица', menuOnly: () => [{ label: 'Вставить таблицу…', icon: 'table', run: () => runCmd('mdTable') }, { label: 'Выровнять таблицу под курсором', icon: 'indent', run: () => runCmd('mdTableFormat') }] },
    { cmd: 'mdHr', icon: 'minus', title: 'Горизонтальная линия' },
    { icon: 'plus', label: 'Ещё', title: 'Заметка, выноска, формула, сноска', menuOnly: () => ['mdWikiLink', 'mdCallout', 'mdMath', 'mdFootnote'].map(id => mi(id, { label: CMD[id].label.replace('Markdown: ', '') })) },
    { sep: true },
    { cmd: 'mdToc', icon: 'list', label: 'Оглавление', title: 'Вставить или обновить оглавление по заголовкам' },
    { icon: 'download', label: 'Экспорт', title: 'Экспорт документа', menuOnly: () => [{ label: 'Сохранить как HTML…', icon: 'download', run: () => runCmd('mdExportHtml') }, { label: 'Печать / сохранить в PDF…', icon: 'printer', run: () => runCmd('mdPrint') }] },
  ],
  json: [
    {
      cmd: 'jsonFormat', icon: 'wand', label: 'Форматировать', show: true, title: 'Красиво отформатировать (Shift+Alt+F)', menu: () => [
        { header: 'Отступ' },
        ...[['2', '2 пробела'], ['4', '4 пробела'], ['tab', 'Табуляция']].map(([v, l]) => ({ label: l, checked: settings.jsonIndent === v, run: () => { settings.jsonIndent = v; saveSettings(); runCmd('jsonFormat', v); } })),
      ], menuTitle: 'Отступ'
    },
    { cmd: 'jsonMinify', icon: 'compress', label: 'Сжать', title: 'Сжать в одну строку' },
    { cmd: 'jsonSort', icon: 'sort', title: 'Сортировать ключи по алфавиту' },
    { sep: true },
    { cmd: 'jsonCheck', icon: 'shield', label: 'Проверить', title: 'Проверить синтаксис' },
    { cmd: 'jsonFix', icon: 'zap', label: 'Исправить', title: 'Исправить типичные ошибки: комментарии, одинарные кавычки, ключи без кавычек, лишние запятые' },
    { sep: true },
    { cmd: 'jsonTable', icon: 'table', label: 'Таблица', title: 'Показать массив объектов таблицей, скопировать в Excel' },
    { icon: 'braces', title: 'Экранирование', label: 'Экранирование', menuOnly: () => [{ label: 'Экранировать в строку JSON', run: () => runCmd('jsonEscape') }, { label: 'Разэкранировать строку JSON', run: () => runCmd('jsonUnescape') }] },
    { sep: true },
    { cmd: 'foldAll', icon: 'collapse', title: 'Свернуть всё' }, { cmd: 'unfoldAll', icon: 'expand', title: 'Развернуть всё' },
  ],
  vba: [
    { cmd: 'vbaIndent', icon: 'indent', label: 'Отступы', show: true, title: 'Выровнять отступы по блокам (Shift+Alt+F)' },
    { cmd: 'vbaComment', icon: 'comment', title: 'Закомментировать выделенные строки (\')' },
    { cmd: 'vbaUncomment', text: "'✕", title: 'Раскомментировать выделенные строки' },
    { sep: true },
    { icon: 'code', label: 'Сниппеты', show: true, title: 'Вставить готовый шаблон', menuOnly: () => snippetMenu(VBA_SNIPPETS) },
    { sep: true },
    { cmd: 'vbaCopyVbe', icon: 'copy', label: 'Для VBE', show: true, title: 'Копировать выделение или весь модуль для вставки в редактор VBA — без «кракозябр» (Ctrl+Alt+C)' },
    { cmd: 'vbaLinks', icon: 'network', label: 'Связи', show: true, title: 'Кто вызывает эту процедуру и что вызывает она: лента, формы, другие модули' },
    { cmd: 'vbaCheck', icon: 'shield', label: 'Проверить', title: 'Проверить парность блоков и Option Explicit' },
    { cmd: 'vbaOptionExplicit', text: 'Option Explicit', title: 'Добавить «Option Explicit» в начало модуля' },
    { sep: true },
    { cmd: 'foldAll', icon: 'collapse', title: 'Свернуть все процедуры' }, { cmd: 'unfoldAll', icon: 'expand', title: 'Развернуть всё' },
  ],
  html: [
    VIEW_SEGMENT(true, 'design'),
    { sep: true },
    { cmd: 'webRefresh', icon: 'refresh', label: 'Обновить', title: 'Обновить просмотр (Ctrl+Enter)' },
    { icon: 'monitor', label: 'Ширина', title: 'Ширина окна просмотра: телефон, планшет, ноутбук', menuOnly: widthMenu },
    { cmd: 'webOpenTab', icon: 'globe', label: 'В браузере', title: 'Открыть страницу в новой вкладке браузера' },
    { cmd: 'webConsole', icon: 'terminal', label: 'Консоль', title: 'Консоль страницы: console.log, ошибки, выполнение кода' },
    { sep: true },
    { cmd: 'formatDoc', icon: 'wand', label: 'Форматировать', show: true, title: 'Форматировать HTML (Shift+Alt+F)' },
    { icon: 'code', label: 'Сниппеты', show: true, title: 'Вставить готовый блок (а также Emmet: ! + Tab)', menuOnly: () => snippetMenu(HTML_SNIPPETS) },
    { cmd: 'comment', icon: 'comment', title: 'Закомментировать (Ctrl+/)' },
    { sep: true },
    { cmd: 'htmlCheck', icon: 'shield', label: 'Проверить', title: 'Незакрытые теги, повторяющиеся id, alt у картинок, ссылки на файлы' },
    { cmd: 'webExportSingle', icon: 'download', label: 'Один файл', title: 'Скачать страницу одним HTML-файлом — стили, скрипты и картинки внутри' },
  ],
  css: [
    VIEW_SEGMENT(false),
    { cmd: 'webRefresh', icon: 'refresh', label: 'Обновить', title: 'Обновить просмотр страницы (Ctrl+Enter)' },
    { icon: 'monitor', label: 'Ширина', title: 'Ширина окна просмотра', menuOnly: widthMenu },
    { sep: true },
    { cmd: 'formatDoc', icon: 'wand', label: 'Форматировать', show: true, title: 'Форматировать CSS (Shift+Alt+F)' },
    { cmd: 'cssMinify', icon: 'compress', label: 'Сжать', title: 'Сжать стили в одну строку' },
    { icon: 'code', label: 'Сниппеты', show: true, title: 'Готовые блоки стилей', menuOnly: () => snippetMenu(CSS_SNIPPETS) },
    { cmd: 'comment', icon: 'comment', title: 'Закомментировать (Ctrl+/)' },
  ],
  js: [
    VIEW_SEGMENT(false),
    { cmd: 'jsRun', icon: 'play', label: 'Выполнить', show: true, title: 'Выполнить скрипт отдельно и показать консоль (Ctrl+Enter)' },
    { cmd: 'webRefresh', icon: 'refresh', label: 'Обновить', title: 'Обновить просмотр страницы' },
    { cmd: 'webConsole', icon: 'terminal', label: 'Консоль', title: 'Консоль' },
    { sep: true },
    { cmd: 'formatDoc', icon: 'wand', label: 'Форматировать', show: true, title: 'Форматировать JavaScript (Shift+Alt+F)' },
    { icon: 'code', label: 'Сниппеты', show: true, title: 'Готовые фрагменты кода', menuOnly: () => snippetMenu(JS_SNIPPETS) },
    { cmd: 'comment', icon: 'comment', title: 'Закомментировать (Ctrl+/)' },
    { cmd: 'jsCheck', icon: 'shield', label: 'Проверить', title: 'Показать синтаксические ошибки' },
  ],
  text: [
    { cmd: 'tableView', icon: 'table', label: 'Таблица', title: 'Показать CSV таблицей: поиск, сортировка, перевод в SQL и JSON' },
    { cmd: 'sortLines', icon: 'sort', label: 'Сортировать', title: 'Сортировать строки по алфавиту' },
    { cmd: 'uniqueLines', icon: 'list-x', label: 'Без повторов', title: 'Удалить повторяющиеся строки' },
    { cmd: 'trimTrailing', icon: 'eraser', title: 'Удалить пробелы в конце строк' },
    { cmd: 'upper', text: 'AA', title: 'В ВЕРХНИЙ РЕГИСТР' }, { cmd: 'lower', text: 'aa', title: 'в нижний регистр' },
  ],
};
