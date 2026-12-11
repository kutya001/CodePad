/* Загружает модули CodePad (обычные браузерные скрипты) в изолированный контекст Node */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILES = [
  'js/core/utils.js', 'js/core/zip.js', 'js/fs/encoding.js', 'js/lang/types.js',
  'js/lang/sql.js', 'js/lang/json.js', 'js/lang/vba.js', 'js/lang/markdown.js', 'js/lang/web.js', 'js/db/schema.js',
  'js/ai/providers.js', 'js/ai/memory.js', 'js/ai/files.js',
];

function load() {
  const store = new Map();
  const ctx = {
    console, TextEncoder, TextDecoder, Blob, Response, URL, setTimeout, clearTimeout,
    CompressionStream: globalThis.CompressionStream, DecompressionStream: globalThis.DecompressionStream,
    atob: globalThis.atob, btoa: globalThis.btoa,
    navigator: { platform: 'Linux' },
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    sessionStorage: { getItem: () => null, setItem: () => { }, removeItem: () => { } },
    sqlFormatter: require('sql-formatter'),
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  // настройки, которые в браузере объявляет project.js
  vm.runInContext("var settings = { vbaEncoding: 'windows-1251', defaultEol: 'LF' };", ctx);
  // заглушки для правок файлов ИИ (в браузере — tabs.js, project.js, assistant.js)
  vm.runInContext("var normEol = s => s.replace(/\\r\\n?/g, '\\n'); var ai = { staged: null, stagedTo: null }; var state = { project: null }; var testFiles = new Map(); async function readProjectText(p) { return testFiles.has(p) ? testFiles.get(p) : null; }", ctx);
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return new Proxy({}, { get: (_, name) => vm.runInContext(String(name), ctx) });
}
module.exports = { load };
