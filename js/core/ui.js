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
      if (typeof editor !== 'undefined' && editor && editor.getModel() && !$('.modal-back.show')) setTimeout(() => editor.focus(), 0);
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
let openMenuEl = null, openMenuOwner = null;
function closeMenus() {
  if (openMenuEl) { openMenuEl.remove(); openMenuEl = null; }
  if (openMenuOwner) { openMenuOwner.classList.remove('open'); openMenuOwner = null; }
}
function showMenu(items, { x = 0, y = 0, anchor = null, align = 'left', above = false, owner = null, minWidth } = {}) {
  closeMenus();
  const m = el('div', { class: 'menu', role: 'menu' });
  if (minWidth) m.style.minWidth = minWidth + 'px';
  const rows = [];
  for (const it of items) {
    if (!it) continue;
    if (it.sep) { m.append(el('div', { class: 'menu-sep' })); continue; }
    if (it.header) { m.append(el('div', { class: 'menu-header', text: it.header })); continue; }
    const row = el('button', { class: 'menu-item' + (it.disabled ? ' disabled' : '') + (it.danger ? ' danger' : ''), role: 'menuitem', type: 'button' },
      el('span', { class: 'menu-ic', html: it.checked ? icon('check') : (it.icon ? icon(it.icon) : '') }),
      it.badge ? el('span', { class: 'badge', text: it.badge, style: it.badgeColor ? { '--bc': `var(${it.badgeColor})` } : null }) : null,
      el('span', { class: 'menu-label', text: it.label }),
      el('span', { class: 'menu-key', text: it.key || '' }));
    if (it.title) row.title = it.title;
    row.addEventListener('click', e => {
      e.stopPropagation();
      if (it.disabled) return;
      closeMenus();
      if (it.run) setTimeout(() => it.run(), 0);
    });
    row.addEventListener('mouseenter', () => row.focus({ preventScroll: true }));
    m.append(row); rows.push(row);
  }
  m.addEventListener('keydown', e => {
    const i = rows.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); (rows[(i + 1) % rows.length] || rows[0]).focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); (rows[(i - 1 + rows.length) % rows.length] || rows[0]).focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeMenus(); }
  });
  document.body.append(m);
  openMenuEl = m;
  if (owner) { owner.classList.add('open'); openMenuOwner = owner; }
  const r = anchor ? anchor.getBoundingClientRect() : { left: x, right: x, top: y, bottom: y };
  const mw = m.offsetWidth, mh = m.offsetHeight, vw = innerWidth, vh = innerHeight;
  let left = align === 'right' ? r.right - mw : r.left;
  let top = above ? r.top - mh - 3 : r.bottom + 3;
  if (top + mh > vh - 4) top = Math.max(4, (anchor ? r.top : y) - mh - 3);
  if (top < 4) top = 4;
  left = clamp(left, 4, vw - mw - 4);
  m.style.left = left + 'px'; m.style.top = top + 'px';
  return m;
}
document.addEventListener('mousedown', e => {
  if (openMenuEl && !openMenuEl.contains(e.target) && (!openMenuOwner || !openMenuOwner.contains(e.target))) closeMenus();
}, true);
window.addEventListener('blur', () => closeMenus());
window.addEventListener('resize', () => closeMenus());
document.addEventListener('keydown', e => { if (e.key === 'Escape' && openMenuEl) { e.preventDefault(); e.stopPropagation(); closeMenus(); } }, true);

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
