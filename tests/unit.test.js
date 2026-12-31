/* Модульные тесты логики CodePad (без браузера): node --test tests/ */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const C = load();
const enc = s => new TextEncoder().encode(s);
const dec = b => new TextDecoder().decode(b);
// значения из контекста vm — другого «мира» JS; сравниваем как обычные данные
const eq = (actual, expected) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected);

/* ---------- SQL ---------- */
test('SQL: форматирование SELECT', () => {
  const out = C.formatSQL('select a, b from dbo.t where x = 1 and y = 2', { keywordCase: 'upper', indent: '4', commas: 'trailing', logical: 'before' });
  assert.equal(out, 'SELECT\n    a,\n    b\nFROM\n    dbo.t\nWHERE\n    x = 1\n    AND y = 2');
});
test('SQL: процедура с BEGIN…END и GO', () => {
  const src = 'create procedure dbo.p @a int as begin set nocount on; select x from t where id = @a; end\nGO\nselect 1';
  const out = C.formatSQL(src, { keywordCase: 'upper', indent: '4', commas: 'trailing', logical: 'before' });
  assert.match(out, /^CREATE PROCEDURE dbo\.p\n {4}@a INT\nAS\nBEGIN\n {4}SET NOCOUNT ON;\n {4}SELECT/);
  assert.match(out, /\nEND\nGO\n/);
});
test('SQL: сжатие убирает комментарии', () => {
  assert.equal(C.sqlMinify('SELECT a -- комментарий\n,  b\nFROM t /* x */ WHERE 1=1'), 'SELECT a, b FROM t WHERE 1=1');
});
test('SQL: регистр ключевых слов не трогает имена', () => {
  assert.equal(C.sqlChangeCase('select Name from t where id in (select 1)', true), 'SELECT Name FROM t WHERE id IN (SELECT 1)');
});
test('SQL: копировать как строку VBA и обратно', () => {
  const vba = C.sqlToCode("SELECT *\nFROM t\nWHERE n = 'a'", 'vba');
  assert.match(vba, /sql = sql & "SELECT \*" & vbCrLf/);
  assert.equal(C.vbaToSql('sql = "SELECT * " & _\n      "FROM t "\nsql = sql & "WHERE a = 1"'), 'SELECT * FROM t WHERE a = 1');
});
test('SQL: анализ объектов, таблиц, CTE, временных таблиц', () => {
  const a = C.sqlAnalyze('CREATE PROCEDURE dbo.p AS BEGIN SELECT * FROM dbo.A a JOIN dbo.B b ON 1=1 END\nGO\nWITH c AS (SELECT 1 x) SELECT * FROM c; SELECT * FROM #t');
  eq(a.objects.map(o => o.kind + ':' + o.name), ['Процедура:dbo.p']);
  eq(a.tables.map(t => t.name), ['dbo.A', 'dbo.B']);
  eq(a.ctes.map(c => c.name), ['c']);
  eq(a.temps.map(t => [t.name, t.defined]), [['#t', false]]);
  assert.equal(a.batches.length, 2);
  assert.equal(a.problems.length, 0);
});
test('SQL: незакрытые скобки и BEGIN', () => {
  const msgs = C.sqlAnalyze('SELECT (1 FROM t; BEGIN SELECT 1').problems.map(p => p.message);
  eq(msgs, ['Скобка «(» не закрыта', 'BEGIN без END']);
});

/* ---------- JSON ---------- */
test('JSON: печать с отступом и в строку', () => {
  const r = C.parseJSON('{"a": [1, 2, {"b": null}], "c": "x"}');
  assert.equal(C.printJSON(r.ast, null), '{"a":[1,2,{"b":null}],"c":"x"}');
  assert.equal(C.printJSON(r.ast, '2'), '{\n  "a": [\n    1,\n    2,\n    {\n      "b": null\n    }\n  ],\n  "c": "x"\n}');
});
test('JSON: сортировка ключей', () => {
  assert.equal(C.printJSON(C.parseJSON('{"b":1,"a":{"d":1,"c":2}}').ast, '2', true), '{\n  "a": {\n    "c": 2,\n    "d": 1\n  },\n  "b": 1\n}');
});
test('JSON: понятные ошибки с позицией', () => {
  eq(C.parseJSON('{"a": 1,}').error, { message: 'Лишняя запятая перед «}»', offset: 7, length: 1 });
  assert.equal(C.parseJSON('{"a": 01}').error.message, 'Числа в JSON не могут начинаться с нуля');
  assert.ok(C.parseJSON('').empty);
});
test('JSON: исправление комментариев, кавычек, запятых', () => {
  const fixed = C.jsonRepair("{\n // c\n 'a': 1, b: [1,2,],\n}");
  eq(JSON.parse(fixed), { a: 1, b: [1, 2] });
});
test('JSON: путь по курсору и табличный вид', () => {
  const text = '{"list": [{"x": 1}, {"x": 2, "y": "q"}]}';
  const r = C.parseJSON(text);
  assert.equal(C.jsonPathString(C.jsonPathAt(r.ast, 15).segs), '$.list[0].x');
  const t = C.jsonTableData(C.jsonFindTable(r.ast), text);
  eq(t.cols, ['x', 'y']);
  assert.equal(t.total, 2);
  assert.equal(t.rows[1].y, 'q');
});

/* ---------- VBA ---------- */
test('VBA: процедуры, незакрытые блоки, Option Explicit', () => {
  const v = C.vbaAnalyze('Attribute VB_Name = "M"\nSub A()\nIf x Then\nEnd Sub\nFunction F() As Long\nEnd Function\n', 'bas');
  eq(v.procs.map(p => p.kind + ':' + p.name + ':' + p.line), ['Sub:A:1', 'Function:F:4']);
  assert.equal(v.moduleName, 'M');
  assert.equal(v.hasOptionExplicit, false);
  assert.ok(v.problems.some(p => p.message.includes('If') && p.severity === 'error'));
  assert.ok(v.problems.some(p => p.code === 'option-explicit'));
});
test('VBA: выравнивание отступов', () => {
  const out = C.vbaIndent('Sub A()\nDim i As Long\nFor i = 1 To 3\nIf i = 2 Then\nx = 1\nElse\nx = 2\nEnd If\nNext\nEnd Sub', 'bas', 4, false);
  assert.equal(out, 'Sub A()\n    Dim i As Long\n    For i = 1 To 3\n        If i = 2 Then\n            x = 1\n        Else\n            x = 2\n        End If\n    Next\nEnd Sub');
});
test('VBA: место для Option Explicit — после атрибутов', () => {
  eq({ ...C.vbaAddOptionExplicit('Attribute VB_Name = "M"\nSub A()\nEnd Sub') }, { line: 1, text: 'Option Explicit' });
});

/* ---------- Markdown ---------- */
test('Markdown: заголовки (вкл. Setext), без блоков кода', () => {
  const h = C.mdHeadings('# Заголовок\ntext\n## Раз два\n```\n# не заголовок\n```\nПод\n---\n');
  eq(h.map(x => [x.level, x.text, x.line, x.slug]), [[1, 'Заголовок', 1, 'заголовок'], [2, 'Раз два', 3, 'раз-два'], [2, 'Под', 7, 'под']]);
});
test('Markdown: выравнивание таблицы, оглавление', () => {
  eq([...C.mdFormatTable(['|a|bb|', '|-|-|', '|ccc|d|'])], ['| a   | bb  |', '| --- | --- |', '| ccc | d   |']);
  assert.equal(C.mdTocText('# A\n## B\n### C'), '<!-- TOC -->\n- [A](#a)\n  - [B](#b)\n    - [C](#c)\n<!-- /TOC -->');
});

/* ---------- Кодировки ---------- */
test('Кодировки: Windows-1251, BOM, UTF-16', () => {
  const b1251 = Uint8Array.from([0xCF, 0xF0, 0xE8, 0xE2, 0xE5, 0xF2, 0x0D, 0x0A]);
  assert.equal(C.detectEncoding(b1251, 'bas'), 'windows-1251');
  assert.equal(C.decodeBytes(b1251, 'windows-1251'), 'Привет\r\n');
  assert.equal(C.detectEncoding(enc('Привет'), 'sql'), 'utf-8');
  assert.equal(C.detectEncoding(Uint8Array.from([0xEF, 0xBB, 0xBF, 0x41]), 'txt'), 'utf-8-bom');
  assert.equal(C.detectEncoding(Uint8Array.from([0xFF, 0xFE, 0x41, 0]), 'txt'), 'utf-16le');
  eq([...C.encodeText('Привет', 'windows-1251').bytes], [207, 240, 232, 226, 229, 242]);
  eq([...C.encodeText('A', 'utf-8-bom').bytes], [239, 187, 191, 65]);
  eq([...C.unencodableChars('Привет €😀', 'windows-1251')], ['😀']);
  assert.equal(C.detectEol('a\r\nb'), 'CRLF');
  assert.equal(C.detectEol('a\nb'), 'LF');
});

test('Кодировки: DOS 866 отличается от Windows-1251', () => {
  const s = "' Процедура выгрузки данных в отчёт\r\n";
  assert.equal(C.detectEncoding(C.encodeText(s, 'cp866').bytes, 'bas'), 'cp866');
  assert.equal(C.detectEncoding(C.encodeText(s, 'windows-1251').bytes, 'bas'), 'windows-1251');
  assert.equal(C.detectEncoding(C.encodeText('«Ё» — № «да» «Ё» «Ё» «Ё»', 'windows-1251').bytes, 'bas') , 'windows-1251');
});
test('Кодировки: модули VBA сохраняются в Windows-1251', () => {
  assert.equal(C.encodingForSave('Привет', 'utf-8', 'bas', 'windows-1251'), 'windows-1251');
  assert.equal(C.encodingForSave('Привет', 'utf-16le', 'cls', 'windows-1251'), 'windows-1251');
  assert.equal(C.encodingForSave('Привет', 'utf-8', 'bas', 'utf-8'), 'utf-8', 'настройка важнее');
  assert.equal(C.encodingForSave('Өмүр', 'utf-8', 'bas', 'windows-1251'), 'utf-8', 'символы не теряются');
  assert.equal(C.encodingForSave('Привет', 'utf-8', 'sql', 'windows-1251'), 'utf-8');
});
test('VBA: буфер обмена для VBE при любой раскладке', () => {
  assert.equal(C.vbaKeyLayout({ code: 'KeyC', key: 'с' }), 'cyr');
  assert.equal(C.vbaKeyLayout({ code: 'KeyC', key: 'c' }), 'lat');
  assert.equal(C.vbaKeyLayout({ code: 'ControlLeft', key: 'Control' }), null);
  assert.equal(C.vbaClipText('Привет', 'cyr'), 'Привет');
  const s = 'MsgBox "Ёлка №5, Привет"';
  // что сделает Windows при английской раскладке: Юникод → 1252; VBE читает эти байты как 1251
  assert.equal(C.decodeBytes(Uint8Array.from(Buffer.from(C.vbaClipText(s, 'lat'), 'latin1')), 'windows-1251'), s);
  assert.equal(C.vbaCodeForVbe('Attribute VB_Name = "М1"\nOption Explicit\nSub A()\nAttribute A.VB_Description = "x"\nEnd Sub'), 'Option Explicit\r\nSub A()\r\nEnd Sub');
});

/* ---------- ZIP ---------- */
test('ZIP: упаковка и распаковка с кириллицей и пустой папкой', async () => {
  const html = '<h1>Привет</h1>'.repeat(50);
  const blob = await C.ZIP.pack([{ path: 'index.html', data: enc(html) }, { path: 'css/стиль.css', data: enc('body{}') }, { path: 'img/' }]);
  const out = await C.ZIP.unpack(new Uint8Array(await blob.arrayBuffer()));
  eq(out.map(e => [e.path, !!e.dir]), [['index.html', false], ['css/стиль.css', false], ['img', true]]);
  assert.equal(dec(out[0].data), html);
  assert.ok(blob.size < html.length, 'данные сжаты');
});
test('ZIP: общая корневая папка и CRC32', () => {
  const s = C.ZIP.stripCommonRoot([{ path: 'site/a.txt', data: new Uint8Array(1) }, { path: 'site/b/c.txt', data: new Uint8Array(1) }]);
  assert.equal(s.root, 'site');
  eq(s.entries.map(e => e.path), ['a.txt', 'b/c.txt']);
  assert.equal(C.ZIP.crc32(enc('123456789')).toString(16), 'cbf43926');
});

/* ---------- Веб ---------- */
test('HTML: структура и проверки', () => {
  const h = C.htmlAnalyze('<html><head><title>T</title></head><body><h1>A</h1><img src="x.png"><div id="a"></div><div id="a"></div></body></html>');
  assert.equal(h.title, 'T');
  eq(h.headings.map(x => x.text), ['A']);
  eq(h.resources.map(r => r.url), ['x.png']);
  const msgs = h.problems.map(p => p.message).join('\n');
  for (const s of ['alt', 'id="a"', 'DOCTYPE', 'lang', 'charset', 'viewport']) assert.ok(msgs.includes(s), s);
});
test('HTML: незакрытый тег', () => {
  const h = C.htmlAnalyze('<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="x"><title>x</title></head><body><section><div></section></body></html>');
  assert.ok(h.problems.some(p => /div/.test(p.message)), h.problems.map(p => p.message).join('; '));
});
test('CSS: правила, переменные, ресурсы, скобки, сжатие', () => {
  const c = C.cssAnalyze(':root{--x:1}\n.a{color:red}\n@media (max-width:600px){.b{x:1}}\n.c{background:url(img/a.png)}\n.d{');
  eq(c.rules.map(r => r.text + '@' + r.depth), [':root@0', '.a@0', '@media (max-width:600px)@0', '.b@1', '.c@0', '.d@0']);
  eq(c.vars.map(v => v.name), ['--x']);
  eq(c.resources.map(r => r.url), ['img/a.png']);
  eq(c.problems.map(p => p.message), ['Блок «{» не закрыт']);
  assert.equal(C.cssMinify('a {  color : red ; }\n/* c */\nb { x: 1; }'), 'a{color:red}b{x:1}');
});
test('JS: функции, классы, события; комментарии пропускаются', () => {
  const o = C.jsOutline('function a(){}\nclass B{}\nconst c = () => 1;\nel.addEventListener("click", f)\n// function no(){}');
  eq(o.map(x => x.kind + ':' + x.name), ['function:a', 'class:B', 'function:c', 'event:click']);
});
test('Пути: относительные ссылки страницы', () => {
  assert.equal(C.resolveUrl('pages/about.html', '../css/s.css?v=1#x'), 'css/s.css');
  assert.equal(C.resolveUrl('index.html', 'img/a%20b.png'), 'img/a b.png');
  assert.equal(C.isRelUrl('https://x'), false);
  assert.equal(C.isRelUrl('#top'), false);
  assert.equal(C.isRelUrl('data:x'), false);
  assert.equal(C.isRelUrl('img/a.png'), true);
});

/* ---------- Схема базы данных ---------- */
const DB_HEAD = 'db_name\tobj_type\tschema_name\tobject_name\tobject_description\trow_count\tcolumn_name\tcolumn_id\tdata_type\tmax_length\tprecision\tscale\tis_nullable\tis_identity\tpk_ordinal\tfk_ref\tis_output\tdescription';
const DB_ROWS = [
  ['Bank', 'U', 'dbo', 'Clients', 'Клиенты банка', '15000', 'Id', '1', 'int', '4', '10', '0', '0', '1', '1', 'NULL', 'NULL', 'NULL'],
  ['Bank', 'U', 'dbo', 'Clients', 'Клиенты банка', '15000', 'FullName', '2', 'nvarchar', '400', '0', '0', '0', '0', 'NULL', 'NULL', 'NULL', 'ФИО клиента'],
  ['Bank', 'U', 'dbo', 'Accounts', 'NULL', '1200000', 'Id', '1', 'int', '4', '10', '0', '0', '1', '1', 'NULL', 'NULL', 'NULL'],
  ['Bank', 'U', 'dbo', 'Accounts', 'NULL', '1200000', 'ClientId', '2', 'int', '4', '10', '0', '0', '0', 'NULL', 'dbo.Clients.Id', 'NULL', 'NULL'],
  ['Bank', 'U', 'dbo', 'Accounts', 'NULL', '1200000', 'Balance', '3', 'decimal', '9', '18', '2', '1', '0', 'NULL', 'NULL', 'NULL', 'Остаток'],
  ['Bank', 'P', 'dbo', 'usp_Report', 'NULL', 'NULL', '@From', '1', 'date', '3', '10', '0', 'NULL', 'NULL', 'NULL', 'NULL', '0', 'NULL'],
];
function dbLoadTest() {
  const built = C.dbBuild(C.dbParseText([DB_HEAD, ...DB_ROWS.map(r => r.join('\t'))].join('\r\n')));
  C.dbState.dbs.clear();
  C.dbState.dbs.set('Bank', C.dbIndex(built.get('Bank')));
  C.dbState.active = 'Bank';
}
test('Схема БД: разбор результата SSMS (табуляция, NULL, типы)', () => {
  dbLoadTest();
  const m = C.dbState.dbs.get('Bank');
  eq(m.stats, { tables: 2, views: 0, procs: 1, funcs: 0, cols: 5 });
  const acc = m.objects.find(o => o.n === 'Accounts');
  eq(acc.cols.map(c => [c.n, c.ty, !!c.nl, c.fk || null]), [['Id', 'int', false, null], ['ClientId', 'int', false, 'dbo.Clients.Id'], ['Balance', 'decimal(18,2)', true, null]]);
  assert.equal(m.objects.find(o => o.n === 'Clients').cols[1].ty, 'nvarchar(200)');
  assert.throws(() => C.dbParseText('a,b\n1,2'), /заголовками/);
});
test('Схема БД: поиск объектов по имени', () => {
  dbLoadTest();
  assert.equal(C.dbResolve('[dbo].[clients]').n, 'Clients');
  assert.equal(C.dbResolve('Accounts').n, 'Accounts');
  assert.equal(C.dbResolve('Bank.dbo.Accounts').n, 'Accounts');
  assert.equal(C.dbResolve('dbo.Nope'), null);
});
test('Схема БД: псевдонимы и проверка имён', () => {
  dbLoadTest();
  const sql = 'SELECT c.FullName, a.Balance, a.Missing\nFROM dbo.Clients c\nJOIN dbo.Accounts AS a ON a.ClientId = c.Id\n\nSELECT * FROM dbo.Nope n JOIN #t t ON 1=1';
  eq(C.dbLookupAlias(sql, sql.indexOf('a.Balance'), 'a').map(o => o.n), ['Accounts']);
  eq(C.dbCheck(sql, C.sqlAnalyze(sql)).map(p => p.message), ['«dbo.Nope» нет в схеме базы Bank — проверьте имя (или обновите схему)', 'Столбца «Missing» нет в таблице dbo.Accounts']);
});
test('Схема БД: инструменты для ИИ', () => {
  dbLoadTest();
  assert.match(C.dbRunTool('search_schema', { query: 'client balance' }), /dbo\.Accounts — таблица, ~1,2 млн строк \[столбцы: ClientId, Balance\]/);
  const d = C.dbRunTool('describe_tables', { names: ['dbo.Clients', 'usp_Report'] });
  assert.match(d, /Id int NOT NULL PK IDENTITY/);
  assert.match(d, /Ссылаются на неё: dbo\.Accounts\.ClientId/);
  assert.match(d, /Параметры: @From date/);
  assert.match(C.dbContextFor('SELECT * FROM dbo.Accounts a', ''), /dbo\.Accounts[\s\S]*dbo\.Clients/);
});

/* ---------- ИИ: лимиты, повторы, правки файлов ---------- */
test('ИИ: предел длины ответа из ошибки сервиса', () => {
  assert.equal(C.aiMaxTokensLimit('max_tokens: 128000 > 64000, which is the maximum allowed number of output tokens for claude-x'), 64000);
  assert.equal(C.aiMaxTokensLimit('max_tokens is too large: 128000. This model supports at most 16384 completion tokens'), 16384);
  assert.equal(C.aiMaxTokensLimit('prompt is too long: 5 tokens > 3 maximum'), 0);
  assert.equal(C.claudeMaxOut('claude-sonnet-5-5'), 128000);
  assert.equal(C.claudeMaxOut('claude-haiku-4-5'), 64000);
});
test('ИИ: какие ошибки повторять', () => {
  const e = (status, msg = '', extra = {}) => Object.assign({ status, msg, code: '', retryAfter: 0 }, extra);
  assert.equal(C.aiRetryWait(e(429), 0), 5);
  assert.equal(C.aiRetryWait(e(429, '', { retryAfter: 7 }), 0), 7);
  assert.equal(C.aiRetryWait(e(529), 3), 60);
  assert.equal(C.aiRetryWait(e(529), 4), 0);
  assert.equal(C.aiRetryWait(e(429, 'You have reached your API usage limits', { code: 'enforced_spend_limit_reached' }), 0), 0);
  assert.equal(C.aiRetryWait(e(429, 'Quota exceeded for metric generate_content_free_tier_requests, limit: PerDay'), 0), 0);
  assert.equal(C.aiRetryWait(e(400), 0), 0);
  assert.equal(C.aiRetryWait(e(429, '', { retryAfter: 600 }), 0), 0);
  assert.ok(C.aiIsContextTooLong(e(400, 'prompt is too long: 1200000 tokens > 1000000 maximum')));
});
test('ИИ: правки файлов — точечная замена, уникальность, новый файл', async () => {
  C.testFiles.set('a.sql', 'SELECT *\r\nFROM t\r\n-- FROM\r\n');
  C.state.project = {};
  C.ai.staged = new Map(); C.ai.stagedTo = [];
  const run = (n, i) => C.editRunTool(n, i);
  assert.match(await run('edit_file', { path: 'a.sql', old_text: 'SELECT *', new_text: 'SELECT id' }), /^Готово.*строка 1/);
  assert.match(await run('edit_file', { path: 'a.sql', old_text: 'FROM', new_text: 'from' }), /встречается.*2 раз/);
  assert.match(await run('edit_file', { path: 'a.sql', old_text: 'FROM t   ', new_text: 'FROM x' }), /^Готово/);   // пробелы в конце строки не мешают
  assert.equal(C.aiStagedText('a.sql'), 'SELECT id\nFROM x\n-- FROM\n');
  assert.match(await run('edit_file', { path: 'нет.sql', old_text: 'a', new_text: 'b' }), /не найден/);
  assert.match(await run('write_file', { path: './b/new.sql', content: 'SELECT 1\n' }), /^Готово: новый файл b\/new\.sql/);
  assert.match(await run('write_file', { path: '../x.sql', content: '' }), /Укажите путь/);
  eq(C.ai.stagedTo.map(e => [e.path, e.isNew, e.add, e.del]), [['a.sql', false, 2, 2], ['b/new.sql', true, 1, 0]]);
  C.state.project = null; C.ai.staged = null; C.ai.stagedTo = null;
});

/** Копия без чужих прототипов: модули живут в отдельном контексте */
const same = x => JSON.parse(JSON.stringify(x));
test('CSV: разделитель, кавычки, типы столбцов, перевод в SQL, JSON и Markdown', () => {
  assert.equal(C.tableDelim('a;b;c\n1,5;2;3\n4;5;6'), ';');
  assert.equal(C.tableDelim('a\tb\n1\t2'), '\t');
  const rows = C.tableParse('Имя;Сумма;ИНН\n"Азат; ""А""";10,5;0123\n"две\nстроки";2;0456\n', ';');
  assert.deepEqual(same(rows.map(r => r.line)), [1, 2, 3]);
  assert.equal(rows[1].cells[0], 'Азат; "А"');
  const cols = C.tableHead(rows[0].cells, 3), body = rows.slice(1).map(r => r.cells);
  assert.deepEqual(same(C.tableNumCols(cols, body)), [false, true, false], 'код с нулём впереди — не число');
  assert.deepEqual(same(C.tableHead(['a', 'A', ''], 3)), ['a', 'A 2', 'Столбец 3']);
  assert.equal(C.tableNum('1 234,56'), 1234.56);
  assert.match(C.tableToSql(cols, [["О'к", '10,5', '0123']], 'T'), /N?'О''к', 10\.5, N?'0123'/);
  assert.equal(JSON.parse(C.tableToJson(cols, body))[0]['Сумма'], 10.5);
  assert.deepEqual(same(C.tableParse(C.tableToCsv(cols, body), ';').map(r => r.cells)), [same(cols), ...same(body)]);
});

test('SQL: запятая не уходит в комментарий, многострочные строки не меняются, сжатие', () => {
  const f = C.formatSQL('create table t(\n id int -- ключ\n ,n int -- имя\n)');
  assert.match(f, /INT, -- ключ/);
  const s = "'a\n  b,\n\n\n\nc'", src = `begin\n select ${s} x\nend`;
  assert.ok(C.formatSQL(src).includes(s)); assert.ok(C.formatSQL(C.formatSQL(src)).includes(s));
  assert.equal(C.sqlMinify("select 'a  \n   b' ,  1\nGO\nselect 2"), "select 'a  \n   b', 1\nGO\nselect 2");
});

test('JSON, CSS, Markdown: значения и селекторы не портятся', () => {
  assert.equal(C.jsonRepair('{"a":"x,}",}'), '{"a":"x,}"}');
  assert.equal(C.cssMinify('.a :hover{color : red}'), '.a :hover{color:red}');
  assert.equal(C.mdParseTsv('\tif (a) {\n\t}'), null);
  assert.equal(same(C.mdParseTsv('a\tb\n1\t2')).length, 2);
});
