/* ============================================================
   Визуальный конструктор HTML: точка входа, панели, команды.
   Модули: model.js (разбор и правки), kit.js/blocks.js/pages.js
   (темы, блоки, страницы), frame.js (мост в холсте), canvas.js
   (холст и запись), props.js (свойства), panels.js (библиотека,
   слои, тема, галерея). Подробнее — docs/DESIGNER.md.
   ============================================================ */
dz.asked = new Set(); dz.blocks = []; dz.panel = LS.get('dzPanel', 'library'); dz.right = LS.get('dzRight', true); dz.sheet = null;

function designInit() {
  window.addEventListener('message', dzOnMessage);
  window.addEventListener('message', dzOnLiveMessage);
  window.addEventListener('keydown', dzOnKeydown, true);
  document.addEventListener('pointerdown', e => { if (dzPopEl && !dzPopEl.contains(e.target)) dzClosePops(); }, true);
  document.addEventListener('focusout', e => { if (dzProp.stale && e.target.closest && e.target.closest('#dzProps')) setTimeout(() => { if (dzProp.stale) dzRenderProps(); }, 0); });
  IDB.get('design.blocks').then(b => { if (Array.isArray(b)) { dz.blocks = b.concat(dz.blocks); if (dzActive()) dzRenderLibrary(); } }).catch(() => { });
  cmd('designNewPage', 'Создать страницу из шаблона…', () => designNewPage());
  cmd('designGallery', 'Конструктор: готовые страницы', () => { if (state.active && state.active.type === 'html' && state.active.viewMode === 'design') designGallery(); else designNewPage(); });
  const on = f => () => { if (dzActive()) f(); };
  cmd('designLibrary', 'Конструктор: блоки', on(() => designPanel('library')), { needsTab: true });
  cmd('designLayers', 'Конструктор: слои', on(() => designPanel('layers')), { needsTab: true });
  cmd('designTheme', 'Конструктор: тема страницы', on(() => designPanel('theme')), { needsTab: true });
  cmd('designPreview', 'Конструктор: проверить в действии', on(() => designLive()), { needsTab: true });
  cmd('designShowCode', 'Конструктор: показать код выбранного', on(() => designShowCode()), { needsTab: true });
  cmd('designSaveBlock', 'Конструктор: сохранить выбранное как блок…', on(() => designSaveBlock()), { needsTab: true });
}
const dzActive = () => !!dz.tab && dz.tab === state.active && dz.tab.viewMode === 'design' && !$('#designer').hidden;

/* ---------- Вид ---------- */
function dzBuild() {
  const root = $('#designer'); if (root.children.length) return;
  const tb = (id, ic, label, title, run) => el('button', { type: 'button', class: 'dz-tb', id, title, 'aria-label': title, html: icon(ic), onclick: run }, label ? el('span', { text: label }) : null);
  const sep = () => el('i', { class: 'dz-vsep' });
  const top = el('div', { class: 'dz-top' },
    el('div', { class: 'dz-tabs', role: 'tablist' }, [['library', 'dz-blocks', 'Блоки'], ['layers', 'dz-layers', 'Слои'], ['theme', 'dz-palette', 'Тема']].map(([p, i, t]) => { const b = tb('dzTab-' + p, i, t, t, () => designPanel(dz.panel === p ? null : p)); b.dataset.panel = p; return b; })), sep(),
    tb('dzUndo', 'undo', '', 'Отменить (Ctrl+Z)', () => dzUndo(false)), tb('dzRedo', 'redo', '', 'Повторить (Ctrl+Y)', () => dzUndo(true)), el('span', { class: 'flex1' }),
    el('div', { class: 'dz-seg dz-devs', id: 'dzDevices' }, DZ_DEVICES.map(d => el('button', { type: 'button', dataset: { dev: d.id }, title: d.name + (d.id === 'desktop' ? '' : ': правки стилей действуют только на этой ширине и меньше'), 'aria-label': d.name, html: icon(d.icon), onclick: () => designDevice(d.id) }))),
    el('button', { type: 'button', class: 'dz-tb', id: 'dzZoom', title: 'Масштаб', onclick: e => { const z = v => ({ label: v ? Math.round(v * 100) + ' %' : 'По ширине окна', checked: dz.userZoom === v, run: () => dzSetZoom(v) }); showMenu([z(0), { sep: true }, z(.5), z(.75), z(1), z(1.5)], { anchor: e.currentTarget }); } }, el('span', { text: '100 %' })),
    el('span', { class: 'flex1' }),
    tb('dzPreview', 'play', 'Проверить', 'Проверить в действии: ссылки, кнопки и скрипты работают', () => designLive()), tb('dzCode', 'code', 'Код', 'Показать код выбранного элемента', () => designShowCode()),
    tb('dzMore', 'more', '', 'Ещё', e => dzMoreMenu(e.currentTarget)), sep(), tb('dzRight', 'settings', '', 'Панель свойств', () => { dz.right = !dz.right; LS.set('dzRight', dz.right); designRender('all'); }));
  const pane = (id, name) => el('div', { class: 'dz-pane', id, 'aria-label': name, hidden: true });
  const head = side => el('div', { class: 'dz-shead' }, el('b'), el('button', { type: 'button', class: 'icon-btn', title: 'Закрыть', 'aria-label': 'Закрыть', html: icon('x'), onclick: () => designPanel(null) }));
  const stage = el('div', { class: 'dz-stage', id: 'dzStage' }, el('div', { id: 'dzStageSize' }), el('button', { type: 'button', class: 'btn btn-primary dz-back', html: icon('pencil'), onclick: () => designLive(false) }, el('span', { text: 'Вернуться к правке' })));
  const layers = pane('dzLayers', 'Слои'); layers.setAttribute('role', 'tree');
  root.append(top, el('div', { class: 'dz-main' }, el('div', { class: 'dz-left', id: 'dzLeft' }, head(), pane('dzLibrary', 'Блоки'), layers, pane('dzTheme', 'Тема')), el('div', { class: 'dz-mid' }, stage, el('div', { class: 'dz-crumbs', id: 'dzCrumbs', role: 'navigation', 'aria-label': 'Путь к элементу' })), el('div', { class: 'dz-right', id: 'dzRightBox' }, head(), el('div', { class: 'dz-props', id: 'dzProps' }))),
    el('nav', { class: 'dz-bottom', id: 'dzBottom' }, [['library', 'dz-blocks', 'Блоки'], ['layers', 'dz-layers', 'Слои'], ['props', 'dz-brush', 'Стиль'], ['theme', 'dz-palette', 'Тема'], ['undo', 'undo', 'Отмена'], ['view', 'eye', 'Вид']].map(([p, i, t]) => el('button', { type: 'button', dataset: { panel: p }, html: icon(i), onclick: e => p === 'undo' ? dzUndo(false) : p === 'view' ? dzMoreMenu(e.currentTarget) : designPanel(dz.sheet === p ? null : p) }, el('span', { text: t })))));
  dzSetupLayers(layers);
  let last = ''; new ResizeObserver(() => { const k = root.clientWidth + 'x' + stage.clientWidth + 'x' + stage.clientHeight; if (k === last || root.hidden) return; last = k; dzLayout(); }).observe(stage);
  new ResizeObserver(() => { if (!root.hidden) dzLayout(); }).observe(root);
}
/** Раскладка по ширине: телефон — нижняя панель и листы, узкое окно — левая панель поверх холста */
function dzLayout() {
  const root = $('#designer'), w = root.clientWidth; if (!w) return;
  const phone = w < 640, narrow = !phone && w < 1140;
  if (narrow !== dz.narrow) { dz.narrow = narrow; if (narrow) { dz.wide = dz.panel; dz.panel = null; } else if (!dz.panel && dz.wide) dz.panel = dz.wide; if (!phone) designRender('all'); }
  if (phone !== dz.phone) { dz.phone = phone; if (phone) { dz.device = 'phone'; dz.sheet = null; } else dz.device = LS.get('dzDevice', 'desktop'); dz.userZoom = 0; designRender('all'); }
  root.classList.toggle('dz-phone', phone); root.classList.toggle('dz-narrow', narrow); root.classList.toggle('dz-tight', !phone && w < 780);
  dzFit();
}
/** Боковые панели приложения убираем на время, если холсту мало места; открыл сам — не мешаем */
function dzFocusMode(enter) {
  const key = [settings.sidebar, settings.rightPanel].join();
  if (enter) { dz.panels = key; const free = innerWidth - (settings.sidebar ? settings.sidebarW : 0) - (settings.rightPanel ? settings.rightW : 0); document.body.classList.toggle('dz-focus', innerWidth > 640 && free < 1000); }
  else if (dz.panels !== key) document.body.classList.remove('dz-focus');
}
/** Открыть панель слева (на телефоне — лист снизу); null — закрыть */
function designPanel(p) {
  if (dz.phone) dz.sheet = p; else if (p === 'props') { dz.right = true; } else { dz.panel = p; if (!dz.narrow) LS.set('dzPanel', p); }
  dzFlush(); designRender('all');
}
/** Перерисовать панели. what: 'all' — всё, 'info' — только свойства, иначе — после смены выбора или текста */
function designRender(what) {
  if (!dz.doc || !$('#dzStage')) return;
  const root = $('#designer'), left = dz.phone ? (dz.sheet === 'props' ? null : dz.sheet) : dz.panel, right = dz.phone ? dz.sheet === 'props' : dz.right;
  if (what !== 'info') {
    root.classList.toggle('has-left', !!left); root.classList.toggle('has-right', !!right);
    for (const [id, p] of [['#dzLibrary', 'library'], ['#dzLayers', 'layers'], ['#dzTheme', 'theme']]) $(id).hidden = left !== p;
    $('#dzLeft .dz-shead b').textContent = { library: 'Блоки', layers: 'Слои', theme: 'Тема страницы' }[left] || ''; $('#dzRightBox .dz-shead b').textContent = 'Стиль';
    for (const b of $$('#designer .dz-tabs button, #dzBottom button')) b.classList.toggle('on', b.dataset.panel === (dz.phone ? dz.sheet : dz.panel));
    for (const b of $$('#dzDevices button')) b.classList.toggle('on', b.dataset.dev === dz.device);
    $('#dzPreview').classList.toggle('on', dz.live); $('#dzRight').classList.toggle('on', !!right);
    const m = dz.tab.model; $('#dzUndo').disabled = !!(m.canUndo && !m.canUndo()); $('#dzRedo').disabled = !!(m.canRedo && !m.canRedo());
    if (left === 'library') dzRenderLibrary(); else if (left === 'layers') dzRenderLayers(); else if (left === 'theme') dzRenderTheme();
    dzRenderCrumbs();
  }
  if (right) dzRenderProps();
}
function dzRenderCrumbs() {
  const box = $('#dzCrumbs'); box.replaceChildren(); const chain = [];
  for (let n = dzSelNode(); n && n.id >= 0 && n.tag !== 'html'; n = n.parent) chain.unshift(n);
  const body = dzBody(dz.doc); if (!chain.length && body.id >= 0) chain.push(body);
  chain.forEach((n, i) => { if (i) box.append(el('i', { html: icon('chevron-right') })); box.append(el('button', { type: 'button', class: n.id === dz.sel ? 'on' : '', text: dzName(n.tag, dzAttr(n, 'class')), onclick: () => designSelect(n.id, { reveal: true, focus: true }) })); });
  box.scrollLeft = 1e5;
}

/* ---------- Подключение к вкладкам ---------- */
/** Показать конструктор для вкладки (вызывается при каждом applyViewLayout) */
function designShow(tab) {
  const root = $('#designer'), was = !root.hidden && dz.tab === tab; root.hidden = false;
  dzBuild(); document.body.classList.add('dz-on');
  if (was) { dzFocusMode(false); if (tab.model.getValue() !== dz.text) dzSync(tab.model.getValue()); return; }
  dzFlush(); if (dz.live) { dz.live = false; root.classList.remove('dz-live'); const f = $('#dzLive'); if (f) f.remove(); }
  const same = dz.tab === tab; dz.tab = tab; dz.cache.clear(); if (!same) { dz.sel = -1; dz.doc = null; dz.scope = 'el'; dz.state = ''; }
  dzFocusMode(true);
  if (!dz.frame) dzMakeFrame();
  dzSync(tab.model.getValue(), { fresh: true });
  dzLayout(); designRender('all');
  if (!dz.asked.has(tab.id) && dzIsBlank(dz.text)) { dz.asked.add(tab.id); setTimeout(() => { if (dzActive() && !tab.tour && !$('.modal-back') && dzIsBlank(dz.text)) designGallery(); }, 60); }
}
function designHide() {
  document.body.classList.remove('dz-focus', 'dz-on'); const root = $('#designer');
  if (root.hidden) return;
  if (dz.tab) { dzClosePops(); if (dz.tab.model && !(dz.tab.model.isDisposed && dz.tab.model.isDisposed())) { if (dz.tab === state.active) dzFlush(); else { clearTimeout(dz.timer); dzFlush(); } if (dz.editing) dzPost('finish', { n: 0 }); } }
  root.hidden = true;
}
/** Текст модели изменился не конструктором: код, ИИ, отмена, замена */
function designOnChange(tab) {
  if (dz.own || dz.tab !== tab || !dz.doc) return;
  clearTimeout(dz.syncT); dz.syncT = setTimeout(() => { if (dzActive() && tab.model.getValue() !== dz.text) { dz.pending = null; dzSync(tab.model.getValue()); if (dz.live) dzLiveBuild(); } }, 30);
}

/* ---------- Действия и меню ---------- */
function designAct(act, d = {}) {
  if (d.id != null && d.id >= 0 && d.id !== dz.sel && dzNode(d.id)) designSelect(d.id);
  switch (act) {
    case 'up': dzShift(-1); break; case 'down': dzShift(1); break; case 'dup': dzDup(); break; case 'del': dzDelete(); break;
    case 'parents': { const l = []; for (let n = dzSelNode(); n && n.id >= 0 && n.tag !== 'html'; n = n.parent) l.push(n); showMenu([{ header: 'Выбрать' }, ...l.map(n => ({ label: dzName(n.tag, dzAttr(n, 'class')), icon: dzLayerIcon(n), checked: n.id === dz.sel, run: () => designSelect(n.id, { focus: true }) }))], { x: d.x, y: d.y }); break; }
    case 'insert': dzInsertMenu(d); break;
    case 'more': dzContextMenu(d); break;
    case 'library': designPanel('library'); break;
    case 'gallery': designGallery(); break;
    case 'content': dzProp.open.content = true; designPanel('props'); if (!dz.phone) { const i = $('#dzProps [data-sec="content"] input, #dzProps [data-sec="content"] textarea'); if (i) i.focus(); } break;
  }
}
function dzInsertMenu(at) {
  const find = id => DZ_ELEMENTS.flatMap(g => g[1]).find(x => x.id === id);
  showMenu([{ header: 'Вставить рядом' }, ...['heading', 'text', 'btn', 'image', 'list', 'input', 'card', 'row', 'cols', 'divider'].map(find).map(b => ({ label: b.name, icon: b.icon, run: () => designInsertItem(b) })), { sep: true }, { label: 'Все блоки и секции…', icon: 'dz-blocks', run: () => designPanel('library') }], { x: at.x, y: at.y });
}
const DZ_WRAPS = [['Строка', 'dz-row', '<div class="ui-row">'], ['Колонка', 'dz-col', '<div class="ui-stack">'], ['Карточка', 'app-window', '<div class="ui-card">'], ['Секция', 'layout', '<section class="ui-sec">'], ['Блок', 'dz-block', '<div>'], ['Ссылка', 'link', '<a href="#">']];
function dzWrapMenu(at) {
  const n = dzSelNode(), tags = dzTags(n);
  showMenu([{ header: 'Завернуть в…' }, ...DZ_WRAPS.map(([t, i, open]) => { const tag = /<(\w+)/.exec(open)[1], ok = dzFits(n.parent, tag, [tag, ...tags]) && dzCanContain(tag, n.tag) && !(tag === 'a' && tags.some(x => /^(a|button|input|select|textarea)$/.test(x))); return { label: t, icon: i, disabled: !ok, run: () => dzEdit(tx => { const m = tx.selMark; dzEnsureCss(tx, open); return dzWrap(tx, m.node(), open); }) }; })], { x: at.x, y: at.y });
}
function dzContextMenu(at) {
  const n = dzSelNode(), page = dzRootish(n), kids = n ? dzKids(n) : [], hidden = n && dzInlineStyle(n).display === 'none';
  const it = (label, ic, run, key, o) => Object.assign({ label, icon: ic, run, key }, o);
  showMenu([
    n && !page && !n.void && !kids.some(k => !DZ_INLINE.has(k.tag) && k.tag !== 'svg') ? it('Править текст', 'pencil', () => dzPost('edit', { id: dz.sel }), 'Enter') : null,
    it('Вставить рядом…', 'plus', () => dzInsertMenu(at)), { sep: true },
    ...(page ? [it('Вставить', '', () => dzPasteNow(), 'Ctrl+V', { disabled: !dz.clip })] : [
      it('Дублировать', 'copy', dzDup, 'Ctrl+D'), it('Копировать', '', async () => { const h = dzCopy(); if (h && await copyText(h)) setStatusFlash('Элемент скопирован', 'ok'); }, 'Ctrl+C'), it('Вставить после', '', () => dzPasteNow(), 'Ctrl+V', { disabled: !dz.clip }), it('Удалить', 'trash', dzDelete, 'Del', { danger: true }), { sep: true },
      it('Выше', 'arrow-up', () => dzShift(-1), 'Alt+↑'), it('Ниже', 'arrow-down', () => dzShift(1), 'Alt+↓'), it('Выбрать контейнер', 'dz-parent', () => dzKey('Escape'), 'Esc'), { sep: true },
      it('Завернуть в…', 'dz-block', () => n.unsure ? dzRefuse() : dzWrapMenu(at)), kids.length && !/^(table|tr|ul|ol|select|svg|tbody|thead)$/.test(n.tag) ? it('Убрать обёртку', 'x', () => dzEdit((tx, x) => x.unsure || dzKids(x).some(k => !dzFits(x.parent, k.tag, dzTags(k))) ? dzRefuse() : dzUnwrap(tx, x))) : null,
      it(hidden ? 'Показать' : 'Скрыть', hidden ? 'eye' : 'dz-eye-off', () => dzToggleHide(dz.sel)), it('Сохранить как блок…', 'star', designSaveBlock), { sep: true },
      it('Показать код', 'code', () => designShowCode()), it('Изменить с ИИ…', 'sparkles', dzAskAi)]),
  ], { x: at.x, y: at.y, minWidth: 220 });
}
const dzPasteNow = () => dzPaste({ text: dz.clip });
function dzMoreMenu(anchor) {
  showMenu([
    ...(dz.phone ? [...DZ_DEVICES.map(d => ({ label: d.name, icon: d.icon, checked: dz.device === d.id, run: () => designDevice(d.id) })), { sep: true }, { label: dz.live ? 'Вернуться к правке' : 'Проверить в действии', icon: 'play', run: () => designLive() }, { label: 'Повторить', icon: 'redo', run: () => dzUndo(true) }, { label: 'Показать код', icon: 'code', run: () => designShowCode() }, { sep: true }] : []),
    { label: 'Готовые страницы…', icon: 'app-window', run: () => designGallery() }, { label: 'Сохранить выбранное как блок…', icon: 'star', disabled: dzRootish(dzSelNode()), run: () => designSaveBlock() }, { label: 'Изменить выбранное с ИИ…', icon: 'sparkles', disabled: !dzSelNode(), run: dzAskAi }, { sep: true },
    { label: 'Скачать одним файлом…', icon: 'download', run: async () => { await dzSettle(); webExportSingle(dz.tab); } }], { anchor, align: 'right', above: dz.phone });
}
/** Показать код выбранного: редактор рядом со страницей, фрагмент выделен */
async function designShowCode() {
  await dzSettle(); const n = dzSelNode(), a = n ? n.start : 0, len = n ? n.end - n.start : 0;
  setViewMode(dz.phone ? 'editor' : 'split'); setTimeout(() => revealOffset(a, len), 60);
}
async function dzAskAi() {
  await dzSettle(); const n = dzSelNode(); setViewMode('editor');
  setTimeout(() => { if (n) revealOffset(n.start, n.end - n.start); aiEditSelection(); }, 80);
}

/* ---------- Клавиши ---------- */
function dzOnKeydown(e) {
  if (!dzActive() || e.isComposing || $('.modal-back') || $('.palette-back') || openMenuEl) return;
  if (dzPopEl && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dzClosePops(); return; }
  const a = e.target; if (a && a.closest && a.closest('input:not([type=range]):not([type=checkbox]):not([type=color]),textarea,select,[contenteditable="true"],.monaco-editor')) return;
  if (a && a.closest && a.closest('#sidebar,#rightPanel')) return;
  const c = comboOf(e);
  if (/^(Enter|Space)$/.test(c) && a && a.closest && a.closest('button,summary,[role=button],a')) return;
  if (/^Arrow/.test(c) && a && a.matches && a.matches('input[type=range]')) return;
  if (c === 'Ctrl+C' || c === 'Ctrl+X') { if (getSelection().toString()) return; const h = dzCopy(); if (h) { e.preventDefault(); e.stopPropagation(); copyText(h); if (c === 'Ctrl+X') dzDelete(); else setStatusFlash('Элемент скопирован', 'ok'); } return; }
  if (c === 'Ctrl+V' && dz.clip) { e.preventDefault(); e.stopPropagation(); dzPasteNow(); return; }
  if (DZ_OWN_KEYS.includes(c)) { e.preventDefault(); e.stopPropagation(); dzKey(c); }
}
function dzKey(c) {
  const n = dzSelNode();
  if (dz.live) { if (c === 'Escape') designLive(false); return; }
  switch (c) {
    case 'Escape': if (dz.phone && dz.sheet) { designPanel(null); return; } if (n) designSelect(n.parent && n.parent.id >= 0 && n.tag !== 'body' && n.parent.tag !== 'html' ? n.parent.id : -1); return;
    case 'Delete': case 'Backspace': dzDelete(); return;
    case 'Ctrl+D': dzDup(); return;
    case 'Ctrl+Z': dzUndo(false); return; case 'Ctrl+Y': case 'Ctrl+Shift+Z': dzUndo(true); return;
    case 'Alt+ArrowUp': case 'Alt+ArrowLeft': dzShift(-1); return; case 'Alt+ArrowDown': case 'Alt+ArrowRight': dzShift(1); return;
    case 'Enter': if (n) dzPost('edit', { id: n.id, all: true }); return;
    case 'Ctrl+G': case 'Ctrl+Alt+C': case 'Ctrl+Alt+V': return;
    case 'ArrowUp': case 'ArrowDown': case 'ArrowLeft': case 'ArrowRight': {
      const body = dzBody(dz.doc), ok = k => !DZ_HEAD.has(k.tag) && !k.inert && !(DZ_INLINE.has(k.tag) && !dzClasses(k).length);
      if (!n) { const f = dzKids(body).find(ok); if (f) designSelect(f.id, { reveal: true }); return; }
      let to = null; if (c === 'ArrowLeft') to = n.tag !== 'body' && n.parent.id >= 0 && n.parent.tag !== 'html' ? n.parent : null; else if (c === 'ArrowRight') to = n.tag === 'svg' ? null : dzKids(n).find(ok);
      else if (n.tag !== 'body') { const s = dzKids(n.parent).filter(k => ok(k) || k === n); to = s[s.indexOf(n) + (c === 'ArrowUp' ? -1 : 1)]; }
      if (to) designSelect(to.id, { reveal: true }); return;
    }
  }
  const id = KEYS_NORM[c]; if (id) (async () => { await dzSettle(); runCmd(id); })();
}
