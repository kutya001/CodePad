'use strict';
/* ============================================================
   Общие утилиты: DOM, строки, пути, хранилища (localStorage, IndexedDB)
   Все скрипты подключаются обычными <script> и делят глобальную область.
   ============================================================ */
const CDN = 'https://cdn.jsdelivr.net/npm/';
const MONACO_BASE = CDN + 'monaco-editor@0.52.2/min/';
const MERMAID_URL = CDN + 'mermaid@10.9.1/dist/mermaid.esm.min.mjs';
const EMMET_URL = CDN + 'emmet-monaco-es@5.7.0/dist/emmet-monaco.min.js';
const APP_NAME = 'CodePad';
const APP_VERSION = '2.3';
const REPO_URL = 'https://github.com/kutya001/CodePad';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k === 'text') n.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, '');
    else n.setAttribute(k, v);
  }
  for (const c of kids.flat()) {
    if (c == null || c === false) continue;
    n.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return n;
}
const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function debounce(fn, ms) {
  let t;
  const f = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  f.cancel = () => clearTimeout(t);
  f.flush = (...a) => { clearTimeout(t); fn(...a); };
  return f;
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = ms => new Promise(r => setTimeout(r, ms));
function fmtSize(n) {
  if (n < 1024) return n + ' Б';
  if (n < 1048576) return (n / 1024).toFixed(1).replace('.', ',') + ' КБ';
  return (n / 1048576).toFixed(1).replace('.', ',') + ' МБ';
}
function fmtDate(t) {
  if (!t) return '';
  const d = new Date(t), now = new Date();
  if (d.toDateString() === now.toDateString()) return 'сегодня, ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}
function extOf(name) { const i = name.lastIndexOf('.'); return i > 0 ? name.slice(i + 1).toLowerCase() : ''; }
function stemOf(name) { const i = name.lastIndexOf('.'); return i > 0 ? name.slice(0, i) : name; }
function baseName(path) { const i = path.lastIndexOf('/'); return i >= 0 ? path.slice(i + 1) : path; }
function plural(n, one, few, many) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}
function dirOf(path) { const i = path.lastIndexOf('/'); return i >= 0 ? path.slice(0, i) : ''; }
function joinPath(...p) { return p.filter(Boolean).join('/'); }
function normalizePath(p) {
  const out = [];
  for (const s of p.replace(/\\/g, '/').split('/')) {
    if (!s || s === '.') continue;
    if (s === '..') out.pop(); else out.push(s);
  }
  return out.join('/');
}
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const hasFS = 'showDirectoryPicker' in window;

const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon',
  avif: 'image/avif', bmp: 'image/bmp', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', eot: 'application/vnd.ms-fontobject',
  mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', json: 'application/json', txt: 'text/plain',
  html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', md: 'text/markdown', csv: 'text/csv', xml: 'application/xml', pdf: 'application/pdf',
};
const mimeOf = name => MIME[extOf(name)] || 'application/octet-stream';

function bytesToBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function utf8ToBase64(text) { return bytesToBase64(new TextEncoder().encode(text)); }

/** Подгружает внешний скрипт один раз */
const _scripts = new Map();
function loadScript(url) {
  if (!_scripts.has(url)) _scripts.set(url, new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = url; s.async = true;
    s.onload = () => res(); s.onerror = () => { _scripts.delete(url); rej(new Error('Не удалось загрузить ' + url)); };
    document.head.append(s);
  }));
  return _scripts.get(url);
}

/* ---------- localStorage ---------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem('codepad.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('codepad.' + k, JSON.stringify(v)); } catch { /* квота */ } },
  del(k) { try { localStorage.removeItem('codepad.' + k); } catch { } },
};
const SS = {
  get(k, d) { try { const v = sessionStorage.getItem('codepad.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { sessionStorage.setItem('codepad.' + k, JSON.stringify(v)); } catch { } },
  del(k) { try { sessionStorage.removeItem('codepad.' + k); } catch { } },
};

/* ---------- IndexedDB (ключ-значение: дескрипторы папок, черновики, проекты в браузере, чаты) ---------- */
const IDB = (() => {
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open('codepad', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then(d => new Promise((res, rej) => {
      const t = d.transaction('kv', mode);
      const req = fn(t.objectStore('kv'));
      t.oncomplete = () => res(req ? req.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    }));
  }
  const range = prefix => IDBKeyRange.bound(prefix, prefix + '￿');
  return {
    get: k => tx('readonly', s => s.get(k)).catch(() => undefined),
    set: (k, v) => tx('readwrite', s => s.put(v, k)).catch(e => console.warn('IDB set', e)),
    /** Как set, но ошибка (например, нет места) пробрасывается вызывающему */
    put: (k, v) => tx('readwrite', s => s.put(v, k)),
    del: k => tx('readwrite', s => s.delete(k)).catch(() => { }),
    keys: () => tx('readonly', s => s.getAllKeys()).catch(() => []),
    /** Все пары [ключ, значение] с ключами, начинающимися с prefix */
    entries: prefix => db().then(d => new Promise((res, rej) => {
      const out = [];
      const t = d.transaction('kv', 'readonly');
      const req = t.objectStore('kv').openCursor(range(prefix));
      req.onsuccess = () => { const c = req.result; if (c) { out.push([c.key, c.value]); c.continue(); } };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
    })).catch(() => []),
    delPrefix: prefix => tx('readwrite', s => s.delete(range(prefix))).catch(() => { }),
    /** Несколько операций в одной транзакции: [['set', k, v], ['del', k]] */
    batch: ops => tx('readwrite', s => { let last; for (const [op, k, v] of ops) last = op === 'del' ? s.delete(k) : s.put(v, k); return last; }),
  };
})();
