/* ============================================================
   Редактор надстройки: мастер кнопки, контекстные меню, правка
   подписи на месте, цепочка вызовов над кодом, переименование и
   удаление макросов, список ошибок, состояние файла Excel.
   Панель — ui/addin-dock.js, логика — lang/vba-rename.js.
   ============================================================ */

/* ---------- Состояние файла Excel ---------- */
/** Справа вверху: сохранено ли в .xlam, не меняли ли его в Excel, кнопка «Сохранить» или «Скачать» */
function adkStatus() {
  const box = $('#adkState'); if (!box || !adk.on) return;
  box.innerHTML = ''; if (!adnIs()) return;
  const rec = adn.rec || {}, name = rec.name || (adn.man ? adn.man.file : 'файл Excel'), dirty = rec.dirty || state.tabs.some(t => adnSaves(t) && isDirty(t)), has = !!rec.handle;
  if (adn.outside) box.append(el('button', { class: 'btn btn-sm adk-out', type: 'button', title: `«${name}» сохранили в Excel. Забрать те правки сюда`, html: icon('refresh') + '<span>Изменён в Excel — забрать</span>', onclick: () => runCmd('addinRefresh') }));
  else box.append(el('span', { class: 'adk-note', title: has ? name : '', text: dirty ? 'Есть правки' : has && rec.at ? 'Сохранено ' + new Date(rec.at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' }) : '' }));
  box.append(el('button', { class: 'btn btn-sm' + (dirty ? ' btn-primary' : ''), type: 'button', id: 'adkSave', title: has ? `Записать всё в «${name}» (${kbd('Ctrl+S')})` : 'Получить готовый файл надстройки', html: icon(has ? 'save' : 'download') + `<span>${has ? 'Сохранить' : 'Скачать'}</span>`, onclick: () => runCmd('addinSave') }));
}
function adkMoreMenu(e) {
  const r = e.currentTarget.getBoundingClientRect(), n = adkNode(), R = adkR();
  showMenu([mi('addinDownload', { icon: 'download', label: 'Сохранить как…', disabled: !adnIs() }), mi('addinRefresh', { icon: 'refresh', label: 'Забрать правки из Excel', disabled: !adnIs() }), mi('addinBuild', { icon: 'package', label: 'Что изменилось…', disabled: !adnIs() }), SEP,
    { label: 'Связи: вся схема', icon: 'network', run: () => adnShow(n && n.nodeId && adk.view === 'ribbon' ? { sel: n.nodeId } : { tab: 'map' }) },
    R ? { label: 'XML ленты', icon: 'code', run: () => adkCode(R.path, n && R.root ? R.text.slice(0, n.at).split('\n').length : 1, true) } : null,
    { label: 'Все файлы проекта', icon: 'folder', checked: settings.sidebar, run: () => { settings.sidebar = !settings.sidebar; applyLayout(); } }, mi('addinReport', { icon: 'file' })].filter(Boolean), { x: r.right - 230, y: r.bottom + 4, title: 'Надстройка' });
}

/* ---------- Новая кнопка ---------- */
/** Всё сразу: подпись, что запускать, значок, размер. target — уже выбранный макрос */
async function adkNewButton(target = null) {
  const R = adkR(); if (!R) { await runCmd('addinRibbon'); return; } if (!R.root) return;
  if (adk.view !== 'ribbon') { adk.view = 'ribbon'; adk.sel = null; }
  const list = adkMacros(), inp = (o, v = '') => { const i = el('input', Object.assign({ class: 'cp-input', type: 'text', spellcheck: 'false', autocomplete: 'off' }, o)); i.value = v; return i; };
  const name = inp({ placeholder: 'Например: Посчитать НДС' }, target ? target.name.replace(/_/g, ' ').replace(/([a-zа-яё])([A-ZА-ЯЁ])/g, '$1 $2') : ''), mac = inp({ list: 'adkPickMac', placeholder: 'создать новый' }, target ? target.name : ''), hint = el('div', { class: 'field-hint' }), big = el('input', { type: 'checkbox', checked: true });
  const dl = el('datalist', { id: 'adkPickMac' }); for (const p of list) dl.append(el('option', { value: p.name, label: p.module }));
  let ico = 'HappyFace'; const icons = el('div', { class: 'adk-icons mini' });
  const own = [...adn.images.values()].slice(0, 6).map(f => ({ id: stemOf(f.name), own: true })), put = () => {
    icons.innerHTML = '';
    for (const x of [...own, ...Object.keys(ADK_MSO).map(id => ({ id }))]) { const pic = el('span', { class: 'adn-pic', html: icon(x.own ? 'image' : ADK_MSO[x.id][1]) }); if (x.own) adnRibImage(pic, x.id); const key = (x.own ? '*' : '') + x.id; icons.append(el('button', { class: 'adk-tile' + (ico === key ? ' on' : ''), type: 'button', title: x.own ? x.id : ADK_MSO[x.id][0], onclick: () => { ico = key; put(); } }, pic)); }
  };
  put();
  const plan = () => {
    const v = mac.value.trim(), hit = v && list.find(p => p.name.toLowerCase() === v.toLowerCase()), args = ribbonArgs({ local: 'button' }, 'onAction');
    if (v && !hit) return VBA_NAME.test(v) && !VBA_WORDS.has(v.toLowerCase()) && vbaFreeName(adn.G, v) === v ? { make: v, text: `Будет создан новый макрос ${v}` } : { bad: VBA_NAME.test(v) ? `Имя «${v}» занято` : 'Имя макроса — буквы, цифры и «_»' };
    if (!hit) { const n = vbaFreeName(adn.G, vbaNameFrom(name.value) || 'Кнопка_Click'); return { make: n, text: `Будет создан новый макрос ${n}` }; }
    if (hit.params.length && /IRibbonControl/i.test(hit.params[0]) && hit.params.filter(p => !/^(Optional|ParamArray)\b/i.test(p)).length === 1) return { use: hit.name, text: `Кнопка запустит ${hit.module}.${hit.name}` };
    if (hit.params.some(p => !/^(Optional|ParamArray)\b/i.test(p))) return { bad: `${hit.name} ждёт параметры (${hit.params.join(', ')}) — кнопка их не передаст` };
    const n = vbaFreeName(adn.G, 'Кн_' + hit.name); return { make: n, call: `${hit.module}.${hit.name}`, args, text: `${hit.name} не изменится: его вызовет обработчик ${n}` };
  };
  const show = () => { const p = plan(); hint.textContent = p.bad || p.text; hint.classList.toggle('bad', !!p.bad); };
  name.addEventListener('input', show); mac.addEventListener('input', show); show();
  const res = await openModal({
    title: 'Новая кнопка', width: 520, onOpen: () => setTimeout(() => { name.focus(); name.select(); }, 60), autofocus: false,
    body: el('div', { class: 'adk-new' }, el('label', { class: 'field-label', text: 'Подпись' }), name, el('label', { class: 'field-label', text: 'Макрос' }), mac, dl, hint, el('label', { class: 'field-label', text: 'Значок' }), icons, el('label', { class: 'check' }, big, el('span', { text: 'Большая кнопка' }))),
    buttons: [{ label: 'Отмена', value: null }, { label: 'Добавить', primary: true, onClick: () => { const p = plan(); if (!name.value.trim()) { name.focus(); return false; } if (p.bad) { mac.focus(); return false; } return Object.assign(p, { label: name.value.trim(), big: big.checked, ico }); } }],
  });
  if (!res) return;
  const xml = { label: res.label, onAction: res.use || res.make, [res.ico[0] === '*' ? 'image' : 'imageMso']: res.ico.replace(/^\*/, '') };
  await adkAdd('button', xml);
  if (!res.big && adkNode() && adkNode().attrs.size) { const p = adk.sel; await adkEdit(t => ribSet(t, p, { size: null })); }
  if (res.make) {
    const args = ribbonArgs({ local: 'button' }, 'onAction'), code = res.call ? `Public Sub ${res.make}(${args.join(', ')})\r\n    ${res.call}\r\nEnd Sub\r\n` : ribbonStub(res.make, args, res.label);
    await adnAppend(await adnHome(), code, 1); await adkRefresh();
  } else if (adk.sel) adkSelect(adk.sel, true);
}

/* ---------- Меню элементов ленты ---------- */
function adkCtlMenu(path, x, y) {
  const R = adkR(), n = R && R.root && ribAt(R.root, path); if (!n) return;
  const g = n.nodeId && adn.G.nodes.get(n.nodeId), c = g && g.callbacks.find(k => k.to), m = c && adn.G.nodes.get(c.to), box = /^(tab|group)$/.test(n.local), set = a => adkEdit(t => ribSet(t, path, a));
  const up = ribAt(R.root, path.slice(0, -1)), can = k => Object.hasOwn(RIB_PROPS, n.local) && RIB_PROPS[n.local].includes(k);
  showMenu([m ? { label: 'Открыть код', icon: 'code', run: () => adkCode(m.path, m.line, true) } : can('onAction') ? { label: 'Создать макрос', icon: 'plus', run: () => adkMakeMacro(n, 'onAction') } : null,
    can('label') ? { label: 'Изменить подпись', icon: 'pencil', key: 'F2', run: () => adkInline(path) } : null,
    can('image') ? { label: 'Значок…', icon: 'image', run: () => adkImagePick(n, path) } : null,
    can('size') && up && !ribNoSize(up.local) ? { label: 'Большая', checked: n.attrs.size === 'large', run: () => set({ size: n.attrs.size === 'large' ? null : 'large' }) } : null, SEP,
    box || ribCan(up.local, 'button') ? { label: box ? 'Добавить кнопку…' : 'Кнопка рядом…', icon: 'plus', run: () => adkNewButton() } : null,
    { label: 'Дублировать', icon: 'copy', key: kbd('Ctrl+D'), run: adkCopy }, { label: 'Левее', icon: 'arrow-left', key: 'Alt+←', run: () => adkShift(-1) }, { label: 'Правее', icon: 'arrow-right', key: 'Alt+→', run: () => adkShift(1) }, SEP,
    { label: 'Удалить', icon: 'trash', key: 'Del', danger: true, run: adkDelete }].filter(Boolean), { x, y, title: adnDyn(n) });
}
/** Подпись — прямо на ленте */
function adkInline(path) {
  const R = adkR(), n = R && R.root && ribAt(R.root, path); if (!n || !path.length || !(Object.hasOwn(RIB_PROPS, n.local) && RIB_PROPS[n.local].includes('label'))) return;
  if (adkKey(adk.sel) !== adkKey(path)) adkSelect(path);
  const host = n.local === 'tab' ? $('.adk-tab.on') : n.local === 'group' ? $('.adn-group.sel .adn-group-name') : $(`.adk-canvas .adn-ctl[data-p="${adkKey(path)}"]`); if (!host) return;
  const r = host.getBoundingClientRect(), i = el('input', { class: 'cp-input adk-inline', type: 'text', spellcheck: 'false', 'aria-label': 'Подпись' }); let done = false;
  i.value = n.attrs.label || ''; Object.assign(i.style, { left: r.left + 'px', top: (n.attrs.size === 'large' ? r.top + r.height * .46 : r.top + (r.height - 28) / 2) + 'px', width: Math.max(r.width, 130) + 'px' });
  const end = ok => { if (done) return; done = true; const v = i.value.trim(); i.remove(); $('#adnDock').focus({ preventScroll: true }); if (ok && v && v !== n.attrs.label) adkEdit(t => ribSet(t, path, { label: v })); };
  i.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') { e.preventDefault(); end(false); } });
  i.addEventListener('blur', () => end(true));
  $('#overlays').append(i); i.focus(); i.select();
}

/* ---------- Цепочка вызовов над кодом ---------- */
function adkPath() {
  const box = $('#adnPath'); if (!box || !adk.on) return;
  const n = adk.proc && adn.G.nodes.get(adk.proc); box.innerHTML = ''; box.hidden = !n; if (!n) return;
  const G = adn.G, uniq = (l, k) => [...new Map(l.map(e => [e[k], G.nodes.get(e[k])])).values()].filter(Boolean), from = uniq(G.inc.get(n.id) || [], 'from'), to = uniq(G.out.get(n.id) || [], 'to');
  const go = x => { if (x.type === 'ctl' && x.ui === 'ribbon') { adk.view = 'ribbon'; adk.rib = x.path; ribWalk(adkR().root, (e, p) => { if (e.nodeId === x.id) adkSelect(p); }); } else if (x.type === 'ctl' && x.ui === 'form') { adk.view = 'forms'; adk.form = x.module.toLowerCase(); adk.ctl = x.name; adkRender(); } else if (x.type === 'ctl') adnShow({ sel: x.id }); else adkCode(x.path, x.line); };
  const chip = x => { const [c, k] = adnLook(x); return el('button', { class: 'adn-chip', type: 'button', style: { '--bc': `var(${c})` }, title: `${k}${x.type === 'proc' ? ' · модуль ' + x.module : x.group ? ' · ' + x.group : ''}`, text: x.label, onclick: () => go(x) }); };
  const row = l => { const o = l.slice(0, 5).map(chip); if (l.length > 5) o.push(el('button', { class: 'adn-chip', type: 'button', style: { '--bc': 'var(--muted)' }, text: `ещё ${l.length - 5}`, onclick: e => { const r = e.currentTarget.getBoundingClientRect(); showMenu(l.slice(5).map(x => ({ label: x.label, run: () => go(x) })), { x: r.left, y: r.bottom + 4, title: 'Ещё' }); } })); return o; };
  const arrow = () => el('span', { class: 'adk-arr', html: icon('arrow-right') });
  if (from.length) box.append(...row(from), arrow()); else if (n.modKind === 'bas') box.append(el('span', { class: 'adk-note', text: 'никто не вызывает' }), arrow());
  box.append(el('b', { text: n.name }));
  if (to.length) box.append(arrow(), ...row(to));
  if (adkCanButton(n)) box.append(el('div', { class: 'flex1' }), el('button', { class: 'btn btn-sm', type: 'button', title: 'Сделать для этого макроса кнопку на ленте', html: icon('plus') + '<span>На ленту</span>', onclick: () => adkNewButton(n) }));
}
/** Макрос без обязательных параметров, которого на ленте ещё нет */
const adkCanButton = n => !!(adkR() && n.type === 'proc' && n.modKind === 'bas' && /^Sub$/i.test(n.kind) && !/private/i.test(n.scope) && !n.params.some(p => !/^(Optional|ParamArray)\b/i.test(p)) && !(adn.G.inc.get(n.id) || []).some(e => { const x = adn.G.nodes.get(e.from); return e.kind === 'ribbon' || (x && x.entry === 'ribbon'); }));

/* ---------- Меню макросов и модулей ---------- */
function adkProcMenu(p, x, y) {
  showMenu([{ label: 'Открыть', icon: 'code', run: () => adkCode(p.path, p.line, true) }, adkCanButton(p) ? { label: 'Сделать кнопку на ленте…', icon: 'layout', run: () => adkNewButton(p) } : null,
    { label: 'Связи макроса', icon: 'network', run: () => adnShow({ sel: p.id }) }, SEP,
    { label: 'Переименовать везде…', icon: 'pencil', run: () => adkRename(p.id) }, { label: 'Удалить…', icon: 'trash', danger: true, run: () => adkDropProc(p.id) }].filter(Boolean), { x, y, title: p.name });
}
function adkModMenu(M, x, y) {
  showMenu([{ label: 'Открыть', icon: 'code', run: () => adkCode(M.path) }, { label: 'Новый макрос…', icon: 'plus', run: () => adkNewProc(M) }, { label: 'Новый модуль…', icon: 'plus', run: adkNewModule }, { label: 'Связи модуля', icon: 'network', run: () => adnShow({ sel: M.id }) }, SEP,
    { label: 'Переименовать везде…', icon: 'pencil', disabled: !/^(bas|cls)$/.test(M.kind), run: () => adkRename(M.id) }, { label: 'Удалить модуль…', icon: 'trash', danger: true, disabled: M.kind === 'doc', run: () => adkDropModule(M.id) }], { x, y, title: M.name });
}
async function adkNewProc(M) {
  const why = v => !VBA_NAME.test(v) ? 'Имя: буквы, цифры и «_», начиная с буквы' : VBA_WORDS.has(v.toLowerCase()) ? 'Это служебное слово VBA' : M.procs.has(v.toLowerCase()) || M.vars.has(v.toLowerCase()) || adn.G.modules.some(m => m.name.toLowerCase() === v.toLowerCase()) ? 'Имя занято' : '';
  const v = await promptDialog('Новый макрос', `Имя макроса в модуле «${M.name}»:`, vbaFreeName(adn.G, 'Макрос'), { okLabel: 'Создать', validate: x => why(x.trim()) });
  if (v) { await adnAppend(M.path, `Public Sub ${v.trim()}()\r\n    \r\nEnd Sub\r\n`, 1); await adkRefresh(); }
}
/** Переименовать макрос или модуль во всём проекте */
async function adkRename(id) {
  await adnSoft(); const n = adn.G.nodes.get(id); if (!n) return;
  const lock = vbaRenameWhy(adn.G, n, n.name); if (lock) { toast(lock, 'info', 5000); return; }
  const v = await promptDialog(n.type === 'mod' ? 'Переименовать модуль' : 'Переименовать макрос', 'Новое имя:', n.name, { okLabel: 'Переименовать везде', hint: 'Изменится в коде всех модулей, на ленте и у кнопок на листах', validate: x => vbaRenameWhy(adn.G, n, x.trim()) });
  if (!v || v.trim() === n.name) return;
  const name = v.trim();
  try {
    const out = vbaRename(adn.G, adn.src, n, name), pr = state.project;
    for (const [p, text] of out) {
      if (!officeIsCode(p) && !p.startsWith(OFFICE_UI)) { await adnCloseTabs([p]); await writeFileAt(pr.handle, p, encodeText(text, 'utf-8').bytes); continue; }
      let t = findTabByPath(p); if (!t) { t = await openFileHandle(await resolveFileHandle(p), { path: p, activate: false }); if (!t) throw new Error('не открылся ' + p); t.quiet = true; }
      adkReplace(t.model, t.model.getValue(), text); await saveTab(t, { quiet: true });
    }
    if (n.type === 'mod') { // имя файла — как у модуля
      const t = findTabByPath(n.path), bytes = encodeText(t.model.getValue(), t.encoding).bytes, to = `${dirOf(n.path)}/${name}.${extOf(n.path)}`, cur = state.active === t;
      if (to.toLowerCase() !== n.path.toLowerCase() && !(await projectFileExists(to))) { await writeFileAt(pr.handle, to, bytes); await closeTab(t, { force: true }); await adnRemove(n.path); if (cur) await openFileByPath(to); }
    }
    await refreshTree(); adnTouch(); adk.full = true; await adkRefresh();
    toast(`Переименовано: ${n.name} → ${name}. Файлов изменено: ${out.size}`, 'ok', 3500);
  } catch (e) { toast('Не удалось переименовать: ' + e.message, 'error', 6000); adk.full = true; await adkRefresh(); }
}
const adkUsers = id => [...new Set((adn.G.inc.get(id) || []).map(e => adn.G.nodes.get(e.from)).filter(Boolean).map(x => x.label))];
async function adkDropProc(id) {
  await adnSoft(); const n = adn.G.nodes.get(id), who = n ? adkUsers(id) : []; if (!n) return;
  if (who.length && !(await confirmDialog('Удалить макрос', `«${n.name}» используют: ${who.slice(0, 6).join(', ')}${who.length > 6 ? ` и ещё ${who.length - 6}` : ''}. Без него они перестанут работать. Удалить?`, { okLabel: 'Удалить', danger: true }))) return;
  if (n.spans.some(s => s[1] == null)) { toast('Процедура объявлена в ветках #If или не закрыта — удалите её вручную', 'warn', 5000); await adkCode(n.path, n.line, true); return; }
  const t = await adkCode(n.path, n.line); if (!t) return;
  const was = t.model.getValue(); adkReplace(t.model, was, vbaDropProc(was, n)); await adkRefresh();
  toast(`Удалено: ${n.name}. Вернуть — ${kbd('Ctrl+Z')} в коде`, 'info', 3000);
}
async function adkDropModule(id) {
  await adnSoft(); const M = adn.G.nodes.get(id), m = adn.G.modules.find(x => x.id === id); if (!M) return;
  const who = [...new Set([M.id, ...[...m.procs.values()].map(p => p.id)].flatMap(x => (adn.G.inc.get(x) || []).map(e => adn.G.nodes.get(e.from)).filter(y => y && y.path !== M.path).map(y => y.label)))];
  if (!(await confirmDialog('Удалить модуль', `Модуль «${M.name}» и его макросы (${m.procs.size}) исчезнут из надстройки.${who.length ? ' Их используют: ' + who.slice(0, 6).join(', ') + '.' : ''} Прежние версии файла остаются в папке ${OFFICE_BACKUP}`, { okLabel: 'Удалить', danger: true }))) return;
  try { await adnCloseTabs([M.path]); await adnRemove(M.path); await refreshTree(); adnTouch(); adk.full = true; await adkRefresh(); toast('Удалён модуль ' + M.name, 'info', 2500); }
  catch (e) { toast('Не удалось удалить: ' + e.message, 'error', 6000); }
}

/* ---------- Ошибки и исправления ---------- */
function adkCheck(props) {
  const P = adn.G.problems.filter(p => p.level !== 'info'), can = P.filter(p => p.stub || p.fix);
  props.append(el('div', { class: 'adk-ph' }, el('b', { text: P.length ? 'Что исправить' : 'Ошибок нет' }), el('div', { class: 'flex1' }), adkBtn('x', 'Закрыть список', () => { adk.side = ''; adkRender(); })));
  if (can.length > 1) props.append(el('button', { class: 'btn btn-primary', type: 'button', text: `Исправить всё (${can.length})`, onclick: () => adkFix(can) }));
  for (const p of P.slice(0, 200)) props.append(el('div', { class: 'adk-err ' + p.level }, el('span', { text: p.message }), el('div', { class: 'adk-in' },
    p.stub || p.fix ? el('button', { class: 'btn btn-sm', type: 'button', text: p.stub ? 'Создать макрос' : 'Исправить', onclick: () => adkFix([p]) }) : null,
    p.path ? el('button', { class: 'btn btn-sm', type: 'button', text: 'Показать', onclick: () => adkShowAt(p) }) : null)));
}
function adkShowAt(p) {
  if (p.from) { const x = adn.G.nodes.get(p.from); if (x && x.ui === 'ribbon') { adk.view = 'ribbon'; adk.rib = x.path; ribWalk(adkR().root, (e, q) => { if (e.nodeId === x.id) adkSelect(q); }); return; } }
  if (/\.(bas|cls|frm)$/i.test(p.path) || p.path.startsWith(OFFICE_UI)) adkCode(p.path, p.line, true); else adnShow({ tab: 'check' });
}
/** Дописать параметры, открыть доступ, создать недостающие макросы */
async function adkFix(list) {
  const by = new Map(); for (const p of list) if (p.fix && !(p.fix.args && adkCalled(p.fix.to))) { const m = adn.G.nodes.get(p.fix.to || p.fix.pub); if (m) { if (!by.has(m.path)) by.set(m.path, []); by.get(m.path).push([m, p.fix]); } }
  for (const [path, l] of by) {
    const t = await adkCode(path, l[0][0].line); if (!t) continue;
    const was = t.model.getValue(); let s = was; for (const [m, f] of l) s = f.args ? vbaAddParams(s, m.line, f.args) : vbaMakePublic(s, m.line);
    adkReplace(t.model, was, s);
  }
  const stubs = list.filter(p => p.stub); if (stubs.length) await adnStubs(stubs);
  await adkRefresh();
  if (!adn.G.problems.some(p => p.level !== 'info')) { adk.side = ''; adkRender(); }
  if (!stubs.length && by.size) toast('Исправлено', 'ok', 1600);
}
cmd('addinRename', 'VBA: переименовать макрос везде…', async () => {
  if (!state.project) { toast('Откройте надстройку или проект с модулями VBA', 'info'); return; }
  await adnLoad(); const n = adnAtCursor(true); if (n && (n.type === 'proc' || n.type === 'mod')) await adkRename(n.id); else toast('Поставьте курсор на имя макроса', 'info', 2500);
}, { needsTab: true });
cmd('addinButton', 'Надстройка: новая кнопка на ленте…', async () => { if (!adk.on) await adkShow(); if (adk.on) await adkNewButton(); });
