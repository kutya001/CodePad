/* ============================================================
   Привычные вещи Notepad++: действия с файлом, история буфера обмена,
   символы, режим замены, скрытие строк, выделение от — до, слежение
   за файлом, сеансы, печать, поиск выделенного в интернете.
   ============================================================ */

/* ---------- Файл: переименовать, удалить, копия, печать ---------- */
async function nppNode(t) { const i = t.path.lastIndexOf('/'); if (i > 0) await expandPath(t.path.slice(0, i)); return findNodeByPath(t.path); }
cmd('renameFile', 'Переименовать файл…', async () => {
  const t = state.active, inProject = state.project && t.path && t.projectId === state.project.id;
  if (inProject) { const n = await nppNode(t); if (n) await nodeRename(n); return; }
  const name = await promptDialog('Переименовать', 'Новое имя:', t.name, { selectBase: true, validate: validateName, okLabel: 'Переименовать' });
  if (!name || name === t.name) return;
  if (t.handle) {
    if (typeof t.handle.move !== 'function') { toast('Браузер не даёт переименовать этот файл. Используйте «Сохранить как»', 'info', 4000); return; }
    try { await t.handle.move(name); } catch (e) { toast('Не удалось переименовать: ' + e.message + '. Используйте «Сохранить как»', 'warn', 5000); return; }
  }
  t.name = name; if (!t.langFixed) setTabLanguage(t); renderTabs(); renderToolbar(); updateStatus(); updateTitle(); saveSessionSoon();
}, { needsTab: true });
cmd('deleteFile', 'Удалить файл с диска…', async () => {
  const t = state.active;
  if (state.project && t.path && t.projectId === state.project.id) { const n = await nppNode(t); if (n) await nodeDelete(n); return; }
  if (!t.handle || typeof t.handle.remove !== 'function') { toast(t.handle ? 'Браузер не даёт удалить этот файл' : 'Файла на диске нет — просто закройте вкладку', 'info', 3000); return; }
  if (!(await confirmDialog('Удалить файл', `«${t.name}» будет удалён с диска, минуя корзину. Продолжить?`, { okLabel: 'Удалить', danger: true }))) return;
  try { await t.handle.remove(); await closeTab(t, { force: true }); toast('Удалено: ' + t.name, 'ok', 1600); } catch (e) { toast('Не удалось удалить: ' + e.message, 'error'); }
}, { needsTab: true });
cmd('saveCopy', 'Сохранить копию как…', async () => {
  const t = state.active, blob = new Blob([encodeText(t.model.getValue(), t.encoding).bytes]);
  if (await saveGenerated(t.name, blob, pickerTypes(t))) toast('Копия сохранена, открытый файл остался прежним', 'ok', 2200);
}, { needsTab: true });
function closeManyMenu() {
  const t = state.active, i = state.tabs.indexOf(t), free = l => l.filter(x => !x.pinned);
  return [{ label: 'Все, кроме текущей', disabled: state.tabs.length < 2, run: () => closeTabs(free(state.tabs.filter(x => x !== t))) }, { label: 'Слева от текущей', disabled: i < 1, run: () => closeTabs(free(state.tabs.slice(0, i))) },
    { label: 'Справа от текущей', disabled: i === state.tabs.length - 1, run: () => closeTabs(free(state.tabs.slice(i + 1))) }, { label: 'Без изменений', run: () => closeTabs(free(state.tabs.filter(x => !isDirty(x)))) }];
}
cmd('printFile', 'Печать…', async () => {
  const t = state.active; if (t.type === 'md') return runCmd('mdPrint');
  const s = editor.getSelection(), m = t.model, text = s && !s.isEmpty() ? m.getValueInRange(s) : m.getValue(), from = s && !s.isEmpty() ? s.startLineNumber : 1;
  if (text.length > 3e6) { toast('Файл слишком большой для печати — выделите нужную часть', 'info', 3000); return; }
  // цвета — из светлой темы; в тёмной печатаем чёрным, чтобы было видно на бумаге
  const html = settings.theme === 'dark' ? escHtml(text).split(/\r\n|\r|\n/) : (await monaco.editor.colorize(text, t.lang, { tabSize: m.getOptions().tabSize })).split('<br/>');
  const css = settings.theme === 'dark' ? '' : $$('style.monaco-colors').map(x => x.textContent).join('\n');
  const f = el('iframe', { style: { position: 'fixed', width: '0', height: '0', border: '0' }, 'aria-hidden': 'true' }); document.body.append(f);
  const d = f.contentDocument, st = d.createElement('style'); d.title = t.name;
  st.textContent = css + `\nbody{margin:0;background:#fff;color:#000;font:9.5pt/1.4 Consolas,'Courier New',monospace}h1{font:600 10pt sans-serif;margin:0 0 8pt}div{white-space:pre-wrap;overflow-wrap:anywhere;padding-left:4em;text-indent:-4em}div::before{content:attr(data-n);display:inline-block;width:3em;margin-right:1em;text-align:right;color:#888;text-indent:0}`;
  d.head.append(st); const h = d.createElement('h1'); h.textContent = t.path || t.name; d.body.append(h);
  html.forEach((l, i) => { const r = d.createElement('div'); r.dataset.n = from + i; r.innerHTML = l || ' '; d.body.append(r); }); // разметку строит Monaco, текст в ней экранирован
  f.contentWindow.addEventListener('afterprint', () => setTimeout(() => f.remove(), 500)); f.contentWindow.focus(); f.contentWindow.print();
}, { needsTab: true });

/* ---------- История буфера обмена (только до закрытия вкладки) ---------- */
const clips = [];
function clipsAdd(s) { if (!s || !s.trim() || s.length > 200000) return; const i = clips.indexOf(s); if (i >= 0) clips.splice(i, 1); clips.unshift(s); clips.length = Math.min(clips.length, 30); }
function clipsInit() {
  const grab = () => {
    const a = document.activeElement; if (a && a.type === 'password') return;
    if (a && a.closest && a.closest('.monaco-editor') && editor && editor.hasTextFocus()) { const m = editor.getModel(); if (m) clipsAdd(editor.getSelections().map(s => s.isEmpty() ? m.getLineContent(s.startLineNumber) + '\n' : m.getValueInRange(s)).join('\n')); return; }
    if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) { if (!(a.id && /key|token/i.test(a.id))) clipsAdd(a.value.slice(a.selectionStart || 0, a.selectionEnd || 0)); return; }
    clipsAdd(String(getSelection() || ''));
  };
  document.addEventListener('copy', grab, true); document.addEventListener('cut', grab, true);
}
cmd('clipHistory', 'Вставить из истории буфера…', () => {
  if (!clips.length) { toast('Пока пусто: здесь появится всё, что вы скопируете', 'info', 2500); return; }
  paletteOpen({
    placeholder: 'Найти в скопированном', hint: '↑↓ — выбор · Enter — вставить · Esc — закрыть', empty: 'Не найдено',
    find: q => clips.filter(s => !q || s.toLowerCase().includes(q)), row: s => [el('span', { class: 'palette-name clip', text: s.trim().replace(/\s+/g, ' ').slice(0, 160) }), el('span', { class: 'flex1' }), el('span', { class: 'palette-tag', text: s.includes('\n') ? s.split('\n').length + ' стр.' : '' })],
    choose: s => textInsert(s),
  });
}, { needsTab: true });

/* ---------- Символы ---------- */
const CHAR_SETS = [['Кыргызские', 'ң ө ү Ң Ө Ү'], ['Кавычки, тире, пробелы', '« » „ “ ” ‘ ’ — – - … · • \u00A0 \u202F \u200B'], ['Знаки', '№ § ° ± × ÷ ≈ ≠ ≤ ≥ ∞ √ ∑ ∆ µ ‰ © ® ™ ¶ †'], ['Валюты', '⃀ ₽ $ € £ ¥ ₸ ¢'], ['Стрелки', '← → ↑ ↓ ↔ ↕ ⇐ ⇒ ⇔ ↵ ⟶'], ['Отметки', '✓ ✔ ✗ ✘ ☐ ☑ ★ ☆ ● ○ ■ □ ▲ ▼ ◆ ◇'], ['Степени и дроби', '¹ ² ³ ⁴ ⁿ ₁ ₂ ₃ ½ ¼ ¾ ⅓ ⅔'], ['Рамки', '─ │ ┌ ┐ └ ┘ ├ ┤ ┬ ┴ ┼ ═ ║ ╔ ╗ ╚ ╝'], ['Греческие', 'α β γ δ ε λ π σ φ ω Σ Ω']];
const CHAR_NAMES = { '\u00A0': 'неразрывный пробел', '\u202F': 'узкий неразрывный', '\u200B': 'нулевой ширины' };
cmd('charMap', 'Вставить символ…', () => {
  const box = el('div', { class: 'chars' });
  for (const [name, list] of CHAR_SETS) box.append(el('h4', { text: name }), el('div', { class: 'chars-row' }, ...list.split(' ').filter(Boolean).map(c => el('button', { class: 'char-btn' + (CHAR_NAMES[c] ? ' wide' : ''), type: 'button', text: CHAR_NAMES[c] || c, title: `${CHAR_NAMES[c] || c} · U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`, onclick: () => { textInsert(c); setStatusFlash('Вставлено: ' + (CHAR_NAMES[c] || c), 'ok'); } }))));
  openModal({ title: 'Вставить символ', width: 560, body: box, autofocus: false, buttons: [{ label: 'Готово', primary: true, value: null }] });
}, { needsTab: true });

/* ---------- Режим замены (Insert) ---------- */
const over = { on: false };
function overSet(on) {
  over.on = on; if (editor) editor.updateOptions({ cursorStyle: on ? 'block' : 'line', autoClosingBrackets: on ? 'never' : 'languageDefined', autoClosingQuotes: on ? 'never' : 'languageDefined', autoSurround: on ? 'never' : 'languageDefined' });
  const b = $('#sbIns'); if (b) { b.textContent = on ? 'ЗАМ' : 'ВСТ'; b.classList.toggle('accent', on); }
}
function overInit() {
  // перед вводом выделяем следующий символ — буква встаёт на его место, отмена (Ctrl+Z) одна
  editor.onKeyDown(e => {
    const k = e.browserEvent; if (!over.on || k.ctrlKey || k.metaKey || k.altKey || k.isComposing || [...k.key].length !== 1) return;
    const m = editor.getModel(), sel = editor.getSelections(); if (!m || editor.getOption(monaco.editor.EditorOption.readOnly) || !sel.every(s => s.isEmpty())) return;
    editor.setSelections(sel.map(s => { const l = s.startLineNumber, c = s.startColumn, n = Math.min(c + (m.getLineContent(l).codePointAt(c - 1) > 0xffff ? 2 : 1), m.getLineMaxColumn(l)); return new monaco.Selection(l, c, l, n); }));
  });
}
cmd('overtype', 'Режим замены (Insert)', () => overSet(!over.on), { needsTab: true });
cmd('columnMode', 'Выделение столбиком', () => { const on = !settingsColumn.on; settingsColumn.on = on; editor.updateOptions({ columnSelection: on }); toast(on ? 'Теперь мышь и Shift+стрелки выделяют столбиком. Выключить — той же командой. Разово: Alt+Shift и мышь' : 'Обычное выделение', 'info', on ? 4500 : 1500); }, { needsTab: true });
const settingsColumn = { on: false };

/* ---------- Выделить от — до ---------- */
let nppMark = null;
cmd('selectFromTo', 'Выделить от — до: начало / конец', () => {
  const p = editor.getPosition(), m = editor.getModel();
  if (!nppMark || nppMark.m !== m) { nppMark = { m, p }; setStatusFlash('Начало отмечено. Перейдите к концу и повторите команду', 'ok'); return; }
  const a = m.validatePosition(nppMark.p); nppMark = null; editor.setSelection(new monaco.Selection(a.lineNumber, a.column, p.lineNumber, p.column)); editor.focus();
}, { needsTab: true });

/* ---------- Скрытые строки ---------- */
function hideApply() {
  if (!editor.setHiddenAreas) return;
  const t = state.active; editor.setHiddenAreas(t && editor.getModel() === t.model ? (t.hidden || []).map(id => t.model.getDecorationRange(id)).filter(Boolean) : [], 'codepad-hide');
}
cmd('hideLines', 'Скрыть выделенные строки', () => {
  const t = state.active, m = t.model, l = editor.getSelections().map(s => new monaco.Range(s.startLineNumber, 1, s.endColumn === 1 && s.endLineNumber > s.startLineNumber ? s.endLineNumber - 1 : s.endLineNumber, 1));
  if (l.some(r => r.startLineNumber === 1 && r.endLineNumber >= m.getLineCount())) { toast('Нельзя скрыть весь файл', 'info', 1800); return; }
  t.hidden = [...(t.hidden || []), ...m.deltaDecorations([], l.map(r => ({ range: new monaco.Range(r.startLineNumber, 1, r.endLineNumber, m.getLineMaxColumn(r.endLineNumber)), options: { stickiness: 1 } })))];
  const next = Math.min(m.getLineCount(), l[l.length - 1].endLineNumber + 1); editor.setPosition({ lineNumber: next === l[0].endLineNumber ? Math.max(1, l[0].startLineNumber - 1) : next, column: 1 });
  hideApply(); setStatusFlash('Строки скрыты. Вернуть: Вид → Показать скрытые строки', 'ok');
}, { needsTab: true });
cmd('showLines', 'Показать скрытые строки', () => { const t = state.active; if (t.hidden) t.model.deltaDecorations(t.hidden, []); t.hidden = null; hideApply(); }, { needsTab: true });

/* ---------- Правки: к следующей и предыдущей ---------- */
function changeGo(d) {
  const t = state.active, l = [...new Set((t.decoIds || []).map(id => t.model.getDecorationRange(id)).filter(Boolean).map(r => r.startLineNumber))].sort((a, b) => a - b), at = editor.getPosition().lineNumber;
  if (!l.length) { toast('Несохранённых правок нет', 'info', 1500); return; }
  revealLine(d > 0 ? l.find(x => x > at) || l[0] : l.slice().reverse().find(x => x < at) || l[l.length - 1]);
}
cmd('changeNext', 'К следующей правке', () => changeGo(1), { needsTab: true });
cmd('changePrev', 'К предыдущей правке', () => changeGo(-1), { needsTab: true });

/* ---------- Слежение за файлом: журнал дописывается — видно сразу ---------- */
const tail = { tab: null, timer: 0 };
function tailStop(quiet) { const t = tail.tab; clearInterval(tail.timer); tail.tab = null; if (t && state.tabs.includes(t)) { t.readOnly = tail.ro; if (t === state.active) editor.updateOptions({ readOnly: !!t.readOnly }); renderTabs(); if (!quiet) setStatusFlash('Слежение выключено', 'ok'); } }
cmd('tailFile', 'Следить за файлом (журнал)', () => {
  const t = state.active; if (tail.tab === t) { tailStop(); return; } if (tail.tab) tailStop(true);
  if (!t.handle || t.handle.isVirtual) { toast('Следить можно за файлом, открытым с диска', 'info', 2500); return; }
  if (isDirty(t)) { toast('Сначала сохраните или отмените правки', 'info', 2500); return; }
  tail.tab = t; tail.ro = t.readOnly; t.readOnly = true; editor.updateOptions({ readOnly: true }); renderTabs();
  let busy = false;
  tail.timer = setInterval(async () => {
    if (!state.tabs.includes(t)) { tailStop(true); return; } if (busy) return; busy = true;
    try { const f = await t.handle.getFile(); if (f.lastModified !== t.lastModified) { reloadTabFromBytes(t, new Uint8Array(await f.arrayBuffer()), f.lastModified, t.encoding); if (t === state.active) editor.revealLine(t.model.getLineCount()); } } catch { /* файл занят — попробуем в следующий раз */ } finally { busy = false; }
  }, 1500);
  editor.revealLine(t.model.getLineCount()); toast('Слежу за файлом: новое появится внизу само. Выключить — той же командой', 'info', 3500);
}, { needsTab: true });

/* ---------- Сеансы: набор открытых файлов под именем ---------- */
async function sessSave() {
  const all = (await IDB.get('sessions')) || [], name = await promptDialog('Сохранить сеанс', 'Имя набора открытых файлов:', state.project ? state.project.name : 'Рабочий набор', { okLabel: 'Сохранить' }); if (!name) return;
  const pr = state.project, items = state.tabs.filter(t => !t.quiet && !t.tour && !tabIsBlank(t)).map(t => Object.assign({ name: t.name, lang: t.lang }, tabPlace(t), t.path && pr && t.projectId === pr.id ? { path: t.path } : t.handle && !t.handle.isVirtual ? { handle: t.handle } : { text: t.model.getValue(), encoding: t.encoding, eol: t.eol }));
  await IDB.set('sessions', [{ name: name.trim(), at: Date.now(), project: items.some(x => x.path) ? pr.id : null, items }, ...all.filter(s => s.name !== name.trim())].slice(0, 30)); toast('Сеанс сохранён: ' + name.trim(), 'ok', 1800);
}
async function sessOpen(s) {
  if (s.project && (!state.project || state.project.id !== s.project)) { const r = (await getRecent()).find(x => x.id === s.project); if (r) await openRecentProject(r); else toast('Проект этого сеанса не найден — откроются остальные файлы', 'warn', 3500); }
  let last = null, miss = 0;
  for (const x of s.items) {
    let t = null;
    if (x.path) { if (state.project && state.project.id === s.project) try { t = await openFileHandle(await resolveFileHandle(x.path), { path: x.path, activate: false }); } catch { /* файла больше нет */ } }
    else if (x.handle) { if (await ensurePermission(x.handle, 'readwrite').catch(() => false)) t = await openFileHandle(x.handle, { activate: false }); }
    else { t = createTab({ name: x.name, text: '', lang: x.lang, untitled: true, encoding: x.encoding, eol: x.eol }); t.model.pushEditOperations([], [{ range: t.model.getFullModelRange(), text: x.text || '' }], () => null); t._wasDirty = true; }
    if (t) { tabRestorePlace(t, x); last = t; } else miss++;
  }
  if (last) activateTab(last); if (miss) toast(`Не открылось файлов: ${miss}`, 'warn', 3500);
}
cmd('sessions', 'Сеансы…', async () => {
  let closeFn; const list = el('div', { class: 'recent-list' });
  const fill = async () => {
    list.innerHTML = ''; const all = (await IDB.get('sessions')) || [];
    if (!all.length) list.append(el('div', { class: 'cp-empty small', text: 'Сохраните открытые файлы набором, чтобы потом открыть их все сразу.' }));
    for (const s of all) list.append(el('div', { class: 'recent-row', tabindex: '0', role: 'button', onclick: () => { closeFn(); sessOpen(s); }, onkeydown: uiRowKey }, el('span', { class: 'ol-ic', html: icon('app-window') }), el('span', { class: 'recent-name', text: s.name }), el('span', { class: 'recent-kind', text: `${s.items.length} ${plural(s.items.length, 'файл', 'файла', 'файлов')}` }), el('span', { class: 'recent-time', text: fmtDate(s.at) }),
      el('button', { class: 'icon-btn recent-del', type: 'button', title: 'Удалить набор', html: icon('x'), onclick: async e => { e.stopPropagation(); await IDB.set('sessions', all.filter(x => x !== s)); fill(); } })));
  };
  await fill();
  openModal({ title: 'Сеансы', width: 520, body: list, autofocus: false, onOpen: ({ close }) => { closeFn = () => close(null); }, buttons: [{ label: 'Сохранить открытые файлы…', onClick: async () => { await sessSave(); await fill(); return false; } }, { spacer: true }, { label: 'Закрыть', primary: true, value: null }] });
});

/* ---------- Прочее ---------- */
cmd('webSearch', 'Найти выделенное в интернете', () => { const q = markQuery().trim().slice(0, 300); if (q) window.open('https://www.google.com/search?q=' + encodeURIComponent(q), '_blank', 'noopener'); }, { needsTab: true });
const rulerMenu = () => [0, 80, 100, 120, 160].map(n => ({ label: n ? `После ${n} символов` : 'Нет', checked: (settings.ruler || 0) === n, run: () => { settings.ruler = n; saveSettings(); applyEditorOptions(); } }));
function nppInit() {
  clipsInit(); overInit(); recentLoad();
  editor.onDidChangeModel(() => { hideApply(); if (found.on) foundSoon(); }); editor.onDidChangeModelContent(() => { if (found.on) foundSoon(); });
}
