/* Загружает модули CodePad (обычные браузерные скрипты) в изолированный контекст Node */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILES = [
  'js/core/utils.js', 'js/core/zip.js', 'js/fs/encoding.js', 'js/lang/types.js',
  'js/lang/sql.js', 'js/lang/json.js', 'js/lang/vba.js', 'js/lang/markdown.js', 'js/lang/web.js', 'js/db/schema.js',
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
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return new Proxy({}, { get: (_, name) => vm.runInContext(String(name), ctx) });
}
module.exports = { load };
