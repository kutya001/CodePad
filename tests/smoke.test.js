/* Дымовой тест: всё приложение запускается в jsdom.
   Скрипты подключаются в порядке index.html, Monaco и библиотеки с CDN
   заменены заглушками. Проверяет, что модули загружаются без ошибок,
   init() строит интерфейс, а основные команды открывают окна и вкладки. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { scriptOrder, ROOT } = require('./load.js');

/** Заглушка «на всё»: любое свойство и любой вызов дают новую заглушку */
function universal(name = 'stub', own = {}) {
  const fn = function () { };
  Object.assign(fn, own);
  return new Proxy(fn, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === 'then') return undefined; // не thenable
      if (k === Symbol.iterator) return function* () { };
      if (k === 'toString' || k === 'valueOf') return () => '';
      if (!(k in t)) t[k] = universal(name + '.' + String(k));
      return t[k];
    },
    apply: () => universal(name + '()'),
    construct: () => universal('new ' + name),
  });
}

/** Monaco: заглушка «на всё», но модели и редактор хранят настоящий текст */
function fakeMonaco() {
  const range = () => ({ startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 });
  const model = (value = '', lang = 'plaintext') => {
    let v = String(value), ver = 1; const subs = new Set();
    const lines = () => v.split('\n');
    return universal('model', {
      getValueLength: () => v.length, getValue: () => v, setValue: x => { v = String(x); ver++; }, getLanguageId: () => lang,
      getLineCount: () => lines().length, getLineContent: n => lines()[n - 1] || '', getLineMaxColumn: n => (lines()[n - 1] || '').length + 1,
      getFullModelRange: range, getValueInRange: () => '', getVersionId: () => ver, getAlternativeVersionId: () => ver,
      getEOL: () => '\n', isDisposed: () => false, getOffsetAt: () => 0, getPositionAt: () => ({ lineNumber: 1, column: 1 }),
      getWordAtPosition: () => null, findMatches: () => [], getLinesContent: () => lines(),
      onDidChangeContent: f => { subs.add(f); return { dispose: () => subs.delete(f) }; },
      pushEditOperations: (_, edits) => {
        const off = (l, c) => lines().slice(0, l - 1).reduce((n, x) => n + x.length + 1, 0) + c - 1;
        const at = edits.map(e => ({ a: off(e.range.startLineNumber, e.range.startColumn), b: off(e.range.endLineNumber, e.range.endColumn), text: String(e.text).replace(/\r\n?/g, '\n') })).sort((x, y) => y.a - x.a);
        for (const e of at) v = v.slice(0, e.a) + e.text + v.slice(e.b);
        ver++; for (const f of subs) f({ changes: edits.map(e => ({ range: e.range, text: String(e.text) })) });
        return null;
      },
    });
  };
  let cur = null;
  const editor = universal('editor', {
    getModel: () => cur, setModel: m => { cur = m; }, getValue: () => cur ? cur.getValue() : '',
    getPosition: () => ({ lineNumber: 1, column: 1 }), getSelection: () => Object.assign(range(), { isEmpty: () => true }),
    getSelections: () => [], getScrollTop: () => 0, getScrollLeft: () => 0, saveViewState: () => null,
  });
  class Range { constructor(a, b, c, d) { Object.assign(this, { startLineNumber: a, startColumn: b, endLineNumber: c, endColumn: d }); } isEmpty() { return this.startLineNumber === this.endLineNumber && this.startColumn === this.endColumn; } }
  return universal('monaco', { Range, editor: universal('monaco.editor', { create: () => editor, createModel: model, getModels: () => [] }) });
}

/** Окно браузера с заглушками внешних библиотек. single — однофайловая сборка dist/CodePad.html */
async function boot({ single = false } = {}) {
  const src = single ? 'dist/CodePad.html' : 'index.html';
  let html = fs.readFileSync(path.join(ROOT, src), 'utf8')
    .replace(/<script src="https?:[^"]+"><\/script>/g, '')
    .replace(/<link rel="stylesheet"[^>]*>/g, '');
  if (!single) html = html.replace(/<script src="js\/[^"]+"><\/script>/g, '');
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('error', (...a) => errors.push(a.map(String).join(' ')));
  vc.on('jsdomError', e => errors.push(String(e && (e.stack || e.message) || e)));
  const dom = new JSDOM(html, {
    url: 'http://localhost:8080/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      const { indexedDB, IDBKeyRange } = require('fake-indexeddb');
      Object.assign(w, { indexedDB, IDBKeyRange, TextEncoder, TextDecoder, CompressionStream, DecompressionStream, structuredClone });
      w.matchMedia = () => ({ matches: false, addEventListener() { }, removeEventListener() { }, addListener() { }, removeListener() { } });
      w.ResizeObserver = class { observe() { } unobserve() { } disconnect() { } };
      w.IntersectionObserver = w.ResizeObserver;
      w.HTMLCanvasElement.prototype.getContext = () => universal('ctx');
      w.scrollTo = () => { };
      w.Element.prototype.scrollIntoView = function () { };
      // библиотеки с CDN — те же версии, что подключает index.html
      w.marked = require('marked');
      w.DOMPurify = require('dompurify')(w);
      w.hljs = universal('hljs');
      w.sqlFormatter = require('sql-formatter');
      w.monaco = fakeMonaco();
      w.require = Object.assign((deps, ok) => setTimeout(() => ok(w.monaco), 0), { config() { } });
      w.addEventListener('error', e => errors.push('error: ' + (e.error && e.error.stack || e.message)));
      w.addEventListener('unhandledrejection', e => errors.push('unhandledrejection: ' + (e.reason && e.reason.stack || e.reason)));
    },
  });
  const w = dom.window;
  if (!single) for (const f of scriptOrder()) {
    // как <script> в браузере: общая глобальная область для const/let всех модулей
    const s = w.document.createElement('script');
    s.textContent = fs.readFileSync(path.join(ROOT, f), 'utf8') + '\n//# sourceURL=' + f;
    w.document.body.append(s);
  }
  // дождаться init(): заставка #boot убирается после запуска
  for (let i = 0; i < 100 && w.document.querySelector('#boot:not(.hide)'); i++) await new Promise(r => setTimeout(r, 20));
  return { w, errors, dom };
}

test('Запуск: модули загружаются, init() строит интерфейс', async () => {
  const { w, errors, dom } = await boot();
  try {
    assert.deepEqual(errors, []);
    assert.equal(typeof w.CodePad, 'object', 'window.CodePad не объявлен');
    const boot = w.document.querySelector('#boot');
    assert.ok(!boot || boot.classList.contains('hide'), 'заставка не убрана — init() не завершился: ' + (boot && boot.textContent.trim()));
    assert.ok(w.document.querySelectorAll('#menus > *').length >= 4, 'меню не построено');
    // простой вид: сразу чистый лист, панели закрыты
    assert.deepEqual([...w.eval('state').tabs.map(t => t.name)], ['Новый 1.txt']);
    assert.ok(w.document.querySelector('#sidebar').hidden && w.document.querySelector('#rightPanel').hidden, 'панели при первом запуске должны быть скрыты');
    assert.ok(w.document.querySelectorAll('#mainTools button').length > 3, 'панель инструментов не построена');
  } finally { dom.window.close(); }
});

test('Запуск: окна и новые файлы всех типов открываются без ошибок', async () => {
  const { w, errors, dom } = await boot();
  try {
    const run = async id => { await w.runCmd(id); await new Promise(r => setTimeout(r, 30)); };
    for (const id of ['newSql', 'newMd', 'newJson', 'newVba', 'newHtml', 'newCss', 'newJs', 'newText']) await run(id);
    assert.equal(w.eval('state').tabs.length, 8, 'открыто вкладок: ' + w.eval('state').tabs.length);
    assert.deepEqual([...w.eval('state').tabs.map(t => t.type)], ['sql', 'md', 'json', 'vba', 'html', 'css', 'js', 'text']);
    for (const t of [...w.eval('state').tabs]) { w.activateTab(t); await new Promise(r => setTimeout(r, 10)); }
    let opened = 0;
    // окна ждут ответа пользователя — не ждём их, только проверяем, что открылись
    for (const id of ['syntaxStyles', 'settings', 'about', 'shortcuts', 'aiSettings', 'palette', 'projects', 'newProject', 'dbSchema', 'aiChat', 'ghPanel', 'installApp', 'tour', 'columnEdit', 'textStats', 'hashes', 'welcome']) {
      w.runCmd(id);
      await new Promise(r => setTimeout(r, 30));
      if (w.document.querySelector('.modal-back, .palette, .palette-back, #paneAi:not([hidden]), #paneGit:not([hidden])')) opened++;
      w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      w.document.querySelectorAll('.modal-back').forEach(n => n.remove());
    }
    assert.ok(opened >= 6, 'открылось окон: ' + opened);
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});

test('Меню: все пункты и вложенные меню строятся, команды существуют', async () => {
  const { w, errors, dom } = await boot();
  try {
    for (const type of ['newSql', 'newMd', 'newHtml', 'newVba']) {
      w.runCmd(type);
      const walk = (items, where, depth) => {
        for (const it of items.filter(Boolean)) {
          if (it.sep || it.header) continue;
          assert.ok(it.label, 'пункт без подписи: ' + where);
          assert.ok(it.run || it.sub, 'пункт без действия: ' + where + ' → ' + it.label);
          if (it.sub && depth < 4) walk(it.sub(), where + ' → ' + it.label, depth + 1);
        }
      };
      for (const [name, items] of Object.entries(w.eval('MENUS'))) { assert.ok(!items().includes(undefined), name); walk(items(), name, 0); }
    }
    assert.deepEqual(w.eval("Object.values(Object.assign({}, KEYMAP, NPP_KEYS)).filter(id => !CMD[id])").length, 0, 'клавиши без команд');
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});

test('Надстройка: окно связей по открытым модулям VBA', async () => {
  const { w, errors, dom } = await boot();
  try {
    w.newUntitled('vba', 'Attribute VB_Name = "A"\nSub One()\n  Two\nEnd Sub\nPrivate Sub Two()\nEnd Sub');
    await w.runCmd('vbaLinks');
    const win = w.document.querySelector('.adn');
    assert.ok(win && !win.hidden);
    for (const t of win.querySelectorAll('.seg-btn')) t.click();
    w.eval("adnSelect('p:a.one')");
    assert.deepEqual([...win.querySelectorAll('.adn-box b')].map(x => x.textContent), ['One', 'Two']);
    w.eval('adnClose()');
    assert.ok(win.hidden);
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});

test('Вкладки: закрытая возвращается с текстом, последняя заменяется чистым листом', async () => {
  const { w, errors, dom } = await boot();
  try {
    const st = w.eval('state');
    w.newUntitled('sql', 'select 1');
    assert.equal(st.tabs.length, 1, 'пустой стартовый лист должен уступить место');
    await w.closeTab(st.active, { force: true });
    assert.deepEqual([...st.tabs.map(t => t.name)], ['Новый 1.txt']);
    assert.equal(st.closed[st.closed.length - 1].text, 'select 1');
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});

test('Markdown: «Живой» режим показывает документ и открывает блок для правки', async () => {
  const { w, errors, dom } = await boot();
  try {
    w.newUntitled('md', '# Заголовок');
    // Monaco в тесте — заглушка, поэтому текст отдаём сами
    const lines = ['# Заголовок', '', '- [ ] дело **важное**', '', '| а | б |', '| - | - |', '| 1 | 2 |', '', '<img src=x onerror="w=1"> текст'];
    const ev = s => w.eval(s);
    w.setViewMode('live');
    ev(`ml.lines = ${JSON.stringify(lines)}; mlSync(null); for (const b of ml.blocks) if (!b.el._ok) mlRender(b);`);
    const doc = w.document.querySelector('#mdLive .ml-doc');
    assert.equal(doc.querySelectorAll('.ml-blk').length, 4);
    assert.equal(doc.querySelector('h1').textContent, 'Заголовок');
    assert.ok(doc.querySelector('.ml-li input[type=checkbox]') && doc.querySelector('.ml-li strong'));
    assert.equal(doc.querySelectorAll('td[data-r="1"]').length, 2);
    assert.ok(!/onerror/.test(doc.innerHTML), 'обработчики событий вычищены');
    ev('mlOpen(ml.blocks[0], [0, 3])');
    const ta = w.mdLiveActiveField ? w.mdLiveActiveField() : ev('mdLiveActiveField()');
    assert.equal((ta || doc.querySelector('textarea')).value, '# Заголовок');
    w.setViewMode('editor');
    assert.equal(ev('ml.tab'), null);
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});

test('Безопасность: чужой Markdown не подменяет окно и не даёт ссылок со схемой javascript', async () => {
  const { w, errors, dom } = await boot();
  try {
    const clean = h => w.eval(`mdClean(${JSON.stringify(h)})`);
    const bad = clean('<div class="modal-back md-x" style="position:fixed;inset:0;background:url(//e);color:red"><form action="//e"><input name="k"><button>Войти</button></form></div>');
    assert.ok(!/form|button|<input|position|url|modal-back/.test(bad), bad);
    assert.match(bad, /color:\s*red/); assert.match(bad, /class="md-x"/);
    assert.match(clean('<ul><li><input type="checkbox" checked> дело</li></ul>'), /type="checkbox"/);
    for (const p of ['javascript:alert(1)//.md', 'data:text/html,x.md']) assert.match(w.eval(`mdFileHref(${JSON.stringify(p)})`), /^\.\/[^:]*$/);
    assert.equal(w.eval("mdFileHref('../Мой файл.md')"), '../' + encodeURIComponent('Мой файл.md'));
    assert.ok(!/securityLevel/.test(w.eval('renderMermaid.toString()')) && /sandbox: 'allow-scripts'/.test(w.eval('mermaidPort.toString()')), 'Mermaid рисует только в песочнице');
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});

/** «Живой» режим с текстом; sel(a, b) — выделить мышью от узла a до узла b, key — клавиша без открытого поля */
async function live(text) {
  const b = await boot(), { w } = b, ev = s => w.eval(s);
  w.newUntitled('md', text); w.setViewMode('live');
  ev('for (const b of ml.blocks) if (!b.el._ok) mlRender(b);');
  const val = () => ev('state.active.model.getValue()');
  const sel = (a, z) => { const r = w.document.createRange(), s = w.getSelection(); r.setStart(a, 0); r.setEnd(z, z.childNodes.length); s.removeAllRanges(); s.addRange(r); };
  const key = k => w.document.querySelector('.ml-scroll').dispatchEvent(new w.KeyboardEvent('keydown', { key: k, code: k, bubbles: true, cancelable: true }));
  return { ...b, ev, val, sel, key, $$: q => [...w.document.querySelectorAll('#mdLive ' + q)] };
}
const TBL = 'до\n\n| а   | б   |\n| --- | --- |\n| 1   | 2   |\n| 3   | 4   |\n\nпосле';
test('Живой режим: команды берут выделение с документа, а не весь файл', async () => {
  const { w, dom, errors, val, sel, $$ } = await live('b\n\nверх\n\nниз\n\nпоследний');
  try {
    sel($$('.ml-t-para')[1], $$('.ml-t-para')[2]);
    w.runCmd('upper'); assert.equal(val(), 'b\n\nВЕРХ\n\nНИЗ\n\nпоследний');
    w.runCmd('lower'); assert.equal(val(), 'b\n\nверх\n\nниз\n\nпоследний', 'выделение осталось для следующей команды');
    w.runCmd('sortLinesDesc'); assert.ok(val().startsWith('b\n\n') && val().endsWith('\n\nпоследний') && val().includes('низ\nверх'), val());
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});
test('Живой режим: команды и Delete в таблице меняют только выделенные ячейки', async () => {
  const { w, dom, errors, val, sel, key, ev, $$ } = await live(TBL);
  try {
    ev("mlMove([4, 0], null, { rc: [1, 0], all: true })"); w.runCmd('b64Enc');
    assert.equal(val().match(/\| MQ== /g).length, 1); assert.ok(val().startsWith('до\n') && val().endsWith('\nпосле'));
    ev("mlReplace(0, 4, '1'); mlClose(); mlSync(null)"); assert.equal(val(), TBL);
    sel($$('td')[0], $$('td')[1]); w.runCmd('sortLines'); assert.equal(val(), TBL, 'сортировка по ячейкам не делится');
    sel($$('th')[1], $$('td')[1]); key('Delete');
    assert.equal(val(), 'до\n\n| а   | б   |\n| --- | --- |\n|     |     |\n| 3   | 4   |\n\nпосле');
    ev('mlClose(); mlSync(null)'); sel($$('td')[3], $$('.ml-t-para')[1]); key('Delete');
    assert.equal(val(), 'до\n\n| а   | б   |\n| --- | --- |\n|     |     |\n| 3   |     |\n\n');
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});
test('Живой режим: «Только чтение» не даёт менять документ', async () => {
  const src = '- [ ] дело\n\n' + TBL, { w, dom, errors, val, sel, key, ev, $$ } = await live(src);
  try {
    w.runCmd('readOnly');
    $$('input[type=checkbox]')[0].click(); assert.equal($$('input[type=checkbox]')[0].checked, false);
    ev('mlMove([2, 1])'); assert.equal(ev('ml.act.ta.readOnly'), true);
    ev("ml.act.ta.value = 'другое'; ml.act.ta.dispatchEvent(new Event('input')); mlEnter(false); mlTab(1); mlBlockOp('del')");
    for (const c of ['mdBold', 'mdH1', 'mdTable', 'upper', 'sortLines', 'undo', 'insertDate', 'mdCodeBlock']) w.runCmd(c);
    ev("mdLiveInsertText('x', true); mlTableOp('rowDel', ml.blocks.find(b => b.type === 'table'), 1, 0); if (ml.act) mlClose(); mlSync(null)");
    sel($$('.ml-t-para')[0], $$('.ml-t-para')[1]); key('Delete');
    assert.equal(val(), src);
    w.document.querySelectorAll('.modal-back').forEach(n => n.remove());
    w.runCmd('readOnly'); ev("mlMove([2, 2]); mlReplace(2, 2, '!')"); assert.ok(val().includes('до!'));
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});
test('Живой режим: файл обновился с диска — ввод остаётся в своём абзаце', async () => {
  const { w, dom, errors, val, ev } = await live('# Т\n\nабзац\n\nконец');
  try {
    const load = s => { w.__b = new TextEncoder().encode(s); ev('reloadTabFromBytes(state.active, new Uint8Array(__b))'); };
    ev('mlMove([2, 5])'); load('# Т!\n\nновое\n\nабзац\n\nконец.');
    ev("mlReplace(ml.act.ta.selectionStart, ml.act.ta.selectionStart, '+')");
    assert.equal(val(), '# Т!\n\nновое\n\nабзац+\n\nконец.');
    load('# Т\n\nиное\n\nконец'); assert.equal(ev('ml.act'), null, 'абзаца больше нет — поле закрыто');
    assert.equal(val(), '# Т\n\nиное\n\nконец');
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});

test('Однофайловая версия dist/CodePad.html запускается', async t => {
  if (!fs.existsSync(path.join(ROOT, 'dist/CodePad.html'))) { t.skip('нет dist/CodePad.html — сначала npm run build'); return; }
  const { w, errors, dom } = await boot({ single: true });
  try {
    assert.deepEqual(errors, []);
    const boot = w.document.querySelector('#boot');
    assert.ok(!boot || boot.classList.contains('hide'), 'init() не завершился');
    assert.ok(w.document.querySelectorAll('#menus > *').length >= 4, 'меню не построено');
    // простой вид: сразу чистый лист, панели закрыты
    assert.deepEqual([...w.eval('state').tabs.map(t => t.name)], ['Новый 1.txt']);
    assert.ok(w.document.querySelector('#sidebar').hidden && w.document.querySelector('#rightPanel').hidden, 'панели при первом запуске должны быть скрыты');
  } finally { dom.window.close(); }
});

test('Надстройка: лента и код вместе', async () => {
  const { w, errors, dom } = await boot();
  try {
    w.eval(`state.project = { id: 'x', name: 'x', addin: true, root: { children: [], path: '' }, handle: {} };
      adnLoad = async () => adn.G = vbaLinks({ ribbons: [{ path: 'Лента/customUI14.xml', text: '<customUI xmlns="http://schemas.microsoft.com/office/2009/07/customui"><ribbon><tabs><tab id="t" label="T"><group id="g" label="G"><button id="a" label="Да" onAction="One"/><button id="b" onAction="Нет"/><menu id="m"><button id="c"/></menu></group></tab></tabs></ribbon></customUI>' }],
        modules: [{ path: 'Макросы/Модули/A.bas', name: 'A', kind: 'bas', text: 'Attribute VB_Name = "A"\\nSub One()\\nEnd Sub' }] });
      adkCode = async p => { window.went = p; };`);
    await w.eval('adkShow()');
    const dock = w.document.querySelector('#adnDock'), ctl = [...dock.querySelectorAll('.adn-ctl')];
    assert.ok(!dock.hidden && !/null|undefined/.test(dock.textContent));
    assert.equal(ctl.length, 4); assert.ok(ctl[1].classList.contains('bad'));
    ctl[0].click();
    assert.equal(w.went, 'Макросы/Модули/A.bas');
    assert.equal(w.document.querySelector('.adk-props [data-k=label]').value, 'Да');
    assert.match(w.document.querySelector('.adk-warn').textContent, /control As IRibbonControl/);
    assert.equal(w.document.querySelectorAll('#adnMods .adn-grp').length, 1);
    assert.match(w.document.querySelector('.adk-bad').textContent, /2/);
    w.document.querySelector('.adk-bad').click();
    assert.equal(w.document.querySelectorAll('.adk-err').length, 2); assert.match(w.document.querySelector('.adk-props').textContent, /Исправить всё/);
    w.eval("adkCtlMenu([0,0,0,0,0], 5, 5)"); assert.match(w.document.querySelector('.menu').textContent, /Изменить подпись/); w.eval('closeMenus()');
    w.eval("adk.q = 'да'; adkMods()"); assert.match(w.document.querySelector('#adnMods .adn-list').textContent, /на ленте/);
    w.eval("adk.q = ''; adk.proc = 'p:a.one'; adkPath()"); assert.match(w.document.querySelector('#adnPath').textContent, /Да.*One/);
    w.eval('adkNewButton(adn.G.nodes.get("p:a.one"))'); assert.match(w.document.querySelector('.modal .field-hint').textContent, /обработчик Кн_One/);
    w.eval('adkHide()'); assert.ok(dock.hidden);
    w.eval('state.project = null');
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});

/** Файл «на диске» для проверок: запись занимает время, как настоящая */
function fakeDisk(w, name, text, lm = 1) {
  const h = {
    kind: 'file', name, text, lm, slow: 0, isSameEntry: async o => o === h, queryPermission: async () => 'granted', requestPermission: async () => 'granted',
    getFile: async () => { const f = new w.File([h.text], name, { lastModified: h.lm }), b = new TextEncoder().encode(h.text); f.arrayBuffer = async () => b.buffer.slice(0); return f; },
    createWritable: async () => { let b = ''; return { write: async x => { b = Buffer.from(x).toString(); }, close: async () => { await new Promise(r => setTimeout(r, h.slow)); h.text = b; h.lm++; } }; },
  };
  return h;
}
const same = x => JSON.parse(JSON.stringify(x));
const wait = ms => new Promise(r => setTimeout(r, ms));
const typeIn = (w, t, x) => t.model.pushEditOperations([], [{ range: new w.monaco.Range(1, 1, 1, 1), text: x }], () => null);

test('Сохранность: правка во время записи, чужие изменения, одинаковые имена, закрытие дважды', async () => {
  const { w, errors, dom } = await boot();
  try {
    const S = w.eval('state'), st = w.eval('settings');
    // печатают, пока файл пишется
    const a = fakeDisk(w, 'a.txt', 'base'); a.slow = 60;
    const t = await w.openFileHandle(a); typeIn(w, t, '1');
    const p = w.saveTab(t); await wait(20); typeIn(w, t, '2'); await p;
    assert.equal(a.text, '1base'); assert.ok(w.isDirty(t), 'новая правка помечена сохранённой');
    // файл поменяла другая программа — автосохранение не затирает
    st.autosave = 'delay';
    const e = fakeDisk(w, 'e.txt', 'base'), te = await w.openFileHandle(e); typeIn(w, te, 'моё ');
    e.text = 'чужое'; e.lm = 99; await wait(1700);
    assert.equal(e.text, 'чужое'); st.autosave = 'off';
    // одинаковые имена из разных папок: черновик одного не попадает в другой
    const q1 = await w.openFileHandle(fakeDisk(w, 'q.sql', 'select A')); typeIn(w, q1, '--x '); await w.saveDraft(q1);
    const q2 = await w.openFileHandle(fakeDisk(w, 'q.sql', 'select B'));
    assert.equal(q2.model.getValue(), 'select B');
    // закрыли дважды — чужая вкладка цела
    const n = S.tabs.length; await Promise.all([w.closeTab(q2, { force: true }), w.closeTab(q2, { force: true })]);
    assert.equal(S.tabs.length, n - 1);
    // новый файл с готовым текстом переживает перезапуск
    const u = w.newUntitled('sql', 'SELECT 1'); assert.ok(w.isDirty(u)); await wait(50);
    S.tabs.length = 0; await w.restoreUntitled();
    assert.ok(S.tabs.some(x => x.model.getValue() === 'SELECT 1'));
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});

test('Как в Notepad++: окна, история версий, свои клавиши', async () => {
  const { w, errors, dom } = await boot();
  try {
    const h = fakeDisk(w, 'v.sql', 'SELECT 1'), t = await w.openFileHandle(h);
    typeIn(w, t, '-- '); await w.saveTab(t); await wait(80);
    for (const [id, re] of [['fileHistory', /до первой правки/], ['charMap', /Кыргызские/], ['keysEdit', /назначить/], ['sessions', /Сеансы/], ['renameFile', /Переименовать/], ['findAllHere', null]]) {
      w.runCmd(id); await wait(60);
      const m = w.document.querySelector('.modal');
      if (re) assert.match(m ? m.textContent : '', re, id); else assert.ok(w.document.querySelector('.found-list'), id);
      w.document.querySelectorAll('.modal-back').forEach(x => x.remove());
    }
    const day = 864e5, now = 10 * day, v = Array.from({ length: 30 }, (_, i) => ({ at: now - 2 * day - i * 6e4, text: 'x' }));
    assert.ok(w.histThin(v, now).length < 5, 'старые версии прореживаются'); assert.equal(w.histThin([{ at: now, text: 'x' }, { at: now - 1, text: 'y' }], now).length, 2);
    // ответ ИИ — чужой текст
    const s = w.aiSafeHtml('<style>#app{display:none}</style><form action="https://x"><input></form><img src="https://x/?q=1" alt="схема"><a href="https://x">y</a><button data-act="copy">к</button>');
    assert.ok(!/<style|<form|<input|<img/.test(s) && /target="_blank"/.test(s) && /data-act/.test(s) && /схема/.test(s), s);
    const ig = w.ghIgnoreMatcher('secret/**\n[Bb]in/\n*.log\n!keep.log');
    assert.deepEqual(['secret/k.txt', 'bin/a', 'x.log', 'keep.log', 'a.js'].map(ig), [true, true, true, false, false]);
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});

test('Надстройка: Ctrl+S пишет в файл; правка во время записи не теряется; проект ждёт записи', async () => {
  const { w, errors, dom } = await boot();
  try {
    w.fx = new w.Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'addin.xlsm')));
    w.Blob = Blob; w.File = File; w.Response = Response;
    // дескриптор с методами в поддельную IndexedDB не кладётся — запись «addin:…» держим в памяти
    const r = await w.eval(`(async () => {
      const mem = new Map(), g = IDB.get.bind(IDB), s = IDB.set.bind(IDB), en = IDB.entries.bind(IDB), own = k => String(k).startsWith('addin:');
      IDB.get = async k => own(k) ? mem.has(k) ? Object.assign({}, mem.get(k)) : undefined : g(k);
      IDB.set = async (k, v) => own(k) ? void mem.set(k, Object.assign({}, v)) : s(k, v);
      IDB.entries = async p => p === 'addin:' ? [...mem] : en(p);
      const disk = name => { const h = { kind: 'file', name, data: fx, lm: 1, slow: 0, isSameEntry: async o => o === h, queryPermission: async () => 'granted', requestPermission: async () => 'granted',
        getFile: async () => new File([h.data], name, { lastModified: h.lm }),
        createWritable: async () => { let d; return { write: async b => { d = new Uint8Array(b); }, close: async () => { h.closing = true; await sleep(h.slow); h.data = d; h.lm++; } }; } }; return h; };
      const code = async h => (await officeSplit(h.data, 'x')).files.filter(f => officeIsCode(f.path)).map(f => bytesToText(f.data, f.path)).join('\\n');
      const edit = async x => { const f = (await getFileIndex()).find(f => f.path.startsWith('Макросы/') && f.path.endsWith('.bas')); await openFileByPath(f.path); const t = findTabByPath(f.path); t.model.pushEditOperations([], [{ range: new monaco.Range(t.model.getLineCount(), 1, t.model.getLineCount(), 1), text: x }], () => null); adnTouch(); };
      const out = {}, A = disk('A.xlam');
      await addinOpenFile(await A.getFile(), A);
      await edit("' ONE\\n"); await addinSave();
      out.saved = (await code(A)).includes('ONE'); out.clean = adn.rec.dirty; out.stored = mem.get(adnKey()).dirty;
      A.slow = 120; A.closing = false; await edit("' TWO\\n");
      const p = addinSave(); while (!A.closing) await sleep(5);
      adnTouch(); const c = closeProject().then(() => { out.closedAfter = A.lm; });
      out.held = !!state.project; await p; out.late = adn.rec && adn.rec.dirty; await c; out.lm = A.lm;
      return out;
    })()`);
    assert.deepEqual(same(r), { saved: true, clean: false, stored: false, held: true, late: true, closedAfter: 3, lm: 3 });
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});
