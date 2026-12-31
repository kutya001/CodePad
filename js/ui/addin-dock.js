/* ============================================================
   Надстройка: совмещённый режим «Лента + код». Сверху — лента
   или форма, слева — модули, в центре — обычный редактор, справа —
   свойства выбранного. Окна и меню — ui/addin-tools.js. Правки ленты идут в её XML
   (lang/ribbon.js) через вкладку, поэтому отменяются и видны там же.
   ============================================================ */
const adk = { on: false, view: 'ribbon', rib: '', tab: 0, sel: null, form: '', ctl: '', open: new Set(), proc: '', queue: Promise.resolve(), sidebar: null, drag: null, wired: false, full: false, side: '', q: '', more: false, fold: false, right: null };
const ADK_NAME = {
  label: 'Подпись', title: 'Подпись', size: 'Размер', image: 'Значок', onAction: 'Макрос', onChange: 'Макрос при вводе', getText: 'Текст поля', getPressed: 'Нажата ли', getSelectedItemIndex: 'Что выбрано', getContent: 'Состав меню',
  onLoad: 'При загрузке ленты', loadImage: 'Загрузка картинок', screentip: 'Подсказка', supertip: 'Подробнее', keytip: 'Клавиши Alt', showLabel: 'Показывать подпись', enabled: 'Доступна', visible: 'Видна',
  insertAfterMso: 'После вкладки', sizeString: 'Ширина (образец)', maxLength: 'Знаков, не больше', columns: 'Столбцов', rows: 'Строк', boxStyle: 'Расположение',
  getLabel: 'Подпись из макроса', getVisible: 'Видимость из макроса', getEnabled: 'Доступность из макроса', getImage: 'Значок из макроса', getScreentip: 'Подсказка из макроса', getItemCount: 'Число пунктов', getItemLabel: 'Подпись пункта', getItemImage: 'Значок пункта', getTitle: 'Подпись из макроса',
};
const ADK_YES = ['', 'по умолчанию'], ADK_PICK = {
  size: [['', 'Маленькая'], ['large', 'Большая']], showLabel: [ADK_YES, ['true', 'да'], ['false', 'нет']], enabled: [ADK_YES, ['true', 'да'], ['false', 'нет']], visible: [ADK_YES, ['true', 'да'], ['false', 'нет']],
  boxStyle: [ADK_YES, ['horizontal', 'в строку'], ['vertical', 'в столбец']],
  insertAfterMso: [['', 'в конце'], ['TabHome', 'Главная'], ['TabInsert', 'Вставка'], ['TabPageLayoutExcel', 'Разметка страницы'], ['TabFormulas', 'Формулы'], ['TabData', 'Данные'], ['TabReview', 'Рецензирование'], ['TabView', 'Вид'], ['TabDeveloper', 'Разработчик']],
};
/** Частые значки Office: имя imageMso → [подпись, похожий значок CodePad] */
const ADK_MSO = {
  HappyFace: ['Смайлик', 'sparkles'], FileNew: ['Создать', 'file-plus'], FileOpen: ['Открыть', 'folder-open'], FileSave: ['Сохранить', 'save'], FileSaveAs: ['Сохранить как', 'save-all'], FilePrint: ['Печать', 'printer'], FileClose: ['Закрыть', 'x'],
  Copy: ['Копировать', 'copy'], Paste: ['Вставить', 'clipboard'], Cut: ['Вырезать', 'scissors'], Undo: ['Отменить', 'undo'], Redo: ['Повторить', 'redo'], Delete: ['Удалить', 'trash'], RefreshAll: ['Обновить всё', 'refresh'], Refresh: ['Обновить', 'refresh'],
  FindDialog: ['Найти', 'search'], ReplaceDialog: ['Заменить', 'replace'], Help: ['Справка', 'help'], SortUp: ['По возрастанию', 'sort'], SortDown: ['По убыванию', 'sort'], Filter: ['Фильтр', 'list-x'], AutoSum: ['Сумма', 'plus'], Calculator: ['Калькулятор', 'grid'], CalculateNow: ['Пересчёт', 'zap'],
  ChartInsert: ['Диаграмма', 'layout'], PivotTableInsert: ['Сводная таблица', 'table'], TableInsert: ['Таблица', 'table'], MacroPlay: ['Запустить макрос', 'play'], VisualBasic: ['Visual Basic', 'code'], PropertySheet: ['Свойства', 'settings'],
  ExportExcel: ['Выгрузить в Excel', 'upload'], ImportExcel: ['Загрузить из Excel', 'download'], ExportTextFile: ['Выгрузить текст', 'upload'], ImportTextFile: ['Загрузить текст', 'download'], DatabaseSqlServer: ['SQL Server', 'database'],
  FileSendAsAttachment: ['Отправить', 'send'], HyperlinkInsert: ['Ссылка', 'link'], PictureInsertFromFile: ['Рисунок', 'image'], Lock: ['Замок', 'lock'], SheetProtect: ['Защитить лист', 'shield'], AcceptInvitation: ['Принять', 'check'], DeclineInvitation: ['Отклонить', 'x'],
  MergeCells: ['Объединить ячейки', 'collapse'], FillDown: ['Заполнить вниз', 'arrow-down'], Bold: ['Жирный', 'bold'], Italic: ['Курсив', 'italic'], AddressBook: ['Адресная книга', 'book'],
};
const adkPhone = () => document.body.classList.contains('phone');
const adkKey = p => (p || []).join('.');

/* ---------- Открыть и закрыть ---------- */
async function adkShow({ sel = null, form = '' } = {}) {
  if (!state.project) { toast('Сначала откройте надстройку: Проект → Надстройка Excel → Открыть и разложить', 'info', 4500); return; }
  await adnLoad();
  if (!adn.G.nodes.size && !adn.G.ribbons.length && !adnIs()) { toast('В проекте нет ленты и модулей VBA', 'info', 3500); return; }
  if (adn.el && !adn.el.hidden) adnClose();
  adkBuild();
  const first = !adk.on; adk.on = true; adk.full = false; LS.set('adnDock', true);
  document.body.classList.add('adk-on');
  if (first || adkPhone()) { if (!adkPhone()) adk.sidebar = settings.sidebar; settings.sidebar = false; if (!adkPhone()) { adk.right = settings.rightPanel; settings.rightPanel = false; } applyLayout(); pwaAfterOpen(); }
  if (!adn.G.ribbons.some(r => r.path === adk.rib)) { adk.rib = (adn.G.ribbons.find(r => /14/.test(baseName(r.path))) || adn.G.ribbons[0] || {}).path || ''; adk.sel = null; adk.tab = 0; }
  const forms = adn.G.modules.filter(m => m.kind === 'frm');
  if (form) { adk.view = 'forms'; adk.form = form; } else if (sel) adk.view = 'ribbon'; else if (!adk.rib && forms.length) adk.view = 'forms'; else if (adk.view === 'forms' && !forms.length) adk.view = 'ribbon';
  if (sel) adkSelect(sel, true); else adkRender();
  // в центре сразу код: модуль с обработчиками ленты
  if (!state.active || state.active.projectId !== state.project.id) {
    const e = adn.G.edges.find(x => x.kind === 'ribbon' && x.label === 'onAction') || adn.G.edges.find(x => x.kind === 'ribbon'), n = e ? adn.G.nodes.get(e.to) : adn.G.modules.find(m => m.kind === 'bas') || adn.G.modules[0];
    if (n) await adkCode(n.path, n.line);
  }
  if (editor) editor.layout();
  adkCursor(); adnWatch();
}
function adkHide(forget = true) {
  if (!adk.on) return;
  adk.on = false; if (forget) LS.set('adnDock', false);
  document.body.classList.remove('adk-on');
  for (const s of ['#adnDock', '#splitAdn', '#adnMods', '#adnProps', '#adnPath']) $(s).hidden = true;
  if (adk.sidebar && state.project) settings.sidebar = true; if (adk.right) settings.rightPanel = true; adk.sidebar = adk.right = null;
  applyLayout();
}
function adkBuild() {
  if (!$('#adnDock')) {
    const split = el('div', { class: 'splitter', id: 'splitAdn', title: 'Потяните, чтобы изменить высоту' });
    $('#center').prepend(el('section', { id: 'adnDock', tabindex: '-1', 'aria-label': 'Лента и формы надстройки' }, el('div', { class: 'adk-bar' }), el('div', { class: 'adk-body' }, el('div', { class: 'adk-canvas' }))), split);
    $('#work').before(el('div', { id: 'adnPath', 'aria-label': 'Кто вызывает макрос и что вызывает он' }));
    const props = el('aside', { id: 'adnProps', class: 'adk-props', tabindex: '-1', 'aria-label': 'Свойства' }); props.addEventListener('keydown', adkKeydown);
    if (adkPhone()) $('.adk-body').append(props); else $('#center').after(props);
    $('#center').before(el('aside', { id: 'adnMods', 'aria-label': 'Модули надстройки' }));
    split.addEventListener('pointerdown', e => {
      if (e.button) return; e.preventDefault(); document.body.classList.add('resizing'); split.classList.add('dragging');
      const top = $('#adnDock').getBoundingClientRect().top, mv = ev => { adkHeight(ev.clientY - top); if (editor) editor.layout(); };
      const up = () => { document.body.classList.remove('resizing'); split.classList.remove('dragging'); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); LS.set(adkHKey(), $('#adnDock').offsetHeight); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    });
    $('#adnDock').addEventListener('keydown', adkKeydown);
  }
  for (const s of ['#adnDock', '#splitAdn', '#adnMods', '#adnProps', '#adnPath']) $(s).hidden = false;
  if (adk.wired) return;
  adk.wired = true;
  if (editor.addAction) editor.addAction({ id: 'adn.rename', label: 'Переименовать макрос везде', contextMenuGroupId: '1_modification', precondition: 'editorLangId == vba', run: () => runCmd('addinRename') });
  editor.onDidChangeCursorPosition(() => { if (adk.on) adkCursorSoon(); });
  editor.onDidChangeModel(() => { if (adk.on) adkCursorSoon(); });
  editor.onDidChangeModelContent(() => { if (adnSaves(state.active) && isDirty(state.active)) adnTouch(); if (adk.on && state.active && /^(vba|xml|text)$/.test(state.active.type)) adkRefreshSoon(); });
}
const adkHKey = () => adk.view === 'forms' ? 'adnDockHF' : 'adnDockHR'; // ленте хватает полосы, форме нужно место
function adkHeight(h) { $('#adnDock').style.height = adk.fold ? 'auto' : clamp(Math.round(h || LS.get(adkHKey(), adk.view === 'forms' ? 340 : 222)), 120, Math.max(200, innerHeight * .7)) + 'px'; }
function adkKeydown(e) {
  const inp = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName), k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
  if (inp) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); return; }
  if (ctrl && (e.code === 'KeyZ' || e.code === 'KeyY')) { e.preventDefault(); e.stopPropagation(); adkUndo(e.code === 'KeyY' || e.shiftKey); return; }
  if (adk.view !== 'ribbon' || !adk.sel || !adk.sel.length) return;
  if (k === 'delete') { e.preventDefault(); adkDelete(); }
  else if (k === 'f2') { e.preventDefault(); e.stopPropagation(); adkInline(adk.sel); }
  else if (ctrl && e.code === 'KeyD') { e.preventDefault(); e.stopPropagation(); adkCopy(); }
  else if (e.altKey && (k === 'arrowleft' || k === 'arrowright')) { e.preventDefault(); adkShift(k === 'arrowleft' ? -1 : 1); }
}

/* ---------- Данные ---------- */
const adkR = () => adn.G && adn.G.ribbons.find(r => r.path === adk.rib) || null;
const adkNode = () => { const R = adkR(); return R && R.root && adk.sel ? ribAt(R.root, adk.sel) : null; };
/** Перечитать: модули и лента — из открытых вкладок, а если состав файлов менялся — весь проект */
async function adkRefresh() {
  if (!adk.on || !state.project) return;
  if (adk.full) { adk.full = false; await adnLoad(); } else await adnSoft();
  if (!adk.on) return;
  if (!adkR() && adn.G.ribbons.length) { adk.rib = adn.G.ribbons[0].path; adk.sel = null; }
  adkRender();
}
const adkRefreshSoon = debounce(() => adkRefresh().catch(e => console.error(e)), 500);
/** Файлы проекта изменились (дерево) */
function adkFiles() { if (adk.on) { adk.full = true; adkRefreshSoon(); } }
/** Открыть код, не отбирая фокус у панели */
async function adkCode(path, line, focus = false) {
  let t = findTabByPath(path);
  if (!t) { try { t = await openFileHandle(await resolveFileHandle(path), { path, activate: false }); } catch { toast('Файл не найден: ' + path, 'error'); } }
  if (!t) return null;
  if (state.active !== t) { if (t.path !== adk.rib) t.quiet = false; activateTab(t, { focus }); }
  if (line) { line = clamp(line, 1, t.model.getLineCount()); editor.setPosition({ lineNumber: line, column: t.model.getLineFirstNonWhitespaceColumn(line) || 1 }); editor.revealLineNearTop(line); }
  if (focus) editor.focus();
  return t;
}
/** Правка ленты: fn(текст) → { text, path } или новый текст. Правки идут по очереди и сразу сохраняются */
function adkEdit(fn) {
  const R = adkR(), pr = state.project, path = adk.rib, shape = R && R.root ? ribShape(R.root) : '';
  adk.queue = adk.queue.then(async () => {
    if (state.project !== pr) return;
    const t = findTabByPath(path) || await openFileHandle(await resolveFileHandle(path), { path, activate: false }); if (!t) return;
    const was = t.model.getValue();
    if (ribShape(ribRoot(was)) !== shape) { await adnSoft(); if (!adkNode()) adk.sel = null; adkRender(); return; } // XML тем временем перестроили — место уже не то
    const r = fn(was), next = typeof r === 'string' ? r : r.text;
    if (typeof r !== 'string') adk.sel = r.path;
    if (next !== was) { if (t !== state.active) t.quiet = true; adkReplace(t.model, was, next); adkSaveSoon(t); adnTouch(); }
    await adnSoft(); adkRender();
  }).catch(e => { toast(e.line ? `В XML ленты ошибка, строка ${e.line}: ${e.message}` : e.message, 'warn', 5000); adkRender(); });
  return adk.queue;
}
function adkReplace(m, a, b) {
  if (a.includes('\r\n')) b = b.replace(/\r?\n/g, '\r\n');
  let s = 0, x = a.length, y = b.length;
  while (s < x && s < y && a[s] === b[s]) s++;
  while (x > s && y > s && a[x - 1] === b[y - 1]) { x--; y--; }
  if (s && a[s - 1] === '\r') s--; // не разрезаем перевод строки
  if (x && a[x] === '\n' && a[x - 1] === '\r') { x++; y++; }
  const p = m.getPositionAt(s), q = m.getPositionAt(x);
  m.pushStackElement(); m.pushEditOperations([], [{ range: new monaco.Range(p.lineNumber, p.column, q.lineNumber, q.column), text: b.slice(s, y) }], () => null); m.pushStackElement();
}
const adkSaveSoon = debounce(t => { if (state.tabs.includes(t) && isDirty(t)) saveTab(t, { quiet: true }); }, 700);
async function adkUndo(redo) {
  const t = findTabByPath(adk.rib); if (!t) return;
  if (redo) await t.model.redo(); else await t.model.undo();
  adkSaveSoon(t); await adnSoft(); if (!adkNode()) adk.sel = null; adkRender();
}

/* ---------- Действия с лентой ---------- */
/** Выбрать элемент; go — показать код его макроса */
function adkSelect(path, go = false) {
  adk.sel = path; adk.side = '';
  const R = adkR(), tabs = adkTabs(R); if (path && path.length) { const i = tabs.findIndex(t => adkKey(path).startsWith(adkKey(t.path) + '.') || adkKey(path) === adkKey(t.path)); if (i >= 0) adk.tab = i; }
  adkRender();
  const n = adkNode(), g = n && n.nodeId && adn.G.nodes.get(n.nodeId), c = g && (g.callbacks.find(x => x.to && /^on/.test(x.attr)) || g.callbacks.find(x => x.to));
  if (go && c) { const m = adn.G.nodes.get(c.to); return adkCode(m.path, m.line); }
}
function adkAdd(kind, xml = null) {
  const R = adkR(); if (!R || !R.root) return;
  let sel = adk.sel; if (!sel && adkTabs(R)[adk.tab]) sel = adkTabs(R)[adk.tab].path;
  let at = ribPlace(R.root, sel, kind);
  if (at && !adk.sel && sel && !/^(tab|group)$/.test(kind)) { const t = ribAt(R.root, sel); if (t.local === 'tab' && t.children.length) { const i = t.children.length - 1; at = { parent: [...sel, i], index: t.children[i].children.length }; } }
  if (!at) { toast(kind === 'tab' ? 'В этом файле нет раздела вкладок' : 'Сначала добавьте группу', 'info'); return; }
  return adkEdit(t => { const r = ribAdd(t, at.parent, at.index, kind); return xml ? { text: ribSet(r.text, r.path, xml), path: r.path } : r; }).then(() => { if (xml) { adkSelect(adk.sel); return; } adkSelect(adk.sel); const f = $('.adk-props [data-k=label]'); if (f && !adkPhone()) { f.focus(); f.select(); } });
}
function adkAddMenu(e) {
  const item = (k, icon) => ({ label: RIB_KIND[k], icon, run: () => adkAdd(k) }), n = adkNode();
  const r = e.currentTarget.getBoundingClientRect();
  showMenu([{ label: 'Кнопка…', icon: 'play', run: () => adkNewButton() }, item('toggleButton', 'check-square'), item('checkBox', 'check-square'), item('menu', 'menu'), SEP, item('editBox', 'cursor'), item('dropDown', 'list'), item('comboBox', 'list'), item('labelControl', 'note'),
    n && /^(dropDown|comboBox|gallery|item)$/.test(n.local) ? { label: 'Пункт списка', icon: 'plus', run: () => adkAdd('item') } : null, SEP, item('separator', 'minus'), item('group', 'layout'), item('tab', 'app-window')].filter(Boolean), { x: r.left, y: r.bottom + 4, title: 'Добавить на ленту' });
}
function adkDelete() {
  const n = adkNode(); if (!n || !adk.sel.length) return;
  const p = adk.sel;
  adkEdit(t => ({ text: ribRemove(t, p), path: p.length > 3 ? p.slice(0, -1) : null })).then(() => toast(`Удалено: ${adnDyn(n)}. Вернуть — ${kbd('Ctrl+Z')} на панели`, 'info', 3000));
}
const adkCopy = () => { const p = adk.sel; if (p && p.length) adkEdit(t => ribCopy(t, p)); };
function adkShift(d) {
  const R = adkR(), p = adk.sel; if (!R || !p || !p.length) return;
  const up = p.slice(0, -1), i = p[p.length - 1], n = ribAt(R.root, up).children.length, j = i + d;
  if (j >= 0 && j < n) { adkEdit(t => ribMove(t, p, up, d < 0 ? j : j + 1)); return; }
  // край группы — переходим в соседнюю
  const g = up.slice(0, -1), gi = up[up.length - 1] + d, G = up.length && ribAt(R.root, g).children[gi], me = ribAt(R.root, p);
  if (G && ribCan(G.local, me.local)) adkEdit(t => ribMove(t, p, [...g, gi], d < 0 ? G.children.length : 0));
}

/* ---------- Макросы ---------- */
/** Имя нового обработчика по id элемента */
const adkMacroName = (n, attr) => ((n.attrs.id || n.attrs.idMso || n.local).replace(/[^\w\u0400-\u04FF]/g, '_').replace(/^(?=[\d_])/, 'c') + '_' + (attr === 'onAction' ? 'Click' : attr)).slice(0, 80);
/** Дописать код в конец модуля: вкладка остаётся несохранённой, чтобы его можно было отменить */
async function adkMakeMacro(n, attr) {
  const name = n.attrs[attr] || adkMacroName(n, attr), p = adk.sel;
  if (!n.attrs[attr]) await adkEdit(t => ribSet(t, p, { [attr]: name }));
  await adnStubs([{ stub: { name: vlMacroName(name) ? vlMacroName(name).name : name, args: ribbonArgs(n, attr), label: n.attrs.label || n.attrs.id || '' } }]);
  await adkRefresh();
}
/** Макрос вызывают ещё и из кода: новые параметры сломают те вызовы */
function adkCalled(id) {
  if (!(adn.G.inc.get(id) || []).some(e => e.kind === 'call' || e.kind === 'string')) return false;
  toast(`«${adn.G.nodes.get(id).name}» вызывают и из кода: сделайте для кнопки отдельный макрос`, 'warn', 6000); return true;
}
async function adkFixParams(to, args) {
  if (adkCalled(to)) return;
  const m = adn.G.nodes.get(to), t = await adkCode(m.path, m.line); if (!t) return;
  const was = t.model.getValue(); adkReplace(t.model, was, vbaAddParams(was, m.line, args)); await adkRefresh();
}
const adkMacros = () => { const out = []; for (const M of adn.G.modules) if (M.kind === 'bas') for (const p of M.procs.values()) if (/^Sub$/i.test(p.kind) && !/private/i.test(p.scope)) out.push(p); return out; };

/* ---------- Отрисовка ---------- */
function adkRender() {
  if (!adk.on) return;
  const a = document.activeElement, key = a && a.closest && a.closest('.adk-props') && a.dataset.k, at = key && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null, typed = key ? a.value : '';
  const dockFocus = a && a.closest && a.closest('.adk-canvas'), box = $('.adk-canvas'), sl = box.scrollLeft, st = box.scrollTop, ps = $('.adk-props').scrollTop;
  adkBar(); box.innerHTML = '';
  const props = $('.adk-props'); props.innerHTML = '';
  if (adk.view === 'forms') adkForms(box, props); else adkRibbon(box, props);
  if (adk.side === 'check') { props.innerHTML = ''; props.hidden = false; adkCheck(props); }
  $('.adk-body').classList.toggle('fold', adk.fold); adkHeight();
  box.scrollLeft = sl; box.scrollTop = st; props.scrollTop = ps;
  const f = key && $(`[data-k="${key}"]`, props);
  if (f) { f.focus({ preventScroll: true }); if (f.value !== typed && f.tagName === 'INPUT') f.value = typed; if (at && f.setSelectionRange && /^(text|search)$/.test(f.type || '')) f.setSelectionRange(at[0], at[1]); }
  else if (dockFocus) $('#adnDock').focus({ preventScroll: true });
  adkMods(); adkMark();
}
const adkBtn = (ic, title, onclick, o = {}) => el('button', { class: 'icon-btn' + (o.cls || ''), type: 'button', title, 'aria-label': title, disabled: o.off || null, html: icon(ic), onclick });
function adkBar() {
  const bar = $('.adk-bar'), G = adn.G, bad = G.problems.filter(p => p.level !== 'info').length, forms = G.modules.some(m => m.kind === 'frm'); bar.innerHTML = '';
  const seg = el('div', { class: 'segment', role: 'tablist' });
  for (const [id, ic, t] of [['ribbon', 'layout', 'Лента'], forms ? ['forms', 'app-window', 'Формы'] : null].filter(Boolean)) seg.append(el('button', { class: 'seg-btn' + (adk.view === id ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': adk.view === id ? 'true' : 'false', html: icon(ic) + `<span>${t}</span>`, onclick: () => { adk.view = id; adk.side = ''; adk.fold = false; adkRender(); if (editor) editor.layout(); } }));
  bar.append(seg);
  if (adk.view === 'ribbon' && adkR()) {
    if (G.ribbons.length > 1) { const s = el('select', { class: 'cp-input adk-file', title: 'Файл ленты: customUI14.xml — Excel 2010 и новее, customUI.xml — Excel 2007', onchange: e => { adk.rib = e.target.value; adk.sel = null; adk.tab = 0; adkRender(); } }); for (const r of G.ribbons) s.append(el('option', { value: r.path, text: baseName(r.path), selected: r.path === adk.rib || null })); bar.append(s); }
    bar.append(el('button', { class: 'btn btn-sm btn-primary', type: 'button', id: 'adkAdd', html: icon('plus') + '<span>Добавить</span>', onclick: adkAddMenu }),
      adkBtn('undo', 'Отменить правку ленты', () => adkUndo(false)), adkBtn('redo', 'Повторить правку ленты', () => adkUndo(true), { cls: ' adk-wide' }));
  }
  bar.append(...[el('div', { class: 'flex1' }), adkPhone() ? adkBtn('list', 'Модули', adkModsMenu) : null,
    bad ? el('button', { class: 'btn btn-sm adk-bad' + (adk.side === 'check' ? ' on' : ''), type: 'button', title: 'Ошибки надстройки и как их исправить', html: icon('alert') + `<span>${bad}</span>`, onclick: () => { adk.side = adk.side === 'check' ? '' : 'check'; adkRender(); } }) : null,
    el('span', { id: 'adkState' }), adkPhone() ? null : adkBtn(adk.fold ? 'chevron-down' : 'chevron-up', adk.fold ? 'Развернуть панель' : 'Свернуть панель: больше места коду', () => { adk.fold = !adk.fold; adkRender(); if (editor) editor.layout(); }),
    adkBtn('more', 'Ещё', adkMoreMenu), adkBtn('x', 'Закрыть редактор надстройки', () => adkHide())].filter(Boolean));
  adkStatus();
}
/** Вкладки ленты и прочие разделы с кнопками: [{ path, node, name }] */
function adkTabs(R) {
  const out = []; if (!R || !R.root) return out;
  ribWalk(R.root, (n, path) => {
    const name = { tab: adnDyn(n), contextMenu: 'Правая кнопка: ' + (n.attrs.idMso || ''), backstage: 'Меню «Файл»', commands: 'Команды Office', qat: 'Быстрый доступ', officeMenu: 'Меню Office' }[n.local];
    if (name && !out.some(t => adkKey(path).startsWith(adkKey(t.path) + '.'))) out.push({ path, node: n, name });
  });
  return out;
}
function adkRibbon(box, props) {
  const R = adkR();
  if (!R) { box.append(el('div', { class: 'adn-empty' }, el('div', { html: icon('layout') }), el('b', { text: 'Ленты пока нет' }), el('span', { text: 'Создайте вкладку с кнопками — макросы к ним добавятся здесь же.' }), el('button', { class: 'btn btn-primary', type: 'button', text: 'Создать ленту', onclick: () => runCmd('addinRibbon') }))); props.hidden = true; return; }
  if (R.error) { box.append(adnProblem({ level: 'error', message: 'Ленту не показать, пока в XML ошибка: ' + R.error.message, path: R.path, line: R.error.line })); props.hidden = true; return; }
  const tabs = adkTabs(R); adk.tab = clamp(adk.tab, 0, Math.max(0, tabs.length - 1));
  if (adk.sel && !adkNode()) adk.sel = null;
  const row = el('div', { class: 'adk-tabs' });
  tabs.forEach((t, i) => row.append(el('button', { class: 'adk-tab' + (i === adk.tab ? ' on' : '') + (adkKey(t.path) === adkKey(adk.sel || [-1]) ? ' sel' : ''), type: 'button', text: t.name, onclick: () => { adk.tab = i; adkSelect(t.path); }, ondblclick: () => adkInline(t.path), oncontextmenu: e => { e.preventDefault(); adk.tab = i; adkSelect(t.path); adkCtlMenu(t.path, e.clientX, e.clientY); } })));
  row.append(adkBtn('plus', 'Новая вкладка', () => adkAdd('tab')), el('div', { class: 'flex1' }), el('button', { class: 'adk-root' + (adk.sel && !adk.sel.length ? ' sel' : ''), type: 'button', title: 'Общие обработчики ленты', html: icon('settings'), onclick: () => adkSelect([], true) }));
  box.append(row);
  const cur = tabs[adk.tab];
  if (cur) {
    const groups = el('div', { class: 'adn-groups' });
    if (cur.node.local === 'tab') cur.node.children.forEach((g, i) => groups.append(adkGroup(g, [...cur.path, i])));
    else groups.append(adkGroup(cur.node, cur.path));
    if (cur.node.local === 'tab') groups.append(el('button', { class: 'adk-newgrp', type: 'button', title: 'Новая группа', html: icon('plus') + '<span>Группа</span>', onclick: () => { adk.sel = cur.path; adkAdd('group'); } }));
    box.append(el('div', { class: 'adn-tab' }, groups));
  }
  adkProps(props, R);
}
function adkGroup(g, path) {
  const ctls = el('div', { class: 'adn-ctls' }), plain = /^(tab|group|contextMenu)$/.test(g.local);
  const put = (c, p, sub) => ctls.append(adkCtl(c, p, sub));
  const near = p => { const s = adk.sel ? adkKey(adk.sel) : '-'; return s === adkKey(p) || s.startsWith(adkKey(p) + '.'); };
  (function walk(n, p, sub) {
    n.children.forEach((c, i) => {
      const q = [...p, i];
      if (c.local === 'separator') { ctls.append(el('button', { class: 'adn-sep' + (near(q) ? ' sel' : ''), type: 'button', title: 'Разделитель', onclick: () => adkSelect(q) })); return; }
      if (!plain && !c.nodeId) { walk(c, q, sub); return; } // «Файл», команды: показываем только подключённое
      if (c.local === 'item') { if (near(p)) put(c, q, true); return; }
      if (c.local === 'dialogBoxLauncher') { walk(c, q, sub); return; }
      if (c.local === 'box' || c.local === 'buttonGroup' || c.local === 'splitButton') { walk(c, q, sub); return; }
      put(c, q, sub);
      if (c.children.length) walk(c, q, true);
    });
  })(g, path, false);
  const name = el('button', { class: 'adn-group-name', type: 'button', draggable: g.local === 'group' ? 'true' : null, text: g.local === 'group' ? adnDyn(g) : '', onclick: () => adkSelect(path), ondblclick: () => adkInline(path), oncontextmenu: e => { e.preventDefault(); adkSelect(path); adkCtlMenu(path, e.clientX, e.clientY); } });
  const box = el('div', { class: 'adn-group' + (adkKey(adk.sel || [-1]) === adkKey(path) ? ' sel' : '') }, el('div', { class: 'adk-grow' }, ctls, ribCan(g.local, 'button') ? adkBtn('plus', 'Добавить кнопку в группу', () => { adk.sel = path; adkNewButton(); }, { cls: ' adk-plus' }) : null), name);
  if (g.local === 'group') adkDrag(name, path);
  adkDrop(box, path, g);
  return box;
}
function adkCtl(c, path, sub) {
  const a = c.attrs, n = c.nodeId && adn.G.nodes.get(c.nodeId), bad = n && n.callbacks.some(x => !x.to), act = n && (n.callbacks.find(x => /^on/.test(x.attr)) || n.callbacks[0]);
  const pic = el('span', { class: 'adn-pic', html: a.imageMso || !/^(editBox|comboBox|dropDown|labelControl|item|checkBox)$/.test(c.local) ? icon(a.imageMso && Object.hasOwn(ADK_MSO, a.imageMso) ? ADK_MSO[a.imageMso][1] : { toggleButton: 'check-square', menu: 'menu', dynamicMenu: 'menu', gallery: 'grid', control: 'app-window' }[c.local] || 'play') : c.local === 'checkBox' ? icon('check-square') : '' });
  if (a.image) adnRibImage(pic, a.image);
  const b = el('button', { class: 'adn-ctl' + (a.size === 'large' ? ' big' : '') + (bad ? ' bad' : '') + (sub ? ' sub' : '') + (adkKey(path) === adkKey(adk.sel || [-1]) ? ' sel' : '') + ' t-' + c.local, type: 'button', draggable: 'true', dataset: { p: adkKey(path) },
    title: [adnDyn(c), RIB_KIND[c.local] || c.local, ...(n ? n.callbacks.map(x => `${x.attr} → ${x.macro}${x.to ? '' : ' — нет такого макроса'}`) : ['макрос не назначен'])].join('\n') },
    pic, el('span', { class: 'adn-ctl-nm', text: adnDyn(c) }), act ? el('span', { class: 'adn-ctl-mac', text: (bad ? '⚠ ' : '') + act.macro }) : null);
  b.addEventListener('click', () => adkSelect(path, true));
  b.addEventListener('dblclick', e => { e.preventDefault(); adkInline(path); });
  b.addEventListener('contextmenu', e => { e.preventDefault(); adkSelect(path); adkCtlMenu(path, e.clientX, e.clientY); });
  adkDrag(b, path); adkDrop(b, path, c);
  return b;
}
/* перенос мышью */
function adkDrag(node, path) {
  node.addEventListener('dragstart', e => { adk.drag = path; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'ribbon'); e.stopPropagation(); });
  node.addEventListener('dragend', () => { adk.drag = null; $$('.adk-before, .adk-after, .adk-into', $('#adnDock')).forEach(x => x.classList.remove('adk-before', 'adk-after', 'adk-into')); });
}
function adkDrop(node, path, target) {
  const R = adkR(), plan = e => {
    if (!adk.drag || adkKey(path) === adkKey(adk.drag) || adkKey(path).startsWith(adkKey(adk.drag) + '.')) return null;
    const src = ribAt(R.root, adk.drag), r = node.getBoundingClientRect(), up = path.slice(0, -1), par = ribAt(R.root, up);
    if (par && ribCan(par.local, src.local)) { const vert = target.local !== 'group' && target.attrs.size !== 'large', after = vert ? e.clientY > r.top + r.height / 2 : e.clientX > r.left + r.width / 2; return { to: up, index: path[path.length - 1] + (after ? 1 : 0), cls: after ? 'adk-after' : 'adk-before' }; }
    return ribCan(target.local, src.local) ? { to: path, index: target.children.length, cls: 'adk-into' } : null;
  };
  node.addEventListener('dragover', e => { const p = plan(e); if (!p) return; e.preventDefault(); e.stopPropagation(); $$('.adk-before, .adk-after, .adk-into', $('#adnDock')).forEach(x => x.classList.remove('adk-before', 'adk-after', 'adk-into')); node.classList.add(p.cls, 'adk-mark'); });
  node.addEventListener('drop', e => { const p = plan(e), from = adk.drag; if (!p) return; e.preventDefault(); e.stopPropagation(); adk.drag = null; adkEdit(t => ribMove(t, from, p.to, p.index)); });
}

/* ---------- Свойства элемента ленты ---------- */
function adkProps(props, R) {
  const n = adkNode(); props.hidden = false;
  if (!n) { props.append(el('div', { class: 'adk-tip' }, el('b', { text: 'Выберите кнопку' }), el('span', { text: adkPhone() ? 'Нажмите кнопку — появятся её свойства и код макроса. Долгое нажатие — все действия.' : 'Один щелчок — свойства и код макроса, двойной — новая подпись, правая кнопка — все действия. Кнопки можно перетаскивать.' }), el('button', { class: 'btn', type: 'button', html: icon('plus') + '<span>Новая кнопка</span>', onclick: () => adkNewButton() }))); return; }
  const sel = adk.sel, root = !sel.length, keys = Object.hasOwn(RIB_PROPS, n.local) ? RIB_PROPS[n.local] : ['label', 'onAction'], up = root ? null : ribAt(R.root, sel.slice(0, -1));
  props.append(el('div', { class: 'adk-ph' }, el('b', { text: root ? 'Вся лента' : Object.hasOwn(RIB_KIND, n.local) ? RIB_KIND[n.local] : n.local }), el('code', { text: n.attrs.id || n.attrs.idMso || '' }), el('div', { class: 'flex1' }),
    root ? null : adkBtn('arrow-left', 'Левее (Alt+←)', () => adkShift(-1)), root ? null : adkBtn('arrow-right', 'Правее (Alt+→)', () => adkShift(1)), root ? null : adkBtn('copy', 'Дублировать (Ctrl+D)', adkCopy), root ? null : adkBtn('trash', 'Удалить (Del)', adkDelete)));
  const extra = Object.keys(n.attrs).filter(k => isRibCallback(k) && !keys.includes(k)), more = ribMore(n.local).filter(k => !(k in n.attrs));
  const rest = el('details', { class: 'adk-more', open: adk.more || null }, el('summary', { text: 'Ещё свойства' })); rest.addEventListener('toggle', () => { if (rest.isConnected) adk.more = rest.open; });
  const first = k => /^(label|title|image|size|screentip|insertAfterMso|sizeString|boxStyle)$/.test(k) || k in n.attrs || /^on/.test(k);
  for (const k of [...keys, ...extra]) {
    if (k === 'size' && up && ribNoSize(up.local)) continue;
    const g = 'get' + k[0].toUpperCase() + k.slice(1); if (!isRibCallback(k) && k !== 'image' && g in n.attrs) continue; // значение даёт макрос
    (first(k) ? props : rest).append(isRibCallback(k) ? adkMacroField(n, k, sel) : k === 'image' ? adkImageField(n, sel) : adkField(n, k, sel));
  }
  if (more.length) {
    const s = el('select', { class: 'cp-input', 'aria-label': 'Добавить обработчик', onchange: () => { if (s.value) adkMakeMacro(n, s.value); } }, el('option', { value: '', text: '+ Значение из макроса…' }));
    for (const k of more) s.append(el('option', { value: k, text: `${ADK_NAME[k] || k} (${k})` }));
    rest.append(el('div', { class: 'adk-f' }, el('span'), s));
  }
  if (rest.children.length > 1) props.append(rest);
}
function adkField(n, k, sel) {
  const v = n.attrs[k] || '', set = x => adkEdit(t => ribSet(t, sel, { [k]: x === '' ? null : x })); let f;
  if (ADK_PICK[k]) {
    f = el('select', { class: 'cp-input', dataset: { k }, onchange: () => set(f.value) });
    for (const [x, t] of v && !ADK_PICK[k].some(o => o[0] === v) ? [...ADK_PICK[k], [v, v]] : ADK_PICK[k]) f.append(el('option', { value: x, text: t, selected: x === v || null }));
  } else {
    f = el('input', { class: 'cp-input', type: 'text', spellcheck: 'false', autocomplete: 'off', dataset: { k } }); f.value = v;
    const soon = debounce(() => set(f.value), 350);
    f.addEventListener('input', soon); f.addEventListener('change', () => { soon.cancel(); if (f.value !== ((adkNode() || n).attrs[k] || '')) set(f.value); });
  }
  return el('label', { class: 'adk-f' }, el('span', { text: ADK_NAME[k] || k }), f);
}
function adkMacroField(n, k, sel) {
  const v = n.attrs[k] || '', g = n.nodeId && adn.G.nodes.get(n.nodeId), cb = g && g.callbacks.find(c => c.attr === k), f = el('input', { class: 'cp-input adk-mac', type: 'text', list: 'adkMacros', spellcheck: 'false', autocomplete: 'off', placeholder: 'имя макроса', dataset: { k } });
  f.value = v;
  f.addEventListener('change', () => { if (f.value.trim() !== v) adkEdit(t => ribSet(t, sel, { [k]: f.value.trim() || null })).then(() => adkSelect(sel, true)); });
  if (!$('#adkMacros', $('.adk-props'))) { const l = el('datalist', { id: 'adkMacros' }); for (const p of adkMacros()) l.append(el('option', { value: p.name, label: p.module })); $('.adk-props').append(l); }
  const row = el('div', { class: 'adk-f' }, el('span', { text: ADK_NAME[k] || k, title: k }), el('div', { class: 'adk-in' }, f,
    cb && cb.to ? adkBtn('code', 'Открыть код', () => { const m = adn.G.nodes.get(cb.to); adkCode(m.path, m.line, true); }) : el('button', { class: 'btn btn-sm' + (v || /^on/.test(k) ? ' btn-primary' : ''), type: 'button', text: 'Создать', title: `Создать макрос с нужными параметрами${v ? '' : ': ' + adkMacroName(n, k)}`, onclick: () => adkMakeMacro(n, k) })));
  if (cb && cb.to) {
    const m = adn.G.nodes.get(cb.to), want = ribbonArgs(n, k), need = m.params.filter(p => !/^(Optional|ParamArray)\b/i.test(p)).length, few = m.params.length < want.length && !m.params.some(p => /^ParamArray\b/i.test(p));
    if (few || need > want.length + (n.local === 'command' ? 1 : 0)) row.append(el('div', { class: 'adk-warn' }, el('span', { text: `Нужны параметры: ${want.join(', ')}` }), few ? el('button', { class: 'btn btn-sm', type: 'button', text: 'Исправить', onclick: () => adkFixParams(cb.to, want) }) : null));
  } else if (v) row.append(el('div', { class: 'adk-warn' }, el('span', { text: 'Такого макроса нет' })));
  return row;
}

/* ---------- Значок ---------- */
function adkImageField(n, sel) {
  const v = n.attrs.image || n.attrs.imageMso || '', pic = el('span', { class: 'adn-pic', html: icon(n.attrs.imageMso && Object.hasOwn(ADK_MSO, n.attrs.imageMso) ? ADK_MSO[n.attrs.imageMso][1] : 'image') });
  if (n.attrs.image) adnRibImage(pic, n.attrs.image);
  if (n.attrs.getImage) return el('span', { hidden: true });
  return el('div', { class: 'adk-f' }, el('span', { text: ADK_NAME.image }), el('div', { class: 'adk-in' }, el('button', { class: 'btn btn-sm adk-img', type: 'button', onclick: () => adkImagePick(n, sel) }, pic, el('span', { text: v || 'Выбрать…' })), v ? adkBtn('x', 'Без значка', () => adkEdit(t => ribSet(t, sel, { image: null, imageMso: null }))) : null));
}
async function adkImagePick(n, sel) {
  const own = el('div', { class: 'adk-icons' }), mso = el('div', { class: 'adk-icons' }), name = el('input', { class: 'cp-input', type: 'text', placeholder: 'Другое имя imageMso, например TableExcelSelect', spellcheck: 'false' });
  let done = () => { };
  const set = a => { adkEdit(t => ribSet(t, sel, a)); done(); };
  const tile = (pic, label, tip, on, run) => el('button', { class: 'adk-tile' + (on ? ' on' : ''), type: 'button', title: tip, onclick: run }, pic, el('span', { text: label }));
  for (const f of adn.images.values()) { const id = stemOf(f.name), pic = el('span', { class: 'adn-pic', html: icon('image') }); adnRibImage(pic, id); own.append(tile(pic, id, f.name, n.attrs.image === id, () => set({ image: id }))); }
  own.append(tile(el('span', { class: 'adn-pic', html: icon('upload') }), 'Загрузить…', 'PNG, 32×32 или крупнее', false, async () => {
    const [f] = await pickFiles({ multiple: false, accept: '.png,.jpg,.jpeg,.gif,.bmp,.ico' }); if (!f) return;
    try { set({ image: await adkImageSave(f) }); } catch (e) { toast('Не удалось добавить картинку: ' + e.message, 'error', 5000); }
  }));
  for (const [id, [t, ic]] of Object.entries(ADK_MSO)) mso.append(tile(el('span', { class: 'adn-pic', html: icon(ic) }), t, id, n.attrs.imageMso === id, () => set({ imageMso: id })));
  if (n.attrs.imageMso && !Object.hasOwn(ADK_MSO, n.attrs.imageMso)) name.value = n.attrs.imageMso;
  await openModal({ title: 'Значок кнопки', width: 620, autofocus: false, body: el('div', { class: 'adk-pick' }, el('label', { class: 'field-label', text: 'Свои картинки' }), own, el('label', { class: 'field-label', text: 'Значки Office — здесь похожие, в Excel будут настоящие' }), mso, name),
    onOpen: x => { done = () => x.close(null); }, buttons: [{ label: 'Закрыть', value: null }, { label: 'Поставить имя', primary: true, onClick: () => { const v = name.value.trim(); if (!/^\w+$/.test(v)) { name.focus(); return false; } adkEdit(t => ribSet(t, sel, { imageMso: v })); return true; } }] });
}
/** Картинку — в папку ленты, имя — по правилам Office → id */
async function adkImageSave(f) {
  const ext = extOf(f.name), base = stemOf(f.name).replace(/[^\w\u0400-\u04FF.-]+/g, '_').replace(/^(?![A-Za-z_\u0400-\u04FF])/, 'img_'), busy = new Set([...adn.images.values()].map(x => stemOf(x.name).toLowerCase()));
  if (!Object.hasOwn(OFFICE_IMG, ext)) throw new Error('нужна картинка PNG, JPG, GIF, BMP или ICO');
  let id = base, i = 2; while (busy.has(id.toLowerCase())) id = base + i++;
  const path = `${OFFICE_UI}images/${id}.${ext}`;
  await writeFileAt(state.project.handle, path, new Uint8Array(await f.arrayBuffer())); await treeAfterWrite(path);
  adnTouch(); await adnLoad(); return id;
}

/* ---------- Формы ---------- */
function adkForms(box, props) {
  const list = adn.G.modules.filter(m => m.kind === 'frm'), M = list.find(m => m.name.toLowerCase() === adk.form) || list[0];
  if (!M) { adk.view = 'ribbon'; adkRibbon(box, props); return; }
  adk.form = M.name.toLowerCase(); props.hidden = false;
  const row = el('div', { class: 'adk-tabs' });
  for (const m of list) row.append(el('button', { class: 'adk-tab' + (m === M ? ' on' : ''), type: 'button', text: m.name, onclick: () => { adk.form = m.name.toLowerCase(); adk.ctl = ''; adkRender(); adkCode(m.path, m.line); } }));
  box.append(row);
  const pick = c => { adk.ctl = c ? c.name : ''; adkRender(); const p = adkFormProcs(M, adk.ctl)[0]; if (p) adkCode(p.path, p.line); };
  if (M.form) box.append(adnFormSketch(M, pick, adk.ctl)); else box.append(el('div', { class: 'adn-empty' }, el('span', { text: 'Эскиза нет: он хранится в самой надстройке. Код формы можно править ниже.' })));
  let ctl = null; if (M.form && adk.ctl) (function f(l) { for (const c of l) { if (c.name === adk.ctl) ctl = c; f(c.controls || []); } })(M.form.controls);
  const kind = ctl ? ctl.kind : 'UserForm', nm = ctl ? ctl.name : 'UserForm', have = adkFormProcs(M, ctl ? ctl.name : '');
  props.append(el('div', { class: 'adk-ph' }, el('b', { text: ctl ? ADN_CTL[kind] || kind : 'Форма' }), el('code', { text: ctl ? ctl.name : M.name }), el('div', { class: 'flex1' }), ctl ? adkBtn('app-window', 'События самой формы', () => pick(null)) : null));
  if (ctl && (ctl.caption || ctl.tip)) props.append(el('div', { class: 'adk-tip' }, el('span', { text: [ctl.caption, ctl.tip].filter(Boolean).join(' — ') })));
  for (const p of have) props.append(el('button', { class: 'adn-row', type: 'button', style: { '--bc': 'var(--c-html)' }, onclick: () => adkCode(p.path, p.line, true) }, el('span', { class: 'adn-dot' }), el('span', { class: 'adn-nm', text: p.name })));
  const free = (FORM_KIND_EVENTS[kind] || ['Click', 'Change']).filter(e => !M.procs.has(`${nm}_${e}`.toLowerCase()));
  if (free.length) props.append(el('div', { class: 'adk-sub', text: 'Добавить обработчик' }), el('div', { class: 'adk-evs' }, ...free.map(e => el('button', { class: 'btn btn-sm', type: 'button', text: e, title: `${nm}_${e}`, onclick: async () => { await adnAppend(M.path, formEventStub(nm, e), 1); await adkRefresh(); } }))));
  props.append(el('div', { class: 'adk-tip' }, el('span', { text: 'Расположение и подписи элементов меняются в Excel, код — здесь.' })));
}
const adkFormProcs = (M, ctl) => { const pre = (ctl || 'UserForm').toLowerCase() + '_'; return [...M.procs.values()].filter(p => p.name.toLowerCase().startsWith(pre) && p.name.lastIndexOf('_') === pre.length - 1); };

/* ---------- Модули ---------- */
function adkMods() {
  const box = $('#adnMods'), G = adn.G, top = box.querySelector('.adn-list') ? box.querySelector('.adn-list').scrollTop : 0, cur = state.active && state.active.path; box.innerHTML = '';
  if (adkPhone()) { box.hidden = true; return; }
  const list = el('div', { class: 'adn-list' }), had = document.activeElement && document.activeElement.id === 'adkFind', find = el('input', { class: 'cp-input', id: 'adkFind', type: 'search', placeholder: 'Найти макрос или кнопку', spellcheck: 'false', autocomplete: 'off' });
  find.value = adk.q; find.addEventListener('input', () => { adk.q = find.value; adkMods(); adkMark(); });
  find.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); const b = $('#adnMods .adn-list .adn-row'); if (b) { if (e.key === 'Enter') b.click(); else b.focus(); } } else if (e.key === 'Escape' && adk.q) { e.stopPropagation(); adk.q = ''; adkMods(); adkMark(); } });
  box.append(el('div', { class: 'adk-mh' }, el('b', { text: 'Модули' }), el('div', { class: 'flex1' }), adkBtn('plus', 'Новый модуль', adkNewModule), adkBtn('folder', 'Все файлы проекта', () => { settings.sidebar = !settings.sidebar; saveSettings(); applyLayout(); })), el('div', { class: 'adk-find' }, find), list);
  if (had) { find.focus(); find.setSelectionRange(find.value.length, find.value.length); }
  const words = adk.q.toLowerCase().split(/\s+/).filter(Boolean), hit = s => words.every(x => s.toLowerCase().includes(x));
  if (words.length) for (const R of G.ribbons) if (R.path === adk.rib && R.root) ribWalk(R.root, (e, p) => { if (p.length && !/^(ribbon|tabs)$/.test(e.local) && e.local !== 'item' && (e.attrs.label || e.nodeId) && hit(adnDyn(e))) list.append(el('button', { class: 'adn-row', type: 'button', style: { '--bc': 'var(--c-ai)' }, onclick: () => { adk.view = 'ribbon'; adkSelect(p, true); } }, el('span', { class: 'adn-dot' }), el('span', { class: 'adn-nm', text: adnDyn(e) }), el('span', { class: 'adn-meta', text: 'на ленте' }))); });
  for (const M of adkModOrder()) {
    const [kind, color, ic] = ADN_KIND[M.kind], whole = hit(M.name), procs = [...M.procs.values()].filter(p => whole || hit(p.name)), open = words.length > 0 || M.path === cur || adk.open.has(M.id), t = findTabByPath(M.path);
    if (words.length && !whole && !procs.length) continue;
    list.append(el('button', { class: 'adn-grp' + (open ? ' open' : '') + (M.path === cur ? ' sel' : ''), type: 'button', title: `${kind} — ${M.path}`, 'aria-expanded': open ? 'true' : 'false', style: { '--bc': `var(${color})` }, html: icon('chevron-right') + icon(ic), onclick: () => { if (M.path === cur) { if (!adk.open.delete(M.id)) adk.open.add(M.id); } else { adk.open.add(M.id); adkCode(M.path).then(() => adkRender()); return; } adkMods(); adkMark(); }, oncontextmenu: e => { e.preventDefault(); adkModMenu(M, e.clientX, e.clientY); } },
      el('span', { class: 'adn-nm', text: M.name + (t && isDirty(t) ? ' •' : '') }), el('span', { class: 'adn-meta', text: M.procs.size || '' })));
    if (open) for (const p of procs) list.append(el('button', { class: 'adn-row' + (p.dead ? ' dead' : ''), type: 'button', dataset: { id: p.id }, title: `${p.scope} ${p.kind} ${p.name}(${p.params.join(', ')})`, style: { paddingLeft: '24px', '--bc': `var(${p.entry === 'ribbon' ? '--c-ai' : color})` }, onclick: () => adkCode(p.path, p.line, true), oncontextmenu: e => { e.preventDefault(); adkProcMenu(p, e.clientX, e.clientY); } }, el('span', { class: 'adn-dot' }), el('span', { class: 'adn-nm', text: p.name }), p.entry === 'ribbon' ? el('span', { class: 'adn-meta', text: 'лента' }) : null));
  }
  list.scrollTop = top;
}
const adkModOrder = () => [...adn.G.modules].sort((a, b) => 'bas,frm,cls,doc'.indexOf(a.kind) - 'bas,frm,cls,doc'.indexOf(b.kind) || a.name.localeCompare(b.name));
function adkModsMenu(e) {
  const r = e.currentTarget.getBoundingClientRect();
  showMenu([...adkModOrder().map(M => ({ label: M.name, icon: ADN_KIND[M.kind][2], checked: state.active && state.active.path === M.path, sub: M.procs.size ? () => [{ label: 'Открыть модуль', run: () => adkCode(M.path) }, SEP, ...[...M.procs.values()].map(p => ({ label: p.name, run: () => adkCode(p.path, p.line) }))] : null, run: M.procs.size ? null : () => adkCode(M.path) })), SEP, { label: 'Новый модуль…', icon: 'plus', run: adkNewModule }], { x: r.left, y: r.bottom + 4, title: 'Модули' });
}
async function adkNewModule() {
  let n = 1; while (adn.G.modules.some(m => m.name.toLowerCase() === 'module' + n)) n++;
  const r = await promptDialog('Новый модуль', 'Имя модуля:', 'Module' + n, { okLabel: 'Создать модуль', hint: 'Для класса поставьте в конце .cls',
    validate: v => { const s = v.trim().replace(/\.(cls|bas)$/i, ''); return !/^[A-Za-z\u0400-\u04FF][\w\u0400-\u04FF]*$/.test(s) || s.length > 31 ? 'Буквы, цифры и «_», начиная с буквы, до 31 знака' : adn.G.modules.some(m => m.name.toLowerCase() === s.toLowerCase()) ? 'Такой модуль уже есть' : ''; } });
  if (!r) return;
  const cls = /\.cls$/i.test(r.trim()), name = r.trim().replace(/\.(cls|bas)$/i, ''), path = `${OFFICE_DIRS[cls ? 'cls' : 'bas']}/${name}.${cls ? 'cls' : 'bas'}`;
  try {
    await writeFileAt(state.project.handle, path, encodeText(`Attribute VB_Name = "${name}"\r\nOption Explicit\r\n\r\n`, 'windows-1251').bytes); await treeAfterWrite(path);
    await adkCode(path, 4, true); adnTouch(); adk.full = true; await adkRefresh();
  } catch (e) { toast('Не удалось создать модуль: ' + e.message, 'error', 5000); }
}

/* ---------- Курсор в коде ↔ кнопка на ленте ---------- */
function adkCursor() {
  if (!adk.on || !adn.G || !state.active) return;
  const t = state.active, was = adk.proc;
  if (t.path === adk.rib && adk.view === 'ribbon') {
    const R = adkR(); if (R && R.root && editor.hasTextFocus() && R.text === t.model.getValue()) { const p = ribPathAt(R.root, t.model.getOffsetAt(editor.getPosition())); if (p && adkKey(p) !== adkKey(adk.sel || [-1])) { adk.proc = ''; adkSelect(p); return; } }
  }
  const n = adnAtCursor(false); adk.proc = n && n.type === 'proc' ? n.id : '';
  const box = $('#adnMods .adn-grp.sel'); if (!adkPhone() && (box ? box.title.split(' — ').pop() : '') !== (t.type === 'vba' ? t.path : '')) adkMods();
  if (was !== adk.proc || !box) adkMark(); else adkPath();
}
const adkCursorSoon = debounce(adkCursor, 120);
/** Подсветить процедуру в списке и кнопки, которые её запускают */
function adkMark() {
  adkPath();
  for (const r of $$('#adnMods .adn-row')) r.classList.toggle('sel', !!adk.proc && r.dataset.id === adk.proc);
  const s = $('#adnMods .adn-row.sel'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' });
  const R = adk.view === 'ribbon' && adkR(); if (!R || !R.root) return;
  for (const b of $$('.adk-canvas .adn-ctl')) { const n = ribAt(R.root, b.dataset.p.split('.').map(Number)), g = n && n.nodeId && adn.G.nodes.get(n.nodeId); b.classList.toggle('linked', !!(adk.proc && g && g.callbacks.some(c => c.to === adk.proc))); }
}
cmd('addinEdit', 'Надстройка: редактор (лента, свойства, модули, код)', () => adk.on ? adkHide() : adkShow());
