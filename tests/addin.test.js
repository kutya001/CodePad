/* Надстройки Office: контейнер OLE и сжатие VBA, разложение и сборка файла,
   лента, связи макросов. Образцы — tests/fixtures (созданы Excel и Word). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('./load.js').load();

const bytes = f => new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', f)));
const eq = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m); // массивы из песочницы vm — другого класса
const enc = s => C.encodeText(s, 'windows-1251').bytes;
const split = async (b, name = 'Demo.xlam') => { const r = await C.officeSplit(b, name); return { info: r.info, map: new Map(r.files.map(f => [f.path, f.data])) }; };
const text = (m, p) => C.bytesToText(m.get(p), p);
const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
const project = files => files.map(m => ({ path: m.name + '.x', kind: m.kind, text: C.vbaModuleFile(m) }));

test('VBA: сжатие обратимо на разных данных', () => {
  let x = 7; const rnd = Uint8Array.from({ length: 9000 }, () => (x = x * 1103515245 + 12345 >>> 0) >>> 24);
  for (const d of [new Uint8Array(0), enc('a'), enc('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'), enc('Dim x\r\n'.repeat(3000)), enc('абвгд'.repeat(819) + 'я'), rnd, rnd.slice(0, 4096)])
    assert.ok(same(C.ovDecompress(C.ovCompress(d)), d), 'длина ' + d.length);
  // пример из спецификации MS-OVBA 3.2.3
  assert.equal(Buffer.from(C.ovDecompress(Uint8Array.from(Buffer.from('0103b002614500', 'hex')))).toString(), 'a'.repeat(73));
});

test('OLE: дерево переживает запись, в том числе большие потоки и много записей', () => {
  const st = C.OLE.storage('Папка'), root = C.OLE.storage('Root Entry', { type: 5 });
  const big = new Uint8Array(9e6).fill(3); // больше 109 секторов таблицы — нужны секторы DIFAT
  root.children.push(st, C.OLE.stream('big', big), C.OLE.stream('empty', new Uint8Array(0)));
  for (let i = 0; i < 90; i++) st.children.push(C.OLE.stream('s' + i, Uint8Array.of(i, 1, 2)));
  const back = C.OLE.read(C.OLE.write(root));
  assert.ok(same(C.OLE.find(back, 'BIG').data, big));
  assert.equal(C.OLE.find(back, 'empty').data.length, 0);
  assert.equal(C.OLE.find(back, 'Папка').children.length, 90);
  for (let i = 0; i < 90; i++) assert.equal(C.OLE.find(back, 'Папка/s' + i).data[0], i);
  assert.throws(() => C.OLE.read(new Uint8Array(600)), /не файл OLE/);
});

test('VBA: формы — код, описание и элементы с местами', () => {
  const p = C.vbaProjectRead(bytes('forms.bin'));
  eq(p.modules.map(m => [m.kind, m.name]), [['doc', 'ThisDocument'], ['frm', 'UserFormTEST1'], ['frm', 'UserFormTest2'], ['bas', 'NewMacros']]);
  const f = p.modules[1], all = []; (function walk(l) { for (const c of l) { all.push(c); walk(c.controls || []); } })(f.form.controls);
  assert.equal(all.find(c => c.name === 'Label1').caption, 'Label1-test');
  eq((({ kind, x, y, w, h }) => [kind, x, y, w, h])(all.find(c => c.name === 'ListBox1')), ['ListBox', 78, 78, 84, 54]);
  assert.ok(all.some(c => c.name === 'TextBox2') && all.some(c => c.name === 'TextBox3'), 'элементы внутри рамки и вкладок');
  assert.match(C.vbaModuleFile(f), /^VERSION 5\.00\r\nBegin [\s\S]*?End\r\nAttribute VB_Name = "UserFormTEST1"/);
});

test('VBA: запись — правка, новый, удалённый модуль; без правок байты те же', () => {
  const src = bytes('forms.bin'), files = project(C.vbaProjectRead(src).modules);
  assert.equal(C.vbaProjectWrite(src, files).bytes, src);
  files[1].text = files[1].text.replace('End Sub', '    MsgBox "x"\nEnd Sub');
  files.pop();
  files.push({ path: 'M/Added.bas', kind: 'bas', text: 'Option Explicit\nSub Zz()\nEnd Sub\n' }, { path: 'C/CNew.cls', kind: 'cls', text: 'Public X As Long\n' });
  const w = C.vbaProjectWrite(src, files), p = C.vbaProjectRead(w.bytes);
  eq([w.changed, w.added, w.removed], [['UserFormTEST1'], ['Added', 'CNew'], ['NewMacros']]);
  eq(p.modules.map(m => [m.kind, m.name]), [['doc', 'ThisDocument'], ['frm', 'UserFormTEST1'], ['frm', 'UserFormTest2'], ['bas', 'Added'], ['cls', 'CNew']]);
  assert.match(p.modules[1].source, /MsgBox "x"\r\n/);
  assert.match(p.modules[3].source, /^Attribute VB_Name = "Added"\r\nOption Explicit\r\n/);
  assert.match(p.modules[4].source, /Attribute VB_Exposed = False/);
  assert.ok(p.modules[1].form.controls.length > 10, 'элементы формы на месте');
  assert.ok(!/NewMacros/.test(p.text) && /^Module=Added\r$/m.test(p.text) && /^CNew=0, 0, 0, 0, C\r$/m.test(p.text));
  assert.match(p.text, /^DPB="/m);
  eq([...C.OLE.find(p.root, 'VBA/_VBA_PROJECT').data], [0xCC, 0x61, 0xFF, 0xFF, 0, 0, 0]);
});

test('VBA: понятные отказы — кодировка, двойные имена, новая форма', () => {
  const src = bytes('forms.bin'), base = () => project(C.vbaProjectRead(src).modules);
  const bad = (change, re) => { const f = base(); change(f); assert.throws(() => C.vbaProjectWrite(src, f), re); };
  bad(f => { f[3].text += "' привет\r\n"; }, /нет в кодировке проекта \(windows-1252\).*в строке/);
  bad(f => f.push({ path: 'a/NewMacros.bas', kind: 'bas', text: '' }), /занято дважды/);
  bad(f => f.push({ path: 'F.frm', kind: 'frm', text: 'Attribute VB_Name = "F"' }), /новую форму можно создать только в Excel/);
  bad(f => f.push({ path: '1 плохо.bas', kind: 'bas', text: '' }), /не подходит/);
});

test('Надстройка: разложение и сборка без правок сохраняет все части', async () => {
  const src = bytes('addin.xlsm'), { map, info } = await split(src);
  eq([info.modules, info.docs, info.forms, info.ribbons, info.locked], [1, 2, 0, 0, false]);
  assert.match(text(map, 'Макросы/Модули/Module1.bas'), /Sub say_hello_callback\(control As IRibbonControl\)/);
  assert.ok(map.has('Макросы/Книга/ThisWorkbook.cls') && map.has('Пакет/xl/workbook.xml') && map.has('Исходник/Demo.xlam'));
  const r = await C.officeBuild(map);
  eq(r.changed, { modules: [], added: [], removed: [], parts: [] });
  const a = await C.ZIP.unpack(src), b = await C.ZIP.unpack(r.bytes);
  eq(b.map(e => e.path), a.map(e => e.path)); for (const e of a) assert.ok(same(e.data, b.find(x => x.path === e.path).data), e.path);
});

test('Надстройка: новая лента с картинкой подключается сама, удалённая — отключается', async () => {
  const { map } = await split(bytes('addin.xlsm'));
  map.set('Лента/customUI14.xml', enc(C.officeRibbonTemplate('Tools & Co', 'say_hello_callback').replace('imageMso="HappyFace"', 'image="calc"')));
  map.set('Лента/images/calc.png', Uint8Array.of(1, 2, 3));
  const r = await C.officeBuild(map), two = await split(r.bytes);
  assert.match(text(two.map, 'Пакет/_rels/.rels'), /office\/2007\/relationships\/ui\/extensibility" Target="customUI\/customUI14\.xml"/);
  assert.match(text(two.map, 'Лента/_rels/customUI14.xml.rels'), /Id="calc"[^>]*Target="images\/calc\.png"/);
  assert.match(text(two.map, 'Пакет/[Content_Types].xml'), /Extension="png"/);
  assert.equal(C.xmlParse(text(two.map, 'Пакет/_rels/.rels')).error, null);
  two.map.delete('Лента/customUI14.xml');
  const three = await split((await C.officeBuild(two.map)).bytes);
  assert.ok(!/extensibility/.test(text(three.map, 'Пакет/_rels/.rels')));
});

test('Надстройка: ошибка в XML останавливает сборку, подпись снимается вместе со связями', async () => {
  const { map } = await split(bytes('addin.xlsm'));
  const wb = map.get('Пакет/xl/workbook.xml');
  map.set('Пакет/xl/workbook.xml', enc('<a>\n<b></a>'));
  await assert.rejects(C.officeBuild(map), /«Пакет\/xl\/workbook\.xml», строка 2: Ждали <\/b>/);
  map.set('Пакет/xl/workbook.xml', wb);
  map.set('Пакет/xl/vbaProjectSignature.bin', Uint8Array.of(1));
  map.set('Пакет/xl/_rels/vbaProject.bin.rels', enc('<Relationships xmlns="x"><Relationship Id="rId1" Type="t" Target="vbaProjectSignature.bin"/></Relationships>'));
  map.set('Пакет/[Content_Types].xml', enc(text(map, 'Пакет/[Content_Types].xml').replace('</Types>', '<Override PartName="/xl/vbaProjectSignature.bin" ContentType="s"/></Types>')));
  map.set('Макросы/Модули/Module1.bas', enc(text(map, 'Макросы/Модули/Module1.bas') + "' x\r\n"));
  const r = await C.officeBuild(map), z = await C.ZIP.unpack(r.bytes);
  assert.match(r.warnings.join(), /подпись макросов снята/);
  assert.ok(!z.some(e => /Signature|vbaProject\.bin\.rels/.test(e.path)));
  assert.ok(!/Signature/.test(Buffer.from(z.find(e => e.path === '[Content_Types].xml').data).toString()));
});

test('Надстройка: обновление из файла сливает правки и находит споры', () => {
  const M = o => new Map(Object.entries(o).map(([k, v]) => [k, enc(v)]));
  const base = M({ 'a.bas': '1', 'b.bas': '1', 'c.bas': '1', 'd.bas': '1', 'e.bas': '1' });
  const mine = M({ 'a.bas': '2', 'b.bas': '1', 'c.bas': '2', 'd.bas': '1', 'e.bas': '1\r\n', 'my.bas': 'x' }), theirs = M({ 'a.bas': '1', 'b.bas': '3', 'c.bas': '3', 'e.bas': '1', 'new.bas': 'n' });
  const d = C.officeMerge(base, mine, theirs);
  eq([d.take, d.drop, d.conflicts], [['b.bas', 'new.bas'], ['d.bas'], ['c.bas']]);
  assert.equal(Buffer.from(d.data.get('b.bas')).toString(), '3');
});

test('Надстройка: старый формат и посторонний архив — понятный отказ', async () => {
  await assert.rejects(split(bytes('forms.bin')), /старый формат/);
  await assert.rejects(split(new Uint8Array(await (await C.ZIP.pack([{ path: 'a.txt', data: enc('a') }])).arrayBuffer())), /не файл Office/);
});

test('XML: ошибки с номером строки, форматирование не трогает текст', () => {
  const err = s => { const e = C.xmlParse(s).error; return e && [e.line, e.message]; };
  assert.equal(err('<?xml version="1.0"?>\n<!-- c --><a x="1" y=\'2\'><b/>t &amp; u<![CDATA[<z>]]></a>'), null);
  assert.match(String(err('<a>\n<b>\n</a>')), /^3,Ждали <\/b>/);
  assert.match(String(err('<a x="1" x="2"/>')), /повторяется/);
  assert.match(String(err('<a t="A & B"/>')), /&amp;/);
  assert.match(String(err('<a t="1>\n<b c="2"/></a>')), /не закрыта кавычка/);
  const f = C.xmlFormat('<?xml version="1.0"?><a><b k="1"/><c><d> x </d></c><!-- z --></a>');
  assert.equal(f, '<?xml version="1.0"?>\n<a>\n  <b k="1"/>\n  <c>\n    <d> x </d>\n  </c>\n  <!-- z -->\n</a>\n');
  assert.equal(C.xmlFormat(f), f);
});

const LINKS = {
  modules: [
    { path: 'R.bas', name: 'R', kind: 'bas', text: 'Public Sub OnRun(control As IRibbonControl)\n  Calc.Start\nEnd Sub\nPublic Sub OnFlag(control As IRibbonControl)\nEnd Sub\nPrivate Sub Hidden(control As IRibbonControl)\nEnd Sub' },
    { path: 'Calc.bas', name: 'Calc', kind: 'bas', text: "Public Sub Start()\n  Dim л As New CLog\n  л.Add \"Helper\"\n  Dim Dup\n  Dup = Helper(1) ' Unused\n  Application.OnTime Now, \"Later\"\n  Application.Run \"Missing_One\"\n  UserForm1.Show\nEnd Sub\nPrivate Function Helper(n)\n  Helper = n\nEnd Function\nPublic Sub Later()\nEnd Sub\nPrivate Sub Unused()\nEnd Sub\nPublic Sub Dup()\nEnd Sub" },
    { path: 'CLog.cls', name: 'CLog', kind: 'cls', text: 'Private WithEvents app As Application\nPublic Sub Add(s)\n  With Me\n    .Flush\n  End With\nEnd Sub\nPublic Sub Flush()\nEnd Sub\nPrivate Sub app_NewWorkbook(ByVal Wb As Workbook)\nEnd Sub' },
    { path: 'UserForm1.frm', name: 'UserForm1', kind: 'frm', text: 'Private Sub btnOk_Click()\n  Start\nEnd Sub\nPrivate Sub btnGone_Click()\nEnd Sub', form: { controls: [{ name: 'btnOk', kind: 'CommandButton', caption: 'ОК' }, { name: 'btnIdle', kind: 'CommandButton' }] } },
  ],
  ribbons: [{ path: 'ui.xml', text: '<customUI><ribbon><tabs><tab id="t" label="T"><group id="g" label="G">\n<button id="a" onAction="OnRun"/>\n<toggleButton id="b" onAction="OnFlag"/>\n<button id="c" onAction="Hidden"/>\n<editBox id="d" getText="NoSuch"/>\n<button id="a"/></group></tab></tabs></ribbon></customUI>' }],
  parts: [{ path: 's.xml', text: '<c><f>Calc.xlam!X(1)</f></c><xdr:sp macro="[0]!Later"><xdr:cNvPr id="2" name="Кнопка 1"/></xdr:sp>' }],
};
test('Связи: лента, формы, вызовы, классы, имена в строках', () => {
  const G = C.vbaLinks(LINKS), has = (a, b, k) => G.edges.some(e => e.from === a && e.to === b && (!k || e.kind === k));
  const btn = [...G.nodes.values()].find(n => n.name === 'a');
  assert.ok(has(btn.id, 'p:r.onrun', 'ribbon'));
  assert.ok(has('p:r.onrun', 'p:calc.start', 'call'));
  assert.ok(has('p:calc.start', 'p:calc.helper', 'call'));
  assert.ok(has('p:calc.start', 'p:clog.add', 'call'), 'метод объекта с кириллическим именем');
  assert.ok(has('p:clog.add', 'p:clog.flush', 'call'), 'With Me');
  assert.ok(has('p:calc.start', 'p:calc.later', 'string'));
  assert.ok(has('p:calc.start', 'm:userform1', 'show'));
  assert.ok(has('c:userform1.btnok', 'p:userform1.btnok_click', 'event'));
  assert.ok(has('p:userform1.btnok_click', 'p:calc.start'));
  assert.ok(has('s:s.xml:Later', 'p:calc.later', 'sheet'));
  assert.ok(!has('p:calc.start', 'p:calc.dup'), 'локальная переменная — не вызов');
  assert.ok(!has('p:calc.start', 'p:calc.unused'), 'комментарий — не вызов');
});
test('Связи: проверки и карта', () => {
  const G = C.vbaLinks(LINKS), msg = G.problems.map(p => p.level[0] + ': ' + p.message).join('\n');
  for (const re of [/e: «OnFlag» для onAction должен принимать \(control As IRibbonControl, pressed As Boolean\)/, /e: Макрос ленты «Hidden» объявлен Private/, /e: Лента: «d» вызывает NoSuch \(getText\)/, /e: Лента: id «a» повторяется \(строки 2 и 6\)/,
    /w: Run: макрос «Missing_One» не найден/, /w: На форме «UserForm1» нет элемента «btnGone»/, /i: «Calc\.Unused» нигде не вызывается/, /i: Кнопка «btnIdle»/]) assert.match(msg, re);
  assert.ok(!/OnRun|app_NewWorkbook|Flush/.test(msg), msg);
  eq(G.problems.find(p => p.stub).stub.args, ['control As IRibbonControl', 'ByRef returnedVal']);
  const M = C.vlModuleMap(G);
  assert.ok(M.cols[0].includes('u:ribbon') && M.cols[1].includes('m:r') && M.cols.flat().length === new Set(M.cols.flat()).size);
  const N = C.vlNeighbors(G, 'p:calc.start', 1); assert.equal(N.cols[N.center][0], 'p:calc.start');
  assert.match(C.vlReport(G, 'Demo'), /\| T › G \| Кнопка «a» \| onAction \| R\.OnRun \|/);
});

const mod = (name, body) => enc(`Attribute VB_Name = "${name}"\r\n${body}\r\n`);
test('Обновление: собранную надстройку скачали, но не поставили — правки не пропадают', () => {
  const P = 'Макросы/Модули/', v1 = new Map([[P + 'A.bas', mod('A', 'x = 1\r\ny = 1')]]), v2 = new Map([[P + 'A.bas', mod('A', 'x = 2\r\ny = 1')]]);
  const run = theirs => { const d = C.officeMerge(C.officePickBase([v1, v2], theirs), v2, theirs); return [d.take, d.drop, d.conflicts]; };
  eq(run(v1), [[], [], []], 'старый файл — нового нет');
  eq(run(new Map([[P + 'A.bas', mod('A', 'x = 1\r\ny = 9')]])), [[], [], [P + 'A.bas']], 'правка старого файла — спор');
  eq(run(new Map([[P + 'A.bas', mod('A', 'x = 2\r\ny = 9')]])), [[P + 'A.bas'], [], []], 'правка поставленного — берём');
  eq(run(new Map([[P + 'A.bas', mod('A', 'x = 7\r\ny = 1')]])), [[], [], [P + 'A.bas']], 'непонятно, от какой версии, — спор');
});
test('Обновление: модуль узнаётся по имени — другая папка, регистр, смена типа', () => {
  const base = new Map([['Макросы/Модули/Module1.bas', mod('Module1', 'a')], ['Макросы/Классы/K.cls', mod('K', 'a')]]);
  const mine = new Map([['Макросы/Модули/Лента/Module1.bas', mod('Module1', 'a')], ['Макросы/Классы/K.cls', mod('K', 'a')]]);
  const d = C.officeMerge(base, mine, new Map([['Макросы/Модули/MODULE1.bas', mod('MODULE1', 'b')], ['Макросы/Модули/K.bas', mod('K', 'a')]]));
  eq([d.take, d.drop, d.conflicts], [['Макросы/Модули/Лента/Module1.bas', 'Макросы/Модули/K.bas'], [], []]);
  eq([...d.old], [['Макросы/Модули/K.bas', 'Макросы/Классы/K.cls']]);
});
test('Обновление: служебные части — из файла, даже если здесь они другие', () => {
  const T = 'Пакет/[Content_Types].xml', M = t => new Map([[T, enc(t)], ['Пакет/xl/vbaProjectSignature.bin', enc(t)]]);
  const theirs = new Map([[T, enc('c')]]), d = C.officeMerge(M('a'), M('b'), theirs);
  eq([d.take, d.drop, d.conflicts], [[T], ['Пакет/xl/vbaProjectSignature.bin'], []]);
});
test('VBA: новый модуль не занимает чужой поток и служебное имя dir', () => {
  const src = bytes('forms.bin'), one = C.vbaProjectWrite(src, [...project(C.vbaProjectRead(src).modules), { path: 'Dir.bas', kind: 'bas', text: 'Sub D()\nEnd Sub' }]);
  const p = C.vbaProjectRead(one.bytes), dir = p.modules.find(m => m.name === 'Dir');
  assert.equal(dir.stream, 'Dir_2'); assert.match(dir.source, /Sub D\(\)/);
  const files = project(p.modules); files.push({ path: 'Dir_2.bas', kind: 'bas', text: 'Sub Other()\nEnd Sub' });
  const q = C.vbaProjectRead(C.vbaProjectWrite(one.bytes, files).bytes).modules;
  assert.match(q.find(m => m.name === 'Dir').source, /Sub D\(\)/); assert.match(q.find(m => m.name === 'Dir_2').source, /Sub Other/);
});
test('VBA: код без строк Attribute не портит модуль, незакрытый Begin — отказ', () => {
  const src = bytes('forms.bin'), files = project(C.vbaProjectRead(src).modules), was = C.vbaProjectRead(src).modules[0].source;
  files[0].text = 'Private Sub Document_Open()\nEnd Sub\n'; files[0].path = 'ThisDocument.cls';
  const got = C.vbaProjectRead(C.vbaProjectWrite(src, files).bytes).modules[0].source;
  for (const l of was.split('\r\n').filter(l => /^Attribute VB_/.test(l))) assert.ok(got.includes(l), l);
  assert.match(got, /Document_Open/);
  files.push({ path: 'K.cls', kind: 'cls', text: 'VERSION 1.0 CLASS\nBEGIN\n  MultiUse = -1\nAttribute VB_Name = "K"\nSub A()\nEnd Sub' });
  assert.throws(() => C.vbaProjectWrite(src, files), /«K\.cls»: блок Begin в строке 2 не закрыт/);
  files.pop(); files.shift(); eq(C.vbaProjectWrite(src, files).kept, ['ThisDocument']);
});
test('Надстройка: картинки с одним именем и части без типа — понятный отказ, мусор пропускается', async () => {
  const { map } = await split(bytes('addin.xlsm')), img = Uint8Array.of(1);
  map.set('Лента/customUI14.xml', enc(C.officeRibbonTemplate('T', 'm').replace('imageMso="HappyFace"', 'image="calc"')));
  map.set('Лента/images/calc.png', img); map.set('Пакет/xl/Thumbs.db', img); map.set('Пакет/.DS_Store', img);
  const z = await C.ZIP.unpack((await C.officeBuild(map)).bytes); assert.ok(!z.some(e => /Thumbs|DS_Store/.test(e.path)));
  map.set('Лента/images/calc.jpg', img); await assert.rejects(C.officeBuild(map), /имя «calc» уже занято/);
  map.delete('Лента/images/calc.jpg'); map.set('Лента/a.svg', img); await assert.rejects(C.officeBuild(map), /«Лента\/a\.svg».*подходят картинки/);
  map.delete('Лента/a.svg'); map.set('Пакет/xl/odd.qqq', img); await assert.rejects(C.officeBuild(map), /нет типа/);
});
test('Враждебный файл не вешает разбор', () => {
  const t = Date.now();
  assert.ok(C.ovSame('a' + ' '.repeat(200000) + 'b', 'a' + ' '.repeat(200000) + 'b\n'));
  assert.match(C.xmlParse('<a>'.repeat(20000)).error.message, /вложенность/);
  C.vbaLinks({ ribbons: [{ path: 'u', text: '<customUI><constructor onAction="X"/></customUI>' }] });
  const root = C.OLE.storage('Root Entry', { type: 5 }), big = new Uint8Array(1e6);
  for (let i = 0; i < 40; i++) root.children.push(C.OLE.stream('s' + String(i).padStart(2, '0'), i ? new Uint8Array(0) : big));
  const b = C.OLE.write(root), v = new DataView(b.buffer, b.byteOffset, b.byteLength); let from = 0;
  const each = f => { for (let o = 512; o + 128 <= b.length; o += 128) if (b[o] === 0x73 && b[o + 1] === 0 && b[o + 66] === 2) f(o); };
  each(o => { if (v.getUint32(o + 120, true)) from = v.getUint32(o + 116, true); });
  each(o => { v.setUint32(o + 116, from, true); v.setUint32(o + 120, 1e6, true); });
  assert.throws(() => C.OLE.read(b), /больше самого файла/);
  assert.ok(Date.now() - t < 3000);
});
test('Связи: обычный код VBA не даёт ложных ошибок', () => {
  const G = C.vbaLinks({
    book: 'My.xlam',
    modules: [
      { path: 'A.bas', name: 'A', kind: 'bas', text: ['Private Type T', '  Dup As Long', 'End Type', 'Public Enum E', '  Same', 'End Enum', '#If VBA7 Then', 'Function F() As Long', 'End Function', '#Else', 'Function F() As Integer', 'End Function', '#End If',
        'Sub Bold(control As IRibbonControl, pressed As Boolean, ByRef cancelDefault)', 'End Sub', 'Sub Btn(control As IRibbonControl): DoIt: End Sub', 'Private Sub DoIt()', '  F', '  On Error GoTo Dup', '  x = Same', '  CreateObject("WScript.Shell").Run "Notepad_App"', '  sh.Run "Notepad_App"', 'Dup:', '  If a Then Dim Dup2', '  Dup2 = 1', 'End Sub',
        'Sub Rad(control As IRibbonControl, id As String, index As Integer)', 'End Sub'].join('\n') },
      ...['B', 'C'].map(n => ({ path: n + '.bas', name: n, kind: 'bas', text: 'Public Sub Dup()\nEnd Sub\nPublic Sub Dup2()\nEnd Sub\nPublic Sub Same()\nEnd Sub' })),
    ],
    ribbons: [{ path: 'u.xml', text: '<customUI><commands><command idMso="Bold" onAction="Bold"/></commands><backstage><radioGroup id="r" onAction="Rad"/><button id="b" onAction="VBAProject.A.Btn"/></backstage></customUI>' }],
    parts: [{ path: 's.xml', text: '<x macro="[1]!Foo"/><x macro="\'Other.xlam\'!A.Zed"/><x macro="\'My.xlam\'!A.Btn"/>' }],
  });
  eq(G.problems.filter(p => p.level !== 'info').map(p => p.message), []);
  assert.ok(G.edges.some(e => e.from === 'p:a.btn' && e.to === 'p:a.doit'), 'однострочная процедура');
  assert.ok(G.edges.some(e => e.to === 'p:a.btn' && e.kind === 'sheet'));
  assert.match(C.ribbonStub('M', ['c'], 'Отчёт\nза год'), /MsgBox "Отчёт за год"/);
});

const RIB = '<customUI xmlns="http://schemas.microsoft.com/office/2009/07/customui">\n  <ribbon>\n    <tabs>\n      <tab id="t" label="T">\n        <group id="g" label="G">\n          <button id="a" label="A" size="large" onAction="M1"/>\n          <button id="b" getLabel="L"/>\n          <menu id="m"><button id="c"/></menu>\n        </group>\n        <group id="e"/>\n      </tab>\n    </tabs>\n  </ribbon>\n</customUI>\n';
const G1 = [0, 0, 0, 0], ids = t => { const out = []; C.ribWalk(C.xmlParse(t).root, n => { if (n.attrs.id) out.push(n.attrs.id); }); return out.join(' '); };
test('Лента: свойства меняются на месте, несовместимые убираются', () => {
  let t = C.ribSet(RIB, [...G1, 0], { label: 'Счёт "№1" & <b>\nдва', size: null, imageMso: 'Copy' });
  assert.ok(t.includes('<button id="a" label="Счёт &quot;№1&quot; &amp; &lt;b&gt;&#10;два" onAction="M1" imageMso="Copy"/>'), t);
  assert.equal(C.ribAt(C.xmlParse(t).root, [...G1, 0]).attrs.label, 'Счёт "№1" & <b>\nдва');
  t = C.ribSet(t, [...G1, 0], { image: 'my' }); assert.ok(!/imageMso/.test(t) && /image="my"/.test(t));
  t = C.ribSet(t, [...G1, 1], { label: 'B' }); assert.ok(!/getLabel/.test(t));
  assert.equal(C.ribSet(C.ribSet(RIB, G1, { visible: 'false' }), G1, { visible: null }), RIB, 'туда и обратно — тот же текст');
});
test('Лента: вставка, удаление, копия, перенос', () => {
  const add = C.ribAdd(RIB, [0, 0, 0, 1], 0, 'button'); eq(add.path, [0, 0, 0, 1, 0]);
  assert.match(add.text, /<group id="e">\n {10}<button id="btn1"[^\n]*\/>\n {8}<\/group>/);
  assert.equal(ids(C.ribRemove(add.text, add.path)), 't g a b m c e');
  assert.equal(C.ribRemove(RIB, [...G1, 1]), RIB.replace('\n          <button id="b" getLabel="L"/>', ''));
  const cp = C.ribCopy(RIB, [...G1, 2]); assert.equal(ids(cp.text), 't g a b m c m1 c1 e'); eq(cp.path, [...G1, 3]);
  const mv = (from, to, i) => { const r = C.ribMove(RIB, from, to, i); assert.equal(C.xmlParse(r.text).error, null); return [ids(r.text), C.ribAt(C.xmlParse(r.text).root, r.path).attrs.id]; };
  eq(mv([...G1, 0], G1, 2), ['t g b a m c e', 'a']); eq(mv([...G1, 1], G1, 0), ['t g b a m c e', 'b']); eq(mv([...G1, 0], G1, 3), ['t g b m c a e', 'a']);
  eq(mv([...G1, 0], [0, 0, 0, 1], 0), ['t g b m c e a', 'a']); eq(mv([0, 0, 0, 1], [0, 0, 0], 0), ['t e g a b m c', 'e']); eq(mv([...G1, 2, 0], G1, 0), ['t g c a b m e', 'c']);
  assert.ok(!/id="a"[^>]*size/.test(C.ribMove(RIB, [...G1, 0], [...G1, 2], 0).text), 'в меню размера нет');
  eq(mv([...G1, 0], [...G1, 2], 1), ['t g b m c a e', 'a']);
  assert.throws(() => C.ribMove(RIB, [...G1, 2], [...G1, 2], 0), /поставить нельзя|внутрь/); assert.throws(() => C.ribMove(RIB, G1, G1, 0), /нельзя/);
  const root = C.xmlParse(RIB).root;
  eq(C.ribPlace(root, [...G1, 0], 'button'), { parent: G1, index: 1 }); eq(C.ribPlace(root, [...G1, 2, 0], 'button'), { parent: [...G1, 2], index: 1 });
  eq(C.ribPlace(root, null, 'button'), { parent: G1, index: 3 }); eq(C.ribPlace(root, [...G1, 0], 'group'), { parent: [0, 0, 0], index: 1 });
  for (const k of ['tab', 'group', 'button', 'toggleButton', 'checkBox', 'editBox', 'comboBox', 'dropDown', 'menu', 'labelControl', 'separator', 'box']) { const p = C.ribPlace(root, null, k); assert.equal(C.xmlParse(C.ribAdd(RIB, p.parent, p.index, k).text).error, null, k); }
  eq(C.ribPathAt(root, RIB.indexOf('id="c"')), [...G1, 2, 0]);
});
test('Лента: параметры макроса дописываются, имена остаются', () => {
  const w = ['control As IRibbonControl', 'pressed As Boolean'];
  assert.equal(C.vbaAddParams('x\nPublic Sub A(c As IRibbonControl)\nEnd Sub', 2, w), 'x\nPublic Sub A(c As IRibbonControl, pressed As Boolean)\nEnd Sub');
  assert.equal(C.vbaAddParams('Sub Тест\nEnd Sub', 1, w), 'Sub Тест(control As IRibbonControl, pressed As Boolean)\nEnd Sub');
  assert.equal(C.vbaAddParams('Sub A(a, b, c)', 1, w), 'Sub A(a, b, c)');
});
const REN = {
  modules: [
    { path: 'A.bas', name: 'A', kind: 'bas', text: 'Attribute VB_Name = "A"\r\nPublic Sub Go(control As IRibbonControl)\r\nAttribute Go.VB_ProcData.VB_Invoke_Func = "q\\n14"\r\n    Calc 1: Calc 2 \' Calc\r\n    B.Calc _\r\n        3\r\n    MsgBox "Calc"\r\n    Application.Run "B.Calc", 1\r\nEnd Sub' },
    { path: 'B.bas', name: 'B', kind: 'bas', text: 'Attribute VB_Name = "B"\r\n\' считает\r\nPublic Function Calc(x)\r\n    Calc = x\r\nEnd Function\r\n\r\nPrivate Sub Help(Calc2)\r\n    o.Calc 5\r\nEnd Sub' },
    { path: 'C.bas', name: 'C', kind: 'bas', text: 'Attribute VB_Name = "C"\r\nSub T()\r\n    Dim Calc\r\n    Calc = 1\r\nEnd Sub' },
  ],
  ribbons: [{ path: 'r.xml', text: '<customUI><ribbon><tabs><tab id="t"><group id="g"><button id="a" onAction="Go"/><button id="b" onAction="A.Go"/></group></tab></tabs></ribbon></customUI>' }],
  parts: [{ path: 'p.xml', text: '<x macro="[0]!Go"/><x macro="[0]!A.Go"/>' }],
};
test('Надстройка: переименование макроса и модуля везде', () => {
  const G = C.vbaLinks(REN), n = id => G.nodes.get(id);
  let r = C.vbaRename(G, REN, n('p:b.calc'), 'Счёт');
  assert.equal(r.get('A.bas'), REN.modules[0].text.replace("Calc 1: Calc 2 '", "Счёт 1: Счёт 2 '").replace('B.Calc _', 'B.Счёт _').replace('"B.Calc"', '"B.Счёт"'));
  assert.equal(r.get('B.bas'), REN.modules[1].text.replace('Function Calc(', 'Function Счёт(').replace('Calc = x', 'Счёт = x'));
  eq([...r.keys()].sort(), ['A.bas', 'B.bas'], 'переменная Calc в C не тронута');
  r = C.vbaRename(G, REN, n('p:a.go'), 'Пуск');
  assert.ok(r.get('A.bas').includes('Sub Пуск(') && r.get('A.bas').includes('Attribute Пуск.VB_ProcData'));
  assert.ok(/onAction="Пуск".*onAction="A\.Пуск"/.test(r.get('r.xml'))); assert.equal(r.get('p.xml'), '<x macro="[0]!Пуск"/><x macro="[0]!A.Пуск"/>');
  r = C.vbaRename(G, REN, n('m:a'), 'Main');
  assert.ok(r.get('A.bas').startsWith('Attribute VB_Name = "Main"')); assert.ok(/onAction="Go".*onAction="Main\.Go"/.test(r.get('r.xml'))); assert.ok(r.get('p.xml').includes('Main.Go'));
  r = C.vbaRename(G, REN, n('m:b'), 'Calcs'); assert.ok(r.get('A.bas').includes('Calcs.Calc _') && r.get('A.bas').includes('"Calcs.Calc"'));
  for (const [id, name, re] of [['p:a.go', 'Calc', /уже есть/], ['p:a.go', 'B', /модуль/], ['p:a.go', 'Next', /служебное/], ['p:a.go', '1a', /буквы/], ['p:b.calc', 'control', /занято/]]) assert.match(C.vbaRenameWhy(G, n(id), name), re, name);
  assert.equal(C.vbaRenameWhy(G, n('p:a.go'), 'GO'), '');
  // после переименования связи те же
  const next = { ...REN, modules: REN.modules.map(m => ({ ...m, text: C.vbaRename(G, REN, n('p:b.calc'), 'Счёт').get(m.path) || m.text })) };
  assert.equal(C.vbaLinks(next).edges.length, G.edges.length);
});
test('Надстройка: удаление процедуры, имя из подписи', () => {
  const G = C.vbaLinks(REN);
  assert.equal(C.vbaDropProc(REN.modules[1].text, G.nodes.get('p:b.calc')), 'Attribute VB_Name = "B"\r\n\r\nPrivate Sub Help(Calc2)\r\n    o.Calc 5\r\nEnd Sub');
  eq(['Посчитать НДС', '1С отчёт', 'Next', 'ө'].map(C.vbaNameFrom), ['ПосчитатьНДС', 'Кн1СОтчёт', 'NextКн', '']);
  assert.equal(C.vbaFreeName(G, 'Calc'), 'Calc2');
});

test('Переименование: #If с двумя заголовками, книга в строке, интерфейсы, занятые имена', () => {
  const src = (...m) => ({ modules: m.map((t, i) => ({ path: `Макросы/M${i}.bas`, name: 'M' + i, kind: 'bas', text: `Attribute VB_Name = "M${i}"\n${t}` })), ribbons: [], parts: [] });
  const run = (s, id, name) => { const G = C.vbaLinks(s), n = G.nodes.get(id); return [...C.vbaRename(G, s, n, name).values()].join('\n'); };
  const two = src('#If VBA7 Then\nFunction Cb(h As LongPtr)\n#Else\nFunction Cb(h As Long)\n#End If\n Cb = 1\nEnd Function\nSub Beta()\nEnd Sub\nSub T()\n Beta\nEnd Sub');
  assert.match(run(two, 'p:m0.beta', 'GammaLong'), /Sub GammaLong\(\)[\s\S]*\n GammaLong\n/);
  assert.match(run(two, 'p:m0.cb', 'Callback'), /Function Callback\(h As LongPtr\)[\s\S]*Function Callback\(h As Long\)/);
  const book = src('Sub Beta()\nEnd Sub\nSub T()\n Application.Run "\'" & ThisWorkbook.Name & "\'!Beta"\n x.OnAction = "A.xlam!Beta"\n x.OnAction = "\'Beta 5\'"\nEnd Sub');
  const out = run(book, 'p:m0.beta', 'Gamma');
  assert.ok(out.includes('"\'!Gamma"') && out.includes('"A.xlam!Gamma"') && out.includes('"\'Gamma 5\'"'), out);
  assert.throws(() => run(src('Sub Beta()\nEnd Sub', 'Sub T()\n x = Format(1, "0")\nEnd Sub'), 'p:m0.beta', 'Format'), /занято/);
});

test('Лента: кнопка угла остаётся последней и единственной', () => {
  const x = '<customUI xmlns="http://schemas.microsoft.com/office/2009/07/customui"><ribbon><tabs><tab id="t"><group id="g"><button id="a"/><button id="b"/><dialogBoxLauncher><button id="d"/></dialogBoxLauncher></group></tab></tabs></ribbon></customUI>';
  const g = [0, 0, 0, 0], m = C.ribMove(x, [...g, 0], g, 3);
  assert.ok(m.text.indexOf('id="a"') < m.text.indexOf('dialogBoxLauncher') && m.text.indexOf('id="b"') < m.text.indexOf('id="a"'));
  assert.ok(!C.ribRemove(x, [...g, 2, 0]).includes('dialogBoxLauncher'));
  assert.throws(() => C.ribCopy(x, [...g, 2, 0]), /только одна/);
});
