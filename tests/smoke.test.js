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
    let v = String(value), ver = 1;
    const lines = () => v.split('\n');
    return universal('model', {
      getValueLength: () => v.length, getValue: () => v, setValue: x => { v = String(x); ver++; }, getLanguageId: () => lang,
      getLineCount: () => lines().length, getLineContent: n => lines()[n - 1] || '', getLineMaxColumn: n => (lines()[n - 1] || '').length + 1,
      getFullModelRange: range, getValueInRange: () => '', getVersionId: () => ver, getAlternativeVersionId: () => ver,
      getEOL: () => '\n', isDisposed: () => false, getOffsetAt: () => 0, getPositionAt: () => ({ lineNumber: 1, column: 1 }),
      getWordAtPosition: () => null, findMatches: () => [], getLinesContent: () => lines(),
    });
  };
  let cur = null;
  const editor = universal('editor', {
    getModel: () => cur, setModel: m => { cur = m; }, getValue: () => cur ? cur.getValue() : '',
    getPosition: () => ({ lineNumber: 1, column: 1 }), getSelection: () => Object.assign(range(), { isEmpty: () => true }),
    getSelections: () => [], getScrollTop: () => 0, getScrollLeft: () => 0, saveViewState: () => null,
  });
  return universal('monaco', { editor: universal('monaco.editor', { create: () => editor, createModel: model, getModels: () => [] }) });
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
