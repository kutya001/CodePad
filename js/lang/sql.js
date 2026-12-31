/* ============================================================
   SQL (T-SQL): маскирование, анализ структуры, проверки,
   форматирование с пониманием блоков, сжатие, регистр, «копировать как»
   ============================================================ */

/** m1 — строки и комментарии заменены пробелами (имена в [] сохранены);
 *  m2 — дополнительно замаскированы [идентификаторы] и "идентификаторы". Смещения совпадают с исходным текстом. */
function sqlMask(text) {
  const n = text.length;
  const a = text.split(''), b = text.split('');
  let unterminated = null;
  const blank = (s, e, both) => {
    for (let k = s; k < e; k++) {
      const ch = text[k];
      const r = (ch === '\n' || ch === '\r') ? ch : ' ';
      b[k] = r; if (both) a[k] = r;
    }
  };
  let i = 0;
  while (i < n) {
    const c = text[i], d = text[i + 1];
    if (c === '-' && d === '-') {
      let j = i; while (j < n && text[j] !== '\n') j++;
      blank(i, j, true); i = j; continue;
    }
    if (c === '/' && d === '*') {
      let j = i + 2, depth = 1;
      while (j < n && depth > 0) {
        if (text[j] === '/' && text[j + 1] === '*') { depth++; j += 2; }
        else if (text[j] === '*' && text[j + 1] === '/') { depth--; j += 2; }
        else j++;
      }
      if (depth > 0 && !unterminated) unterminated = { kind: 'comment', pos: i };
      blank(i, j, true); i = j; continue;
    }
    if (c === "'") {
      let j = i + 1, closed = false;
      while (j < n) {
        if (text[j] === "'") { if (text[j + 1] === "'") { j += 2; continue; } closed = true; j++; break; }
        j++;
      }
      if (!closed && !unterminated) unterminated = { kind: 'string', pos: i };
      blank(i + 1, closed ? j - 1 : j, true); i = j; continue;
    }
    if (c === '[' || c === '"') {
      const close = c === '[' ? ']' : '"';
      let j = i + 1, closed = false;
      while (j < n) {
        if (text[j] === close) { if (text[j + 1] === close) { j += 2; continue; } closed = true; j++; break; }
        if (text[j] === '\n') break;
        j++;
      }
      blank(i + 1, closed ? j - 1 : j, false); i = j; continue;
    }
    i++;
  }
  return { m1: a.join(''), m2: b.join(''), unterminated };
}

const SQL_ID = '(?:\\[[^\\]\\n]+\\]|"[^"\\n]+"|[A-Za-z_\\u0400-\\u04FF][\\w$\\u0400-\\u04FF]*)';
const SQL_NAME = SQL_ID + '(?:\\s*\\.\\s*' + SQL_ID + '){0,3}';
const SQL_GO_RE = /^[ \t]*GO(?:[ \t]+\d+)?[ \t]*;?[ \t]*$/gim;
const unq = s => s.replace(/[\[\]"]/g, '').replace(/\s*\.\s*/g, '.');

function sqlGoLines(m2) {
  const res = []; let m; SQL_GO_RE.lastIndex = 0;
  while ((m = SQL_GO_RE.exec(m2))) res.push({ start: m.index, end: m.index + m[0].length });
  return res;
}

function sqlAnalyze(text) {
  const { m1, m2, unterminated } = sqlMask(text);
  const n = text.length;
  const res = { batches: [], objects: [], ctes: [], temps: [], tableVars: [], tables: [], problems: [], goLines: [] };

  // Пакеты (GO)
  res.goLines = sqlGoLines(m2);
  let last = 0;
  for (const g of res.goLines) { res.batches.push({ start: last, end: g.start }); last = g.end; }
  res.batches.push({ start: last, end: n });
  const batchOf = off => { for (let k = 0; k < res.batches.length; k++) if (off < res.batches[k].end || k === res.batches.length - 1) return k; return 0; };

  // Глубина скобок
  const depth = new Int32Array(n + 1);
  { let d = 0; for (let k = 0; k < n; k++) { depth[k] = d; const ch = m2[k]; if (ch === '(') d++; else if (ch === ')') d = Math.max(0, d - 1); } depth[n] = d; }

  // Объекты CREATE / ALTER
  const KIND = { PROCEDURE: 'Процедура', PROC: 'Процедура', FUNCTION: 'Функция', VIEW: 'Представление', TRIGGER: 'Триггер', TABLE: 'Таблица', TYPE: 'Тип', SYNONYM: 'Синоним', SCHEMA: 'Схема', INDEX: 'Индекс' };
  const objRe = new RegExp('\\b(CREATE(?:\\s+OR\\s+ALTER)?|ALTER)\\s+(PROCEDURE|PROC|FUNCTION|VIEW|TRIGGER|TABLE|TYPE|SYNONYM|SCHEMA|(?:UNIQUE\\s+)?(?:CLUSTERED\\s+|NONCLUSTERED\\s+)?INDEX)\\s+(' + SQL_NAME + ')', 'gi');
  const tempDefs = new Map();
  let m;
  while ((m = objRe.exec(m1))) {
    let kw = m[2].toUpperCase(); if (kw.endsWith('INDEX')) kw = 'INDEX';
    const name = m[3];
    const off = m.index + m[0].length - name.length;
    if (kw === 'TABLE' && name.startsWith('#')) { if (!tempDefs.has(name.toLowerCase())) tempDefs.set(name.toLowerCase(), { name, offset: off }); continue; }
    res.objects.push({ kind: KIND[kw] || kw, verb: /ALTER/i.test(m[1]) && !/CREATE/i.test(m[1]) ? 'ALTER' : 'CREATE', name: unq(name), offset: off });
  }

  // CTE
  const cteNames = new Set();
  const withRe = new RegExp('\\bWITH\\s+(' + SQL_ID + ')\\s*(?:\\([^()]*\\))?\\s*AS\\s*\\(', 'gi');
  const withBatches = new Set();
  while ((m = withRe.exec(m1))) {
    const name = m[1], off = m.index + m[0].indexOf(name, 4);
    if (/^(NOLOCK|RECOMPILE|ENCRYPTION|SCHEMABINDING|EXECUTE|CHECK|TIES|ROLLUP|CUBE|NOWAIT)$/i.test(name)) continue;
    res.ctes.push({ name: unq(name), offset: off }); cteNames.add(unq(name).toLowerCase());
    withBatches.add(batchOf(m.index));
  }
  if (withBatches.size) {
    const commaRe = new RegExp(',\\s*(' + SQL_ID + ')\\s*(?:\\([^()]*\\))?\\s*AS\\s*\\(', 'g');
    while ((m = commaRe.exec(m1))) {
      if (depth[m.index] !== 0 || !withBatches.has(batchOf(m.index))) continue;
      const firstWith = res.ctes.find(c => batchOf(c.offset) === batchOf(m.index));
      if (!firstWith || firstWith.offset > m.index) continue;
      const name = m[1], off = m.index + m[0].indexOf(name);
      res.ctes.push({ name: unq(name), offset: off }); cteNames.add(unq(name).toLowerCase());
    }
    res.ctes.sort((x, y) => x.offset - y.offset);
  }

  // Временные таблицы
  const defRe = /\b(?:CREATE\s+TABLE|INTO)\s+(#{1,2}[A-Za-z_Ѐ-ӿ][\w@#$Ѐ-ӿ]*)/gi;
  while ((m = defRe.exec(m1))) {
    const key = m[1].toLowerCase();
    if (!tempDefs.has(key)) tempDefs.set(key, { name: m[1], offset: m.index + m[0].length - m[1].length });
  }
  const useRe = /(?<![\w@#$])(#{1,2}[A-Za-z_Ѐ-ӿ][\w@#$Ѐ-ӿ]*)/g;
  const temps = new Map();
  while ((m = useRe.exec(m1))) {
    const key = m[1].toLowerCase();
    if (!temps.has(key)) temps.set(key, { name: m[1], offset: m.index, count: 0, defined: false });
    temps.get(key).count++;
  }
  for (const [k, t] of temps) { const d = tempDefs.get(k); if (d) { t.offset = d.offset; t.defined = true; } }
  res.temps = [...temps.values()].sort((x, y) => x.offset - y.offset);

  // Табличные переменные
  const tvRe = /\bDECLARE\s+(@[\wЀ-ӿ]+)\s+(?:AS\s+)?TABLE\b/gi;
  while ((m = tvRe.exec(m1))) res.tableVars.push({ name: m[1], offset: m.index + m[0].indexOf(m[1]) });

  // Таблицы, на которые ссылается запрос
  const refRe = new RegExp('\\b(FROM|JOIN|UPDATE|INTO|MERGE(?:\\s+INTO)?|DELETE(?:\\s+FROM)?|TRUNCATE\\s+TABLE)\\s+(' + SQL_NAME + ')', 'gi');
  const SKIP = new Set(['SELECT', 'SET', 'WHERE', 'VALUES', 'STATISTICS', 'TOP', 'OPENQUERY', 'OPENROWSET', 'OPENJSON', 'OPENXML', 'STRING_SPLIT', 'DEFAULT', 'EXEC', 'EXECUTE', 'WITH', 'AS', 'ON']);
  const tables = new Map();
  while ((m = refRe.exec(m1))) {
    const name = m[2];
    const off = m.index + m[0].length - name.length;
    if (name.startsWith('@') || name.startsWith('#')) continue;
    if (SKIP.has(name.toUpperCase())) continue;
    let k = off + name.length; while (k < n && /\s/.test(m1[k])) k++;
    if (m1[k] === '(' && !/^(UPDATE|DELETE|INTO)/i.test(m[1])) continue; // табличная функция
    const key = unq(name).toLowerCase();
    if (cteNames.has(key)) continue;
    if (!tables.has(key)) tables.set(key, { name: unq(name), offset: off, count: 0 });
    tables.get(key).count++;
  }
  res.tables = [...tables.values()].sort((x, y) => x.name.localeCompare(y.name, 'ru'));

  // ---- Проверки ----
  if (unterminated) {
    const lineEnd = text.indexOf('\n', unterminated.pos);
    res.problems.push({
      offset: unterminated.pos, length: Math.max(1, (lineEnd < 0 ? n : lineEnd) - unterminated.pos), severity: 'error',
      message: unterminated.kind === 'string' ? 'Строка не закрыта — не хватает апострофа \'' : 'Комментарий /* … не закрыт — не хватает */'
    });
  }
  const stack = [];
  for (let k = 0; k < n; k++) {
    const ch = m2[k];
    if (ch === '(') stack.push(k);
    else if (ch === ')') {
      if (!stack.length) res.problems.push({ offset: k, length: 1, severity: 'error', message: 'Лишняя закрывающая скобка «)»' });
      else stack.pop();
    }
  }
  if (!unterminated) for (const k of stack.slice(0, 20)) res.problems.push({ offset: k, length: 1, severity: 'error', message: 'Скобка «(» не закрыта' });

  // BEGIN / CASE / END по пакетам
  if (!unterminated) {
    const kwRe = /(?<![\w@#$.])(BEGIN|CASE|END)(?![\w$])/gi;
    for (const bt of res.batches) {
      const seg = m2.slice(bt.start, bt.end);
      const st = [];
      kwRe.lastIndex = 0;
      while ((m = kwRe.exec(seg))) {
        const w = m[1].toUpperCase(), off = bt.start + m.index;
        const after = seg.slice(m.index + m[0].length, m.index + m[0].length + 30);
        if (w === 'BEGIN') { if (/^\s+(TRAN|TRANSACTION|DISTRIBUTED|DIALOG|CONVERSATION)\b/i.test(after)) continue; st.push({ w, off }); }
        else if (w === 'CASE') st.push({ w, off });
        else {
          if (/^\s+CONVERSATION\b/i.test(after)) continue;
          if (!st.length) res.problems.push({ offset: off, length: 3, severity: 'warning', message: 'Лишний END — нет соответствующего BEGIN или CASE' });
          else st.pop();
        }
      }
      for (const s of st.slice(0, 10)) res.problems.push({ offset: s.off, length: s.w.length, severity: 'warning', message: s.w === 'CASE' ? 'CASE без END' : 'BEGIN без END' });
    }
  }
  return res;
}

/* ---------- Форматирование ---------- */
const SQL_HINT_WORDS = 'NOLOCK|READUNCOMMITTED|UPDLOCK|ROWLOCK|HOLDLOCK|NOWAIT|READPAST|TABLOCKX|TABLOCK|PAGLOCK|XLOCK|FORCESEEK|FORCESCAN|SERIALIZABLE|REPEATABLEREAD|READCOMMITTED|SNAPSHOT|NOEXPAND|INDEX\\s*\\(\\s*[\\w\\[\\]]+\\s*\\)|INDEX\\s*=\\s*[\\w\\[\\]]+';
const SQL_HINT_RE = new RegExp('\\bWITH\\s*\\(\\s*((?:' + SQL_HINT_WORDS + ')(?:\\s*,\\s*(?:' + SQL_HINT_WORDS + '))*)\\s*\\)', 'gi');
const SQL_HINT_KW = /^(NOLOCK|READUNCOMMITTED|UPDLOCK|ROWLOCK|HOLDLOCK|NOWAIT|READPAST|TABLOCKX?|PAGLOCK|XLOCK|FORCESEEK|FORCESCAN|SERIALIZABLE|REPEATABLEREAD|READCOMMITTED|SNAPSHOT|NOEXPAND|INDEX)$/i;
const TSQL_STARTERS = new Set(['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'MERGE', 'DECLARE', 'SET', 'IF', 'ELSE', 'WHILE', 'BEGIN', 'END', 'RETURN', 'PRINT', 'EXEC', 'EXECUTE',
  'RAISERROR', 'THROW', 'TRUNCATE', 'DROP', 'CREATE', 'ALTER', 'GRANT', 'DENY', 'REVOKE', 'USE', 'COMMIT', 'ROLLBACK', 'SAVE', 'BREAK', 'CONTINUE', 'GOTO', 'WAITFOR',
  'OPEN', 'CLOSE', 'FETCH', 'DEALLOCATE', 'WITH']);
// слова, которые часто бывают именами столбцов: регистр меняем только в явном контексте
const TSQL_AMBIG = new Set(['TYPE', 'LEVEL', 'SOURCE', 'TARGET', 'TEXT', 'PATH', 'ROOT', 'RAW', 'AUTO', 'FIRST', 'LAST', 'PRIOR', 'ABSOLUTE', 'RELATIVE',
  'DELAY', 'FAST', 'LOCAL', 'GLOBAL', 'KEY', 'ROWS', 'ROW', 'DESC', 'OUT', 'OWNER', 'CALLER', 'ELEMENTS', 'JSON', 'XML', 'LANGUAGE', 'STATISTICS', 'FORCE',
  'EXPAND', 'VIEWS', 'ENABLE', 'DISABLE', 'STATIC', 'DYNAMIC', 'KEYSET', 'SCROLL', 'SETS', 'RESEED', 'TIME', 'DATE', 'IMAGE', 'SYNONYM', 'TIES', 'CUBE',
  'ROLLUP', 'UNKNOWN', 'OPTIMIZE', 'INCLUDE', 'AFTER', 'INSTEAD', 'CHECKIDENT', 'PERSISTED', 'SCHEMA', 'OPEN', 'CLOSE', 'NEXT', 'MATCHED']);
const TSQL_AMBIG_CTX = new Set(['CURSOR', 'ISOLATION', 'AS', 'CREATE', 'DROP', 'ALTER', 'PRIMARY', 'FOREIGN', 'UPDATE', 'WAITFOR', 'FETCH', 'SCROLL',
  'FORWARD_ONLY', 'INSENSITIVE', 'GLOBAL', 'LOCAL', 'STATIC', 'DYNAMIC', 'KEYSET', 'FAST_FORWARD', 'READ_ONLY', 'ON', 'WITH', 'IF', 'NOT', 'OPEN', 'CLOSE']);
// слова, которые sql-formatter считает ключевыми и ломает отступы, хотя у нас это имена столбцов
const TSQL_PROTECT = new Set(['TYPE', 'USER', 'ROLE', 'RULE', 'STATISTICS', 'LOGIN', 'SERVICE', 'QUEUE', 'ROUTE', 'CONTRACT', 'SIGNATURE', 'SEQUENCE',
  'SYNONYM', 'SCHEMA', 'DATABASE', 'FUNCTION', 'PROCEDURE', 'TRIGGER', 'LANGUAGE', 'GRANT', 'REVOKE', 'DENY', 'BACKUP', 'RESTORE', 'DATEFORMAT',
  'TEXTSIZE', 'ROWCOUNT', 'NOCOUNT', 'LEVEL', 'VALUE', 'KEY', 'ASSEMBLY', 'CERTIFICATE', 'CREDENTIAL', 'ENDPOINT', 'RECEIVE', 'SEND', 'AGGREGATE', 'CONTEXT_INFO']);
const TSQL_PROTECT_COL = new Set(['DATE', 'TIME', 'TEXT', 'IMAGE', 'TIMESTAMP', 'STATUS', 'NAME', 'ACTION', 'DATA', 'FILE', 'PATH', 'ROWS', 'ROW', 'SOURCE', 'TARGET']);
const TSQL_PROTECT_QUAL = new Set(['TABLE', 'INDEX', 'WINDOW', 'ADD', 'OPTION', 'OFFSET', 'VALUES', 'SET', 'COLLATE', 'USE', 'OPEN', 'CLOSE', 'END', 'BEGIN']);
const TSQL_DML = new Set(['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'MERGE', 'CTE']);

function applyCase(s, mode) { return mode === 'upper' ? s.toUpperCase() : mode === 'lower' ? s.toLowerCase() : s; }

function tsqlTokenize(s) {
  const toks = [];
  const n = s.length;
  let i = 0, line = 1;
  const push = (t, st) => { const v = s.slice(st, i); toks.push({ t, v, line }); for (let k = 0; k < v.length; k++) if (v.charCodeAt(k) === 10) line++; };
  while (i < n) {
    const c = s[i], d = s[i + 1], st = i;
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f' || c === '\v') { while (i < n && /\s/.test(s[i])) i++; push('ws', st); continue; }
    if (c === '-' && d === '-') { while (i < n && s[i] !== '\n' && s[i] !== '\r') i++; push('lc', st); continue; }
    if (c === '/' && d === '*') {
      i += 2; let dep = 1;
      while (i < n && dep) { if (s[i] === '/' && s[i + 1] === '*') { dep++; i += 2; } else if (s[i] === '*' && s[i + 1] === '/') { dep--; i += 2; } else i++; }
      push('bc', st); continue;
    }
    if (c === "'" || ((c === 'N' || c === 'n') && d === "'")) {
      i += c === "'" ? 1 : 2;
      while (i < n) { if (s[i] === "'") { if (s[i + 1] === "'") { i += 2; continue; } i++; break; } i++; }
      push('str', st); continue;
    }
    if (c === '[' || c === '"') {
      const cl = c === '[' ? ']' : '"'; i++;
      while (i < n) { if (s[i] === cl) { if (s[i + 1] === cl) { i += 2; continue; } i++; break; } i++; }
      push('id', st); continue;
    }
    if (c === '@' || c === '#') { i++; while (i < n && /[\w@#$Ѐ-ӿ]/.test(s[i])) i++; push('var', st); continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(d || ''))) {
      if (c === '0' && (d === 'x' || d === 'X')) { i += 2; while (i < n && /[0-9a-fA-F]/.test(s[i])) i++; }
      else { while (i < n && /[0-9.]/.test(s[i])) i++; if (/[eE]/.test(s[i] || '') && /[-+0-9]/.test(s[i + 1] || '')) { i += 2; while (i < n && /[0-9]/.test(s[i])) i++; } }
      push('num', st); continue;
    }
    if (/[A-Za-z_Ѐ-ӿ]/.test(c)) { while (i < n && /[\w$Ѐ-ӿ]/.test(s[i])) i++; push('w', st); toks[toks.length - 1].u = toks[toks.length - 1].v.toUpperCase(); continue; }
    const two = s.substr(i, 2);
    if (['<=', '>=', '<>', '!=', '!<', '!>', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '::'].includes(two)) { i += 2; push('op', st); continue; }
    i++;
    push('(),;.'.includes(c) ? c : 'op', st);
  }
  return toks;
}

function tsqlFormatBatch(src, opts, lineBase) {
  const unit = opts.indent === 'tab' ? '\t' : ' '.repeat(+opts.indent || 4);
  const ind = l => unit.repeat(Math.max(0, l));
  const kc = opts.keywordCase;
  const fmtOpts = {
    language: 'transactsql', keywordCase: kc, dataTypeCase: kc, functionCase: kc,
    tabWidth: opts.indent === 'tab' ? 4 : +opts.indent || 4, useTabs: opts.indent === 'tab',
    logicalOperatorNewline: opts.logical === 'after' ? 'after' : 'before', linesBetweenQueries: 1, expressionWidth: 60,
  };
  // значимые токены с информацией о пробелах перед ними
  const items = [];
  let pre = '';
  for (const t of tsqlTokenize(src)) {
    if (t.t === 'ws') { pre += t.v; continue; }
    t.pre = pre; t.nl = (pre.match(/\n/g) || []).length; pre = '';
    items.push(t);
  }
  const out = [];
  let p = 0, pendingSemi = false;
  const isW = (t, ...ws) => !!t && t.t === 'w' && ws.includes(t.u);
  const isCmt = t => !!t && (t.t === 'lc' || t.t === 'bc');
  const kw = t => (t.t === 'w' && SQL_CASE_WORDS.has(t.u)) ? applyCase(t.v, kc) : t.v;
  const word = w => applyCase(w, kc === 'preserve' ? 'upper' : kc);
  const lastLine = () => out.length ? out[out.length - 1] : '';
  const blankIf = t => {
    if (!t || t.nl < 2 || !out.length) return;
    const l = lastLine();
    if (l === '' || /^\s*(BEGIN|BEGIN TRY|BEGIN CATCH|AS)\s*$/i.test(l)) return;
    out.push('');
  };

  // соединить токены в строку(и), сохраняя «был ли пробел» из исходника
  function joinToks(toks) {
    const lines = []; let cur = '';
    toks.forEach((t, i) => {
      let v = t.v;
      if (t.t === 'w' && SQL_CASE_WORDS.has(t.u)) {
        const pv = toks[i - 1], nx = toks[i + 1];
        const amb = TSQL_AMBIG.has(t.u) && !(pv && (pv.t === 'var' || (pv.t === 'w' && TSQL_AMBIG_CTX.has(pv.u))));
        if (!(pv && pv.t === '.') && !(nx && nx.t === '.') && !amb) v = applyCase(v, kc);
      }
      else if (t.t === 'var' && v.startsWith('@@')) v = applyCase(v, kc);
      if (t.t === 'bc' && v.includes('\n')) v = v.replace(/\s*\n\s*/g, ' ');
      const sp = i > 0 && t.pre.length > 0;
      cur += (cur && sp ? ' ' : '') + v;
      if (t.t === 'lc') { lines.push(cur); cur = ''; }
    });
    if (cur) lines.push(cur);
    return lines;
  }
  function emitLines(lines, level, prefix = '') {
    lines.forEach((l, i) => out.push(ind(level + (i ? 1 : 0)) + (i ? '' : prefix) + l));
  }
  function emitComment(t, level) {
    if (t.nl === 0 && out.length && lastLine().trim() && !/--/.test(lastLine())) { out[out.length - 1] += ' ' + t.v; return; }
    blankIf(t);
    const ls = t.v.split(/\r?\n/);
    out.push(ind(level) + ls[0].trim(), ...ls.slice(1).map(l => l.replace(/\s+$/, '')));
  }
  function splitTop(toks) {
    const parts = [[]]; let d = 0;
    for (const t of toks) {
      if (t.t === '(') d++; else if (t.t === ')') d--;
      if (t.t === ',' && d === 0) { parts.push([]); continue; }
      parts[parts.length - 1].push(t);
    }
    // комментарий «после запятой» на той же строке относится к предыдущему элементу
    for (let k = 1; k < parts.length; k++) {
      while (parts[k].length && isCmt(parts[k][0]) && parts[k][0].nl === 0) parts[k - 1].push(Object.assign({}, parts[k].shift(), { trailing: true }));
    }
    return parts.filter(x => x.length);
  }
  function emitList(parts, level, close = '') {
    parts.forEach((part, k) => {
      const trail = part.filter(t => t.trailing);
      const body = part.filter(t => !t.trailing);
      while (body.length && body[body.length - 1].t === 'lc') trail.unshift(body.pop()); // иначе запятая уйдёт в комментарий
      const lines = body.length ? joinToks(body) : [''];
      const last = k === parts.length - 1;
      lines[lines.length - 1] += (last ? close : ',') + trail.map(t => ' ' + t.v).join('');
      emitLines(lines, level);
    });
  }
  function isCte(i) {
    if (!isW(items[i], 'WITH')) return false;
    let j = i + 1;
    const t = items[j];
    if (!t || !(t.t === 'w' || t.t === 'id')) return false;
    if (t.t === 'w' && /^(NOLOCK|RECOMPILE|ENCRYPTION|SCHEMABINDING|EXECUTE|EXEC|CHECK|TIES|ROLLUP|CUBE|NOWAIT|XMLNAMESPACES|NATIVE_COMPILATION|RETURNS|CHANGE_TRACKING|LOG|SETERROR)$/.test(t.u)) return false;
    j++;
    if (items[j] && items[j].t === '(') { let d = 0; for (; j < items.length; j++) { if (items[j].t === '(') d++; else if (items[j].t === ')') { d--; if (!d) { j++; break; } } } }
    return isW(items[j], 'AS') && !!items[j + 1] && items[j + 1].t === '(';
  }
  // сбор токенов оператора до его конца
  function collect(kind, { keepSemi = true } = {}) {
    const toks = [];
    const st = { main: false, mainKind: null, merge: kind === 'MERGE', cursor: false, to: false };
    let d = 0, caseD = 0;
    while (p < items.length) {
      const t = items[p];
      if (toks.length && d === 0) {
        if (t.t === ';') { if (keepSemi) { toks.push(t); p++; } break; }
        if (t.t === 'w' && caseD === 0 && TSQL_STARTERS.has(t.u) && isStarter(t, toks, kind, st)) break;
      }
      if (t.t === '(') d++;
      else if (t.t === ')') d = Math.max(0, d - 1);
      else if (t.t === 'w') {
        if (t.u === 'CASE') caseD++;
        else if (t.u === 'END' && caseD > 0) caseD--;
        else if (t.u === 'CURSOR' && kind === 'DECLARE') st.cursor = true;
        else if (t.u === 'VALUES' && d === 0 && kind === 'INSERT') st.main = true;
        else if ((t.u === 'TO' || t.u === 'FROM') && d === 0 && (kind === 'GRANT' || kind === 'DENY' || kind === 'REVOKE')) st.to = true;
      }
      toks.push(t); p++;
    }
    // комментарии на отдельных строках в конце относятся к следующему оператору
    while (toks.length > 1 && isCmt(toks[toks.length - 1]) && toks[toks.length - 1].nl > 0) { toks.pop(); p--; }
    return toks;
  }
  function isStarter(t, toks, kind, st) {
    const u = t.u, prev = toks[toks.length - 1];
    if (prev && prev.t === '.') return false;
    if (st.merge) return u === 'END';
    if (kind === 'GRANT' || kind === 'DENY' || kind === 'REVOKE') return !!st.to;
    if (u === 'SELECT' && prev && prev.t === 'w' && ['UNION', 'ALL', 'EXCEPT', 'INTERSECT'].includes(prev.u)) return false;
    switch (u) {
      case 'WITH': return isCte(p);
      case 'SELECT':
        if ((kind === 'INSERT' || kind === 'CTE') && !st.main) { st.main = true; st.mainKind = 'SELECT'; return false; }
        if (kind === 'DECLARE' && st.cursor && !st.main) { st.main = true; return false; }
        if (kind === 'CREATEVIEW' && !st.main) { st.main = true; return false; }
        return true;
      case 'INSERT': case 'UPDATE': case 'DELETE': case 'MERGE':
        if (kind === 'CTE' && !st.main) { st.main = true; st.mainKind = u; if (u === 'MERGE') st.merge = true; return false; }
        return true;
      case 'SET': return !(kind === 'UPDATE' || st.mainKind === 'UPDATE' || (kind === 'ALTER' && items[p + 1] && items[p + 1].t === '('));
      case 'EXEC': case 'EXECUTE':
        if (kind === 'INSERT' && !st.main) { st.main = true; return false; }
        return !(prev && prev.t === 'w' && prev.u === 'WITH');
      case 'DROP': return kind !== 'ALTER';
      default: return true;
    }
  }
  function fmtDml(toks, level, prefix = '') {
    let txt = toks[0].v + toks.slice(1).map(t => t.pre + t.v).join('');
    // табличные подсказки WITH (NOLOCK) — форматтер их ломает
    const hints = [];
    const { m1 } = sqlMask(txt);
    let o2 = '', last = 0, m;
    SQL_HINT_RE.lastIndex = 0;
    while ((m = SQL_HINT_RE.exec(m1))) {
      o2 += txt.slice(last, m.index) + ' __cph' + hints.length + '__ ';
      hints.push(txt.slice(m.index, m.index + m[0].length).replace(/^WITH\s*\(\s*/i, '').replace(/\s*\)$/, '').replace(/\s*,\s*/g, ', '));
      last = m.index + m[0].length;
    }
    txt = o2 + txt.slice(last);
    // $action и т.п. форматтер не понимает
    txt = txt.replace(/\$(action|identity|rowguid|partition|node_id|edge_id|from_id|to_id)\b/gi, (_, w) => '__cpdl_' + w + '__');
    // слова-«ключи» форматтера, которые на деле имена столбцов (o.type, Level, Value…): прячем
    const kept = [];
    {
      const tk = tsqlTokenize(txt); let prevSig = null, acc = '';
      for (let i = 0; i < tk.length; i++) {
        const t = tk[i];
        if (t.t === 'ws' || t.t === 'lc' || t.t === 'bc') { acc += t.v; continue; }
        let protect = false;
        if (t.t === 'w') {
          const nx = tk.slice(i + 1).find(x => x.t !== 'ws' && x.t !== 'lc' && x.t !== 'bc');
          const qualified = (prevSig && prevSig.t === '.') || (nx && nx.t === '.');
          if (TSQL_PROTECT.has(t.u)) protect = !(nx && nx.t === '(' && !qualified);
          else if (TSQL_PROTECT_COL.has(t.u)) protect = qualified || !(prevSig && ((prevSig.t === 'w' && prevSig.u === 'AS') || prevSig.t === '(' || prevSig.t === 'var'));
          else if (TSQL_PROTECT_QUAL.has(t.u)) protect = qualified;
        }
        if (protect) { acc += '__cpk' + kept.length + '__'; kept.push(t.v); } else acc += t.v;
        prevSig = t;
      }
      txt = acc;
    }
    // OPTION (RECOMPILE …) — тоже защищаем, иначе форматтер разносит по строкам
    const optsQ = [];
    {
      const mm = sqlMask(txt).m1; const re = /\bOPTION\s*\(/gi; let q, acc = '', lst = 0;
      while ((q = re.exec(mm))) {
        let k = q.index + q[0].length, dd = 1;
        while (k < mm.length && dd) { if (mm[k] === '(') dd++; else if (mm[k] === ')') dd--; k++; }
        if (dd) break;
        acc += txt.slice(lst, q.index) + ' __cpopt' + optsQ.length + '__ ';
        optsQ.push(txt.slice(q.index + q[0].length, k - 1).replace(/\s+/g, ' ').trim());
        lst = k; re.lastIndex = k;
      }
      txt = acc + txt.slice(lst);
    }
    let f;
    try { f = window.sqlFormatter.format(txt, fmtOpts); }
    catch (e) {
      const lm = /line (\d+) column (\d+)/i.exec(e.message || '');
      const err = new Error('Не удалось разобрать SQL: ' + String(e.message || e).split('\n')[0].replace(/^Parse error:\s*/i, '').replace(/__cpk\d+__/g, '…'));
      err.isParse = true;
      if (lm) { err.line = lineBase + toks[0].line + (+lm[1] - 1); err.column = +lm[2]; }
      throw err;
    }
    f = f.replace(/(^|\n)[ \t]*;[ \t]*(?=\n|$)/g, '$1').replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n').trim();
    if (opts.commas === 'leading') f = sqlLeadingCommas(f);
    const hc = h => h.replace(/[A-Za-z_]+/g, w => SQL_HINT_KW.test(w) ? applyCase(w, kc) : w);
    f = f.replace(/\s*__cph(\d+)__/g, (_, i) => ' ' + word('WITH') + ' (' + hc(hints[+i]) + ')');
    const oc = h => h.replace(/[A-Za-z_]+/g, w => SQL_CASE_WORDS.has(w.toUpperCase()) ? applyCase(w, kc) : w);
    f = f.replace(/[ \t]*__cpopt(\d+)__/g, (_, i) => '\n' + word('OPTION') + ' (' + oc(optsQ[+i]) + ')');
    f = f.replace(/__cpk(\d+)__/g, (_, i) => kept[+i]).replace(/__cpdl_(\w+?)__/gi, (_, w) => '$' + w);
    if (kc !== 'preserve') { const mk = sqlMask(f).m2; f = f.replace(/\b(using|matched)\b/gi, (w, _, off) => mk.slice(off, off + w.length) === w ? applyCase(w, kc) : w); }
    const lines = f.split('\n');
    lines.forEach((l, i) => out.push(l.trim() ? ind(level) + (i === 0 ? (pendingSemi ? ';' : '') + prefix : '') + l : ''));
    pendingSemi = false;
  }
  function statementList(level, stopAtEnd) {
    while (p < items.length) {
      const t = items[p];
      if (t.t === ';') {
        p++;
        if (isW(items[p], 'WITH') && isCte(p)) pendingSemi = true;
        else if (out.length && lastLine().trim() && !/;\s*$/.test(lastLine()) && !/--/.test(lastLine())) out[out.length - 1] += ';';
        continue;
      }
      if (stopAtEnd && isW(t, 'END')) return;
      if (isCmt(t)) { emitComment(t, level); p++; continue; }
      blankIf(t);
      statement(level);
    }
  }
  function body(level) {
    while (isCmt(items[p])) { emitComment(items[p], level + 1); p++; }
    if (p >= items.length) return;
    if (isW(items[p], 'BEGIN') && !isW(items[p + 1], 'TRAN', 'TRANSACTION', 'DISTRIBUTED', 'DIALOG', 'CONVERSATION')) statement(level);
    else statement(level + 1);
  }
  function closeEnd(level, suffixWords) {
    if (!isW(items[p], 'END')) return;
    let s = kw(items[p]); p++;
    if (suffixWords && isW(items[p], ...suffixWords)) { s += ' ' + kw(items[p]); p++; }
    if (items[p] && items[p].t === ';') { s += ';'; p++; }
    out.push(ind(level) + s);
  }
  function statement(level, prefix = '') {
    const t = items[p];
    const u = t.t === 'w' ? t.u : t.t;
    if (u === 'BEGIN') {
      const n1 = items[p + 1];
      if (isW(n1, 'TRY', 'CATCH')) {
        out.push(ind(level) + prefix + kw(t) + ' ' + kw(n1)); p += 2;
        statementList(level + 1, true);
        closeEnd(level, ['TRY', 'CATCH']);
        return;
      }
      if (isW(n1, 'TRAN', 'TRANSACTION', 'DISTRIBUTED', 'DIALOG', 'CONVERSATION')) return simple(level, prefix);
      out.push(ind(level) + prefix + kw(t)); p++;
      statementList(level + 1, true);
      closeEnd(level);
      return;
    }
    if (u === 'END') { p++; out.push(ind(level) + kw(t)); return; }
    if (u === 'IF' || u === 'WHILE') {
      p++;
      const cond = collect('COND', { keepSemi: false });
      emitLines(joinToks(cond), level, prefix + kw(t) + ' ');
      body(level);
      if (u === 'IF') {
        let k = p; while (isCmt(items[k])) k++;
        if (isW(items[k], 'ELSE')) {
          while (p < k) { emitComment(items[p], level); p++; }
          const el = items[p]; p++;
          if (isW(items[p], 'IF')) { statement(level, kw(el) + ' '); return; }
          out.push(ind(level) + kw(el));
          body(level);
        }
      }
      return;
    }
    if (u === 'ELSE') { p++; out.push(ind(level) + kw(t)); body(level); return; }
    if ((u === 'CREATE' || u === 'ALTER') && createStmt(level)) return;
    if (u === 'WITH' && isCte(p)) { fmtDml(collect('CTE'), level, prefix); return; }
    if (TSQL_DML.has(u) || u === '(') { fmtDml(collect(u === '(' ? 'SELECT' : u), level, prefix); return; }
    if (u === 'DECLARE') return declareStmt(level, prefix);
    if (u === 'EXEC' || u === 'EXECUTE') return execStmt(level, prefix);
    if (u === 'RETURN') return returnStmt(level, prefix);
    return simple(level, prefix);
  }
  function simple(level, prefix = '') {
    const t = items[p];
    const toks = collect(t.t === 'w' ? t.u : 'OTHER');
    if (!toks.length) { p++; return; }
    emitLines(joinToks(toks), level, (pendingSemi ? ';' : '') + prefix);
    pendingSemi = false;
  }
  function declareStmt(level, prefix) {
    const toks = collect('DECLARE');
    const i0 = toks.findIndex((t, i) => i > 0 && isW(t, 'CURSOR'));
    if (i0 > 0) {
      const fi = toks.findIndex((t, i) => i > i0 && isW(t, 'FOR'));
      if (fi > 0 && isW(toks[fi + 1], 'SELECT', 'WITH')) {
        emitLines(joinToks(toks.slice(0, fi + 1)), level, prefix);
        fmtDml(toks.slice(fi + 1), level + 1);
        return;
      }
    }
    let d = 0;
    const ti = toks.findIndex(t => { if (t.t === '(') d++; else if (t.t === ')') d--; return d === 0 && isW(t, 'TABLE'); });
    if (ti > 0 && toks[ti + 1] && toks[ti + 1].t === '(') return tableBody(toks, ti + 1, level, prefix);
    const parts = splitTop(toks.slice(1));
    const flat = joinToks(toks);
    if (parts.length > 1 && (flat.length > 1 || flat[0].length > 100)) {
      out.push(ind(level) + prefix + kw(toks[0]));
      const lastPart = parts[parts.length - 1];
      let semi = '';
      if (lastPart.length && lastPart[lastPart.length - 1].t === ';') { lastPart.pop(); semi = ';'; }
      emitList(parts, level + 1, semi);
      return;
    }
    emitLines(flat, level, prefix);
  }
  // «… ( столбцы ) …» — каждый столбец с новой строки
  function tableBody(toks, openIdx, level, prefix = '') {
    let d = 0, close = -1;
    for (let k = openIdx; k < toks.length; k++) { if (toks[k].t === '(') d++; else if (toks[k].t === ')') { d--; if (!d) { close = k; break; } } }
    if (close < 0) { emitLines(joinToks(toks), level, prefix); return; }
    emitLines(joinToks(toks.slice(0, openIdx + 1)), level, prefix);
    emitList(splitTop(toks.slice(openIdx + 1, close)), level + 1);
    const rest = toks.slice(close + 1);
    out.push(ind(level) + ')' + (rest.length ? (rest[0].t === ';' ? '' : ' ') + joinToks(rest).join(' ') : ''));
  }
  function execStmt(level, prefix) {
    const toks = collect('EXEC');
    const flat = joinToks(toks);
    let h = 1;
    if (toks[1] && toks[1].t === 'var' && toks[2] && toks[2].t === 'op' && toks[2].v === '=') h = 3;
    if (!toks[h] || !(toks[h].t === 'w' || toks[h].t === 'id')) { emitLines(flat, level, prefix); return; }
    h++;
    while (toks[h] && toks[h].t === '.' && toks[h + 1]) h += 2;
    const args = toks.slice(h);
    const parts = splitTop(args);
    if (flat.length === 1 && flat[0].length <= 110 || parts.length < 2) { emitLines(flat, level, prefix); return; }
    out.push(ind(level) + prefix + joinToks(toks.slice(0, h)).join(' '));
    const lastPart = parts[parts.length - 1];
    let semi = '';
    if (lastPart.length && lastPart[lastPart.length - 1].t === ';') { lastPart.pop(); semi = ';'; }
    emitList(parts, level + 1, semi);
  }
  function returnStmt(level, prefix) {
    const toks = collect('RETURN');
    if (toks[1] && toks[1].t === '(' && isW(toks[2], 'SELECT', 'WITH')) {
      let d = 0, close = -1;
      for (let k = 1; k < toks.length; k++) { if (toks[k].t === '(') d++; else if (toks[k].t === ')') { d--; if (!d) { close = k; break; } } }
      if (close > 0) {
        out.push(ind(level) + prefix + kw(toks[0]) + ' (');
        fmtDml(toks.slice(2, close), level + 1);
        out.push(ind(level) + ')' + joinToks(toks.slice(close + 1)).join(''));
        return;
      }
    }
    if (isW(toks[1], 'SELECT', 'WITH')) { out.push(ind(level) + prefix + kw(toks[0])); fmtDml(toks.slice(1), level + 1); return; }
    emitLines(joinToks(toks), level, prefix);
  }
  function readName() {
    const nt = [];
    while (p < items.length) {
      const t = items[p];
      if (!nt.length || nt[nt.length - 1].t === '.') { if (t.t === 'w' || t.t === 'id' || t.t === 'var') { nt.push(t); p++; continue; } break; }
      if (t.t === '.') { nt.push(t); p++; continue; }
      break;
    }
    return nt.map(t => t.v).join('');
  }
  function findHeaderAs(from) {
    let d = 0;
    for (let k = from; k < items.length; k++) {
      const t = items[k];
      if (t.t === '(') d++; else if (t.t === ')') d--;
      else if (d === 0 && isW(t, 'AS') && !isW(items[k - 1], 'EXECUTE', 'EXEC')) return k;
      else if (d === 0 && isW(t, 'BEGIN', 'SELECT', 'CREATE') && k > from) return -1;
    }
    return -1;
  }
  function createStmt(level) {
    const start = p;
    let k = p + 1;
    if (isW(items[p], 'CREATE') && isW(items[k], 'OR') && isW(items[k + 1], 'ALTER')) k += 2;
    const typ = items[k] && items[k].t === 'w' ? items[k].u : '';
    const head = items.slice(start, k + 1).map(kw).join(' ');
    if (['PROCEDURE', 'PROC', 'FUNCTION', 'VIEW', 'TRIGGER'].includes(typ)) {
      p = k + 1;
      const name = readName();
      const asIdx = findHeaderAs(p);
      if (asIdx < 0) { p = start; return false; }
      if (typ === 'PROCEDURE' || typ === 'PROC') {
        const rest = items.slice(p, asIdx);
        const wi = rest.findIndex((t, i) => isW(t, 'WITH', 'FOR') && rest.slice(0, i).reduce((d, x) => d + (x.t === '(') - (x.t === ')'), 0) === 0);
        let params = wi >= 0 ? rest.slice(0, wi) : rest;
        const optsT = wi >= 0 ? rest.slice(wi) : [];
        if (params.length && params[0].t === '(' && params[params.length - 1].t === ')') params = params.slice(1, -1);
        out.push(ind(level) + head + ' ' + name);
        if (params.length) emitList(splitTop(params), level + 1);
        if (optsT.length) emitLines(joinToks(optsT), level);
      } else if (typ === 'FUNCTION') {
        out.push(ind(level) + head + ' ' + name + (items[p] && items[p].t === '(' && items[p + 1] && items[p + 1].t === ')' ? '()' : ''));
        if (items[p] && items[p].t === '(' && !(items[p + 1] && items[p + 1].t === ')')) {
          let d = 0, close = p;
          for (let j = p; j < asIdx; j++) { if (items[j].t === '(') d++; else if (items[j].t === ')') { d--; if (!d) { close = j; break; } } }
          out.push(ind(level) + '(');
          emitList(splitTop(items.slice(p + 1, close)), level + 1);
          out.push(ind(level) + ')');
          p = close + 1;
        } else if (items[p] && items[p].t === '(') p += 2;
        const rest = items.slice(p, asIdx);
        let d = 0;
        const ti = rest.findIndex(t => { if (t.t === '(') d++; else if (t.t === ')') d--; return d === 0 && isW(t, 'TABLE'); });
        if (ti > 0 && rest[ti + 1] && rest[ti + 1].t === '(' && rest.some(t => t.t === 'var')) {
          let dd = 0, cl = -1;
          for (let j = ti + 1; j < rest.length; j++) { if (rest[j].t === '(') dd++; else if (rest[j].t === ')') { dd--; if (!dd) { cl = j; break; } } }
          tableBody(rest.slice(0, cl + 1), ti + 1, level);
          if (cl + 1 < rest.length) emitLines(joinToks(rest.slice(cl + 1)), level);
        } else if (rest.length) emitLines(joinToks(rest), level);
      } else {
        const rest = items.slice(p, asIdx);
        out.push(ind(level) + head + ' ' + name + (rest.length ? ' ' + joinToks(rest).join(' ') : ''));
      }
      out.push(ind(level) + kw(items[asIdx]));
      p = asIdx + 1;
      return true;
    }
    if (typ === 'TABLE' && isW(items[start], 'CREATE')) {
      const toks = collect('CREATE');
      const oi = toks.findIndex(t => t.t === '(');
      if (oi > 0) { tableBody(toks, oi, level); return true; }
      emitLines(joinToks(toks), level);
      return true;
    }
    return false;
  }

  statementList(0, false);
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Простой режим: весь пакет целиком через sql-formatter (запасной вариант) */
function formatBatchPlain(s, opts) {
  const fmtOpts = {
    language: 'transactsql', keywordCase: opts.keywordCase, dataTypeCase: opts.keywordCase, functionCase: opts.keywordCase,
    tabWidth: opts.indent === 'tab' ? 4 : +opts.indent || 4, useTabs: opts.indent === 'tab',
    logicalOperatorNewline: opts.logical === 'after' ? 'after' : 'before', linesBetweenQueries: 1, expressionWidth: 60,
  };
  let f = window.sqlFormatter.format(s, fmtOpts);
  f = f.replace(/(^|\n)[ \t]*;[ \t]*(?=\n|$)/g, '$1').replace(/^\n+/, '');
  return opts.commas === 'leading' ? sqlLeadingCommas(f) : f;
}

function formatSQL(text, o = {}) {
  if (!window.sqlFormatter) throw new Error('Модуль форматирования SQL не загрузился (нет доступа к интернету?)');
  const opts = Object.assign({ keywordCase: 'upper', indent: '4', commas: 'trailing', logical: 'before' }, o);
  // многострочные строки прячем: внутри кавычек менять ничего нельзя
  const strs = [];
  text = tsqlTokenize(text).map(t => (t.t === 'str' || t.t === 'id') && t.v.includes('\n') ? (t.t === 'id' ? '[__cps' : "'__cps") + (strs.push(t.v) - 1) + (t.t === 'id' ? '__]' : "__'") : t.v).join('');
  const { m2 } = sqlMask(text);
  const gos = sqlGoLines(m2);
  const parts = [];
  let last = 0;
  for (const g of gos) { parts.push({ sql: text.slice(last, g.start), go: text.slice(g.start, g.end).trim().replace(/;$/, ''), start: last }); last = g.end; }
  parts.push({ sql: text.slice(last), go: null, start: last });
  const pieces = [];
  for (const part of parts) {
    let f = '';
    if (part.sql.trim()) {
      const lineBase = (text.slice(0, part.start).match(/\n/g) || []).length;
      try { f = tsqlFormatBatch(part.sql, opts, lineBase); }
      catch (e) {
        if (e.isParse) throw e;
        console.warn('Структурное форматирование не удалось, упрощённый режим:', e);
        f = formatBatchPlain(part.sql.trim(), opts);
      }
    }
    const goWord = part.go ? part.go.replace(/^go/i, opts.keywordCase === 'lower' ? 'go' : 'GO') : '';
    pieces.push(f + (part.go ? (f ? '\n' : '') + goWord : ''));
  }
  const res = pieces.filter((x, i) => x || i < pieces.length - 1).join('\n\n').replace(/\n{3,}/g, '\n\n');
  return (res.trimEnd() + (/\n$/.test(text) ? '\n' : '')).replace(/['[]__cps(\d+)__['\]]/g, (_, i) => strs[+i]);
}

function sqlLeadingCommas(s) {
  const lines = s.split('\n');
  for (let i = 0; i < lines.length - 1; i++) {
    if (/,\s*$/.test(lines[i]) && !/--/.test(lines[i]) && lines[i + 1].trim()) {
      lines[i] = lines[i].replace(/,\s*$/, '');
      const mm = lines[i + 1].match(/^(\s*)(.*)$/);
      const ind = mm[1];
      lines[i + 1] = (ind.length >= 2 ? ind.slice(0, -2) : ind) + ', ' + mm[2];
    }
  }
  return lines.join('\n');
}

/* ---------- Сжатие в одну строку ---------- */
function sqlMinify(text) {
  const { m2 } = sqlMask(text);
  const gos = new Map(sqlGoLines(m2).map(g => [g.start, g]));
  const n = text.length;
  let out = '', i = 0, space = false, prev = ''; // prev — последний символ: искать его в конце out слишком долго
  const emit = s => {
    if (space && prev && !/[\s(]/.test(prev) && !/^[),;]/.test(s)) out += ' ';
    space = false; out += s; prev = s[s.length - 1];
  };
  while (i < n) {
    const g = gos.get(i);
    if (g) { out = out.trimEnd() + '\nGO\n'; prev = '\n'; i = g.end; space = false; continue; }
    const c = text[i], d = text[i + 1];
    if (c === '-' && d === '-') { while (i < n && text[i] !== '\n') i++; space = true; continue; }
    if (c === '/' && d === '*') {
      let j = i + 2, dep = 1;
      while (j < n && dep) { if (text[j] === '/' && text[j + 1] === '*') { dep++; j += 2; } else if (text[j] === '*' && text[j + 1] === '/') { dep--; j += 2; } else j++; }
      i = j; space = true; continue;
    }
    if (c === "'" || c === '[' || c === '"') {
      const close = c === '[' ? ']' : c;
      let j = i + 1;
      while (j < n) { if (text[j] === close) { if (text[j + 1] === close) { j += 2; continue; } j++; break; } j++; }
      emit(text.slice(i, j)); i = j; continue;
    }
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { space = true; i++; continue; }
    if (c === ',') { out += ', '; prev = ' '; space = false; i++; while (i < n && /\s/.test(text[i])) i++; continue; }
    emit(c); i++;
  }
  return out.trim();
}

/* ---------- Регистр ключевых слов ---------- */
function sqlChangeCase(text, upper) {
  const { m2 } = sqlMask(text);
  const re = /[A-Za-z_][A-Za-z0-9_]*/g;
  let m, out = '', last = 0;
  while ((m = re.exec(m2))) {
    const w = m[0], s = m.index, e = s + w.length;
    const prev = m2[s - 1], next = m2[e];
    if (prev === '@' || prev === '#' || prev === '.' || prev === '$' || next === '.' || /[0-9]/.test(prev || '')) continue;
    if (!SQL_CASE_WORDS.has(w.toUpperCase())) continue;
    const nw = upper ? w.toUpperCase() : w.toLowerCase();
    if (nw === w) continue;
    out += text.slice(last, s) + nw; last = e;
  }
  return out + text.slice(last);
}

/* ---------- SQL → строка кода и обратно ---------- */
function sqlToCode(sql, lang) {
  const lines = sql.replace(/\r\n?/g, '\n').replace(/\s+$/, '').split('\n');
  if (lang === 'vba') {
    const out = ['Dim sql As String', 'sql = ""'];
    for (const l of lines) out.push('sql = sql & "' + l.replace(/"/g, '""') + '" & vbCrLf');
    return out.join('\r\n');
  }
  if (lang === 'csharp') return 'var sql = @"\n' + lines.join('\n').replace(/"/g, '""') + '\n";';
  if (lang === 'js') return 'const sql = `\n' + lines.join('\n').replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '\n`;';
  if (lang === 'python') return 'sql = """\n' + lines.join('\n').replace(/\\/g, '\\\\').replace(/"""/g, '\\"\\"\\"') + '\n"""';
  return sql;
}

/** Достаёт текст SQL из VBA-кода вида  sql = sql & "SELECT ..." & vbCrLf */
function vbaToSql(code) {
  let out = '', found = 0;
  const nlRe = /\b(vbCrLf|vbNewLine|vbLf|vbCr)\b|Chr\$?\(\s*1[03]\s*\)/i;
  for (const line of code.replace(/\r\n?/g, '\n').split('\n')) {
    let i = 0; const n = line.length;
    const lits = [];
    while (i < n) {
      const c = line[i];
      if (c === "'") break; // комментарий
      if (c === '"') {
        let j = i + 1, s = '';
        while (j < n) { if (line[j] === '"') { if (line[j + 1] === '"') { s += '"'; j += 2; continue; } break; } s += line[j]; j++; }
        lits.push({ s, end: j + 1 }); i = j + 1; continue;
      }
      i++;
    }
    lits.forEach((l, k) => {
      found++;
      out += l.s;
      const tail = line.slice(l.end, k + 1 < lits.length ? line.indexOf('"', l.end) : n);
      if (nlRe.test(tail)) out += '\n';
    });
  }
  if (!found) return null;
  return out.replace(/[ \t]+\n/g, '\n').replace(/\s+$/, '');
}
