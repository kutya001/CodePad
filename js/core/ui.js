/* ============================================================
   Элементы интерфейса: тосты, модальные окна, меню,
   буфер обмена, скачивание файлов
   ============================================================ */

/* ---------- Тосты ---------- */
function toast(msg, type = 'info', ms = 3200) {
  const box = $('#toasts');
  if (!box) return;
  const ic = { error: 'error', warn: 'alert', ok: 'check', info: 'info' }[type] || 'info';
  const t = el('div', { class: 'toast toast-' + type, role: 'status' },
    el('span', { class: 'toast-ic', html: icon(ic) }), el('span', { class: 'toast-msg', text: msg }));
  box.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  const kill = () => { t.classList.remove('show'); setTimeout(() => t.remove(), 220); };
  t.addEventListener('click', kill);
  setTimeout(kill, ms);
}

/* ---------- Модальные окна ---------- */
function openModal({ title, body, buttons = [], width = 440, onOpen, className = '', autofocus = true }) {
  return new Promise(resolve => {
    // убираем фокус из редактора, чтобы нажатия (Enter, буквы) не попали в код под окном
    if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
    const back = el('div', { class: 'modal-back' });
    const box = el('div', { class: 'modal ' + className, role: 'dialog', 'aria-modal': 'true', 'aria-label': title, style: { width: typeof width === 'number' ? width + 'px' : width } });
    let done = false;
    const close = v => {
      if (done) return; done = true;
      back.classList.remove('show');
      document.removeEventListener('keydown', onKey, true);
      setTimeout(() => back.remove(), 140);
      resolve(v);
      if (typeof editor !== 'undefined' && editor && editor.getModel() && !$('.modal-back.show') && !document.body.classList.contains('phone')) setTimeout(() => editor.focus(), 0);
    };
    const head = el('div', { class: 'modal-head' },
      el('div', { class: 'modal-title', text: title }),
      el('button', { class: 'icon-btn', title: 'Закрыть (Esc)', html: icon('x'), onclick: () => close(null) }));
    const content = el('div', { class: 'modal-body' });
    if (typeof body === 'string') content.innerHTML = body; else if (body) content.append(body);
    const foot = el('div', { class: 'modal-foot' });
    for (const b of buttons) {
      if (b.spacer) { foot.append(el('div', { class: 'flex1' })); continue; }
      const btn = el('button', {
        class: 'btn' + (b.primary ? ' btn-primary' : '') + (b.danger ? ' btn-danger' : ''), type: 'button',
        onclick: async () => {
          if (b.onClick) { const r = await b.onClick(); if (r === false) return; close(r === undefined ? b.value : r); }
          else close(b.value);
        }
      });
      if (b.icon) btn.insertAdjacentHTML('beforeend', icon(b.icon));
      btn.append(el('span', { text: b.label }));
      foot.append(btn);
    }
    function onKey(e) {
      if (back !== $$('.modal-back').pop()) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(null); }
      else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !['TEXTAREA', 'BUTTON', 'SELECT'].includes(e.target.tagName)) {
        const p = foot.querySelector('.btn-primary');
        if (p) { e.preventDefault(); e.stopPropagation(); p.click(); }
      }
    }
    document.addEventListener('keydown', onKey, true);
    box.append(head, content);
    if (buttons.length) box.append(foot);
    back.append(box);
    back.addEventListener('mousedown', e => { if (e.target === back) close(null); });
    $('#overlays').append(back);
    requestAnimationFrame(() => back.classList.add('show'));
    if (onOpen) onOpen({ box, content, foot, close });
    if (autofocus) setTimeout(() => {
      const f = content.querySelector('input:not([type=checkbox]):not([type=radio]),textarea,select') || foot.querySelector('.btn-primary');
      if (f) { f.focus(); if (f.select && f.tagName === 'INPUT') f.select(); }
    }, 40);
  });
}

async function promptDialog(title, label, value = '', { placeholder = '', selectBase = false, okLabel = 'OK', validate, hint, extraButtons = [] } = {}) {
  const input = el('input', { class: 'cp-input', type: 'text', placeholder, spellcheck: 'false', autocomplete: 'off' });
  input.value = value;
  const err = el('div', { class: 'field-err' });
  const body = el('div', null, el('label', { class: 'field-label', text: label }), input, hint ? el('div', { class: 'field-hint', text: hint }) : null, err);
  return openModal({
    title, body, autofocus: false,
    buttons: [...extraButtons, { label: 'Отмена', value: null }, {
      label: okLabel, primary: true, onClick: () => {
        const v = input.value.trim();
        const m = validate ? validate(v) : (!v ? 'Введите значение' : null);
        if (m) { err.textContent = m; input.focus(); return false; }
        return v;
      }
    }],
    onOpen: () => setTimeout(() => {
      input.focus();
      if (selectBase) { const nm = baseName(value), i = nm.lastIndexOf('.'); const start = value.length - nm.length; input.setSelectionRange(start, i > 0 ? start + i : value.length); }
      else input.select();
    }, 40)
  });
}
function confirmDialog(title, message, { okLabel = 'OK', danger = false, cancelLabel = 'Отмена' } = {}) {
  return openModal({
    title, body: el('div', { class: 'modal-text', text: message }),
    buttons: [{ label: cancelLabel, value: false }, { label: okLabel, primary: !danger, danger, value: true }]
  }).then(v => v === true);
}
function choiceDialog(title, message, choices) {
  return openModal({ title, body: el('div', { class: 'modal-text', text: message }), buttons: choices });
}

/* ---------- Выпадающие и контекстные меню ---------- */
let openMenuEl = null, openMenuOwner = null, menuPrevFocus = null;
const openSubs = []; // открытые вложенные меню, от внешнего к внутреннему
/** Телефон: меню показываем листом снизу, вложенные — на том же листе с кнопкой «Назад» */
function uiSheetMode() { return !!(window.matchMedia && window.matchMedia('(max-width: 640px)').matches); }
function closeSubs(level = 0) { while (openSubs.length > level) { const s = openSubs.pop(); s.menu.remove(); s.row.classList.remove('sub-open'); } }
function closeMenus() {
  const a = document.activeElement, back = openMenuEl && !openMenuEl._back && a && a.closest('.menu') ? menuPrevFocus : null;
  closeSubs();
  if (openMenuEl) { (openMenuEl._back || openMenuEl).remove(); openMenuEl = null; }
  menuPrevFocus = null;
  if (back && back.isConnected) back.focus({ preventScroll: true }); // фокус — туда, откуда открыли меню
  if (openMenuOwner) { openMenuOwner.classList.remove('open'); openMenuOwner = null; }
}
/** Пункты: { label, icon, key, checked, disabled, danger, badge, run, sub: () => пункты } | { sep } | { header } */
function menuFill(m, items, level, openSub) {
  const rows = [];
  let last = null;
  for (const it of items) {
    if (!it) continue;
    if (it.sep) { if (last && !last.sep) { m.append(el('div', { class: 'menu-sep' })); last = it; } continue; }
    last = it;
    if (it.header) { m.append(el('div', { class: 'menu-header', text: it.header })); continue; }
    const row = el('button', { class: 'menu-item' + (it.disabled ? ' disabled' : '') + (it.danger ? ' danger' : '') + (it.sub ? ' has-sub' : ''), role: 'menuitem', type: 'button', 'aria-haspopup': it.sub ? 'menu' : null },
      el('span', { class: 'menu-ic', html: it.checked ? icon('check') : (it.icon ? icon(it.icon) : '') }),
      it.badge ? el('span', { class: 'badge', text: it.badge, style: it.badgeColor ? { '--bc': `var(${it.badgeColor})` } : null }) : null,
      it.swatch ? el('span', { class: 'menu-swatch ' + it.swatch }) : null,
      el('span', { class: 'menu-label', text: it.label }),
      it.sub ? el('span', { class: 'menu-arrow', html: icon('chevron-right') }) : el('span', { class: 'menu-key', text: it.key || '' }));
    if (it.badge && it.badgeColor) row.querySelector('.badge').style.setProperty('--bc', `var(${it.badgeColor})`);
    if (it.title) row.title = it.title;
    row.addEventListener('click', e => {
      e.stopPropagation();
      if (it.disabled) return;
      if (it.sub) { openSub(row, it, true); return; }
      closeMenus();
      if (it.run) setTimeout(() => it.run(), 0);
    });
    row._item = it;
    m.append(row); rows.push(row);
  }
  const tail = m.lastElementChild; if (tail && tail.className === 'menu-sep') tail.remove();
  m.addEventListener('keydown', e => {
    const i = rows.indexOf(document.activeElement);
    const go = d => { for (let k = 1; k <= rows.length; k++) { const r = rows[(i + d * k + rows.length * k) % rows.length] || rows[0]; if (!r.classList.contains('disabled')) { r.focus(); break; } } };
    if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); go(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); go(i < 0 ? 0 : -1); }
    else if (e.key === 'ArrowRight' && rows[i] && rows[i]._item.sub) { e.preventDefault(); e.stopPropagation(); openSub(rows[i], rows[i]._item, true); }
    else if (e.key === 'ArrowLeft' && level > 0) { e.preventDefault(); e.stopPropagation(); const r = openSubs[level - 1].row; closeSubs(level - 1); r.focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeMenus(); }
  });
  return rows;
}
function showMenu(items, { x = 0, y = 0, anchor = null, align = 'left', above = false, owner = null, minWidth, title = '', focus = false } = {}) {
  closeMenus();
  if (uiSheetMode()) { menuSheet(items, title || (owner && owner.textContent.trim()) || ''); if (owner) { owner.classList.add('open'); openMenuOwner = owner; } return openMenuEl; }
  menuPrevFocus = document.activeElement;
  const m = el('div', { class: 'menu', role: 'menu' });
  if (minWidth) m.style.minWidth = minWidth + 'px';
  const place = (menu, r, side) => {
    const mw = menu.offsetWidth, mh = menu.offsetHeight, vw = innerWidth, vh = innerHeight;
    let left, top;
    if (side) { left = r.right - 3; if (left + mw > vw - 4) left = Math.max(4, r.left - mw + 3); top = Math.min(r.top - 6, vh - mh - 4); }
    else {
      left = align === 'right' ? r.right - mw : r.left;
      top = above ? r.top - mh - 3 : r.bottom + 1;
      if (top + mh > vh - 4 && r.top - mh - 3 > 4) top = r.top - mh - 3;
      top = Math.min(top, vh - mh - 4);
    }
    menu.style.left = clamp(left, 4, Math.max(4, vw - mw - 4)) + 'px'; menu.style.top = Math.max(4, top) + 'px';
  };
  let hoverT = null;
  const build = (menu, list, level) => {
    const openSub = (row, it, focusFirst) => {
      if (openSubs[level] && openSubs[level].row === row) { if (focusFirst) { const f = openSubs[level].menu.querySelector('.menu-item:not(.disabled)'); if (f) f.focus(); } return; }
      closeSubs(level);
      const sm = el('div', { class: 'menu menu-sub', role: 'menu' });
      build(sm, it.sub(), level + 1);
      document.body.append(sm);
      openSubs.push({ menu: sm, row });
      row.classList.add('sub-open');
      place(sm, row.getBoundingClientRect(), true);
      if (focusFirst) { const f = sm.querySelector('.menu-item:not(.disabled)'); if (f) f.focus(); }
    };
    const rows = menuFill(menu, list, level, openSub);
    for (const row of rows) row.addEventListener('mouseenter', () => {
      row.focus({ preventScroll: true });
      clearTimeout(hoverT);
      hoverT = setTimeout(() => { if (!openMenuEl || !row.isConnected) return; if (row._item.sub && !row._item.disabled) openSub(row, row._item, false); else closeSubs(level); }, 140);
    });
    return rows;
  };
  const rows = build(m, items, 0);
  document.body.append(m);
  openMenuEl = m;
  if (owner) { owner.classList.add('open'); openMenuOwner = owner; }
  place(m, anchor ? anchor.getBoundingClientRect() : { left: x, right: x, top: y, bottom: y }, false);
  if (focus && rows[0]) rows[0].focus();
  return m;
}
/** Меню листом снизу (телефон) */
function menuSheet(items, title) {
  const back = el('div', { class: 'sheet-back' });
  const sheet = el('div', { class: 'menu menu-sheet', role: 'menu' });
  sheet._back = back;
  const show = (list, name, up) => {
    sheet.innerHTML = '';
    sheet.append(el('div', { class: 'sheet-head' },
      up ? el('button', { class: 'icon-btn', type: 'button', title: 'Назад', html: icon('chevron-left'), onclick: up }) : null,
      el('span', { class: 'sheet-title', text: name || 'Меню' }),
      el('button', { class: 'icon-btn', type: 'button', title: 'Закрыть', html: icon('x'), onclick: () => closeMenus() })));
    const box = el('div', { class: 'sheet-body' });
    menuFill(box, list, 0, (row, it) => show(it.sub(), it.label, () => show(list, name, up)));
    sheet.append(box);
  };
  show(items, title, null);
  back.append(sheet);
  back.addEventListener('click', e => { if (e.target === back) closeMenus(); });
  document.body.append(back);
  openMenuEl = sheet;
}
document.addEventListener('mousedown', e => {
  if (openMenuEl && !openMenuEl._back && !openMenuEl.contains(e.target) && !openSubs.some(s => s.menu.contains(e.target)) && (!openMenuOwner || !openMenuOwner.contains(e.target))) closeMenus();
}, true);
window.addEventListener('blur', () => { if (!openMenuEl || !openMenuEl._back) closeMenus(); });
window.addEventListener('resize', () => { if (!openMenuEl || !openMenuEl._back) closeMenus(); });
// меню открыто мышью, фокус ещё в редакторе: стрелки ведут в меню, а не двигают курсор
document.addEventListener('keydown', e => {
  if (!openMenuEl || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || document.activeElement.closest('.menu')) return;
  const rows = openMenuEl.querySelectorAll('.menu-item:not(.disabled)');
  if (!rows.length) return;
  e.preventDefault(); e.stopPropagation();
  rows[e.key === 'ArrowDown' ? 0 : rows.length - 1].focus();
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && openMenuEl) { e.preventDefault(); e.stopPropagation(); closeMenus(); } }, true);

/** Строка списка как кнопка: Enter — щелчок, стрелки — соседняя строка */
function uiRowKey(e) {
  const r = e.currentTarget; if (e.target !== r) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); r.click(); return; }
  const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return;
  e.preventDefault(); const l = $$('[role="button"][tabindex="0"]', r.closest('.fif-results, .found-list, .recent-list') || r.parentElement).filter(x => x.offsetParent), n = l[l.indexOf(r) + d]; if (n) n.focus();
}

/* ---------- Буфер обмена, скачивание ---------- */
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch {
    const ta = el('textarea', { style: { position: 'fixed', opacity: '0', top: '0' } });
    ta.value = t; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { }
    ta.remove(); return ok;
  }
}
function downloadBlob(name, blob) {
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
/** Сохранить сгенерированный файл (экспорт): через диалог сохранения, если он есть, иначе скачиванием */
async function saveGenerated(name, blob, types) {
  if (window.showSaveFilePicker) {
    try {
      const opts = { suggestedName: name };
      if (types) opts.types = types;
      if (state.project && !state.project.handle.isVirtual) opts.startIn = state.project.handle;
      const h = await window.showSaveFilePicker(opts);
      const w = await h.createWritable(); await w.write(blob); await w.close();
      toast('Сохранено: ' + h.name, 'ok');
      if (state.project && !state.project.handle.isVirtual) refreshTreeSoon();
      return true;
    } catch (e) { if (e.name === 'AbortError') return false; console.warn(e); }
  }
  downloadBlob(name, blob);
  return true;
}
/** Выбор файлов через обычный input (работает во всех браузерах) */
function pickFiles({ multiple = true, accept = '', directory = false } = {}) {
  return new Promise(resolve => {
    const inp = el('input', { type: 'file', multiple: multiple || null, accept: accept || null, style: { display: 'none' } });
    if (directory) inp.webkitdirectory = true;
    inp.addEventListener('change', () => { resolve([...inp.files]); inp.remove(); });
    inp.addEventListener('cancel', () => { resolve([]); inp.remove(); });
    document.body.append(inp); inp.click();
  });
}
