/* ============================================================
   Второе окно редактора («Клонировать в другой вид»): тот же или
   другой файл рядом, с общей моделью — правки видны сразу в обоих.
   ============================================================ */
const side = { ed: null, tab: null, sync: false, lock: 0, focused: false };

function sideOpen(tab) {
  const host = $('#editorSide');
  tab = tab || state.active;
  if (!tab) return;
  if (!side.ed) {
    host.innerHTML = '';
    const bar = el('div', { class: 'side-bar' });
    const box = el('div', { class: 'side-ed' });
    host.append(bar, box);
    side.ed = monaco.editor.create(box, Object.assign({ model: null, automaticLayout: true }, editorLook()));
    side.ed.onDidScrollChange(e => sideSync(side.ed, editor, e));
    editor.onDidScrollChange(e => sideSync(editor, side.ed, e));
    side.ed.onDidFocusEditorWidget(() => { side.focused = true; });
    editor.onDidFocusEditorWidget(() => { side.focused = false; });
  }
  side.tab = tab;
  side.ed.setModel(tab.model); side.ed.updateOptions({ readOnly: !!tab.readOnly });
  sideRender();
  applyViewLayout();
  side.ed.focus();
}
/** Синхронная прокрутка двух окон */
function sideSync(from, to, e) {
  if (!side.sync || !side.tab || !to || !e.scrollTopChanged || Date.now() < side.lock) return;
  side.lock = Date.now() + 40;
  to.setScrollTop(from.getScrollTop());
}
function sideRender() {
  const bar = $('#editorSide .side-bar');
  if (!bar || !side.tab) return;
  bar.innerHTML = '';
  bar.append(
    el('button', { class: 'link-btn side-name', type: 'button', title: 'Показать другой файл', onclick: e => showMenu(state.tabs.map(t => ({ label: t.name, checked: t === side.tab, badge: TYPES[t.type].badge, badgeColor: TYPES[t.type].color, run: () => sideOpen(t) })), { anchor: e.currentTarget, minWidth: 220 }) },
      el('span', { text: side.tab.name + (isDirty(side.tab) ? ' •' : '') }), el('span', { html: icon('chevron-down') })),
    el('span', { class: 'flex1' }),
    el('button', { class: 'icon-btn' + (side.sync ? ' on' : ''), type: 'button', title: 'Прокручивать оба окна вместе', html: icon('link'), onclick: () => { side.sync = !side.sync; sideRender(); } }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Расположить: рядом / одно под другим', html: icon(settings.splitDir === 'row' ? 'rows' : 'columns'), onclick: () => runCmd('sideTurn') }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Поменять окна местами', html: icon('replace'), onclick: () => { const a = state.active, b = side.tab; if (a !== b) { activateTab(b); sideOpen(a); } } }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Закрыть второе окно', html: icon('x'), onclick: () => sideClose() }));
}
function sideClose() {
  if (!side.tab) return;
  side.tab = null; side.focused = false;
  if (side.ed) side.ed.setModel(null);
  applyViewLayout();
  if (editor.getModel()) editor.focus();
}
/* Курсор во втором окне — команды из меню и с клавиш относятся к его файлу */
const SIDE_FILE = { save: t => saveTab(t), saveAs: t => saveTab(t, { as: true }), closeTab: t => closeTab(t) };
const SIDE_SAME = new Set(['dupLine', 'delLine', 'moveUp', 'moveDown', 'comment', 'upper', 'lower', 'sortLines', 'sortLinesDesc', 'uniqueLines', 'markClear']);
/** true — команда выполнена для второго окна */
function sideRunCmd(c) {
  const tab = side.tab;
  if (!side.focused || !tab || !c.needsTab || $('#editorSide').hidden || /^(side|view|tab|pin|zoom)/.test(c.id)) return false;
  if (SIDE_FILE[c.id]) { const r = SIDE_FILE[c.id](tab); if (r && r.catch) r.catch(e => { console.error(e); toast(e.message || String(e), 'error', 5000); }); return true; }
  if (!c.run.trig && !SIDE_SAME.has(c.id) && !/^(bm|mark\d|case|ln(?!Split))/.test(c.id)) {
    // команда с окном или ожиданием: открываем этот файл в основном редакторе на том же месте
    const sel = side.ed.getSelections();
    if (state.active !== tab) activateTab(tab);
    editor.setSelections(sel); editor.focus();
    return false;
  }
  const main = editor, active = state.active, mode = tab.viewMode;
  editor = side.ed; state.active = tab; tab.viewMode = 'editor';
  try { c.run(); } finally { editor = main; state.active = active; tab.viewMode = mode; }
  return true;
}
/** Вкладку закрыли — второе окно с ней тоже закрываем */
function sideOnClose(tab) { if (side.tab === tab) sideClose(); }
/** Раскладка: вызывается из applyViewLayout. Второе окно видно только рядом с обычным редактором */
function sideLayout(mode) {
  const on = !!side.tab && mode === 'editor' && !!state.active;
  const work = $('#work'), host = $('#editorHost'), sp = $('#splitEd');
  $('#editorSide').hidden = !on; sp.hidden = !on;
  work.classList.toggle('side-col', on && settings.splitDir === 'col');
  if (on) host.style.flex = `0 0 ${(settings.splitRatio * 100).toFixed(2)}%`;
  if (on) sideRender();
}
function sideInit() {
  const sp = $('#splitEd');
  sp.addEventListener('pointerdown', e => {
    e.preventDefault(); sp.setPointerCapture(e.pointerId); sp.classList.add('dragging');
    const r = $('#work').getBoundingClientRect(), col = settings.splitDir === 'col';
    const move = ev => { settings.splitRatio = clamp(col ? (ev.clientY - r.top) / r.height : (ev.clientX - r.left) / r.width, 0.15, 0.85); $('#editorHost').style.flex = `0 0 ${(settings.splitRatio * 100).toFixed(2)}%`; };
    const up = () => { sp.classList.remove('dragging'); sp.removeEventListener('pointermove', move); sp.removeEventListener('pointerup', up); saveSettings(); };
    sp.addEventListener('pointermove', move); sp.addEventListener('pointerup', up);
  });
  sp.addEventListener('dblclick', () => { settings.splitRatio = 0.5; saveSettings(); applyViewLayout(); });
}
