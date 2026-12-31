/* ============================================================
   Инструменты текста в духе Notepad++: строки, регистр, пробелы,
   кодирование, контрольные суммы, редактор столбцов, закладки,
   макросы, второе окно, окна-вкладки, полный экран.
   Чистые преобразования — в js/lang/text-ops.js.
   ============================================================ */

/* ---------- Преобразования выделения (или всего файла) ---------- */
/** Каждое выделение — отдельно; если ничего не выделено — весь файл (или слово под курсором) */
function textApply(fn, { word = false, name = 'text' } = {}) {
  try {
    if (mdLiveApply(fn, { word })) return;
    const m = editor.getModel(), sels = mdLiveOn() ? [] : editor.getSelections().filter(s => !s.isEmpty());
    if (sels.length) {
      const edits = sels.map(s => ({ range: s, text: fn(m.getValueInRange(s)), forceMoveMarkers: false })).filter(x => x.text != null);
      if (!edits.length) return;
      editor.pushUndoStop(); editor.executeEdits(name, edits); editor.pushUndoStop();
      return;
    }
    if (word) {
      const w = m.getWordAtPosition(editor.getPosition()), p = editor.getPosition();
      if (!w) { toast('Выделите текст или поставьте курсор на слово', 'info', 1800); return; }
      editor.pushUndoStop();
      editor.executeEdits(name, [{ range: new monaco.Range(p.lineNumber, w.startColumn, p.lineNumber, w.endColumn), text: fn(w.word) }]);
      editor.pushUndoStop();
      return;
    }
    const r = fn(m.getValue());
    if (r != null && !replaceAllText(r, name)) toast('Изменений нет', 'info', 1200);
  } catch (e) { toast(e.message || String(e), 'warn', 3500); }
}
/** Операция над строками: выделение расширяется до целых строк */
function textApplyLines(op) {
  if (mdLiveApply(t => typeof op === 'string' ? textLineOp(t, op) : op(t), { lines: true })) return;
  const m = editor.getModel(), s = editor.getSelection();
  if (mdLiveOn() || s.isEmpty()) { const r = typeof op === 'string' ? textLineOp(m.getValue(), op) : op(m.getValue()); if (!replaceAllText(r, 'lines')) toast('Изменений нет', 'info', 1200); return; }
  const end = s.endColumn === 1 && s.endLineNumber > s.startLineNumber ? s.endLineNumber - 1 : s.endLineNumber;
  const range = new monaco.Range(s.startLineNumber, 1, end, m.getLineMaxColumn(end));
  const src = m.getValueInRange(range), out = typeof op === 'string' ? textLineOp(src, op) : op(src);
  if (out === src) { toast('Изменений нет', 'info', 1200); return; }
  editor.pushUndoStop(); editor.executeEdits('lines', [{ range, text: out }]); editor.pushUndoStop();
  const n = out.split('\n').length;
  editor.setSelection(new monaco.Range(s.startLineNumber, 1, s.startLineNumber + n - 1, m.getLineMaxColumn(s.startLineNumber + n - 1)));
}
for (const [id, label, op] of [
  ['lnSortNum', 'Сортировать по числам (по возрастанию)', 'sortNumAsc'], ['lnSortNumDesc', 'Сортировать по числам (по убыванию)', 'sortNumDesc'],
  ['lnSortLen', 'Сортировать по длине', 'sortLen'], ['lnReverse', 'Обратный порядок строк', 'reverse'], ['lnShuffle', 'Перемешать строки', 'shuffle'],
  ['lnUniqueNear', 'Удалить соседние повторы', 'uniqueNear'], ['lnNoEmpty', 'Удалить пустые строки', 'noEmpty'], ['lnNoBlank', 'Удалить пустые строки и строки из пробелов', 'noBlank'],
  ['lnTrimStart', 'Удалить пробелы в начале строк', 'trimStart'], ['lnTrimBoth', 'Удалить пробелы в начале и в конце', 'trimBoth'],
  ['lnSqueeze', 'Лишние пробелы внутри строк — в один', 'squeeze'], ['lnJoin', 'Соединить строки', 'join'],
]) cmd(id, label, () => textApplyLines(op), { needsTab: true });
cmd('lnSplit', 'Разбить длинные строки…', async () => {
  const v = await promptDialog('Разбить строки', 'Наибольшая длина строки, символов:', '80');
  const n = +v;
  if (v && n >= 10) textApplyLines(t => textWrapLines(t, n));
}, { needsTab: true });
cmd('lnInsertAbove', 'Вставить строку выше', trig('editor.action.insertLineBefore'), { needsTab: true });
cmd('lnInsertBelow', 'Вставить строку ниже', trig('editor.action.insertLineAfter'), { needsTab: true });
cmd('lnSelect', 'Выделить строку', trig('expandLineSelection'), { needsTab: true });
for (const [id, label, mode] of [
  ['caseProper', 'Каждое Слово С Большой', 'proper'], ['caseSentence', 'Как в предложении', 'sentence'], ['caseInvert', 'оБРАТНЫЙ рЕГИСТР', 'invert'],
  ['caseCamel', 'camelCase', 'camel'], ['caseSnake', 'snake_case', 'snake'], ['caseKebab', 'kebab-case', 'kebab'],
]) cmd(id, label, () => textApply(s => textCase(s, mode), { word: true, name: 'case' }), { needsTab: true });
cmd('fixLayout', 'Исправить раскладку (ghbdtn → привет)', () => textApply(textSwitchLayout, { word: true, name: 'layout' }), { needsTab: true });
cmd('translit', 'Транслит (кириллица → латиница)', () => textApply(textTranslit, { word: true, name: 'translit' }), { needsTab: true });
cmd('sqlInList', 'Столбец значений → список для IN (…)', () => textApply(textToSqlList, { name: 'in-list' }), { needsTab: true });
for (const [id, label, fn] of [
  ['b64Enc', 'Base64: кодировать', s => textBase64Encode(s)], ['b64Dec', 'Base64: раскодировать', s => textBase64Decode(s)],
  ['urlEnc', 'Адрес URL: кодировать', s => encodeURIComponent(s)], ['urlDec', 'Адрес URL: раскодировать', s => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { throw new Error('Это не похоже на закодированный адрес'); } }],
  ['htmlEnc', 'HTML: < > & → &lt; &gt; &amp;', s => textHtmlEncode(s)], ['htmlDec', 'HTML: &lt; &gt; &amp; → < > &', s => textHtmlDecode(s)],
  ['hexEnc', 'Текст → HEX', s => textToHex(s)], ['hexDec', 'HEX → текст', s => textFromHex(s)],
]) cmd(id, label, () => textApply(fn, { name: 'encode' }), { needsTab: true });

/** Выделенный текст или весь файл — для команд, которые только считают */
function textPicked() {
  const m = editor.getModel(), s = editor.getSelection();
  const pick = mdLiveOn() ? mdLivePicked() : s && !s.isEmpty() ? m.getValueInRange(s) : '';
  return { part: !!pick, text: pick || m.getValue() };
}
/* ---------- Контрольные суммы ---------- */
async function textHashDialog() {
  const { part, text } = textPicked(), t = state.active;
  const box = el('div', { class: 'hash-list' });
  const add = (name, val) => box.append(el('div', { class: 'hash-row' }, el('b', { text: name }), el('code', { text: val }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Копировать', html: icon('copy'), onclick: () => copyText(val).then(() => toast(name + ' скопирован', 'ok', 1200)) })));
  add('MD5', textMd5(text));
  if (window.crypto && crypto.subtle) for (const a of ['SHA-1', 'SHA-256', 'SHA-512']) {
    const h = new Uint8Array(await crypto.subtle.digest(a, new TextEncoder().encode(text)));
    add(a, [...h].map(b => b.toString(16).padStart(2, '0')).join(''));
  }
  openModal({ title: 'Контрольные суммы — ' + (part ? 'выделенный текст' : t.name), width: 640, body: box, buttons: [{ label: 'Закрыть', primary: true, value: null }] });
}
cmd('hashes', 'Контрольные суммы: MD5, SHA…', () => textHashDialog(), { needsTab: true });

/* ---------- Статистика ---------- */
cmd('textStats', 'Сводка по тексту…', () => {
  const { part, text } = textPicked();
  const words = (text.match(/[\p{L}\p{N}_]+/gu) || []).length, st = textNumStats(text);
  const rows = [['Символов', text.length], ['Без пробелов', text.replace(/\s/g, '').length], ['Слов', words], ['Строк', text ? text.split(/\r\n|\r|\n/).length : 0], ['Размер в файле', fmtSize(encodeText(text, state.active.encoding).bytes.length)]];
  if (st) rows.push(['Чисел', st.count], ['Сумма', st.sum], ['Среднее', st.avg], ['Наименьшее', st.min], ['Наибольшее', st.max]);
  openModal({
    title: 'Сводка — ' + (part ? 'выделенный текст' : state.active.name), width: 420,
    body: el('div', { class: 'stat-list' }, ...rows.map(([a, b]) => el('div', { class: 'sc-row' }, el('span', { text: a }), el('b', { text: typeof b === 'number' ? b.toLocaleString('ru-RU', { maximumFractionDigits: 6 }) : b })))),
    buttons: [{ label: 'Закрыть', primary: true, value: null }],
  });
}, { needsTab: true });

/* ---------- Редактор столбцов (Alt+C) ---------- */
cmd('columnEdit', 'Редактор столбцов…', async () => {
  const m = editor.getModel(), sels = editor.getSelections();
  const text = el('input', { class: 'cp-input', type: 'text', placeholder: 'Например: , или \'' });
  const n = (v, w = 80) => el('input', { class: 'cp-input', type: 'number', value: v, style: { width: w + 'px' } });
  const start = n(1), step = n(1), rep = n(1);
  const base = el('select', { class: 'cp-input', style: { width: '150px' } }, ...[[10, 'Десятичные'], [16, 'Шестнадцатеричные'], [2, 'Двоичные'], [8, 'Восьмеричные']].map(([v, l]) => el('option', { value: v, text: l })));
  const pad = el('input', { type: 'checkbox' });
  const pick = k => { for (const [r, on] of [[rText, k === 't'], [rNum, k === 'n']]) r.checked = on; };
  const rText = el('input', { type: 'radio', name: 'colmode', checked: true }), rNum = el('input', { type: 'radio', name: 'colmode' });
  for (const x of [start, step, rep, base, pad]) x.addEventListener('focus', () => pick('n'));
  text.addEventListener('focus', () => pick('t'));
  const ok = await openModal({
    title: 'Редактор столбцов', width: 460,
    body: el('div', { class: 'form col-form' },
      el('div', { class: 'field-hint', text: sels.length > 1 ? `Вставка в ${sels.length} ${plural(sels.length, 'строку', 'строки', 'строк')} на месте курсоров.` : 'Вставка от строки с курсором до конца файла (или в выделенные строки). Прямоугольное выделение — Shift+Alt+мышь.' }),
      el('label', { class: 'check' }, rText, el('span', { text: 'Одинаковый текст' })), text,
      el('label', { class: 'check' }, rNum, el('span', { text: 'Числа по порядку' })),
      el('div', { class: 'col-nums' }, el('label', null, 'Начать с', start), el('label', null, 'Шаг', step), el('label', null, 'Повторять', rep), base),
      el('label', { class: 'check' }, pad, el('span', { text: 'Дополнять нулями слева' }))),
    onOpen: () => text.focus(),
    buttons: [{ label: 'Отмена', value: null }, { label: 'Вставить', primary: true, value: true }],
  });
  if (!ok) return;
  const s = sels[0];
  let spots = sels;
  if (sels.length === 1) {
    const last = s.startLineNumber === s.endLineNumber ? m.getLineCount() : s.endLineNumber, col = Math.min(s.startColumn, s.endColumn);
    spots = [];
    for (let l = s.startLineNumber; l <= last; l++) { const len = m.getLineMaxColumn(l), c = Math.min(col, len); spots.push(Object.assign(new monaco.Range(l, c, l, c), { gap: Math.max(0, col - len) })); }
  }
  spots = spots.slice().sort((a, b) => a.startLineNumber - b.startLineNumber || a.startColumn - b.startColumn);
  const vals = rNum.checked ? textColumnNumbers(spots.length, { start: +start.value || 0, step: +step.value || 0, repeat: +rep.value || 1, base: +base.value, pad: pad.checked }) : spots.map(() => text.value);
  editor.pushUndoStop();
  editor.executeEdits('column', spots.map((r, i) => ({ range: r, text: ' '.repeat(r.gap || 0) + vals[i] })));
  editor.pushUndoStop();
}, { needsTab: true });

/* ---------- Вставка, копирование, буфер ---------- */
const textStamp = (o) => { const d = new Date(), p = n => String(n).padStart(2, '0'); const date = `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`, iso = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, time = `${p(d.getHours())}:${p(d.getMinutes())}`; return { date, iso, time, full: date + ' ' + time, isoFull: iso + ' ' + time + ':' + p(d.getSeconds()) }[o]; };
const textInsert = s => { if (mdLiveOn()) { mdLiveInsertText(s); return; } editor.focus(); editor.trigger('codepad', 'type', { text: s }); };
function textDateMenu() { return ['full', 'date', 'iso', 'isoFull', 'time'].map(k => ({ label: textStamp(k), run: () => textInsert(textStamp(k)) })); }
cmd('insertDate', 'Вставить дату и время', () => textInsert(textStamp('full')), { needsTab: true });
cmd('copyName', 'Копировать имя файла', () => copyText(state.active.name).then(() => toast('Имя файла скопировано', 'ok', 1200)), { needsTab: true });
cmd('copyPath', 'Копировать путь к файлу', () => copyText(state.active.path || state.active.name).then(() => toast('Путь скопирован', 'ok', 1200)), { needsTab: true });
cmd('selectAll', 'Выделить всё', trig('editor.action.selectAll'), { needsTab: true });
cmd('cut', 'Вырезать', trig('editor.action.clipboardCutAction'), { needsTab: true });
cmd('copy', 'Копировать', trig('editor.action.clipboardCopyAction'), { needsTab: true });
cmd('paste', 'Вставить', async () => {
  const live = mdLiveOn();
  if (!live) editor.focus();
  try { const s = await navigator.clipboard.readText(); if (s && live) { if (mdLiveOn()) mdLivePaste(s); } else if (s) { editor.pushUndoStop(); editor.executeEdits('paste', editor.getSelections().map(r => ({ range: r, text: s, forceMoveMarkers: true }))); editor.pushUndoStop(); } }
  catch { toast('Браузер не дал доступ к буферу — вставьте через ' + kbd('Ctrl+V'), 'info', 2500); }
}, { needsTab: true });
cmd('bracketGo', 'К парной скобке', trig('editor.action.jumpToBracket'), { needsTab: true });
cmd('bracketSelect', 'Выделить всё между скобками', trig('editor.action.selectToBracket'), { needsTab: true });
cmd('addNextOcc', 'Добавить следующее вхождение', trig('editor.action.addSelectionToNextFindMatch'), { needsTab: true });
cmd('findNext', 'Найти далее', trig('editor.action.nextMatchFindAction'), { needsTab: true });
cmd('findPrev', 'Найти ранее', trig('editor.action.previousMatchFindAction'), { needsTab: true });
cmd('goDef', 'К определению', async () => { if (state.active.type !== 'vba' || !(await adnGoDef())) trig('editor.action.revealDefinition')(); }, { needsTab: true });
cmd('suggest', 'Показать подсказки', trig('editor.action.triggerSuggest'), { needsTab: true });
cmd('paramHints', 'Параметры функции', trig('editor.action.triggerParameterHints'), { needsTab: true });
cmd('foldHere', 'Свернуть блок', trig('editor.fold'), { needsTab: true });
cmd('unfoldHere', 'Развернуть блок', trig('editor.unfold'), { needsTab: true });
for (let n = 1; n <= 5; n++) cmd('foldLevel' + n, 'Свернуть уровень ' + n, trig('editor.foldLevel' + n), { needsTab: true });
cmd('indentMore', 'Увеличить отступ', trig('editor.action.indentLines'), { needsTab: true });
cmd('indentLess', 'Уменьшить отступ', trig('editor.action.outdentLines'), { needsTab: true });
cmd('readOnly', 'Только чтение', () => { const t = state.active; t.readOnly = !t.readOnly; editor.updateOptions({ readOnly: t.readOnly }); if (side.ed && side.tab === t) side.ed.updateOptions({ readOnly: t.readOnly }); if (mdLiveOn()) mdLiveReadOnly(); setStatusFlash(t.readOnly ? 'Файл только для чтения' : 'Правка включена', 'info'); renderTabs(); }, { needsTab: true });
cmd('reload', 'Перечитать с диска', async () => {
  const t = state.active;
  if (!t.handle) { toast('Файл ещё не сохранён на диск', 'info', 1800); return; }
  if (isDirty(t) && !(await confirmDialog('Перечитать файл', 'Несохранённые изменения будут потеряны. Продолжить?', { okLabel: 'Перечитать', danger: true }))) return;
  const f = await t.handle.getFile();
  reloadTabFromBytes(t, new Uint8Array(await f.arrayBuffer()), f.lastModified);
  toast('Файл перечитан', 'ok', 1200);
}, { needsTab: true });

/* ---------- Конец строки, кодировка, язык ---------- */
function setTabEol(v) { const t = state.active; if (!t || t.eol === v) return; t.eol = v; t.model.setEOL(v === 'CRLF' ? 1 : 0); t.metaDirty = true; renderTabs(); updateStatus(); }
cmd('eolCrlf', 'Конец строки: Windows (CRLF)', () => setTabEol('CRLF'), { needsTab: true });
cmd('eolLf', 'Конец строки: Unix, macOS (LF)', () => setTabEol('LF'), { needsTab: true });

/* ---------- Закладки и пометки (js/editor/marks.js) ---------- */
cmd('bmToggle', 'Поставить / убрать закладку', () => bmToggle(), { needsTab: true });
cmd('bmNext', 'Следующая закладка', () => bmGo(1), { needsTab: true });
cmd('bmPrev', 'Предыдущая закладка', () => bmGo(-1), { needsTab: true });
cmd('bmClear', 'Убрать все закладки', () => bmSet(state.active, []), { needsTab: true });
cmd('bmCopy', 'Копировать строки с закладками', () => bmCopy(false), { needsTab: true });
cmd('bmCut', 'Вырезать строки с закладками', () => bmCopy(true), { needsTab: true });
cmd('bmDelete', 'Удалить строки с закладками', () => bmDelete(false), { needsTab: true });
cmd('bmKeep', 'Удалить строки без закладок', () => bmDelete(true), { needsTab: true });
cmd('bmFromSel', 'Закладки на строках с этим словом', () => bmFromSelection(), { needsTab: true });
for (let n = 1; n <= MARK_COLORS; n++) cmd('mark' + n, 'Пометить слово цветом ' + n, () => markAll(n), { needsTab: true });
cmd('markClear', 'Убрать цветные пометки', () => markClear(), { needsTab: true });

/* ---------- Макросы (js/editor/macro.js) ---------- */
cmd('macroRec', 'Макрос: запись', () => macroToggle(), { needsTab: true });
cmd('macroPlay', 'Макрос: повторить', () => macroPlay(macro.last), { needsTab: true });
cmd('macroPlayMany', 'Макрос: повторить несколько раз…', () => macroPlayMany(), { needsTab: true });
cmd('macroSave', 'Макрос: сохранить…', () => macroSave());

/* ---------- Второе окно (js/editor/split.js), полный экран ---------- */
cmd('sideOpen', 'Второе окно: этот же файл рядом', () => {
  if (side.tab) { sideClose(); return; }
  if (state.active.viewMode !== 'editor') setViewMode('editor');
  sideOpen(state.active);
}, { needsTab: true });
cmd('sideTurn', 'Второе окно: рядом / снизу', () => { settings.splitDir = settings.splitDir === 'row' ? 'col' : 'row'; saveSettings(); applyViewLayout(); });
cmd('zen', 'Без отвлечений (только текст)', () => {
  const on = !document.body.classList.contains('zen');
  document.body.classList.toggle('zen', on);
  if (on) toast(`Остался только текст. Вернуть меню — ${kbd(keyLabel('zen'))} или Esc`, 'info', 3500);
  if (editor) editor.layout();
});
cmd('fullscreen', 'На весь экран', () => {
  if (document.fullscreenElement) return document.exitFullscreen();
  if (document.documentElement.requestFullscreen) return document.documentElement.requestFullscreen();
  toast('Браузер не поддерживает полный экран', 'info', 1800);
});
cmd('toggleToolbar', 'Панель инструментов', () => { settings.toolbar = !settings.toolbar; saveSettings(); applyLayout(); });
cmd('toggleTypeBar', 'Все инструменты файла на панели', () => { settings.typeBar = !settings.typeBar; saveSettings(); applyLayout(); renderToolbar(); });
cmd('toggleStatusbar', 'Строка состояния', () => { settings.statusbar = !settings.statusbar; saveSettings(); applyLayout(); });
cmd('lineNumbers', 'Номера строк', () => { settings.lineNumbers = !settings.lineNumbers; saveSettings(); applyEditorOptions(); });
cmd('stickyScroll', 'Закреплять заголовок блока', () => { settings.stickyScroll = !settings.stickyScroll; saveSettings(); applyEditorOptions(); });

/* ---------- Вкладки ---------- */
cmd('reopenTab', 'Вернуть закрытую вкладку', async () => {
  const c = state.closed.pop();
  if (!c) { toast('Закрытых вкладок нет', 'info', 1400); return; }
  let t = null;
  if (c.path && state.project && c.projectId === state.project.id) t = await openFileByPath(c.path);
  else if (c.handle) t = await openFileHandle(c.handle);
  else { t = createTab({ name: c.name, text: '', lang: c.lang, untitled: true, encoding: c.encoding, eol: c.eol }); t.model.pushEditOperations([], [{ range: t.model.getFullModelRange(), text: c.text || '' }], () => null); t._wasDirty = true; activateTab(t); }
  if (t && c.line) revealLine(c.line);
});
cmd('pinTab', 'Закрепить вкладку', () => { tabPin(state.active); }, { needsTab: true });
function tabPin(t) {
  t.pinned = !t.pinned;
  state.tabs.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)); // сортировка устойчивая: порядок внутри групп сохраняется
  renderTabs(); saveSessionSoon();
}
cmd('tabMoveLeft', 'Переместить вкладку влево', () => tabMove(-1), { needsTab: true });
cmd('tabMoveRight', 'Переместить вкладку вправо', () => tabMove(1), { needsTab: true });
function tabMove(d) {
  const i = state.tabs.indexOf(state.active), j = i + d;
  if (j < 0 || j >= state.tabs.length || !!state.tabs[j].pinned !== !!state.active.pinned) return;
  [state.tabs[i], state.tabs[j]] = [state.tabs[j], state.tabs[i]];
  renderTabs(); saveSessionSoon();
}
function tabsSort(by) {
  const f = { name: (a, b) => textCmp(a.name, b.name), type: (a, b) => textCmp(a.type, b.type) || textCmp(a.name, b.name) }[by];
  state.tabs.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || f(a, b));
  renderTabs(); saveSessionSoon();
}
cmd('welcome', 'Начальная страница', () => showWelcome());
cmd('replaceInFiles', 'Заменить в файлах проекта…', () => { runCmd('findInFiles'); const r = $('#fifReplace'); if (r) r.focus(); });

/* ---------- Меню правой кнопки в редакторе ---------- */
function editorContextInit() {
  $('#editorHost').addEventListener('contextmenu', e => {
    const t = state.active;
    if (!t || (e.target.closest && e.target.closest('.find-widget'))) return;
    e.preventDefault();
    const sel = editor.getSelection(), has = sel && !sel.isEmpty();
    const spot = editor.getTargetAtClientPoint && editor.getTargetAtClientPoint(e.clientX, e.clientY);
    if (!has && spot && spot.position) { editor.setPosition(spot.position); if (document.body.classList.contains('phone')) mobSelectWord(); } // долгое касание — слово
    showMenu([
      mi('cut', { icon: 'scissors' }), mi('copy', { icon: 'copy' }), mi('paste', { icon: 'clipboard' }), mi('selectAll'), SEP,
      t.type === 'vba' ? mi('vbaCopyVbe', { icon: 'copy' }) : null, t.type === 'vba' ? mi('vbaLinks', { icon: 'network', label: 'Связи процедуры' }) : null,
      mi('formatDoc', { icon: 'wand', label: has ? 'Форматировать' : 'Форматировать документ' }), mi('comment', { icon: 'comment' }), mi('snippets', { icon: 'code' }),
      msub(TYPES[t.type].label, () => typeMenu(t), { badge: TYPES[t.type].badge, badgeColor: TYPES[t.type].color }), SEP,
      msub('Строки', () => [mi('dupLine'), mi('delLine'), mi('sortLines', { icon: 'sort' }), mi('uniqueLines', { icon: 'list-x' }), mi('lnJoin'), mi('lnNoBlank')], { icon: 'list' }),
      msub('Регистр', () => [mi('upper'), mi('lower'), mi('caseProper'), mi('caseSentence'), mi('fixLayout')]),
      msub('Пометить цветом', () => [...Array.from({ length: MARK_COLORS }, (_, i) => mi('mark' + (i + 1), { label: 'Цвет ' + (i + 1), swatch: 'mark-' + (i + 1) })), SEP, mi('markClear')], { icon: 'highlighter' }),
      mi('bmToggle', { icon: 'bookmark' }), SEP,
      mi('goDef'), mi('selectAllOcc'), mi('syntaxInspect', { icon: 'palette' }), SEP,
      mi('aiEdit', { icon: 'sparkles' }), mi('aiExplain', { label: 'ИИ: объяснить код' }), mi('aiFix', { label: 'ИИ: найти ошибки' }),
    ], { x: e.clientX, y: e.clientY, minWidth: 240, title: t.name });
  });
}
