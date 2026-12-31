/* Загружает модули CodePad (обычные браузерные скрипты) в изолированный контекст Node.
   Порядок берётся из index.html — тот же, что в браузере. Загружаются только модули
   без DOM и Monaco (слой логики): их список — HEADLESS. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const HEADLESS = new Set([
  'js/core/config.js', 'js/core/utils.js', 'js/core/state.js', 'js/core/icons.js', 'js/core/zip.js', 'js/fs/encoding.js', 'js/fs/ovba.js', 'js/fs/office.js',
  'js/lang/types.js', 'js/lang/syntax-grammar.js', 'js/lang/syntax.js', 'js/lang/sql.js', 'js/lang/table.js', 'js/lang/json.js', 'js/lang/vba.js', 'js/lang/xml.js', 'js/lang/vba-links.js', 'js/lang/ribbon.js', 'js/lang/vba-rename.js', 'js/lang/text-ops.js', 'js/lang/smart.js', 'js/lang/markdown.js', 'js/lang/md-edit.js', 'js/lang/web.js',
  'js/design/model.js', 'js/design/kit.js', 'js/design/blocks.js', 'js/design/pages.js', 'js/db/schema.js', 'js/ai/providers.js', 'js/ai/memory.js', 'js/ai/files.js',
]);

/** Скрипты из index.html в порядке подключения */
function scriptOrder() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  return [...html.matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
}

function load() {
  const order = scriptOrder();
  const missing = [...HEADLESS].filter(f => !order.includes(f));
  if (missing.length) throw new Error('В index.html нет модулей: ' + missing.join(', '));
  const store = new Map();
  const ctx = {
    console, TextEncoder, TextDecoder, Blob, Response, URL, setTimeout, clearTimeout,
    CompressionStream: globalThis.CompressionStream, DecompressionStream: globalThis.DecompressionStream,
    atob: globalThis.atob, btoa: globalThis.btoa,
    navigator: { platform: 'Linux' },
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    sessionStorage: { getItem: () => null, setItem: () => { }, removeItem: () => { } },
    sqlFormatter: require('sql-formatter'), marked: require('marked'),
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  // заглушки для правок файлов ИИ (в браузере — editor/tabs.js, fs/project.js, ai/assistant.js)
  vm.runInContext("var normEol = s => s.replace(/\\r\\n?/g, '\\n'); var ai = { staged: null, stagedTo: null }; var testFiles = new Map(); async function readProjectText(p) { return testFiles.has(p) ? testFiles.get(p) : null; }", ctx);
  for (const f of order.filter(f => HEADLESS.has(f))) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return new Proxy({}, { get: (_, name) => vm.runInContext(String(name), ctx) });
}
module.exports = { load, scriptOrder, HEADLESS, ROOT };
