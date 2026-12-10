/* ============================================================
   Типы файлов, языки Monaco, темы оформления, словари и сниппеты SQL/VBA
   ============================================================ */
const TYPES = {
  sql: { id: 'sql', label: 'SQL', badge: 'SQL', monaco: 'sql', color: '--c-sql', tools: 'Инструменты SQL' },
  md: { id: 'md', label: 'Markdown', badge: 'MD', monaco: 'markdown', color: '--c-md', tools: 'Инструменты Markdown' },
  json: { id: 'json', label: 'JSON', badge: '{ }', monaco: 'json', color: '--c-json', tools: 'Инструменты JSON' },
  vba: { id: 'vba', label: 'VBA', badge: 'VB', monaco: 'vba', color: '--c-vba', tools: 'Инструменты VBA' },
  html: { id: 'html', label: 'HTML', badge: 'HTML', monaco: 'html', color: '--c-html', tools: 'Инструменты HTML' },
  css: { id: 'css', label: 'CSS', badge: 'CSS', monaco: 'css', color: '--c-css', tools: 'Инструменты CSS' },
  js: { id: 'js', label: 'JavaScript', badge: 'JS', monaco: 'javascript', color: '--c-js', tools: 'Инструменты JavaScript' },
  text: { id: 'text', label: 'Текст', badge: 'TXT', monaco: 'plaintext', color: '--c-txt', tools: 'Текст' },
};
const EXT_TYPE = {
  sql: 'sql', md: 'md', markdown: 'md', mdown: 'md', mkd: 'md',
  json: 'json', jsonc: 'json', geojson: 'json', webmanifest: 'json', har: 'json',
  bas: 'vba', cls: 'vba', frm: 'vba', vba: 'vba', vbs: 'vba', dcm: 'vba',
  html: 'html', htm: 'html', xhtml: 'html',
  css: 'css',
  js: 'js', mjs: 'js', cjs: 'js',
};
const EXT_MONACO = {
  ts: 'typescript', mts: 'typescript', jsx: 'javascript', tsx: 'typescript', scss: 'scss', less: 'less',
  xml: 'xml', xsd: 'xml', xsl: 'xml', config: 'xml', svg: 'xml', py: 'python', ps1: 'powershell', psm1: 'powershell',
  sh: 'shell', bash: 'shell', bat: 'bat', cmd: 'bat', yml: 'yaml', yaml: 'yaml', ini: 'ini', cfg: 'ini', cs: 'csharp',
  java: 'java', pas: 'pascal', dpr: 'pascal', go: 'go', php: 'php', rb: 'ruby', r: 'r', csv: 'plaintext', tsv: 'plaintext',
  txt: 'plaintext', log: 'plaintext', env: 'ini', gitignore: 'plaintext',
};
const MONACO_LABEL = {
  javascript: 'JavaScript', typescript: 'TypeScript', html: 'HTML', css: 'CSS', scss: 'SCSS', less: 'LESS', xml: 'XML', python: 'Python',
  powershell: 'PowerShell', shell: 'Shell', bat: 'Batch', yaml: 'YAML', ini: 'INI', csharp: 'C#', java: 'Java',
  pascal: 'Pascal', go: 'Go', php: 'PHP', ruby: 'Ruby', r: 'R', plaintext: 'Текст',
};
const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif']);
const BINARY_EXT = new Set(['xlsx', 'xlsm', 'xlsb', 'xlam', 'xls', 'docx', 'doc', 'pptx', 'pdf', 'zip', '7z', 'rar', 'gz', 'exe', 'dll',
  'frx', 'mdb', 'accdb', 'bak', 'mdf', 'ldf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif', 'mp3', 'mp4', 'webm', 'wav', 'ogg',
  'woff', 'woff2', 'ttf', 'otf', 'eot']);

function typeFor(name) { return EXT_TYPE[extOf(name)] || 'text'; }
function monacoLangFor(name) {
  const e = extOf(name), t = EXT_TYPE[e];
  if (t) return TYPES[t].monaco;
  return EXT_MONACO[e] || 'plaintext';
}
function langToType(lang) { return { sql: 'sql', markdown: 'md', json: 'json', vba: 'vba', html: 'html', css: 'css', javascript: 'js' }[lang] || 'text'; }
function badgeFor(name) {
  const t = typeFor(name);
  if (t !== 'text') return TYPES[t].badge;
  const e = extOf(name);
  if (IMAGE_EXT.has(e) || e === 'svg') return 'IMG';
  return (e || 'txt').slice(0, 4).toUpperCase();
}
function colorVarFor(name) { return TYPES[typeFor(name)].color; }
function fileDefaults(type) {
  if (type === 'vba') return { encoding: settings.vbaEncoding || 'windows-1251', eol: 'CRLF' };
  if (type === 'sql') return { encoding: 'utf-8', eol: 'CRLF' };
  return { encoding: 'utf-8', eol: settings.defaultEol || 'LF' };
}
/** Язык для подсветки блока кода (Markdown, ответы ИИ) */
function fenceLang(type, lang) {
  return { sql: 'sql', md: 'markdown', json: 'json', vba: 'vba', html: 'html', css: 'css', js: 'javascript' }[type] || (lang && lang !== 'plaintext' ? lang : '');
}

/* ---------- Словари T-SQL ---------- */
const SQL_KEYWORDS = ('ADD ALL ALTER AND ANY APPLY AS ASC AUTHORIZATION BACKUP BEGIN BETWEEN BREAK BY CASCADE CASE CATCH CHECK CHECKPOINT CLOSE ' +
  'CLUSTERED COLLATE COLUMN COMMIT CONSTRAINT CONTINUE CROSS CURRENT CURSOR DATABASE DEALLOCATE DECLARE DEFAULT DELETE DENY DESC DISTINCT ' +
  'DROP ELSE END ESCAPE EXCEPT EXEC EXECUTE EXISTS FETCH FIRST FOLLOWING FOR FOREIGN FROM FULL FUNCTION GO GOTO GRANT GROUP HAVING HOLDLOCK ' +
  'IDENTITY IF IN INDEX INNER INSERT INTERSECT INTO IS ISOLATION JOIN KEY LEFT LEVEL LIKE MATCHED MAXDOP MERGE NEXT NOCOUNT NOLOCK NONCLUSTERED ' +
  'NOT NOWAIT NULL OF OFF OFFSET ON ONLY OPEN OPTION OR ORDER OUTER OUTPUT OVER PARTITION PERCENT PIVOT PRECEDING PRIMARY PRINT PROC PROCEDURE ' +
  'RAISERROR RANGE READ RECOMPILE REFERENCES RETURN RETURNS REVOKE RIGHT ROLLBACK ROW ROWS SCHEMA SELECT SET SOURCE TABLE TARGET THEN THROW ' +
  'TIES TOP TRAN TRANSACTION TRIGGER TRUNCATE TRY UNBOUNDED UNCOMMITTED UNION UNIQUE UNPIVOT UPDATE USE USING VALUES VIEW WAITFOR WHEN WHERE ' +
  'WHILE WITH XACT_ABORT ANSI_NULLS QUOTED_IDENTIFIER CONCAT_NULL_YIELDS_NULL READUNCOMMITTED ROWLOCK UPDLOCK TABLOCK READPAST LOOP HASH ' +
  'STATISTICS SYNONYM TYPE ENABLE DISABLE OUT READONLY DATEFIRST LANGUAGE CREATE AFTER INSTEAD LOCAL GLOBAL FAST_FORWARD READ_ONLY FORWARD_ONLY ' +
  'STATIC DYNAMIC KEYSET SCROLL INCLUDE ROLLUP CUBE GROUPING SETS LAST PRIOR ABSOLUTE RELATIVE OPTIMIZE UNKNOWN FORCE FAST EXPAND VIEWS ' +
  'SCHEMABINDING ENCRYPTION CALLER OWNER REPLICATION RAW AUTO PATH ROOT ELEMENTS JSON XML NOEXPAND IGNORE_DUP_KEY CHECKIDENT RESEED DELAY TIME ' +
  'TO TRY_PARSE PARSE DISTRIBUTED ROWCOUNT ANSI_WARNINGS ARITHABORT IDENTITY_INSERT XACT_STATE COLLATE PERSISTED').split(' ');
const SQL_TYPES = ('BIGINT INT SMALLINT TINYINT BIT DECIMAL NUMERIC MONEY SMALLMONEY FLOAT REAL DATE DATETIME DATETIME2 SMALLDATETIME ' +
  'DATETIMEOFFSET TIME CHAR VARCHAR NCHAR NVARCHAR TEXT NTEXT BINARY VARBINARY UNIQUEIDENTIFIER XML SQL_VARIANT IMAGE ROWVERSION MAX').split(' ');
const SQL_FUNCS = [
  ['COUNT', 'COUNT(выражение | *)', 'Количество строк'], ['SUM', 'SUM(выражение)', 'Сумма'], ['AVG', 'AVG(выражение)', 'Среднее'],
  ['MIN', 'MIN(выражение)', 'Минимум'], ['MAX', 'MAX(выражение)', 'Максимум'],
  ['ROW_NUMBER', 'ROW_NUMBER() OVER (PARTITION BY … ORDER BY …)', 'Номер строки в окне'],
  ['RANK', 'RANK() OVER (…)', 'Ранг с пропусками'], ['DENSE_RANK', 'DENSE_RANK() OVER (…)', 'Ранг без пропусков'],
  ['NTILE', 'NTILE(n) OVER (…)', 'Деление на n групп'], ['LAG', 'LAG(выражение, смещение, поумолчанию) OVER (…)', 'Значение из предыдущей строки'],
  ['LEAD', 'LEAD(выражение, смещение, поумолчанию) OVER (…)', 'Значение из следующей строки'],
  ['FIRST_VALUE', 'FIRST_VALUE(выражение) OVER (…)', 'Первое значение в окне'], ['LAST_VALUE', 'LAST_VALUE(выражение) OVER (…)', 'Последнее значение в окне'],
  ['ISNULL', 'ISNULL(выражение, замена)', 'Замена NULL'], ['COALESCE', 'COALESCE(a, b, …)', 'Первое не-NULL значение'],
  ['NULLIF', 'NULLIF(a, b)', 'NULL, если a = b'], ['IIF', 'IIF(условие, если_да, если_нет)', 'Условное значение'],
  ['CAST', 'CAST(выражение AS тип)', 'Приведение типа'], ['CONVERT', 'CONVERT(тип, выражение, стиль)', 'Приведение типа со стилем'],
  ['TRY_CAST', 'TRY_CAST(выражение AS тип)', 'Приведение типа без ошибки'], ['TRY_CONVERT', 'TRY_CONVERT(тип, выражение, стиль)', 'Приведение без ошибки'],
  ['FORMAT', 'FORMAT(значение, формат, культура)', 'Форматирование в строку'], ['GETDATE', 'GETDATE()', 'Текущие дата и время'],
  ['SYSDATETIME', 'SYSDATETIME()', 'Текущие дата и время (datetime2)'], ['GETUTCDATE', 'GETUTCDATE()', 'Текущее время UTC'],
  ['DATEADD', 'DATEADD(часть, число, дата)', 'Прибавить к дате'], ['DATEDIFF', 'DATEDIFF(часть, начало, конец)', 'Разница между датами'],
  ['DATEPART', 'DATEPART(часть, дата)', 'Часть даты числом'], ['DATENAME', 'DATENAME(часть, дата)', 'Часть даты строкой'],
  ['DATEFROMPARTS', 'DATEFROMPARTS(год, месяц, день)', 'Собрать дату'], ['EOMONTH', 'EOMONTH(дата, смещение_мес)', 'Последний день месяца'],
  ['YEAR', 'YEAR(дата)', 'Год'], ['MONTH', 'MONTH(дата)', 'Месяц'], ['DAY', 'DAY(дата)', 'День'],
  ['LEN', 'LEN(строка)', 'Длина строки без хвостовых пробелов'], ['DATALENGTH', 'DATALENGTH(выражение)', 'Размер в байтах'],
  ['LEFT', 'LEFT(строка, n)', 'Первые n символов'], ['RIGHT', 'RIGHT(строка, n)', 'Последние n символов'],
  ['SUBSTRING', 'SUBSTRING(строка, начало, длина)', 'Подстрока'], ['CHARINDEX', 'CHARINDEX(что, где, начало)', 'Позиция подстроки'],
  ['PATINDEX', 'PATINDEX(\'%шаблон%\', строка)', 'Позиция по шаблону'], ['REPLACE', 'REPLACE(строка, что, на_что)', 'Замена подстроки'],
  ['STUFF', 'STUFF(строка, начало, длина, вставка)', 'Вставка с удалением'], ['LTRIM', 'LTRIM(строка)', 'Обрезать слева'],
  ['RTRIM', 'RTRIM(строка)', 'Обрезать справа'], ['TRIM', 'TRIM(строка)', 'Обрезать с обеих сторон'], ['UPPER', 'UPPER(строка)', 'В верхний регистр'],
  ['LOWER', 'LOWER(строка)', 'В нижний регистр'], ['CONCAT', 'CONCAT(a, b, …)', 'Склеить строки'], ['CONCAT_WS', 'CONCAT_WS(разделитель, a, b, …)', 'Склеить через разделитель'],
  ['STRING_AGG', 'STRING_AGG(выражение, разделитель)', 'Склеить значения группы'], ['STRING_SPLIT', 'STRING_SPLIT(строка, разделитель)', 'Разбить строку на строки таблицы'],
  ['REPLICATE', 'REPLICATE(строка, n)', 'Повторить строку'], ['REVERSE', 'REVERSE(строка)', 'Развернуть строку'],
  ['ROUND', 'ROUND(число, точность)', 'Округление'], ['ABS', 'ABS(число)', 'Модуль'], ['CEILING', 'CEILING(число)', 'Округление вверх'],
  ['FLOOR', 'FLOOR(число)', 'Округление вниз'], ['POWER', 'POWER(число, степень)', 'Степень'], ['SQRT', 'SQRT(число)', 'Квадратный корень'],
  ['NEWID', 'NEWID()', 'Новый GUID'], ['OBJECT_ID', 'OBJECT_ID(\'схема.имя\')', 'ID объекта'], ['OBJECT_NAME', 'OBJECT_NAME(object_id)', 'Имя объекта'],
  ['SCOPE_IDENTITY', 'SCOPE_IDENTITY()', 'Последний IDENTITY в области'], ['ERROR_MESSAGE', 'ERROR_MESSAGE()', 'Текст ошибки в CATCH'],
  ['ERROR_NUMBER', 'ERROR_NUMBER()', 'Номер ошибки'], ['ERROR_LINE', 'ERROR_LINE()', 'Строка ошибки'], ['ERROR_PROCEDURE', 'ERROR_PROCEDURE()', 'Процедура с ошибкой'],
  ['JSON_VALUE', 'JSON_VALUE(json, \'$.путь\')', 'Скалярное значение из JSON'], ['JSON_QUERY', 'JSON_QUERY(json, \'$.путь\')', 'Объект/массив из JSON'],
  ['OPENJSON', 'OPENJSON(json, \'$.путь\') WITH (…)', 'JSON в строки таблицы'], ['ISJSON', 'ISJSON(строка)', 'Проверка JSON'],
  ['ISNUMERIC', 'ISNUMERIC(выражение)', 'Проверка на число'], ['CHOOSE', 'CHOOSE(индекс, a, b, …)', 'Выбор по индексу'],
];
const SQL_CASE_WORDS = new Set([...SQL_KEYWORDS, ...SQL_TYPES, ...SQL_FUNCS.map(f => f[0])]);

const SQL_SNIPPETS = [
  { name: 'SELECT TOP', prefix: 'sel', body: 'SELECT TOP (${1:100}) *\nFROM ${2:dbo.Table} WITH (NOLOCK)\nWHERE ${3:1 = 1};' },
  { name: 'CTE (WITH … AS)', prefix: 'cte', body: ';WITH ${1:cte} AS (\n    SELECT ${2:*}\n    FROM ${3:dbo.Table}\n)\nSELECT *\nFROM ${1:cte};' },
  { name: 'Временная таблица #tmp', prefix: 'tmp', body: 'DROP TABLE IF EXISTS #${1:tmp};\nCREATE TABLE #${1:tmp} (\n    ${2:Id} INT NOT NULL,\n    ${3:Name} NVARCHAR(200) NULL\n);\n$0' },
  { name: 'Временная таблица (до SQL 2016)', prefix: 'tmpold', body: 'IF OBJECT_ID(\'tempdb..#${1:tmp}\') IS NOT NULL DROP TABLE #${1:tmp};\n$0' },
  { name: 'SELECT … INTO #tmp', prefix: 'into', body: 'DROP TABLE IF EXISTS #${1:tmp};\nSELECT ${2:*}\nINTO #${1:tmp}\nFROM ${3:dbo.Table}\nWHERE ${4:1 = 1};' },
  { name: 'Нумерация ROW_NUMBER()', prefix: 'rn', body: 'ROW_NUMBER() OVER (PARTITION BY ${1:col} ORDER BY ${2:dt} DESC) AS rn' },
  { name: 'Последняя запись по группе', prefix: 'last', body: ';WITH x AS (\n    SELECT *,\n        ROW_NUMBER() OVER (PARTITION BY ${1:ClientId} ORDER BY ${2:DateCreate} DESC) AS rn\n    FROM ${3:dbo.Table}\n)\nSELECT *\nFROM x\nWHERE rn = 1;' },
  { name: 'TRY / CATCH с транзакцией', prefix: 'try', body: 'BEGIN TRY\n    BEGIN TRANSACTION;\n\n    $0\n\n    COMMIT TRANSACTION;\nEND TRY\nBEGIN CATCH\n    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;\n    THROW;\nEND CATCH;' },
  { name: 'CREATE OR ALTER PROCEDURE', prefix: 'proc', body: 'CREATE OR ALTER PROCEDURE ${1:dbo.usp_Name}\n    @${2:DateFrom} DATE,\n    @${3:DateTo} DATE\nAS\nBEGIN\n    SET NOCOUNT ON;\n\n    $0\nEND\nGO' },
  { name: 'MERGE (upsert)', prefix: 'merge', body: 'MERGE ${1:dbo.Target} AS t\nUSING ${2:#Source} AS s\n    ON t.${3:Id} = s.${3:Id}\nWHEN MATCHED THEN\n    UPDATE SET t.${4:Name} = s.${4:Name}\nWHEN NOT MATCHED BY TARGET THEN\n    INSERT (${3:Id}, ${4:Name}) VALUES (s.${3:Id}, s.${4:Name});' },
  { name: 'UPDATE с JOIN', prefix: 'updj', body: 'UPDATE t\nSET t.${1:Col} = s.${1:Col}\nFROM ${2:dbo.Target} AS t\nJOIN ${3:dbo.Source} AS s ON s.${4:Id} = t.${4:Id}\nWHERE ${5:1 = 1};' },
  { name: 'Дубликаты (GROUP BY … HAVING)', prefix: 'dup', body: 'SELECT ${1:Col}, COUNT(*) AS cnt\nFROM ${2:dbo.Table}\nGROUP BY ${1:Col}\nHAVING COUNT(*) > 1\nORDER BY cnt DESC;' },
  { name: 'Найти колонку во всех таблицах', prefix: 'findcol', body: 'SELECT c.TABLE_SCHEMA, c.TABLE_NAME, c.COLUMN_NAME, c.DATA_TYPE\nFROM INFORMATION_SCHEMA.COLUMNS AS c\nWHERE c.COLUMN_NAME LIKE N\'%${1:name}%\'\nORDER BY c.TABLE_NAME, c.COLUMN_NAME;' },
  { name: 'Найти текст в процедурах/вью', prefix: 'findtxt', body: 'SELECT OBJECT_SCHEMA_NAME(m.object_id) AS [schema], OBJECT_NAME(m.object_id) AS [name], o.type_desc\nFROM sys.sql_modules AS m\nJOIN sys.objects AS o ON o.object_id = m.object_id\nWHERE m.definition LIKE N\'%${1:текст}%\'\nORDER BY [name];' },
  { name: 'Период: начало и конец месяца', prefix: 'month', body: 'DECLARE @DateFrom DATE = DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1);\nDECLARE @DateTo   DATE = EOMONTH(@DateFrom);' },
  { name: 'Пагинация OFFSET / FETCH', prefix: 'page', body: 'ORDER BY ${1:Id}\nOFFSET ${2:0} ROWS FETCH NEXT ${3:50} ROWS ONLY;' },
];

/* ---------- Словари VBA ---------- */
const VBA_KEYWORDS = ('AddressOf Alias And As Base Binary ByRef ByVal Call Case Compare Const Declare Dim Do Each Else ElseIf End Enum Eqv Erase ' +
  'Error Event Exit Explicit For Friend Function Get Global GoSub GoTo If Imp Implements In Is Let Lib Like Loop Me Mod Module New Next Not On ' +
  'Option Optional Or ParamArray Preserve Private Property PtrSafe Public RaiseEvent ReDim Resume Return Select Set Static Step Stop Sub Then To ' +
  'Type TypeOf Until Wend While With WithEvents Xor Open Close Output Append Access Lock Write Input Print Line').split(' ');
const VBA_TYPES = ('Boolean Byte Currency Date Decimal Double Integer Long LongLong LongPtr Object Single String Variant Any Collection Range ' +
  'Worksheet Workbook Dictionary Recordset Connection').split(' ');
const VBA_BUILTINS = ('MsgBox InputBox Len Left Right Mid InStr InStrRev Replace Split Join Trim LTrim RTrim UCase LCase Format CStr CInt CLng ' +
  'CLngLng CDbl CDate CBool CCur CVar CSng CByte IsEmpty IsNull IsNumeric IsDate IsArray IsObject IsMissing IsError Now Time Year Month Day ' +
  'Hour Minute Second Weekday DateAdd DateDiff DateSerial DateValue TimeSerial UBound LBound Array Asc AscW Chr ChrW Val Abs Int Fix Round Sqr Rnd ' +
  'Randomize Dir Environ CreateObject GetObject TypeName VarType DoEvents Debug Application ActiveWorkbook ActiveSheet ActiveCell ThisWorkbook ' +
  'Selection Cells Rows Columns Sheets Worksheets Workbooks WorksheetFunction Err StrConv Space Hex Oct Timer Shell Kill FileCopy MkDir RmDir ' +
  'FileLen FreeFile Filter StrComp StrReverse WeekdayName MonthName FormatNumber FormatDateTime IIf Choose Switch Evaluate').split(' ');
const VBA_CONSTANTS = ('True False Nothing Null Empty vbCrLf vbLf vbCr vbNewLine vbTab vbNullString vbNullChar vbOKOnly vbOKCancel vbYesNo ' +
  'vbYesNoCancel vbYes vbNo vbCancel vbOK vbCritical vbExclamation vbInformation vbQuestion vbTextCompare vbBinaryCompare vbString vbInteger ' +
  'vbLong vbDouble vbDate vbBoolean vbArray xlUp xlDown xlToLeft xlToRight xlValues xlFormulas xlCalculationManual xlCalculationAutomatic ' +
  'xlPasteValues xlPasteFormats xlNone xlWhole xlPart xlByRows xlByColumns xlPrevious xlNext xlCellTypeVisible xlCellTypeLastCell').split(' ');

const VBA_SNIPPETS = [
  { name: 'Процедура с обработчиком ошибок', prefix: 'subh', body: 'Public Sub ${1:ИмяПроцедуры}()\n    On Error GoTo ErrHandler\n\n    $0\n\nExitHere:\n    Exit Sub\nErrHandler:\n    MsgBox "Ошибка " & Err.Number & ": " & Err.Description, vbCritical, "${1:ИмяПроцедуры}"\n    Resume ExitHere\nEnd Sub' },
  { name: 'Функция', prefix: 'func', body: 'Public Function ${1:ИмяФункции}(ByVal ${2:value} As ${3:Variant}) As ${4:Variant}\n    $0\n    ${1:ИмяФункции} = ${2:value}\nEnd Function' },
  { name: 'If … Then … Else', prefix: 'if', body: 'If ${1:условие} Then\n    $0\nElse\n\nEnd If' },
  { name: 'For i = 1 To n', prefix: 'for', body: 'Dim ${1:i} As Long\nFor ${1:i} = ${2:1} To ${3:n}\n    $0\nNext ${1:i}' },
  { name: 'For Each … In диапазон', prefix: 'foreach', body: 'Dim ${1:cell} As Range\nFor Each ${1:cell} In ${2:ws.Range("A1:A10")}\n    $0\nNext ${1:cell}' },
  { name: 'Do While … Loop', prefix: 'do', body: 'Do While ${1:условие}\n    $0\nLoop' },
  { name: 'With … End With', prefix: 'with', body: 'With ${1:ws}\n    $0\nEnd With' },
  { name: 'Select Case', prefix: 'select', body: 'Select Case ${1:значение}\n    Case ${2:1}\n        $0\n    Case Else\n\nEnd Select' },
  { name: 'Последняя строка на листе', prefix: 'lastrow', body: 'Dim lastRow As Long\nlastRow = ${1:ws}.Cells(${1:ws}.Rows.Count, "${2:A}").End(xlUp).Row' },
  { name: 'Ускорение макроса (вкл/выкл обновления)', prefix: 'fast', body: 'Application.ScreenUpdating = False\nApplication.Calculation = xlCalculationManual\nApplication.EnableEvents = False\n\n$0\n\nApplication.EnableEvents = True\nApplication.Calculation = xlCalculationAutomatic\nApplication.ScreenUpdating = True' },
  { name: 'Массив из диапазона', prefix: 'arr', body: 'Dim data As Variant, r As Long\ndata = ${1:ws.Range("A1").CurrentRegion}.Value\nFor r = LBound(data, 1) To UBound(data, 1)\n    $0\nNext r' },
  { name: 'Словарь (Scripting.Dictionary)', prefix: 'dict', body: 'Dim ${1:dict} As Object\nSet ${1:dict} = CreateObject("Scripting.Dictionary")\n${1:dict}.CompareMode = vbTextCompare\nIf Not ${1:dict}.Exists(${2:key}) Then ${1:dict}.Add ${2:key}, ${3:value}' },
  { name: 'Запрос к SQL Server (ADODB)', prefix: 'adodb', body: 'Dim cn As Object, rs As Object, i As Long\nSet cn = CreateObject("ADODB.Connection")\ncn.Open "Provider=MSOLEDBSQL;Data Source=${1:SERVER};Initial Catalog=${2:DB};Integrated Security=SSPI;"\nSet rs = CreateObject("ADODB.Recordset")\nrs.Open ${3:sql}, cn, 0, 1\n\nWith ${4:Sheet1}\n    For i = 0 To rs.Fields.Count - 1\n        .Cells(1, i + 1).Value = rs.Fields(i).Name\n    Next i\n    .Range("A2").CopyFromRecordset rs\nEnd With\n\nrs.Close: cn.Close\nSet rs = Nothing: Set cn = Nothing' },
  { name: 'Option Explicit', prefix: 'opt', body: 'Option Explicit\n' },
];

/* ---------- Регистрация языка VBA и тем ---------- */
function registerLanguages() {
  monaco.languages.register({ id: 'vba', extensions: ['.bas', '.cls', '.frm', '.vba', '.vbs'], aliases: ['VBA', 'vba'] });
  monaco.languages.setMonarchTokensProvider('vba', {
    ignoreCase: true,
    keywords: VBA_KEYWORDS, types: VBA_TYPES, builtins: VBA_BUILTINS, constants: VBA_CONSTANTS,
    tokenizer: {
      root: [
        [/Attribute\s+[\w.]*VB_\w+.*$/, 'meta'],
        [/VERSION\s+[\d.]+(\s+CLASS)?\s*$/, 'meta'],
        [/'.*$/, 'comment'],
        [/\bRem\b.*$/, 'comment'],
        [/"/, 'string', '@string'],
        [/#\d{1,2}\/\d{1,2}\/\d{2,4}(\s+\d{1,2}:\d{2}(:\d{2})?(\s*[AP]M)?)?#/, 'number.date'],
        [/#(If|ElseIf|Else|End\s+If|Const)\b/, 'keyword.directive'],
        [/&H[0-9A-Fa-f]+&?/, 'number.hex'],
        [/\d*\.\d+([eE][-+]?\d+)?[!#@]?/, 'number.float'],
        [/\d+[%&!#@^]?/, 'number'],
        [/[A-Za-z_][\w]*:(?=\s*('.*)?$)/, 'label'],
        [/[A-Za-zА-Яа-яЁё_][\wА-Яа-яЁё]*[$%&!#@]?/, { cases: { '@keywords': 'keyword', '@types': 'type', '@builtins': 'predefined', '@constants': 'constant', '@default': 'identifier' } }],
        [/[()]/, '@brackets'],
        [/[<>=+\-*\/\\^&]+/, 'operator'],
        [/[,.:;]/, 'delimiter'],
        [/\s+/, 'white'],
      ],
      string: [
        [/[^"]+/, 'string'],
        [/""/, 'string.escape'],
        [/"/, 'string', '@pop'],
      ],
    },
  });
  monaco.languages.setLanguageConfiguration('vba', {
    comments: { lineComment: "'" },
    brackets: [['(', ')']],
    autoClosingPairs: [{ open: '(', close: ')' }, { open: '"', close: '"', notIn: ['string', 'comment'] }],
    surroundingPairs: [{ open: '(', close: ')' }, { open: '"', close: '"' }],
    wordPattern: /(-?\d*\.\d\w*)|([^`~!@#%^&*()\-=+[{\]}\\|;:'",.<>/?\s]+)/g,
    indentationRules: {
      increaseIndentPattern: /^\s*((If\b.*\bThen\s*('.*)?$)|ElseIf\b|Else\b|For\b|Do\b|While\b|With\b|Select\s+Case\b|Case\b|((Public|Private|Friend|Global)\s+)?(Static\s+)?(Sub|Function|Property)\s+\w|((Public|Private)\s+)?(Type|Enum)\s+\w)/i,
      decreaseIndentPattern: /^\s*(End\s+(If|Sub|Function|Property|With|Select|Type|Enum)\b|Next\b|Loop\b|Wend\b|Else\b|ElseIf\b|Case\b)/i,
    },
  });

  // Тёмная
  monaco.editor.defineTheme('cp-dark', {
    base: 'vs-dark', inherit: true,
    rules: [
      { token: 'keyword', foreground: '569CD6', fontStyle: 'bold' },
      { token: 'keyword.directive', foreground: 'C586C0' },
      { token: 'predefined', foreground: 'D7A0F5' },
      { token: 'type', foreground: '4EC9B0' },
      { token: 'string', foreground: 'CE9178' },
      { token: 'string.escape', foreground: 'D7BA7D' },
      { token: 'string.key.json', foreground: '9CDCFE' },
      { token: 'string.value.json', foreground: 'CE9178' },
      { token: 'keyword.json', foreground: '569CD6' },
      { token: 'number', foreground: 'B5CEA8' },
      { token: 'comment', foreground: '6A9955', fontStyle: 'italic' },
      { token: 'operator', foreground: 'A9B1BD' },
      { token: 'constant', foreground: '4FC1FF' },
      { token: 'meta', foreground: '7F848E', fontStyle: 'italic' },
      { token: 'label', foreground: 'DCDCAA' },
      { token: 'tag', foreground: '569CD6' },
      { token: 'metatag', foreground: '569CD6' },
      { token: 'attribute.name', foreground: '9CDCFE' },
      { token: 'attribute.value', foreground: 'CE9178' },
      { token: 'attribute.value.unit', foreground: 'B5CEA8' },
      { token: 'strong', fontStyle: 'bold' },
      { token: 'emphasis', fontStyle: 'italic' },
    ],
    colors: {
      'editor.background': '#181a1f', 'editorGutter.background': '#181a1f', 'minimap.background': '#181a1f',
      'editor.lineHighlightBackground': '#22262e', 'editor.lineHighlightBorder': '#22262e',
      'editorLineNumber.foreground': '#4b5263', 'editorLineNumber.activeForeground': '#b3bac6',
      'editor.selectionBackground': '#2c4a78', 'editor.inactiveSelectionBackground': '#2a3a55',
      'editorIndentGuide.background1': '#2a2f38', 'editorIndentGuide.activeBackground1': '#465063',
      'editorWidget.background': '#20232a', 'editorWidget.border': '#323844',
      'editorSuggestWidget.background': '#20232a', 'editorSuggestWidget.selectedBackground': '#2c3a52',
      'scrollbarSlider.background': '#ffffff1c', 'scrollbarSlider.hoverBackground': '#ffffff2e',
      'editorBracketMatch.background': '#3a4a6a', 'editorBracketMatch.border': '#5a7ab8',
      'editor.wordHighlightBackground': '#3a4a5e80', 'editor.selectionHighlightBackground': '#3a4a5e80',
      'editorStickyScroll.background': '#1c1f25',
    },
  });
  // Светлая
  monaco.editor.defineTheme('cp-light', {
    base: 'vs', inherit: true,
    rules: [
      { token: 'keyword', foreground: '0033CC', fontStyle: 'bold' },
      { token: 'keyword.directive', foreground: 'AF00DB' },
      { token: 'predefined', foreground: 'B4009E' },
      { token: 'type', foreground: '267F99' },
      { token: 'string', foreground: 'A31515' },
      { token: 'string.escape', foreground: 'EE0000' },
      { token: 'string.key.json', foreground: '0451A5' },
      { token: 'string.value.json', foreground: 'A31515' },
      { token: 'keyword.json', foreground: '0033CC' },
      { token: 'number', foreground: '098658' },
      { token: 'comment', foreground: '008000', fontStyle: 'italic' },
      { token: 'operator', foreground: '555555' },
      { token: 'constant', foreground: '0070C1' },
      { token: 'meta', foreground: '8A8A8A', fontStyle: 'italic' },
      { token: 'label', foreground: '795E26' },
      { token: 'tag', foreground: '800000' },
      { token: 'metatag', foreground: '800000' },
      { token: 'attribute.name', foreground: 'E50000' },
      { token: 'attribute.value', foreground: '0000FF' },
      { token: 'strong', fontStyle: 'bold' },
      { token: 'emphasis', fontStyle: 'italic' },
    ],
    colors: {
      'editor.background': '#ffffff', 'editor.lineHighlightBackground': '#f3f6fb', 'editor.lineHighlightBorder': '#f3f6fb',
      'editorLineNumber.foreground': '#a0a7b4', 'editorLineNumber.activeForeground': '#3a4150',
      'editor.selectionBackground': '#cfe0fb', 'editorIndentGuide.background1': '#eceef2',
      'editorStickyScroll.background': '#fbfcfd',
    },
  });
  // Классика (в духе Notepad++)
  monaco.editor.defineTheme('cp-classic', {
    base: 'vs', inherit: true,
    rules: [
      { token: 'keyword', foreground: '0000FF', fontStyle: 'bold' },
      { token: 'keyword.directive', foreground: '804000' },
      { token: 'predefined', foreground: 'FF00FF' },
      { token: 'type', foreground: '8000FF' },
      { token: 'string', foreground: '808080' },
      { token: 'string.escape', foreground: '808080', fontStyle: 'bold' },
      { token: 'string.key.json', foreground: '000080', fontStyle: 'bold' },
      { token: 'string.value.json', foreground: '808080' },
      { token: 'keyword.json', foreground: '0000FF', fontStyle: 'bold' },
      { token: 'number', foreground: 'FF8000' },
      { token: 'comment', foreground: '008000' },
      { token: 'operator', foreground: '000080', fontStyle: 'bold' },
      { token: 'delimiter', foreground: '000080', fontStyle: 'bold' },
      { token: 'constant', foreground: '8000FF' },
      { token: 'meta', foreground: '808080', fontStyle: 'italic' },
      { token: 'label', foreground: 'FF8000', fontStyle: 'bold' },
      { token: 'tag', foreground: '0000FF' },
      { token: 'metatag', foreground: '0000FF' },
      { token: 'attribute.name', foreground: 'FF0000' },
      { token: 'attribute.value', foreground: '8000FF', fontStyle: 'bold' },
      { token: 'strong', fontStyle: 'bold' },
      { token: 'emphasis', fontStyle: 'italic' },
    ],
    colors: {
      'editor.background': '#ffffff', 'editorGutter.background': '#e4e4e4',
      'editor.lineHighlightBackground': '#e8e8ff', 'editor.lineHighlightBorder': '#e8e8ff',
      'editorLineNumber.foreground': '#808080', 'editorLineNumber.activeForeground': '#000000',
      'editor.selectionBackground': '#c0c0c0', 'editor.inactiveSelectionBackground': '#d8d8d8',
      'editorBracketMatch.background': '#a4ffff', 'editorBracketMatch.border': '#ff0000',
      'editor.wordHighlightBackground': '#00ff0040', 'editor.selectionHighlightBackground': '#00ff0040',
      'editorIndentGuide.background1': '#dcdcdc', 'editorStickyScroll.background': '#f4f4f4',
    },
  });
}
