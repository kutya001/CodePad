/* ============================================================
   Переименование и удаление макросов и модулей надстройки: код
   всех модулей, лента, кнопки на листах, имена в Run/OnTime.
   Без DOM. Места имён — refs из lang/vba-links.js.
   ============================================================ */
const VBA_WORDS = new Set('and as boolean byref byte byval call case class const currency date debug declare dim do double each else elseif empty end enum erase error event exit false for friend function get global gosub goto if implements in integer is let lib like long longlong longptr loop lset me mod new next not nothing null object on option optional or paramarray preserve print private property public raiseevent redim rem resume return rset select set single static step stop string sub then to true type typeof until variant wend while with withevents write xor'.split(' '));
const VBA_NAME = /^[A-Za-z\u0400-\u04FF][\w\u0400-\u04FF]*$/;
/** «Посчитать НДС» → «ПосчитатьНДС»: имя макроса из подписи кнопки; '' — не из чего */
function vbaNameFrom(label) {
  const w = String(label).replace(/&/g, '').split(/[^A-Za-z0-9А-Яа-яЁё]+/).filter(Boolean).map(x => x[0].toUpperCase() + x.slice(1)).join('').slice(0, 60);
  return !w ? '' : /^\d/.test(w) ? 'Кн' + w : VBA_WORDS.has(w.toLowerCase()) ? w + 'Кн' : w;
}
/** Свободное имя процедуры: не занято ни процедурой, ни модулем */
function vbaFreeName(G, base) {
  const busy = new Set(); for (const M of G.modules) { busy.add(M.name.toLowerCase()); for (const k of M.procs.keys()) busy.add(k); for (const k of M.vars.keys()) busy.add(k); }
  let s = base, i = 2; while (busy.has(s.toLowerCase())) s = base + i++; return s;
}
/** Почему процедуру или модуль так назвать нельзя ('' — можно) */
function vbaRenameWhy(G, n, name) {
  const k = name.toLowerCase(), was = n.name.toLowerCase(), isMod = n.type === 'mod';
  if (!VBA_NAME.test(name)) return 'Имя: буквы, цифры и «_», начиная с буквы';
  if (name.length > (isMod ? 31 : 255)) return 'Слишком длинное имя';
  if (VBA_WORDS.has(k)) return `«${name}» — служебное слово VBA`;
  if (isMod && (n.kind === 'frm' || n.kind === 'doc')) return 'Формы, книгу и листы переименовывают в Excel';
  const iface = isMod ? was : n.module.toLowerCase();
  if (G.modules.some(M => M.implements.some(x => x.toLowerCase() === iface))) return `«${isMod ? n.name : n.module}» — интерфейс (Implements): переименуйте вручную вместе с классами`;
  if (!isMod) {
    if (/^(event|auto)$/.test(n.entry || '')) return 'Это обработчик события: его имя задаёт Excel';
    if (G.edges.some(e => e.to === n.id && e.kind === 'formula')) return 'Функция используется в формулах листа — переименуйте её в Excel';
    if (n.modKind === 'bas' && G.modules.some(M => M.a.logical.some(L => new RegExp(`\\.\\s*${n.module}\\s*\\.\\s*${n.name}(?![\\w\\u0400-\\u04FF])`, 'i').test(L.code)))) return `«${n.name}» вызывают через имя проекта — переименуйте вручную`;
    if (n.modKind !== 'bas' && G.memberUse.has(was)) return `К «${n.name}» обращаются через переменную без типа — переименуйте вручную поиском`;
  }
  if (k === was) return '';
  for (const M of G.modules) {
    if (M.name.toLowerCase() === k) return `«${name}» — так называется модуль`;
    if (M.procs.has(k) && (isMod || M.path === n.path || (M.kind === 'bas' && n.modKind === 'bas'))) return `«${name}» уже есть в модуле «${M.name}»`;
  }
  // то же слово там, где стоит старое имя, — переменная перекроет макрос
  const paths = new Set([n.path, ...G.refs.filter(r => r.to === n.id).map(r => r.path)]);
  for (const M of G.modules) if (paths.has(M.path) && M.a.logical.some(L => !L.attribute && vlCount(L.code, k))) return `Слово «${name}» уже занято в модуле «${M.name}»`;
  // общий макрос перекроет встроенную функцию (Format, Left…) и в тех модулях, где его не вызывают
  if (!isMod && n.modKind === 'bas' && !/private/i.test(n.scope)) {
    const re = new RegExp(`(^|[^.\\w\\u0400-\\u04FF])${name}(?![\\w\\u0400-\\u04FF])`, 'i');
    for (const M of G.modules) if (M.a.logical.some(L => !L.attribute && re.test(L.code))) return `Слово «${name}» уже занято в модуле «${M.name}»`;
  }
  return '';
}
/** Новые тексты файлов: Map(путь → текст). src — то, из чего построен граф G */
function vbaRename(G, src, n, name) {
  const why = vbaRenameWhy(G, n, name); if (why) throw new Error(why);
  const isMod = n.type === 'mod', was = n.name.toLowerCase(), out = new Map(), files = new Map(), marks = new Map();
  const text = new Map([...src.modules, ...src.ribbons, ...src.parts].map(f => [f.path, f.text]));
  const mark = (path, start, end, nth) => { if (!marks.has(path)) marks.set(path, []); marks.get(path).push({ start, end, nth }); };
  /** «Книга!Модуль.Макрос» с новым именем */
  const swap = s => /^'[^'!]*'$/.test(s) ? s.replace(/^'[^\s(']+/, x => "'" + swap(x.slice(1))) : isMod ? s.replace(/([A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*)(\.[A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*)$/, (m, a, b) => a.toLowerCase() === was ? name + b : m) : s.replace(/[A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*$/, name);
  const mine = r => isMod ? r.mod === was : r.to === n.id;
  for (const r of G.refs) if (r.word && r.to === n.id) mark(r.path, r.start, r.end, r.n);
  if (!isMod) for (const [a] of n.spans) mark(n.path, a, G.modules.find(m => m.path === n.path).a.logical.find(L => L.start === a).end, 0);
  const lines = p => { if (!files.has(p)) files.set(p, text.get(p).split('\n')); return files.get(p); };
  for (const [p, list] of marks) {
    const l = lines(p), at = []; // сначала все места, потом замена с конца
    for (const m of list) { let k = 0; for (let i = m.start; i <= m.end; i++) for (const w of vbaStripLine(l[i]).code.matchAll(/[A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*/g)) if (w[0].toLowerCase() === was && k++ === m.nth && !at.some(x => x[0] === i && x[1] === w.index)) at.push([i, w.index]); }
    for (const [i, c] of at.sort((a, b) => b[0] - a[0] || b[1] - a[1])) l[i] = l[i].slice(0, c) + name + l[i].slice(c + was.length);
  }
  for (const r of G.refs) if (r.str && mine(r)) { const l = lines(r.path); for (let i = r.start; i <= r.end; i++) l[i] = l[i].split(`"${r.str.replace(/"/g, '""')}"`).join(`"${swap(r.str).replace(/"/g, '""')}"`); }
  const own = lines(n.path);
  for (let i = 0; i < own.length; i++) {
    if (isMod && /^Attribute\s+VB_Name\s*=/i.test(own[i])) own[i] = own[i].replace(/"[^"]*"/, `"${name}"`);
    else if (!isMod) own[i] = own[i].replace(/^(\s*Attribute\s+)([\w\u0400-\u04FF]+)(?=\.VB_)/i, (m, a, b) => b.toLowerCase() === was ? a + name : m);
  }
  for (const [p, l] of files) out.set(p, l.join('\n'));
  for (const R of G.ribbons) if (R.root) ribWalk(R.root, (e, path) => {
    const node = e.nodeId && G.nodes.get(e.nodeId); if (!node) return;
    for (const c of node.callbacks) if (mine(c)) out.set(R.path, ribSet(out.get(R.path) || R.text, path, { [c.attr]: swap(c.macro) }));
  });
  for (const r of G.refs) if (r.part && mine(r)) {
    const to = xmlEscape(swap(xmlUnescape(r.part)));
    out.set(r.path, (out.get(r.path) || text.get(r.path)).replace(/(\bmacro=")([^"]+)(")|(<(?:\w+:)?FmlaMacro>)([^<]+)(<)/gi, (m, a, b, c, d, e, f) => (b || e) === r.part ? (a || d) + to + (c || f) : m));
  }
  for (const [p, t] of out) if (t === text.get(p)) out.delete(p);
  return out;
}
/** Удалить процедуру вместе с комментариями над ней */
function vbaDropProc(text, n) {
  const l = text.split('\n');
  for (const [a, b] of [...n.spans].sort((x, y) => y[0] - x[0])) {
    let s = a, e = (b == null ? a : b) + 1; while (s > 0 && /^\s*(?:'|Rem\s)/i.test(l[s - 1])) s--;
    while (e < l.length && !l[e].trim() && (s === 0 || !l[s - 1].trim())) e++;
    l.splice(s, e - s);
  }
  return l.join('\n');
}
/** Private Sub → Public Sub в строке line (с 1) */
function vbaMakePublic(text, line) { const l = text.split('\n'); l[line - 1] = l[line - 1].replace(/\bPrivate\b/i, 'Public'); return l.join('\n'); }
