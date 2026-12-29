/* Markdown: блоки документа, умная правка списков и таблиц, вставка, подсказки,
   расширения синтаксиса Obsidian (js/lang/md-edit.js, js/lang/markdown.js) */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const C = load();
const eq = (actual, expected, msg) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected, msg);
const L = s => s.split('\n');
/** Правка строк: '|' в тексте — место курсора до и после */
const at = s => { const i = s.indexOf('|'), b = s.slice(0, i); return { lines: L(s.replace('|', '')), l: b.split('\n').length - 1, c: i - (b.lastIndexOf('\n') + 1) }; };
const show = r => { if (!r) return null; const ls = [...r.lines], [l, c] = r.at; ls[l] = ls[l].slice(0, c) + '|' + ls[l].slice(c); return ls.join('\n'); };
const enter = (s, o) => { const p = at(s); return show(C.mdEnter(p.lines, p.l, p.c, o)); };
const html = s => C.mdRenderBlocks(s).map(b => b.html()).join('');

/* ---------- Блоки ---------- */
test('Markdown: документ делится на блоки', () => {
  const src = '---\ntags: [а]\n---\n\n# Заг\n\nабзац\nдальше\n\n- раз\n  - два\n\n```sql\nselect 1\n\nselect 2\n```\n\n| а | б |\n| - | - |\n| 1 | 2 |\n\n> [!note] в\n> т\n\n$$\nx\n$$\n\n***\n\n[^1]: сноска';
  eq(C.mdBlocks(L(src)).map(b => b.type), ['front', 'head', 'para', 'item', 'item', 'fence', 'table', 'quote', 'math', 'hr', 'footdef']);
  const items = C.mdBlocks(L('- раз\n  - два\n- три')).map(b => [b.lvl, b.ind]);
  eq(items, [[0, 0], [1, 2], [0, 0]]);
});
test('Markdown: блоки покрывают все непустые строки без пересечений', () => {
  const src = L('текст\n# заг\n- а\n\n  продолжение\n\n    код\n1. б\n```\nне закрыт\n\n| x');
  let end = 0;
  for (const b of C.mdBlocks(src)) { assert.ok(b.s >= end, 'пересечение'); for (let i = end; i < b.s; i++) assert.equal(src[i].trim(), ''); end = b.e; }
  assert.equal(end, src.length);
});
test('Markdown: пустая строка с курсором видна как блок', () => {
  const ls = L('а\n\nб');
  eq(C.mdBlocks(ls).map(b => b.type), ['para', 'para']);
  eq(C.mdBlocks(ls, 1).map(b => b.type), ['para', 'blank', 'para']);
});
test('Markdown: подсветка поля не меняет текст', () => {
  for (const s of ['**ж** *к* `код` [т](http://a) [[З|п]] #тег ==м== $x$ <b>&', '- [ ] дело **а', '> [!tip] з\n> т']) for (const type of ['para', 'item', 'quote']) {
    const out = C.mdHighlightHtml(type, s).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    assert.equal(out, s);
  }
});
test('Markdown: место в исходнике по показанному тексту', () => {
  assert.equal(C.mdSourceOffset('para', 'Это **жирный** текст', 'Это жир'), 9);
  assert.equal(C.mdSourceOffset('para', 'см. [ссылка](http://a.kg) да', 'см. ссылка д'), 27);
  assert.equal(C.mdSourceOffset('item', '- [ ] дело', ''), 6);
  assert.equal(C.mdSourceOffset('fence', '```sql\nabc\n```', 'ab'), 9);
});

/* ---------- Списки ---------- */
test('Markdown: Enter продолжает список, чек-лист, нумерацию и цитату', () => {
  assert.equal(enter('- раз|'), '- раз\n- |');
  assert.equal(enter('- [x] дело| два'), '- [x] дело\n- [ ] |два');
  assert.equal(enter('1. а|\n2. б\n3. в'), '1. а\n2. |\n3. б\n4. в');
  assert.equal(enter('> ц|'), '> ц\n> |');
  assert.equal(enter('текст|'), null);
});
test('Markdown: Enter на пустом пункте выходит из списка', () => {
  assert.equal(enter('- раз\n- |'), '- раз\n|');
  assert.equal(enter('- раз\n  - |'), '- раз\n- |');
  assert.equal(enter('- раз\n- |', { para: true }), '- раз\n\n|');
  assert.equal(enter('1. а\n2. |\n3. б\n4. в', { para: true }), '1. а\n\n|\n\n2. б\n3. в');
  assert.equal(enter('> а\n> |'), '> а\n|');
});
test('Markdown: Tab и Shift+Tab меняют вложенность вместе с вложенными пунктами', () => {
  assert.equal(C.mdIndentItems(L('- а\n- б\n  - в'), 1, 1, 1).lines.join('\n'), '- а\n  - б\n    - в');
  assert.equal(C.mdIndentItems(L('1. а\n2. б\n3. в'), 1, 1, 1).lines.join('\n'), '1. а\n   1. б\n2. в');
  assert.equal(C.mdIndentItems(L('- а\n  - б'), 1, 1, -1).lines.join('\n'), '- а\n- б');
  assert.equal(C.mdIndentItems(L('- а'), 0, 0, 1), null);
});
test('Markdown: склейка блоков снимает разметку второго', () => {
  assert.equal(show(C.mdJoin(L('а \n\n- б'), 0, 2)), 'а |б');
  assert.equal(show(C.mdJoin(L('# а\n\nб'), 0, 2)), '# а|б');
});
test('Markdown: заголовок, список, цитата ставятся и снимаются', () => {
  eq(C.mdPrefixLines(['а'], 'h2'), ['## а']);
  eq(C.mdPrefixLines(['## а'], 'h2'), ['а']);
  eq(C.mdPrefixLines(['# а'], 'h3'), ['### а']);
  eq(C.mdPrefixLines(['а', 'б'], 'ol'), ['1. а', '2. б']);
  eq(C.mdPrefixLines(['- а'], 'task'), ['- [ ] а']);
  eq(C.mdPrefixLines(['> а'], 'quote'), ['а']);
});
test('Markdown: n-й флажок блока', () => {
  eq(C.mdTaskAt(L('- [ ] а\n- обычный\n- [x] б'), 0, 1), [2, 3]);
});

/* ---------- Таблицы ---------- */
test('Markdown: строки и столбцы таблицы', () => {
  const t = () => C.mdParseTable(L('| А | Б |\n| - | -: |\n| 1 | 22 |'));
  eq(C.mdTableLines(t()), ['| А   |   Б |', '| --- | --: |', '| 1   |  22 |']);
  assert.equal(C.mdTableEdit(t(), 'rowAdd', 1, 0).cells.length, 3);
  eq(C.mdTableEdit(t(), 'colDel', 1, 0).cells, [['Б'], ['22']]);
  eq(C.mdTableEdit(t(), 'align', 1, 0, 'c').align, ['c', 'r']);
  assert.equal(C.mdTextToCell('а|б\nв'), 'а\\|б<br>в');
  assert.equal(C.mdCellToText('а\\|б<br>в'), 'а|б\nв');
});
test('Markdown: ячейки сверх шапки не теряются при правке таблицы', () => {
  const t = C.mdParseTable(L('| a | b |\n|---|---|\n| 1 | 2 | лишнее |\n| 3 |'));
  eq(t.cells, [['a', 'b', ''], ['1', '2', 'лишнее'], ['3', '', '']]);
  const out = C.mdTableLines(t); assert.ok(out[2].includes('лишнее')); assert.ok(C.mdIsTableAt(out, 0));
});
test('Markdown: курсор остаётся у своей строки после чужой правки', () => {
  const m = (a, b, p) => C.mdMapCaret(L(a), L(b), p);
  eq(m('а\n\nб', 'н\n\nа\n\nб', [2, 1]), [4, 1]);
  eq(m('а\n\nб\n\nв', 'А\n\nн\n\nб\n\nВ', [2, 1]), [4, 1]);
  eq(m('текст', 'новый текст', [0, 2]), [0, 8]);
  eq(m('а\nб\nв', 'x\ny', [1, 0]), null);
  eq(m('к\nа\n\nл\nа\n\nм', '1\nк\nа\n\nл\nа\n\n2', [4, 1]), [5, 1]);
});
test('Markdown: таблица из Excel (TSV с кавычками и переносами)', () => {
  eq(C.mdParseTsv('Имя\tСумма\r\n"а ""б"""\t10\r\n'), [['Имя', 'Сумма'], ['а "б"', '10']]);
  assert.match(C.mdPasteText({ text: 'Имя\tСумма\nАзат\t10' }).text, /^\| Имя {2}\| Сумма \|\n\| ---- \| ----: \|\n\| Азат \| +10 \|/);
});

/* ---------- Вставка ---------- */
test('Markdown: HTML из буфера → Markdown', () => {
  assert.equal(C.mdFromHtml('<h2>Заг</h2><p>а <b>ж</b> <i>к</i> <a href="https://a.kg">с</a></p><ul><li>раз<ul><li>два</li></ul></li></ul>'), '## Заг\n\nа **ж** *к* [с](https://a.kg)\n\n- раз\n  - два');
  assert.equal(C.mdFromHtml('<script>alert(1)</script><p><b>т</b></p>'), '**т**');
  assert.ok(!/javascript:/i.test(C.mdFromHtml('<a href="javascript:alert(1)">т</a>')));
});
test('Markdown: ссылка поверх выделенного текста', () => {
  assert.equal(C.mdPasteText({ text: 'https://a.kg', sel: 'сайт' }).text, '[сайт](https://a.kg)');
  assert.equal(C.mdPasteText({ text: 'просто текст' }), null);
});

/* ---------- Подсказки, правки, подсчёт ---------- */
test('Markdown: вид подсказки по месту курсора', () => {
  const k = s => { const r = C.mdSuggestAt(s); return r && [r.kind, r.q]; };
  eq(k('/таб'), ['slash', 'таб']); eq(k('см. [[Зам'), ['wiki', 'Зам']); eq(k('см. [[Зам#Ит'), ['section', 'Ит']);
  eq(k('[т](ima'), ['link', 'ima']); eq(k('```sq'), ['lang', 'sq']); eq(k('есть #ва'), ['tag', 'ва']); eq(k('> [!wa'), ['callout', 'wa']);
  assert.equal(k('путь а/б'), null); assert.equal(k('# заголовок'), null);
});
test('Markdown: наименьшая правка между двумя версиями строк', () => {
  const apply = (a, b) => {
    const e = C.mdMinEdit(L(a), L(b)); if (!e) return a;
    const [l1, c1, l2, c2] = e.range, off = (l, c) => L(a).slice(0, l - 1).reduce((n, x) => n + x.length + 1, 0) + c - 1;
    return a.slice(0, off(l1, c1)) + e.text + a.slice(off(l2, c2));
  };
  for (const [a, b] of [['а\nб\nв', 'а\nбж\nв'], ['а\nб', 'а'], ['а', 'а\n\nб'], ['', 'а\nб'], ['а\nа\nа', 'а\nа'], ['аа', 'ааа'], ['а\nб\nв', 'в'], ['а', 'а']]) assert.equal(apply(a, b), b, JSON.stringify([a, b]));
  assert.equal(C.mdMinEdit(['а'], ['а']), null);
  eq(C.mdMinEdit(['раз', 'два'], ['раз', 'двая']), { range: [2, 4, 2, 4], text: 'я' });
});
test('Markdown: слова, знаки, минуты чтения', () => {
  const s = C.mdStats('# Заг\n\nдва **слова** [здесь](http://a.kg)');
  assert.equal(s.words, 4); assert.ok(s.chars > 10 && s.minutes >= 1);
  assert.equal(C.mdStats('').words, 0);
});

/* ---------- Просмотр: синтаксис Obsidian ---------- */
test('Markdown: ссылки на заметки, маркер, теги, картинки', () => {
  assert.match(html('[[Заметка#Раздел|подпись]]'), /<a class="md-wiki"[^>]*data-wiki="Заметка#Раздел">подпись<\/a>/);
  assert.match(html('![[схема.png|300]]'), /<img class="md-embed"[^>]*width="300"/);
  assert.match(html('==важно=='), /<mark>важно<\/mark>/);
  assert.match(html('есть #тег/под и №5 #5'), /data-tag="тег\/под"/);
  assert.ok(!/data-tag="5"/.test(html('#5 штук')));
  assert.ok(!/md-wiki|<mark>/.test(html('`[[а]]` `==б==`')), 'внутри кода не разбирается');
});
test('Markdown: выноски, сноски, формулы, комментарии, свойства', () => {
  assert.match(html('> [!warning]- Осторожно\n> текст'), /<details class="md-callout" data-co="warn"><summary[\s\S]*Осторожно[\s\S]*<p>текст/);
  const f = html('а[^x] б[^1]\n\n[^1]: один\n[^x]: икс');
  assert.match(f, /id="fnref-x">1</); assert.match(f, /<li id="fn-x" value="1"><p>икс[\s\S]*<li id="fn-1" value="2">/);
  assert.match(html('$a_1 * b * c$'), /<span class="md-math">a_1 \* b \* c<\/span>/);
  assert.ok(!/md-math/.test(html('цена $5 и $6')));
  assert.equal(html('%%скрыто%%').trim(), '');
  assert.match(html('---\nтеги: [а, б]\n---\n\nт'), /md-props[\s\S]*data-tag="а"[\s\S]*data-tag="б"/);
});
test('Markdown: опасные имена экранируются', () => {
  for (const s of ['[["><img src=x onerror=1>]]', '![["onerror=1 x.png]]', '$<img src=x>$', '[^"><b>]\n\n[^"><b>]: т']) {
    const h = html(s);
    assert.ok(!/<img src=x|"onerror|"><b>/.test(h), h);
  }
});
test('Markdown: ключ блока меняется только вместе с ним', () => {
  const keys = s => C.mdRenderBlocks(s).map(b => b.key), a = keys('# З\n\nраз\n\nдва'), b = keys('# З\n\nраз!\n\nдва');
  assert.equal(a[0], b[0]); assert.notEqual(a[1], b[1]); assert.equal(a[2], b[2]);
});
