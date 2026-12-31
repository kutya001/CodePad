/* ============================================================
   Связи надстройки: лента, формы и кнопки на листах → макросы →
   вызовы между процедурами. Только текст — без DOM.

   vbaLinks({ modules, ribbons, parts, book }) → { nodes, edges, problems, … }
     modules: [{ path, name, kind: bas|cls|frm|doc, text, form }]
     ribbons: [{ path, text }]   parts: [{ path, text }] — листы и рисунки
   Узел: { id, type: 'ctl'|'proc'|'mod', … }   ребро: { from, to, kind, line, path }
   ============================================================ */

/** Обработчики ленты: параметры макроса после control */
const RIB_ARGS = {
  onLoad: ['ribbon As IRibbonUI'], loadImage: ['imageID As String', 'ByRef returnedVal'],
  onChange: ['control As IRibbonControl', 'text As String'],
  onShow: ['contextObject As Object'], onHide: ['contextObject As Object'],
};
const RIB_ACTION = {
  toggleButton: ['control As IRibbonControl', 'pressed As Boolean'], checkBox: ['control As IRibbonControl', 'pressed As Boolean'],
  gallery: ['control As IRibbonControl', 'selectedId As String', 'selectedIndex As Integer'], dropDown: ['control As IRibbonControl', 'selectedId As String', 'selectedIndex As Integer'],
  radioGroup: ['control As IRibbonControl', 'itemId As String', 'itemIndex As Integer'],
};
const RIB_KIND = {
  tab: 'Вкладка', group: 'Группа', button: 'Кнопка', toggleButton: 'Переключатель', checkBox: 'Флажок', menu: 'Меню', dynamicMenu: 'Динамическое меню', splitButton: 'Кнопка с меню',
  gallery: 'Галерея', dropDown: 'Список', comboBox: 'Поле со списком', editBox: 'Поле ввода', labelControl: 'Надпись', box: 'Блок', buttonGroup: 'Группа кнопок', control: 'Встроенная команда',
  command: 'Переопределение команды', customUI: 'Лента', dialogBoxLauncher: 'Кнопка угла группы', contextMenu: 'Контекстное меню', backstage: 'Меню «Файл»', item: 'Пункт', separator: 'Разделитель', menuSeparator: 'Разделитель меню',
};
const isRibCallback = a => /^(on[A-Z]|get[A-Z])/.test(a) || a === 'loadImage';
/** Какие параметры должен принимать макрос для атрибута ленты */
function ribbonArgs(el, attr) {
  if (attr === 'onAction') {
    const args = Object.hasOwn(RIB_ACTION, el.local) ? RIB_ACTION[el.local] : ['control As IRibbonControl'];
    return el.local === 'command' ? [...args, 'ByRef cancelDefault'] : args;
  }
  if (RIB_ARGS[attr]) return RIB_ARGS[attr];
  if (/^getItem/.test(attr) && !/^getItem(Count|Height|Width)$/.test(attr)) return ['control As IRibbonControl', 'index As Integer', 'ByRef returnedVal'];
  return ['control As IRibbonControl', 'ByRef returnedVal'];
}
/** Заготовка макроса для кнопки ленты */
function ribbonStub(name, args, what = '') {
  const val = args.some(a => /returnedVal/.test(a)) ? '    returnedVal = ""' : `    MsgBox "${what.replace(/[\x00-\x1F\x85\u2028\u2029]+/g, ' ').replace(/"/g, '""') || name}"`;
  return `Public Sub ${name.replace(/^.*[.!]/, '')}(${args.join(', ')})\r\n${val}\r\nEnd Sub\r\n`;
}

const VL_ID = /[A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*/g;
const vlCount = (code, k) => { let n = 0; for (const [w] of code.matchAll(/[A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*/g)) if (w.toLowerCase() === k) n++; return n; };
const VL_EVENTS = /^(Click|DblClick|Change|AfterUpdate|BeforeUpdate|Enter|Exit|Initialize|Terminate|Activate|Deactivate|QueryClose|Resize|KeyDown|KeyPress|KeyUp|MouseDown|MouseMove|MouseUp|SpinUp|SpinDown|Scroll|DropButtonClick|BeforeDragOver|BeforeDropOrPaste|Error|AddControl|RemoveControl|Layout|Zoom)$/i;
const VL_AUTO = /^(Auto_?(Open|Close|Activate|Deactivate|Exec|Exit|New))$/i;

/** Объявления переменных: «Dim a As X, b As New Y» → [{ name, type }] */
function vlDecls(code) {
  const m = /^\s*(?:Dim|Static|Private|Public|Global|Const|ReDim(?:\s+Preserve)?)\s+(.*)$/i.exec(code);
  if (!m || /^\s*(?:(?:Public|Private|Global|Friend|Static)\s+)*(?:Sub|Function|Property|Declare|Type|Enum|Event)\b/i.test(code)) return [];
  return vlSplit(m[1].replace(/^Const\s+/i, '')).map(vlVar).filter(Boolean);
}
function vlVar(s) {
  const m = /^\s*(?:(?:Optional|ByVal|ByRef|ParamArray)\s+)*(WithEvents\s+)?([A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*)[%&!#@$^]?(?:\s*\([^)]*\))?(?:\s+As\s+(?:New\s+)?([\w.\u0400-\u04FF]+))?/i.exec(s);
  return m && { name: m[2], type: (m[3] || '').replace(/^.*\./, ''), events: !!m[1] };
}
function vlSplit(s) { const out = []; let d = 0, a = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')') d--; else if (s[i] === ',' && !d) { out.push(s.slice(a, i)); a = i + 1; } } if (s.slice(a).trim()) out.push(s.slice(a)); return out; }
/** Параметры из заголовка процедуры */
function vlParams(code) {
  const i = code.indexOf('('); if (i < 0) return [];
  let d = 0, j = i; for (; j < code.length; j++) { if (code[j] === '(') d++; else if (code[j] === ')' && !--d) break; }
  return vlSplit(code.slice(i + 1, j)).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}
/** Строковые значения логической строки (без комментариев) */
function vlStrings(phys, L) {
  const out = [];
  for (let i = L.start; i <= L.end; i++) { const n = vbaStripLine(phys[i]).code.length; for (const m of phys[i].slice(0, n).matchAll(/"((?:[^"]|"")*)"/g)) if (m[1]) out.push(m[1].replace(/""/g, '"')); }
  return out;
}
/** «'Книга.xlam'!Проект.Модуль.Макрос» → { book, mod, name } */
function vlMacroName(s) {
  const m = /^(?:'([^']*)'!|'?([^!'"]*)!)?(?:[A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*\.(?=[A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*\.))?(?:([A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*)\.)?([A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*)$/.exec(s.trim());
  return m && { book: baseName((m[1] || m[2] || '').replace(/\\/g, '/')), mod: m[3] || '', name: m[4], ext: /!/.test(s) };
}

function vbaLinks({ modules = [], ribbons = [], parts = [], book = '' }) {
  const nodes = new Map(), edges = [], problems = [], eset = new Set(), refs = [], rset = new Set();
  const lc = s => s.toLowerCase();
  const add = n => { if (!nodes.has(n.id)) nodes.set(n.id, n); return nodes.get(n.id); };
  const link = (from, to, kind, extra = {}) => { if (!from || !to || from === to) return; const k = from + '>' + to + '>' + kind; if (eset.has(k)) return; eset.add(k); edges.push(Object.assign({ from, to, kind }, extra)); };
  /** Где стоит имя: n-е вхождение слова в логической строке — по этим местам переименовываем */
  const ref = (to, path, L, at, word) => { const k = lc(word), n = vlCount(L.code.slice(0, at), k), key = `${path}:${L.start}:${k}:${n}`; if (!rset.has(key)) { rset.add(key); refs.push({ to, path, start: L.start, end: L.end, word: k, n }); } };
  const prob = (level, message, o = {}) => problems.push(Object.assign({ level, message }, o));

  /* --- модули и процедуры --- */
  const globals = new Map(); // переменные, константы и функции Windows, видимые из всех модулей
  const mods = [], byMod = new Map(), byProc = new Map(), memberUse = new Set();
  for (const src of modules) {
    const a = vbaAnalyze(src.text, src.kind === 'doc' ? 'cls' : src.kind);
    const M = { id: 'm:' + lc(src.name), type: 'mod', label: src.name, name: src.name, kind: src.kind, path: src.path, line: a.headerEnd + 1, form: src.form || null, a, procs: new Map(), vars: new Map() };
    if (byMod.has(lc(src.name))) { prob('error', `Два модуля с именем «${src.name}»: ${byMod.get(lc(src.name)).path} и ${src.path}`, { path: src.path, line: 1 }); continue; }
    mods.push(M); byMod.set(lc(src.name), M); add(M);
    // ветки #If … #Else — варианты для 32 и 64 бит, повтор процедуры в них — не ошибка
    const cond = []; { let d = 0; a.phys.forEach((l, i) => { if (/^\s*#If\b/i.test(l)) d++; cond[i] = d > 0; if (/^\s*#End\s+If\b/i.test(l)) d = Math.max(0, d - 1); }); }
    const shortcuts = new Map();
    for (const l of a.phys) { const m = /^\s*Attribute\s+([\w\u0400-\u04FF]+)\.VB_ProcData\.VB_Invoke_Func\s*=\s*"([^"\\ ])\\n/i.exec(l); if (m) shortcuts.set(lc(m[1]), m[2]); }
    for (const p of a.procs) {
      const k = lc(p.name), had = M.procs.get(k), L = a.logical.find(x => x.start === p.line);
      if (had) { if (cond[p.line] || (/^Property/i.test(p.kind) && /^Property/i.test(had.kind))) { had.spans.push([p.line, p.endLine]); continue; } prob('error', `В модуле «${M.name}» процедура «${p.name}» объявлена дважды`, { path: M.path, line: p.line + 1 }); continue; }
      const n = add({ id: `p:${lc(M.name)}.${k}`, type: 'proc', label: p.name, name: p.name, module: M.name, modKind: M.kind, kind: p.kind, scope: p.scope || 'Public', path: M.path, line: p.line + 1, params: L ? vlParams(L.code) : [], spans: [[p.line, p.endLine]], entry: '' });
      M.procs.set(k, n);
      if (!byProc.has(k)) byProc.set(k, []);
      byProc.get(k).push(n);
      if (shortcuts.has(k)) { const c = shortcuts.get(k), id = 'k:' + n.id; add({ id, type: 'ctl', ui: 'key', label: 'Ctrl+' + (c !== lc(c) ? 'Shift+' : '') + c.toUpperCase(), kind: 'Горячая клавиша', group: 'Горячие клавиши', path: M.path, line: n.line }); link(id, n.id, 'key', { path: M.path, line: n.line }); n.entry = 'key'; }
    }
    const inProc = i => a.procs.some(p => i >= p.line && i <= (p.endLine == null ? 1e9 : p.endLine));
    M.implements = [];
    let block = '';
    for (const L of a.logical) {
      if (L.blank || L.commentOnly || L.attribute || inProc(L.start)) continue;
      const bm = /^\s*(?:(Public|Private)\s+)?(Type|Enum)\s+[\w\u0400-\u04FF]+\s*$/i.exec(L.code);
      if (bm) { block = bm[2].toLowerCase() + (bm[1] || ''); continue; }
      if (/^\s*End\s+(Type|Enum)\b/i.test(L.code)) { block = ''; continue; }
      if (block) { // члены Enum — константы, поля Type сами по себе не имена
        const w = /^\s*([A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*)/.exec(L.code);
        if (w && /^enum/.test(block)) { const d = { name: w[1], type: '' }; M.vars.set(lc(w[1]), d); if (M.kind === 'bas' && !/private/i.test(block)) globals.set(lc(w[1]), d); }
        continue;
      }
      const dm = /^\s*(?:(Public|Private)\s+)?Declare\s+(?:PtrSafe\s+)?(?:Sub|Function)\s+([\w\u0400-\u04FF]+)/i.exec(L.code);
      if (dm) { const d = { name: dm[2], type: '' }; M.vars.set(lc(dm[2]), d); if (M.kind === 'bas' && !/private/i.test(dm[1] || '')) globals.set(lc(dm[2]), d); continue; }
      for (const d of vlDecls(L.code)) M.vars.set(lc(d.name), d);
      const im = /^\s*Implements\s+([\w\u0400-\u04FF]+)/i.exec(L.code); if (im) M.implements.push(im[1]);
    }
  }
  const isPub = n => !/private/i.test(n.scope);
  const std = name => (byProc.get(lc(name)) || []).filter(n => n.modKind === 'bas' && isPub(n));
  /** Макрос по имени из ленты, OnAction, Run */
  const macro = s => {
    const m = vlMacroName(s); if (!m) return null;
    if (m.book && book && lc(m.book) !== lc(book)) return { name: m.name, hit: null, ext: true }; // макрос другой книги
    if (m.mod) { const M = byMod.get(lc(m.mod)); return { name: m.name, mod: lc(m.mod), hit: M ? M.procs.get(lc(m.name)) || null : null, ext: m.ext && !M }; }
    const l = std(m.name); return { name: m.name, hit: l[0] || (byProc.get(lc(m.name)) || [])[0] || null, many: l.length > 1 ? l : null, ext: m.ext };
  };

  for (const M of mods) if (M.kind === 'bas') for (const L of M.a.logical) if (/^\s*(Public|Global)\s/i.test(L.code)) for (const d of vlDecls(L.code)) globals.set(lc(d.name), d);

  /* --- элементы форм --- */
  const ctlOf = new Map(); // «форма.элемент» → узел
  for (const M of mods) if (M.form) (function walk(list) {
    for (const c of list) {
      if (c.name) { const id = `c:${lc(M.name)}.${lc(c.name)}`; ctlOf.set(id, add({ id, type: 'ctl', ui: 'form', label: c.caption ? c.caption.replace(/\s+/g, ' ') : c.name, name: c.name, kind: c.kind, group: M.name, module: M.name, path: M.path, line: M.line })); }
      if (c.controls) walk(c.controls);
    }
  })(M.form.controls);

  /* --- вызовы --- */
  for (const M of mods) {
    const A = M.a;
    const eventOf = n => {
      if (VL_AUTO.test(n.name) && M.kind === 'bas') return { entry: 'auto', label: n.name, kind: 'Запускается сам' };
      const i = n.name.lastIndexOf('_'); if (i <= 0 || M.kind === 'bas') return null;
      const obj = n.name.slice(0, i), ev = n.name.slice(i + 1), o = lc(obj);
      if (M.kind === 'frm') {
        const c = ctlOf.get(`c:${lc(M.name)}.${o}`); if (c) return { entry: 'event', ctl: c, ev };
        if (o === 'userform') return { entry: 'event', label: `${M.name}: ${ev}`, kind: 'Событие формы' };
      }
      const v = M.vars.get(o); if (v && v.events) return { entry: 'event', label: `${obj}: ${ev}`, kind: 'Событие ' + (v.type || 'объекта') };
      const im = M.implements.find(x => lc(x) === o); if (im) return { entry: 'event', impl: im };
      if (M.kind === 'doc' && !(byProc.get(lc(n.name)) || []).some(x => x !== n && x.modKind === 'bas')) return { entry: 'event', label: `${M.name}: ${/^(workbook|worksheet|document|chart)$/.test(o) ? ev : obj + ' ' + ev}`, kind: /^workbook|^document/.test(o) ? 'Событие книги' : 'Событие листа' };
      if (o === 'class') return { entry: 'event', quiet: true };
      if (M.kind === 'frm' && M.form && VL_EVENTS.test(ev)) return { lost: obj, ev };
      if (M.kind === 'frm' && !M.form && VL_EVENTS.test(ev)) return { entry: 'event', label: `${M.name}: ${obj}`, kind: 'Элемент формы' };
      return null;
    };
    for (const n of M.procs.values()) {
      const e = eventOf(n);
      if (!e) continue;
      if (e.lost) { n.lost = e.lost; continue; }
      n.entry = e.entry;
      if (e.quiet || e.impl) continue;
      const id = e.ctl ? e.ctl.id : 'e:' + n.id;
      if (!e.ctl) add({ id, type: 'ctl', ui: 'event', label: e.label, kind: e.kind, group: 'События и автозапуск', path: M.path, line: n.line });
      link(id, n.id, 'event', { label: e.ev || '', path: M.path, line: n.line });
    }

    let at = 0; const spans = [];
    for (const n of M.procs.values()) for (const [s, e] of n.spans) spans.push([s, e == null ? 1e9 : e, n]);
    spans.sort((x, y) => x[0] - y[0]);
    spans.forEach((s, i) => { if (spans[i + 1] && s[1] >= spans[i + 1][0]) s[1] = spans[i + 1][0] - 1; }); // незакрытая (#If с двумя заголовками) — до следующего заголовка
    let locals = new Map(), cur = null, withs = [];
    for (const L of A.logical) {
      while (at < spans.length && L.start > spans[at][1]) at++;
      const sp = spans[at], n = sp && L.start >= sp[0] ? sp[2] : null;
      if (n && L.start === sp[0]) { cur = sp; withs = []; locals = new Map(); for (const p of vlParams(L.code)) { const v = vlVar(p); if (v) locals.set(lc(v.name), v); } }
      if (L.blank || L.commentOnly || L.attribute) continue;
      const from = n ? n.id : M.id, scope = n && cur === sp ? locals : new Map();
      const where = { path: M.path, line: L.start + 1 };
      const typeMod = v => v && v.type && byMod.get(lc(v.type));
      const varOf = k => scope.get(k) || M.vars.get(k) || globals.get(k);
      const target = k => k === 'me' ? M : (varOf(k) ? typeMod(varOf(k)) : byMod.get(k)) || null;
      if (n) for (const st of vbaSplitStatements(L.code)) for (const d of vlDecls(st.replace(/^\s*(?:If\b.*?\bThen|Else)\s+/i, ''))) scope.set(lc(d.name), d);
      for (const tm of L.code.matchAll(/\b(?:As\s+New|As|New|Is)\s+(?:[\w\u0400-\u04FF]+\.)?([A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*)/gi)) { const t = tm[1], T = byMod.get(lc(t)); if (T && (T.kind === 'cls' || T.kind === 'frm')) { ref(T.id, M.path, L, tm.index + tm[0].length - t.length, t); if (T !== M) link(from, T.id, 'uses', where); } }
      const isHead = n && L.start === sp[0]; let code = L.code;
      if (isHead) { // «Sub Кн(…): Сделать: End Sub» — тело идёт после заголовка
        let i = 0, d = 0; for (; i < code.length; i++) { if (code[i] === '(') d++; else if (code[i] === ')') d--; else if (code[i] === ':' && !d) break; }
        if (i >= code.length) continue;
        code = ' '.repeat(i + 1) + code.slice(i + 1);
      } else code = code.replace(/^\s*[A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*\s*:(?!=)/, x => ' '.repeat(x.length)); // метка
      code = code.replace(/\b(?:GoTo|GoSub|Resume)\s+[\w\u0400-\u04FF]+/gi, x => ' '.repeat(x.length));
      if (!n) continue; // вне процедур вызовов не бывает
      const wm = /^\s*With\s+(?:New\s+)?([\w\u0400-\u04FF]+)\s*$/i.exec(code);
      if (/^\s*With\b/i.test(code)) withs.push(wm ? target(lc(wm[1])) : null);
      else if (/^\s*End\s+With\b/i.test(code)) withs.pop();
      VL_ID.lastIndex = 0;
      let prev = null; // предыдущее звено цепочки «A.B»
      for (let m; (m = VL_ID.exec(code));) {
        const id = m[0], k = lc(id), i = m.index, end = i + id.length;
        const dot = /\.\s*$/.test(code.slice(Math.max(0, i - 3), i)), bang = code[i - 1] === '!';
        const chain = dot && prev && prev.end === code.slice(0, i).replace(/\s*\.\s*$/, '').length ? prev : null;
        const item = { end, mod: null }; prev = item;
        if (bang || /^\s*:=/.test(code.slice(end, end + 4))) continue;
        if (dot) {
          const own = !chain && /(^|[\s(,=&+\-*/<>])\.\s*$/.test(code.slice(0, i));
          const T = chain ? chain.mod : own ? withs[withs.length - 1] || null : null;
          const hit = T && T.procs.get(k);
          if (hit) { ref(hit.id, M.path, L, i, id); if (hit !== n || T !== M) link(from, hit.id, 'call', where); }
          else if (T && T.form && ctlOf.has(`c:${lc(T.name)}.${k}`)) { ctlOf.get(`c:${lc(T.name)}.${k}`).used = true; if (T !== M) link(from, T.id, 'uses', where); }
          else if (T && T !== M && /^(show|hide|load)$/.test(k)) link(from, T.id, k === 'show' ? 'show' : 'uses', where);
          else memberUse.add(k);
          continue;
        }
        if (k === 'me') { item.mod = M; continue; }
        const v = scope.get(k) || M.vars.get(k) || (M.procs.has(k) ? null : globals.get(k));
        if (v) { item.mod = typeMod(v) || null; continue; }
        if (M.form && ctlOf.has(`c:${lc(M.name)}.${k}`)) { ctlOf.get(`c:${lc(M.name)}.${k}`).used = true; continue; }
        const own = M.procs.get(k);
        if (own) { ref(own.id, M.path, L, i, id); if (own !== n) link(from, own.id, 'call', where); continue; }
        const T = byMod.get(k);
        if (T === M && /^\s*\./.test(code.slice(end))) { item.mod = M; ref(M.id, M.path, L, i, id); continue; }
        if (T && T !== M && /^\s*\./.test(code.slice(end))) { item.mod = T; ref(T.id, M.path, L, i, id); if (T.kind !== 'bas') link(from, T.id, 'uses', where); continue; }
        const pub = std(id);
        if (pub.length) {
          link(from, pub[0].id, 'call', where); ref(pub[0].id, M.path, L, i, id);
          if (pub.length > 1) prob('warning', `«${id}» есть в нескольких модулях (${pub.map(x => x.module).join(', ')}) — VBA не поймёт, что вызвать. Уточните: ${pub[0].module}.${id}`, where);
          continue;
        }
        if (T && T !== M && (T.kind === 'frm' || T.kind === 'cls' || T.kind === 'doc')) { item.mod = T; ref(T.id, M.path, L, i, id); link(from, T.id, 'uses', where); }
      }
      // имена макросов в строках: Application.Run, OnAction, OnTime, OnKey…
      if (code.includes('"')) {
        const runs = /\b(Run|OnTime|OnAction|OnKey|OnUndo|OnRepeat|CallByName|AddressOf|MacroOptions|OnSheetActivate|OnCalculate)\b/i.exec(code), strict = runs && /^(Run|OnTime|OnAction|OnUndo)$/i.test(runs[1])
          && (!/^Run$/i.test(runs[1]) || /\bApplication\s*\.\s*Run\b|(^|[^.\w\u0400-\u04FF])\s*Run\b/i.test(code)) && !/[.\w]\s*\.\s*Run\b/i.test(code.replace(/\bApplication\s*\.\s*Run\b/gi, '')); // Shell.Run запускает программы, а не макросы
        for (const s of vlStrings(A.phys, L)) {
          const r = macro(s.replace(/^'(.*)'$/, (m, x) => x.includes('!') ? m : x.split(/[\s(]/)[0]));
          if (!r) continue;
          if (runs && (r.hit || (r.mod && !r.ext))) refs.push({ to: r.hit ? r.hit.id : '', mod: r.mod, path: M.path, start: L.start, end: L.end, str: s });
          if (r.hit && (runs || r.hit.modKind === 'bas')) { if (r.hit !== n) link(from, r.hit.id, 'string', where); }
          else if (strict && !r.hit && !r.ext && !/[&]/.test(code) && /^[A-Z\u0410-\u042F_].*[a-z\u0430-\u044F_]/.test(s) && vlStrings(A.phys, L).length === 1) prob('warning', `${runs[1]}: макрос «${s}» не найден в проекте`, where);
        }
      }
    }
  }

  /* --- лента --- */
  const ribs = [], stubs = [];
  for (const R of ribbons) {
    const { root, error } = xmlParse(R.text);
    const rib = { path: R.path, text: R.text, root, error, controls: [] }; ribs.push(rib);
    if (error) prob('error', `Лента: строка ${error.line}: ${error.message}`, { path: R.path, line: error.line });
    if (!root) continue;
    const ids = new Map(), lines = R.text.split('\n'), starts = []; let o = 0; for (const l of lines) { starts.push(o); o += l.length + 1; }
    const lineAt = p => { let a = 0, b = starts.length - 1; while (a < b) { const m = a + b + 1 >> 1; if (starts[m] <= p) a = m; else b = m - 1; } return a + 1; };
    (function walk(el, group) {
      const a = el.attrs, id = a.id || a.idQ || a.idMso || '', line = lineAt(el.at);
      const cbs = Object.keys(a).filter(isRibCallback);
      const label = a.label || a.title || (el.local === 'customUI' ? 'Загрузка ленты' : id || (Object.hasOwn(RIB_KIND, el.local) && RIB_KIND[el.local]) || el.local);
      if (a.id) { if (ids.has(a.id)) prob('error', `Лента: id «${a.id}» повторяется (строки ${ids.get(a.id)} и ${line}) — Excel не покажет вкладку`, { path: R.path, line }); else ids.set(a.id, line); }
      const g = el.local === 'tab' ? label : el.local === 'group' ? (group ? group + ' › ' : '') + label : group;
      let node = null;
      if (cbs.length) {
        node = add({ id: `r:${R.path}:${el.at}`, type: 'ctl', ui: 'ribbon', label, name: id, kind: (Object.hasOwn(RIB_KIND, el.local) && RIB_KIND[el.local]) || el.local, group: el.local === 'customUI' ? '' : group || 'Лента', path: R.path, line, el, tip: a.screentip || a.supertip || '' });
        rib.controls.push(node); node.callbacks = [];
      }
      el.nodeId = node ? node.id : '';
      for (const c of cbs) {
        const r = macro(a[c]), want = ribbonArgs(el, c), at = { path: R.path, line: lineAt(el.pos[c]) }, cb = { attr: c, macro: a[c], mod: r && r.mod || '', to: r && r.hit ? r.hit.id : null };
        node.callbacks.push(cb);
        if (!r) { prob('error', `Лента: ${c}="${a[c]}" — это не имя макроса`, at); continue; }
        if (!r.hit) { if (!r.ext) { cb.args = want; prob('error', `Лента: «${label}» вызывает ${a[c]} (${c}), а такого макроса нет`, Object.assign({ stub: { name: r.name, args: want, label }, from: node.id }, at)); stubs.push(r.name); } continue; }
        const h = r.hit; h.entry = h.entry || 'ribbon';
        link(node.id, h.id, 'ribbon', Object.assign({ label: c }, at));
        const code = { path: h.path, line: h.line };
        if (h.modKind !== 'bas' && !vlMacroName(a[c]).mod) prob('error', `Макрос ленты «${h.name}» лежит в «${h.module}» — Excel ищет его только в обычных модулях`, code);
        else if (!isPub(h)) prob('error', `Макрос ленты «${h.name}» объявлен Private — лента его не увидит`, Object.assign({ fix: { pub: h.id } }, code));
        else if (byMod.has(lc(h.name)) && byMod.get(lc(h.name)).kind === 'bas') prob('error', `Макрос «${h.name}» называется так же, как модуль, — лента его не найдёт. Переименуйте модуль`, code);
        if (r.many) prob('warning', `Макрос ленты «${h.name}» есть в модулях ${r.many.map(x => x.module).join(', ')} — Excel возьмёт любой из них`, code);
        if (!/^Sub$/i.test(h.kind)) prob('error', `Макрос ленты «${h.name}» должен быть Sub, а не ${h.kind}`, code);
        else {
          const need = h.params.filter(p => !/^(Optional|ParamArray)\b/i.test(p)).length;
          if (need > want.length + (el.local === 'command' ? 1 : 0) || // у команды-переключателя есть ещё pressed
             (h.params.length < want.length && !h.params.some(p => /^ParamArray\b/i.test(p)))) prob('error', `«${h.name}» для ${c} должен принимать (${want.join(', ')}), а объявлен с (${h.params.join(', ') || 'без параметров'})`, Object.assign(h.params.length < want.length ? { fix: { args: want, to: h.id } } : {}, code));
        }
      }
      for (const c of el.children) walk(c, g);
    })(root, '');
  }

  /* --- кнопки на листах и формулы --- */
  for (const P of parts) {
    const seen = new Set();
    for (const m of P.text.matchAll(/\bmacro="([^"]+)"|<(?:\w+:)?FmlaMacro>([^<]+)</gi)) {
      const s = xmlUnescape(m[1] || m[2]).replace(/^\[0\]!/, ''); if (seen.has(s) || /^\[\d+\]/.test(s)) continue; // [1]! — другая книга
      seen.add(s);
      const r = macro(s), nm = m[1] ? /<(?:\w+:)?cNvPr\b[^>]*\bname="([^"]*)"/.exec(P.text.slice(m.index, m.index + 1500))
        : /<font[^>]*>([^<]+)<\/font>/i.exec(P.text.slice(P.text.lastIndexOf('<v:shape ', m.index), m.index)); // подпись кнопки
      if (!r) continue;
      if (r.hit || r.mod) refs.push({ to: r.hit ? r.hit.id : '', mod: r.mod || '', path: P.path, part: m[1] || m[2] });
      const id = `s:${P.path}:${s}`;
      add({ id, type: 'ctl', ui: 'sheet', label: nm ? xmlUnescape(nm[1]) : r.name, kind: 'Кнопка на листе', group: 'Кнопки на листах', path: P.path, line: 1 });
      if (r.hit) { link(id, r.hit.id, 'sheet', { path: P.path, line: 1 }); r.hit.entry = r.hit.entry || 'sheet'; }
      else if (!r.ext) prob('error', `Кнопка на листе вызывает «${s}», а такого макроса нет`, { path: P.path, line: 1 });
    }
    for (const m of P.text.matchAll(/<f\b[^>]*>([^<]+)<\/f>/g)) for (const [, f] of m[1].matchAll(/(?:^|[^\w.\u0400-\u04FF])([A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*)\(/g)) {
      const h = std(f)[0]; if (!h || !/^Function/i.test(h.kind)) continue;
      const id = 'f:' + P.path; add({ id, type: 'ctl', ui: 'sheet', label: 'Формулы: ' + stemOf(baseName(P.path)), kind: 'Формулы на листе', group: 'Кнопки на листах', path: P.path, line: 1 });
      link(id, h.id, 'formula', { path: P.path, line: 1 }); h.entry = h.entry || 'formula';
    }
  }

  /* --- указатели и проверки --- */
  const out = new Map(), inc = new Map();
  for (const e of edges) { if (!out.has(e.from)) out.set(e.from, []); out.get(e.from).push(e); if (!inc.has(e.to)) inc.set(e.to, []); inc.get(e.to).push(e); }
  const real = e => { const f = nodes.get(e.from); return !f || f.type !== 'proc' || e.from !== e.to; };
  for (const n of nodes.values()) {
    if (n.type === 'proc') {
      const called = (inc.get(n.id) || []).some(real), at = { path: n.path, line: n.line, node: n.id };
      if (n.lost && !called) { prob('warning', `На форме «${n.module}» нет элемента «${n.lost}» — обработчик ${n.name} не сработает`, at); continue; }
      n.dead = !called && !n.entry && !memberUse.has(lc(n.name));
      if (!n.dead) continue;
      if (!isPub(n) || n.modKind !== 'bas') prob('info', `«${n.module}.${n.name}» нигде не вызывается`, at);
      else prob('info', /^Function/i.test(n.kind) ? `Функция «${n.name}» не вызывается из кода — возможно, её используют в формулах листа` : n.params.length ? `«${n.module}.${n.name}» нигде не вызывается` : `Макрос «${n.name}» не вызывается из кода и ленты — только вручную (Alt+F8)`, at);
    } else if (n.type === 'ctl' && n.ui === 'form' && /^(CommandButton|ToggleButton)$/.test(n.kind) && !out.has(n.id) && !n.used) prob('info', `Кнопка «${n.name}» на форме «${n.module}» ни к чему не подключена`, { path: n.path, line: n.line, node: n.id });
  }
  const rank = { error: 0, warning: 1, info: 2 };
  const uniq = new Set(), list = problems.filter(p => { const k = p.message + p.path + (p.stub ? '' : p.line); if (uniq.has(k)) return false; uniq.add(k); return true; }).sort((a, b) => rank[a.level] - rank[b.level]);
  return { nodes, edges, out, inc, problems: list, modules: mods, ribbons: ribs, refs, memberUse };
}

/** Соседи узла: столбцы слева (кто вызывает) и справа (что вызывает) до глубины depth */
function vlNeighbors(G, id, depth = 2, cap = 60) {
  const cols = new Map([[0, [id]]]), place = new Map([[id, 0]]); let cut = 0;
  for (const dir of [-1, 1]) {
    let front = [id];
    for (let d = 1; d <= depth && front.length; d++) {
      const next = [];
      for (const x of front) for (const e of (dir < 0 ? G.inc : G.out).get(x) || []) {
        const y = dir < 0 ? e.from : e.to;
        if (place.has(y)) continue;
        if (place.size >= cap) { cut++; continue; }
        place.set(y, dir * d); next.push(y);
      }
      if (next.length) cols.set(dir * d, next);
      front = next;
    }
  }
  const keys = [...cols.keys()].sort((a, b) => a - b);
  return { cols: keys.map(k => cols.get(k)), center: keys.indexOf(0), edges: G.edges.filter(e => place.has(e.from) && place.has(e.to)), cut };
}

/** Карта модулей: узлы — лента, формы, модули; рёбра — сколько вызовов между ними. Столбцы — по удалению от интерфейса */
function vlModuleMap(G) {
  const boxes = new Map(), sums = new Map();
  const uiBox = { ribbon: ['Лента', 'ribbon'], sheet: ['Листы: кнопки и формулы', 'sheet'], key: ['Горячие клавиши', 'key'] };
  const boxOf = n => {
    if (n.type === 'mod') return n.id;
    if (n.type === 'proc' || n.ui === 'form' || n.ui === 'event') return n.ui === 'event' ? null : 'm:' + n.module.toLowerCase();
    return 'u:' + n.ui;
  };
  for (const M of G.modules) boxes.set(M.id, { id: M.id, label: M.name, kind: M.kind, count: M.procs.size, node: M.id });
  for (const n of G.nodes.values()) if (n.type === 'ctl' && uiBox[n.ui]) { const id = 'u:' + n.ui; if (!boxes.has(id)) boxes.set(id, { id, label: uiBox[n.ui][0], kind: uiBox[n.ui][1], count: 0 }); boxes.get(id).count++; }
  for (const e of G.edges) { const a = boxOf(G.nodes.get(e.from)), b = boxOf(G.nodes.get(e.to)); if (!a || !b || a === b) continue; const k = a + '>' + b; if (!sums.has(k)) sums.set(k, { from: a, to: b, n: 0 }); sums.get(k).n++; }
  const edges = [...sums.values()], level = new Map();
  const has = id => edges.some(e => e.from === id || e.to === id);
  let front = [...boxes.values()].filter(b => b.id.startsWith('u:')).map(b => b.id);
  const spread = () => { for (let d = 1; front.length; d++) { const next = []; for (const x of front) for (const e of edges) if (e.from === x && !level.has(e.to)) { level.set(e.to, (level.get(x) || 0) + 1); next.push(e.to); } front = next; } };
  for (const id of front) level.set(id, 0);
  spread();
  for (const b of boxes.values()) if (!level.has(b.id) && has(b.id) && !edges.some(e => e.to === b.id)) { level.set(b.id, 0); front = [b.id]; spread(); }
  for (const b of boxes.values()) if (!level.has(b.id) && has(b.id)) { level.set(b.id, 0); front = [b.id]; spread(); }
  const cols = []; for (const [id, l] of level) (cols[l] = cols[l] || []).push(id);
  const alone = [...boxes.keys()].filter(id => !level.has(id));
  if (cols.length > 1) for (let pass = 0; pass < 2; pass++) for (let c = 1; c < cols.length; c++) { // меньше пересечений: порядок — по среднему месту соседей слева
    const pos = new Map((cols[c - 1] || []).map((id, i) => [id, i]));
    const w = id => { const l = edges.filter(e => e.to === id && pos.has(e.from)); return l.length ? l.reduce((s, e) => s + pos.get(e.from), 0) / l.length : 1e6; };
    (cols[c] || []).sort((a, b) => w(a) - w(b));
  }
  return { boxes, edges, cols: cols.filter(Boolean), alone };
}

/** Описание связей текстом — для README и ИИ */
function vlReport(G, title) {
  const lab = id => { const n = G.nodes.get(id); return n.type === 'proc' ? `${n.module}.${n.name}` : n.type === 'mod' ? n.name : `${n.kind} «${n.label}»`; };
  const L = [`# Связи: ${title}`, ''];
  const ui = [...G.nodes.values()].filter(n => n.type === 'ctl' && G.out.has(n.id));
  if (ui.length) { L.push('## Интерфейс → макросы', '', '| Где | Элемент | Как | Макрос |', '|---|---|---|---|'); for (const n of ui) for (const e of G.out.get(n.id)) L.push(`| ${n.group || 'Лента'} | ${n.kind} «${n.label.replace(/\|/g, '/')}» | ${e.label || VL_EDGE[e.kind]} | ${lab(e.to)} |`); L.push(''); }
  L.push('## Модули', '');
  for (const M of G.modules) {
    L.push(`### ${M.name}`, '');
    if (!M.procs.size) L.push('Процедур нет.');
    for (const n of M.procs.values()) { const o = (G.out.get(n.id) || []).map(e => lab(e.to)); L.push(`- \`${n.kind} ${n.name}(${n.params.join(', ')})\`${o.length ? ' → ' + [...new Set(o)].join(', ') : ''}`); }
    L.push('');
  }
  if (G.problems.length) { L.push('## Замечания', ''); for (const p of G.problems) L.push(`- ${{ error: 'Ошибка', warning: 'Внимание', info: 'Заметка' }[p.level]}: ${p.message}${p.path ? ` (${p.path}${p.line ? ':' + p.line : ''})` : ''}`); L.push(''); }
  return L.join('\n');
}
const VL_EDGE = { call: 'вызов', string: 'имя в строке', event: 'событие', ribbon: 'лента', show: 'показ формы', uses: 'использует', key: 'клавиша', sheet: 'кнопка', formula: 'формула' };
