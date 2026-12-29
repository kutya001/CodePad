/* ============================================================
   Разбор языков для подсветки (Monarch): SQL, VBA, JSON, CSS,
   JavaScript/TypeScript, HTML, Markdown, Python.
   Имена токенов → группы стилей — в js/lang/syntax.js (SYNTAX_GROUPS)
   ============================================================ */
const SYNTAX_BRACKETS = [
  { open: '{', close: '}', token: 'delimiter.curly' }, { open: '[', close: ']', token: 'delimiter.square' }, { open: '(', close: ')', token: 'delimiter.parenthesis' },
];
const syntaxWords = s => s.trim().split(/\s+/);

/* ---------- SQL (T-SQL) ---------- */
/** Эти слова часто бывают именами столбцов — ключевыми считаются только в своих сочетаниях (FOR XML PATH, BY TARGET…) */
const SQL_SOFT_WORDS = syntaxWords('SOURCE TARGET TYPE LEVEL PATH ROOT AUTO RAW ELEMENTS FAST CALLER OWNER LOCAL GLOBAL UNKNOWN LANGUAGE NULL TIME XML JSON PARSE TRY_PARSE XACT_STATE CHECKIDENT GROUPING LAST FIRST HASH DELAY STATIC DYNAMIC');
function syntaxSqlGrammar() {
  const opwords = syntaxWords('AND OR NOT IN IS LIKE BETWEEN EXISTS ANY SOME ALL');
  const control = syntaxWords('IF ELSE BEGIN END WHILE BREAK CONTINUE RETURN GOTO WAITFOR TRY CATCH THROW RAISERROR CASE WHEN THEN COMMIT ROLLBACK');
  const soft = new Set(SQL_SOFT_WORDS);
  const keywords = [...new Set([...SQL_KEYWORDS, ...syntaxWords(`NO SEQUENCE INCREMENT MINVALUE MAXVALUE CONTAINS FREETEXT TABLESAMPLE
    REPEATABLE SERIALIZABLE SNAPSHOT COMMITTED COMPUTE COLUMNSTORE FILLFACTOR PAD_INDEX SORT_IN_TEMPDB ONLINE DROP_EXISTING ALLOW_ROW_LOCKS ALLOW_PAGE_LOCKS DATA_COMPRESSION FILEGROUP
    PAGLOCK TABLOCKX XLOCK NOTRUNCATE FORCESEEK FORCESCAN WITHIN BULK RESTORE FORMATFILE FIRSTROW FIELDTERMINATOR ROWTERMINATOR KILL SHUTDOWN RECONFIGURE DBCC
    REVERT CHANGE_TRACKING NATIVE_COMPILATION SYSTEM_VERSIONING SPARSE ROWGUIDCOL DATEFORMAT SHOWPLAN_ALL ANSI_PADDING ANSI_NULL_DFLT_ON
    NUMERIC_ROUNDABORT TEXTIMAGE_ON`)])].filter(w => !soft.has(w) && !opwords.includes(w) && !control.includes(w));
  const funcs = [...new Set([...SQL_FUNCS.map(f => f[0]), ...syntaxWords(`STDEV STDEVP VAR VARP COUNT_BIG CHECKSUM CHECKSUM_AGG BINARY_CHECKSUM GROUPING GROUPING_ID APPROX_COUNT_DISTINCT CUME_DIST PERCENT_RANK
    PERCENTILE_CONT PERCENTILE_DISC ISDATE PARSE TRY_PARSE SYSUTCDATETIME SYSDATETIMEOFFSET SWITCHOFFSET TODATETIMEOFFSET DATETIMEFROMPARTS DATETIME2FROMPARTS TIMEFROMPARTS DATE_BUCKET DATETRUNC DATEDIFF_BIG
    ASCII CHAR NCHAR UNICODE SPACE STR QUOTENAME SOUNDEX DIFFERENCE TRANSLATE STRING_ESCAPE FORMATMESSAGE SIGN RAND PI EXP LOG LOG10 SQUARE SIN COS TAN ASIN ACOS ATAN ATN2 DEGREES RADIANS GREATEST LEAST
    ERROR_SEVERITY ERROR_STATE XACT_STATE NEWSEQUENTIALID IDENT_CURRENT IDENT_SEED IDENT_INCR OBJECT_DEFINITION OBJECT_SCHEMA_NAME OBJECTPROPERTY OBJECTPROPERTYEX COLUMNPROPERTY COL_NAME COL_LENGTH TYPE_NAME TYPE_ID
    SCHEMA_NAME SCHEMA_ID DB_NAME DB_ID DATABASEPROPERTYEX SERVERPROPERTY SUSER_SNAME SUSER_NAME SUSER_ID USER_NAME USER_ID HOST_NAME APP_NAME ORIGINAL_LOGIN IS_MEMBER IS_ROLEMEMBER IS_SRVROLEMEMBER HAS_PERMS_BY_NAME
    CONNECTIONPROPERTY SESSION_CONTEXT CONTEXT_INFO ROWCOUNT_BIG COMPRESS DECOMPRESS HASHBYTES JSON_MODIFY JSON_OBJECT JSON_ARRAY OPENQUERY OPENROWSET OPENDATASOURCE OPENXML GENERATE_SERIES STATS_DATE INDEXPROPERTY INDEX_COL`)])];
  // после этих слов идёт имя объекта базы
  const kwFrom = syntaxWords('FROM JOIN APPLY MERGE USING DELETE'), kwInto = syntaxWords('INTO UPDATE TABLE REFERENCES INSERT USE IDENTITY_INSERT VIEW SYNONYM'),
    kwProc = syntaxWords('PROCEDURE PROC FUNCTION'), kwExec = syntaxWords('EXEC EXECUTE'), kwIndex = syntaxWords('INDEX TRIGGER STATISTICS');
  const words = {
    '@opwords': 'operator.word', '@control': 'keyword.control',
    '@kwFrom': { token: 'keyword', next: '@obj.from' }, '@kwInto': { token: 'keyword', next: '@obj.into' }, '@kwProc': { token: 'keyword', next: '@obj.proc' },
    '@kwExec': { token: 'keyword', next: '@exec' }, '@kwIndex': { token: 'keyword', next: '@index' },
    '@types': 'type', '@keywords': 'keyword', '@constants': 'constant', '@sysfuncs': 'predefined',
  };
  const stop = { token: '@rematch', next: '@pop' };
  return {
    defaultToken: '', tokenPostfix: '.sql', ignoreCase: true, unicode: true, brackets: SYNTAX_BRACKETS,
    ident: /[\p{L}_][\p{L}\p{N}_$#]*/u, quoted: /\[(?:[^\]]|\]\])+\]|"(?:[^"]|"")+"/u, eow: /(?![\p{L}\p{N}_$#])/u,
    keywords, control, opwords, funcs, kwFrom, kwInto, kwProc, kwExec, kwIndex,
    types: SQL_TYPES.filter(t => t !== 'MAX').concat(syntaxWords('SYSNAME TIMESTAMP CURSOR HIERARCHYID GEOGRAPHY GEOMETRY DEC INTEGER CHARACTER DOUBLE')),
    constants: ['NULL'], sysfuncs: syntaxWords('CURRENT_TIMESTAMP CURRENT_USER SESSION_USER SYSTEM_USER CURRENT_DATE'),
    // после FROM и т. п. имя объекта не может быть таким словом
    objStop: [...keywords, ...control, ...opwords, ...kwFrom, ...kwInto, ...kwProc, ...kwExec, ...kwIndex, 'NULL', 'MAX'],
    tokenizer: {
      root: [
        [/^\s*go(?=\s*(?:\d+\s*)?(?:;|--|$))/u, 'keyword.directive'],
        [/^\s*:(?:setvar|r|connect|on|out|error)@eow.*$/u, 'keyword.directive'],
        [/^(\s*)(@ident)(:)(?=\s*(?:--.*)?$)/u, ['', 'label', 'delimiter']],
        { include: '@space' },
        [/(goto)(\s+)(@ident)/u, ['keyword.control', '', 'label']],
        { include: '@literals' },
        // части даты: DATEADD(day, …)
        [/(date(?:add|diff|diff_big|part|name|trunc|_bucket))(\s*)(\()(\s*)(@ident)(?=\s*,)/u, ['predefined', '', '@brackets', '', 'constant.datepart']],
        [/(for)(\s+)(xml|json)(\s+)(path|auto|raw|explicit)@eow/u, ['keyword', '', 'keyword', '', 'keyword']],
        [/(,\s*)(root|elements|type|without_array_wrapper|include_null_values)(?=\s*(?:\(|,|\)|;|$))/u, ['delimiter', 'keyword']],
        [/(isolation|xact_abort|by|create|drop|cursor|set|lock_timeout)(\s+)(level|source|target|type|local|global|language)@eow/u, ['keyword', '', 'keyword']],
        // имя CTE: WITH x AS (SELECT …
        [/@ident(?=\s+as\s*\(\s*(?:select@eow|with@eow|--|\/\*|$))/u, { cases: { '@keywords': 'keyword', '@default': 'entity.table' } }],
        [/(no)(\s+)(action)@eow/u, ['keyword', '', 'keyword']], [/max(?=\s*\))/u, 'type'],
        [/(?:@ident|@quoted)(?=\s*\.\s*(?:[\p{L}_\["*#]|$|\.))/u, 'entity.alias'],
        [/\.(?=\s*[\p{L}_\["*#])/u, { token: 'delimiter', next: '@member' }],
        [/@ident(?=\s*\()/u, { cases: Object.assign({ '@opwords': 'operator.word', '@funcs': 'predefined' }, words, { '@default': 'function' }) }],
        [/@ident/u, { cases: Object.assign({}, words, { '@default': 'identifier' }) }],
        [/@quoted/u, 'identifier.quoted'],
        { include: '@signs' },
      ],
      space: [
        [/\s+/u, ''], [/--.*$/u, 'comment'], [/\/\*/u, { token: 'comment', next: '@comment' }],
      ],
      comment: [ // в T-SQL комментарии вкладываются
        [/[^/*]+/u, 'comment'], [/\/\*/u, { token: 'comment', next: '@push' }], [/\*\//u, { token: 'comment', next: '@pop' }], [/[/*]/u, 'comment'],
      ],
      literals: [
        [/n?'/u, { token: 'string', next: '@string' }],
        [/@@@@[\p{L}_][\p{L}\p{N}_]*/u, 'variable.predefined'], [/\$(?:action|identity|rowguid|partition)@eow/u, 'variable.predefined'], [/\$\([\p{L}\p{N}_]+\)/u, 'variable.predefined'],
        [/@@[\p{L}\p{N}_$#@@]+/u, 'variable'], [/##?[\p{L}_][\p{L}\p{N}_$#]*/u, 'entity.temp'],
        [/0x[0-9a-f]*/u, 'number.hex'], [/\$?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?/u, 'number'],
      ],
      signs: [[/[()[\]{}]/u, '@brackets'], [/[<>!=]=?|<>|[-+*/%&|^~]=?/u, 'operator'], [/[;,.:]/u, 'delimiter'], [/["$#\\?]/u, '']],
      string: [[/[^']+/u, 'string'], [/''/u, 'string.escape'], [/'/u, { token: 'string', next: '@pop' }]],
      // после точки: псевдоним.столбец, схема.функция()
      member: [
        { include: '@space' },
        [/(?:@ident|@quoted)(?=\s*\.\s*[\p{L}_\["*#])/u, 'entity.alias'], [/\./u, 'delimiter'], [/\*/u, { token: 'operator', next: '@pop' }],
        [/##?[\p{L}_][\p{L}\p{N}_$#]*/u, { token: 'entity.temp', next: '@pop' }],
        [/(?:@ident|@quoted)(?=\s*\()/u, { token: 'function', next: '@pop' }], [/@ident|@quoted/u, { token: 'property', next: '@pop' }],
        [/(?=.)/u, { token: '', next: '@pop' }],
      ],
      obj: [
        { include: '@space' },
        [/if\s+(?:not\s+)?exists@eow/u, 'keyword.control'], [/(?:into|from)@eow/u, 'keyword'],
        [/##?[\p{L}_][\p{L}\p{N}_$#]*/u, { cases: { '$S2==from': { token: 'entity.temp', switchTo: '@objAlias' }, '@default': { token: 'entity.temp', next: '@pop' } } }],
        [/@@[\p{L}\p{N}_]+/u, { cases: { '$S2==from': { token: 'variable', switchTo: '@objAlias' }, '@default': { token: 'variable', next: '@pop' } } }],
        [/(?:@ident|@quoted)(?=\s*\.)/u, 'entity.alias'], [/\./u, 'delimiter'],
        [/@ident(?=\s*\()/u, { cases: { '@objStop': stop, '$S2==into': { token: 'entity.table', next: '@pop' }, '$S2==proc': { token: 'function.declaration', next: '@pop' }, '@funcs': { token: 'predefined', next: '@pop' }, '@default': { token: 'function', next: '@pop' } } }],
        [/@ident/u, { cases: { '@objStop': stop, '$S2==from': { token: 'entity.table', switchTo: '@objAlias' }, '$S2==proc': { token: 'function.declaration', next: '@pop' }, '@default': { token: 'entity.table', next: '@pop' } } }],
        [/@quoted/u, { cases: { '$S2==from': { token: 'entity.table', switchTo: '@objAlias' }, '$S2==proc': { token: 'function.declaration', next: '@pop' }, '@default': { token: 'entity.table', next: '@pop' } } }],
        [/(?=.)/u, { token: '', next: '@pop' }],
      ],
      objAlias: [ // FROM таблица [AS] псевдоним, следующая таблица
        { include: '@space' },
        [/as@eow/u, 'keyword'], [/,/u, { token: 'delimiter', switchTo: '@obj.from' }],
        [/@ident@eow(?!\s*[.(])/u, { cases: { '@objStop': stop, '@default': 'entity.alias' } }], [/@quoted/u, 'entity.alias'],
        [/(?=.)/u, { token: '', next: '@pop' }],
      ],
      exec: [
        { include: '@space' },
        [/@@[\p{L}\p{N}_]+(?=\s*=)/u, 'variable'], [/=/u, 'operator'], [/@@[\p{L}\p{N}_]+/u, { token: 'variable', next: '@pop' }],
        [/(?:@ident|@quoted)(?=\s*\.)/u, 'entity.alias'], [/\./u, 'delimiter'],
        [/@ident/u, { cases: { '@objStop': stop, '@default': { token: 'function', next: '@pop' } } }], [/@quoted/u, { token: 'function', next: '@pop' }],
        [/(?=.)/u, { token: '', next: '@pop' }],
      ],
      index: [ // CREATE INDEX имя ON таблица
        { include: '@space' },
        [/if\s+(?:not\s+)?exists@eow/u, 'keyword.control'], [/on@eow/u, { token: 'keyword', switchTo: '@obj.into' }], [/\./u, 'delimiter'],
        [/@ident/u, { cases: { '@objStop': stop, '@default': 'identifier' } }], [/@quoted/u, 'identifier.quoted'],
        [/(?=.)/u, { token: '', next: '@pop' }],
      ],
    },
  };
}

/* ---------- VBA ---------- */
function syntaxVbaGrammar() {
  const objects = syntaxWords(`Application ActiveWorkbook ActiveSheet ActiveCell ActiveWindow ActiveChart ThisWorkbook Selection Cells Rows Columns Range Sheets Worksheets Workbooks Charts Names WorksheetFunction
    Err Debug VBA Excel Word Outlook Access UserForm ThisDocument ActiveDocument Forms Screen DoCmd CurrentDb Clipboard`);
  const objs = new Set(objects.map(s => s.toLowerCase()));
  const control = syntaxWords('If Then Else ElseIf End For Each To Step Next Do Loop While Wend Until Select Case With Exit GoTo GoSub Resume Return Stop On Error');
  const ctl = new Set(control.map(s => s.toLowerCase())), opwords = syntaxWords('And Or Not Xor Eqv Imp Mod Like Is');
  const opw = new Set(opwords.map(s => s.toLowerCase()));
  const w = { '@control': 'keyword.control', '@opwords': 'operator.word', '@me': 'variable.language', '@keywords': 'keyword', '@types': 'type', '@objects': 'predefined.object', '@constants': 'constant' };
  return {
    defaultToken: '', tokenPostfix: '.vba', ignoreCase: true, unicode: true, brackets: SYNTAX_BRACKETS,
    ident: /[\p{L}_][\p{L}\p{N}_]*/u, eow: /(?![\p{L}\p{N}_])/u,
    objects, control, opwords, me: ['Me'],
    keywords: VBA_KEYWORDS.filter(k => !ctl.has(k.toLowerCase()) && !opw.has(k.toLowerCase()) && k !== 'Me' && !/^(Input|Output|Append|Access|Line|Base|Text|Binary|Compare|Event)$/.test(k)),
    types: syntaxWords('Boolean Byte Currency Date Decimal Double Integer Long LongLong LongPtr Object Single String Variant Any'),
    funcs: VBA_BUILTINS.filter(b => !objs.has(b.toLowerCase())).concat(syntaxWords('CVErr CDec CLngPtr CVDate Date Error FileAttr FileDateTime GetAttr SetAttr LenB MidB InStrB LoadPicture QBColor RGB IPmt Pmt PV FV NPer Rate SLN Tab Spc Nz DLookup DCount DSum Beep Calculate Sgn Sin Cos Tan Atn Exp Log EOF LOF Loc Seek Name ChDir ChDrive CurDir SendKeys AppActivate CallByName')),
    constants: VBA_CONSTANTS.concat(syntaxWords(`vbAbortRetryIgnore vbRetryCancel vbDefaultButton1 vbDefaultButton2 vbDefaultButton3 vbAbort vbRetry vbIgnore vbObjectError vbBack vbFormFeed vbVerticalTab vbUpperCase vbLowerCase vbProperCase
      vbUnicode vbFromUnicode vbNormal vbHidden vbDirectory vbReadOnly vbUseSystem vbSunday vbMonday vbShortDate vbLongDate vbGeneralDate vbRed vbGreen vbBlue vbYellow vbWhite vbBlack vbObject vbEmpty vbNull vbDouble vbVariant
      vbMethod vbGet vbLet vbSet vbModal vbModeless vbKeyReturn vbKeyEscape xlCenter xlLeft xlRight xlTop xlBottom xlContinuous xlThin xlMedium xlThick xlEdgeTop xlEdgeBottom xlEdgeLeft xlEdgeRight xlInsideHorizontal xlInsideVertical
      xlAscending xlDescending xlYes xlNo xlGuess xlAnd xlOr xlPasteAll xlPasteFormulas xlPasteColumnWidths xlCellTypeConstants xlCellTypeFormulas xlCellTypeBlanks xlSheetVisible xlSheetHidden xlSheetVeryHidden xlOpenXMLWorkbook
      xlOpenXMLWorkbookMacroEnabled xlExcel8 xlCSV xlTypePDF xlDatabase xlRowField xlColumnField xlDataField xlPageField xlSum xlCount xlLandscape xlPortrait xlToRight xlShiftDown xlShiftUp xlShiftToLeft xlShiftToRight xlDelimited
      adOpenStatic adOpenForwardOnly adLockReadOnly adCmdText adCmdStoredProc adStateOpen adParamInput adUseClient msoTrue msoFalse msoFileDialogFolderPicker msoFileDialogFilePicker acNormal acDesign`)),
    tokenizer: {
      root: [
        [/^\s*attribute\s+.*$/u, 'meta'], [/^\s*version\s+[\d.]+.*$/u, 'meta'],
        [/^(\s*)(#)(if|elseif|else|end\s+if|const)@eow/u, ['', 'keyword.directive', 'keyword.directive']],
        [/^(\s*)(option)(\s+)(explicit|base|compare|private)(.*)$/u, ['', 'keyword.directive', '', 'keyword.directive', 'keyword.directive']],
        [/^(\s*)(@ident)(:)(?=\s|$)(?!=)/u, { cases: { '$2@control': ['', 'keyword.control', 'delimiter'], '$2@keywords': ['', 'keyword', 'delimiter'], '@default': ['', 'label', 'delimiter'] } }],
        { include: '@line' },
      ],
      line: [
        [/\s+/u, ''],
        [/'.*\s_$/u, { token: 'comment', next: '@commentNext' }], [/'.*$/u, 'comment'], [/rem(?:\s.*)?$/u, 'comment'],
        [/"(?:[^"]|"")*$/u, 'string'], [/"/u, { token: 'string', next: '@string' }],
        [/#\s*\d[^#"']*#/u, 'number.date'], [/#(?=\d)/u, ''],
        [/&[hH][0-9a-fA-F]+[&%^]?/u, 'number.hex'], [/&[oO][0-7]+&?/u, 'number'], [/(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?[%&!#@@^]?/u, 'number'],
        [/end\s+(?:sub|function|property|type|enum)@eow/u, 'keyword'], [/(?:end|exit)\s+(?:if|select|with|sub|function|property|for|do)@eow/u, 'keyword.control'],
        [/(on)(\s+)(error)(\s+)(goto|resume)(\s+)(@ident|-?\d+)/u, ['keyword.control', '', 'keyword.control', '', 'keyword.control', '', { cases: { '~next': 'keyword.control', '-?\\d+': 'number', '@default': 'label' } }]],
        [/(goto|gosub|resume)(\s+)(@ident)/u, ['keyword.control', '', { cases: { '~next': 'keyword.control', '@default': 'label' } }]],
        [/(property)(\s+)(get|let|set)(\s+)(@ident)/u, ['keyword', '', 'keyword', '', 'function.declaration']],
        [/(sub|function|event)(\s+)(@ident)/u, ['keyword', '', 'function.declaration']],
        [/(type|enum)(\s+)(@ident)(?=\s*(?:'.*)?$)/u, ['keyword', '', 'type.class']],
        [/(call|addressof)(\s+)(@ident)/u, ['keyword', '', 'function']],
        [/(as)(\s+)((?:new\s+)?)(@ident(?:\.@ident)*)/u, ['keyword', '', 'keyword', { cases: { '@types': 'type', '@default': 'type.class' } }]],
        [/(as)(\s+)(new)(\s+)(@ident(?:\.@ident)*)/u, ['keyword', '', 'keyword', '', 'type.class']],
        [/(new)(\s+)(@ident(?:\.@ident)*)/u, ['keyword', '', 'type.class']],
        [/([.!])(@ident)/u, ['delimiter', 'property']],
        [/@ident(?=\s*:=)/u, 'variable.parameter'],
        [/@ident[$%&!#@@]?(?=\s*\()/u, { cases: Object.assign({}, w, { '@funcs': 'predefined', '@default': 'identifier' }) }],
        [/@ident(?=\s*\.)/u, { cases: { '@me': 'variable.language', '@objects': 'predefined.object', '@default': 'identifier' } }],
        [/@ident(?:\$(?![\p{L}\p{N}]))?/u, { cases: Object.assign({}, w, { '@funcs': 'predefined', '@default': 'identifier' }) }],
        [/[$%&!#@@](?=[\s,)]|$)/u, 'operator'],
        [/[()[\]{}]/u, '@brackets'], [/:=|<>|[<>]=?|[-+*/\\^&=]/u, 'operator'], [/[,.:;]/u, 'delimiter'],
      ],
      commentNext: [[/.*\s_$/u, 'comment'], [/.*$/u, { token: 'comment', next: '@pop' }]],
      string: [[/[^"]+/u, 'string'], [/""/u, 'string.escape'], [/"/u, { token: 'string', next: '@pop' }]],
    },
  };
}

/* ---------- JSON ---------- */
function syntaxJsonGrammar() {
  return {
    defaultToken: 'invalid', tokenPostfix: '.json', unicode: true, brackets: SYNTAX_BRACKETS,
    tokenizer: {
      root: [
        [/\s+/u, ''], [/\/\/.*$/u, 'comment'], [/\/\*/u, { token: 'comment', next: '@comment' }],
        [/"(?:[^"\\]|\\.)*"(?=\s*:)/u, 'string.key'], [/"/u, { token: 'string.value', next: '@string' }],
        [/-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/u, 'number'], [/(?:true|false)(?![\p{L}\p{N}_])/u, 'constant'], [/null(?![\p{L}\p{N}_])/u, 'constant'],
        [/[{}[\]]/u, '@brackets'], [/[:,]/u, 'delimiter'], [/[\p{L}_$][\p{L}\p{N}_$]*/u, 'identifier'],
      ],
      comment: [[/[^*]+/u, 'comment'], [/\*\//u, { token: 'comment', next: '@pop' }], [/\*/u, 'comment']],
      string: [[/^(?=.)/u, { token: '', next: '@pop' }], [/[^"\\]+/u, 'string.value'], [/\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/u, 'string.escape'], [/\\./u, 'string.escape'], [/"/u, { token: 'string.value', next: '@pop' }], [/\\$/u, 'string.value']],
    },
  };
}

/* ---------- CSS ---------- */
/** inline — содержимое style="…": сразу объявления, без селекторов */
function syntaxCssGrammar(inline) {
  const comment = [/\/\*/u, { token: 'comment', next: '@comment' }];
  const strings = [[/"/u, { token: 'string', next: '@str.dq' }], [/'/u, { token: 'string', next: '@str.sq' }]];
  const at = body => [
    [/@@(?:font-face|page|property|counter-style|font-feature-values|position-try|view-transition)(?![\w-])/u, { token: 'keyword.directive', next: '@atHead.decl' }],
    [/(@@(?:-\w+-)?keyframes)(\s+)([\w\p{L}-]+|(?=\{))/u, ['keyword.directive', '', { token: 'function.declaration', next: '@atHead.frames' }]],
    [/@@(?:import|charset|namespace)(?![\w-])/u, { token: 'keyword.directive', next: '@atStmt' }],
    [/@@[\w-]+/u, { token: 'keyword.directive', next: '@atHead.' + body }],
  ];
  const selector = [
    [/\.-?[\p{L}_](?:[\p{L}\p{N}_-]|\\.)*/u, 'selector.class'], [/#-?[\p{L}_](?:[\p{L}\p{N}_-]|\\.)*/u, 'selector.id'],
    [/::?[\p{L}-]+/u, 'selector.pseudo'], [/\[/u, { token: 'delimiter.square', next: '@attr' }],
    [/[*&]/u, 'tag'], [/\d+(?:\.\d+)?%|\d*n(?![\p{L}\p{N}-])/u, 'number'], [/[\p{L}][\p{L}\p{N}-]*/u, 'tag'], [/[>+~|]/u, 'operator'], [/[()]/u, '@brackets'], [/[,.]/u, 'delimiter'], [/\d+/u, 'number'],
  ];
  const value = [
    comment, [/\s+/u, ''], ...strings,
    [/!\s*[\p{L}-]+/u, 'keyword.important'],
    [/#[0-9a-fA-F]{3,8}(?![\w-])/u, 'number.color'],
    [/([-+]?(?:\d*\.)?\d+(?:[eE][-+]?\d+)?)((?:%|[\p{L}]+)?)/u, ['number', 'number.unit']],
    [/(url)(\()(\s*)([^\s"')]*)/u, ['predefined', '@brackets', '', 'string.url']],
    [/--[\p{L}\p{N}_-]+/u, 'variable'], [/-?[\p{L}_][\p{L}\p{N}_-]*(?=\()/u, 'predefined'], [/-?[\p{L}_][\p{L}\p{N}_-]*/u, 'attribute.value'],
    [/[()[\]]/u, '@brackets'], [/[-+*/<>=|]/u, 'operator'], [/[,.:]/u, 'delimiter'],
  ];
  const decl = [
    [/\s+/u, ''], comment, ...at('decl'),
    // вложенные правила: «&:hover {», «.item {»
    [/(?=[^;{}"'/]*\{)/u, { token: '', next: '@nested' }],
    [/(--[\p{L}\p{N}_-]+)(\s*)(:)/u, ['variable', '', { token: 'delimiter', next: '@value' }]],
    [/([*_]?-?[\p{L}][\p{L}\p{N}_-]*)(\s*)(:)/u, ['property', '', { token: 'delimiter', next: '@value' }]],
    [/-{0,2}[\p{L}][\p{L}\p{N}_-]*/u, 'property'], [/;/u, 'delimiter'], ...selector,
  ];
  const g = {
    defaultToken: '', tokenPostfix: '.css', unicode: true, brackets: SYNTAX_BRACKETS,
    tokenizer: {
      root: [[/\s+/u, ''], comment, [/<!--|-->/u, 'comment'], ...at('rules'), [/\{/u, { token: 'delimiter.curly', next: '@decl' }], [/\}/u, 'delimiter.curly'], ...selector],
      inline: [...decl, [/[{}]/u, 'delimiter.curly']],
      // внутри @media { … } — обычные правила
      rules: [[/\}/u, { token: 'delimiter.curly', next: '@pop' }], [/\s+/u, ''], comment, ...at('rules'), [/\{/u, { token: 'delimiter.curly', next: '@decl' }], ...selector],
      frames: [[/\}/u, { token: 'delimiter.curly', next: '@pop' }], [/\s+/u, ''], comment, [/\{/u, { token: 'delimiter.curly', next: '@decl' }], [/(?:from|to)(?![\w-])/u, 'selector.pseudo'], ...selector],
      decl: [[/\}/u, { token: 'delimiter.curly', next: '@pop' }], ...decl],
      nested: [[/\{/u, { token: 'delimiter.curly', switchTo: '@decl' }], [/[;}]/u, { token: '@rematch', next: '@pop' }], [/\s+/u, ''], comment, ...selector],
      value: [[/;/u, { token: 'delimiter', next: '@pop' }], [/\}/u, { token: '@rematch', next: '@pop' }], [/\{/u, { token: 'delimiter.curly', switchTo: '@decl' }], ...value],
      atStmt: [[/;/u, { token: 'delimiter', next: '@pop' }], [/\}/u, { token: '@rematch', next: '@pop' }], ...value],
      atHead: [
        [/\{/u, { token: 'delimiter.curly', switchTo: '@$S2' }], [/;/u, { token: 'delimiter', next: '@pop' }], [/\}/u, { token: '@rematch', next: '@pop' }],
        [/(?:and|or|not|only|from|to)(?![\w-])/u, 'keyword.directive'], [/(-?-?[\p{L}][\p{L}\p{N}-]*)(\s*)(:)/u, ['property', '', 'delimiter']], [/[.#][\p{L}_-][\p{L}\p{N}_-]*/u, 'selector.class'], ...value,
      ],
      attr: [[/\]/u, { token: 'delimiter.square', next: '@pop' }], [/[;{}]/u, { token: '@rematch', next: '@pop' }], ...strings, [/[~|^$*]?=/u, 'operator'], [/[\p{L}_][\p{L}\p{N}_:-]*/u, 'attribute.name'], [/\s+/u, '']],
      comment: [[/[^*]+/u, 'comment'], [/\*\//u, { token: 'comment', next: '@pop' }], [/\*/u, 'comment']],
      str: [
        [/\\(?:[0-9a-fA-F]{1,6}|.)/u, 'string.escape'], [/["']/u, { cases: { '$S2==dq': { cases: { '"': { token: 'string', next: '@pop' }, '@default': 'string' } }, '@default': { cases: { "'": { token: 'string', next: '@pop' }, '@default': 'string' } } } }],
        [/[^"'\\]+$/u, { token: 'string', next: '@pop' }], [/[^"'\\]+/u, 'string'], [/\\$/u, 'string.escape'],
      ],
    },
  };
  if (inline) g.start = 'inline';
  return g;
}

/* ---------- JavaScript и TypeScript ---------- */
function syntaxJsGrammar(ts) {
  const control = syntaxWords('if else for while do switch case default break continue return try catch finally throw await yield');
  const keywords = syntaxWords('var let const function class extends import export new delete typeof instanceof in void debugger with enum')
    .concat(ts ? syntaxWords('interface type namespace module declare readonly abstract public private protected implements keyof infer is satisfies asserts override unique') : []);
  const globals = syntaxWords(`window document console navigator location history localStorage sessionStorage indexedDB globalThis self screen performance crypto caches module exports process
    Math JSON Object Array String Number Boolean Date RegExp Map Set WeakMap WeakSet Promise Symbol Proxy Reflect Intl Error TypeError RangeError SyntaxError BigInt Function URL URLSearchParams Blob File FileReader FormData Event CustomEvent
    Element HTMLElement Node Image Audio WebSocket Worker XMLHttpRequest AbortController MutationObserver ResizeObserver IntersectionObserver ArrayBuffer Uint8Array DataView TextEncoder TextDecoder CSS`);
  const cases = extra => Object.assign({ '@control': 'keyword.control', '@keywords': 'keyword', '@constants': 'constant', '@self': 'variable.language' }, ts ? { '@types': 'type' } : {}, { '@globals': 'predefined.object' }, extra);
  const divide = { // после значения «/» — деление, а не регулярное выражение
    '@control': 'keyword.control', '@keywords': 'keyword', '@constants': { token: 'constant', next: '@divide' }, '@self': { token: 'variable.language', next: '@divide' }, '@default': { token: 'identifier', next: '@divide' },
  };
  return {
    defaultToken: '', tokenPostfix: ts ? '.ts' : '.js', unicode: true, brackets: SYNTAX_BRACKETS,
    ident: /[\p{L}_$][\p{L}\p{N}_$]*/u, eow: /(?![\p{L}\p{N}_$])/u,
    control, keywords, globals, constants: ['true', 'false', 'null', 'undefined', 'NaN', 'Infinity'], self: ['this', 'super', 'arguments'],
    types: syntaxWords('string number boolean any unknown never object symbol bigint void'),
    tokenizer: {
      root: [
        [/[{}]/u, '@brackets'], { include: '@code' },
      ],
      code: [
        [/\s+/u, ''],
        [/\/\*\*(?!\/)/u, { token: 'comment.doc', next: '@jsdoc' }], [/\/\*/u, { token: 'comment', next: '@comment' }], [/\/\/.*$/u, 'comment'], [/^#!.*$/u, 'comment'],
        [/"/u, { token: 'string', next: '@strD' }], [/'/u, { token: 'string', next: '@strS' }], [/`/u, { token: 'string', next: '@template' }],
        [/\/(?=(?:[^\\/[]|\\.|\[(?:[^\]\\]|\\.)*\])+\/)/u, { token: 'regexp', next: '@regexp' }],
        [/0[xX][0-9a-fA-F_]+n?|0[bB][01_]+n?|0[oO][0-7_]+n?/u, 'number'], [/(?:\d[\d_]*\.?(?:\d[\d_]*)?|\.\d[\d_]*)(?:[eE][-+]?\d+)?n?(?=\s*\/(?![/*]))/u, { token: 'number', next: '@divide' }],
        [/(?:\d[\d_]*\.?(?:\d[\d_]*)?|\.\d[\d_]*)(?:[eE][-+]?\d+)?n?/u, 'number'],
        [/@@@ident/u, 'annotation'],
        // объявления
        [/(function)(\s*\*?\s*)(@ident)/u, ['keyword', 'operator', 'function.declaration']],
        [/(class|interface|enum)(\s+)(@ident)/u, ['keyword', '', { cases: { 'extends': 'keyword', '@default': 'type.class' } }]],
        [/(extends|implements|new|instanceof)(\s+)(@ident)(?=\s*[({<;)\]:,]|\s*$)/u, ['keyword', '', { cases: { '@keywords': 'keyword', '@globals': 'predefined.object', '@default': 'type.class' } }]],
        [/(const|let|var)(\s+)(@ident)(?=\s*=\s*(?:async\s*)?(?:function(?![\p{L}\p{N}_$])|\([^()]*\)\s*(?::[^=]*)?=>|[\p{L}_$][\p{L}\p{N}_$]*\s*=>))/u, ['keyword', '', 'function.declaration']],
        [/(get|set|static|async)(?=\s+[\p{L}_$#[*])/u, 'keyword'], [/async(?=\s*\()/u, 'keyword'],
        [/from(?=\s*["'`])/u, 'keyword'], [/of(?=\s+[\p{L}_$[({"'`])/u, 'keyword'], [/as(?=\s+[\p{L}_$])/u, 'keyword'],
        [/(case)(\s+)(@ident)(?=\s*:)/u, ['keyword.control', '', { cases: { '@constants': 'constant', '@default': 'identifier' } }]],
        [/(\?)(\s*)(@ident)(?=\s*:)/u, ['operator', '', { cases: { '@constants': 'constant', '@self': 'variable.language', '@default': 'identifier' } }]],
        // свойства и методы
        [/\.{3}/u, 'operator'],
        [/(\??\.)(\s*)(#?@ident)(?=\s*\()/u, ['delimiter', '', 'function']], [/(\??\.)(\s*)(#?@ident)(?=\s*\/(?![/*]))/u, ['delimiter', '', { token: 'property', next: '@divide' }]],
        [/(\??\.)(\s*)(#?@ident)/u, ['delimiter', '', 'property']],
        [/#@ident/u, 'property'],
        [/@ident(?=\s*\([^()]*\)\s*\{)/u, { cases: cases({ '@default': 'function.declaration' }) }],
        [/@ident(?=\s*\()/u, { cases: cases({ '@default': 'function' }) }],
        [/@ident(?=\s*\/(?![/*]))/u, { cases: divide }],
        [/@ident(?=\s*\??:(?!:))/u, { cases: { 'default': 'keyword.control', '@default': 'property' } }],
        [/@ident(?=\s*=>)/u, { cases: { '@default': 'variable.parameter' } }],
        [/[A-Z][A-Z0-9_$]+@eow/u, { cases: { '@globals': 'predefined.object', '@default': 'constant.name' } }],
        [/[A-Z][\p{L}\p{N}_$]*/u, { cases: { '@constants': 'constant', '@globals': 'predefined.object', '@default': 'type.class' } }],
        [/@ident/u, { cases: cases({ '@default': 'identifier' }) }],
        [/[)\]](?=\s*\/(?![/*]))/u, { token: '@brackets', next: '@divide' }],
        [/[()[\]]/u, '@brackets'],
        [/=>|[<>=!~?&|+\-*/^%]+?(?=\/[/*])|[<>=!~?&|+\-*^%]+|\//u, 'operator'], [/[;,.:]/u, 'delimiter'],
      ],
      divide: [[/\s+/u, ''], [/\/=?/u, { token: 'operator', next: '@pop' }], [/(?=.)/u, { token: '', next: '@pop' }]],
      jsdoc: [
        [/\*\//u, { token: 'comment.doc', next: '@pop' }], [/(@@[\p{L}]+)(\s+)(\{[^}]*\})/u, ['comment.doctag', 'comment.doc', 'comment.doctype']], [/@@[\p{L}]+/u, 'comment.doctag'],
        [/[^*@@]+/u, 'comment.doc'], [/[*@@]/u, 'comment.doc'],
      ],
      comment: [[/[^*]+/u, 'comment'], [/\*\//u, { token: 'comment', next: '@pop' }], [/\*/u, 'comment']],
      strD: [[/"/u, { token: 'string', next: '@pop' }], { include: '@strIn' }, [/[^"\\]+$/u, { token: 'string', next: '@pop' }], [/[^"\\]+/u, 'string']],
      strS: [[/'/u, { token: 'string', next: '@pop' }], { include: '@strIn' }, [/[^'\\]+$/u, { token: 'string', next: '@pop' }], [/[^'\\]+/u, 'string']],
      strIn: [[/\\(?:u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/u, 'string.escape'], [/\\$/u, 'string.escape']],
      template: [
        [/\$\{/u, { token: 'delimiter.interpolation', next: '@interpolation' }], [/`/u, { token: 'string', next: '@pop' }], [/\\./u, 'string.escape'], [/[^\\`$]+/u, 'string'], [/[$\\]/u, 'string'],
      ],
      interpolation: [[/\}/u, { token: 'delimiter.interpolation', next: '@pop' }], [/\{/u, { token: 'delimiter.curly', next: '@braces' }], { include: '@code' }],
      braces: [[/\}/u, { token: 'delimiter.curly', next: '@pop' }], [/\{/u, { token: 'delimiter.curly', next: '@push' }], { include: '@code' }],
      regexp: [
        [/^(?=.)/u, { token: '', next: '@pop' }], [/(\/)([dgimsuvy]*)/u, ['regexp', { token: 'keyword.directive', next: '@pop' }]],
        [/\\./u, 'regexp.escape'], [/\[/u, { token: 'regexp.escape', next: '@regclass' }], [/[()|*+?{}^$.]/u, 'regexp.escape'], [/[^\\/[()|*+?{}^$.]+/u, 'regexp'],
      ],
      regclass: [[/^(?=.)/u, { token: '', next: '@pop' }], [/\]/u, { token: 'regexp.escape', next: '@pop' }], [/\\./u, 'regexp.escape'], [/[^\]\\]+/u, 'regexp']],
    },
  };
}

/* ---------- HTML ---------- */
function syntaxHtmlGrammar() {
  const entity = [/&(?:#\d+|#[xX][0-9a-fA-F]+|\w+);/u, 'entity.char'];
  /** атрибуты открывающего тега; embed=false — внутри <script>/<style>, где вложенный язык ещё впереди */
  const attrs = [
    [/\s+/u, ''],
    [/([sS][tT][yY][lL][eE])(\s*=\s*)(")(?=[^"]*")/u, ['attribute.name', 'delimiter.html', { token: 'attribute.value', next: '@embedD', nextEmbedded: 'cp-css-inline' }]],
    [/([sS][tT][yY][lL][eE])(\s*=\s*)(')(?=[^']*')/u, ['attribute.name', 'delimiter.html', { token: 'attribute.value', next: '@embedS', nextEmbedded: 'cp-css-inline' }]],
    [/([oO][nN][a-zA-Z]+)(\s*=\s*)(")(?=[^"]*")/u, ['attribute.name', 'delimiter.html', { token: 'attribute.value', next: '@embedD', nextEmbedded: 'javascript' }]],
    [/([oO][nN][a-zA-Z]+)(\s*=\s*)(')(?=[^']*')/u, ['attribute.name', 'delimiter.html', { token: 'attribute.value', next: '@embedS', nextEmbedded: 'javascript' }]],
    [/[^\s"'<>/=]+/u, 'attribute.name'],
    [/(=\s*)("|'|)/u, ['delimiter.html', { cases: { '"': { token: 'attribute.value', next: '@valD' }, "'": { token: 'attribute.value', next: '@valS' }, '@default': { token: '', next: '@valN' } } }]],
    [/["']/u, 'attribute.value'], [/\//u, 'delimiter.html'],
  ];
  const TYPE = '([tT][yY][pP][eE])(\\s*=\\s*)';
  const body = (lang, close) => [new RegExp('<\\/' + close, 'u'), { token: '@rematch', next: '@pop', nextEmbedded: '@pop' }];
  return {
    defaultToken: '', tokenPostfix: '.html', unicode: true, brackets: SYNTAX_BRACKETS,
    tokenizer: {
      root: [
        [/[^<&]+/u, ''], entity, [/<!--/u, { token: 'comment', next: '@comment' }], [/<![dD][oO][cC][tT][yY][pP][eE]/u, { token: 'metatag', next: '@doctype' }], [/<!\[CDATA\[.*?\]\]>/u, 'metatag'], [/<\?.*?\?>/u, 'metatag'],
        [/(<)([sS][cC][rR][iI][pP][tT])(?![\w:-])/u, ['delimiter.html', { token: 'tag', next: '@script.javascript' }]],
        [/(<)([sS][tT][yY][lL][eE])(?![\w:-])/u, ['delimiter.html', { token: 'tag', next: '@style' }]],
        [/(<\/?)([\p{L}][\p{L}\p{N}:_.-]*)/u, ['delimiter.html', { token: 'tag', next: '@tag' }]],
        [/[<&]/u, ''],
      ],
      doctype: [[/[^>]+/u, 'metatag'], [/>/u, { token: 'metatag', next: '@pop' }]],
      comment: [[/-->/u, { token: 'comment', next: '@pop' }], [/[^-]+/u, 'comment'], [/-/u, 'comment']],
      tag: [[/\/?>/u, { token: 'delimiter.html', next: '@pop' }], [/</u, { token: '@rematch', next: '@pop' }], ...attrs],
      script: [
        [new RegExp(TYPE + '("application\\/(?:[\\w.]+\\+)?json"|\'application\\/(?:[\\w.]+\\+)?json\'|"importmap"|"speculationrules")', 'u'), ['attribute.name', 'delimiter.html', { token: 'attribute.value', switchTo: '@script.json' }]],
        [new RegExp(TYPE + '("text\\/(?:x-)?(?:template|handlebars[\\w-]*|html|ng-template)"|\'text\\/(?:x-)?(?:template|html)\')', 'u'), ['attribute.name', 'delimiter.html', { token: 'attribute.value', switchTo: '@script.html' }]],
        [new RegExp(TYPE + '("text\\/(?:x-)?sql"|\'text\\/(?:x-)?sql\')', 'u'), ['attribute.name', 'delimiter.html', { token: 'attribute.value', switchTo: '@script.sql' }]],
        [new RegExp(TYPE + '("text\\/(?:x-)?(?:markdown|md)")', 'u'), ['attribute.name', 'delimiter.html', { token: 'attribute.value', switchTo: '@script.markdown' }]],
        [new RegExp(TYPE + '("text\\/(?!javascript|babel|ecmascript|jsx|typescript)[^"]*")', 'u'), ['attribute.name', 'delimiter.html', { token: 'attribute.value', switchTo: '@script.plaintext' }]],
        [/>/u, { token: 'delimiter.html', switchTo: '@scriptBody', nextEmbedded: '$S2' }], [/</u, { token: '@rematch', next: '@pop' }], ...attrs,
      ],
      scriptBody: [body('$S2', '[sS][cC][rR][iI][pP][tT](?![\\w-])'), [/[^<]+/u, ''], [/</u, '']],
      style: [[/>/u, { token: 'delimiter.html', switchTo: '@styleBody', nextEmbedded: 'css' }], [/</u, { token: '@rematch', next: '@pop' }], ...attrs],
      styleBody: [body('css', '[sS][tT][yY][lL][eE](?![\\w-])'), [/[^<]+/u, ''], [/</u, '']],
      embedD: [[/"/u, { token: 'attribute.value', next: '@pop', nextEmbedded: '@pop' }]],
      embedS: [[/'/u, { token: 'attribute.value', next: '@pop', nextEmbedded: '@pop' }]],
      valD: [[/^\s*(?=<\/?[a-zA-Z!])/u, { token: '', next: '@pop' }], [/[^"&]+/u, 'attribute.value'], entity, [/&/u, 'attribute.value'], [/"/u, { token: 'attribute.value', next: '@pop' }]],
      valS: [[/^\s*(?=<\/?[a-zA-Z!])/u, { token: '', next: '@pop' }], [/[^'&]+/u, 'attribute.value'], entity, [/&/u, 'attribute.value'], [/'/u, { token: 'attribute.value', next: '@pop' }]],
      valN: [[/[^\s"'>]+/u, { token: 'attribute.value', next: '@pop' }], [/(?=.)/u, { token: '', next: '@pop' }]],
    },
  };
}

/* ---------- Python ---------- */
function syntaxPythonGrammar() {
  const strs = [];
  for (const [q, n] of [['"""', 'd3'], ["'''", 's3'], ['"', 'd1'], ["'", 's1']]) {
    strs.push([new RegExp('[bBuUrR]{0,2}' + q, 'u'), { token: 'string', next: '@' + n }]);
    strs.push([new RegExp('(?:[fF][rR]?|[rR][fF])' + q, 'u'), { token: 'string', next: '@f' + n }]);
  }
  const state = (q, f) => {
    const c = q[0], one = q.length === 1;
    return [
      ...(one ? [[/^(?=.)/u, { token: '', next: '@pop' }]] : []),
      [new RegExp(q, 'u'), { token: 'string', next: '@pop' }], [/\\./u, 'string.escape'], [/\\$/u, 'string.escape'],
      ...(f ? [[/\{\{|\}\}/u, 'string.escape'], [/\{/u, { token: 'delimiter.interpolation', next: '@interpolation' }], [new RegExp('[^\\\\{}' + c + ']+', 'u'), 'string']] : [[new RegExp('[^\\\\' + c + ']+', 'u'), 'string']]),
      [/["'}]/u, 'string'],
    ];
  };
  const code = [
    [/\s+/u, ''], [/#.*$/u, 'comment'], ...strs,
    [/^(\s*)(@@[\p{L}\p{N}_.]+)/u, ['', 'annotation']],
    [/(def)(\s+)(@ident)/u, ['keyword', '', 'function.declaration']], [/(class)(\s+)(@ident)/u, ['keyword', '', 'type.class']],
    [/0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+/u, 'number'], [/(?:\d[\d_]*\.?\d*|\.\d+)(?:[eE][-+]?\d+)?[jJ]?/u, 'number'],
    [/(\.)(@ident)(?=\s*\()/u, ['delimiter', 'function']], [/(\.)(@ident)/u, ['delimiter', 'property']],
    [/@ident(?=\s*\()/u, { cases: { '@control': 'keyword.control', '@opwords': 'operator.word', '@keywords': 'keyword', '@funcs': 'predefined', '@types': 'type', '@default': 'function' } }],
    [/[A-Z][A-Z0-9_]+(?![\p{L}\p{N}_])/u, 'constant.name'],
    [/@ident/u, { cases: { '@control': 'keyword.control', '@opwords': 'operator.word', '@keywords': 'keyword', '@constants': 'constant', '@self': 'variable.language', '@types': 'type', '@default': 'identifier' } }],
    [/[()[\]]/u, '@brackets'], [/->|:=|[-+*/%&|^~<>=!@@]+/u, 'operator'], [/[,.:;\\]/u, 'delimiter'],
  ];
  const t = { root: [...code, [/[{}]/u, '@brackets']], interpolation: [[/\}/u, { token: 'delimiter.interpolation', next: '@pop' }], ...code, [/\{/u, 'delimiter.curly']] };
  for (const [q, n] of [['"""', 'd3'], ["'''", 's3'], ['"', 'd1'], ["'", 's1']]) { t[n] = state(q, false); t['f' + n] = state(q, true); }
  return {
    defaultToken: '', tokenPostfix: '.python', unicode: true, brackets: SYNTAX_BRACKETS, ident: /[\p{L}_][\p{L}\p{N}_]*/u,
    control: syntaxWords('if elif else for while break continue return try except finally raise with yield await match case pass assert'),
    keywords: syntaxWords('def class import from as lambda global nonlocal del async'), opwords: syntaxWords('and or not in is'),
    constants: syntaxWords('True False None NotImplemented Ellipsis __name__ __file__'), self: ['self', 'cls'],
    types: syntaxWords('int float str bool list dict tuple set frozenset bytes bytearray complex object type'),
    funcs: syntaxWords('abs all any bin callable chr delattr dir divmod enumerate eval exec filter format getattr globals hasattr hash help hex id input isinstance issubclass iter len locals map max min next oct open ord pow print property range repr reversed round setattr slice sorted staticmethod classmethod sum super vars zip'),
    tokenizer: t,
  };
}

/* ---------- Markdown ---------- */
/** Язык блока кода: какие слова после ``` → какой язык Monaco */
const SYNTAX_FENCES = [
  ['sql', 'sql|tsql|t-sql|mssql|mysql|postgresql|plsql'], ['vba', 'vba|vb|vbnet|vbs|vbscript|bas|cls'], ['javascript', 'javascript|js|jsx|mjs|node'], ['typescript', 'typescript|ts|tsx'],
  ['json', 'json5?|jsonc'], ['html', 'html|htm|vue|svelte'], ['xml', 'xml|svg|xaml'], ['css', 'css'], ['scss', 'scss|sass'], ['less', 'less'], ['python', 'python|py'], ['yaml', 'yaml|yml'],
  ['powershell', 'powershell|ps1|ps|pwsh'], ['shell', 'bash|shell|sh|zsh'], ['bat', 'bat|cmd|batch'], ['csharp', 'csharp|cs|c#'], ['java', 'java'], ['php', 'php'], ['ini', 'ini|toml|cfg'], ['go', 'go|golang'], ['markdown', 'markdown|md'],
];
function syntaxMarkdownGrammar() {
  const ci = s => s.replace(/[a-z]/g, c => '[' + c + c.toUpperCase() + ']');
  const W = '\\p{L}\\p{N}';
  /** Правила внутри строки; base — токен обычного текста, on — какие выделения уже открыты */
  const inline = (base, { em = true, strong = true, nestedEm = 'emI', nestedStrong = 'stA' } = {}) => [
    [/\\[!-/:-@@[-`{-~]/u, 'entity.char'],
    [/(`+)(?!`).*?[^`]\1(?!`)/u, 'code.inline'],
    [/(!\[\[)([^\]|]+)((?:\|[^\]]*)?)(\]\])/u, ['markup.punctuation', 'link.wiki', 'link.text', 'markup.punctuation']],
    [/(\[\[)([^\]|\\]+)(\\?)((?:\|[^\]]*)?)(\]\])/u, ['markup.punctuation', 'link.wiki', 'markup.punctuation', 'link.text', 'markup.punctuation']],
    [/\[\^[^\]\s]+\]:?/u, 'footnote'],
    [/(!?\[)((?:[^[\]\\]|\\.|\[[^\]]*\])*)(\]\()(<[^>]*>|[^()\s]*(?:\([^()\s]*\)[^()\s]*)*)((?:\s+(?:"[^"]*"|'[^']*'))?\s*)(\))/u, ['markup.punctuation', 'link.text', 'markup.punctuation', 'link.url', 'string', 'markup.punctuation']],
    [/(!?\[)([^[\]]+)(\]\[)([^\]]*)(\])/u, ['markup.punctuation', 'link.text', 'markup.punctuation', 'link.url', 'markup.punctuation']],
    [/(<)((?:https?|mailto|ftp):[^>\s]+)(>)/u, ['markup.punctuation', 'link.url', 'markup.punctuation']],
    [/(?:https?|ftp|file):\/\/[^\s<>)\]|]*[^\s<>)\]|.,;:!?*_]/u, 'link.url'],
    [/%%.*?%%/u, 'comment'], [/%%/u, { token: 'comment', next: '@mdComment' }], [/<!--/u, { token: 'comment', next: '@htmlComment' }],
    [/\$\$[^$]+\$\$/u, 'math'], [/\$(?![\s\d$])(?:[^$\\\s]|\\.|\s(?!\$))+\$(?!\d)/u, 'math'],
    [/&(?:#\d+|#[xX][0-9a-fA-F]+|\w+);/u, 'entity.char'],
    [/(<\/?)([a-zA-Z][\w-]*)(?=[^<>]*>)/u, ['delimiter.html', { token: 'tag', next: '@htmlTag' }]],
    [/==(?=\S(?:.*?\S)?==)/u, { token: 'markup.punctuation', next: '@mark' }], [/~~(?=\S(?:.*?\S)?~~)/u, { token: 'markup.punctuation', next: '@strike' }],
    ...(em && strong ? [[/\*\*\*(?=\S(?:.*?\S)?\*\*\*)/u, { token: 'markup.punctuation', next: '@bothA' }]] : []),
    ...(strong ? [[/\*\*(?=\S(?:.*?\S)?\*\*)/u, { token: 'markup.punctuation', next: '@' + nestedStrong }], [/__(?=\S(?:.*?\S)?__)/u, { token: 'markup.punctuation', next: '@' + nestedStrong.replace('A', 'U') }]] : []),
    ...(em ? [[/\*(?=[^\s*](?:(?:\*\*|[^*])*[^\s*])?\*(?!\*))/u, { token: 'markup.punctuation', next: '@' + nestedEm }], [/_(?=[^\s_](?:[^_]*[^\s_])?_(?![\p{L}\p{N}_]))/u, { token: 'markup.punctuation', next: '@' + nestedEm.replace('I', 'U') }]] : []),
    [/#[\p{L}_][\p{L}\p{N}_/-]*/u, 'tag.hash'], [/@@[\p{L}_][\p{L}\p{N}_.-]*/u, base],
    [/\^[\w-]+$/u, 'footnote'],
    [new RegExp(`[${W}]+(?:[_#'’@@.-]+[${W}]+)*#?`, 'u'), base], [/\s+/u, base], [/./u, base],
  ];
  const span = (close, base, opts) => [[/^(?=.)/u, { token: '', next: '@pop' }], [close, { token: 'markup.punctuation', next: '@pop' }], ...inline(base, opts)];
  const line = (base, opts) => [[/^/u, { token: '', next: '@pop' }], ...inline(base, opts)]; // состояние «до конца строки»: на следующей строке — выход
  const t = {
    start: [[/^---\s*$/u, { token: 'meta.frontmatter', switchTo: '@front' }], [/^/u, { token: '', switchTo: '@root' }]],
    front: [
      [/^(?:---|\.\.\.)\s*$/u, { token: 'meta.frontmatter', switchTo: '@root' }], [/#.*$/u, 'comment'],
      [/^(\s*(?:-\s+)?)([\p{L}_][\p{L}\p{N}_ -]*)(:)(?=\s|$)/u, ['markup.punctuation', 'key', 'delimiter']], [/^\s*-(?=\s)/u, 'list.marker'],
      [/(?:true|false|null|yes|no)(?=\s*$)/u, 'constant'], [/\d[\d.:-]*(?=\s*$|\s*,)/u, 'number'], [/"[^"]*"|'[^']*'/u, 'string'], [/\[\[[^\]]+\]\]/u, 'link.wiki'], [/[[\]{},]/u, 'delimiter'], [/[^\s#"'[\]{},]+/u, 'string'], [/\s+/u, ''], [/./u, ''],
    ],
    root: [
      [/^\s*$/u, ''],
      ...[1, 2, 3, 4, 5, 6].map(n => [new RegExp(`^ {0,3}#{${n}}(?=\\s|$)`, 'u'), { token: 'heading.h' + n, next: '@h' + n }]),
      [/^ {0,3}=+\s*$/u, 'heading.h1'],
    ],
    mdComment: [[/%%/u, { token: 'comment', next: '@pop' }], [/[^%]+/u, 'comment'], [/%/u, 'comment']],
    htmlComment: [[/-->/u, { token: 'comment', next: '@pop' }], [/[^-]+/u, 'comment'], [/-/u, 'comment']],
    mathBlock: [[/^\s*\$\$\s*$/u, { token: 'math', next: '@pop' }], [/.*?\$\$\s*$/u, { token: 'math', next: '@pop' }], [/.+$/u, 'math']],
    htmlTag: [
      [/\/?>/u, { token: 'delimiter.html', next: '@pop' }], [/\s+/u, ''], [/([^\s"'<>/=]+)(\s*=\s*)("[^"]*"|'[^']*'|[^\s"'>]+)/u, ['attribute.name', 'delimiter.html', 'attribute.value']], [/[^\s"'<>/=]+/u, 'attribute.name'], [/</u, { token: '@rematch', next: '@pop' }], [/./u, 'attribute.value'],
    ],
    tableRow: [[/^/u, { token: '', next: '@pop' }], [/\\\|/u, 'entity.char'], [/\|/u, 'table'], ...inline('')],
    quoteLine: line('quote'),
    stA: span(/\*\*/u, 'strong', { strong: false, nestedEm: 'biI' }), stU: span(/__/u, 'strong', { strong: false, nestedEm: 'biI' }),
    emI: span(/\*/u, 'emphasis', { em: false, nestedStrong: 'bsA' }), emU: span(/_/u, 'emphasis', { em: false, nestedStrong: 'bsA' }),
    biI: span(/\*/u, 'strong.emphasis', { em: false, strong: false }), biU: span(/_/u, 'strong.emphasis', { em: false, strong: false }),
    bsA: span(/\*\*/u, 'strong.emphasis', { em: false, strong: false }), bsU: span(/__/u, 'strong.emphasis', { em: false, strong: false }), bothA: span(/\*\*\*/u, 'strong.emphasis', { em: false, strong: false }),
    mark: span(/==/u, 'mark'), strike: span(/~~/u, 'strike'),
  };
  for (let n = 1; n <= 6; n++) t['h' + n] = line('heading.h' + n);
  // ограждённые блоки кода: ``` , ```` и ~~~
  const fences = [['t', '`{3}', '`{3,}'], ['q', '`{4,}', '`{4,}'], ['w', '~{3,}', '~{3,}']];
  for (const [id, open, close] of fences) {
    for (const [lang, names] of SYNTAX_FENCES) t.root.push([new RegExp(`^\\s*(?:>\\s*)?${open}\\s*\\{?\\.?(?:${ci(names)})(?![\\w+#-]).*$`, 'u'), { token: 'code.fence', next: '@' + id + 'Lang', nextEmbedded: lang }]);
    t.root.push([new RegExp(`^\\s*${open}(?!.*\`).*$`, 'u'), { token: 'code.fence', next: '@' + id + 'Code' }]);
    t[id + 'Lang'] = [[new RegExp(`^\\s*(?:>\\s*)?${close}\\s*$`, 'u'), { token: 'code.fence', next: '@pop', nextEmbedded: '@pop' }], [/[^`~]+/u, 'code.block'], [/./u, 'code.block']];
    t[id + 'Code'] = [[new RegExp(`^\\s*${close}\\s*$`, 'u'), { token: 'code.fence', next: '@pop' }], [/.+$/u, 'code.block']];
  }
  t.root.push(
    [/^\s*(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/u, 'hr'],
    [/^\s*\$\$\s*$/u, { token: 'math', next: '@mathBlock' }], [/^\s*\$\$[^$]+$/u, { token: 'math', next: '@mathBlock' }],
    [/^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/u, 'table'], [/^\s*\|\s*:?-{2,}:?\s*\|\s*$/u, 'table'], [/^\s*\|/u, { token: 'table', next: '@tableRow' }],
    // цитата и выноска > [!note] Заголовок
    [/^(\s*(?:>\s?)+)(\[![^\]]+\][-+]?)(.*)$/u, ['quote.marker', 'callout', 'callout.title']],
    [/^(\s*(?:>\s?)+)(#{1,6}\s.*)$/u, ['quote.marker', 'heading.h3']],
    [/^(\s*(?:>\s?)+)((?:[-*+]|\d+[.)])\s)/u, ['quote.marker', { token: 'list.marker', next: '@quoteLine' }]],
    [/^\s*(?:>\s?)+/u, { token: 'quote.marker', next: '@quoteLine' }],
    // список и чек-лист
    [/^(\s*)([-*+]|\d+[.)])(\s+)(\[[^\s\]]\])(?=\s)/u, ['', 'list.marker', '', 'task.done']], [/^(\s*)([-*+]|\d+[.)])(\s+)(\[ \])(?=\s)/u, ['', 'list.marker', '', 'task']],
    [/^(\s*)([-*+]|\d+[.)])(?=\s|$)/u, ['', 'list.marker']],
    [/^(\s*\[)([^\]^]+)(\]:)(\s*)(\S+)(.*)$/u, ['markup.punctuation', 'link.text', 'markup.punctuation', '', 'link.url', 'string']],
    ...inline(''),
  );
  return { defaultToken: '', tokenPostfix: '.md', unicode: true, brackets: SYNTAX_BRACKETS, start: 'start', tokenizer: t };
}

/** Все свои разборщики: язык Monaco → правила */
function syntaxGrammars() {
  return {
    sql: syntaxSqlGrammar(), vba: syntaxVbaGrammar(), json: syntaxJsonGrammar(), css: syntaxCssGrammar(false), 'cp-css-inline': syntaxCssGrammar(true),
    javascript: syntaxJsGrammar(false), typescript: syntaxJsGrammar(true), html: syntaxHtmlGrammar(), python: syntaxPythonGrammar(), markdown: syntaxMarkdownGrammar(),
  };
}
