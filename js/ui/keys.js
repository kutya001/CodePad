/* ============================================================
   Свои горячие клавиши: окно, где любой команде назначается сочетание.
   Хранится в settings.keys: { команда: 'Ctrl+Alt+K' }, '' — клавиша снята.
   Нажатия разбирает ui/layout.js (keysRebuild, comboOf).
   ============================================================ */
/** Сочетания, которые во вкладке браузера не доходят до страницы */
const KEYS_BROWSER = new Set(['Ctrl+N', 'Ctrl+T', 'Ctrl+W', 'Ctrl+Shift+N', 'Ctrl+Shift+T', 'Ctrl+Shift+W', 'Ctrl+Tab', 'Ctrl+Shift+Tab']);
const keysPretty = c => c ? kbd(c.split('+').map(p => KEY_PRETTY[p] || p.replace(/^Digit/, '')).join('+')) : '';
/** Можно ли назначить: с Ctrl или Alt либо функциональная клавиша */
function keysWhy(combo) {
  const p = combo.split('+'), k = p[p.length - 1];
  if (/^(Control|Shift|Alt|Meta)(Left|Right)?$/.test(k)) return 'Нажмите ещё букву, цифру или F-клавишу';
  if (!p.includes('Ctrl') && !p.includes('Alt') && !/^F\d{1,2}$/.test(k)) return 'Нужно сочетание с Ctrl или Alt либо F-клавиша: иначе не получится печатать';
  if (['Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+A', 'Ctrl+Z', 'Ctrl+Y', 'Alt+F4'].includes(combo)) return 'Это сочетание занято системой';
  return '';
}
function keysSet(id, combo) {
  const k = Object.assign({}, settings.keys);
  if (combo) for (const x in k) if (k[x] === combo) k[x] = '';
  if (combo == null) delete k[id]; else k[id] = combo;
  settings.keys = k; saveSettings(); keysRebuild(); buildMainToolbar(); renderToolbar();
}
function keysCapture(c) {
  let combo = ''; const box = el('div', { class: 'key-cap', tabindex: '0', text: 'Нажмите сочетание клавиш…' }), note = el('div', { class: 'field-hint' });
  return openModal({
    title: 'Клавиша: ' + c.label, width: 440, autofocus: false, body: el('div', null, box, note),
    onOpen: ({ box: m }) => {
      setTimeout(() => box.focus(), 50);
      m.addEventListener('keydown', e => {
        if (document.activeElement !== box || e.key === 'Escape' || e.key === 'Tab') return;
        e.preventDefault(); e.stopPropagation();
        const x = comboOf(e), why = keysWhy(x), used = !why && KEYS_NORM[x];
        combo = why ? '' : x; box.textContent = why && !/^(Control|Shift|Alt|Meta)/.test(e.key) ? keysPretty(x) : why ? 'Нажмите сочетание клавиш…' : keysPretty(x);
        note.textContent = why || (used && used !== c.id && CMD[used] ? `Сейчас это «${CMD[used].label}» — клавиша перейдёт к новой команде` : KEYS_BROWSER.has(x) ? 'Во вкладке браузера это сочетание занято, сработает в установленном приложении' : '');
      }, true);
    },
    buttons: [{ label: 'Отмена', value: null }, { label: 'Назначить', primary: true, onClick: () => combo ? combo : false }],
  });
}
function keysDialog() {
  const list = el('div', { class: 'key-list' }), q = el('input', { class: 'cp-input', type: 'search', placeholder: 'Найти команду или клавишу', spellcheck: 'false' });
  const all = Object.values(CMD).filter(c => c.label).sort((a, b) => a.label.localeCompare(b.label, 'ru'));
  const fill = () => {
    const w = q.value.trim().toLowerCase(), mine = settings.keys || {}; list.innerHTML = '';
    for (const c of all) {
      const k = keyLabel(c.id), own = Object.hasOwn(mine, c.id);
      if (w && !c.label.toLowerCase().includes(w) && !k.toLowerCase().includes(w)) continue;
      list.append(el('div', { class: 'key-row' }, el('span', { class: 'flex1', text: c.label }),
        el('button', { class: 'key-btn' + (own ? ' own' : ''), type: 'button', title: 'Назначить клавишу', text: k || 'назначить', onclick: async () => { const r = await keysCapture(c); if (r) { keysSet(c.id, r); fill(); } } }),
        own ? el('button', { class: 'icon-btn', type: 'button', title: 'Вернуть исходную', html: icon('undo'), onclick: () => { keysSet(c.id, null); fill(); } }) : k && Object.values(KEYS_NORM).includes(c.id) ? el('button', { class: 'icon-btn', type: 'button', title: 'Снять клавишу', html: icon('x'), onclick: () => { keysSet(c.id, ''); fill(); } }) : el('span', { class: 'key-gap' })));
    }
    if (!list.children.length) list.append(el('div', { class: 'cp-empty small', text: 'Ничего не найдено' }));
  };
  q.addEventListener('input', fill); fill();
  openModal({
    title: 'Настройка клавиш', width: 640, body: el('div', { class: 'key-box' }, q, list), onOpen: () => setTimeout(() => q.focus(), 50),
    buttons: [{ label: 'Вернуть все исходные', onClick: async () => { if (await confirmDialog('Горячие клавиши', 'Вернуть все клавиши к исходным?', { okLabel: 'Вернуть' })) { settings.keys = {}; saveSettings(); keysRebuild(); buildMainToolbar(); renderToolbar(); fill(); } return false; } }, { spacer: true }, { label: 'Готово', primary: true, value: null }],
  });
}
cmd('keysEdit', 'Настройка клавиш…', () => keysDialog());
