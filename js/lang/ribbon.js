/* ============================================================
   Правка ленты (customUI) прямо в тексте XML: свойства, новые
   элементы, перенос, удаление. Остальной текст не меняется.
   Место элемента — путь: номера детей от корня, [0, 0, 2].
   Без DOM. Разбор — lang/xml.js, окно — ui/addin-dock.js.
   ============================================================ */
const RIB_CTLS = ['button', 'toggleButton', 'checkBox', 'editBox', 'comboBox', 'dropDown', 'gallery', 'menu', 'dynamicMenu', 'splitButton', 'labelControl', 'box', 'buttonGroup', 'control'];
const RIB_MENU = ['button', 'toggleButton', 'checkBox', 'gallery', 'menu', 'dynamicMenu', 'splitButton', 'menuSeparator', 'control'];
/** Что внутри чего допускает схема Office */
const RIB_IN = {
  tabs: ['tab'], tab: ['group'], group: [...RIB_CTLS, 'separator', 'dialogBoxLauncher'], box: RIB_CTLS, menu: RIB_MENU, contextMenu: RIB_MENU,
  buttonGroup: ['button', 'toggleButton', 'gallery', 'menu', 'dynamicMenu', 'splitButton', 'control'], dropDown: ['item'], comboBox: ['item'], gallery: ['item'],
};
const ribCan = (parent, kind) => Object.hasOwn(RIB_IN, parent) && RIB_IN[parent].includes(kind);
const ribNoSize = parent => /^(menu|contextMenu|buttonGroup)$/.test(parent); // у пунктов меню размера нет
/** Свойства, которые показываем для каждого вида; обработчики — on… и get… */
const RIB_PROPS = {
  customUI: ['onLoad'], tab: ['label', 'insertAfterMso', 'keytip', 'visible'], group: ['label', 'visible'],
  button: ['label', 'onAction', 'image', 'size', 'screentip', 'supertip', 'keytip', 'showLabel', 'enabled', 'visible'],
  toggleButton: ['label', 'onAction', 'getPressed', 'image', 'size', 'screentip', 'supertip', 'keytip', 'showLabel', 'enabled', 'visible'],
  checkBox: ['label', 'onAction', 'getPressed', 'screentip', 'supertip', 'keytip', 'enabled', 'visible'],
  editBox: ['label', 'onChange', 'getText', 'sizeString', 'maxLength', 'image', 'screentip', 'supertip', 'enabled', 'visible'],
  comboBox: ['label', 'onChange', 'getText', 'sizeString', 'image', 'screentip', 'supertip', 'enabled', 'visible'],
  dropDown: ['label', 'onAction', 'getSelectedItemIndex', 'sizeString', 'image', 'screentip', 'supertip', 'enabled', 'visible'],
  gallery: ['label', 'onAction', 'image', 'size', 'columns', 'rows', 'screentip', 'supertip', 'enabled', 'visible'],
  menu: ['label', 'image', 'size', 'screentip', 'supertip', 'enabled', 'visible'],
  dynamicMenu: ['label', 'getContent', 'image', 'size', 'screentip', 'supertip', 'enabled', 'visible'],
  labelControl: ['label', 'screentip', 'visible'], item: ['label', 'image'], box: ['boxStyle', 'visible'], buttonGroup: ['visible'], separator: ['visible'], menuSeparator: ['title'],
  splitButton: ['size', 'enabled', 'visible'], control: ['label', 'image', 'size', 'enabled', 'visible'],
};
/** Обработчики, которые можно добавить к свойствам: вместо постоянного значения его возвращает макрос */
const RIB_MORE = {
  tab: ['getLabel', 'getVisible'], group: ['getLabel', 'getVisible'], comboBox: ['getItemCount', 'getItemLabel'], dropDown: ['getItemCount', 'getItemLabel'], gallery: ['getItemCount', 'getItemLabel', 'getItemImage'],
  labelControl: ['getLabel', 'getVisible'], box: ['getVisible'], separator: ['getVisible'], customUI: ['loadImage'], item: [], menuSeparator: ['getTitle'], buttonGroup: ['getVisible'],
};
const ribMore = kind => [...(/^(comboBox|dropDown|gallery)$/.test(kind) ? RIB_MORE[kind] : []), ...(Object.hasOwn(RIB_MORE, kind) && !/^(comboBox|dropDown|gallery)$/.test(kind) ? RIB_MORE[kind] : ['getLabel', 'getEnabled', 'getVisible', 'getImage', 'getScreentip'])]
  .filter(a => !(a === 'getImage' && /^(checkBox|splitButton)$/.test(kind)) && !(a === 'getLabel' && kind === 'splitButton'));
/** Взаимоисключающие атрибуты: Office не покажет ленту, если указаны оба */
const RIB_ONE_OF = [['image', 'imageMso', 'getImage'], ...['label', 'visible', 'enabled', 'size', 'screentip', 'supertip', 'keytip', 'showLabel', 'showImage', 'title'].map(a => [a, 'get' + a[0].toUpperCase() + a.slice(1)]), ['insertAfterMso', 'insertBeforeMso', 'insertAfterQ', 'insertBeforeQ']];

const ribAt = (root, path) => path.reduce((n, i) => n && n.children[i], root) || null;
/** Обход: fn(элемент, путь, родитель) */
function ribWalk(root, fn) { (function go(n, path, up) { fn(n, path, up); n.children.forEach((c, i) => go(c, [...path, i], n)); })(root, [], null); }
/** Строение без значений: правка по пути верна, пока оно то же */
function ribShape(root) { let s = ''; ribWalk(root, (n, p) => { s += p.length + n.local + ';'; }); return s; }
function ribRoot(text) { const { root, error } = xmlParse(text); if (error) throw Object.assign(new Error(error.message), { line: error.line }); return root; }
/** Самый вложенный элемент на позиции offset → путь */
function ribPathAt(root, offset) { let best = null; ribWalk(root, (n, p) => { if (offset >= n.at && offset <= n.end) best = p; }); return best; }
const ribIndent = (text, at) => /^[ \t]*/.exec(text.slice(text.lastIndexOf('\n', at - 1) + 1))[0]; // отступ строки
const ribEsc = v => xmlEscape(v).replace(/\r\n?|\n/g, '&#10;');

/** Поставить (или убрать — null) атрибуты; несовместимые с ними убираются сами */
function ribSet(text, path, attrs) {
  const n = ribAt(ribRoot(text), path); if (!n) return text;
  const want = new Map(Object.entries(attrs));
  for (const [k, v] of Object.entries(attrs)) if (v != null) for (const g of RIB_ONE_OF) if (g.includes(k)) for (const x of g) if (x !== k && x in n.attrs && !want.get(x)) want.set(x, null);
  const edits = []; let add = '';
  for (const [k, v] of want) {
    if (!(k in n.attrs)) { if (v != null) add += ` ${k}="${ribEsc(v)}"`; continue; }
    const a = n.pos[k], m = /^[^\s=]+\s*=\s*(["'])/.exec(text.slice(a, a + 400)), end = text.indexOf(m[1], a + m[0].length) + 1;
    if (v != null) edits.push([a, end, `${k}="${ribEsc(v)}"`]);
    else edits.push([a - /\s*$/.exec(text.slice(0, a).slice(-400))[0].length, end, '']);
  }
  if (add) { const last = Object.keys(n.pos).reduce((m, k) => Math.max(m, n.pos[k]), 0); let at = n.open - (n.self ? 2 : 1); while (at > last && /\s/.test(text[at - 1])) at--; edits.push([at, at, add]); }
  for (const [a, b, s] of edits.sort((x, y) => y[0] - x[0] || y[1] - x[1])) text = text.slice(0, a) + s + text.slice(b);
  return text;
}
/** Вставить xml ребёнком parent на место index → { text, path } */
function ribInsert(text, parent, index, xml) {
  const p = ribAt(ribRoot(text), parent); if (!p) throw new Error('Элемент ленты не найден');
  const kids = p.children; index = Math.max(0, Math.min(index, kids.length));
  const pi = ribIndent(text, p.at), step = kids.length ? '' : /^\t/.test(pi) ? '\t' : '  ', own = kids.length ? ribIndent(text, kids[0].at) : pi + step;
  let out;
  if (p.self) out = text.slice(0, p.end - 2).trimEnd() + `>\n${own}${xml}\n${pi}</${p.name}>` + text.slice(p.end);
  else if (!kids.length) out = text.slice(0, p.open) + `\n${own}${xml}\n${pi}` + text.slice(p.open).replace(/^\s+/, '');
  else if (index < kids.length) out = text.slice(0, kids[index].at) + xml + '\n' + own + text.slice(kids[index].at);
  else { const e = kids[kids.length - 1].end; out = text.slice(0, e) + '\n' + own + xml + text.slice(e); }
  return { text: out, path: [...parent, index] };
}
/** Кнопка угла и кнопка-список неделимы: удаляем и копируем целиком */
const ribWhole = (root, path) => { const up = path.length && ribAt(root, path.slice(0, -1)); return up && /^(dialogBoxLauncher|splitButton)$/.test(up.local) ? path.slice(0, -1) : path; };
function ribRemove(text, path) {
  path = ribWhole(ribRoot(text), path);
  const n = ribAt(ribRoot(text), path); if (!n || !path.length) return text;
  return text.slice(0, n.at).replace(/[ \t]*$/, '').replace(/\r?\n$/, '') + text.slice(n.end);
}
function ribXml(text, path) { const n = ribAt(ribRoot(text), path); return text.slice(n.at, n.end); }
/** Перенести элемент: to — путь родителя, index — перед каким ребёнком (в нынешней нумерации) → { text, path } */
function ribMove(text, from, to, index) {
  const root = ribRoot(text); from = ribWhole(root, from);
  const n = ribAt(root, from), p = ribAt(root, to);
  if (!n || !p || !ribCan(p.local, n.local)) throw new Error('Сюда этот элемент поставить нельзя');
  if (from.every((x, i) => to[i] === x)) throw new Error('Нельзя перенести элемент внутрь него самого');
  const last = p.children.findIndex(c => c.local === 'dialogBoxLauncher'); // кнопка угла по схеме последняя
  if (last >= 0 && n !== p.children[last]) { if (n.local === 'dialogBoxLauncher') throw new Error('Кнопка угла в группе может быть только одна'); index = Math.min(index, last); }
  let xml = ribXml(text, from);
  if (ribNoSize(p.local) && n.attrs.size) xml = ribSet(xml, [], { size: null });
  const r = ribInsert(text, to, index, xml), k = to.length, src = from.slice();
  if (src.length > k && to.every((x, i) => src[i] === x) && r.path[k] <= src[k]) src[k]++;
  const out = ribRemove(r.text, src), dst = r.path.slice(), j = src.length - 1;
  if (dst.length > j && src.slice(0, j).every((x, i) => dst[i] === x) && src[j] < dst[j]) dst[j]--;
  return { text: out, path: dst };
}
function ribFreeId(text, base, used = new Set()) {
  const ids = new Set([...text.matchAll(/\bid\s*=\s*["']([^"']*)["']/g)].map(m => m[1])); let i = 1;
  while (ids.has(base + i) || used.has(base + i)) i++;
  used.add(base + i); return base + i;
}
/** Копия рядом, с новыми id → { text, path } */
function ribCopy(text, path) {
  path = ribWhole(ribRoot(text), path);
  if (ribAt(ribRoot(text), path).local === 'dialogBoxLauncher') throw new Error('Кнопка угла в группе может быть только одна');
  const used = new Set();
  const xml = ribXml(text, path).replace(/(\sid\s*=\s*)(["'])([^"']*)\2/g, (m, a, q, id) => a + q + ribFreeId(text, id.replace(/\d+$/, '') || 'id', used) + q);
  return ribInsert(text, path.slice(0, -1), path[path.length - 1] + 1, xml);
}
const RIB_NEW = {
  tab: ['tab', 'Новая вкладка'], group: ['grp', 'Новая группа'], button: ['btn', 'Кнопка'], toggleButton: ['tgl', 'Переключатель'], checkBox: ['chk', 'Флажок'], editBox: ['edt', 'Поле'],
  comboBox: ['cmb', 'Поле со списком'], dropDown: ['lst', 'Список'], menu: ['mnu', 'Меню'], labelControl: ['lbl', 'Надпись'], item: ['itm', 'Пункт'], separator: ['sep', ''], menuSeparator: ['sep', ''], box: ['box', ''],
};
/** Добавить новый элемент вида kind → { text, path } */
function ribAdd(text, parent, index, kind) {
  const p = ribAt(ribRoot(text), parent), [pre, label] = RIB_NEW[kind], used = new Set();
  if (!p || !ribCan(p.local, kind)) throw new Error('Сюда этот элемент поставить нельзя');
  const px = p.name.includes(':') ? p.name.replace(/:.*$/, ':') : '', id = k => ribFreeId(text, k, used), big = !ribNoSize(p.local) && p.local !== 'box';
  let a = ` id="${id(pre)}"` + (label ? ` label="${label}"` : ''), inner = '';
  if (kind === 'button' || kind === 'toggleButton' || kind === 'menu') a += (big ? ' size="large"' : '') + ` imageMso="${kind === 'menu' ? 'TableInsert' : 'HappyFace'}"`;
  if (kind === 'editBox' || kind === 'comboBox' || kind === 'dropDown') a += ' sizeString="WWWWWWWW"';
  if (kind === 'menu') inner = `<${px}button id="${id('btn')}" label="Пункт меню"/>`;
  if (kind === 'dropDown' || kind === 'comboBox') inner = `<${px}item id="${id('itm')}" label="Первый"/>\n<${px}item id="${id('itm')}" label="Второй"/>`;
  const own = p.children.length ? ribIndent(text, p.children[0].at) : ribIndent(text, p.at) + '  ';
  const xml = inner ? `<${px}${kind}${a}>\n${inner.split('\n').map(l => own + '  ' + l).join('\n')}\n${own}</${px}${kind}>` : `<${px}${kind}${a}/>`;
  // кнопка угла группы по схеме — всегда последняя
  const last = p.children.findIndex(c => c.local === 'dialogBoxLauncher');
  return ribInsert(text, parent, last >= 0 ? Math.min(index, last) : index, xml);
}
/** Куда поставить новый элемент относительно выбранного → { parent, index } или null */
function ribPlace(root, sel, kind) {
  for (let p = sel || []; ; p = p.slice(0, -1)) {
    const n = ribAt(root, p);
    if (n && ribCan(n.local, kind)) { const next = sel && sel.length > p.length ? sel[p.length] + 1 : n.children.length; return { parent: p, index: next }; }
    if (!p.length) break;
  }
  let hit = null; ribWalk(root, (n, p) => { if (!hit && ribCan(n.local, kind) && !/^(menu|contextMenu|box|buttonGroup)$/.test(n.local)) hit = { parent: p, index: n.children.length }; });
  return hit;
}

/** Дописать недостающие параметры в заголовок процедуры (строка line, с 1) — имена, что уже есть, остаются */
function vbaAddParams(text, line, args) {
  let at = 0; for (let i = 1; i < line; i++) { at = text.indexOf('\n', at) + 1; if (!at) return text; }
  const m = /^[^\n(]*?\b(?:Sub|Function)\s+[\w\u0400-\u04FF]+/i.exec(text.slice(at)); if (!m) return text;
  let a = at + m[0].length, b = a, have = [];
  if (/^\s*\(/.test(text.slice(a))) {
    a = text.indexOf('(', a); let d = 0; for (b = a; b < text.length; b++) { if (text[b] === '(') d++; else if (text[b] === ')' && !--d) break; } b++;
    have = vlSplit(text.slice(a + 1, b - 1)).map(s => s.trim()).filter(Boolean);
  }
  return have.length >= args.length ? text : text.slice(0, a) + `(${[...have, ...args.slice(have.length)].join(', ')})` + text.slice(b);
}
/** События элементов форм: параметры обработчика */
const FORM_EVENTS = {
  Click: '', Change: '', AfterUpdate: '', Enter: '', Initialize: '', Activate: '', Terminate: '', SpinUp: '', SpinDown: '',
  DblClick: 'ByVal Cancel As MSForms.ReturnBoolean', Exit: 'ByVal Cancel As MSForms.ReturnBoolean', BeforeUpdate: 'ByVal Cancel As MSForms.ReturnBoolean',
  KeyDown: 'ByVal KeyCode As MSForms.ReturnInteger, ByVal Shift As Integer', QueryClose: 'Cancel As Integer, CloseMode As Integer',
};
const FORM_KIND_EVENTS = {
  UserForm: ['Initialize', 'Activate', 'QueryClose', 'Terminate', 'Click'], CommandButton: ['Click', 'Enter', 'Exit'], Label: ['Click', 'DblClick'], Image: ['Click', 'DblClick'],
  TextBox: ['Change', 'AfterUpdate', 'BeforeUpdate', 'Enter', 'Exit', 'KeyDown'], ComboBox: ['Change', 'Click', 'AfterUpdate', 'Enter', 'Exit'], ListBox: ['Click', 'DblClick', 'Change'],
  CheckBox: ['Click', 'Change'], OptionButton: ['Click', 'Change'], ToggleButton: ['Click', 'Change'], SpinButton: ['Change', 'SpinUp', 'SpinDown'], ScrollBar: ['Change'], MultiPage: ['Change'], TabStrip: ['Change', 'Click'],
};
const formEventStub = (name, ev) => `Private Sub ${name}_${ev}(${FORM_EVENTS[ev] || ''})\r\n    \r\nEnd Sub\r\n`;
