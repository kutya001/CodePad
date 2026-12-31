/* ============================================================
   Веб-разработка: HTML / CSS / JavaScript.
   Сниппеты, разбор и проверки, сборка страницы для просмотра
   (подстановка CSS, JS, картинок и модулей из проекта).
   ============================================================ */
const HTML_SNIPPETS = [
  { name: 'Шаблон страницы HTML5', prefix: 'html5', body: '<!DOCTYPE html>\n<html lang="ru">\n<head>\n    <meta charset="UTF-8">\n    <meta name="viewport" content="width=device-width, initial-scale=1.0">\n    <title>${1:Заголовок}</title>\n    <link rel="stylesheet" href="${2:css/style.css}">\n</head>\n<body>\n    $0\n    <script src="${3:js/app.js}"></script>\n</body>\n</html>' },
  { name: 'Подключить CSS', prefix: 'linkcss', body: '<link rel="stylesheet" href="${1:css/style.css}">' },
  { name: 'Подключить скрипт', prefix: 'script', body: '<script src="${1:js/app.js}"></script>' },
  { name: 'Шапка с меню', prefix: 'header', body: '<header class="header">\n    <a class="logo" href="#">${1:Логотип}</a>\n    <nav class="nav">\n        <a href="#about">О нас</a>\n        <a href="#services">Услуги</a>\n        <a href="#contacts">Контакты</a>\n    </nav>\n</header>' },
  { name: 'Секция', prefix: 'section', body: '<section id="${1:about}" class="section">\n    <h2>${2:Заголовок}</h2>\n    <p>${3:Текст}</p>\n</section>' },
  { name: 'Карточки (сетка)', prefix: 'cards', body: '<div class="cards">\n    <article class="card">\n        <h3>${1:Заголовок}</h3>\n        <p>${2:Описание}</p>\n    </article>\n    <article class="card">\n        <h3>Заголовок</h3>\n        <p>Описание</p>\n    </article>\n    <article class="card">\n        <h3>Заголовок</h3>\n        <p>Описание</p>\n    </article>\n</div>' },
  { name: 'Форма обратной связи', prefix: 'form', body: '<form id="${1:feedback}" class="form">\n    <label>Имя <input name="name" required></label>\n    <label>Телефон <input name="phone" type="tel" required></label>\n    <label>Сообщение <textarea name="message" rows="4"></textarea></label>\n    <button type="submit">Отправить</button>\n</form>' },
  { name: 'Таблица', prefix: 'table', body: '<table>\n    <thead>\n        <tr><th>${1:Колонка 1}</th><th>${2:Колонка 2}</th></tr>\n    </thead>\n    <tbody>\n        <tr><td></td><td></td></tr>\n    </tbody>\n</table>' },
  { name: 'Картинка', prefix: 'img', body: '<img src="${1:img/photo.jpg}" alt="${2:Описание}" loading="lazy">' },
  { name: 'Кнопка', prefix: 'btn', body: '<button type="button" class="${1:btn}">${2:Кнопка}</button>' },
  { name: 'Подвал', prefix: 'footer', body: '<footer class="footer">\n    <p>&copy; ${1:2026} ${2:Компания}</p>\n</footer>' },
];
const CSS_SNIPPETS = [
  { name: 'Базовый сброс стилей', prefix: 'reset', body: '*, *::before, *::after { box-sizing: border-box; }\nbody { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; line-height: 1.5; }\nimg { max-width: 100%; display: block; }\n$0' },
  { name: 'Переменные (цвета, отступы)', prefix: 'vars', body: ':root {\n    --color-primary: ${1:#2563eb};\n    --color-text: #1f2937;\n    --color-bg: #ffffff;\n    --radius: 12px;\n    --gap: 16px;\n}' },
  { name: 'Центрирование flex', prefix: 'center', body: 'display: flex;\nalign-items: center;\njustify-content: center;' },
  { name: 'Адаптивная сетка карточек', prefix: 'grid', body: '.${1:cards} {\n    display: grid;\n    grid-template-columns: repeat(auto-fit, minmax(${2:240px}, 1fr));\n    gap: ${3:16px};\n}' },
  { name: 'Медиа-запрос (телефон)', prefix: 'mobile', body: '@media (max-width: ${1:768px}) {\n    $0\n}' },
  { name: 'Тёмная тема по системе', prefix: 'dark', body: '@media (prefers-color-scheme: dark) {\n    :root {\n        --color-text: #e5e7eb;\n        --color-bg: #111827;\n    }\n}' },
  { name: 'Кнопка', prefix: 'button', body: '.${1:btn} {\n    display: inline-flex;\n    align-items: center;\n    gap: 8px;\n    padding: 10px 18px;\n    border: 0;\n    border-radius: 10px;\n    background: var(--color-primary, #2563eb);\n    color: #fff;\n    font: inherit;\n    cursor: pointer;\n    transition: filter .15s, transform .15s;\n}\n.${1:btn}:hover { filter: brightness(1.08); transform: translateY(-1px); }' },
  { name: 'Карточка', prefix: 'card', body: '.${1:card} {\n    padding: 20px;\n    border-radius: 14px;\n    background: #fff;\n    box-shadow: 0 6px 24px rgba(15, 23, 42, .08);\n}' },
  { name: 'Липкая шапка', prefix: 'sticky', body: '.${1:header} {\n    position: sticky;\n    top: 0;\n    z-index: 10;\n    backdrop-filter: blur(8px);\n    background: rgba(255, 255, 255, .85);\n}' },
  { name: 'Плавное появление', prefix: 'fade', body: '@keyframes fadeIn {\n    from { opacity: 0; transform: translateY(8px); }\n    to { opacity: 1; transform: none; }\n}\n.${1:fade-in} { animation: fadeIn .4s ease both; }' },
];
const JS_SNIPPETS = [
  { name: 'Когда страница загрузилась', prefix: 'ready', body: 'document.addEventListener(\'DOMContentLoaded\', () => {\n    $0\n});' },
  { name: 'Найти элемент и повесить клик', prefix: 'click', body: 'const ${1:button} = document.querySelector(\'${2:.btn}\');\n${1:button}.addEventListener(\'click\', (event) => {\n    $0\n});' },
  { name: 'Загрузить JSON (fetch)', prefix: 'fetch', body: 'async function ${1:loadData}() {\n    const response = await fetch(\'${2:data/items.json}\');\n    if (!response.ok) throw new Error(\'Ошибка загрузки: \' + response.status);\n    return response.json();\n}' },
  { name: 'Обработка формы', prefix: 'submit', body: 'document.querySelector(\'${1:#form}\').addEventListener(\'submit\', (event) => {\n    event.preventDefault();\n    const data = Object.fromEntries(new FormData(event.target));\n    console.log(data);\n    $0\n});' },
  { name: 'Вывести список в HTML', prefix: 'render', body: 'function ${1:renderList}(items) {\n    const list = document.querySelector(\'${2:#list}\');\n    list.innerHTML = items.map(item => `<li>${item.${3:name}}</li>`).join(\'\');\n}' },
  { name: 'Сохранить / прочитать localStorage', prefix: 'storage', body: 'const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));\nconst load = (key, fallback = null) => JSON.parse(localStorage.getItem(key)) ?? fallback;' },
  { name: 'Debounce (задержка вызова)', prefix: 'debounce', body: 'function debounce(fn, ms = 300) {\n    let timer;\n    return (...args) => {\n        clearTimeout(timer);\n        timer = setTimeout(() => fn(...args), ms);\n    };\n}' },
  { name: 'Таймер', prefix: 'interval', body: 'const ${1:timer} = setInterval(() => {\n    $0\n}, ${2:1000});' },
  { name: 'Класс', prefix: 'class', body: 'class ${1:Name} {\n    constructor(${2:options}) {\n        $0\n    }\n}' },
];

/* ---------- URL и пути ---------- */
function isRelUrl(u) {
  if (!u) return false;
  u = u.trim();
  return !!u && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\{\{|\$\{)/i.test(u);
}
function resolveUrl(basePath, url) {
  let u = url.trim().split('#')[0].split('?')[0];
  try { u = decodeURIComponent(u); } catch { }
  if (u.startsWith('/')) return normalizePath(u);
  return normalizePath(joinPath(dirOf(basePath || ''), u));
}

/* ---------- Разбор HTML ---------- */
const HTML_VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const HTML_OPTIONAL = new Set(['p', 'li', 'dt', 'dd', 'tr', 'td', 'th', 'thead', 'tbody', 'tfoot', 'option', 'optgroup', 'colgroup', 'caption', 'rb', 'rt', 'rp', 'html', 'head', 'body']);
const HTML_RAW = new Set(['script', 'style', 'textarea', 'title']);
const HTML_LANDMARKS = new Set(['header', 'nav', 'main', 'section', 'article', 'aside', 'footer', 'form', 'dialog']);

function htmlParseAttrs(raw, base) {
  const attrs = {};
  const head = /^<\/?[A-Za-z][\w:-]*/.exec(raw);
  const re = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  re.lastIndex = head ? head[0].length : 0;
  let m;
  while ((m = re.exec(raw))) {
    const name = m[1].toLowerCase();
    if (name === '>' || name === '/') continue;
    const val = m[2] ?? m[3] ?? m[4] ?? '';
    const vOff = m[2] != null || m[3] != null ? m.index + m[0].indexOf(val, m[1].length) : m.index + m[0].length - val.length;
    if (!(name in attrs)) attrs[name] = { value: val, offset: base + vOff, nameOffset: base + m.index };
  }
  return attrs;
}
function htmlScan(text) {
  const tags = [];
  const lower = text.toLowerCase();
  const n = text.length;
  let i = 0, doctype = false;
  while (i < n) {
    const lt = text.indexOf('<', i);
    if (lt < 0) break;
    if (text.startsWith('<!--', lt)) { const e = text.indexOf('-->', lt + 4); i = e < 0 ? n : e + 3; continue; }
    if (text[lt + 1] === '!' || text[lt + 1] === '?') {
      if (/^<!doctype\s+html/i.test(text.slice(lt, lt + 20))) doctype = true;
      const e = text.indexOf('>', lt); i = e < 0 ? n : e + 1; continue;
    }
    const m = /^<(\/?)([A-Za-z][\w:-]*)/.exec(text.slice(lt, lt + 80));
    if (!m) { i = lt + 1; continue; }
    let j = lt + m[0].length, q = null;
    while (j < n) { const c = text[j]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '>') break; j++; }
    const raw = text.slice(lt, j + 1);
    const tag = { name: m[2].toLowerCase(), close: !!m[1], start: lt, end: Math.min(n, j + 1), selfClose: /\/\s*>$/.test(raw), attrs: m[1] ? {} : htmlParseAttrs(raw, lt) };
    tags.push(tag);
    i = j + 1;
    if (!tag.close && HTML_RAW.has(tag.name) && !tag.selfClose) {
      const ce = lower.indexOf('</' + tag.name, i);
      tag.innerStart = i; tag.inner = text.slice(i, ce < 0 ? n : ce);
      i = ce < 0 ? n : ce;
    }
  }
  return { tags, doctype };
}
function htmlInnerText(text, tags, idx) {
  const open = tags[idx];
  for (let k = idx + 1; k < tags.length; k++) if (tags[k].close && tags[k].name === open.name) return text.slice(open.end, tags[k].start).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  return '';
}

function htmlAnalyze(text) {
  const { tags, doctype } = htmlScan(text);
  const res = { title: '', lang: '', headings: [], landmarks: [], ids: [], resources: [], problems: [], scripts: 0 };
  const prob = (offset, length, severity, message) => { if (res.problems.length < 80) res.problems.push({ offset, length: Math.max(1, length), severity, message }); };
  const has = name => tags.some(t => !t.close && t.name === name);
  const idSeen = new Map();
  tags.forEach((t, idx) => {
    if (t.close) return;
    const a = t.attrs;
    if (t.name === 'html' && a.lang) res.lang = a.lang.value;
    if (t.name === 'title') res.title = (t.inner || '').trim();
    if (/^h[1-6]$/.test(t.name)) res.headings.push({ level: +t.name[1], text: htmlInnerText(text, tags, idx) || '(пусто)', offset: t.start });
    if (HTML_LANDMARKS.has(t.name)) {
      let label = t.name;
      if (a.id) label += '#' + a.id.value;
      if (a.class) label += '.' + a.class.value.trim().split(/\s+/).slice(0, 2).join('.');
      res.landmarks.push({ name: t.name, label, offset: t.start });
    }
    if (a.id && a.id.value) {
      const v = a.id.value;
      if (idSeen.has(v)) prob(a.id.offset, v.length, 'error', `Повторяющийся id="${v}" — id должен быть уникальным на странице`);
      else { idSeen.set(v, true); res.ids.push({ id: v, offset: t.start }); }
    }
    const addRes = (kind, attr) => { if (a[attr] && isRelUrl(a[attr].value)) res.resources.push({ kind, url: a[attr].value, offset: a[attr].offset, length: a[attr].value.length }); };
    if (t.name === 'link' && a.href) {
      const rel = (a.rel ? a.rel.value : '').toLowerCase();
      if (/\bstylesheet\b/.test(rel)) addRes('css', 'href'); else if (/\bicon\b/.test(rel)) addRes('img', 'href');
    }
    if (t.name === 'script') { res.scripts++; addRes('js', 'src'); }
    if (['img', 'source', 'video', 'audio', 'track', 'embed'].includes(t.name)) addRes('media', 'src');
    if (t.name === 'video') addRes('media', 'poster');
    if (t.name === 'a' && a.href && /\.html?(?:[?#].*)?$/i.test(a.href.value)) addRes('page', 'href');
    if (t.name === 'img' && !a.alt) prob(t.start, t.end - t.start, 'warning', 'У картинки нет alt — описание нужно для доступности и поисковиков');
  });

  // Структура документа
  const isPage = has('html') || has('head') || has('body');
  if (isPage) {
    if (!doctype) prob(0, 1, 'warning', 'Нет <!DOCTYPE html> — браузер включит режим совместимости');
    if (has('html') && !res.lang) { const t = tags.find(t => t.name === 'html'); prob(t.start, t.end - t.start, 'info', 'Не указан язык страницы: <html lang="ru">'); }
    if (!tags.some(t => t.name === 'meta' && t.attrs.charset)) prob(0, 1, 'warning', 'Нет <meta charset="UTF-8"> — кириллица может отображаться неправильно');
    if (!tags.some(t => t.name === 'meta' && t.attrs.name && /viewport/i.test(t.attrs.name.value))) prob(0, 1, 'warning', 'Нет <meta name="viewport"> — на телефоне страница будет мелкой');
    if (!has('title')) prob(0, 1, 'info', 'Нет <title> — у вкладки браузера не будет названия');
  }

  // Парность тегов
  const stack = [];
  for (const t of tags) {
    if (HTML_VOID.has(t.name) || HTML_OPTIONAL.has(t.name) || t.name.includes(':')) continue;
    if (!t.close) { if (!t.selfClose) stack.push(t); continue; }
    let k = stack.length - 1;
    while (k >= 0 && stack[k].name !== t.name) k--;
    if (k < 0) prob(t.start, t.end - t.start, 'error', `Лишний закрывающий тег </${t.name}>`);
    else {
      for (let j = stack.length - 1; j > k; j--) prob(stack[j].start, stack[j].end - stack[j].start, 'error', `Тег <${stack[j].name}> не закрыт`);
      stack.length = k;
    }
  }
  for (const t of stack.slice(0, 20)) prob(t.start, t.end - t.start, 'error', `Тег <${t.name}> не закрыт`);
  return res;
}

/* ---------- CSS ---------- */
function cssMask(text) {
  const a = text.split('');
  let i = 0, unterminated = null;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (c === '/' && text[i + 1] === '*') {
      const e = text.indexOf('*/', i + 2);
      const end = e < 0 ? n : e + 2;
      if (e < 0 && !unterminated) unterminated = { kind: 'comment', pos: i };
      for (let k = i; k < end; k++) if (a[k] !== '\n') a[k] = ' ';
      i = end; continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && text[j] !== c && text[j] !== '\n') { if (text[j] === '\\') j++; j++; }
      if (text[j] !== c && !unterminated) unterminated = { kind: 'string', pos: i };
      for (let k = i + 1; k < j && k < n; k++) a[k] = ' ';
      i = j + 1; continue;
    }
    i++;
  }
  return { m: a.join(''), unterminated };
}
function cssAnalyze(text) {
  const { m, unterminated } = cssMask(text);
  const res = { rules: [], vars: [], resources: [], problems: [] };
  if (unterminated) res.problems.push({ offset: unterminated.pos, length: 2, severity: 'error', message: unterminated.kind === 'comment' ? 'Комментарий /* не закрыт' : 'Строка не закрыта — не хватает кавычки' });
  const stack = [];
  let segStart = 0;
  for (let i = 0; i < m.length; i++) {
    const c = m[i];
    if (c === '{') {
      const sel = m.slice(segStart, i).trim().replace(/\s+/g, ' ');
      const off = segStart + (m.slice(segStart, i).length - m.slice(segStart, i).trimStart().length);
      if (sel) res.rules.push({ text: sel.length > 70 ? sel.slice(0, 70) + '…' : sel, offset: off, depth: stack.length, at: sel.startsWith('@') });
      stack.push(i); segStart = i + 1;
    } else if (c === '}') {
      if (!stack.length) res.problems.push({ offset: i, length: 1, severity: 'error', message: 'Лишняя закрывающая скобка «}»' });
      else stack.pop();
      segStart = i + 1;
    } else if (c === ';') segStart = i + 1;
  }
  for (const k of stack.slice(0, 10)) res.problems.push({ offset: k, length: 1, severity: 'error', message: 'Блок «{» не закрыт' });
  let mm;
  const varRe = /(^|[{;\s])(--[\w-]+)\s*:/g;
  while ((mm = varRe.exec(m))) res.vars.push({ name: mm[2], offset: mm.index + mm[1].length });
  const urlRe = /url\(\s*(["']?)([^"')]+)\1\s*\)/gi;
  while ((mm = urlRe.exec(text))) if (isRelUrl(mm[2]) && m[mm.index] === 'u') res.resources.push({ kind: 'media', url: mm[2], offset: mm.index + mm[0].indexOf(mm[2]), length: mm[2].length });
  const impRe = /@import\s+(?:url\(\s*)?(["'])([^"']+)\1/gi;
  while ((mm = impRe.exec(text))) if (isRelUrl(mm[2])) res.resources.push({ kind: 'css', url: mm[2], offset: mm.index + mm[0].lastIndexOf(mm[2]), length: mm[2].length });
  return res;
}
function cssMinify(text) {
  let out = '', i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (c === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (j < n && text[j] !== c) { if (text[j] === '\\') j++; j++; } out += text.slice(i, j + 1); i = j + 1; continue; }
    if (/\s/.test(c)) { while (i < n && /\s/.test(text[i])) i++; if (out && !/[{};:,>(]$/.test(out) && !/^[{};,>)]/.test(text[i] || '') && !(text[i] === ':' && !/^[^{};]*\{/.test(text.slice(i, i + 2000)))) out += ' '; continue; } // «.a :hover» — пробел значим, «color : red» — нет
    out += c; i++;
  }
  return out.replace(/;}/g, '}').trim();
}

/* ---------- JavaScript: структура ---------- */
function jsMask(text) {
  const a = text.split('');
  const n = text.length;
  let i = 0;
  while (i < n) {
    const c = text[i];
    if (c === '/' && text[i + 1] === '/') { while (i < n && text[i] !== '\n') a[i++] = ' '; continue; }
    if (c === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); const end = e < 0 ? n : e + 2; for (let k = i; k < end; k++) if (a[k] !== '\n') a[k] = ' '; i = end; continue; }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < n && text[j] !== c) { if (text[j] === '\\') j++; else if (c !== '`' && text[j] === '\n') break; j++; }
      for (let k = i + 1; k < j && k < n; k++) if (a[k] !== '\n') a[k] = ' ';
      i = j + 1; continue;
    }
    i++;
  }
  return a.join('');
}
function jsOutline(text) {
  const m = jsMask(text);
  const out = [];
  const add = (kind, name, offset) => out.push({ kind, name, offset });
  let r;
  const fnRe = /\b(async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/g;
  while ((r = fnRe.exec(m))) add('function', r[2], r.index + r[0].indexOf(r[2]));
  const clsRe = /\bclass\s+([A-Za-z_$][\w$]*)/g;
  while ((r = clsRe.exec(m))) add('class', r[1], r.index + r[0].indexOf(r[1]));
  const arrowRe = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?(?:function\b|\([^()]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/g;
  while ((r = arrowRe.exec(m))) add('function', r[1], r.index + r[0].indexOf(r[1]));
  const evRe = /\.addEventListener\(\s*(["'])([\w:-]+)\1/g;
  while ((r = evRe.exec(text))) if (m[r.index] === '.') add('event', r[2], r.index + 1);
  return out.sort((a, b) => a.offset - b.offset);
}

/* ---------- Сборка страницы для просмотра ---------- */
async function replaceAsync(str, re, fn) {
  const parts = [];
  let last = 0, m;
  re.lastIndex = 0;
  const jobs = [];
  while ((m = re.exec(str))) {
    parts.push(str.slice(last, m.index));
    const idx = parts.length; parts.push('');
    const args = m.slice();
    jobs.push(Promise.resolve(fn(...args)).then(v => { parts[idx] = v; }));
    last = m.index + m[0].length;
    if (!m[0].length) re.lastIndex++;
  }
  parts.push(str.slice(last));
  await Promise.all(jobs);
  return parts.join('');
}

/**
 * Собирает самодостаточный HTML из страницы проекта.
 * io: { readText(path) → Promise<string|null>, readBytes(path) → Promise<Uint8Array|null> }
 * mode: 'preview' — для окна просмотра (с мостом консоли), 'export' — для отдельного файла.
 * Возвращает { html, deps: Set<путь>, missing: [путь] }
 */
async function buildWebPage(html, pagePath, io, { bridge = '' } = {}) {
  const deps = new Set([pagePath]);
  const missing = new Set();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const dataCache = new Map();
  async function asset(path) {
    if (dataCache.has(path)) return dataCache.get(path);
    deps.add(path);
    const bytes = await io.readBytes(path);
    const v = bytes ? 'data:' + mimeOf(path) + ';base64,' + bytesToBase64(bytes) : null;
    if (!bytes) missing.add(path);
    dataCache.set(path, v);
    return v;
  }
  async function processCss(css, cssPath, depth) {
    css = await replaceAsync(css, /@import\s+(?:url\(\s*)?(["']?)([^"')\s;]+)\1\s*\)?([^;]*);/gi, async (m, q, url, media) => {
      if (!isRelUrl(url) || depth > 4) return m;
      const p = resolveUrl(cssPath, url);
      deps.add(p);
      const t = await io.readText(p);
      if (t == null) { missing.add(p); return '/* не найден: ' + url + ' */'; }
      const inner = await processCss(t, p, depth + 1);
      return media.trim() ? `@media ${media.trim()} {\n${inner}\n}` : inner;
    });
    css = await replaceAsync(css, /url\(\s*(["']?)([^"')]+)\1\s*\)/gi, async (m, q, url) => {
      if (!isRelUrl(url)) return m;
      const d = await asset(resolveUrl(cssPath, url));
      return d ? `url("${d}")` : m;
    });
    return css.replace(/<\/style/gi, '<\\/style');
  }
  const modCache = new Map();
  async function rewriteImports(code, path, chain) {
    const re = /(\bimport\s*(?:[\w$*{}\s,]+?\s*from\s*)?|\bexport\s*(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*|\bimport\s*\(\s*)(["'])([^"'\n]+)\2/g;
    return replaceAsync(code, re, async (m, head, q, spec) => {
      if (!/^(\.{1,2}\/|\/)/.test(spec)) return m;
      const p = resolveUrl(path, spec);
      if (chain.includes(p)) return m;
      deps.add(p);
      if (!modCache.has(p)) {
        modCache.set(p, (async () => {
          const t = await io.readText(p);
          if (t == null) { missing.add(p); return null; }
          const body = /\.json$/i.test(p) ? t : await rewriteImports(t, p, [...chain, p]);
          return 'data:' + (/\.json$/i.test(p) ? 'application/json' : 'text/javascript') + ';base64,' + utf8ToBase64(body);
        })());
      }
      const url = await modCache.get(p);
      return url ? head + q + url + q : m;
    });
  }

  for (const link of [...doc.querySelectorAll('link[href]')]) {
    const rel = (link.getAttribute('rel') || '').toLowerCase(), href = link.getAttribute('href');
    if (!isRelUrl(href)) continue;
    const p = resolveUrl(pagePath, href);
    if (/\bstylesheet\b/.test(rel)) {
      deps.add(p);
      const css = await io.readText(p);
      if (css == null) { missing.add(p); continue; }
      const style = doc.createElement('style');
      style.setAttribute('data-cp-src', p);
      if (link.hasAttribute('media')) style.setAttribute('media', link.getAttribute('media'));
      style.textContent = await processCss(css, p, 0);
      link.replaceWith(style);
    } else if (/\bicon\b/.test(rel)) {
      const d = await asset(p);
      if (d) link.setAttribute('href', d);
    }
  }
  for (const st of doc.querySelectorAll('style:not([data-cp-src])')) st.textContent = await processCss(st.textContent, pagePath, 0);
  for (const e of doc.querySelectorAll('[style]')) {
    const v = e.getAttribute('style');
    if (/url\(/i.test(v)) e.setAttribute('style', await processCss(v, pagePath, 5));
  }
  for (const s of [...doc.querySelectorAll('script')]) {
    const isModule = (s.getAttribute('type') || '').toLowerCase() === 'module';
    const src = s.getAttribute('src');
    if (src != null) {
      if (!isRelUrl(src)) continue;
      const p = resolveUrl(pagePath, src);
      deps.add(p);
      const js = await io.readText(p);
      if (js == null) { missing.add(p); continue; }
      s.removeAttribute('src');
      s.setAttribute('data-cp-src', p);
      s.textContent = (isModule ? await rewriteImports(js, p, [p]) : js).replace(/<\/script/gi, '<\\/script');
    } else if (isModule) s.textContent = (await rewriteImports(s.textContent, pagePath, [pagePath])).replace(/<\/script/gi, '<\\/script');
  }
  const mediaAttrs = [['img', 'src'], ['source', 'src'], ['video', 'src'], ['video', 'poster'], ['audio', 'src'], ['track', 'src'], ['embed', 'src'], ['object', 'data'], ['input[type=image]', 'src'], ['image', 'href']];
  for (const [sel, attr] of mediaAttrs) {
    for (const e of doc.querySelectorAll(sel + '[' + attr + ']')) {
      const v = e.getAttribute(attr);
      if (!isRelUrl(v)) continue;
      const d = await asset(resolveUrl(pagePath, v));
      if (d) e.setAttribute(attr, d);
    }
  }
  for (const e of doc.querySelectorAll('img[srcset], source[srcset]')) {
    const parts = await Promise.all(e.getAttribute('srcset').split(',').map(async c => {
      const [u, ...rest] = c.trim().split(/\s+/);
      if (!isRelUrl(u)) return c.trim();
      const d = await asset(resolveUrl(pagePath, u));
      return [d || u, ...rest].join(' ');
    }));
    e.setAttribute('srcset', parts.join(', '));
  }
  if (bridge) { const sc = doc.createElement('script'); sc.textContent = bridge; doc.head.prepend(sc); }
  if (!doc.querySelector('meta[charset]')) { const mc = doc.createElement('meta'); mc.setAttribute('charset', 'utf-8'); doc.head.prepend(mc); }
  return { html: '<!DOCTYPE html>\n' + doc.documentElement.outerHTML, deps, missing: [...missing] };
}

/** В песочнице нет localStorage — подменяем хранилищем в памяти, чтобы страница не падала */
const WEB_STORAGE_SHIM = `['localStorage','sessionStorage'].forEach(function(n){try{window[n].length;}catch(e){var m={};var s={getItem:function(k){return k in m?m[k]:null;},setItem:function(k,v){m[k]=String(v);},removeItem:function(k){delete m[k];},clear:function(){m={};},key:function(i){return Object.keys(m)[i]||null;},get length(){return Object.keys(m).length;}};try{Object.defineProperty(window,n,{value:s,configurable:true});}catch(_){}}});`;
/** Скрипт-мост, который встраивается в страницу просмотра: консоль, ошибки, ссылки, fetch к файлам проекта */
function previewBridge(token, scroll) {
  return `(function(){
var P=parent,T=${JSON.stringify(token)},seq=0,wait={};
function ser(v){try{if(v instanceof Error)return v.stack||String(v);if(v===undefined)return'undefined';if(typeof v==='function')return v.toString().slice(0,200);if(v instanceof Node)return'<'+(v.nodeName||'').toLowerCase()+(v.id?'#'+v.id:'')+(v.className&&typeof v.className==='string'?'.'+v.className.trim().split(/\\s+/).join('.'):'')+'>';if(typeof v==='object'&&v!==null){var s=JSON.stringify(v,null,2);return s===undefined?String(v):(s.length>4000?s.slice(0,4000)+'…':s);}return String(v);}catch(e){return String(v);}}
function send(type,args){try{P.postMessage({__codepad:T,type:type,args:Array.prototype.map.call(args,ser)},'*');}catch(e){}}
['log','info','warn','error','debug'].forEach(function(k){var o=console[k];console[k]=function(){send(k,arguments);return o&&o.apply(console,arguments);};});
var ot=console.table;console.table=function(d){send('log',[d]);return ot&&ot.apply(console,arguments);};
addEventListener('error',function(e){send('error',[(e.message||'Ошибка')+(e.lineno?' (строка '+e.lineno+')':'')]);});
addEventListener('unhandledrejection',function(e){send('error',['Необработанная ошибка в Promise: '+ser(e.reason)]);});
${WEB_STORAGE_SHIM}
var of=window.fetch&&window.fetch.bind(window);
window.fetch=function(input,init){var url=typeof input==='string'?input:(input&&input.url)||String(input);if(/^(?:[a-z][a-z0-9+.-]*:|\\/\\/)/i.test(url)&&!/^about:/i.test(url))return of(input,init);return new Promise(function(res,rej){var id=++seq;wait[id]={res:res,rej:rej};P.postMessage({__codepad:T,type:'fetch',id:id,url:url},'*');});};
document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a||e.defaultPrevented)return;var h=a.getAttribute('href');if(!h)return;if(h.charAt(0)==='#'){e.preventDefault();var t=h.length>1&&document.getElementById(decodeURIComponent(h.slice(1)));if(t)t.scrollIntoView({behavior:'smooth'});return;}if(/^(javascript:|mailto:|tel:)/i.test(h))return;e.preventDefault();if(/^(https?:)?\\/\\//i.test(h)){window.open(h,'_blank');return;}P.postMessage({__codepad:T,type:'nav',href:h},'*');});
addEventListener('submit',function(e){if(!e.defaultPrevented){e.preventDefault();send('info',['Форма отправлена — в режиме просмотра отправка на сервер не выполняется']);}});
addEventListener('message',function(e){var d=e.data;if(!d||d.__codepad!==T)return;if(d.type==='eval'){try{var r=(0,eval)(d.code);send('result',[r]);}catch(err){send('error',[String(err)]);}}else if(d.type==='fetchResult'&&wait[d.id]){var w=wait[d.id];delete wait[d.id];if(d.ok)w.res(new Response(d.body,{status:200,headers:{'Content-Type':d.mime}}));else w.res(new Response('Файл не найден: '+d.url,{status:404,headers:{'Content-Type':'text/plain;charset=utf-8'}}));}});
var sc=${JSON.stringify(scroll || null)};if(sc)addEventListener('load',function(){scrollTo(sc[0],sc[1]);});
var st;addEventListener('scroll',function(){clearTimeout(st);st=setTimeout(function(){P.postMessage({__codepad:T,type:'scroll',x:scrollX,y:scrollY},'*');},150);},{passive:true});
})();`;
}
