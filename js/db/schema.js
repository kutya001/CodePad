/* ============================================================
   Схема базы данных MS SQL Server — «снимок» без подключения.
   Пользователь выполняет запрос DB_QUERY в SSMS / Excel под своей
   учётной записью (Windows AD), вставляет результат — и CodePad
   подсказывает таблицы, столбцы, связи, проверяет имена,
   а ИИ ищет и читает нужные части схемы.
   ============================================================ */
const DB_QUERY = `-- CodePad: выгрузка схемы базы для подсказок (только описание объектов, без данных)
-- 1. Выполните в нужной базе (SSMS или SQL Runner) под своей учётной записью.
-- 2. SSMS: щёлкните по результату → Ctrl+A → Ctrl+Shift+C (копировать с заголовками).
--    Excel: выделите таблицу результата → Ctrl+C. Или сохраните результат в CSV.
-- 3. В CodePad: SQL → База → «Схема базы данных» → вставьте (Ctrl+V).
SET NOCOUNT ON;

WITH obj AS (
    SELECT o.object_id, o.type, s.name AS schema_name, o.name AS object_name,
           REPLACE(REPLACE(REPLACE(CAST(epo.value AS NVARCHAR(400)), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' ') AS object_description,
           (SELECT SUM(p.rows) FROM sys.partitions p WHERE p.object_id = o.object_id AND p.index_id IN (0, 1)) AS row_count
    FROM sys.objects o
    JOIN sys.schemas s ON s.schema_id = o.schema_id
    LEFT JOIN sys.extended_properties epo ON epo.class = 1 AND epo.major_id = o.object_id AND epo.minor_id = 0 AND epo.name = 'MS_Description'
    WHERE o.is_ms_shipped = 0 AND o.type IN ('U', 'V', 'P', 'FN', 'IF', 'TF')
)
SELECT
    DB_NAME()                      AS db_name,
    RTRIM(obj.type)                AS obj_type,
    obj.schema_name,
    obj.object_name,
    obj.object_description,
    obj.row_count,
    c.name                         AS column_name,
    c.column_id,
    TYPE_NAME(c.user_type_id)      AS data_type,
    c.max_length,
    c.precision,
    c.scale,
    CAST(c.is_nullable AS INT)     AS is_nullable,
    CAST(c.is_identity AS INT)     AS is_identity,
    ic.key_ordinal                 AS pk_ordinal,
    fk.ref_name                    AS fk_ref,
    NULL                           AS is_output,
    REPLACE(REPLACE(REPLACE(CAST(ep.value AS NVARCHAR(400)), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' ') AS description
FROM obj
JOIN sys.columns c ON c.object_id = obj.object_id
LEFT JOIN sys.indexes pk ON pk.object_id = obj.object_id AND pk.is_primary_key = 1
LEFT JOIN sys.index_columns ic ON ic.object_id = pk.object_id AND ic.index_id = pk.index_id AND ic.column_id = c.column_id
OUTER APPLY (
    SELECT TOP (1) rs.name + '.' + ro.name + '.' + rc.name AS ref_name
    FROM sys.foreign_key_columns fkc
    JOIN sys.objects ro ON ro.object_id = fkc.referenced_object_id
    JOIN sys.schemas rs ON rs.schema_id = ro.schema_id
    JOIN sys.columns rc ON rc.object_id = fkc.referenced_object_id AND rc.column_id = fkc.referenced_column_id
    WHERE fkc.parent_object_id = obj.object_id AND fkc.parent_column_id = c.column_id
) fk
LEFT JOIN sys.extended_properties ep ON ep.class = 1 AND ep.major_id = obj.object_id AND ep.minor_id = c.column_id AND ep.name = 'MS_Description'
WHERE obj.type IN ('U', 'V')

UNION ALL

SELECT
    DB_NAME(), RTRIM(obj.type), obj.schema_name, obj.object_name, obj.object_description, NULL,
    p.name, p.parameter_id, TYPE_NAME(p.user_type_id), p.max_length, p.precision, p.scale,
    NULL, NULL, NULL, NULL, CAST(p.is_output AS INT), NULL
FROM obj
LEFT JOIN sys.parameters p ON p.object_id = obj.object_id AND p.parameter_id > 0
WHERE obj.type IN ('P', 'FN', 'IF', 'TF')

ORDER BY schema_name, object_name, column_id;
`;
const DB_COLS = ['db_name', 'obj_type', 'schema_name', 'object_name', 'object_description', 'row_count', 'column_name', 'column_id', 'data_type', 'max_length', 'precision', 'scale', 'is_nullable', 'is_identity', 'pk_ordinal', 'fk_ref', 'is_output', 'description'];
const DB_KIND = { U: 'таблица', V: 'представление', P: 'процедура', FN: 'функция', IF: 'функция', TF: 'функция' };
const DB_KIND_IN = { U: 'таблице', V: 'представлении' };
const dbState = { dbs: new Map(), active: LS.get('dbActive', null), ver: 0 };

/* ---------- Разбор вставленного результата ---------- */
function dbSplitRows(text) {
  const firstLine = text.slice(0, text.indexOf('\n') > 0 ? text.indexOf('\n') : text.length);
  const delim = firstLine.includes('\t') ? '\t' : (firstLine.split(';').length >= firstLine.split(',').length ? ';' : ',');
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
      continue;
    }
    if (c === '"' && cell === '') { q = true; continue; }
    if (c === delim) { row.push(cell); cell = ''; continue; }
    if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; continue; }
    cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
/** Строки результата → [{db_name, obj_type, …}] */
function dbParseText(text) {
  text = (text || '').replace(/^﻿/, '');
  const t = text.trim();
  if (!t) throw new Error('Пусто — вставьте результат запроса');
  if (t[0] === '[' || t[0] === '{') {
    let j;
    try { j = JSON.parse(t); } catch (e) { throw new Error('Не удалось прочитать JSON: ' + e.message); }
    const arr = Array.isArray(j) ? j : (j.rows || j.data || []);
    if (!arr.length || typeof arr[0] !== 'object') throw new Error('В JSON нет строк результата');
    return arr;
  }
  const rows = dbSplitRows(text);
  if (!rows.length) throw new Error('Пусто — вставьте результат запроса');
  const head = rows[0].map(h => h.trim().toLowerCase());
  let map, body;
  if (head.includes('object_name') && head.includes('schema_name')) { map = head; body = rows.slice(1); }
  else if (rows[0].length === DB_COLS.length) { map = DB_COLS; body = rows; }
  else throw new Error(`Не похоже на результат запроса CodePad: ожидалось ${DB_COLS.length} столбцов с заголовками (object_name, schema_name…). Скопируйте результат вместе с заголовками: Ctrl+Shift+C в SSMS.`);
  return body.map(r => { const o = {}; map.forEach((k, i) => { o[k] = r[i]; }); return o; });
}
const dbNull = v => v == null || v === '' || /^null$/i.test(String(v).trim()) ? null : String(v).trim();
const dbBool = v => { v = dbNull(v); return v != null && ['1', 'true', 'истина', 'да', 'yes'].includes(v.toLowerCase()); };
const dbNum = v => { v = dbNull(v); if (v == null) return null; const n = Number(String(v).replace(/[\s ]/g, '').replace(',', '.')); return isFinite(n) ? n : null; };
function dbTypeStr(dt, len, prec, scale) {
  dt = (dt || '').toLowerCase();
  len = dbNum(len); prec = dbNum(prec); scale = dbNum(scale);
  if (['varchar', 'char', 'varbinary', 'binary'].includes(dt)) return `${dt}(${len === -1 ? 'max' : len})`;
  if (['nvarchar', 'nchar'].includes(dt)) return `${dt}(${len === -1 ? 'max' : len / 2})`;
  if (['decimal', 'numeric'].includes(dt)) return `${dt}(${prec},${scale})`;
  if (['datetime2', 'time', 'datetimeoffset'].includes(dt) && scale != null && scale !== 7) return `${dt}(${scale})`;
  return dt;
}
/** Строки → базы: Map(имя → модель) */
function dbBuild(rows) {
  const out = new Map();
  for (const r of rows) {
    const dbn = dbNull(r.db_name) || 'База';
    const s = dbNull(r.schema_name), n = dbNull(r.object_name);
    if (!s || !n) continue;
    let m = out.get(dbn);
    if (!m) { m = { name: dbn, loaded: Date.now(), objects: [], _tmp: new Map() }; out.set(dbn, m); }
    const key = s + '.' + n;
    let o = m._tmp.get(key);
    if (!o) {
      const t = (dbNull(r.obj_type) || 'U').toUpperCase();
      o = { s, n, t, d: dbNull(r.object_description), rows: dbNum(r.row_count), cols: [] };
      m._tmp.set(key, o); m.objects.push(o);
    }
    const cn = dbNull(r.column_name);
    if (!cn) continue;
    const ty = dbTypeStr(r.data_type, r.max_length, r.precision, r.scale);
    const c = { n: cn, ty, i: dbNum(r.column_id) || o.cols.length + 1 };
    if (o.t === 'U' || o.t === 'V') {
      if (dbBool(r.is_nullable)) c.nl = 1;
      const pk = dbNum(r.pk_ordinal); if (pk) c.pk = pk;
      if (dbBool(r.is_identity)) c.idn = 1;
      const fk = dbNull(r.fk_ref); if (fk) c.fk = fk;
      const d = dbNull(r.description); if (d) c.d = d;
    } else if (dbBool(r.is_output)) c.out = 1;
    o.cols.push(c);
  }
  for (const m of out.values()) { delete m._tmp; for (const o of m.objects) o.cols.sort((a, b) => a.i - b.i); }
  if (!out.size) throw new Error('В результате нет объектов — проверьте, что запрос выполнен в нужной базе');
  return out;
}
function dbIndex(m) {
  m.byKey = new Map(); m.byName = new Map(); m.schemas = new Set(); m.incoming = null;
  for (const o of m.objects) {
    o.db = m.name;
    o.key = (o.s + '.' + o.n).toLowerCase();
    m.byKey.set(o.key, o);
    const nk = o.n.toLowerCase();
    if (!m.byName.has(nk)) m.byName.set(nk, []);
    m.byName.get(nk).push(o);
    m.schemas.add(o.s.toLowerCase());
    if (o.t === 'U' || o.t === 'V') { o.colMap = new Map(); for (const c of o.cols) o.colMap.set(c.n.toLowerCase(), c); }
  }
  m.stats = { tables: 0, views: 0, procs: 0, funcs: 0, cols: 0 };
  for (const o of m.objects) {
    if (o.t === 'U') m.stats.tables++; else if (o.t === 'V') m.stats.views++; else if (o.t === 'P') m.stats.procs++; else m.stats.funcs++;
    if (o.t === 'U' || o.t === 'V') m.stats.cols += o.cols.length;
  }
  return m;
}

/* ---------- Хранение ----------
   В браузере (IndexedDB) или в проекте: AI/db/<база>.json и заметки AI/db/<база>.notes.json.
   Пока проект открыт, его схемы подключаются сами и заменяют одноимённые браузерные. */
const DB_DIR = 'AI/db';
const dbSafe = name => String(name).replace(/[\\/:*?"<>|]/g, '_').trim() || 'База';
const dbProjPath = name => DB_DIR + '/' + dbSafe(name) + '.json';
const dbNotesPath = name => DB_DIR + '/' + dbSafe(name) + '.notes.json';
function dbPlain(m) {
  return {
    format: 'codepad-db-schema', version: 1, name: m.name, loaded: m.loaded,
    objects: m.objects.map(o => ({ s: o.s, n: o.n, t: o.t, d: o.d, rows: o.rows, cols: o.cols.map(c => { const x = Object.assign({}, c); delete x.note; return x; }) })),
  };
}
const dbActiveKey = () => state.project ? 'dbActive:' + state.project.id : 'dbActive';
/** Сохранить схему: в проект (project: true, нужен открытый проект) или в браузер */
async function dbSaveModel(m, { project = false } = {}) {
  const plain = dbPlain(m);
  if (project && state.project) {
    const path = dbProjPath(m.name);
    await writeFileAt(state.project.handle, path, encodeText(JSON.stringify(plain), 'utf-8').bytes);
    await treeAfterWrite(path);
    plain.src = 'project'; plain.pid = state.project.id;
  } else {
    await IDB.put('dbschema:' + m.name, plain);
    const list = LS.get('dbList', []).filter(x => x !== m.name);
    list.push(m.name); LS.set('dbList', list);
    plain.src = 'browser';
  }
  dbIndex(plain);
  await dbLoadNotes(plain);
  dbState.dbs.set(m.name, plain);
  if (!dbState.active || !dbState.dbs.has(dbState.active)) dbSetActive(m.name);
  dbState.ver++;
  return plain;
}
/** Перенести схему из браузера в проект (вместе с заметками) */
async function dbCopyToProject(m) {
  const notes = m.notes || {};
  const pm = await dbSaveModel(m, { project: true });
  if (Object.keys(notes).length && !Object.keys(pm.notes).length) { pm.notes = notes; dbApplyNotes(pm); await dbSaveNotes(pm); }
  return pm;
}
async function dbRemove(name) {
  const m = dbState.dbs.get(name);
  if (m && m.src === 'project') {
    if (state.project && state.project.id === m.pid) for (const path of [dbProjPath(name), dbNotesPath(name)]) {
      try { const segs = path.split('/'); await (await resolveDirHandle(segs.slice(0, -1).join('/'))).removeEntry(segs[segs.length - 1]); } catch { }
    }
    state.fileIndex = null; refreshTreeSoon();
  } else {
    await IDB.del('dbschema:' + name); await IDB.del('dbnotes:' + name);
    LS.set('dbList', LS.get('dbList', []).filter(x => x !== name));
  }
  dbState.dbs.delete(name);
  // одноимённая браузерная схема снова видна
  if (m && m.src === 'project' && LS.get('dbList', []).includes(name)) {
    const p = await IDB.get('dbschema:' + name);
    if (p) { p.src = 'browser'; dbIndex(p); await dbLoadNotes(p); dbState.dbs.set(name, p); }
  }
  if (dbState.active === name && !dbState.dbs.has(name)) dbSetActive(dbState.dbs.keys().next().value || null);
  dbState.ver++;
}
function dbSetActive(name) { dbState.active = name; LS.set(dbActiveKey(), name); dbState.ver++; }
async function dbLoadAll() {
  for (const name of LS.get('dbList', [])) {
    if (dbState.dbs.has(name)) continue;
    try { const p = await IDB.get('dbschema:' + name); if (p) { p.src = 'browser'; dbIndex(p); await dbLoadNotes(p); dbState.dbs.set(name, p); } } catch (e) { console.warn('schema', name, e); }
  }
  if (dbState.active && !dbState.dbs.has(dbState.active)) dbState.active = null;
  if (!dbState.active && dbState.dbs.size) dbState.active = dbState.dbs.keys().next().value;
  dbState.ver++;
}
/** Проект открыт или закрыт: подключить его схемы из AI/db/ и убрать схемы прежнего проекта */
async function dbOnProjectChange() {
  for (const [k, m] of [...dbState.dbs]) if (m.src === 'project') dbState.dbs.delete(k);
  await dbLoadAll();
  if (state.project) {
    const pid = state.project.id;
    let dir = null;
    try { dir = await resolveDirHandle(DB_DIR); } catch { }
    if (dir) for await (const [name, h] of dir.entries()) {
      if (h.kind !== 'file' || !/\.json$/i.test(name) || /\.notes\.json$/i.test(name)) continue;
      try {
        const f = await h.getFile();
        const p = JSON.parse(bytesToText(new Uint8Array(await f.arrayBuffer()), name));
        if (!p || !Array.isArray(p.objects) || !p.name) continue;
        if (!state.project || state.project.id !== pid) return;
        p.src = 'project'; p.pid = pid;
        dbIndex(p); await dbLoadNotes(p);
        dbState.dbs.set(p.name, p);
      } catch (e) { console.warn('schema', name, e); }
    }
  }
  let act = LS.get(dbActiveKey(), null);
  if (!act || !dbState.dbs.has(act)) { const pm = [...dbState.dbs.values()].find(m => m.src === 'project'); act = pm ? pm.name : LS.get('dbActive', null); }
  if (!act || !dbState.dbs.has(act)) act = dbState.dbs.keys().next().value || null;
  dbState.active = act; dbState.ver++;
  if (typeof dbChanged === 'function') dbChanged();
}

/* ---------- Заметки к таблицам и столбцам ---------- */
// notes: { 'dbo.Accounts': { t: 'заметка к таблице', c: { Balance: 'заметка к столбцу' } } }
function dbApplyNotes(m) {
  const byKey = new Map();
  for (const [k, v] of Object.entries(m.notes || {})) byKey.set(k.toLowerCase(), v);
  for (const o of m.objects) {
    const e = byKey.get(o.key);
    o.note = (e && e.t) || null;
    const cn = new Map(Object.entries((e && e.c) || {}).map(([k, v]) => [k.toLowerCase(), v]));
    for (const c of o.cols) { const v = cn.get(c.n.toLowerCase()); if (v) c.note = v; else delete c.note; }
  }
}
async function dbLoadNotes(m) {
  let notes = {};
  try {
    if (m.src === 'project') { const t = state.project && state.project.id === m.pid ? await readProjectText(dbNotesPath(m.name)) : null; if (t) notes = JSON.parse(t).notes || {}; }
    else notes = (await IDB.get('dbnotes:' + m.name)) || {};
  } catch (e) { console.warn('notes', e); }
  m.notes = notes;
  if (m.byKey) dbApplyNotes(m);
}
async function dbSaveNotes(m) {
  if (m.src === 'project') {
    if (!state.project || state.project.id !== m.pid) return;
    const path = dbNotesPath(m.name);
    const isNew = !(await projectFileExists(path));
    await writeFileAt(state.project.handle, path, encodeText(JSON.stringify({ format: 'codepad-db-notes', version: 1, db: m.name, notes: m.notes }, null, 1), 'utf-8').bytes);
    if (isNew) await treeAfterWrite(path);
  } else await IDB.set('dbnotes:' + m.name, m.notes);
}
const dbSaveNotesSoon = debounce(m => dbSaveNotes(m), 600);
/** Заметка к таблице (col = null) или к столбцу; пустой текст — убрать */
function dbSetNote(m, o, col, text) {
  text = String(text || '').trim();
  m.notes = m.notes || {};
  const k = Object.keys(m.notes).find(x => x.toLowerCase() === o.key) || dbFullName(o);
  const e = m.notes[k] || (m.notes[k] = {});
  if (col) {
    e.c = e.c || {};
    const ck = Object.keys(e.c).find(x => x.toLowerCase() === col.toLowerCase()) || col;
    if (text) e.c[ck] = text; else delete e.c[ck];
    if (!Object.keys(e.c).length) delete e.c;
  } else if (text) e.t = text; else delete e.t;
  if (!e.t && !e.c) delete m.notes[k];
  dbApplyNotes(m);
  dbState.ver++;
  dbSaveNotesSoon(m);
}
const dbHasAny = () => dbState.dbs.size > 0;
function dbActive() { return dbState.dbs.get(dbState.active) || dbState.dbs.values().next().value || null; }

/* ---------- Поиск объектов по имени ---------- */
const dbUnq = s => String(s).replace(/^\[|\]$/g, '').replace(/^"|"$/g, '');
function dbSplitName(name) {
  const parts = [];
  const re = /\[([^\]]+)\]|"([^"]+)"|([^.\s[\]"]+)/g;
  let m;
  while ((m = re.exec(name))) parts.push(m[1] || m[2] || m[3]);
  return parts;
}
function dbByName(name) { for (const [k, m] of dbState.dbs) if (k.toLowerCase() === String(name).toLowerCase()) return m; return null; }
/** Имя из кода (dbo.T, [dbo].[T], T, База.dbo.T) → объект или null */
function dbResolve(name) {
  if (!dbHasAny() || !name) return null;
  const p = dbSplitName(name).map(x => x.toLowerCase());
  const act = dbActive();
  if (p.length === 1) {
    const order = [act, ...[...dbState.dbs.values()].filter(m => m !== act)];
    for (const m of order) { const l = m.byName.get(p[0]); if (l) return l.find(o => o.s.toLowerCase() === 'dbo') || l[0]; }
    return null;
  }
  if (p.length === 2) {
    for (const m of [act, ...[...dbState.dbs.values()].filter(m => m !== act)]) { const o = m.byKey.get(p[0] + '.' + p[1]); if (o) return o; }
    return null;
  }
  if (p.length === 3) {
    const m = dbByName(p[0]);
    if (!m) return null;
    return p[1] === '' ? ((m.byName.get(p[2]) || [])[0] || null) : (m.byKey.get(p[1] + '.' + p[2]) || null);
  }
  return null;
}
/** Можно ли проверять это имя: известна ли база/схема */
function dbCanCheck(name) {
  const p = dbSplitName(name);
  if (p.length > 3 || p.some(x => x.startsWith('#') || x.startsWith('@'))) return false;
  if (p.length === 3) return !!dbByName(p[0]);
  if (p.length === 2) { const s = p[0].toLowerCase(); return [...dbState.dbs.values()].some(m => m.schemas.has(s)); }
  return true;
}
function dbFullName(o) { return o.s + '.' + o.n; }
const DB_SAFE_ID = /^[A-Za-z_][A-Za-z0-9_]*$/;
function dbQuote(n) { return DB_SAFE_ID.test(n) && !SQL_CASE_WORDS.has(n.toUpperCase()) ? n : '[' + n.replace(/]/g, ']]') + ']'; }
function dbIncoming(m) {
  if (m.incoming) return m.incoming;
  m.incoming = new Map();
  for (const o of m.objects) for (const c of o.cols) if (c.fk) {
    const tk = c.fk.split('.').slice(0, 2).join('.').toLowerCase();
    if (!m.incoming.has(tk)) m.incoming.set(tk, []);
    m.incoming.get(tk).push({ from: o, col: c, to: c.fk.split('.')[2] });
  }
  return m.incoming;
}
const dbRowsStr = n => n == null ? '' : n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' млн' : n >= 1e3 ? Math.round(n / 1e3) + ' тыс.' : String(n);

/* ---------- Псевдонимы в запросе ---------- */
const DB_NOT_ALIAS = new Set(('WHERE ON JOIN INNER LEFT RIGHT FULL CROSS OUTER GROUP ORDER HAVING UNION EXCEPT INTERSECT WITH SET VALUES SELECT OPTION OUTPUT USING WHEN AS GO ' +
  'BEGIN END IF ELSE WHILE INSERT UPDATE DELETE MERGE EXEC EXECUTE DECLARE RETURN PIVOT UNPIVOT FOR APPLY TABLESAMPLE INTO FROM TOP OFFSET FETCH AND OR NOT ' +
  'CASE THEN PRINT RAISERROR THROW TRUNCATE COMMIT ROLLBACK USE CREATE ALTER DROP OPEN CLOSE DEALLOCATE GRANT LIMIT').split(' '));
const DB_REF_RE = () => new RegExp('\\b(FROM|JOIN|APPLY|UPDATE|INTO|MERGE(?:\\s+INTO)?|DELETE(?:\\s+FROM)?)\\s+(' + SQL_NAME + ')(?:\\s+(?:AS\\s+)?(' + SQL_ID + '))?', 'gi');
/** Границы «запроса» вокруг позиции: между ; GO и пустыми строками */
function dbChunk(m1, off) {
  const re = /;|\n[ \t]*\r?\n|^[ \t]*GO\b.*$/gim;
  let start = 0, end = m1.length, m;
  while ((m = re.exec(m1))) {
    const e = m.index + m[0].length;
    if (e <= off) start = e;
    else { end = m.index; break; }
    if (!m[0].length) re.lastIndex++;
  }
  return { start, end };
}
/** Ссылки на таблицы в куске текста: [{name, alias, offset, length, obj}] */
function dbRefs(m1, start, end) {
  const out = [];
  const seg = m1.slice(start, end);
  const re = DB_REF_RE();
  let m;
  while ((m = re.exec(seg))) {
    const name = m[2];
    const nOff = start + m.index + m[0].indexOf(name, m[1].length);
    let k = nOff + name.length; while (k < m1.length && /\s/.test(m1[k])) k++;
    if (m1[k] === '(') continue;  // функция
    let alias = m[3] && !DB_NOT_ALIAS.has(dbUnq(m[3]).toUpperCase()) ? dbUnq(m[3]) : null;
    if (!m[3] || alias == null) re.lastIndex = m.index + m[0].length - (m[3] ? m[3].length : 0);
    out.push({ name, alias, offset: nOff, length: name.length, obj: name.startsWith('#') || name.startsWith('@') ? null : dbResolve(name) });
  }
  return out;
}
/** Псевдоним (или имя таблицы) → объекты схемы, видимые в позиции off */
function dbLookupAlias(text, off, alias) {
  const { m1 } = sqlMask(text);
  const a = alias.toLowerCase();
  const find = (s, e) => {
    const res = [];
    for (const r of dbRefs(m1, s, e)) {
      if (!r.obj) continue;
      const last = dbSplitName(r.name).pop().toLowerCase();
      if ((r.alias && r.alias.toLowerCase() === a) || (!r.alias && last === a)) if (!res.includes(r.obj)) res.push(r.obj);
    }
    return res;
  };
  const ch = dbChunk(m1, off);
  let res = find(ch.start, ch.end);
  if (!res.length) {
    // запасной вариант — весь пакет между GO
    let bStart = 0, bEnd = m1.length, g;
    const goRe = new RegExp(SQL_GO_RE.source, 'gim');
    while ((g = goRe.exec(m1))) { if (g.index + g[0].length <= off) bStart = g.index + g[0].length; else { bEnd = g.index; break; } }
    res = find(bStart, bEnd);
  }
  return res;
}

/* ---------- Проверка имён в SQL ---------- */
function dbCheck(text, analysis) {
  if (!dbHasAny()) return [];
  const probs = [];
  const { m1 } = sqlMask(text);
  const ctes = new Set(((analysis && analysis.ctes) || []).map(c => c.name.toLowerCase()));
  const act = dbActive();
  // таблицы
  for (const r of dbRefs(m1, 0, m1.length)) {
    if (r.obj || probs.length > 60) continue;
    const parts = dbSplitName(r.name);
    if (parts.some(p => p.startsWith('#') || p.startsWith('@'))) continue;
    if (parts.length === 1 && ctes.has(parts[0].toLowerCase())) continue;
    if (!dbCanCheck(r.name)) continue;
    probs.push({ offset: r.offset, length: r.length, severity: 'warning', message: `«${parts.join('.')}» нет в схеме базы ${parts.length === 3 ? parts[0] : act.name} — проверьте имя (или обновите схему)` });
  }
  // псевдоним.столбец
  const colRe = /(?<![.\w\]@#])(\[[^\]\n]+\]|[A-Za-z_Ѐ-ӿ][\wЀ-ӿ]*)\s*\.\s*(\[[^\]\n]+\]|[A-Za-z_Ѐ-ӿ][\wЀ-ӿ]*)(?!\s*[.(])/g;
  const chunks = new Map();
  let m;
  while ((m = colRe.exec(m1)) && probs.length < 80) {
    const alias = dbUnq(m[1]), col = dbUnq(m[2]);
    const ch = dbChunk(m1, m.index);
    const key = ch.start + ':' + ch.end;
    if (!chunks.has(key)) {
      const map = new Map();
      for (const r of dbRefs(m1, ch.start, ch.end)) {
        const a = (r.alias || dbSplitName(r.name).pop()).toLowerCase();
        if (!map.has(a)) map.set(a, new Set());
        map.get(a).add(r.obj || 'unknown');
      }
      chunks.set(key, map);
    }
    const set = chunks.get(key).get(alias.toLowerCase());
    if (!set || set.size !== 1) continue;
    const obj = [...set][0];
    if (obj === 'unknown' || !obj.colMap) continue;
    if (obj.colMap.has(col.toLowerCase())) continue;
    const cOff = m.index + m[0].lastIndexOf(m[2]);
    probs.push({ offset: cOff, length: m[2].length, severity: 'warning', message: `Столбца «${col}» нет в ${DB_KIND_IN[obj.t] || 'объекте'} ${dbFullName(obj)}` });
  }
  return probs;
}

/* ---------- Поиск и описание (для панели и ИИ) ---------- */
function dbSearch(query, { limit = 25, types = null } = {}) {
  const words = String(query || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 2);
  if (!words.length) return [];
  const res = [];
  for (const m of dbState.dbs.values()) for (const o of m.objects) {
    if (types && !types.includes(o.t)) continue;
    const nm = o.n.toLowerCase(), full = o.key;
    let score = 0, hitWords = 0;
    const cols = [];
    for (const w of words) {
      let hit = false;
      if (nm === w) { score += 14; hit = true; } else if (nm.startsWith(w)) { score += 10; hit = true; } else if (nm.includes(w) || full.includes(w)) { score += 7; hit = true; }
      if (o.d && o.d.toLowerCase().includes(w)) { score += 4; hit = true; }
      for (const c of o.cols) {
        const cn = c.n.toLowerCase();
        if (cn.includes(w) || (c.d && c.d.toLowerCase().includes(w))) { if (cols.length < 6 && !cols.includes(c.n)) cols.push(c.n); hit = true; score += cn === w ? 3 : 1.5; break; }
      }
      if (hit) hitWords++;
    }
    if (!score) continue;
    score += hitWords * 6 + (o.t === 'U' ? 1 : 0) + Math.min(3, Math.log10((o.rows || 0) + 1) / 2);
    res.push({ o, score, cols });
  }
  res.sort((a, b) => b.score - a.score);
  return res.slice(0, limit);
}
function dbObjLine(o) {
  const parts = [`${dbs1(o)}${dbFullName(o)} — ${DB_KIND[o.t] || o.t}`];
  if (o.rows != null) parts.push(`~${dbRowsStr(o.rows)} строк`);
  if (o.d) parts.push(o.d);
  if (o.note) parts.push('заметка: ' + o.note);
  return parts.join(', ');
}
const dbs1 = o => dbState.dbs.size > 1 ? o.db + '.' : '';
function dbColLine(c) {
  let s = `${c.n} ${c.ty}`;
  s += c.nl ? ' NULL' : ' NOT NULL';
  if (c.pk) s += ' PK';
  if (c.idn) s += ' IDENTITY';
  if (c.fk) s += ' → ' + c.fk;
  if (c.d) s += ' — ' + c.d;
  if (c.note) s += (c.d ? '; ' : ' — ') + 'заметка: ' + c.note;
  return s;
}
function dbDescribe(o, { maxCols = 150 } = {}) {
  const lines = [dbObjLine(o)];
  if (o.t === 'U' || o.t === 'V') {
    for (const c of o.cols.slice(0, maxCols)) lines.push('  ' + dbColLine(c));
    if (o.cols.length > maxCols) lines.push(`  … ещё столбцов: ${o.cols.length - maxCols}`);
    const inc = dbIncoming(dbState.dbs.get(o.db)).get(o.key);
    if (inc && inc.length) lines.push('  Ссылаются на неё: ' + inc.slice(0, 20).map(x => `${dbFullName(x.from)}.${x.col.n}`).join(', ') + (inc.length > 20 ? ` и ещё ${inc.length - 20}` : ''));
  } else {
    lines.push('  Параметры: ' + (o.cols.length ? o.cols.map(c => `${c.n} ${c.ty}${c.out ? ' OUTPUT' : ''}`).join(', ') : 'нет'));
  }
  return lines.join('\n');
}
function dbSummary() {
  const parts = [];
  for (const m of dbState.dbs.values()) parts.push(`${m.name}${m.name === dbState.active ? ' (основная)' : ''}: таблиц ${m.stats.tables}, представлений ${m.stats.views}, процедур ${m.stats.procs}, функций ${m.stats.funcs}`);
  return parts.join('; ');
}

/* ---------- Инструменты для ИИ ---------- */
const DB_TOOLS = [
  {
    name: 'search_schema',
    description: 'Ищет таблицы, представления, процедуры и функции в схеме базы MS SQL Server пользователя по словам в именах объектов, именах столбцов и описаниях. Имена в базе обычно английские — ищи по английским корням (например: "account balance", "client", "transaction date"), можно несколько вариантов в одном запросе. Возвращает объекты с числом строк и совпавшими столбцами.',
    schema: { type: 'object', properties: { query: { type: 'string', description: 'Слова для поиска через пробел' }, limit: { type: 'integer', description: 'Сколько результатов вернуть (1–50, по умолчанию 25)' } }, required: ['query'] },
  },
  {
    name: 'describe_tables',
    description: 'Возвращает полное описание объектов: столбцы с типами, NULL/NOT NULL, первичный ключ, внешние ключи (→ таблица.столбец), описания, примерное число строк, какие таблицы ссылаются на эту; для процедур и функций — параметры. Передавай имена schema.object из результатов поиска (до 15 за раз).',
    schema: { type: 'object', properties: { names: { type: 'array', items: { type: 'string' }, description: 'Имена объектов, например ["dbo.Clients", "dbo.Accounts"]' } }, required: ['names'] },
  },
  {
    name: 'list_objects',
    description: 'Перечисляет объекты схемы по имени схемы и/или началу имени — если нужно просмотреть, какие таблицы есть в разделе базы. Возвращает до 200 имён за раз.',
    schema: { type: 'object', properties: { schema: { type: 'string', description: 'Имя схемы, например dbo' }, prefix: { type: 'string', description: 'Начало имени объекта' }, type: { type: 'string', enum: ['table', 'view', 'procedure', 'function'] }, offset: { type: 'integer' } } },
  },
];
function dbRunTool(name, input) {
  input = input || {};
  if (!dbHasAny()) return 'Схема базы не загружена.';
  if (name === 'search_schema') {
    const r = dbSearch(input.query, { limit: clamp(+input.limit || 25, 1, 50) });
    if (!r.length) return `По запросу «${input.query}» ничего не найдено. Попробуйте другие слова (английские корни имён) или list_objects.`;
    return r.map(x => dbObjLine(x.o) + (x.cols.length ? ` [столбцы: ${x.cols.join(', ')}]` : '')).join('\n');
  }
  if (name === 'describe_tables') {
    const names = (Array.isArray(input.names) ? input.names : [input.names]).filter(Boolean).slice(0, 15);
    const out = [];
    let size = 0;
    for (const n of names) {
      const o = dbResolve(n);
      const t = o ? dbDescribe(o) : `${n}: не найдено в схеме (проверьте имя через search_schema)`;
      if (size + t.length > 45000) { out.push(`… остальные не поместились — запросите их отдельно: ${names.slice(names.indexOf(n)).join(', ')}`); break; }
      out.push(t); size += t.length;
    }
    return out.join('\n\n');
  }
  if (name === 'list_objects') {
    const T = { table: ['U'], view: ['V'], procedure: ['P'], function: ['FN', 'IF', 'TF'] }[input.type] || null;
    const sch = (input.schema || '').toLowerCase(), pre = (input.prefix || '').toLowerCase();
    const all = [];
    for (const m of dbState.dbs.values()) for (const o of m.objects) {
      if (T && !T.includes(o.t)) continue;
      if (sch && o.s.toLowerCase() !== sch) continue;
      if (pre && !o.n.toLowerCase().startsWith(pre)) continue;
      all.push(o);
    }
    const off = Math.max(0, +input.offset || 0);
    const page = all.slice(off, off + 200);
    if (!page.length) return 'Ничего не найдено.';
    return `Всего: ${all.length}${all.length > off + 200 ? `, показаны ${off + 1}–${off + page.length} (offset для следующих: ${off + 200})` : ''}\n` + page.map(o => `${dbs1(o)}${dbFullName(o)} (${DB_KIND[o.t]}${o.rows != null ? ', ~' + dbRowsStr(o.rows) + ' строк' : ''})`).join('\n');
  }
  return 'Неизвестный инструмент: ' + name;
}
function dbToolLabel(name, input, result) {
  input = input || {};
  if (name === 'search_schema') { const n = /ничего не найдено/.test(result) ? 0 : result.split('\n').length; return `Поиск в схеме: «${input.query}» — ${n ? 'найдено ' + n : 'ничего'}`; }
  if (name === 'describe_tables') return 'Смотрю структуру: ' + [].concat(input.names || []).slice(0, 6).join(', ') + ([].concat(input.names || []).length > 6 ? '…' : '');
  if (name === 'list_objects') return `Список объектов${input.schema ? ' схемы ' + input.schema : ''}${input.prefix ? ' на «' + input.prefix + '»' : ''}`;
  return name;
}

/* ---------- Фрагмент схемы для контекста ИИ ---------- */
function dbContextFor(code, question, { budget = 24000 } = {}) {
  if (!dbHasAny()) return '';
  const picked = [], seen = new Set();
  const add = o => { if (o && !seen.has(o)) { seen.add(o); picked.push(o); } };
  if (code) {
    const { m1 } = sqlMask(code);
    for (const r of dbRefs(m1, 0, m1.length)) add(r.obj);
    const execRe = new RegExp('\\bEXEC(?:UTE)?\\s+(?:@\\w+\\s*=\\s*)?(' + SQL_NAME + ')', 'gi');
    let m; while ((m = execRe.exec(m1))) add(dbResolve(m[1]));
  }
  const direct = picked.length;
  for (const o of picked.slice(0, direct)) for (const c of o.cols) if (c.fk && picked.length < direct + 15) add(dbResolve(c.fk.split('.').slice(0, 2).join('.')));
  const hits = question ? dbSearch(question, { limit: 12 }).filter(h => !seen.has(h.o)) : [];
  const head = `Схема базы данных пользователя (MS SQL Server) — ${dbSummary()}.`;
  const out = [head];
  let size = head.length;
  if (picked.length) {
    out.push('Объекты из текущего кода и связанные с ними:');
    for (const o of picked) { const t = dbDescribe(o, { maxCols: 80 }); if (size + t.length > budget) { out.push('… (остальные — через инструменты)'); break; } out.push(t); size += t.length; }
  }
  if (hits.length) {
    out.push('Возможно относящиеся к вопросу объекты (по совпадению слов):');
    for (const h of hits) { const t = dbObjLine(h.o) + (h.cols.length ? ` [столбцы: ${h.cols.join(', ')}]` : ''); if (size + t.length > budget) break; out.push(t); size += t.length; }
  }
  return out.join('\n');
}

/* ---------- Список всех таблиц для ИИ ----------
   Компактно, по схемам: имя, [V] у представлений, описание и заметка. ИИ получает его в каждом запросе
   (у Claude — из кэша), а столбцы нужных таблиц смотрит инструментами. */
function dbTableList({ budget = 240000 } = {}) {
  const m = dbActive();
  if (!m) return '';
  const objs = m.objects.filter(o => o.t === 'U' || o.t === 'V').sort((a, b) => a.s.localeCompare(b.s) || a.n.localeCompare(b.n));
  const head = `Схема базы данных «${m.name}» (MS SQL Server): таблиц ${m.stats.tables}, представлений ${m.stats.views}, процедур ${m.stats.procs}, функций ${m.stats.funcs}.` +
    (dbState.dbs.size > 1 ? ` Другие загруженные базы: ${[...dbState.dbs.keys()].filter(k => k !== m.name).join(', ')}.` : '') +
    `\nВсе таблицы и представления по схемам ([V] — представление; после «—» описание или заметка пользователя). Столбцы, ключи и связи смотри инструментом describe_tables, поиск по словам — search_schema.`;
  const desc = (o, max) => [o.d, o.note].filter(Boolean).join('; ').replace(/\s+/g, ' ').slice(0, max);
  const build = max => {
    let cur = null;
    const lines = [];
    for (const o of objs) {
      if (o.s !== cur) { cur = o.s; lines.push(`[${o.s}]`); }
      const d = max ? desc(o, max) : '';
      lines.push(o.n + (o.t === 'V' ? ' [V]' : '') + (d ? ' — ' + d : ''));
    }
    return lines.join('\n');
  };
  let body = build(200);
  if (body.length > budget) body = build(60);
  if (body.length > budget) body = build(0);
  if (body.length > budget) {
    const cut = body.lastIndexOf('\n', budget);
    const rest = body.slice(cut).split('\n').filter(l => l && !l.startsWith('[')).length;
    body = body.slice(0, cut) + `\n… и ещё ${rest} — ищи их инструментом search_schema`;
  }
  return head + '\n' + body;
}
