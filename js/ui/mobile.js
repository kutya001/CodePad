/* ============================================================
   Телефон и планшет: нижняя панель, кнопки над клавиатурой,
   высота окна при открытой клавиатуре. Меню на телефоне —
   листы снизу (js/core/ui.js, menuSheet).
   ============================================================ */
const mob = { on: false, select: false, field: null, sig: '' };
const MOB_CHARS = {
  sql: ['(', ')', "'", ',', '.', '*', '=', '<', '>', '@', '#', '[', ']', ';', '_', '%', '--'],
  vba: ['(', ')', '"', ',', '.', '=', '&', "'", '_', ':', '<', '>', '#'],
  json: ['{', '}', '[', ']', '"', ':', ',', '-', '.'],
  md: ['#', '*', '-', '[', ']', '(', ')', '`', '>', '|', '_', '~', '!'],
  html: ['<', '>', '/', '=', '"', "'", '-', '.', '#', '&', ';', '{', '}'],
  css: ['{', '}', ':', ';', '.', '#', '-', '(', ')', '%', ',', '@', '>'],
  js: ['{', '}', '(', ')', '[', ']', ';', '=', "'", '"', '`', '.', ',', '>', '!', '&', '|', '$'],
  text: ['.', ',', '-', '(', ')', '"', ':', ';', '/', '@', '#', '№', '='],
};

function mobileInit() {
  const mq = q => window.matchMedia ? window.matchMedia(q) : { matches: false };
  const upd = () => {
    const on = !!(mq('(max-width: 640px)').matches || (mq('(pointer: coarse)').matches && mq('(max-width: 940px) and (max-height: 500px)').matches));
    if (on === mob.on) return;
    mob.on = on;
    document.body.classList.toggle('phone', on);
    if (editor) { applyEditorOptions(); renderToolbar(); }
    mobNavRender(); mobKeysRender();
  };
  upd();
  window.addEventListener('resize', debounce(upd, 120));
  // высота видимой части: на iPhone клавиатура не сжимает страницу сама
  const vv = window.visualViewport;
  if (vv) {
    const size = () => {
      document.documentElement.style.setProperty('--vvh', vv.height + 'px');
      if (mob.on && vv.offsetTop > 1) window.scrollTo(0, 0);
    };
    size(); vv.addEventListener('resize', size); vv.addEventListener('scroll', size);
  }
  document.addEventListener('focusin', () => mobKeysRender());
  document.addEventListener('focusout', () => setTimeout(mobKeysRender, 60));
}

/* ---------- Нижняя панель ---------- */
function mobNavRender() {
  const nav = $('#mobNav');
  if (!nav) return;
  nav.hidden = !mob.on || !$('#mobKeys').hidden;
  if (!mob.on) return;
  const t = state.active, seg = t && (TOOLBARS[t.type] || []).find(o => o.segment), cur = seg && seg.segment.find(s => s.active(t));
  const sig = [state.tabs.length, cur && cur.cmd, t && t.type, settings.sidebar, settings.rightPanel, settings.rightTab].join('|');
  if (mob.sig === sig && nav.firstChild) return;
  mob.sig = sig;
  nav.innerHTML = '';
  const add = (id, ic, label, run, on, count) => {
    const b = el('button', { class: 'mn-btn' + (on ? ' on' : ''), type: 'button', id }, el('span', { class: 'mn-ic', html: icon(ic) }), el('span', { text: label }));
    if (count) b.append(el('span', { class: 'mn-count', text: count }));
    b.addEventListener('click', run);
    nav.append(b);
  };
  add('mnFiles', 'folder', 'Проект', () => runCmd('toggleSidebar'), settings.sidebar);
  add('mnTabs', 'file', 'Файлы', () => showMenu([...state.tabs.map(x => ({ label: (isDirty(x) ? '● ' : '') + x.name, checked: x === state.active, badge: TYPES[x.type].badge, badgeColor: TYPES[x.type].color, run: () => activateTab(x) })), SEP,
    msub('Новый файл', newFileMenuItems, { icon: 'file-plus' }), mi('openFile', { icon: 'folder-open' }), mi('save', { icon: 'save' }), mi('closeTab', { icon: 'x', label: 'Закрыть текущий' })], { title: 'Открытые файлы' }), false, state.tabs.length > 1 ? state.tabs.length : 0);
  if (cur) add('mnView', cur.icon, cur.label, () => showMenu(viewMenuItems(), { title: 'Вид' }), true);
  else add('mnOutline', 'list', 'Структура', () => runCmd('toggleRight'), settings.rightPanel && settings.rightTab === 'outline');
  add('mnAi', 'sparkles', 'ИИ', () => runCmd('aiChat'), settings.rightPanel && settings.rightTab === 'ai');
  add('mnMenu', 'menu', 'Меню', () => showMenu(Object.keys(MENUS).map(n => msub(n, MENUS[n])), { title: 'Меню' }));
}

/* ---------- Кнопки над клавиатурой ---------- */
/** Где сейчас печатают: редактор Monaco, поле живого Markdown или никуда */
function mobTarget() {
  const a = document.activeElement;
  if (!a || !a.closest) return null;
  if (a.closest('#editorHost, #editorSide') && !a.closest('.find-widget')) return 'editor';
  if (a.closest('#mdLive') && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT' || a.isContentEditable)) return a;
  return null;
}
function mobKeysRender() {
  const bar = $('#mobKeys'), target = mob.on ? mobTarget() : null;
  if (!bar) return;
  if (!target || !state.active) { if (!bar.hidden) { bar.hidden = true; mob.select = false; } mobNavRender(); return; }
  const sig = state.active.type + (target === 'editor' ? 'ed' : mdLiveActiveField() === target ? 'live' : '');
  if (bar.hidden || bar.dataset.sig !== sig) {
    bar.dataset.sig = sig;
    bar.innerHTML = '';
    const add = (label, title, run, cls, ic) => {
      const b = el('button', { class: 'mk-btn ' + (cls || ''), type: 'button', title, tabindex: '-1', html: ic ? icon(ic) : null });
      if (!ic) b.textContent = label;
      // фокус остаётся в тексте — клавиатура не закрывается
      b.addEventListener('pointerdown', e => e.preventDefault());
      b.addEventListener('mousedown', e => e.preventDefault());
      b.addEventListener('click', run);
      bar.append(b);
      return b;
    };
    if (target === 'editor') {
      add('Tab', 'Отступ', () => editor.trigger('mob', 'tab', null), '', 'tab-key');
      add('', 'Отменить', () => runCmd('undo'), '', 'undo');
      const sel = add('', 'Выделять стрелками', () => { mob.select = !mob.select; sel.classList.toggle('on', mob.select); }, mob.select ? 'on' : '', 'cursor');
      const go = d => () => editor.trigger('mob', 'cursor' + d + (mob.select ? 'Select' : ''), null);
      add('', 'Влево', go('Left'), '', 'arrow-left'); add('', 'Вправо', go('Right'), '', 'arrow-right'); add('', 'Вверх', go('Up'), '', 'arrow-up'); add('', 'Вниз', go('Down'), '', 'arrow-down');
      add('', 'Выделить и скопировать', () => showMenu([{ label: 'Выделить слово', run: () => mobSelectWord() }, mi('lnSelect'), mi('selectAll'), SEP, mi('copy', { icon: 'copy' }), mi('cut', { icon: 'scissors' }), mi('paste', { icon: 'clipboard' }), SEP, mi('dupLine'), mi('delLine'), mi('comment', { icon: 'comment' })], { title: 'Выделение и буфер' }), '', 'copy');
      add('', 'Подсказки', () => runCmd('suggest'), '', 'zap');
    } else if (mdLiveActiveField() === target) {
      add('Tab', 'Вложить глубже', () => mlTab(1), '', 'tab-key');
      add('', 'Отменить', () => mlHistory('undo'), '', 'undo');
      add('', 'Влево', () => mdLiveMoveCaret(-1), '', 'arrow-left'); add('', 'Вправо', () => mdLiveMoveCaret(1), '', 'arrow-right');
      add('H', 'Заголовок', () => runCmd('mdH2'), ''); add('', 'Жирный', () => runCmd('mdBold'), '', 'bold');
      add('', 'Дело', () => runCmd('mdTask'), '', 'check-square'); add('', 'Список', () => runCmd('mdUl'), '', 'list'); add('', 'Ссылка', () => runCmd('mdLink'), '', 'link');
    } else add('', 'Отменить', () => document.execCommand('undo'), '', 'undo');
    for (const c of MOB_CHARS[state.active.type] || MOB_CHARS.text) add(c, 'Вставить ' + c, () => mobInsert(c), 'ch');
    add('', 'Убрать клавиатуру', () => { if (document.activeElement) document.activeElement.blur(); }, 'mk-hide', 'chevron-down');
  }
  bar.hidden = false;
  mobNavRender();
}
function mobSelectWord() {
  const p = editor.getPosition(), w = editor.getModel().getWordAtPosition(p);
  if (w) editor.setSelection(new monaco.Range(p.lineNumber, w.startColumn, p.lineNumber, w.endColumn));
  editor.focus();
}
function mobInsert(text) {
  const t = mobTarget();
  if (t === 'editor') editor.trigger('keyboard', 'type', { text });
  else if (t && t === mdLiveActiveField()) mdLiveInsertText(text);
  else if (t) document.execCommand('insertText', false, text);
}

/** iPhone и iPad не присылают «правую кнопку» при долгом касании — делаем сами */
function mobLongPress() {
  if (!/iPhone|iPad|iPod/.test(navigator.userAgent) && !(/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1)) return;
  let timer = 0, at = null, fired = false;
  const stop = () => clearTimeout(timer);
  document.addEventListener('touchstart', e => {
    stop(); fired = false; if (e.touches.length !== 1 || !e.target.closest || !e.target.closest('#tree, #tabbar, #adnDock, #adnMods')) return;
    const p = e.touches[0]; at = { x: p.clientX, y: p.clientY }; const target = e.target;
    timer = setTimeout(() => { fired = true; target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: at.x, clientY: at.y })); }, 550);
  }, { passive: true });
  document.addEventListener('touchmove', e => { const p = e.touches[0]; if (at && Math.hypot(p.clientX - at.x, p.clientY - at.y) > 10) stop(); }, { passive: true });
  document.addEventListener('touchend', e => { stop(); if (fired) { e.preventDefault(); fired = false; } }, { passive: false });
}
