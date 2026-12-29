/* ============================================================
   Умное редактирование: автозакрытие тегов и блоков, подсказки
   параметров и свойств объектов. Чистые функции без DOM.
   ============================================================ */

/* ---------- HTML: закрывающий тег после «>» ---------- */
const SMART_VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr', '!doctype']);
/** before — текст до курсора (только что набран «>»), after — после. Возвращает имя тега для закрытия или null */
function smartCloseTag(before, after) {
  const m = /<([a-z][\w:-]*)(?:\s+(?:"[^"]*"|'[^']*'|[^<>"'])*)?>$/i.exec(before);
  if (!m || m[0].endsWith('/>') || SMART_VOID.has(m[1].toLowerCase())) return null;
  if (before.lastIndexOf('<!--') > before.lastIndexOf('-->')) return null;
  const low = before.toLowerCase();
  for (const raw of ['script', 'style']) if (m[1].toLowerCase() !== raw && low.lastIndexOf('<' + raw) > low.lastIndexOf('</' + raw)) return null;
  if (after.trimStart().toLowerCase().startsWith('</' + m[1].toLowerCase())) return null;
  return m[1];
}

/* ---------- VBA и SQL: конец блока после Enter ---------- */
const SMART_VBA_BLOCKS = [
  { open: /^(?:(?:Public|Private|Friend|Global)\s+)?(?:Static\s+)?Sub\s+[^\s(]/i, close: /^End\s+Sub\b/i, end: 'End Sub' },
  { open: /^(?:(?:Public|Private|Friend|Global)\s+)?(?:Static\s+)?Function\s+[^\s(]/i, close: /^End\s+Function\b/i, end: 'End Function' },
  { open: /^(?:(?:Public|Private|Friend|Global)\s+)?(?:Static\s+)?Property\s+(?:Get|Let|Set)\s/i, close: /^End\s+Property\b/i, end: 'End Property' },
  { open: /^If\b.*\bThen$/i, close: /^End\s+If\b/i, end: 'End If' },
  { open: /^For\b/i, close: /^Next\b/i, end: 'Next' },
  { open: /^Do\b/i, close: /^Loop\b/i, end: 'Loop' },
  { open: /^While\b/i, close: /^Wend\b/i, end: 'Wend' },
  { open: /^With\b/i, close: /^End\s+With\b/i, end: 'End With' },
  { open: /^Select\s+Case\b/i, close: /^End\s+Select\b/i, end: 'End Select' },
  { open: /^(?:(?:Public|Private)\s+)?Type\s+\w/i, close: /^End\s+Type\b/i, end: 'End Type' },
  { open: /^(?:(?:Public|Private)\s+)?Enum\s+\w/i, close: /^End\s+Enum\b/i, end: 'End Enum' },
];
const SMART_SQL_BLOCKS = [
  { open: /^BEGIN\s+TRY$/i, close: /^END\s+TRY\b/i, end: 'END TRY\nBEGIN CATCH\n\tTHROW;\nEND CATCH' },
  { open: /(?:^|\s)BEGIN$/i, close: /^END\b(?!\s*(TRY|CATCH|CONVERSATION))/i, end: 'END' },
];
const smartVbaLine = l => l.replace(/"[^"]*"/g, '""').replace(/'.*$/, '').trim();
const smartSqlLine = l => l.replace(/'[^']*'/g, "''").replace(/--.*$/, '').trim();
/** Чем закрыть блок, открытый строкой index; null — блок уже закрыт или строка его не открывает */
function smartBlockEnd(type, lines, index) {
  const strip = type === 'vba' ? smartVbaLine : smartSqlLine;
  const blocks = type === 'vba' ? SMART_VBA_BLOCKS : type === 'sql' ? SMART_SQL_BLOCKS : [];
  const cur = strip(lines[index] || '');
  if (!cur || (type === 'vba' && /\s_$/.test(cur))) return null;
  const b = blocks.find(x => x.open.test(cur));
  if (!b) return null;
  let opens = 0, closes = 0;
  for (const raw of lines) { const l = strip(raw); if (b.open.test(l)) opens++; else if (b.close.test(l)) closes++; }
  if (opens <= closes) return null;
  const lower = type === 'sql' && /begin/.test(cur);
  return lower ? b.end.toLowerCase() : b.end;
}

/* ---------- Подсказка параметров функций ---------- */
const VBA_SIGS = [
  ['MsgBox', 'MsgBox(Текст, [Кнопки], [Заголовок])', 'Окно с сообщением; возвращает нажатую кнопку (vbYes, vbNo…)'],
  ['InputBox', 'InputBox(Текст, [Заголовок], [ПоУмолчанию])', 'Окно ввода строки'],
  ['InStr', 'InStr([Начало], Строка, Что, [Сравнение])', 'Позиция подстроки, 0 — не найдена'],
  ['InStrRev', 'InStrRev(Строка, Что, [Начало], [Сравнение])', 'Позиция подстроки с конца'],
  ['Mid', 'Mid(Строка, Начало, [Длина])', 'Часть строки'], ['Left', 'Left(Строка, Длина)', 'Первые символы'], ['Right', 'Right(Строка, Длина)', 'Последние символы'],
  ['Replace', 'Replace(Строка, Что, НаЧто, [Начало], [Количество], [Сравнение])', 'Замена подстроки'],
  ['Split', 'Split(Строка, [Разделитель], [Предел], [Сравнение])', 'Строка → массив'], ['Join', 'Join(Массив, [Разделитель])', 'Массив → строка'],
  ['Format', 'Format(Значение, [Формат])', 'Например: Format(Date, "dd.mm.yyyy")'],
  ['DateAdd', 'DateAdd(Интервал, Число, Дата)', 'Интервал: "d", "m", "yyyy", "h", "n", "s"'], ['DateDiff', 'DateDiff(Интервал, Дата1, Дата2)', 'Разница между датами'],
  ['DateSerial', 'DateSerial(Год, Месяц, День)', 'Собрать дату'], ['IIf', 'IIf(Условие, ЕслиДа, ЕслиНет)', 'Условное значение'],
  ['StrComp', 'StrComp(Строка1, Строка2, [Сравнение])', '0 — строки равны'], ['Round', 'Round(Число, [Знаков])', 'Банковское округление'],
  ['Range', 'Range(Ячейка1, [Ячейка2])', 'Например: Range("A1:B10")'], ['Cells', 'Cells(Строка, Столбец)', 'Ячейка по номеру'],
  ['Offset', 'Offset(Строк, Столбцов)', 'Сдвиг диапазона'], ['Resize', 'Resize(Строк, Столбцов)', 'Новый размер диапазона'],
  ['Find', 'Find(What, [After], [LookIn], [LookAt], [SearchOrder], [SearchDirection], [MatchCase])', 'Поиск в диапазоне; Nothing — не найдено'],
  ['CreateObject', 'CreateObject(Класс)', '"Scripting.Dictionary", "ADODB.Connection", "Scripting.FileSystemObject"'],
  ['Dir', 'Dir([Путь], [Атрибуты])', 'Имя найденного файла или ""'], ['StrConv', 'StrConv(Строка, Преобразование)', 'vbProperCase, vbUpperCase, vbLowerCase'],
];
/** Незакрытый вызов перед курсором: { name, arg } — имя функции и номер параметра с нуля */
function smartCallAt(before) {
  let depth = 0, arg = 0, q = null;
  const chars = before.slice(-2000);
  // строковые литералы убираем заранее, чтобы запятые и скобки в них не считались
  let s = '';
  for (const c of chars) { if (q) { if (c === q) q = null; s += '_'; } else if (c === '"' || c === "'") { q = c; s += '_'; } else s += c; }
  for (let i = s.length - 1; i >= 0; i--) {
    const c = s[i];
    if (c === ')') depth++;
    else if (c === '(') {
      if (depth) { depth--; continue; }
      const m = /([A-Za-z_А-Яа-яЁё][\wА-Яа-яЁё]*)\s*$/.exec(s.slice(0, i));
      return m ? { name: m[1], arg } : null;
    } else if (c === ',' && !depth) arg++;
    else if (c === ';') return null;
  }
  return null;
}
/** Границы параметров внутри подписи «ИМЯ(a, b, [c])» */
function smartSigParams(sig) {
  const a = sig.indexOf('('), b = sig.indexOf(')', a);
  if (a < 0 || b <= a + 1) return [];
  const res = [];
  let start = a + 1;
  for (let i = a + 1; i <= b; i++) if (sig[i] === ',' || i === b) {
    let s = start; while (sig[s] === ' ') s++;
    if (i > s) res.push([s, i]);
    start = i + 1;
  }
  return res;
}

/* ---------- VBA: свойства и методы объектов Excel ---------- */
const smartMembers = s => Object.fromEntries(s.split(/\s+/).map(x => { const [n, t] = x.split(':'); return [n, t || '']; }));
const VBA_MEMBERS = {
  application: smartMembers('ActiveCell:Range ActiveSheet:Worksheet ActiveWorkbook:Workbook ThisWorkbook:Workbook Workbooks:Workbooks Worksheets:Worksheets Sheets:Worksheets Selection:Range Range:Range Cells:Range WorksheetFunction:WorksheetFunction ScreenUpdating Calculation EnableEvents DisplayAlerts StatusBar CutCopyMode Calculate() Quit() Run() OnTime() Wait() InputBox() GetOpenFilename() GetSaveAsFilename() FileDialog() Union():Range Intersect():Range Goto() UserName Version Visible Caption'),
  workbook: smartMembers('Worksheets:Worksheets Sheets:Worksheets ActiveSheet:Worksheet Name FullName Path Saved Save() SaveAs() SaveCopyAs() Close() Activate() RefreshAll() Names Protect() Unprotect() Connections'),
  workbooks: smartMembers('Open():Workbook Add():Workbook Item():Workbook Count Close()'),
  worksheets: smartMembers('Add():Worksheet Item():Worksheet Count Copy() Delete()'),
  worksheet: smartMembers('Range:Range Cells:Range Rows:Range Columns:Range UsedRange:Range Name CodeName Index Visible AutoFilterMode AutoFilter ListObjects ChartObjects Shapes PivotTables Hyperlinks PageSetup Parent:Workbook Tab Activate() Select() Copy() Move() Delete() Protect() Unprotect() Calculate() PrintOut() PrintPreview() ExportAsFixedFormat() ShowAllData()'),
  range: smartMembers('Value Value2 Formula FormulaR1C1 FormulaLocal Text Address Row Column Count CountLarge Rows:Range Columns:Range Cells:Range Offset:Range Resize:Range End:Range CurrentRegion:Range EntireRow:Range EntireColumn:Range Worksheet:Worksheet MergeArea:Range MergeCells SpecialCells():Range Find():Range FindNext():Range Replace() Copy() Cut() PasteSpecial() Insert() Delete() Clear() ClearContents() ClearFormats() AutoFit() AutoFill() AutoFilter() Sort() RemoveDuplicates() Merge() UnMerge() Select() Activate() TextToColumns() FillDown() Font:Font Interior:Interior Borders NumberFormat HorizontalAlignment VerticalAlignment WrapText ColumnWidth RowHeight Hidden Locked Name Comment AddComment() Validation FormatConditions Hyperlinks HasFormula'),
  font: smartMembers('Bold Italic Underline Color ColorIndex Name Size Strikethrough ThemeColor'),
  interior: smartMembers('Color ColorIndex Pattern ThemeColor TintAndShade'),
  dictionary: smartMembers('Add() Exists() Remove() RemoveAll() Items() Keys() Item Count CompareMode'),
  collection: smartMembers('Add() Remove() Item() Count'),
  connection: smartMembers('Open() Close() Execute():Recordset ConnectionString CommandTimeout ConnectionTimeout State BeginTrans() CommitTrans() RollbackTrans()'),
  recordset: smartMembers('Open() Close() EOF BOF Fields MoveFirst() MoveNext() MoveLast() MovePrevious() RecordCount State GetRows() AddNew() Update() Filter Sort'),
  worksheetfunction: smartMembers('Sum() SumIf() SumIfs() Average() Count() CountA() CountIf() CountIfs() Max() Min() Match() Index() VLookup() HLookup() XLookup() Round() RoundUp() RoundDown() Transpose() Trim() Large() Small() EoMonth() NetworkDays() Text() Proper()'),
  err: smartMembers('Number Description Source Clear() Raise()'),
  debug: smartMembers('Print Assert'),
};
const VBA_ROOTS = { activesheet: 'worksheet', activeworkbook: 'workbook', thisworkbook: 'workbook', activecell: 'range', selection: 'range', range: 'range', cells: 'range', rows: 'range', columns: 'range', worksheets: 'worksheets', sheets: 'worksheets', workbooks: 'workbooks', application: 'application', worksheetfunction: 'worksheetfunction', err: 'err', debug: 'debug' };
/** Тип объекта для выражения «a.b(…).c» по объявлениям Dim … As … и Set … = CreateObject(…) */
function vbaTypeOf(expr, text, withStack = []) {
  // содержимое скобок не важно: «Range("A1")» → «Range()»
  let s = '', d = 0;
  for (const c of expr.trim()) { if (c === '(') { if (!d++) s += '()'; } else if (c === ')') d = Math.max(0, d - 1); else if (!d) s += c; }
  const parts = s.split('.').map(p => p.trim());
  let type;
  if (!parts[0]) { type = withStack.length ? vbaTypeOf(withStack[withStack.length - 1], text, withStack.slice(0, -1)) : null; parts.shift(); }
  else {
    const p = parts.shift(), name = p.replace('()', '').toLowerCase();
    type = VBA_ROOTS[name] || null;
    if (!type) {
      const esc = name.replace(/[^\wа-яё]/gi, '');
      const m = new RegExp('(?<![\\wА-Яа-яЁё])' + esc + '(?:\\([^)]*\\))?\\s+As\\s+(?:New\\s+)?(?:Excel\\.|Scripting\\.|ADODB\\.)?(\\w+)', 'i').exec(text);
      type = m ? m[1].toLowerCase() : null;
      if (!type || type === 'object' || type === 'variant') {
        const c = new RegExp('Set\\s+' + esc + '\\s*=\\s*CreateObject\\("(?:Scripting|ADODB)\\.(\\w+)"', 'i').exec(text);
        if (c) type = c[1].toLowerCase();
      }
    }
    if ((type === 'worksheets' || type === 'workbooks') && p.endsWith('()')) type = type.slice(0, -1);
  }
  for (const p of parts) {
    const mem = VBA_MEMBERS[type]; if (!mem) return null;
    const name = p.replace('()', '').toLowerCase();
    const key = Object.keys(mem).find(k => k.replace('()', '').toLowerCase() === name);
    if (!key) return null;
    type = mem[key].toLowerCase();
    if ((type === 'worksheets' || type === 'workbooks') && p.endsWith('()')) type = type.slice(0, -1);
  }
  return VBA_MEMBERS[type] ? type : null;
}
/** Свойства и методы для точки перед курсором: [{ name, method, type }] или null */
function vbaMembersAt(text, before) {
  const line = before.slice(before.lastIndexOf('\n') + 1);
  const m = /((?:[A-Za-z_А-Яа-яЁё][\wА-Яа-яЁё]*(?:\((?:[^()]|\([^()]*\))*\))?)?(?:\.[A-Za-z_][\w]*(?:\((?:[^()]|\([^()]*\))*\))?)*)\.\w*$/.exec(line);
  if (!m) return null;
  const stack = [];
  if (!m[1] || m[1].startsWith('.')) for (const l of before.split(/\r\n|\n/).slice(0, -1)) {
    const w = /^\s*With\s+(.+?)\s*(?:'.*)?$/i.exec(l);
    if (w) stack.push(w[1]); else if (/^\s*End\s+With\b/i.test(l)) stack.pop();
  }
  const type = vbaTypeOf(m[1] || '', text, stack);
  if (!type) return null;
  return Object.entries(VBA_MEMBERS[type]).map(([k, t]) => ({ name: k.replace('()', ''), method: k.endsWith('()'), type: t }));
}

/* ---------- JSON, HTML и CSS: имена из документа ---------- */
function smartJsonKeys(text) { return [...new Set([...text.matchAll(/"((?:[^"\\]|\\.){1,80})"\s*:/g)].map(m => m[1]))].slice(0, 500); }
function smartCssNames(css) {
  const classes = new Set(), ids = new Set(), vars = new Set();
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of plain.matchAll(/([^{}]*)\{/g)) {
    for (const c of m[1].matchAll(/\.(-?[_a-zA-Zа-яА-ЯёЁ][\wа-яА-ЯёЁ-]*)/g)) classes.add(c[1]);
    for (const c of m[1].matchAll(/#([_a-zA-Z][\w-]*)/g)) ids.add(c[1]);
  }
  for (const m of plain.matchAll(/(--[\w-]+)\s*:/g)) vars.add(m[1]);
  return { classes: [...classes], ids: [...ids], vars: [...vars] };
}
function smartHtmlNames(html) {
  const classes = new Set(), ids = new Set();
  for (const m of html.matchAll(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) for (const c of (m[1] || m[2] || '').split(/\s+/)) if (c) classes.add(c);
  for (const m of html.matchAll(/\bid\s*=\s*["']([^"'\s]+)["']/gi)) ids.add(m[1]);
  return { classes: [...classes], ids: [...ids] };
}

/* ---------- Какой это язык ---------- */
/** Тип текста без расширения; null — уверенности нет, оставляем обычный текст */
function smartDetectType(text) {
  const s = text.replace(/^\uFEFF/, '').trim();
  if (s.length < 8) return null;
  if (/^[[{]/.test(s) && /[\]}]$/.test(s) && /["\d\]}]/.test(s)) { try { JSON.parse(s); return 'json'; } catch { /* не JSON — проверяем дальше */ } }
  if (/^<!doctype html|^<html[\s>]/i.test(s) || (/^<(div|section|main|header|nav|table|form|ul|p|button|a|h[1-6])\b[^>]*>/i.test(s) && /<\/\w+>\s*$/.test(s))) return 'html';
  if (/^\s*(Attribute VB_\w+|Option Explicit)\b/im.test(s) || (/^\s*((Public|Private|Friend)\s+)?(Sub|Function)\s+[\wЀ-ӿ]+\s*\(/im.test(s) && /^\s*(End (Sub|Function)|Dim\s)/im.test(s))) return 'vba';
  const noStr = s.replace(/'[^']*'/g, "''").replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  if (/^\s*(SELECT\b[\s\S]+?\bFROM\s+[\w\[#@"(]|INSERT\s+(INTO\s+)?[\w\[#@]+[\s\S]*?\b(VALUES|SELECT)\b|UPDATE\s+[\w\[\].#@]+\s+SET\b|DELETE\s+FROM\s+\w|MERGE\s+(INTO\s+)?\w|(CREATE|ALTER)(\s+OR\s+ALTER)?\s+(TABLE|VIEW|PROC|PROCEDURE|FUNCTION|TRIGGER|INDEX|DATABASE)\b|WITH\s+[\w\[\]]+\s*(\([^)]*\)\s*)?AS\s*\(|DECLARE\s+@\w+)/i.test(noStr)) return 'sql';
  if (/^\s*(const|let|var)\s+[\w{[][^=]*=|^\s*(async\s+)?function\s+\w+\s*\(|^\s*import\s.+from\s+['"]|=>\s*[{(]|document\.(querySelector|getElementById)/m.test(s) && /[;{})]\s*$/.test(s)) return 'js';
  if (/^\s*(@media|:root|[.#]?[\w-]+[^{};\n]*)\s*\{[^{}]*[\w-]+\s*:\s*[^;{}]+;?[^{}]*\}/.test(s) && !/\b(if|for|while|function)\b\s*\(/.test(s)) return 'css';
  let md = 0;
  for (const rx of [/^#{1,6} \S/m, /^\s*[-*] \[[ xX]\] /m, /^```/m, /\[[^\]\n]+\]\([^)\s]+\)/, /\*\*[^*\n]+\*\*/, /^\|.+\|\s*$\n^\|[\s:|-]+\|/m, /^(\s*[-*] \S.*\n){2,}/m]) if (rx.test(s)) md++;
  return md >= 2 || /^# \S.*\n\s*\n\S/.test(s) ? 'md' : null;
}
