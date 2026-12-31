/* ============================================================
   Надстройки Excel и другие файлы Office с макросами: разложить
   в проект, показать связи (лента → макросы → вызовы), собрать
   обратно и обновить из файла. Формат — fs/office.js и fs/ovba.js,
   анализ — lang/vba-links.js.
   ============================================================ */
const adn = { G: null, title: '', man: null, tab: 'links', sel: null, depth: LS.get('adnDepth', 2), q: '', open: new Set(), el: null, urls: [], forms: new Map(), images: new Map(), form: '', zoom: 1, busy: false, again: false, mobList: true, rec: null, outside: false, told: new Set(), hold: new Set(), rev: 0 };
/** Работа с файлом надстройки: пока она идёт, проект не закрывается (closeProject ждёт) */
async function adnHold(fn) { const p = fn(); adn.hold.add(p); try { return await p; } finally { adn.hold.delete(p); } }
const ADN_UI = { ribbon: ['Лента', '--c-ai'], form: ['Формы', '--c-html'], sheet: ['Листы', '--c-md'], key: ['Клавиши', '--c-json'], event: ['События', '--c-css'] };
const ADN_KIND = { bas: ['Модуль', '--c-vba', 'code'], cls: ['Класс', '--c-css', 'package'], frm: ['Форма', '--c-html', 'app-window'], doc: ['Книга/лист', '--c-md', 'grid'] };
const ADN_CTL = { CommandButton: 'Кнопка', TextBox: 'Поле ввода', ComboBox: 'Поле со списком', ListBox: 'Список', CheckBox: 'Флажок', OptionButton: 'Переключатель', ToggleButton: 'Кнопка-переключатель', Label: 'Надпись', Frame: 'Рамка', MultiPage: 'Вкладки', TabStrip: 'Полоса вкладок', Image: 'Картинка', SpinButton: 'Счётчик', ScrollBar: 'Полоса прокрутки', Form: 'Страница' };
const adnTicker = name => ({ xlam: 'надстройку', ppam: 'надстройку' }[extOf(name)] || 'файл');

/* ---------- Проект надстройки ---------- */
/** При смене проекта: есть ли в нём addin.json — тогда над деревом показываем кнопки надстройки */
function addinOnProjectChange() {
  if (adn.el && !adn.el.hidden) adnClose();
  adkHide(false); adk.sel = null; adk.rib = ''; adk.open.clear();
  adn.rec = null; adn.outside = false; adn.G = null; adn.src = null; adn.man = null; adn.sel = null; adn.open.clear();
  const p = state.project; if (!p) return;
  p.addin = !!(p.root.children || []).some(n => n.name === OFFICE_MANIFEST && n.kind === 'file');
  if (p.addin && LS.get('adnDock', true)) setTimeout(() => { if (state.project === p && !adk.on && !adn.busy) adkShow(); }, 300); // панель закрывают кнопкой ×, выбор помним
}
const adnIs = () => !!(state.project && state.project.addin);
function adnTreeBar() {
  if (!adnIs()) return null;
  const b = (cmd, ic, text, title) => el('button', { class: 'btn btn-sm', type: 'button', title, html: icon(ic) + `<span>${text}</span>`, onclick: () => runCmd(cmd) });
  return el('div', { class: 'adn-bar' }, b('addinEdit', 'layout', 'Редактор надстройки', 'Лента, свойства кнопок, модули и код в одном окне'),    el('button', { class: 'icon-btn', type: 'button', title: 'Ещё: собрать, обновить из Excel, добавить ленту', html: icon('more'), onclick: e => { const r = e.currentTarget.getBoundingClientRect(); showMenu([mi('addinLinks', { icon: 'network' }), mi('addinBuild', { icon: 'package' }), mi('addinRefresh', { icon: 'refresh' }), mi('addinRibbon', { icon: 'layout' }), mi('addinReport', { icon: 'file' })], { x: r.left, y: r.bottom + 4 }); } }));
}
const adnKey = () => 'addin:' + state.project.id;

/* ---------- Открыть и разложить ---------- */
async function addinOpenDialog(ask = false) {
  if (window.showOpenFilePicker) {
    try {
      const [h] = await window.showOpenFilePicker({ id: 'codepad-addin', types: [{ description: 'Файлы Office с макросами', accept: { 'application/vnd.ms-excel.addin.macroEnabled.12': ['.xlam', '.xlsm', '.xlsb', '.xltm', '.xlsx', '.docm', '.dotm', '.pptm', '.ppam'] } }] });
      await addinOpenFile(await h.getFile(), h, ask);
    } catch (e) { if (e.name !== 'AbortError') toast('Не удалось открыть файл: ' + e.message, 'error'); }
    return;
  }
  const [f] = await pickFiles({ multiple: false, accept: [...OFFICE_EXT].map(x => '.' + x).join(',') });
  if (f) await addinOpenFile(f, null, ask);
}
/** Уже разложенный ранее этот же файл → запись недавнего проекта */
async function adnKnown(file, handle) {
  const recent = await getRecent();
  for (const [k, v] of await IDB.entries('addin:')) {
    const r = v && recent.find(x => 'addin:' + x.id === k); if (!r) continue;
    let same = false;
    if (handle && v.handle) { try { same = await v.handle.isSameEntry(handle); } catch { /* другой файл */ } } else same = v.name === file.name;
    if (same) return Object.assign({ rec: v, exact: !!(handle && v.handle) }, r);
  }
  return null;
}
/** Открыть надстройку как документ: без вопросов, если их нет; ask — спросить имя и место */
async function addinOpenFile(file, handle = null, ask = false) {
  if (adn.busy) return;
  adn.busy = true;
  try {
    if (handle && handle.isVirtual) handle = null; // копия внутри проекта браузера — не внешний файл
    const known = await adnKnown(file, handle);
    if (known) {
      const cur = state.project && state.project.id === known.id;
      const r = known.exact && !ask ? 'open' : await choiceDialog('Этот файл уже открывали', `«${file.name}» уже есть в проекте «${known.name}»${cur ? ' — он открыт' : ''}. Продолжить в нём или открыть как новый?`,
        [{ label: 'Отмена', value: null }, { spacer: true }, { label: 'Как новый', value: 'new' }, { label: 'Продолжить', value: 'open', primary: true }]);
      if (!r) return;
      if (r === 'open') { if (!cur) await openRecentProject(known);
        if (handle && !known.exact && adnIs()) { // раньше файл открыли без права записи — запоминаем, куда писать
          const v = (await IDB.get(adnKey())) || {}, was = await adnRaw(OFFICE_SRC + file.name), same = was && bytesEqual(was, new Uint8Array(await file.arrayBuffer()));
          Object.assign(v, { handle, name: file.name, lm: same ? file.lastModified : 1 }); await IDB.set(adnKey(), v); adn.rec = v; adn.outside = !same;
        }
        if (adnIs()) await adkShow(); return; }
    }
    setStatusFlash('Открываю ' + file.name + '…', 'info');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { files, info } = await officeSplit(bytes, file.name);
    // вопросы — только когда есть о чём спросить
    const plain = !ask && !info.vbaError && (info.hasVba || info.ribbons);
    const res = plain ? { name: projectNameFree(stemOf(file.name), await VFS.list()), where: 'browser' } : await adnSplitDialog(file, info, ask);
    if (!res) return;
    let h;
    const map = {}; for (const f of files) map[f.path] = f.data;
    map['README.md'] = new TextEncoder().encode(adnReadme(file.name, info));
    if (res.where === 'disk') {
      const parent = await window.showDirectoryPicker({ id: 'codepad-new', mode: 'readwrite' }).catch(e => { if (e.name === 'AbortError') return null; throw e; });
      if (!parent) return;
      if (await entryExists(parent, res.name)) { toast(`В этой папке уже есть «${res.name}» — выберите другое имя`, 'warn', 5000); return; }
      h = await parent.getDirectoryHandle(res.name, { create: true });
      for (const [p, b] of Object.entries(map)) await writeFileAt(h, p, b);
    } else {
      const id = await VFS.create(res.name, map, { template: 'addin', dirs: [] });
      h = await VFS.open(id);
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
    }
    await openProject(h, { restore: false, quiet: true });
    if (!state.project || !(await state.project.handle.isSameEntry(h))) return; // прежний проект не закрыли
    await IDB.set(adnKey(), { name: file.name, handle, lm: file.lastModified });
    if (info.hasVba) { await expandPath('Макросы', true); renderTree(); }
    toast(handle ? `Открыто: ${file.name}. ${document.body.classList.contains('phone') ? 'Кнопка «Сохранить»' : kbd('Ctrl+S')} сохраняет правки прямо в этот файл` : `Открыто: ${file.name}. Готовый файл — кнопка «Скачать» справа вверху`, 'ok', 4500);
    if (info.locked) toast('Проект VBA защищён паролем — защита останется и в сохранённом файле', 'info', 5000);
    if (info.signed) toast('Макросы подписаны: после правки кода подпись придётся поставить заново', 'warn', 6000);
    await adkShow();
  } catch (e) { toast(`Не удалось разложить «${file.name}»: ${e.message}`, 'error', 9000); }
  finally { adn.busy = false; }
}
function adnInfoText(i) {
  const l = [];
  if (i.modules) l.push(`${i.modules} ${plural(i.modules, 'модуль', 'модуля', 'модулей')}`);
  if (i.classes) l.push(`${i.classes} ${plural(i.classes, 'класс', 'класса', 'классов')}`);
  if (i.forms) l.push(`${i.forms} ${plural(i.forms, 'форма', 'формы', 'форм')}`);
  if (i.docs) l.push(`${i.docs} ${plural(i.docs, 'модуль', 'модуля', 'модулей')} книги и листов`);
  l.push(i.ribbons ? 'лента' : 'без своей ленты', `${i.parts} ${plural(i.parts, 'часть', 'части', 'частей')} файла`);
  return l.join(', ');
}
async function adnSplitDialog(file, info, disk) {
  const name = el('input', { class: 'cp-input', type: 'text', spellcheck: 'false', autocomplete: 'off' }), err = el('div', { class: 'field-err' });
  name.value = projectNameFree(stemOf(file.name), await VFS.list());
  let where = hasFS && disk ? 'disk' : 'browser';
  const row = el('div', { class: 'loc-row' });
  for (const [id, t, d, off] of [['browser', 'В браузере', 'Без лишних файлов на диске. Готовую надстройку можно скачать или записать на место.'], ['disk', 'В папке на компьютере', hasFS ? 'Удобно для Git: каждый модуль — отдельный файл.' : 'Нужен Chrome или Edge', !hasFS]]) {
    const l = el('label', { class: 'loc' + (where === id ? ' on' : ''), style: off ? { opacity: .5, pointerEvents: 'none' } : null }, el('input', { type: 'radio', name: 'adnloc', value: id, checked: where === id || null, disabled: off || null }), el('div', null, el('b', { text: t }), el('span', { text: d })));
    l.querySelector('input').addEventListener('change', () => { where = id; $$('.loc', row).forEach(x => x.classList.toggle('on', x.querySelector('input').checked)); });
    row.append(l);
  }
  const notes = el('ul', { class: 'adn-notes' }), note = t => notes.append(el('li', { text: t }));
  if (info.vbaError) note('Макросы прочитать не удалось: ' + info.vbaError + '. Остальные части разложим.');
  else if (!info.hasVba) note('Макросов в файле нет — будут только XML-части.');
  if (info.locked) note('Проект VBA защищён паролем. Защита останется в собранном файле.');
  if (info.signed) note('Макросы подписаны. После правок кода подпись придётся поставить заново.');
  return openModal({
    title: 'Разложить ' + adnTicker(file.name), width: 560, autofocus: false,
    body: el('div', null, el('div', { class: 'adn-sum' }, el('b', { text: file.name }), el('span', { text: adnInfoText(info) })), notes.children.length ? notes : null,
      el('label', { class: 'field-label', text: 'Название проекта' }), name, err, el('label', { class: 'field-label', text: 'Где хранить' }), row),
    buttons: [{ label: 'Отмена', value: null }, { label: 'Разложить', primary: true, onClick: () => { const v = name.value.trim(), m = validateName(v); if (m) { err.textContent = m; name.focus(); return false; } return { name: v, where }; } }],
  });
}
function adnReadme(name, i) {
  return `# ${name}

Файл Office, разложенный в проект CodePad: ${adnInfoText(i)}.

| Папка | Что внутри |
|---|---|
| \`Макросы/\` | код VBA: \`Модули\` (.bas), \`Классы\` (.cls), \`Формы\` (.frm), \`Книга\` (книга и листы) |
| \`Лента/\` | \`customUI*.xml\` — вкладки и кнопки, \`images\` — их картинки |
| \`Пакет/\` | остальные части файла без изменений |
| \`Исходник/\` | последняя версия файла и резервные копии |
| \`addin.json\` | описание для сборки — не удалять |

- Новый модуль — новый файл \`.bas\` в \`Макросы/Модули\` или \`.cls\` в \`Макросы/Классы\`. Удалили файл — модуль исчезнет из надстройки (кроме модулей книги и листов: они живут вместе с листами).
- Расположение элементов формы меняется в Excel; здесь — код формы.
- Собрать файл: меню «Проект → Надстройка Excel → Собрать файл».
`;
}

/* ---------- Анализ ---------- */
/** Все файлы проекта (или открытые вкладки VBA) → граф связей */
async function adnLoad() {
  const src = { modules: [], ribbons: [], parts: [], book: '' };
  adn.forms = new Map(); adn.images = new Map(); adn.man = null;
  for (const u of adn.urls.splice(0)) URL.revokeObjectURL(u);
  if (state.project) {
    const list = await getFileIndex(), has = new Set(list.map(f => f.path));
    let vba = '';
    if (has.has(OFFICE_MANIFEST)) { try { adn.man = officeManifest(await readProjectText(OFFICE_MANIFEST)); vba = adn.man.vba ? OFFICE_PKG + adn.man.vba : ''; } catch (e) { toast(e.message, 'warn', 5000); } }
    const docs = new Set();
    if (vba && has.has(vba)) try { for (const m of vbaProjectRead(await readProjectBytes(vba)).modules) { if (m.form) adn.forms.set(m.name.toLowerCase(), m.form); if (m.kind === 'doc') docs.add(m.name.toLowerCase()); } } catch { /* формы без эскиза */ }
    let room = 16e6;
    for (const f of list) {
      const ext = extOf(f.name), p = f.path;
      if (/^(bas|cls|frm)$/.test(ext) && (!adn.man || p.startsWith(OFFICE_CODE))) {
        const text = await readProjectText(p); if (text == null) continue;
        const name = (/^Attribute\s+VB_Name\s*=\s*"([^"]*)"/im.exec(text) || [])[1] || stemOf(f.name);
        src.modules.push({ path: p, name, text, kind: ext !== 'cls' ? ext : docs.has(name.toLowerCase()) || /^Attribute\s+VB_Base\s*=\s*"0\{0002(08|09)/im.test(text) ? 'doc' : 'cls', form: ext === 'frm' ? adn.forms.get(name.toLowerCase()) || null : null });
      } else if (ext === 'xml' && (adn.man ? new RegExp('^' + OFFICE_UI + '[^/]+$').test(p) : !p.startsWith(OFFICE_SRC) && /^customUI\w*\.xml$/i.test(f.name))) src.ribbons.push({ path: p, text: (await readProjectText(p)) || '' });
      else if (/^Пакет\/(xl|word|ppt)\/(worksheets|drawings)\/[^/]+\.(xml|vml)$/.test(p) && room > 0) { const t = await readProjectText(p); room -= t ? t.length : 0; if (t && /macro=|FmlaMacro|<f[ >]/.test(t)) src.parts.push({ path: p, text: t }); }
      else if (p.startsWith(OFFICE_UI) && OFFICE_IMG[ext]) adn.images.set(p, f);
    }
    adn.title = adn.man ? adn.man.file : state.project.name; if (adn.man) src.book = adn.man.file;
  } else {
    for (const t of state.tabs) if (t.type === 'vba') { const text = t.model.getValue(); src.modules.push({ path: t.name, name: (/^Attribute\s+VB_Name\s*=\s*"([^"]*)"/im.exec(text) || [])[1] || stemOf(t.name), text, kind: { cls: 'cls', frm: 'frm' }[extOf(t.name)] || 'bas', form: null }); }
    adn.title = 'Открытые модули';
  }
  adn.src = src; adn.G = vbaLinks(src);
  if (adn.sel && !adn.G.nodes.has(adn.sel)) adn.sel = null;
  return adn.G;
}

/** Быстро: тот же состав файлов, тексты — из открытых вкладок */
async function adnSoft() {
  if (!adn.src || !state.project) return adnLoad();
  for (const x of [...adn.src.modules, ...adn.src.ribbons]) {
    const t = findTabByPath(x.path); if (!t) continue;
    x.text = t.model.getValue(); if (x.name) x.name = (/^Attribute\s+VB_Name\s*=\s*"([^"]*)"/im.exec(x.text) || [])[1] || stemOf(baseName(x.path));
  }
  return adn.G = vbaLinks(adn.src);
}

/* ---------- Окно «Связи» ---------- */
async function adnShow({ sel = null, tab = null } = {}) {
  await adnLoad();
  if (!adn.G.nodes.size && !adn.G.ribbons.length) { toast(state.project ? 'В проекте нет модулей VBA и ленты. Откройте .xlam: Проект → Надстройка Excel' : 'Откройте надстройку .xlam или модули VBA', 'info', 4500); return; }
  if (!adn.el) adnBuildWindow();
  adn.el.hidden = false; document.body.classList.add('adn-open');
  if (sel) { adn.sel = sel; adn.mobList = false; } else adn.mobList = !adn.sel && !tab;
  adn.tab = tab || (sel ? 'links' : adn.G.ribbons.length && adn.G.ribbons[0].root && !adn.sel ? 'ribbon' : adn.sel ? 'links' : 'map');
  if (!sel && !tab && document.body.classList.contains('phone')) adn.mobList = false;
  adnRender();
  adn.el.focus();
}
function adnClose() { if (!adn.el) return; adn.el.hidden = true; document.body.classList.remove('adn-open'); if (editor && editor.getModel() && !document.body.classList.contains('phone')) editor.focus(); }
function adnBuildWindow() {
  adn.el = el('div', { class: 'adn', hidden: true, tabindex: '-1', role: 'dialog', 'aria-label': 'Связи надстройки' },
    el('div', { class: 'adn-head' }), el('div', { class: 'adn-body' },
      el('aside', { class: 'adn-side' }, el('input', { class: 'cp-input adn-q', type: 'search', placeholder: 'Найти кнопку, макрос, модуль…', 'aria-label': 'Поиск', oninput: debounce(e => { adn.q = e.target.value.trim(); adnRenderList(); }, 120) }), el('div', { class: 'adn-list' })),
      el('div', { class: 'adn-main' })));
  document.body.append(adn.el);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || adn.el.hidden || e.defaultPrevented || $('.modal-back') || $('.menu')) return;
    e.preventDefault(); e.stopPropagation(); adnClose();
  });
}
/** Из окна связей — в совмещённый режим, с тем же элементом */
function adnToDock() {
  const n = adn.sel && adn.G.nodes.get(adn.sel); let sel = null;
  if (n && n.ui === 'ribbon') { const R = adn.G.ribbons.find(r => r.path === n.path); adk.rib = n.path; ribWalk(R.root, (x, p) => { if (x.nodeId === n.id) sel = p; }); }
  return adkShow({ sel, form: n && (n.ui === 'form' ? n.module : n.kind === 'frm' ? n.name : '').toLowerCase() });
}
const adnSetTab = t => { adn.tab = t; adn.mobList = false; adnRender(); };
function adnSelect(id) { adn.sel = id; adn.tab = 'links'; adn.mobList = false; adnRender(); }
function adnRender() {
  const G = adn.G, head = $('.adn-head', adn.el), bad = G.problems.filter(p => p.level !== 'info').length;
  adn.el.classList.toggle('list', adn.mobList);
  head.innerHTML = '';
  const tabs = [['links', 'network', 'Связи'], ['map', 'erd', 'Карта'], G.ribbons.length ? ['ribbon', 'layout', 'Лента'] : null, G.modules.some(m => m.kind === 'frm') ? ['forms', 'app-window', 'Формы'] : null, ['check', 'shield', 'Проверка']].filter(Boolean);
  const seg = el('div', { class: 'segment', role: 'tablist' });
  for (const [id, ic, t] of tabs) seg.append(el('button', { class: 'seg-btn' + (adn.tab === id ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': adn.tab === id ? 'true' : 'false', dataset: { tab: id }, html: icon(ic) + `<span>${t}</span>` + (id === 'check' && bad ? `<i class="adn-cnt">${bad}</i>` : ''), onclick: () => adnSetTab(id) }));
  head.append(el('button', { class: 'icon-btn adn-tolist', type: 'button', title: 'Список элементов', html: icon('list'), onclick: () => { adn.mobList = !adn.mobList; adn.el.classList.toggle('list', adn.mobList); } }),
    el('span', { class: 'adn-title', title: adn.title }, el('b', { text: adn.title })), seg, el('div', { class: 'flex1' }),
    state.project ? el('button', { class: 'btn btn-sm', type: 'button', title: 'Лента, свойства, модули и код в одном окне', html: icon('layout') + '<span>Лента + код</span>', onclick: adnToDock }) : null,
    adnIs() ? el('button', { class: 'btn btn-sm btn-primary adn-build', type: 'button', title: 'Записать правки в файл Excel', html: icon('save') + '<span>Сохранить</span>', onclick: () => runCmd('addinSave') }) : null,
    el('button', { class: 'icon-btn', type: 'button', title: 'Ещё', html: icon('more'), onclick: e => { const r = e.currentTarget.getBoundingClientRect(); showMenu([{ label: 'Перечитать проект', icon: 'refresh', run: async () => { await adnLoad(); adnRender(); } }, mi('addinReport', { icon: 'file' }), adnIs() ? mi('addinRefresh', { icon: 'hard-drive' }) : null, adnIs() ? mi('addinRibbon', { icon: 'layout' }) : null], { x: r.left, y: r.bottom + 4 }); } }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Закрыть (Esc)', html: icon('x'), onclick: adnClose }));
  adnRenderList(); adnRenderMain();
}

/* --- список слева --- */
function adnRow(n, { depth = 0, meta = '' } = {}) {
  const [c, t] = adnLook(n);
  const r = el('button', { class: 'adn-row' + (adn.sel === n.id ? ' sel' : '') + (n.dead ? ' dead' : ''), type: 'button', style: { paddingLeft: 8 + depth * 14 + 'px', '--bc': `var(${c})` }, title: t + (n.path ? '\n' + n.path : '') },
    el('span', { class: 'adn-dot' }), el('span', { class: 'adn-nm', text: n.label }), meta ? el('span', { class: 'adn-meta', text: meta }) : null);
  r.addEventListener('click', () => adnSelect(n.id));
  return r;
}
/** Цвет и подпись вида узла */
function adnLook(n) {
  if (n.type === 'ctl') return [ADN_UI[n.ui][1], ADN_CTL[n.kind] || n.kind];
  const k = ADN_KIND[n.type === 'mod' ? n.kind : n.modKind];
  return n.type === 'mod' ? [k[1], k[0]] : [k[1], `${n.scope} ${n.kind}`];
}
function adnRenderList() {
  const box = $('.adn-list', adn.el), G = adn.G, words = adn.q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = n => words.every(w => (n.label + ' ' + (n.name || '') + ' ' + (n.group || '') + ' ' + (n.module || '')).toLowerCase().includes(w));
  box.innerHTML = '';
  const groups = new Map();
  const put = (key, title, color, ic) => { if (!groups.has(key)) groups.set(key, { key, title, color, ic, rows: [] }); return groups.get(key); };
  for (const n of G.nodes.values()) if (n.type === 'ctl' && n.ui !== 'form') put('ui:' + n.ui, ADN_UI[n.ui][0], ADN_UI[n.ui][1], { ribbon: 'layout', sheet: 'grid', key: 'keyboard', event: 'zap' }[n.ui]).rows.push(n);
  for (const M of [...G.modules].sort((a, b) => 'frm,bas,cls,doc'.indexOf(a.kind) - 'frm,bas,cls,doc'.indexOf(b.kind) || a.name.localeCompare(b.name))) {
    const [, color, ic] = ADN_KIND[M.kind], g = put(M.id, M.name, color, ic); g.mod = M; g.rows.push(...M.procs.values());
  }
  let shown = 0;
  for (const g of groups.values()) {
    const whole = words.length && g.mod && hit(g.mod), rows = words.length && !whole ? g.rows.filter(hit) : g.rows;
    if (words.length && !rows.length && !whole) continue;
    if (!g.mod && !rows.length) continue;
    const cur = g.rows.some(n => n.id === adn.sel), open = words.length || cur || adn.open.has(g.key) || g.key === 'ui:ribbon'; shown++;
    const h = el('button', { class: 'adn-grp' + (open ? ' open' : '') + (g.mod && adn.sel === g.mod.id ? ' sel' : ''), type: 'button', 'aria-expanded': open ? 'true' : 'false', style: { '--bc': `var(${g.color})` }, html: icon('chevron-right') + icon(g.ic) },
      el('span', { class: 'adn-nm', text: g.title }), el('span', { class: 'adn-meta', text: rows.length || '' }));
    h.addEventListener('click', () => { const was = adn.open.has(g.key); if (was && (!g.mod || adn.sel === g.mod.id)) adn.open.delete(g.key); else adn.open.add(g.key); if (g.mod) adnSelect(g.mod.id); else adnRenderList(); });
    box.append(h);
    if (open) for (const n of rows.slice(0, 400)) box.append(adnRow(n, { depth: 1, meta: n.type === 'ctl' ? n.group : n.entry === 'ribbon' ? 'лента' : n.entry === 'event' ? 'событие' : n.dead ? 'нет вызовов' : '' }));
  }
  if (!shown) box.append(el('div', { class: 'adn-none', text: 'Ничего не найдено' }));
  const s = $('.sel', box); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' });
}

/* --- рабочая область --- */
function adnRenderMain() {
  const main = $('.adn-main', adn.el); main.innerHTML = '';
  ({ links: adnViewLinks, map: adnViewMap, ribbon: adnViewRibbon, forms: adnViewForms, check: adnViewCheck }[adn.tab] || adnViewMap)(main);
}
async function adnGoto(path, line) {
  adnClose();
  const t = state.project ? await openFileByPath(path) : state.tabs.find(x => x.name === path);
  if (t && !state.project) activateTab(t);
  if (t) { revealLine(line || 1, true); pwaAfterOpen(); }
}
/** Схема из столбцов: прямоугольники и стрелки. box(id) → { title, sub, color, cls } */
function adnGraph(host, cols, edges, { box, pick, center = -1 }) {
  const fit = host.clientWidth ? (host.clientWidth - 32) / cols.length : 282; // тесно — узлы и промежутки уже
  const W = clamp(Math.round(fit * .76), 150, 208), GX = clamp(Math.round(fit - W), 40, 74), H = 46, GY = 12, pos = new Map(), tall = Math.max(...cols.map(c => c.length));
  const h = tall * (H + GY) + 24, w = cols.length * (W + GX) - GX + 32;
  const wrap = el('div', { class: 'adn-graph' }), area = el('div', { class: 'adn-area', style: { width: w + 'px', height: h + 'px' } });
  cols.forEach((c, i) => { const top = (h - c.length * (H + GY) + GY) / 2; c.forEach((id, k) => pos.set(id, { x: 16 + i * (W + GX), y: top + k * (H + GY), col: i })); });
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', w); svg.setAttribute('height', h);
  svg.innerHTML = '<defs><marker id="adnArr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0 8 4 0 8z" fill="context-stroke"/></marker></defs>';
  const lines = [];
  for (const e of edges) {
    const a = pos.get(e.from), b = pos.get(e.to); if (!a || !b) continue;
    const p = document.createElementNS(NS, 'path'), y1 = a.y + H / 2, y2 = b.y + H / 2; let d;
    if (b.col > a.col) { const x1 = a.x + W, x2 = b.x - 2, c = Math.max(34, (x2 - x1) / 2); d = `M${x1} ${y1}C${x1 + c} ${y1} ${x2 - c} ${y2} ${x2} ${y2}`; }
    else if (b.col === a.col) { const x = a.x + W; d = `M${x} ${y1}C${x + 46} ${y1} ${x + 46} ${y2} ${x + 2} ${y2}`; }
    else { const x1 = a.x, x2 = b.x + W + 2, c = Math.max(34, (x1 - x2) / 2); d = `M${x1} ${y1}C${x1 - c} ${y1 + 26} ${x2 + c} ${y2 + 26} ${x2} ${y2}`; }
    p.setAttribute('d', d); p.setAttribute('class', 'adn-edge k-' + (e.kind || 'sum')); p.setAttribute('marker-end', 'url(#adnArr)');
    if (e.n) p.style.strokeWidth = Math.min(5, 1 + Math.log2(e.n)) + 'px';
    const t = document.createElementNS(NS, 'title'); t.textContent = e.n ? `Связей: ${e.n}` : `${VL_EDGE[e.kind] || ''}${e.label ? ' · ' + e.label : ''}${e.line ? ' · строка ' + e.line : ''}`; p.append(t);
    svg.append(p); lines.push([e, p]);
  }
  area.append(svg);
  const hover = id => { area.classList.toggle('hover', !!id); for (const [e, p] of lines) p.classList.toggle('on', e.from === id || e.to === id); };
  for (const [id, p] of pos) {
    const b = box(id), n = el('button', { class: 'adn-box ' + (b.cls || ''), type: 'button', title: b.tip || b.title, style: { left: p.x + 'px', top: p.y + 'px', width: W + 'px', height: H + 'px', '--bc': `var(${b.color})` } }, el('b', { text: b.title }), el('span', { text: b.sub || '' }));
    n.addEventListener('click', () => pick(id));
    n.addEventListener('dblclick', () => { const x = adn.G.nodes.get(id); if (x && x.path) adnGoto(x.path, x.line); });
    n.addEventListener('mouseenter', () => hover(id)); n.addEventListener('mouseleave', () => hover(null)); n.addEventListener('focus', () => hover(id)); n.addEventListener('blur', () => hover(null));
    area.append(n);
  }
  wrap.append(area); host.append(wrap);
  adnPan(wrap);
  const mid = center >= 0 && cols[center] ? pos.get(cols[center][0]) : null;
  if (mid) requestAnimationFrame(() => { wrap.scrollLeft = mid.x + W / 2 - wrap.clientWidth / 2; wrap.scrollTop = mid.y + H / 2 - wrap.clientHeight / 2; });
  return wrap;
}
/** Двигать схему мышью за пустое место */
function adnPan(w) {
  w.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button || e.target.closest('.adn-box')) return;
    const x = e.clientX, y = e.clientY, l = w.scrollLeft, t = w.scrollTop, mv = ev => { w.scrollLeft = l - ev.clientX + x; w.scrollTop = t - ev.clientY + y; }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); w.classList.remove('drag'); };
    w.classList.add('drag'); addEventListener('pointermove', mv); addEventListener('pointerup', up);
  });
}
const adnBoxOf = id => {
  const n = adn.G.nodes.get(id), [color, kind] = adnLook(n);
  return { title: n.label, color, cls: (n.id === adn.sel ? 'cur ' : '') + (n.type === 'ctl' ? 'ui' : n.type) + (n.dead ? ' dead' : ''), sub: n.type === 'proc' ? n.module : n.type === 'mod' ? kind : [kind, n.group].filter(Boolean).join(' · '), tip: `${n.label}\n${kind}${n.path ? '\n' + n.path + ':' + n.line : ''}` };
};

function adnViewLinks(main) {
  const G = adn.G, n = adn.sel && G.nodes.get(adn.sel);
  if (!n) { main.append(el('div', { class: 'adn-empty' }, el('div', { html: icon('network') }), el('b', { text: 'Выберите кнопку, форму или макрос' }), el('span', { text: 'В списке — всё, что есть в надстройке. Здесь появится, кто его вызывает и что вызывает он.' }), el('button', { class: 'btn adn-phone', type: 'button', html: icon('list') + '<span>Показать список</span>', onclick: () => { adn.mobList = true; adn.el.classList.add('list'); } }))); return; }
  const [color, kind] = adnLook(n), probs = G.problems.filter(p => p.node === n.id || p.from === n.id || (n.type === 'proc' && p.path === n.path && n.spans.some(([a, b]) => p.line > a && p.line <= (b == null ? 1e9 : b) + 1)));
  const info = el('div', { class: 'adn-info', style: { '--bc': `var(${color})` } },
    el('div', { class: 'adn-info-main' }, el('span', { class: 'adn-kind', text: kind }), el('b', { text: n.type === 'proc' ? `${n.module}.${n.name}` : n.label }), n.type === 'proc' && n.params.length ? el('code', { text: `(${n.params.join(', ')})` }) : null, n.type === 'ctl' && n.name && n.name !== n.label ? el('code', { text: n.name }) : null),
    el('div', { class: 'adn-info-act' },
      el('button', { class: 'btn btn-sm btn-primary', type: 'button', html: icon(n.ui === 'ribbon' ? 'layout' : 'code') + `<span>${n.ui === 'ribbon' ? 'Открыть XML' : 'Открыть код'}</span>`, title: `${n.path}, строка ${n.line}`, onclick: () => adnGoto(n.path, n.line) }),
      n.ui === 'form' || (n.type === 'mod' && n.kind === 'frm') ? el('button', { class: 'btn btn-sm', type: 'button', html: icon('app-window') + '<span>Форма</span>', onclick: () => { adn.form = (n.module || n.name).toLowerCase(); adnSetTab('forms'); } }) : null,
      adnDepth()));
  main.append(info);
  for (const p of probs) main.append(adnProblem(p));
  if (n.callbacks) for (const c of n.callbacks) if (c.to) { const m = G.nodes.get(c.to); info.append(el('button', { class: 'adn-cb', type: 'button', onclick: () => adnGoto(m.path, m.line), title: 'Открыть макрос' }, el('i', { text: c.attr }), ' → ' + m.module + '.' + m.name)); }
  let view;
  if (n.type === 'mod') { // модуль: его процедуры в середине, соседи — по бокам
    const M = G.modules.find(m => m.id === n.id), own = [...M.procs.values()].map(p => p.id), set = new Set([n.id, ...own]);
    const left = new Set(), right = new Set(); for (const e of G.edges) { if (set.has(e.to) && !set.has(e.from)) left.add(e.from); if (set.has(e.from) && !set.has(e.to)) right.add(e.to); }
    for (const x of left) right.delete(x);
    const cap = 80, cols = [[...left].slice(0, cap), [n.id, ...own].slice(0, cap), [...right].slice(0, cap)], center = left.size ? 1 : 0;
    view = { cols: cols.filter(c => c.length), center, edges: G.edges, cut: Math.max(0, left.size - cap) + Math.max(0, own.length - cap) + Math.max(0, right.size - cap) };
  } else view = vlNeighbors(G, n.id, adn.depth);
  if (view.cols.length < 2 && view.cols[0].length < 2) main.append(el('div', { class: 'adn-empty' }, el('div', { html: icon('link') }), el('b', { text: 'Связей нет' }), el('span', { text: n.type === 'proc' ? (n.dead ? 'Процедуру никто не вызывает, и сама она не вызывает других макросов проекта.' : 'Процедура не вызывает других макросов проекта.') : 'Элемент не подключён к макросам.' })));
  else adnGraph(main, view.cols, view.edges, { box: adnBoxOf, pick: adnSelect, center: view.center });
  if (view.cut) main.append(el('div', { class: 'adn-foot', text: `Показаны не все: ещё ${view.cut}. Уменьшите глубину или выберите элемент ближе.` }));
}
function adnDepth() {
  const s = el('select', { class: 'cp-input adn-depth', title: 'Сколько шагов вызовов показать', 'aria-label': 'Глубина связей' });
  for (const [d, t] of [[1, '1 шаг'], [2, '2 шага'], [3, '3 шага'], [9, 'Вся цепочка']]) s.append(el('option', { value: d, text: t, selected: d === adn.depth || null }));
  s.addEventListener('change', () => { adn.depth = +s.value; LS.set('adnDepth', adn.depth); adnRenderMain(); });
  return s;
}
function adnViewMap(main) {
  const M = vlModuleMap(adn.G);
  main.append(el('div', { class: 'adn-hint', text: 'Слева — интерфейс, правее — модули, которые он запускает. Толще стрелка — больше вызовов. Щёлкните блок, чтобы увидеть его макросы.' }));
  const box = id => {
    const b = M.boxes.get(id), ui = ADN_UI[b.kind], k = ui || ADN_KIND[b.kind];
    return { title: b.label, color: k[1], cls: ui ? 'ui' : 'mod', sub: ui ? `${b.count} ${plural(b.count, 'элемент', 'элемента', 'элементов')}` : `${k[0]} · ${b.count} ${plural(b.count, 'процедура', 'процедуры', 'процедур')}` };
  };
  const pick = id => { if (id === 'u:ribbon') adnSetTab('ribbon'); else if (id.startsWith('u:')) { adn.open.add('ui:' + id.slice(2)); adn.mobList = true; adn.el.classList.add('list'); adnRenderList(); } else adnSelect(id); };
  if (M.cols.length) adnGraph(main, M.cols, M.edges, { box, pick });
  if (M.alone.length) {
    const r = el('div', { class: 'adn-alone' }, el('span', { text: 'Без связей:' }));
    for (const id of M.alone) { const b = box(id); r.append(el('button', { class: 'adn-chip', type: 'button', text: b.title, title: b.sub, style: { '--bc': `var(${b.color})` }, onclick: () => pick(id) })); }
    main.append(r);
  }
}

/* --- лента --- */
function adnViewRibbon(main) {
  const G = adn.G, wrap = el('div', { class: 'adn-rib' });
  main.append(wrap);
  for (const R of G.ribbons) {
    wrap.append(el('div', { class: 'adn-rib-head' }, el('b', { text: baseName(R.path) }), el('span', { class: 'adn-meta', text: /14/.test(baseName(R.path)) ? 'Excel 2010 и новее' : 'Excel 2007 и как запасной вариант' }), el('div', { class: 'flex1' }), el('button', { class: 'btn btn-sm', type: 'button', html: icon('code') + '<span>Открыть XML</span>', onclick: () => adnGoto(R.path, R.error ? R.error.line : 1) })));
    if (R.error) { wrap.append(adnProblem(G.problems.find(p => p.path === R.path) || { level: 'error', message: R.error.message, path: R.path, line: R.error.line })); }
    if (!R.root) continue;
    const load = R.root.nodeId && G.nodes.get(R.root.nodeId);
    if (load) wrap.append(el('div', { class: 'adn-rib-load' }, ...load.callbacks.map(c => el('button', { class: 'adn-chip' + (c.to ? '' : ' bad'), type: 'button', style: { '--bc': 'var(--c-ai)' }, text: `${c.attr} → ${c.macro}`, onclick: () => adnSelect(load.id) }))));
    let any = false;
    for (const el0 of xmlWalk(R.root)) {
      if (el0.local === 'tab' || el0.local === 'contextMenu') { wrap.append(adnRibTab(el0)); any = true; }
      else if (el0.local === 'backstage' || el0.local === 'commands' || el0.local === 'officeMenu' || el0.local === 'qat') { const l = [...xmlWalk(el0)].filter(x => x.nodeId); if (l.length) { wrap.append(el('div', { class: 'adn-tab' }, el('div', { class: 'adn-tab-name', text: { backstage: 'Меню «Файл»', commands: 'Переопределённые команды', officeMenu: 'Меню Office', qat: 'Панель быстрого доступа' }[el0.local] }), el('div', { class: 'adn-groups' }, el('div', { class: 'adn-group' }, el('div', { class: 'adn-ctls' }, ...l.map(x => adnRibCtl(x))))))); any = true; } }
    }
    if (!any) wrap.append(el('div', { class: 'adn-none', text: 'Вкладок в файле нет' }));
  }
}
function adnRibTab(tab) {
  const groups = el('div', { class: 'adn-groups' });
  const list = tab.local === 'tab' ? tab.children : [tab];
  for (const g of list) {
    const ctls = el('div', { class: 'adn-ctls' });
    (function walk(n) { for (const c of n.children) { if (/^(separator|menuSeparator|item|dialogBoxLauncher)$/.test(c.local)) { if (c.local === 'separator') ctls.append(el('span', { class: 'adn-sep' })); if (c.local !== 'dialogBoxLauncher') continue; } if (/^(box|buttonGroup|splitButton|menu)$/.test(c.local)) { if (c.local === 'menu') ctls.append(adnRibCtl(c)); walk(c); } else ctls.append(adnRibCtl(c)); } })(g);
    if (!ctls.children.length && g.attrs.idMso) ctls.append(el('span', { class: 'adn-meta', text: 'встроенная группа' }));
    groups.append(el('div', { class: 'adn-group' }, ctls, el('div', { class: 'adn-group-name', text: g === tab ? '' : adnDyn(g) })));
  }
  return el('div', { class: 'adn-tab' }, el('div', { class: 'adn-tab-name', text: tab.local === 'tab' ? adnDyn(tab) : 'Контекстное меню: ' + (tab.attrs.idMso || '') }), groups);
}
const adnDyn = n => n.attrs.label || (n.attrs.getLabel ? `‹${n.attrs.getLabel}›` : n.attrs.idMso || n.attrs.id || RIB_KIND[n.local] || n.local);
function adnRibCtl(c) {
  const a = c.attrs, n = c.nodeId && adn.G.nodes.get(c.nodeId), big = a.size === 'large', bad = n && n.callbacks.some(x => !x.to);
  const act = n && (n.callbacks.find(x => x.attr === 'onAction') || n.callbacks.find(x => x.attr === 'onChange') || n.callbacks[0]), name = adnDyn(c);
  const pic = el('span', { class: 'adn-pic', html: /^(editBox|comboBox|dropDown)$/.test(c.local) ? '' : icon({ toggleButton: 'check-square', checkBox: 'check-square', menu: 'menu', dynamicMenu: 'menu', gallery: 'grid', control: 'app-window' }[c.local] || 'play') });
  if (a.image) adnRibImage(pic, a.image);
  const b = el('button', { class: 'adn-ctl' + (big ? ' big' : '') + (bad ? ' bad' : '') + (n ? '' : ' off') + ' t-' + c.local, type: 'button', disabled: n ? null : true, title: [name, RIB_KIND[c.local] || c.local, a.screentip, a.supertip, ...(n ? n.callbacks.map(x => `${x.attr} → ${x.macro}${x.to ? '' : ' — нет такого макроса'}`) : ['обработчиков нет'])].filter(Boolean).join('\n') },
    pic, el('span', { class: 'adn-ctl-nm', text: name }), act ? el('span', { class: 'adn-ctl-mac', text: (bad ? '⚠ ' : '') + act.macro }) : null);
  if (n) b.addEventListener('click', () => adnSelect(n.id));
  return b;
}
async function adnRibImage(host, id) {
  for (const f of adn.images.values()) {
    if (stemOf(f.name).toLowerCase() !== id.toLowerCase() || /^(emf|wmf|tiff?)$/.test(extOf(f.name))) continue;
    try { const u = URL.createObjectURL(new Blob([await (await f.handle.getFile()).arrayBuffer()], { type: OFFICE_IMG[extOf(f.name)] })); adn.urls.push(u); host.innerHTML = ''; host.append(el('img', { src: u, alt: '' })); } catch { /* останется значок */ }
    return;
  }
}

/* --- формы --- */
function adnViewForms(main) {
  const list = adn.G.modules.filter(m => m.kind === 'frm');
  const M = list.find(m => m.name.toLowerCase() === adn.form) || list[0]; if (!M) return;
  adn.form = M.name.toLowerCase();
  const bar = el('div', { class: 'adn-formbar' });
  for (const m of list) bar.append(el('button', { class: 'adn-chip' + (m === M ? ' on' : ''), type: 'button', text: m.name, style: { '--bc': 'var(--c-html)' }, onclick: () => { adn.form = m.name.toLowerCase(); adnRenderMain(); } }));
  bar.append(el('div', { class: 'flex1' }), el('button', { class: 'btn btn-sm', type: 'button', html: icon('network') + '<span>Связи формы</span>', onclick: () => adnSelect(M.id) }), el('button', { class: 'btn btn-sm', type: 'button', html: icon('code') + '<span>Код</span>', onclick: () => adnGoto(M.path, M.line) }));
  main.append(bar);
  if (!M.form) { main.append(el('div', { class: 'adn-empty' }, el('b', { text: 'Эскиза формы нет' }), el('span', { text: 'Расположение элементов хранится в самой надстройке. Откройте .xlam, а не отдельные файлы модулей.' }))); return; }
  main.append(el('div', { class: 'adn-hint', text: 'Элементы с цветной рамкой запускают макрос — щёлкните, чтобы увидеть связи. Расположение меняется в Excel.' }));
  main.append(adnFormSketch(M, c => adnSelect(`c:${M.name}.${c.name}`.toLowerCase())));
}
/** Эскиз формы; pick(элемент) — щелчок, sel — имя выбранного */
function adnFormSketch(M, pick, sel = '') {
  const k = 1.34, F = M.form, title = (/^\s*Caption\s*=\s*"([^"]*)"/m.exec(M.a.phys.slice(0, M.a.headerEnd).join('\n')) || [])[1] || F.caption || M.name;
  const draw = (c, host) => {
    const n = c.name && adn.G.nodes.get(`c:${M.name.toLowerCase()}.${c.name.toLowerCase()}`), evs = n ? (adn.G.out.get(n.id) || []) : [];
    if (c.kind === 'TabStrip' && !c.name) { host.append(el('div', { class: 'adn-fc t-TabStrip', style: { left: 0, top: 0, right: 0, height: '20px' }, text: (c.items || []).join('  |  ') })); return; }
    const d = el('div', { class: 'adn-fc t-' + c.kind + (evs.length ? ' wired' : '') + (sel && c.name === sel ? ' sel' : ''), title: [c.name, ADN_CTL[c.kind] || c.kind, c.tip, ...evs.map(e => 'событие ' + e.label)].filter(Boolean).join('\n'), style: { left: c.x * k + 'px', top: c.y * k + 'px', width: Math.max(8, c.w * k) + 'px', height: Math.max(8, c.h * k) + 'px' } });
    if (c.caption || /^(TextBox|ComboBox|ListBox|Control|Image)$/.test(c.kind)) d.append(el('span', { text: c.caption || c.name }));
    if (n) { d.tabIndex = 0; d.setAttribute('role', 'button'); d.addEventListener('click', e => { e.stopPropagation(); pick(c); }); d.addEventListener('keydown', e => { if (e.key === 'Enter') { e.stopPropagation(); pick(c); } }); }
    host.append(d);
    for (const x of c.controls || []) if (!(c.kind === 'MultiPage' && x.kind === 'Form' && x !== c.controls.find(y => y.kind === 'Form'))) draw(x, d); // у вкладок показываем первую страницу
  };
  const body = el('div', { class: 'adn-form-body', style: { width: F.w * k + 'px', height: F.h * k + 'px' } });
  for (const c of F.controls) draw(c, body);
  return el('div', { class: 'adn-formwrap' }, el('div', { class: 'adn-form' }, el('div', { class: 'adn-form-title', text: title }), body));
}

/* --- проверка --- */
function adnProblem(p) {
  const r = el('div', { class: 'adn-prob ' + p.level }, el('span', { class: 'adn-prob-ic', html: icon({ error: 'error', warning: 'alert', info: 'info' }[p.level]) }), el('div', { class: 'adn-prob-t' }, el('span', { text: p.message }), p.path ? el('i', { text: p.path + (p.line ? ', строка ' + p.line : '') }) : null));
  if (p.stub) r.append(el('button', { class: 'btn btn-sm btn-primary', type: 'button', text: 'Создать макрос', onclick: () => adnStubs([p]) }));
  if (p.path) r.append(el('button', { class: 'btn btn-sm', type: 'button', text: 'Открыть', onclick: () => adnGoto(p.path, p.line) }));
  return r;
}
function adnViewCheck(main) {
  const P = adn.G.problems, box = el('div', { class: 'adn-check' }), stubs = P.filter(p => p.stub);
  main.append(box);
  if (!P.length) { box.append(el('div', { class: 'adn-empty' }, el('div', { html: icon('check') }), el('b', { text: 'Замечаний нет' }), el('span', { text: 'Все кнопки подключены к макросам, лишних процедур нет.' }))); return; }
  if (stubs.length > 1) box.append(el('div', { class: 'adn-formbar' }, el('span', { text: `Не хватает макросов ленты: ${new Set(stubs.map(p => p.stub.name.toLowerCase())).size}` }), el('button', { class: 'btn btn-sm btn-primary', type: 'button', text: 'Создать все', onclick: () => adnStubs(stubs) })));
  for (const [lv, t] of [['error', 'Ошибки'], ['warning', 'Внимание'], ['info', 'Заметки']]) {
    const l = P.filter(p => p.level === lv); if (!l.length) continue;
    box.append(el('div', { class: 'adn-check-h', text: `${t} · ${l.length}` }), ...l.slice(0, 300).map(adnProblem));
  }
}
/** Заготовки недостающих макросов — в модуль, где уже есть обработчики ленты */
async function adnStubs(list) {
  const seen = new Set();
  const code = list.filter(p => { const k = p.stub.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).map(p => ribbonStub(p.stub.name, p.stub.args, p.stub.label)).join('\r\n');
  try {
    const path = await adnHome();
    adnClose();
    if (!(await adnAppend(path, code, 1))) return;
    toast(seen.size > 1 ? `Создано макросов: ${seen.size} — в «${baseName(path)}». Осталось дописать код` : 'Макрос создан — допишите код', 'ok', 3000);
  } catch (e) { toast('Не удалось создать макрос: ' + e.message, 'error', 6000); }
}
/** Модуль для новых обработчиков ленты: где их больше всего, иначе первый, иначе новый */
async function adnHome() {
  const G = adn.G, cnt = new Map();
  for (const e of G.edges) if (e.kind === 'ribbon') { const n = G.nodes.get(e.to); if (n && n.modKind === 'bas') cnt.set(n.path, (cnt.get(n.path) || 0) + 1); }
  const best = [...cnt].sort((a, b) => b[1] - a[1])[0], first = G.modules.find(m => m.kind === 'bas');
  const path = best ? best[0] : first ? first.path : `${OFFICE_DIRS.bas}/RibbonMacros.bas`;
  if (!(await projectFileExists(path))) { await writeFileAt(state.project.handle, path, encodeText('Attribute VB_Name = "RibbonMacros"\r\nOption Explicit\r\n', 'windows-1251').bytes); await treeAfterWrite(path); }
  return path;
}

/** Дописать код в конец модуля и поставить туда курсор (down — на строку ниже заголовка) */
async function adnAppend(path, code, down = 0) {
  const t = await openFileByPath(path); if (!t) return null;
  const m = t.model, ln = m.getLineCount(), col = m.getLineMaxColumn(ln), gap = m.getValue().trim() ? (m.getLineContent(ln) ? '\r\n\r\n' : '\r\n') : '';
  m.pushStackElement(); m.pushEditOperations([], [{ range: new monaco.Range(ln, col, ln, col), text: gap + code }], () => null); m.pushStackElement();
  revealLine(ln + (gap.length >> 1) + down, false);
  if (down) editor.setPosition({ lineNumber: editor.getPosition().lineNumber, column: 5 });
  return t;
}

/* ---------- Сборка ---------- */
async function adnFiles(all = true) { const m = new Map(); for (const e of await collectZipEntries(state.project.handle, all ? null : p => p === OFFICE_BACKUP)) if (e.data) m.set(e.path, e.data); return m; }
async function adnSaveTabs() {
  for (const t of state.tabs.filter(t => t.projectId === state.project.id && isDirty(t))) if (!(await saveTab(t, { quiet: false }))) return false;
  return true;
}
/** quick — без окна итогов: вернуть собранное */
const addinBuild = quick => adnHold(() => adnBuildNow(quick));
async function adnBuildNow(quick) {
  if (!adnIs()) { toast('Сначала откройте надстройку: Проект → Надстройка Excel → Открыть и разложить', 'info', 4500); return; }
  if (adn.busy) return;
  adn.busy = true;
  let r, rec;
  try {
    if (!(await adnSaveTabs())) return;
    setStatusFlash('Собираю файл…', 'info');
    const rev = adn.rev, files = await adnFiles(false);
    r = await officeBuild(files); r.files = files; r.rev = rev;
    try { await adnLoad(); } catch (e) { adn.G = null; r.warnings.push('Связи проверить не удалось: ' + e.message); } // файл уже собран — анализ его не отменяет
    rec = (await IDB.get(adnKey())) || {};
  } catch (e) {
    if (e.path && await choiceDialog('Собрать не получилось', e.message, [{ label: 'Закрыть', value: null }, { label: 'Открыть файл', value: 1, primary: true }])) await adnGoto(e.path, e.line);
    else if (!e.path) toast('Собрать не получилось: ' + e.message, 'error', 9000);
    return;
  } finally { adn.busy = false; }
  if (quick) return { r, rec };
  await adnBuildDialog(r, rec);
}
async function adnBuildDialog(r, rec) {
  const c = r.changed, bad = adn.G ? adn.G.problems.filter(p => p.level === 'error') : [], list = el('ul', { class: 'adn-notes' });
  const li = (t, cls) => list.append(el('li', { class: cls || '', text: t }));
  const names = l => l.slice(0, 12).join(', ') + (l.length > 12 ? ` и ещё ${l.length - 12}` : '');
  if (c.modules.length) li('Изменены модули: ' + names(c.modules));
  if (c.added.length) li('Новые модули: ' + names(c.added));
  if (c.removed.length) li('Удалены модули: ' + names(c.removed));
  if (c.parts.length) li('Изменены части: ' + names(c.parts));
  if (!list.children.length) li('Изменений относительно исходного файла нет.');
  for (const w of r.warnings) li(w, 'warn');
  const lib = c.added.length || c.removed.length || c.modules.length;
  if (lib) li('Excel соберёт код заново при первом открытии. Проверьте надстройку на копии: в редакторе VBA — Debug → Compile.');
  const blob = new Blob([r.bytes], { type: 'application/octet-stream' });
  const body = el('div', null, el('div', { class: 'adn-sum' }, el('b', { text: r.name }), el('span', { text: 'готов · ' + fmtSize(r.bytes.length) })), list);
  if (bad.length) body.append(el('div', { class: 'adn-prob error' }, el('span', { class: 'adn-prob-ic', html: icon('error') }), el('div', { class: 'adn-prob-t' }, el('span', { text: `В надстройке есть ошибки: ${bad.length}. ${bad[0].message}` }))));
  const buttons = [bad.length ? { label: 'Посмотреть ошибки', onClick: () => { setTimeout(() => adnShow({ tab: 'check' }), 0); return null; } } : { label: 'Закрыть', value: null }, { spacer: true },
    { label: 'Скачать', icon: 'download', primary: !rec.handle, onClick: async () => { downloadBlob(r.name, blob); await adnDelivered(r, rec); toast(`«${r.name}» скачан`, 'ok', 2500); return true; } }];
  if (window.showSaveFilePicker) buttons.push({ label: 'Сохранить как…', onClick: async () => {
    try { const h = await window.showSaveFilePicker({ suggestedName: r.name, id: 'codepad-addin' }); await writeHandle(h, r.bytes); await adnDelivered(r, rec); toast(`Сохранено: ${h.name}`, 'ok', 2500); return true; }
    catch (e) { if (e.name !== 'AbortError') adnWriteFail(e); return false; }
  } });
  if (rec.handle) buttons.push({ label: 'Записать в исходный файл', icon: 'save', primary: true, onClick: async () => { const a = await adnWriteBack(r, rec); if (a === 'merge') setTimeout(adnMerge, 200); return !!a; } });
  await openModal({ title: 'Сборка', width: 600, body, buttons });
}
function adnWriteFail(e) {
  toast(/NoModificationAllowed|InvalidState|NotReadable/.test(e.name) ? 'Файл занят — скорее всего, открыт в Excel. Правки целы в CodePad: закройте файл в Excel (или отключите надстройку) и сохраните ещё раз' : 'Не удалось записать: ' + e.message, 'error', 8000);
}
async function adnWriteBack(r, rec) {
  let old, skip = false;
  try {
    if (!(await ensurePermission(rec.handle, 'readwrite'))) { toast('Нет разрешения на запись в файл', 'warn'); return false; }
    const f = await rec.handle.getFile();
    old = new Uint8Array(await f.arrayBuffer());
    const c = r.changed, src = await adnRaw(OFFICE_SRC + r.name);
    if (!(c.modules.length || c.added.length || c.removed.length || c.parts.length) && src && bytesEqual(src, old)) { // писать нечего — файл не трогаем
      rec.lm = f.lastModified; rec.dirty = adn.rev !== r.rev; rec.at = rec.at || Date.now(); await IDB.set(adnKey(), rec); adn.rec = rec; adn.outside = false; setStatusFlash('Всё уже сохранено', 'ok'); return true;
    }
    if (rec.lm && f.lastModified !== rec.lm) {
      const a = await choiceDialog('Файл изменён в Excel', `«${rec.name}» сохраняли в Excel после того, как открыли здесь. Забрать те правки и сохранить всё вместе?`, [{ label: 'Отмена', value: null }, { spacer: true }, { label: 'Записать поверх', value: 'over', danger: true }, { label: 'Забрать и сохранить', value: 'merge', primary: true }]);
      if (!a) return false;
      if (a === 'merge') return 'merge';
    }
  } catch (e) { adnWriteFail(e); return false; }
  // сначала резерв, потом запись: без копии исходный файл не трогаем
  // прежний файл записали мы сами минуты назад — второй раз не копируем, иначе старые версии быстро вытеснятся
  try { const src = await adnRaw(OFFICE_SRC + r.name), last = (await adnBackups(r.name)).pop(); skip = !!(src && last && bytesEqual(src, old) && adnAge(last) < 6e5); if (!skip) await adnBackup(r.name, old, rec); }
  catch (e) { toast('Файл не записан: не удалось сохранить резервную копию в проект — ' + e.message, 'error', 9000); return false; }
  try { await writeHandle(rec.handle, r.bytes); } catch (e) { adnWriteFail(e); return false; }
  try { rec.lm = (await rec.handle.getFile()).lastModified; } catch { rec.lm = 0; }
  rec.keep = '';
  await adnDelivered(r, rec, true, skip);
  setStatusFlash(`Сохранено в «${rec.name}»`, 'ok');
  return true;
}
const adnStamp = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}-${z(d.getMinutes())}-${z(d.getSeconds())}`; };
/** Сколько миллисекунд назад сделана копия «Имя 2026-01-31 12-30-05.xlam» */
const adnAge = n => { const m = /(\d{4})-(\d\d)-(\d\d) (\d\d)-(\d\d)-(\d\d)(?: \d+)?\.\w+$/.exec(n); return m ? Date.now() - new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : Infinity; };
/** Резервные копии надстройки в проекте: имена от старых к новым */
async function adnBackups(name) {
  const out = [], head = stemOf(name) + ' ', tail = '.' + extOf(name);
  try { const dir = await resolveDirHandle(OFFICE_BACKUP.replace(/\/$/, '')); for await (const [n, h] of dir.entries()) if (h.kind === 'file' && n.startsWith(head) && n.toLowerCase().endsWith(tail) && /^\d{4}-\d\d-\d\d \d\d-\d\d-\d\d/.test(n.slice(head.length))) out.push(n); }
  catch (e) { if (e.name !== 'NotFoundError') throw e; }
  return out.sort();
}
/** Сохранить версию в резерв → имя копии. Хранятся первая, 8 последних и та, что сейчас лежит у пользователя (rec.keep) */
async function adnBackup(name, bytes, rec) {
  const had = await adnBackups(name);
  for (const n of had.slice(-3)) { const b = await adnRaw(OFFICE_BACKUP + n); if (b && bytesEqual(b, bytes)) return n; }
  const base = `${stemOf(name)} ${adnStamp()}`; let n = `${base}.${extOf(name)}`;
  for (let i = 2; had.includes(n); i++) n = `${base} ${i}.${extOf(name)}`;
  await writeFileAt(state.project.handle, OFFICE_BACKUP + n, bytes);
  try { const dir = await resolveDirHandle(OFFICE_BACKUP.replace(/\/$/, '')); for (const x of had.slice(1, -7)) if (x !== rec.keep) await dir.removeEntry(x); } catch { /* лишняя копия не мешает */ }
  return n;
}
/** Файл выдан: он — новая точка отсчёта, а служебные части проекта — такие же, как в нём. own — записан поверх исходного */
async function adnDelivered(r, rec, own = false, skip = false) {
  const c = r.changed;
  try {
    if (c.modules.length || c.added.length || c.removed.length || c.parts.length) {
      const root = state.project.handle, p = OFFICE_SRC + r.name, was = await adnRaw(p);
      if (was && !skip) { const n = await adnBackup(r.name, was, rec); if (!own && !rec.keep) rec.keep = n; } // исходный файл пользователя остался прежним
      const built = new Map((await officeSplit(r.bytes, r.name)).files.map(f => [f.path, f.data])), code = q => officeIsCode(q) || q.startsWith(OFFICE_SRC);
      const put = [...built].filter(([q, d]) => !code(q) && !(r.files.has(q) && bytesEqual(r.files.get(q), d)));
      const del = [...r.files.keys()].filter(q => officeFromProject(q) && !built.has(q) && !OFFICE_JUNK.test(q));
      await adnCloseTabs([...put.map(x => x[0]), ...del]);
      for (const q of del) await adnRemove(q);
      for (const [q, d] of put) await writeFileAt(root, q, d);
      await writeFileAt(root, p, r.bytes); // последним: пока его нет, прежняя точка отсчёта верна
    }
    // правили во время записи — файл уже отстал
    rec.dirty = adn.rev !== r.rev; rec.at = Date.now(); await IDB.set(adnKey(), rec); adn.rec = rec; adn.outside = false;
    state.fileIndex = null; await refreshTree(); adkStatus();
    return true;
  } catch (e) { toast('Файл готов, но обновить проект не удалось: ' + e.message, 'warn', 8000); return false; }
}
async function adnCloseTabs(paths) { const l = new Set(paths); for (const t of state.tabs.slice()) if (t.projectId === state.project.id && l.has(t.path)) await closeTab(t, { force: true }); }
async function adnRemove(path) { try { await (await resolveDirHandle(dirOf(path))).removeEntry(baseName(path)); } catch (e) { if (e.name !== 'NotFoundError') throw e; } }
async function adnRaw(path) { try { return new Uint8Array(await (await (await resolveFileHandle(path)).getFile()).arrayBuffer()); } catch { return null; } }

/* ---------- Сохранить как документ ---------- */
/** Ctrl+S в проекте надстройки пишет сразу в файл Excel */
const adnSaves = t => !!(adnIs() && t && t.projectId === state.project.id);
const addinSave = () => adnHold(adnSaveNow);
async function adnSaveNow() {
  if (!adnIs()) { toast('Сначала откройте надстройку: Проект → Надстройка Excel → Открыть', 'info', 4500); return false; }
  if (adn.busy) { adn.again = true; return false; } // сохранят ещё раз, когда закончится это сохранение
  const rec = (await IDB.get(adnKey())) || {}; let ok = false;
  // места на диске ещё нет: Ctrl+S хранит правки в проекте, файл выдаёт кнопка «Скачать»
  if (!rec.handle) { if (await adnSaveTabs()) { setStatusFlash('Сохранено в CodePad. Файл для Excel — кнопка «Скачать»', 'ok'); adkStatus(); ok = true; } return ok; }
  // разрешение просим первым: браузер даёт его только сразу после нажатия
  if (!(await ensurePermission(rec.handle, 'readwrite'))) { await adnSaveTabs(); toast('Без разрешения браузера в файл не записать. Правки сохранены в CodePad', 'warn', 5000); return false; }
  const b = await addinBuild(true); if (!b) return false;
  adn.busy = true;
  try { adnWarn(b.r); ok = await adnWriteBack(b.r, b.rec); } finally { adn.busy = false; }
  if (ok === 'merge') return adnMerge();
  adkStatus();
  if (adn.again) { adn.again = false; if (ok) return addinSave(); }
  return ok;
}
/** Забрать правки из Excel, потом записать всё вместе */
async function adnMerge() { return !!(await addinRefresh()) && addinSave(); }
/** Выдать готовый файл: сохранить на диск, где это умеет браузер, иначе скачать */
const addinDownload = () => adnHold(adnDownloadNow);
async function adnDownloadNow() {
  // сначала сборка, потом выбор места: браузер очищает выбранный файл сразу, и при ошибке сборки он остался бы пустым
  const b = await addinBuild(true); if (!b) return;
  adnWarn(b.r);
  let h = null;
  if (window.showSaveFilePicker) {
    const ask = () => window.showSaveFilePicker({ suggestedName: b.r.name, id: 'codepad-addin' });
    try { h = await ask(); } catch (e) {
      if (e.name === 'AbortError') return;
      if (e.name === 'SecurityError') { // сборка была долгой: браузеру нужно новое нажатие
        if (!(await choiceDialog('Файл собран', 'Выберите, куда его сохранить.', [{ label: 'Отмена', value: null }, { label: 'Выбрать место', value: 1, primary: true }]))) return;
        try { h = await ask(); } catch (e2) { if (e2.name !== 'AbortError') toast(e2.message, 'error'); return; }
      }
    }
  }
  if (!h) { downloadBlob(b.r.name, new Blob([b.r.bytes], { type: 'application/octet-stream' })); await adnDelivered(b.r, b.rec); toast(`«${b.r.name}» скачан`, 'ok', 2500); return; }
  try { await writeHandle(h, b.r.bytes); } catch (e) { adnWriteFail(e); return; }
  Object.assign(b.rec, { handle: h, name: h.name, keep: '', lm: (await h.getFile()).lastModified }); // дальше Ctrl+S пишет сюда
  await adnDelivered(b.r, b.rec, true); toast(`Сохранено: ${h.name}. Теперь ${kbd('Ctrl+S')} пишет прямо в этот файл`, 'ok', 4000);
}
/** Предупреждения сборки — один раз на проект */
function adnWarn(r) { for (const w of r.warnings) { const k = state.project.id + w; if (!adn.told.has(k)) { adn.told.add(k); toast(w, 'warn', 7000); } } }
/** Правка в проекте: файл Excel от него отстал */
function adnTouch() { adn.rev++; if (!adnIs() || !adn.rec || adn.rec.dirty) return; const key = adnKey(); adn.rec.dirty = true; IDB.get(key).then(r => { if (r) { r.dirty = true; IDB.set(key, r); } }); adkStatus(); }
/** Не сохранили ли файл в Excel, пока он открыт здесь */
async function adnWatch() {
  if (!adnIs()) return;
  const id = state.project.id, rec = (await IDB.get(adnKey())) || {}; let out = false;
  if (adn.busy) { if (!adn.rec) { adn.rec = rec; adkStatus(); } return; } // идёт запись — время файла ещё не то
  if (rec.handle && rec.lm && await ensurePermission(rec.handle, 'read', false)) { try { out = (await rec.handle.getFile()).lastModified !== rec.lm; } catch { /* файл перенесли */ } }
  if (!state.project || state.project.id !== id) return;
  adn.rec = rec; adn.outside = out; adkStatus();
}

/* ---------- Обновить из файла Excel ---------- */
const addinRefresh = () => adnHold(adnRefreshNow);
async function adnRefreshNow() {
  if (!adnIs()) { toast('Сначала откройте надстройку', 'info', 2500); return; }
  if (adn.busy) return;
  adn.busy = true;
  try {
    if (!(await adnSaveTabs())) return;
    const rec = (await IDB.get(adnKey())) || {}, man = officeManifest(await readProjectText(OFFICE_MANIFEST));
    let file = null, own = false;
    if (rec.handle && await ensurePermission(rec.handle, 'read')) { try { file = await rec.handle.getFile(); own = true; } catch { /* файл перенесли — попросим выбрать */ } }
    if (!file) { [file] = await pickFiles({ multiple: false, accept: '.' + extOf(man.file) }); if (!file) return; }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const toMap = l => new Map(l.map(f => [f.path, f.data])), split = await officeSplit(bytes, man.file);
    if (split.info.vbaError) throw new Error(`макросы в «${file.name}» прочитать не удалось (${split.info.vbaError}). Проект не изменён`);
    const theirs = toMap(split.files), mine = await adnFiles(), versions = [], srcBytes = mine.get(OFFICE_SRC + man.file);
    // общий предок — та из известных версий, от которой пошёл этот файл: собранную могли скачать, но не поставить
    for (const b of [...(await adnBackups(man.file)).map(n => mine.get(OFFICE_BACKUP + n)), srcBytes]) if (b) try { versions.push(toMap((await officeSplit(b, man.file)).files)); } catch { /* копия испорчена */ }
    const base = officePickBase(versions, theirs), d = officeMerge(base, mine, theirs);
    if (man.vba && !split.info.hasVba && !(await confirmDialog('В файле нет макросов', `В «${file.name}» нет проекта VBA, а здесь он есть. Обновить и убрать макросы из проекта? Копии останутся в папке ${OFFICE_BACKUP}`, { okLabel: 'Убрать макросы', danger: true }))) return;
    const shown = [...d.take, ...d.drop].filter(p => !officeIsService(p));
    if (!d.take.length && !d.drop.length && !d.conflicts.length) { if (own) { rec.lm = file.lastModified; await IDB.set(adnKey(), rec); } toast(`В «${file.name}» нет нового`, 'ok', 2500); await adnSeen(rec); return true; }
    const l = el('ul', { class: 'adn-notes' }); for (const p of shown.slice(0, 30)) l.append(el('li', { text: (d.drop.includes(p) ? 'удалить: ' : mine.has(p) ? 'обновить: ' : 'добавить: ') + p }));
    if (shown.length > 30) l.append(el('li', { text: `и ещё ${shown.length - 30}` }));
    for (const p of d.conflicts) l.append(el('li', { class: 'warn', text: 'менялось и в Excel, и здесь: ' + p }));
    if (!l.children.length) l.append(el('li', { text: 'Изменились только формы или служебные части.' }));
    const r = await openModal({ title: 'Обновить из «' + file.name + '»', width: 600, body: l, buttons: d.conflicts.length
      ? [{ label: 'Отмена', value: null }, { spacer: true }, { label: 'Спорное — из Excel', value: 'theirs' }, { label: 'Спорное — оставить моё', value: 'mine', primary: true }]
      : [{ label: 'Отмена', value: null }, { label: 'Обновить', value: 'mine', primary: true }] });
    if (!r) return;
    const take = [...d.take], drop = [...d.drop], root = state.project.handle;
    if (r === 'theirs') for (const p of d.conflicts) (d.data.has(p) ? take : drop).push(p);
    for (const p of take) if (d.old.has(p)) drop.push(d.old.get(p));
    // всё, что уступает место, — сначала в резерв
    const lost = [...take, ...drop].filter(p => mine.has(p) && !officeIsService(p) && !(base.has(p) && bytesEqual(base.get(p), mine.get(p)))), dir = `${OFFICE_BACKUP}мои правки ${adnStamp()}/`;
    if (srcBytes) await adnBackup(man.file, srcBytes, rec);
    for (const p of lost) await writeFileAt(root, dir + p, mine.get(p));
    await adnCloseTabs([...take, ...drop]);
    for (const p of drop) await adnRemove(p); // сначала удаляем: на диске Windows «Module1» и «MODULE1» — один файл
    for (const p of take) await writeFileAt(root, p, d.data.get(p));
    await writeFileAt(root, OFFICE_SRC + man.file, bytes);
    if (own) rec.lm = file.lastModified;
    if (own || !rec.handle) rec.keep = ''; await IDB.set(adnKey(), rec);
    state.fileIndex = null; await refreshTree();
    toast(`Обновлено из «${file.name}»: ${take.length + drop.length} ${plural(take.length + drop.length, 'файл', 'файла', 'файлов')}`, 'ok', 3500);
    await adnSeen(rec);
    if (adn.el && !adn.el.hidden) { await adnLoad(); adnRender(); }
    return true;
  } catch (e) { toast('Не удалось обновить: ' + e.message, 'error', 8000); }
  finally { adn.busy = false; }
}

async function adnSeen(rec) { adn.rec = rec; adn.outside = false; adkStatus(); }

/* ---------- Лента, отчёт, переходы ---------- */
async function addinRibbon() {
  if (!adnIs()) { toast('Сначала откройте надстройку', 'info', 2500); return; }
  const path = OFFICE_UI + 'customUI14.xml';
  if (await projectFileExists(path)) { adk.view = 'ribbon'; adk.rib = path; await adkShow(); return; }
  const other = await projectFileExists(OFFICE_UI + 'customUI.xml');
  if (other && !(await confirmDialog('Лента уже есть', 'В надстройке есть лента для Excel 2007 (customUI.xml). Новая customUI14.xml заменит её в Excel 2010 и новее. Создать?', { okLabel: 'Создать' }))) return;
  const name = await promptDialog('Вкладка на ленте', 'Название вкладки:', stemOf(adn.man ? adn.man.file : state.project.name), { okLabel: 'Создать' });
  if (!name) return;
  try {
    await writeFileAt(state.project.handle, path, encodeText(officeRibbonTemplate(name, 'RunMain'), 'utf-8').bytes);
    await treeAfterWrite(path); state.fileIndex = null;
    adk.view = 'ribbon'; adk.rib = path; await adkShow({ sel: [0, 0, 0, 0, 0] });
  } catch (e) { toast('Не удалось создать ленту: ' + e.message, 'error', 6000); }
}
async function addinReport() {
  await adnLoad();
  if (!adn.G.nodes.size) { toast('Модулей VBA нет', 'info'); return; }
  const text = vlReport(adn.G, adn.title);
  if (adn.el) adnClose();
  if (!state.project) { newUntitled('md', text); return; }
  const path = 'СВЯЗИ.md';
  try {
    const tab = findTabByPath(path), rec = (await IDB.get(adnKey())) || {}, bytes = encodeText(text, 'utf-8').bytes;
    const was = tab ? encodeText(tab.model.getValue(), 'utf-8').bytes : await adnRaw(path);
    if (was && !bytesEqual(was, bytes) && ZIP.crc32(was) !== rec.report && !(await confirmDialog('Описание уже есть', `«${path}» правили вручную. Записать новое описание поверх?`, { okLabel: 'Заменить', danger: true }))) { await openFileByPath(path); return; }
    if (tab) await closeTab(tab, { force: true });
    await writeFileAt(state.project.handle, path, bytes); await treeAfterWrite(path); state.fileIndex = null;
    rec.report = ZIP.crc32(bytes); await IDB.set(adnKey(), rec);
    await openFileByPath(path);
  } catch (e) { toast('Не удалось записать описание: ' + e.message, 'error', 6000); }
}
/** Процедура под курсором в графе; word — слово под курсором, а не процедура, где он стоит */
function adnAtCursor(word) {
  const t = state.active, G = adn.G; if (!t || t.type !== 'vba') return null;
  const pos = editor.getPosition(), M = G.modules.find(m => m.path === (state.project && t.path || t.name)); if (!M) return null;
  const w = t.model.getWordAtPosition(pos), k = w && w.word.toLowerCase(), line = pos.lineNumber - 1;
  const here = [...M.procs.values()].find(n => n.spans.some(([a, b]) => line >= a && line <= (b == null ? 1e9 : b)));
  if (!k || !word) return here || M;
  for (const e of [...(G.out.get(here ? here.id : M.id) || [])]) { const n = G.nodes.get(e.to); if ((n.name || '').toLowerCase() === k) return n; }
  return M.procs.get(k) || G.modules.map(m => m.kind === 'bas' && m.procs.get(k)).find(Boolean) || G.modules.find(m => m.name.toLowerCase() === k) || null;
}
/** F12 в VBA: перейти к процедуре, даже если она в другом модуле. false — не нашли */
async function adnGoDef() {
  await adnLoad();
  const n = adnAtCursor(true); if (!n) return false;
  if (state.project) await openFileByPath(n.path); else { const t = state.tabs.find(x => x.name === n.path); if (t) activateTab(t); }
  revealLine(n.line, true); return true;
}
cmd('addinOpen', 'Надстройка Excel: открыть…', () => addinOpenDialog());
cmd('addinUnpack', 'Надстройка Excel: разложить в папку…', () => addinOpenDialog(true));
cmd('addinSave', 'Надстройка: сохранить в файл Excel', () => adn.rec && !adn.rec.handle ? addinDownload() : addinSave());
cmd('addinDownload', 'Надстройка: сохранить как…', () => addinDownload());
cmd('addinLinks', 'Надстройка: связи ленты, форм и макросов', () => adnShow());
cmd('addinBuild', 'Надстройка: собрать с отчётом…', () => addinBuild());
cmd('addinRefresh', 'Надстройка: обновить из файла Excel…', () => addinRefresh());
cmd('addinRibbon', 'Надстройка: лента (создать или открыть)', () => addinRibbon());
cmd('addinReport', 'Надстройка: описание связей в Markdown', () => addinReport());
cmd('vbaLinks', 'VBA: Связи процедуры — кто вызывает и что вызывает', async () => { await adnLoad(); const n = adnAtCursor(false); await adnShow({ sel: n && n.id }); }, { needsTab: true });
cmd('xmlFormat', 'XML: Форматировать', () => {
  try { const r = xmlFormat(state.active.model.getValue()); if (!replaceAllText(r, 'xml-format')) toast('Отступы уже в порядке', 'info', 1400); }
  catch (e) { toast(e.message, 'error', 6000); if (e.line) revealLine(e.line, true); }
}, { needsTab: true });
