/* ============================================================
   Подсветка синтаксиса: группы стилей, языки, готовые темы и
   расчёт цветов — данные и чистые функции, без DOM.
   Правила разбора языков — js/lang/syntax-grammar.js,
   окно настройки — js/ui/syntax-themes.js
   ============================================================ */

/* ---------- Группы стилей ----------
   [id, подпись, раздел, наследует от, токены Monaco, классы highlight.js]
   Токен подходит группе по самому длинному совпадению частей через точку. */
const SYNTAX_GROUPS = [
  ['text', 'Обычный текст', 'Код', null, ['source', 'white', 'global', 'invalid'], ['subst']],
  ['keyword', 'Ключевое слово', 'Код', 'text', ['keyword', 'keyof', 'typeof'], ['keyword']],
  ['control', 'Управление (IF, FOR, RETURN)', 'Код', 'keyword', ['keyword.control', 'keyword.flow', 'keyword.important'], []],
  ['opword', 'Логические слова (AND, OR, IN)', 'Код', 'keyword', ['operator.word'], []],
  ['type', 'Тип данных', 'Код', 'keyword', ['type', 'attribute.type'], ['type']],
  ['class', 'Класс', 'Код', 'type', ['type.class', 'type.identifier', 'namespace', 'comment.doctype'], ['title.class_', 'title class_']],
  ['object', 'Встроенный объект (Application, window)', 'Код', 'class', ['predefined.object'], []],
  ['function', 'Функция: вызов', 'Код', 'text', ['function'], ['title', 'title.function_']],
  ['builtin', 'Встроенная функция', 'Код', 'function', ['predefined'], ['built_in']],
  ['funcdef', 'Функция: объявление', 'Код', 'function', ['function.declaration'], []],
  ['variable', 'Переменная (@x, --x, $x)', 'Код', 'text', ['variable'], ['variable', 'template-variable']],
  ['sysvar', 'Системная переменная (@@x)', 'Код', 'builtin', ['variable.predefined'], []],
  ['self', 'this, self, Me', 'Код', 'keyword', ['variable.language'], ['variable.language_']],
  ['ident', 'Имя (идентификатор)', 'Код', 'text', ['identifier', 'variable.ref'], ['params']],
  ['quoted', 'Имя в [скобках]', 'Код', 'ident', ['identifier.quoted'], []],
  ['param', 'Параметр', 'Код', 'ident', ['variable.parameter'], []],
  ['property', 'Свойство, столбец', 'Код', 'ident', ['property', 'attribute.name.scss', 'attribute.name.less'], ['property', 'attribute']],
  ['constant', 'Константа (NULL, true)', 'Код', 'keyword', ['constant', 'constants', 'constant.name', 'constant.datepart', 'global.constant'], ['literal', 'symbol']],
  ['table', 'Таблица, объект базы', 'Код', 'ident', ['entity.table'], []],
  ['alias', 'Схема, псевдоним', 'Код', 'ident', ['entity.alias'], []],
  ['temp', 'Временная таблица (#t)', 'Код', 'table', ['entity.temp'], []],
  ['string', 'Строка', 'Код', 'text', ['string', 'string.value'], ['string']],
  ['escape', 'Спецсимвол (\\n, \'\', &nbsp;)', 'Код', 'string', ['string.escape', 'entity.char', 'delimiter.interpolation'], ['char.escape_', 'char escape_']],
  ['regexp', 'Регулярное выражение', 'Код', 'string', ['regexp', 'regexp.escape'], ['regexp']],
  ['number', 'Число, дата', 'Код', 'text', ['number', 'number.hex', 'number.date', 'number.float', 'attribute.value.number'], ['number']],
  ['unit', 'Единица измерения (px, %)', 'Код', 'number', ['number.unit', 'attribute.value.unit'], []],
  ['color', 'Код цвета (#fff)', 'Код', 'number', ['number.color', 'attribute.value.hex', 'number.hex.scss'], []],
  ['comment', 'Комментарий', 'Код', 'text', ['comment', 'comment.doc'], ['comment', 'quote']],
  ['doctag', 'Метка в комментарии (@param)', 'Код', 'comment', ['comment.doctag'], ['doctag']],
  ['operator', 'Оператор', 'Код', 'text', ['operator', 'operators'], ['operator']],
  ['punct', 'Скобки, запятые', 'Код', 'text', ['delimiter', 'delimiter.curly', 'delimiter.square', 'delimiter.parenthesis'], ['punctuation']],
  ['directive', 'Директива (GO, #If, @media)', 'Код', 'keyword', ['keyword.directive', 'annotation', 'tag.python'], ['meta']],
  ['meta', 'Служебная строка (DOCTYPE, Attribute)', 'Код', 'comment', ['meta', 'metatag'], ['meta-string']],
  ['label', 'Метка (GOTO)', 'Код', 'directive', ['label'], []],
  ['key', 'Ключ JSON, YAML', 'Код', 'property', ['string.key', 'key', 'type.yaml'], ['attr']],
  ['tag', 'Тег', 'Разметка и стили', 'keyword', ['tag'], ['tag', 'name', 'selector-tag']],
  ['tagbr', 'Скобки тега < >', 'Разметка и стили', 'tag', ['delimiter.html', 'delimiter.xml', 'delimiter.angle'], []],
  ['attr', 'Атрибут', 'Разметка и стили', 'property', ['attribute.name'], ['selector-attr']],
  ['value', 'Значение атрибута, свойства', 'Разметка и стили', 'string', ['attribute.value', 'string.url'], ['link']],
  ['selclass', 'Селектор .класс', 'Разметка и стили', 'tag', ['selector.class', 'tag.class'], ['selector-class']],
  ['selid', 'Селектор #id', 'Разметка и стили', 'selclass', ['selector.id', 'tag.id'], ['selector-id']],
  ['pseudo', 'Псевдокласс (:hover)', 'Разметка и стили', 'selclass', ['selector.pseudo'], ['selector-pseudo']],
  ['h1', 'Заголовок 1', 'Markdown', 'keyword', ['heading', 'heading.h1'], ['section']],
  ['h2', 'Заголовок 2', 'Markdown', 'h1', ['heading.h2'], []],
  ['h3', 'Заголовок 3', 'Markdown', 'h2', ['heading.h3'], []],
  ['h4', 'Заголовок 4', 'Markdown', 'h3', ['heading.h4'], []],
  ['h5', 'Заголовок 5', 'Markdown', 'h4', ['heading.h5'], []],
  ['h6', 'Заголовок 6', 'Markdown', 'h5', ['heading.h6'], []],
  ['bold', 'Жирный', 'Markdown', 'text', ['strong'], ['strong']],
  ['italic', 'Курсив', 'Markdown', 'text', ['emphasis'], ['emphasis']],
  ['bolditalic', 'Жирный курсив', 'Markdown', 'bold', ['strong.emphasis'], []],
  ['strike', 'Зачёркнутый', 'Markdown', 'comment', ['strike'], ['deletion']],
  ['mark', 'Выделение ==текст==', 'Markdown', 'text', ['mark'], ['addition']],
  ['code', 'Код в строке', 'Markdown', 'string', ['code', 'code.inline', 'code.block'], ['code']],
  ['fence', 'Граница блока кода ```', 'Markdown', 'markup', ['code.fence'], []],
  ['link', 'Ссылка: текст', 'Markdown', 'function', ['link', 'link.text'], []],
  ['url', 'Ссылка: адрес', 'Markdown', 'link', ['link.url'], []],
  ['wikilink', 'Вики-ссылка [[…]]', 'Markdown', 'link', ['link.wiki'], []],
  ['hashtag', 'Тег #тема', 'Markdown', 'type', ['tag.hash'], []],
  ['list', 'Маркер списка', 'Markdown', 'keyword', ['list', 'list.marker'], ['bullet']],
  ['task', 'Чекбокс [ ]', 'Markdown', 'list', ['task'], []],
  ['taskdone', 'Чекбокс [x]', 'Markdown', 'task', ['task.done'], []],
  ['quote', 'Цитата', 'Markdown', 'comment', ['quote'], []],
  ['callout', 'Выноска [!note]', 'Markdown', 'h1', ['callout', 'callout.title'], []],
  ['mdtable', 'Линии таблицы, черта', 'Markdown', 'markup', ['table', 'hr'], []],
  ['footnote', 'Сноска [^1]', 'Markdown', 'url', ['footnote'], []],
  ['math', 'Формула $…$', 'Markdown', 'number', ['math'], ['formula']],
  ['front', 'Граница свойств ---', 'Markdown', 'markup', ['meta.frontmatter'], []],
  ['markup', 'Знаки разметки ** [ ]', 'Markdown', 'comment', ['markup', 'markup.punctuation', 'quote.marker'], []],
].map(([id, label, section, from, tokens, hljs]) => ({ id, label, section, from, tokens, hljs }));
const SYNTAX_GROUP = Object.fromEntries(SYNTAX_GROUPS.map(g => [g.id, g]));
/** Приглушённые по смыслу группы: им достаточно контраста 3:1, остальным — 4,5:1 */
const SYNTAX_MUTED = new Set(['comment', 'doctag', 'punct', 'tagbr', 'meta', 'markup', 'fence', 'mdtable', 'front', 'strike', 'quote', 'operator']);

/** Цвета самого редактора, которые тоже можно менять: «Стили и подсветка» → «Редактор» */
const SYNTAX_UI = [
  { id: 'bg', label: 'Фон редактора' }, { id: 'fg', label: 'Цвет текста' }, { id: 'line', label: 'Текущая строка' }, { id: 'sel', label: 'Выделение' }, { id: 'ln', label: 'Номера строк' },
  { id: 'lnOn', label: 'Номер текущей строки' }, { id: 'gutter', label: 'Фон номеров строк' }, { id: 'cursor', label: 'Курсор' }, { id: 'brBg', label: 'Парная скобка: фон' }, { id: 'brBd', label: 'Парная скобка: рамка' },
  { id: 'word', label: 'Одинаковые слова' }, { id: 'guide', label: 'Линии отступов' },
];

/* ---------- Языки ---------- */
const SYNTAX_LANGS = [
  { id: 'sql', label: 'SQL', monaco: 'sql', post: ['sql'], groups: 'keyword control opword type builtin function funcdef table alias temp property ident quoted variable sysvar string escape number constant operator punct comment directive label' },
  { id: 'md', label: 'Markdown', monaco: 'markdown', post: ['md'], groups: 'text h1 h2 h3 h4 h5 h6 bold italic bolditalic strike mark code fence link url wikilink hashtag list task taskdone quote callout mdtable footnote math key front markup tag attr value comment escape' },
  { id: 'html', label: 'HTML', monaco: 'html', post: ['html'], groups: 'text tag tagbr attr value escape comment meta' },
  { id: 'css', label: 'CSS', monaco: 'css', post: ['css', 'scss', 'less'], groups: 'tag selclass selid pseudo attr property value number unit color builtin variable string directive control funcdef operator punct comment' },
  { id: 'js', label: 'JavaScript / TypeScript', monaco: 'javascript', post: ['js', 'ts'], groups: 'keyword control function funcdef class object ident param property self constant string escape regexp number operator punct type directive comment doctag' },
  { id: 'json', label: 'JSON', monaco: 'json', post: ['json'], groups: 'key string escape number constant punct comment' },
  { id: 'vba', label: 'VBA', monaco: 'vba', post: ['vba'], groups: 'keyword control opword type class object builtin function funcdef ident param property self constant string escape number operator punct directive meta label comment' },
  { id: 'python', label: 'Python', monaco: 'python', post: ['python'], groups: 'keyword control opword type class builtin function funcdef ident property self constant string escape number operator punct directive comment' },
  { id: 'xml', label: 'XML', monaco: 'xml', post: ['xml'], groups: 'text tag tagbr attr value escape meta comment' },
  { id: 'yaml', label: 'YAML', monaco: 'yaml', post: ['yaml'], groups: 'key string number keyword class operator punct comment' },
].map(l => Object.assign(l, { groups: l.groups.split(' ') }));
const SYNTAX_LANG = Object.fromEntries(SYNTAX_LANGS.map(l => [l.id, l]));
const SYNTAX_POST = Object.fromEntries(SYNTAX_LANGS.flatMap(l => l.post.map(p => [p, l.id])));
/** Языки со своими разборщиками: их раскраска доступна сразу, без догрузки */
const SYNTAX_OWN = new Set(['sql', 'vba', 'json', 'css', 'javascript', 'typescript', 'html', 'python', 'markdown']);
/** Имя языка из ```…``` → язык Monaco ('' — неизвестен) */
function syntaxLangOf(name) {
  const n = String(name || '').toLowerCase();
  for (const [lang, names] of SYNTAX_FENCES) if (new RegExp('^(?:' + names + ')$').test(n)) return lang;
  return '';
}

const SYNTAX_TOKENS = Object.fromEntries(SYNTAX_GROUPS.flatMap(g => g.tokens.map(t => [t, g.id])));
const _syntaxGroupCache = new Map();
/** 'keyword.control.sql' → { group: 'control', lang: 'sql' } — по самому длинному известному началу, как в теме Monaco */
function syntaxGroupOf(type) {
  let r = _syntaxGroupCache.get(type);
  if (r) return r;
  const p = String(type || '').split('.');
  let group = 'text';
  for (let n = p.length; n > 0; n--) { const g = SYNTAX_TOKENS[p.slice(0, n).join('.')]; if (g) { group = g; break; } }
  r = { group, lang: SYNTAX_POST[p[p.length - 1]] || '' };
  _syntaxGroupCache.set(type, r);
  return r;
}

/* ---------- Цвет ---------- */
const syntaxIsHex = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const syntaxRgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const syntaxHex = rgb => '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** Смешать: доля k цвета b поверх a */
function syntaxMix(a, b, k) { const x = syntaxRgb(a), y = syntaxRgb(b); return syntaxHex(x.map((v, i) => v + (y[i] - v) * k)); }
function syntaxLum(c) { const [r, g, b] = syntaxRgb(c).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; }
/** Контраст двух цветов по WCAG: от 1 до 21 */
function syntaxContrast(a, b) { const x = syntaxLum(a), y = syntaxLum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
/** Сделать цвет читаемым на фоне: сдвигаем к белому или чёрному ровно настолько, чтобы хватило контраста */
function syntaxReadable(c, bg, min) {
  if (syntaxContrast(c, bg) >= min) return c;
  const to = syntaxLum(bg) < .18 ? '#ffffff' : '#000000';
  for (let k = .03; k < 1; k += .03) { const x = syntaxMix(c, to, k); if (syntaxContrast(x, bg) >= min) return x; }
  return to;
}

/* ---------- Стили ----------
   Короткая запись в темах: 'RRGGBB bius /RRGGBB' — цвет, жирный/курсив/подчёркнутый/зачёркнутый, фон */
function syntaxStyle(v) {
  if (!v) return null;
  const st = {};
  if (typeof v === 'string') {
    for (const p of v.split(' ')) {
      if (/^\/[0-9a-f]{6}$/i.test(p)) st.bg = '#' + p.slice(1).toLowerCase();
      else if (/^[0-9a-f]{6}$/i.test(p)) st.fg = '#' + p.toLowerCase();
      else for (const f of p) st[f] = true;
    }
    return st;
  }
  for (const k of ['fg', 'bg']) if (syntaxIsHex(v[k])) st[k] = v[k].toLowerCase();
  if (v.bg === '') st.bg = '';
  for (const k of ['b', 'i', 'u', 's']) if (typeof v[k] === 'boolean') st[k] = v[k];
  return st;
}

/* ---------- Готовые темы ----------
   s — стили групп, lang — отличия для языка, ui — цвета редактора.
   Цвета взяты из исходных тем; недостающий контраст добавляет syntaxReadable. */
const SYNTAX_THEMES = [
  {
    id: 'npp', name: 'Notepad++', dark: false,
    ui: { bg: '#ffffff', fg: '#000000', line: '#e8e8ff', sel: '#c0c0c0', ln: '#808080', lnOn: '#000000', gutter: '#e4e4e4', cursor: '#8000ff', brBg: '#ffffff', brBd: '#ff0000', word: '#b8f7b8', guide: '#dcdcdc' },
    s: {
      keyword: '0000FF b', type: '8000FF', function: '000000', builtin: 'C000C0', funcdef: '000000 b', variable: '804000', constant: '0000FF b', string: '808080', escape: '808080 b', regexp: '804000',
      number: 'FF8000', comment: '008000', doctag: '008080 b', operator: '000080 b', punct: '000080 b', directive: '804000', meta: '808080', label: 'FF8000 b', key: '8000FF', table: '000000', temp: '804000',
      property: '000000', object: '8000FF', tag: '0000FF', tagbr: '0000FF', attr: 'FF0000', value: '8000FF b', selclass: 'FF0000', selid: '0080FF', pseudo: 'FF8000', unit: 'FF8000',
      h1: '0000FF b', h2: '8000FF b', h3: '008080 b', h4: '804000 b', bold: '000000 b', italic: '000000 i', bolditalic: '000000 bi', strike: '808080 s', mark: '000000 /FFFF80', code: '804000', link: '0000FF', url: '0080FF u',
      hashtag: '008080 b', list: 'FF0000 b', quote: '008000 i', callout: 'FF8000 b', markup: '808080', math: '8000FF',
    },
    lang: { css: { property: '8080C0 b', value: '000000', builtin: '8000FF', variable: '804000' }, json: { string: '800000', constant: '18AF8A b' }, html: { escape: '000000 i /FEFDE0' } },
    brackets: ['#000080', '#8000ff', '#804000'],
  },
  {
    id: 'npp-dark', name: 'Notepad++ тёмная', dark: true,
    ui: { bg: '#3f3f3f', fg: '#dcdccc', line: '#4a4a4a', sel: '#585858', ln: '#8a8a8a', lnOn: '#c5c5c5', gutter: '#454545', cursor: '#ffffff', brBg: '#5a5a2a', brBd: '#dfc47d', word: '#5a5f45', guide: '#565656' },
    s: {
      keyword: 'DFC47D b', type: 'CEDF99', function: 'DCDCCC', builtin: 'EFEF8F', funcdef: 'EFEF8F b', variable: 'E3CEAB', constant: 'BFEBBF', string: 'CC9393', escape: 'DCA3A3 b', regexp: 'DFAF8F', number: '8CD0D3',
      comment: '7F9F7F', doctag: '9FC59F b', operator: '9F9D6D b', punct: '9F9D6D', directive: 'FFCFAF', meta: 'A0A0A0', label: 'FFCFAF b', key: 'E3CEAB', table: 'CEDF99', temp: 'FFCFAF', property: 'DCDCCC', object: 'BFEBBF',
      tag: 'E3CEAB', tagbr: '9F9D6D', attr: 'DFDFDF', value: 'C89191', selclass: 'EFEF8F', selid: 'FFCFAF', pseudo: 'CEDF99', h1: 'EFEF8F b', h2: 'DFC47D b', h3: 'E3CEAB b', bold: 'FFFFFF b', italic: 'DCDCCC i', bolditalic: 'FFFFFF bi', strike: 'A0A0A0 s', mark: 'FFFFFF /5F5F2A',
      code: 'CC9393', link: '8CD0D3', url: '8CD0D3 u', hashtag: 'CEDF99', list: 'DFC47D b', quote: '9FC59F i', callout: 'FFCFAF b', markup: '9A9A8A', math: 'BFEBBF',
    },
    lang: { css: { property: 'DFDFDF' } }, brackets: ['#dfc47d', '#cedf99', '#8cd0d3'],
  },
  {
    id: 'cp-dark', name: 'CodePad тёмная', dark: true,
    ui: { bg: '#181a1f', fg: '#d4d8df', line: '#22262e', sel: '#2c4a78', ln: '#5a6172', lnOn: '#b3bac6', gutter: '#181a1f', cursor: '#d8dce3', brBg: '#3a4a6a', brBd: '#5a7ab8', word: '#2f3b4c', guide: '#2a2f38' },
    s: {
      keyword: '569CD6 b', control: 'C586C0 b', opword: '7CB2E0', type: '4EC9B0', class: '4EC9B0', object: '6FD3C0', function: 'DCDCAA', builtin: 'D7A0F5', funcdef: 'DCDCAA b', variable: '9CDCFE', sysvar: 'D7A0F5 i', self: '569CD6 i', ident: 'D4D8DF', quoted: 'C8CDD6',
      param: '9CDCFE', property: '9CDCFE', constant: '4FC1FF', table: 'E5C07B', alias: 'A9C7A0', temp: 'F0A45D', string: 'CE9178', escape: 'D7BA7D', regexp: 'D16969', number: 'B5CEA8', unit: '8FBF9A', comment: '6A9955 i', doctag: '8DB97B b', operator: 'A9B1BD', punct: 'A9B1BD',
      directive: 'E08ED0', meta: '7F848E i', label: 'DCDCAA b', key: '9CDCFE', tag: '569CD6', tagbr: '7F8896', attr: '9CDCFE', value: 'CE9178', selclass: 'D7BA7D', selid: 'E5A05B', pseudo: 'C586C0',
      h1: '6CB6FF b', h2: '7FD1C7 b', h3: 'DCB67A b', h4: 'C9A5F0 b', h5: '9CDCFE b', h6: 'A9B1BD b', bold: 'FFFFFF b', italic: 'E6D9B8 i', bolditalic: 'FFFFFF bi', strike: '8A919D s', mark: 'FFF3C4 /5A4A12', code: 'E8A87C', link: '6CB6FF', url: '7F9FC4 u',
      wikilink: 'B79CF5', hashtag: '4EC9B0', list: 'F0A45D b', taskdone: '6FBF73 b', quote: 'A5B0A0 i', callout: 'E5C07B b', markup: '6F7787', footnote: 'C586C0', math: 'B5CEA8',
    },
    lang: { css: { value: 'D9A58C' } }, brackets: ['#ffd700', '#da70d6', '#179fff'],
  },
  {
    id: 'cp-light', name: 'CodePad светлая', dark: false,
    ui: { bg: '#ffffff', fg: '#1d2127', line: '#f3f6fb', sel: '#cfe0fb', ln: '#98a0ae', lnOn: '#3a4150', gutter: '#ffffff', cursor: '#1d2127', brBg: '#dbe7fb', brBd: '#8fb0e8', word: '#e4ecd8', guide: '#e6e9ee' },
    s: {
      keyword: '0033CC b', control: 'A300C4 b', opword: '3A5BC7', type: '267F99', class: '267F99', object: '1E7F7A', function: '795E26', builtin: 'B4009E', funcdef: '795E26 b', variable: '0B5FA5', sysvar: 'B4009E i', self: '0033CC i', ident: '1D2127', quoted: '343A46',
      param: '0B5FA5', property: '0B5FA5', constant: '0070C1', table: '8A4B08', alias: '4C6B3C', temp: 'B25400', string: 'A31515', escape: 'D1242F', regexp: '811F3F', number: '098658', unit: '3E8E6B', comment: '008000 i', doctag: '00664D b', operator: '555555', punct: '555555',
      directive: 'AF00DB', meta: '7A7A7A i', label: '795E26 b', key: '0451A5', tag: '800000', tagbr: '8A6A6A', attr: 'C7391F', value: '0A3FD1', selclass: '800000', selid: 'A6480A', pseudo: 'A300C4',
      h1: '0B4FB3 b', h2: '0F766E b', h3: '9A5B00 b', h4: '7C3AB8 b', h5: '0B5FA5 b', h6: '555555 b', bold: '000000 b', italic: '4A3A10 i', bolditalic: '000000 bi', strike: '7A7A7A s', mark: '1D2127 /FFF0A6', code: 'A8430F', link: '0B5FD0', url: '4F6F9F u',
      wikilink: '7C3AED', hashtag: '0F766E', list: 'C2410C b', taskdone: '1A7F37 b', quote: '55705A i', callout: '9A5B00 b', markup: '8A919D', footnote: 'A300C4', math: '098658',
    },
    lang: { css: { property: 'C7391F', value: '0451A5' } }, brackets: ['#0431fa', '#319331', '#7b3814'],
  },
  {
    id: 'vs-dark', name: 'VS Code Dark+', dark: true,
    ui: { bg: '#1e1e1e', fg: '#d4d4d4', line: '#2a2d2e', sel: '#264f78', ln: '#858585', lnOn: '#c6c6c6', gutter: '#1e1e1e', cursor: '#aeafad', brBg: '#2f4a33', brBd: '#888888', word: '#404a52', guide: '#404040' },
    s: {
      keyword: '569CD6', control: 'C586C0', type: '4EC9B0', function: 'DCDCAA', variable: '9CDCFE', ident: '9CDCFE', property: '9CDCFE', self: '569CD6', constant: '569CD6', string: 'CE9178', escape: 'D7BA7D', regexp: 'D16969', number: 'B5CEA8', comment: '6A9955', doctag: '569CD6',
      operator: 'D4D4D4', punct: 'D4D4D4', directive: 'C586C0', meta: '569CD6', label: 'C8C8C8', key: '9CDCFE', table: '4EC9B0', alias: '9CDCFE', temp: 'D7BA7D', tag: '569CD6', tagbr: '808080', attr: '9CDCFE', value: 'CE9178', selclass: 'D7BA7D',
      h1: '569CD6 b', bold: '569CD6 b', italic: 'C586C0 i', bolditalic: '569CD6 bi', strike: '9A9A9A s', mark: 'FFFFFF /5A4B12', code: 'CE9178', link: 'CE9178', url: '3794FF u', wikilink: '3794FF', hashtag: '4EC9B0', list: '6796E6', quote: '6A9955', callout: 'D7BA7D b', markup: '808080', math: 'B5CEA8',
    },
    lang: {}, brackets: ['#ffd700', '#da70d6', '#179fff'],
  },
  {
    id: 'vs-light', name: 'VS Code Light+', dark: false,
    ui: { bg: '#ffffff', fg: '#000000', line: '#f5f5f5', sel: '#add6ff', ln: '#237893', lnOn: '#0b216f', gutter: '#ffffff', cursor: '#000000', brBg: '#dbeedd', brBd: '#b9b9b9', word: '#e3e9ec', guide: '#d8d8d8' },
    s: {
      keyword: '0000FF', control: 'AF00DB', type: '267F99', function: '795E26', variable: '001080', ident: '001080', property: '001080', self: '0000FF', constant: '0000FF', string: 'A31515', escape: 'EE0000', regexp: '811F3F', number: '098658', comment: '008000', doctag: '0000FF', operator: '000000', punct: '000000',
      directive: 'AF00DB', meta: '800000', label: '000000', key: '0451A5', table: '267F99', alias: '001080', temp: '795E26', tag: '800000', tagbr: '800000', attr: 'E50000', value: '0000FF', selclass: '800000',
      h1: '800000 b', bold: '000080 b', italic: '800080 i', bolditalic: '000080 bi', strike: '707070 s', mark: '000000 /FFF3A3', code: '800000', link: 'A31515', url: '0066BF u', wikilink: '0066BF', hashtag: '267F99', list: '0451A5', quote: '0451A5', callout: '795E26 b', markup: '808080', math: '098658',
    },
    lang: { css: { property: 'E50000', value: '0451A5' } }, brackets: ['#0431fa', '#319331', '#7b3814'],
  },
  {
    id: 'gh-light', name: 'GitHub светлая', dark: false,
    ui: { bg: '#ffffff', fg: '#1f2328', line: '#f6f8fa', sel: '#bbdfff', ln: '#8c959f', lnOn: '#1f2328', gutter: '#ffffff', cursor: '#0969da', brBg: '#dafbe1', brBd: '#4ac26b', word: '#e6f0dc', guide: '#d8dee4' },
    s: {
      keyword: 'CF222E', type: 'CF222E', class: '953800', object: '0550AE', function: '8250DF', builtin: '8250DF', variable: '953800', ident: '1F2328', property: '0550AE', self: '0550AE', constant: '0550AE', string: '0A3069', escape: 'CF222E', regexp: '116329', number: '0550AE', comment: '59636E', operator: '0550AE', punct: '1F2328',
      directive: 'CF222E', meta: '59636E', label: '953800', key: '116329', table: '953800', alias: '1F2328', temp: '953800 b', tag: '116329', tagbr: '1F2328', attr: '0550AE', value: '0A3069', selclass: '0550AE', selid: '0550AE', pseudo: '8250DF',
      h1: '0550AE b', bold: '1F2328 b', italic: '1F2328 i', bolditalic: '1F2328 bi', strike: '82071E s', mark: '1F2328 /FFF8C5', code: '0550AE', link: '0A3069 u', url: '0969DA', hashtag: '8250DF', list: '953800', quote: '116329', callout: '9A6700 b', markup: '6E7781', math: '8250DF',
    },
    lang: { css: { property: '0550AE', value: '0550AE', number: '0550AE', unit: 'CF222E' } }, brackets: ['#0969da', '#1a7f37', '#9a6700'],
  },
  {
    id: 'gh-dark', name: 'GitHub тёмная', dark: true,
    ui: { bg: '#0d1117', fg: '#e6edf3', line: '#161b22', sel: '#1f4a7d', ln: '#6e7681', lnOn: '#e6edf3', gutter: '#0d1117', cursor: '#2f81f7', brBg: '#17402a', brBd: '#3fb950', word: '#2b3a2a', guide: '#21262d' },
    s: {
      keyword: 'FF7B72', type: 'FF7B72', class: 'FFA657', object: '79C0FF', function: 'D2A8FF', variable: 'FFA657', ident: 'E6EDF3', property: '79C0FF', self: '79C0FF', constant: '79C0FF', string: 'A5D6FF', escape: 'FF7B72', regexp: '7EE787', number: '79C0FF', comment: '8B949E', operator: '79C0FF', punct: 'E6EDF3',
      directive: 'FF7B72', meta: '8B949E', label: 'FFA657', key: '7EE787', table: 'FFA657', alias: 'E6EDF3', temp: 'FFA657 b', tag: '7EE787', tagbr: 'E6EDF3', attr: '79C0FF', value: 'A5D6FF', selclass: '79C0FF', pseudo: 'D2A8FF',
      h1: '79C0FF b', bold: 'E6EDF3 b', italic: 'E6EDF3 i', bolditalic: 'E6EDF3 bi', strike: 'FFA198 s', mark: 'E6EDF3 /5A4500', code: '79C0FF', link: 'A5D6FF u', url: '58A6FF', hashtag: 'D2A8FF', list: 'FFA657', quote: '7EE787', callout: 'D29922 b', markup: '8B949E', math: 'D2A8FF',
    },
    lang: { css: { value: '79C0FF', unit: 'FF7B72' } }, brackets: ['#79c0ff', '#56d364', '#e3b341'],
  },
  {
    id: 'one-dark', name: 'One Dark', dark: true,
    ui: { bg: '#282c34', fg: '#abb2bf', line: '#2f343e', sel: '#3e4f6e', ln: '#5c6577', lnOn: '#abb2bf', gutter: '#282c34', cursor: '#528bff', brBg: '#3f4a5e', brBd: '#61afef', word: '#3d4a45', guide: '#3b4048' },
    s: {
      keyword: 'C678DD', type: 'E5C07B', function: '61AFEF', builtin: '56B6C2', variable: 'E06C75', ident: 'ABB2BF', property: 'E06C75', self: 'E5C07B', constant: 'D19A66', string: '98C379', escape: '56B6C2', regexp: '98C379', number: 'D19A66', comment: '7F848E i', operator: '56B6C2', punct: 'ABB2BF',
      directive: 'C678DD', meta: '7F848E', label: 'E5C07B', key: 'E06C75', table: 'E5C07B', alias: 'ABB2BF', temp: 'D19A66', tag: 'E06C75', tagbr: 'ABB2BF', attr: 'D19A66', value: '98C379', selclass: 'D19A66', selid: '61AFEF', pseudo: '56B6C2',
      h1: 'E06C75 b', bold: 'D19A66 b', italic: 'C678DD i', bolditalic: 'D19A66 bi', strike: '7F848E s', mark: 'E5C07B /4B4630', code: '98C379', link: '61AFEF', url: 'C678DD u', hashtag: '56B6C2', list: 'E06C75', quote: '7F848E i', callout: 'E5C07B b', markup: '7F848E', math: 'D19A66',
    },
    lang: { css: { property: 'ABB2BF', value: 'D19A66' } }, brackets: ['#d19a66', '#c678dd', '#56b6c2'],
  },
  {
    id: 'dracula', name: 'Dracula', dark: true,
    ui: { bg: '#282a36', fg: '#f8f8f2', line: '#343746', sel: '#44475a', ln: '#6272a4', lnOn: '#f8f8f2', gutter: '#282a36', cursor: '#f8f8f0', brBg: '#44475a', brBd: '#ffb86c', word: '#3f4a52', guide: '#424450' },
    s: {
      keyword: 'FF79C6', type: '8BE9FD i', class: '8BE9FD', function: '50FA7B', builtin: '8BE9FD', variable: 'FFB86C', ident: 'F8F8F2', property: 'F8F8F2', self: 'BD93F9 i', constant: 'BD93F9', string: 'F1FA8C', escape: 'FF79C6', regexp: 'FF5555', number: 'BD93F9', comment: '6272A4', operator: 'FF79C6', punct: 'F8F8F2',
      directive: 'FF79C6', meta: '8A93B8', label: 'FFB86C', key: '8BE9FD', table: '8BE9FD', alias: 'F8F8F2', temp: 'FFB86C', tag: 'FF79C6', tagbr: 'F8F8F2', attr: '50FA7B', value: 'F1FA8C', selclass: '50FA7B',
      h1: 'BD93F9 b', bold: 'FFB86C b', italic: 'F1FA8C i', bolditalic: 'FFB86C bi', strike: '8A93B8 s', mark: 'F8F8F2 /5F5A2A', code: '50FA7B', link: 'FF79C6', url: '8BE9FD u', hashtag: '8BE9FD', list: '8BE9FD', quote: 'F1FA8C i', callout: 'FFB86C b', markup: '7E88AE', math: 'BD93F9',
    },
    lang: { css: { property: '8BE9FD', value: 'F8F8F2', builtin: '50FA7B' } }, brackets: ['#ff79c6', '#8be9fd', '#ffb86c'],
  },
  {
    id: 'monokai', name: 'Monokai', dark: true,
    ui: { bg: '#272822', fg: '#f8f8f2', line: '#34352d', sel: '#49483e', ln: '#90908a', lnOn: '#c2c2bf', gutter: '#272822', cursor: '#f8f8f0', brBg: '#49483e', brBd: '#a6e22e', word: '#4a4a35', guide: '#464741' },
    s: {
      keyword: 'F92672', type: '66D9EF i', class: 'A6E22E', object: '66D9EF', function: 'A6E22E', builtin: '66D9EF', variable: 'FD971F', ident: 'F8F8F2', property: 'F8F8F2', self: 'FD971F i', constant: 'AE81FF', string: 'E6DB74', escape: 'AE81FF', regexp: 'E6DB74', number: 'AE81FF', comment: '88846F', operator: 'F92672', punct: 'F8F8F2',
      directive: 'F92672', meta: '9C9880', label: 'E6DB74', key: '66D9EF', table: 'A6E22E', alias: 'F8F8F2', temp: 'FD971F', tag: 'F92672', tagbr: 'F8F8F2', attr: 'A6E22E', value: 'E6DB74', selclass: 'A6E22E', selid: 'FD971F', pseudo: '66D9EF',
      h1: 'A6E22E b', bold: '66D9EF b', italic: 'E6DB74 i', bolditalic: '66D9EF bi', strike: '9C9880 s', mark: '272822 /E6DB74', code: 'FD971F', link: '66D9EF', url: 'AE81FF u', hashtag: 'FD971F', list: 'F92672', quote: 'A8A48E i', callout: 'FD971F b', markup: '8A866F', math: 'AE81FF',
    },
    lang: { css: { property: '66D9EF i', value: 'E6DB74' } }, brackets: ['#f92672', '#66d9ef', '#a6e22e'],
  },
  {
    id: 'nord', name: 'Nord', dark: true,
    ui: { bg: '#2e3440', fg: '#d8dee9', line: '#3b4252', sel: '#434c5e', ln: '#65718a', lnOn: '#d8dee9', gutter: '#2e3440', cursor: '#d8dee9', brBg: '#4c566a', brBd: '#88c0d0', word: '#44525e', guide: '#434c5e' },
    s: {
      keyword: '81A1C1', type: '8FBCBB', function: '88C0D0', variable: 'D8DEE9', sysvar: 'B48EAD', ident: 'D8DEE9', property: 'D8DEE9', constant: '81A1C1', string: 'A3BE8C', escape: 'EBCB8B', regexp: 'EBCB8B', number: 'B48EAD', comment: '7B88A1 i', operator: '81A1C1', punct: 'ECEFF4', directive: '5E81AC b', meta: '7B88A1', label: 'EBCB8B',
      key: '8FBCBB', table: '8FBCBB', alias: 'D8DEE9', temp: 'D08770', tag: '81A1C1', attr: '8FBCBB', value: 'A3BE8C', selclass: '8FBCBB', selid: '8FBCBB b', pseudo: '88C0D0', h1: '88C0D0 b', bold: 'ECEFF4 b', italic: 'E5E9F0 i', bolditalic: 'ECEFF4 bi', strike: '7B88A1 s', mark: 'ECEFF4 /6A5D3A', code: '8FBCBB', link: '88C0D0', url: '81A1C1 u',
      wikilink: 'B48EAD', hashtag: 'EBCB8B', list: '81A1C1 b', quote: 'A3AEC2 i', callout: 'EBCB8B b', markup: '7B88A1', math: 'B48EAD',
    },
    lang: { sql: { variable: 'EBCB8B' }, css: { value: 'D8DEE9' } }, brackets: ['#88c0d0', '#b48ead', '#ebcb8b'],
  },
  {
    id: 'solarized-light', name: 'Solarized светлая', dark: false,
    ui: { bg: '#fdf6e3', fg: '#586e75', line: '#eee8d5', sel: '#ddd6c1', ln: '#93a1a1', lnOn: '#586e75', gutter: '#fdf6e3', cursor: '#657b83', brBg: '#eee8d5', brBd: '#b58900', word: '#e6e3b8', guide: '#e4dcc4' },
    s: {
      keyword: '859900', control: '859900 b', type: 'B58900', function: '268BD2', variable: '268BD2', ident: '586E75', property: '268BD2', self: '268BD2', constant: '2AA198', string: '2AA198', escape: 'CB4B16', regexp: 'DC322F', number: 'D33682', comment: '93A1A1 i', operator: '859900', punct: '586E75', directive: 'CB4B16', meta: '93A1A1', label: 'B58900 b',
      key: '268BD2', table: 'B58900', alias: '586E75', temp: 'CB4B16', tag: '268BD2', tagbr: '93A1A1', attr: 'B58900', value: '2AA198', selclass: '268BD2', selid: 'CB4B16', pseudo: '6C71C4', h1: 'CB4B16 b', h2: 'B58900 b', h3: '268BD2 b', bold: '073642 b', italic: '586E75 i', bolditalic: '073642 bi', strike: '93A1A1 s', mark: '073642 /F3E08A',
      code: '2AA198', link: '268BD2', url: '6C71C4 u', wikilink: '6C71C4', hashtag: 'D33682', list: 'DC322F b', quote: '859900 i', callout: 'CB4B16 b', markup: '93A1A1', math: 'D33682',
    },
    lang: { css: { property: '859900', value: '2AA198' } }, brackets: ['#cb4b16', '#268bd2', '#6c71c4'],
  },
  {
    id: 'solarized-dark', name: 'Solarized тёмная', dark: true,
    ui: { bg: '#002b36', fg: '#93a1a1', line: '#073642', sel: '#0f4b5b', ln: '#586e75', lnOn: '#93a1a1', gutter: '#002b36', cursor: '#93a1a1', brBg: '#0b4a55', brBd: '#b58900', word: '#1a4a45', guide: '#0d4250' },
    s: {
      keyword: '859900', control: '859900 b', type: 'B58900', function: '268BD2', variable: '268BD2', ident: '93A1A1', property: '268BD2', self: '268BD2', constant: '2AA198', string: '2AA198', escape: 'CB4B16', regexp: 'DC322F', number: 'D33682', comment: '586E75 i', operator: '859900', punct: '93A1A1', directive: 'CB4B16', meta: '657B83', label: 'B58900 b',
      key: '268BD2', table: 'B58900', alias: '93A1A1', temp: 'CB4B16', tag: '268BD2', tagbr: '586E75', attr: 'B58900', value: '2AA198', selclass: '268BD2', selid: 'CB4B16', pseudo: '6C71C4', h1: 'CB4B16 b', h2: 'B58900 b', h3: '268BD2 b', bold: 'EEE8D5 b', italic: '93A1A1 i', bolditalic: 'EEE8D5 bi', strike: '657B83 s', mark: 'FDF6E3 /5A4C00',
      code: '2AA198', link: '268BD2', url: '6C71C4 u', wikilink: '6C71C4', hashtag: 'D33682', list: 'DC322F b', quote: '859900 i', callout: 'CB4B16 b', markup: '657B83', math: 'D33682',
    },
    lang: { css: { property: '859900', value: '2AA198' } }, brackets: ['#cb4b16', '#268bd2', '#6c71c4'],
  },
  {
    id: 'ssms', name: 'SQL Server Management Studio', dark: false,
    ui: { bg: '#ffffff', fg: '#000000', line: '#f0f4fa', sel: '#99c9ef', ln: '#2b91af', lnOn: '#1a5f73', gutter: '#ffffff', cursor: '#000000', brBg: '#c9c9c9', brBd: '#9a9a9a', word: '#e0eccf', guide: '#dcdcdc' },
    s: {
      keyword: '0000FF', opword: '808080', type: '0000FF', class: '2B91AF', object: '2B91AF', function: '000000', builtin: 'FF00FF', funcdef: '000000', variable: '000000', sysvar: 'FF00FF', constant: '808080', string: 'FF0000', escape: 'FF0000', regexp: '800000', number: '000000', comment: '008000', doctag: '808080', operator: '808080', punct: '808080',
      directive: '0000FF', meta: '808080', label: '000000', key: '2E75B6', table: '000000', temp: '000000', tag: '800000', tagbr: '0000FF', attr: 'FF0000', value: '0000FF', selclass: '800000', h1: '0000FF b', h2: '2B91AF b', bold: '000000 b', italic: '000000 i', bolditalic: '000000 bi', strike: '808080 s', mark: '000000 /FFF29D', code: 'A31515', link: '0000FF u', url: '2B91AF',
      hashtag: '2B91AF', list: '0000FF b', quote: '008000', callout: 'C05000 b', markup: '808080', math: '800080',
    },
    lang: { js: { constant: '0000FF', string: 'A31515', escape: 'A31515' }, json: { constant: '0000FF', string: 'A31515' }, vba: { string: 'A31515', constant: '000080', builtin: '000000' }, css: { property: 'FF0000', value: '0000FF', builtin: '0000FF' } }, brackets: ['#808080', '#0000ff', '#2b91af'],
  },
  {
    id: 'obsidian', name: 'Obsidian', dark: true,
    ui: { bg: '#1e1e1e', fg: '#dadada', line: '#262626', sel: '#483f6b', ln: '#666666', lnOn: '#bababa', gutter: '#1e1e1e', cursor: '#a882ff', brBg: '#3f3f3f', brBd: '#a882ff', word: '#3b3650', guide: '#363636' },
    s: {
      keyword: 'FA99CD', type: '53DFDD', function: 'E0DE71', variable: 'DADADA', sysvar: 'E0DE71', ident: 'DADADA', property: '53DFDD', self: 'FA99CD', constant: 'A882FF', string: '44CF6E', escape: 'E9973F', regexp: 'E9973F', number: 'A882FF', comment: '7A7A7A', operator: 'FB6A72', punct: 'B3B3B3', directive: 'E9973F', meta: '8A8A8A', label: 'E9973F', key: '53DFDD',
      table: 'E0DE71', alias: 'DADADA', temp: 'E9973F', tag: 'FB6A72', tagbr: '9A9A9A', attr: '53DFDD', value: '44CF6E', selclass: 'E0DE71', pseudo: 'FA99CD', h1: 'E6E6E6 b', bold: 'F0F0F0 b', italic: 'DADADA i', bolditalic: 'F0F0F0 bi', strike: '999999 s', mark: 'FFFFFF /6B5B14', code: 'C5C5C5', link: 'A882FF u', url: '8D7BC0', wikilink: 'A882FF u',
      hashtag: 'A882FF', list: '9A9A9A', taskdone: 'A882FF b', quote: 'B3B3B3 i', callout: '53A6FF b', markup: '7A7A7A', math: '53DFDD',
    },
    lang: { sql: { variable: 'E9973F' } }, brackets: ['#a882ff', '#53dfdd', '#e9973f'],
  },
  {
    id: 'obsidian-light', name: 'Obsidian светлая', dark: false,
    ui: { bg: '#ffffff', fg: '#222222', line: '#f6f6f6', sel: '#ded4fb', ln: '#ababab', lnOn: '#5c5c5c', gutter: '#ffffff', cursor: '#7852ee', brBg: '#e8e0ff', brBd: '#7852ee', word: '#ece6fb', guide: '#e0e0e0' },
    s: {
      keyword: 'D53984', type: '0A8F8C', function: '8F6900', variable: '222222', sysvar: '8F6900', ident: '222222', property: '0A7F7C', self: 'D53984', constant: '7852EE', string: '0A8A3C', escape: 'B85A00', regexp: 'B85A00', number: '7852EE', comment: '8A8A8A', operator: 'D5303A', punct: '5C5C5C', directive: 'B85A00', meta: '7A7A7A', label: 'B85A00', key: '0A7F7C',
      table: '8F6900', alias: '222222', temp: 'B85A00', tag: 'D5303A', tagbr: '7A7A7A', attr: '0A7F7C', value: '0A8A3C', selclass: '8F6900', pseudo: 'D53984', h1: '222222 b', bold: '000000 b', italic: '222222 i', bolditalic: '000000 bi', strike: '7A7A7A s', mark: '222222 /FFF3A3', code: '5C5C5C', link: '7852EE u', url: '8A72D0', wikilink: '7852EE u',
      hashtag: '7852EE', list: '7A7A7A', taskdone: '7852EE b', quote: '5C5C5C i', callout: '086DDD b', markup: '9A9A9A', math: '0A7F7C',
    },
    lang: { sql: { variable: 'B85A00' } }, brackets: ['#7852ee', '#0a8f8c', '#b85a00'],
  },
];
const SYNTAX_DEFAULT = { dark: 'cp-dark', light: 'cp-light', classic: 'npp' };
/** Поле настроек с выбранной темой подсветки для вида приложения */
const SYNTAX_SETTING = { dark: 'syntaxDark', light: 'syntaxLight', classic: 'syntaxClassic' };

/* ---------- Сборка темы ---------- */
/** Все темы: готовые и свои */
function syntaxThemeList(own) { return SYNTAX_THEMES.concat((own || []).filter(t => t && t.id)); }
function syntaxFindTheme(id, own) { return syntaxThemeList(own).find(t => t.id === id) || null; }
/** Готовая к применению тема: { id, name, dark, ui, styles: { группа: стиль }, langs: { язык: { группа: стиль } }, brackets }.
    custom — свои изменения этой темы: { '*': { группа: {fg,bg,b,i,u} }, sql: {…}, ui: { bg: '#…' } } */
function syntaxBuildTheme(theme, custom) {
  const c = custom || {}, builtin = SYNTAX_THEMES.includes(theme);
  const ui = Object.assign({}, theme.ui);
  for (const k of SYNTAX_UI) if (c.ui && syntaxIsHex(c.ui[k.id])) ui[k.id] = c.ui[k.id].toLowerCase();
  const all = c['*'] || {};
  const make = lang => {
    const tl = (theme.lang && theme.lang[lang]) || {}, cl = (lang && c[lang]) || {}, out = {};
    const get = id => {
      if (out[id]) return out[id];
      const g = SYNTAX_GROUP[id];
      const own = syntaxStyle(tl[id]) || syntaxStyle(theme.s[id]);
      let st = own || (g.from ? Object.assign({}, get(g.from)) : { fg: ui.fg });
      if (!st.fg) st.fg = get('text').fg;
      if (builtin && own) st.fg = syntaxReadable(st.fg, st.bg || theme.ui.bg, SYNTAX_MUTED.has(id) ? 3 : 4.5);
      if (builtin && !own && !SYNTAX_MUTED.has(id) && g.from && SYNTAX_MUTED.has(g.from)) st.fg = syntaxReadable(st.fg, st.bg || theme.ui.bg, 4.5);
      if (id === 'text' && !own) st.fg = ui.fg;
      st = Object.assign(st, syntaxStyle(all[id]), syntaxStyle(cl[id]));
      if (!st.bg) delete st.bg;
      return out[id] = st;
    };
    for (const g of SYNTAX_GROUPS) get(g.id);
    return out;
  };
  const styles = make(''), langs = {};
  for (const l of SYNTAX_LANGS) {
    const st = make(l.id), diff = {};
    let any = false;
    for (const g of SYNTAX_GROUPS) if (!syntaxSameStyle(st[g.id], styles[g.id])) { diff[g.id] = st[g.id]; any = true; }
    if (any) langs[l.id] = diff;
  }
  return { id: theme.id, name: theme.name, dark: !!theme.dark, ui, styles, langs, brackets: theme.brackets || ['#888888', '#888888', '#888888'] };
}
function syntaxSameStyle(a, b) { return a.fg === b.fg && (a.bg || '') === (b.bg || '') && !a.b === !b.b && !a.i === !b.i && !a.u === !b.u && !a.s === !b.s; }
/** Тема подсветки для вида приложения (dark, light, classic) со своими изменениями — из настроек */
function syntaxCurrent(app = settings.theme) {
  const t = syntaxFindTheme(settings[SYNTAX_SETTING[app]], settings.syntaxThemes) || syntaxFindTheme(SYNTAX_DEFAULT[app] || 'cp-dark');
  return syntaxBuildTheme(t, (settings.syntaxCustom || {})[t.id]);
}
/** Стиль группы в языке */
function syntaxStyleFor(built, group, lang) { const l = built.langs[lang]; return (l && l[group]) || built.styles[group] || built.styles.text; }

/** Данные для monaco.editor.defineTheme. Фон у токенов Monaco не рисует, поэтому таким стилям даём
    неповторимый цвет текста (отличие в 1/255) — по нему css-правило находит нужный класс .mtkN: backs = { '#цвет': '#фон' } */
function syntaxMonacoTheme(built) {
  const used = new Set([built.ui.fg]), backs = {}, rules = [];
  for (const st of [...Object.values(built.styles), ...Object.values(built.langs).flatMap(l => Object.values(l))]) used.add(st.fg);
  const seen = new Map();
  const fgOf = st => {
    if (!st.bg) return st.fg;
    const key = st.fg + st.bg;
    if (seen.has(key)) return seen.get(key);
    const [r, g, b] = syntaxRgb(st.fg);
    let c = st.fg;
    for (let d = 1; used.has(c) && d < 60; d++) c = syntaxHex([r, g, b < 128 ? b + d : b - d]);
    used.add(c); seen.set(key, c); backs[c] = st.bg;
    return c;
  };
  const add = (token, st) => rules.push({ token, foreground: fgOf(st).slice(1), fontStyle: [st.b && 'bold', st.i && 'italic', st.u && 'underline', st.s && 'strikethrough'].filter(Boolean).join(' ') });
  add('', Object.assign({}, built.styles.text));
  for (const g of SYNTAX_GROUPS) for (const t of g.tokens) add(t, built.styles[g.id]);
  for (const [lang, diff] of Object.entries(built.langs)) for (const gid of Object.keys(diff)) for (const t of SYNTAX_GROUP[gid].tokens) {
    const p = t.split('.'), last = p[p.length - 1];
    for (const post of SYNTAX_LANG[lang].post) if (last === post) add(t, diff[gid]); else if (!SYNTAX_POST[last]) add(t + '.' + post, diff[gid]);
  }
  const u = built.ui, m = (a, b, k) => syntaxMix(a, b, k), dark = syntaxLum(u.bg) < .18;
  const wBg = m(u.bg, dark ? '#ffffff' : '#000000', dark ? .045 : .02), wBd = m(u.bg, u.fg, .2);
  const colors = {
    'editor.background': u.bg, 'editor.foreground': built.styles.text.fg, 'editorGutter.background': u.gutter, 'minimap.background': u.bg,
    'editor.lineHighlightBackground': u.line, 'editor.lineHighlightBorder': u.line, 'editorLineNumber.foreground': u.ln, 'editorLineNumber.activeForeground': u.lnOn, 'editorCursor.foreground': u.cursor,
    'editor.selectionBackground': u.sel, 'editor.inactiveSelectionBackground': m(u.bg, u.sel, .7), 'editor.wordHighlightBackground': u.word, 'editor.wordHighlightStrongBackground': u.word, 'editor.selectionHighlightBackground': u.word,
    'editorBracketMatch.background': u.brBg, 'editorBracketMatch.border': u.brBd, 'editorIndentGuide.background1': u.guide, 'editorIndentGuide.activeBackground1': m(u.guide, u.fg, .3), 'editorWhitespace.foreground': m(u.bg, u.fg, .28),
    'editorWidget.background': wBg, 'editorWidget.border': wBd, 'editorSuggestWidget.background': wBg, 'editorSuggestWidget.border': wBd, 'editorSuggestWidget.foreground': built.styles.text.fg, 'editorSuggestWidget.selectedBackground': m(u.bg, u.sel, .75),
    'editorSuggestWidget.selectedForeground': built.styles.text.fg, 'editorSuggestWidget.highlightForeground': built.styles.function.fg, 'editorHoverWidget.background': wBg, 'editorHoverWidget.border': wBd, 'editorStickyScroll.background': m(u.bg, u.fg, .03), 'editorStickyScrollHover.background': u.line,
    'scrollbarSlider.background': dark ? '#ffffff1c' : '#0000001c', 'scrollbarSlider.hoverBackground': dark ? '#ffffff2e' : '#0000002e', 'scrollbarSlider.activeBackground': dark ? '#ffffff44' : '#00000044',
  };
  for (let i = 0; i < 6; i++) colors['editorBracketHighlight.foreground' + (i + 1)] = built.brackets[i % built.brackets.length];
  return { data: { base: dark ? 'vs-dark' : 'vs', inherit: false, rules, colors }, backs };
}

/* ---------- CSS для кода вне редактора ---------- */
const syntaxCssOf = st => `color:${st.fg}` + (st.bg ? `;background:${st.bg};border-radius:2px` : '') + (st.b ? ';font-weight:700' : '') + (st.i ? ';font-style:italic' : '') + (st.u || st.s ? `;text-decoration:${[st.u && 'underline', st.s && 'line-through'].filter(Boolean).join(' ')}` : '');
/** Фон блоков кода в просмотре: чуть отличается от фона редактора */
function syntaxCodeBg(built) { return syntaxMix(built.ui.bg, built.dark ? '#ffffff' : '#000000', built.dark ? .035 : .025); }
/** Классы .syn-* (своя раскраска) и .hljs-* (остальные языки) + переменные --syn-*. scope — для экспорта '' */
function syntaxCss(built) {
  const out = [], vars = [`--syn-bg:${built.ui.bg}`, `--syn-fg:${built.styles.text.fg}`, `--syn-line:${built.ui.line}`, `--syn-sel:${built.ui.sel}`, `--syn-code-bg:${syntaxCodeBg(built)}`];
  for (const g of SYNTAX_GROUPS) { const st = built.styles[g.id]; vars.push(`--syn-${g.id}:${st.fg}`); if (st.bg) vars.push(`--syn-${g.id}-bg:${st.bg}`); }
  out.push(`:root{${vars.join(';')}}`, `.hljs,.syn-code{color:${built.styles.text.fg}}`);
  for (const g of SYNTAX_GROUPS) {
    if (g.id === 'text') continue;
    const sel = ['.syn-' + g.id, ...g.hljs.map(h => '.hljs-' + h.replace(/ /g, '.'))].join(',');
    out.push(`${sel}{${syntaxCssOf(built.styles[g.id])}}`);
  }
  for (const [lang, diff] of Object.entries(built.langs)) for (const [gid, st] of Object.entries(diff)) {
    out.push(`.syn-${gid}.sl-${lang}{color:${st.fg};background:${st.bg || 'none'};font-weight:${st.b ? 700 : 400};font-style:${st.i ? 'italic' : 'normal'};text-decoration:${[st.u && 'underline', st.s && 'line-through'].filter(Boolean).join(' ') || 'none'}}`);
  }
  return out.join('\n');
}
/** HTML раскрашенного кода из токенов monaco.editor.tokenize. paint — стили прямо в тегах (для образцов чужой темы) */
function syntaxHtml(text, lines, paint) {
  const src = text.split(/\r\n|\r|\n/), out = [];
  for (let i = 0; i < src.length; i++) {
    const s = src[i], toks = lines[i] || [];
    let html = '', from = 0, cur = null;
    const flush = to => {
      if (to <= from) return;
      const part = escHtml(s.slice(from, to));
      if (!cur || (!paint && cur.group === 'text' && !cur.lang)) html += part;
      else if (paint) html += `<span data-g="${cur.group}" data-l="${cur.lang}" style="${syntaxCssOf(syntaxStyleFor(paint, cur.group, cur.lang))}">${part}</span>`;
      else html += `<span class="syn-${cur.group}${cur.lang ? ' sl-' + cur.lang : ''}">${part}</span>`;
      from = to;
    };
    if (toks.length && toks[0].offset > 0) toks.unshift({ offset: 0, type: '' });
    for (const t of toks) { const g = syntaxGroupOf(t.type); if (cur && cur.group === g.group && cur.lang === g.lang) continue; flush(t.offset); from = t.offset; cur = g; }
    flush(s.length);
    out.push(html);
  }
  return out.join('\n');
}

/* ---------- Свои изменения: слияние и проверка чужих данных ---------- */
/** Изменить стиль группы: patch = { fg, bg, b, i, u } (undefined — вернуть как в теме). Возвращает новый объект изменений */
function syntaxPatch(custom, lang, group, patch) {
  const c = JSON.parse(JSON.stringify(custom || {})), L = c[lang] = c[lang] || {}, st = Object.assign({}, L[group]);
  for (const k of Object.keys(patch)) if (patch[k] === undefined || patch[k] === null) delete st[k]; else st[k] = patch[k];
  if (Object.keys(st).length) L[group] = st; else delete L[group];
  if (!Object.keys(L).length) delete c[lang];
  return c;
}
/** Проверить тему из файла: только известные группы и цвета #rrggbb — в CSS не попадёт ничего постороннего. null — это не тема */
function syntaxCleanTheme(o) {
  if (!o || typeof o !== 'object' || !o.ui || !syntaxIsHex(o.ui.bg) || !syntaxIsHex(o.ui.fg)) return null;
  const ui = {}, base = syntaxFindTheme(syntaxLum(o.ui.bg) < .18 ? 'cp-dark' : 'cp-light');
  for (const k of SYNTAX_UI) ui[k.id] = (syntaxIsHex(o.ui[k.id]) ? o.ui[k.id] : k.id === 'gutter' ? o.ui.bg : base.ui[k.id]).toLowerCase();
  const clean = src => { const r = {}; for (const g of SYNTAX_GROUPS) { const v = src && src[g.id]; if (v == null) continue; const st = syntaxStyle(typeof v === 'string' ? v : Object(v)); if (st && Object.keys(st).length) r[g.id] = st; } return r; };
  const s = clean(o.s), lang = {};
  if (!Object.keys(s).length) return null;
  for (const l of SYNTAX_LANGS) { const x = clean(o.lang && o.lang[l.id]); if (Object.keys(x).length) lang[l.id] = x; }
  const brackets = Array.isArray(o.brackets) ? o.brackets.filter(syntaxIsHex).slice(0, 6) : [];
  return { id: 'my-' + String(o.id || '').replace(/^my-/, '').replace(/[^\w-]/g, '').slice(0, 40), name: String(o.name || 'Моя тема').slice(0, 60), dark: syntaxLum(ui.bg) < .18, ui, s, lang, brackets: brackets.length ? brackets : base.brackets };
}
/** Тема вместе со своими изменениями — самостоятельная, для сохранения и экспорта */
function syntaxFlattenTheme(theme, custom, id, name) {
  const b = syntaxBuildTheme(theme, custom);
  return { id, name, dark: b.dark, ui: b.ui, s: b.styles, lang: b.langs, brackets: b.brackets };
}

/* ---------- Подключение к Monaco ---------- */
/** Свои разборщики вместо встроенных. Встроенные Monaco подгружает лениво, но только если для языка ещё нет разборщика;
    исключение — JSON: его модуль ставит свой, поэтому там подсветку отключаем настройкой */
function syntaxRegister() {
  const L = monaco.languages;
  L.register({ id: 'cp-css-inline' });
  L.setLanguageConfiguration('cp-css-inline', { wordPattern: /(#?-?\d*\.\d\w*%?)|((::|[@#.!:])?[\w-?]+%?)|::|[@#.!:]/g, comments: { blockComment: ['/*', '*/'] }, brackets: [['(', ')']] });
  // в Markdown скобки — это разметка: радужная раскраска пар мешает видеть ссылки и чекбоксы
  L.setLanguageConfiguration('markdown', { colorizedBracketPairs: [] });
  try { const j = L.json.jsonDefaults; j.setModeConfiguration(Object.assign({}, j.modeConfiguration, { tokens: false })); } catch (e) { console.warn(e); }
  const g = syntaxGrammars();
  for (const id of Object.keys(g)) { try { L.setMonarchTokensProvider(id, g[id]); } catch (e) { console.error('Подсветка ' + id, e); } }
}
