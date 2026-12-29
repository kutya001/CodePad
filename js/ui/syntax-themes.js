/* ============================================================
   Темы подсветки синтаксиса: применение к редактору и блокам кода,
   окно «Стили и подсветка», быстрый выбор темы, «Какой это стиль?»
   Данные и расчёт цветов — js/lang/syntax.js
   ============================================================ */

/* ---------- Применение ---------- */
function syntaxStyleTag(id, css) {
  let s = document.getElementById(id);
  if (!s) { s = el('style', { id }); document.head.append(s); }
  if (s.textContent !== css) s.textContent = css;
}
/** Тема для просмотра и чата: если тема подсветки другой яркости, чем приложение, — обычная для этого вида */
function syntaxDocTheme() {
  const b = syntaxCurrent(), dark = settings.theme === 'dark';
  return b.dark === dark ? b : syntaxBuildTheme(syntaxFindTheme(SYNTAX_DEFAULT[settings.theme] || 'cp-dark'));
}
/** Применить тему подсветки к редактору, сравнению, просмотру и чату. Вызывается из applyTheme и после каждой настройки */
function syntaxApply() {
  const app = SYNTAX_SETTING[settings.theme] ? settings.theme : 'dark', built = syntaxCurrent(app), name = 'cp-' + app;
  const { data, backs } = syntaxMonacoTheme(built);
  monaco.editor.defineTheme(name, data);
  monaco.editor.setTheme(name);
  // фон стилей: Monaco его не рисует — находим класс .mtkN по цвету и красим сами
  let css = '';
  if (Object.keys(backs).length) {
    const mc = $$('style.monaco-colors').map(s => s.textContent).join('\n');
    for (const m of mc.matchAll(/\.mtk(\d+)\s*\{\s*color:\s*(#[0-9a-f]{6})/gi)) { const b = backs[m[2].toLowerCase()]; if (b) css += `.monaco-editor .mtk${m[1]}{background:${syntaxSeeThrough(b, built.ui.bg)}}\n`; }
  }
  syntaxStyleTag('syntaxBackCss', css);
  const doc = syntaxDocTheme();
  // фон вокруг редактора и блоков кода — как в теме, если она той же яркости, что и приложение
  const same = built.dark === (app === 'dark') ? `html[data-theme="${app}"]{--editor-bg:${built.ui.bg};--md-code-bg:var(--syn-code-bg)}\n` : '';
  syntaxStyleTag('syntaxHljsCss', same + syntaxCss(doc));
}
/** Раскраска парных скобок — свойство документа Monaco, а не редактора: ставим всем открытым или одному новому */
function syntaxBrackets(models) {
  for (const m of models || monaco.editor.getModels()) m.updateOptions({ bracketColorizationOptions: { enabled: settings.bracketColors !== false, independentColorPoolPerBracketType: false } });
}
/** Полупрозрачный цвет, который на фоне редактора выглядит как c: сквозь него видно выделение текста */
function syntaxSeeThrough(c, bg) {
  const x = syntaxRgb(c), y = syntaxRgb(bg);
  for (const a of [.5, .6, .7, .8, .9]) { const v = x.map((n, i) => (n - y[i] * (1 - a)) / a); if (v.every(n => n >= 0 && n <= 255)) return `rgba(${v.map(n => Math.round(n)).join(',')},${a})`; }
  return c;
}

/* ---------- Код вне редактора ---------- */
const _syntaxHtmlCache = new Map();
/** Раскрашенный HTML для своих языков — сразу; '' — язык чужой (его красит highlight.js) */
function syntaxCodeHtml(text, lang) {
  const l = SYNTAX_OWN.has(lang) ? lang : syntaxLangOf(lang);
  if (!SYNTAX_OWN.has(l) || !window.monaco || text.length > 200000) return '';
  const key = l + '\n' + text;
  if (_syntaxHtmlCache.has(key)) return _syntaxHtmlCache.get(key);
  let html = '';
  try { const t = monaco.editor.tokenize(text, l); if (Array.isArray(t)) html = syntaxHtml(text, t); } catch (e) { console.warn(e); }
  if (_syntaxHtmlCache.size > 60) _syntaxHtmlCache.delete(_syntaxHtmlCache.keys().next().value);
  _syntaxHtmlCache.set(key, html);
  return html;
}
/** Раскрасить <code>: свои языки — теми же правилами, что в редакторе, остальные — highlight.js */
function syntaxPaintCode(code, lang) {
  const own = lang ? syntaxCodeHtml(code.textContent, lang) : '';
  if (own) { code.innerHTML = own; code.classList.add('hljs', 'syn-code'); return; }
  try { if (window.hljs && lang && hljs.getLanguage(lang)) hljs.highlightElement(code); else code.classList.add('hljs'); } catch { }
}
/** Раскрасить код любого языка Monaco (догружает его правила, если нужно) → HTML с классами .syn-* */
async function syntaxColorize(text, lang) {
  const l = SYNTAX_OWN.has(lang) ? lang : syntaxLangOf(lang) || lang;
  if (SYNTAX_OWN.has(l)) return syntaxCodeHtml(text, l) || escHtml(text);
  try { await monaco.editor.colorize('x', l, {}); return syntaxHtml(text, monaco.editor.tokenize(text, l)); } catch { return escHtml(text); }
}
/** Стили кода для экспорта страницы: светлая тема, только встречающиеся классы */
function syntaxExportCss(html) {
  let b = syntaxCurrent('light');
  if (b.dark) b = syntaxBuildTheme(syntaxFindTheme('cp-light'));
  return syntaxCss(b).split('\n').filter(l => !/^\./.test(l) ? false : l.slice(0, l.indexOf('{')).split(',').some(s => { const c = s.trim().split('.').filter(Boolean); return c.every(x => html.includes(x)); })).join('\n');
}

/* ---------- Образцы ---------- */
const SYNTAX_SAMPLES = {
  sql: `-- Остатки по счетам\nCREATE OR ALTER PROCEDURE dbo.usp_Report\n    @DateFrom DATE, @Name NVARCHAR(100) = N'О''Брайен'\nAS\nBEGIN\n    SET NOCOUNT ON;\n    SELECT a.Id, a.[Полное имя], COUNT(*) AS cnt,\n           ISNULL(SUM(t.Amount), 0) AS total\n    INTO #tmp\n    FROM dbo.Accounts AS a WITH (NOLOCK)\n    JOIN dbo.Trans t ON t.AccountId = a.Id\n    WHERE t.Dt >= DATEADD(day, -30, GETDATE())\n      AND a.Name LIKE N'%' + @Name AND a.Closed IS NULL\n    GROUP BY a.Id, a.[Полное имя];\n    IF @@ROWCOUNT = 0 GOTO Finish;\nFinish:\n    RETURN 1;\nEND\nGO`,
  md: `---\ntitle: План недели\n---\n# Заголовок первый\n## Второй\n### Третий\n#### Четвёртый\n##### Пятый\n###### Шестой\n\nТекст, **жирный**, *курсив*, ***оба***, ~~зачёркнут~~,\n==выделение==, \`код\`, [ссылка](https://ya.ru), [[Заметка]]\nи #тег, сноска[^1], формула $a^2 + b^2$ &nbsp; %%скрыто%%\n\n- [ ] сделать отчёт\n- [x] готово\n\n> цитата\n> [!note] Выноска\n\n| Имя | Сумма |\n|-----|------:|\n<b class="x">HTML</b>\n\`\`\`sql\nSELECT * FROM dbo.Accounts\n\`\`\``,
  html: `<!DOCTYPE html>\n<html lang="ru">\n<head>\n  <!-- стили страницы -->\n  <style>\n    .card { color: #1d4ed8; padding: 12px; }\n  </style>\n</head>\n<body class="page">\n  <h1 id="top" style="margin: 0">Отчёт&nbsp;2026</h1>\n  <button onclick="save(1)" disabled>Сохранить</button>\n  <script>\n    const total = items.length; // всего\n  </script>\n</body>\n</html>`,
  css: `@import url("base.css");\n:root { --accent: #4f8cff; }\n\n/* карточка */\n.card:hover > a, #main h2, input[type="text"] {\n  color: var(--accent);\n  margin: 0 auto 1.5rem;\n  width: calc(100% - 20px);\n  font-family: "Segoe UI", sans-serif;\n  display: none !important;\n}\n@media (max-width: 900px) and (hover) {\n  .card { opacity: .5; }\n}\n@keyframes spin { to { transform: rotate(360deg); } }`,
  js: `/**\n * Загрузить счёт\n * @param {number} id номер\n */\nimport { api } from './api.js';\n\nexport async function load(id, opts = {}) {\n  const MAX = 10, re = /^\\d+$/g;\n  if (!re.test(id) || id === null) return false;\n  for (const row of rows) {\n    this.total += row.sum / 2;\n  }\n  const data = await api.get(\`/acc/\${id}\\n\`);\n  console.log('Готово', data, true);\n  return new Account({ name: "x", size: 0xFF });\n}\nclass Account extends Base { }`,
  json: `{\n  // настройки\n  "name": "CodePad",\n  "version": 2.8,\n  "tabs": ["sql", "vba\\n"],\n  "dark": true,\n  "user": null\n}`,
  vba: `Attribute VB_Name = "Module1"\nOption Explicit\n#If VBA7 Then\n#End If\n\n' Обновить лист\nPublic Sub Update(ByVal ws As Worksheet)\n    On Error GoTo ErrHandler\n    Dim i As Long, d As New Dictionary\n    If Not ws Is Nothing And Me.Visible Then\n        For i = 1 To ws.Cells(1, 1).End(xlUp).Row\n            ws.Range("A1").Value = Format(#1/15/2026#, "dd.mm")\n            Application.StatusBar = "Строка ""A"" " & i\n        Next i\n    End If\n    Call Refresh(Flag:=True)\n    Exit Sub\nErrHandler:\n    MsgBox Err.Description, vbCritical\nEnd Sub`,
  python: `import os\n\n@cached\ndef load(path: str, n: int = 10) -> list:\n    """Прочитать файл"""\n    if not path or n == 0:\n        return None\n    return [f"{x.strip()}\\n" for x in open(path)]\n\nclass Account(Base):\n    LIMIT = 100  # предел\n    def run(self):\n        print(self.name, len(self.rows))`,
  xml: `<?xml version="1.0" encoding="utf-8"?>\n<!-- настройки -->\n<config version="1.0">\n  <db name="Bank" timeout="30">Сервер &amp; порт</db>\n</config>`,
  yaml: `# сборка\nname: codepad\nversion: 2.8\nsteps:\n  - run: "npm test"\n    enabled: true`,
};
const SYNTAX_CARD_SAMPLE = `SELECT a.Id, COUNT(*) AS n -- строк\nFROM dbo.Accounts a\nWHERE a.Name = N'Азат' AND @x > 10`;
const SYNTAX_FONTS = [
  ["Consolas, 'Cascadia Code', 'JetBrains Mono', 'Courier New', monospace", 'Consolas'], ["'Cascadia Code', Consolas, monospace", 'Cascadia Code'], ["'JetBrains Mono', Consolas, monospace", 'JetBrains Mono'],
  ["'Fira Code', Consolas, monospace", 'Fira Code'], ["'Source Code Pro', Consolas, monospace", 'Source Code Pro'], ["'Courier New', monospace", 'Courier New'], ["Menlo, Monaco, monospace", 'Menlo'], ["'Lucida Console', monospace", 'Lucida Console'], ["'Roboto Mono', monospace", 'Roboto Mono'], ['monospace', 'Системный моноширинный'],
];
/** Токены образца. Для xml и yaml правила Monaco догружаются — до этого образец без цвета */
function syntaxSampleTokens(langId) {
  const l = SYNTAX_LANG[langId] || SYNTAX_LANG.sql;
  try { const t = monaco.editor.tokenize(SYNTAX_SAMPLES[l.id], l.monaco); return Array.isArray(t) ? t : []; } catch { return []; }
}

/* ---------- Выбор темы ---------- */
function syntaxSetTheme(id) { settings[SYNTAX_SETTING[settings.theme]] = id; syntaxApply(); }
/** Темы для текущего вида: сначала той же яркости */
function syntaxOrdered() {
  const dark = settings.theme === 'dark', list = syntaxThemeList(settings.syntaxThemes);
  return [list.filter(t => !!t.dark === dark), list.filter(t => !!t.dark !== dark)];
}
/** Быстрый выбор темы: наведение показывает её в редакторе, щелчок оставляет */
function syntaxPickMenu() {
  const before = settings[SYNTAX_SETTING[settings.theme]], cur = syntaxCurrent().id, [same, other] = syntaxOrdered();
  let done = false;
  const list = [...same, ...other], dark = settings.theme === 'dark';
  const item = t => ({ label: t.name, checked: t.id === cur, run: () => { done = true; syntaxSetTheme(t.id); saveSettings(); toast('Подсветка: ' + t.name, 'ok', 1500); } });
  const m = showMenu([{ header: dark ? 'Тёмные темы подсветки' : 'Светлые темы подсветки' }, ...same.map(item), { header: dark ? 'Светлые' : 'Тёмные' }, ...other.map(item), { sep: true }, { label: 'Стили и подсветка…', icon: 'settings', run: () => runCmd('syntaxStyles') }],
    { x: Math.max(8, innerWidth / 2 - 150), y: 60, minWidth: Math.min(300, innerWidth - 16) });
  const show = debounce(id => { if (!done && m.isConnected && syntaxCurrent().id !== id) syntaxSetTheme(id); }, 60);
  $$('.menu-item', m).slice(0, list.length).forEach((row, i) => {
    const b = syntaxBuildTheme(list[i], (settings.syntaxCustom || {})[list[i].id]);
    row.lastChild.replaceChildren(el('span', { class: 'ss-dots', style: { background: b.ui.bg } }, ...['keyword', 'string', 'number', 'comment'].map(g => el('i', { style: { background: b.styles[g].fg } }))));
    row.addEventListener('focus', () => show(list[i].id));
  });
  // меню закрыли без выбора — вернуть прежнюю тему
  const ob = new MutationObserver(() => { if (m.isConnected) return; ob.disconnect(); setTimeout(() => { if (!done && settings[SYNTAX_SETTING[settings.theme]] !== before) syntaxSetTheme(before); }, 30); });
  ob.observe(document.body, { childList: true });
  const on = $('.menu-item .menu-ic svg', m); if (on) on.closest('.menu-item').scrollIntoView({ block: 'nearest' });
}

/* ---------- Какой это стиль? ---------- */
/** Группа и язык под курсором: { group, lang } */
function syntaxAtCursor() {
  const model = editor.getModel(), pos = editor.getPosition();
  if (!model || !pos) return null;
  const lines = model.getLinesContent().slice(0, pos.lineNumber);
  const toks = monaco.editor.tokenize(lines.join('\n'), model.getLanguageId())[pos.lineNumber - 1] || [];
  let type = '';
  for (const t of toks) if (t.offset <= pos.column - 1) type = t.type;
  const g = syntaxGroupOf(type);
  return { group: g.group, lang: g.lang || (SYNTAX_LANGS.find(l => l.monaco === model.getLanguageId()) || {}).id || '*' };
}
function syntaxInspect() {
  const g = syntaxAtCursor();
  if (!g) return;
  openSyntaxStyles({ lang: g.lang, group: g.group, picked: true });
}

/* ---------- Окно «Стили и подсветка» ---------- */
function openSyntaxStyles({ lang, group, picked } = {}) {
  const KEYS = ['theme', 'syntaxDark', 'syntaxLight', 'syntaxClassic', 'syntaxCustom', 'syntaxThemes', 'fontFamily', 'fontSize', 'lineHeight', 'fontLigatures', 'bracketColors'];
  const snap = () => JSON.stringify(KEYS.map(k => settings[k])), before = snap();
  const restore = () => { JSON.parse(before).forEach((v, i) => { settings[KEYS[i]] = v; }); applyTheme(settings.theme); applyEditorOptions(); };
  const tabLang = state.active && (SYNTAX_LANGS.find(l => l.monaco === state.active.lang) || {}).id;
  const S = { lang: lang || tabLang || '*', group: group || 'keyword', sample: lang && lang !== '*' ? lang : tabLang || 'sql' };
  let built = syntaxCurrent();
  const theme = () => syntaxFindTheme(built.id, settings.syntaxThemes);
  const custom = () => (settings.syntaxCustom || {})[built.id] || {};
  const setCustom = c => { const all = Object.assign({}, settings.syntaxCustom); if (Object.keys(c).length) all[built.id] = c; else delete all[built.id]; settings.syntaxCustom = all; };
  const isUi = () => S.group.startsWith('ui.');
  const styleOf = g => syntaxStyleFor(built, g, S.lang === '*' ? '' : S.lang);
  const applySoon = debounce(() => syntaxApply(), 40);

  const cards = el('div', { class: 'ss-cards' }), groups = el('div', { class: 'ss-groups' }), code = el('pre', { class: 'ss-code', tabindex: '0' }), edit = el('div', { class: 'ss-edit' });
  const langSel = el('select', { class: 'cp-input', 'aria-label': 'Язык' }, el('option', { value: '*', text: 'Все языки' }), ...SYNTAX_LANGS.map(l => el('option', { value: l.id, text: l.label })));
  const appSel = el('select', { class: 'cp-input', 'aria-label': 'Вид приложения', title: 'Для каждого вида приложения тема подсветки своя' },
    ...[['dark', 'Тёмный вид'], ['light', 'Светлый вид'], ['classic', 'Классический вид']].map(([v, t]) => el('option', { value: v, text: t })));
  const hint = el('div', { class: 'ss-hint' });

  /* темы карточками */
  const cardTokens = (() => { try { const t = monaco.editor.tokenize(SYNTAX_CARD_SAMPLE, 'sql'); return Array.isArray(t) ? t : []; } catch { return []; } })();
  const drawCards = () => {
    const top = cards.scrollTop, left = cards.scrollLeft;
    cards.replaceChildren();
    const [same, other] = syntaxOrdered(), add = (title, list) => {
      cards.append(el('div', { class: 'ss-cards-head', text: title }));
      for (const t of list) {
        const c = (settings.syntaxCustom || {})[t.id], b = t.id === built.id ? built : syntaxBuildTheme(t, c);
        const pre = el('pre', { class: 'ss-card-code', style: { background: b.ui.bg, color: b.ui.fg }, html: syntaxHtml(SYNTAX_CARD_SAMPLE, cardTokens.map(x => x.slice()), b) });
        cards.append(el('button', { class: 'ss-card' + (t.id === built.id ? ' on' : ''), type: 'button', dataset: { id: t.id }, title: t.name + (c ? ' — с вашими изменениями' : ''), onclick: () => { syntaxSetTheme(t.id); refresh(true); } },
          pre, el('span', { class: 'ss-card-name', text: t.name + (c ? ' •' : '') })));
      }
    };
    const dark = settings.theme === 'dark';
    add(dark ? 'Тёмные' : 'Светлые', same); add(dark ? 'Светлые' : 'Тёмные', other);
    cards.scrollTop = top; cards.scrollLeft = left;
  };
  /* список групп */
  const drawGroups = () => {
    const top = groups.scrollTop, c = custom();
    groups.replaceChildren();
    const row = (id, label, st, changed) => groups.append(el('button', { class: 'ss-group' + (S.group === id ? ' on' : ''), type: 'button', dataset: { g: id }, onclick: () => pick(id) },
      el('span', { class: 'ss-chip', style: { background: built.ui.bg }, html: `<span style="${syntaxCssOf(st)}">Абв</span>` }), el('span', { class: 'ss-group-name', text: label }), changed ? el('span', { class: 'ss-dot', title: 'Изменено' }) : null));
    const has = id => !!((c['*'] || {})[id] || (S.lang !== '*' && (c[S.lang] || {})[id]));
    const list = S.lang === '*' ? SYNTAX_GROUPS : SYNTAX_GROUPS.filter(g => SYNTAX_LANG[S.lang].groups.includes(g.id));
    let sec = '';
    const uiRows = () => { groups.append(el('div', { class: 'ss-sec', text: 'Редактор' })); for (const u of SYNTAX_UI) row('ui.' + u.id, u.label, { fg: built.ui.fg, bg: built.ui[u.id] }, !!(c.ui || {})[u.id]); };
    for (const g of list) { if (S.lang === '*' && g.section !== sec) { sec = g.section; groups.append(el('div', { class: 'ss-sec', text: sec })); } row(g.id, g.label, styleOf(g.id), has(g.id)); }
    uiRows();
    // подпись в образце цвета фона редактора показывает сам цвет
    for (const b of $$('[data-g^="ui."] .ss-chip', groups)) { const k = b.parentNode.dataset.g.slice(3); b.replaceChildren(); b.style.background = built.ui[k]; }
    groups.scrollTop = top;
  };
  /* живой образец */
  const drawCode = () => {
    code.style.background = built.ui.bg; code.style.color = built.styles.text.fg; code.style.fontFamily = settings.fontFamily; code.style.lineHeight = String(settings.lineHeight || 1.4);
    code.style.fontVariantLigatures = settings.fontLigatures ? 'normal' : 'none';
    code.innerHTML = syntaxHtml(SYNTAX_SAMPLES[S.sample], syntaxSampleTokens(S.sample), built);
    markCode();
  };
  const markCode = () => { for (const s of $$('span[data-g]', code)) s.classList.toggle('on', s.dataset.g === S.group && S.group !== 'text' && !!s.textContent.trim() && (S.lang === '*' || s.dataset.l === S.lang || !s.dataset.l)); };
  code.addEventListener('click', e => {
    const s = e.target.closest('span[data-g]');
    if (!s) { pick('text'); return; }
    if (S.lang !== '*' && s.dataset.l && s.dataset.l !== S.lang) { S.lang = s.dataset.l; langSel.value = S.lang; }
    pick(s.dataset.g, true);
  });
  /* правка группы */
  const change = patch => {
    if (isUi()) { const c = JSON.parse(JSON.stringify(custom())), u = c.ui = c.ui || {}, k = S.group.slice(3); if (patch.fg === undefined) delete u[k]; else u[k] = patch.fg; if (!Object.keys(u).length) delete c.ui; setCustom(c); }
    else setCustom(syntaxPatch(custom(), S.lang, S.group, patch));
    built = syntaxCurrent(); drawCode(); drawGroups(); drawCardsSoon(); applySoon();
  };
  const drawCardsSoon = debounce(() => drawCards(), 250);
  const colorRow = (label, value, on, none) => {
    const pic = el('input', { type: 'color', value: value || '#888888', class: 'ss-color', 'aria-label': label }), hex = el('input', { class: 'cp-input ss-hex', type: 'text', value: value || '', placeholder: 'нет', maxlength: '7', spellcheck: 'false', 'aria-label': label + ', HEX' });
    pic.addEventListener('input', () => { hex.value = pic.value; on(pic.value); });
    hex.addEventListener('input', () => { let v = hex.value.trim(); if (v && v[0] !== '#') v = '#' + v; if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + [...v.slice(1)].map(x => x + x).join(''); if (syntaxIsHex(v)) { pic.value = v.toLowerCase(); on(v.toLowerCase()); } });
    return el('div', { class: 'ss-row' }, el('span', { class: 'ss-lbl', text: label }), pic, hex, none && value ? el('button', { class: 'icon-btn', type: 'button', title: 'Без фона', html: icon('x'), onclick: () => { on(''); drawEdit(); } }) : null);
  };
  const drawEdit = () => {
    const ui = isUi(), k = S.group.slice(3), g = ui ? SYNTAX_UI.find(x => x.id === k) : SYNTAX_GROUP[S.group];
    const st = ui ? { fg: built.ui[k] } : styleOf(S.group);
    const box = el('div', { class: 'ss-edit-in' }, el('div', { class: 'ss-edit-title' }, el('b', { text: g.label }), el('span', { class: 'ss-muted', text: ui || S.lang === '*' ? 'во всех языках' : 'только ' + SYNTAX_LANG[S.lang].label }),
      el('button', { class: 'btn btn-sm', type: 'button', text: 'Сбросить', title: 'Вернуть, как в теме', onclick: resetGroup })));
    // быстрые цвета — из самой темы
    const pal = [...new Set(['keyword', 'control', 'type', 'function', 'builtin', 'variable', 'table', 'string', 'number', 'comment', 'tag', 'attr', 'text'].map(x => built.styles[x].fg))].slice(0, 12);
    box.append(colorRow(ui ? 'Цвет' : 'Текст', st.fg, v => change({ fg: v })));
    if (!ui) {
      box.append(el('div', { class: 'ss-pal' }, ...pal.map(c => el('button', { type: 'button', title: c, 'aria-label': 'Цвет ' + c, style: { background: c }, onclick: () => { change({ fg: c }); drawEdit(); } }))),
        colorRow('Фон', st.bg, v => change({ bg: v }), true));
      const tog = (f, t, title) => el('button', { class: 'cp-toggle ss-' + f + (st[f] ? ' on' : ''), type: 'button', title, 'aria-pressed': st[f] ? 'true' : 'false', text: t, onclick: () => { change({ [f]: !styleOf(S.group)[f] }); drawEdit(); } });
      box.append(el('div', { class: 'ss-row' }, el('span', { class: 'ss-lbl', text: 'Начертание' }), tog('b', 'Ж', 'Жирный'), tog('i', 'К', 'Курсив'), tog('u', 'Ч', 'Подчёркнутый')));
      const r = syntaxContrast(st.fg, st.bg || built.ui.bg);
      if (r < 3) box.append(el('div', { class: 'ss-warn', text: `Плохо видно на этом фоне: контраст ${r.toFixed(1)} : 1, нужно хотя бы 3 : 1` }));
    }
    edit.replaceChildren(box, drawFont());
  };
  function resetGroup() {
    if (isUi()) change({ fg: undefined });
    else {
      let c = custom(); // сбрасываем и для языка, и общее, если смотрим «Все языки»
      const none = { fg: null, bg: null, b: null, i: null, u: null, s: null };
      c = syntaxPatch(c, S.lang, S.group, none);
      setCustom(c); built = syntaxCurrent(); drawCode(); drawGroups(); drawCardsSoon(); applySoon();
      if (S.lang !== '*' && (c['*'] || {})[S.group]) toast('Для этого стиля осталось изменение «Все языки» — сбросить его можно там', 'info');
    }
    drawEdit();
  }
  const drawFont = () => {
    const ed = () => { applyEditorOptions(); drawCode(); };
    const sel = (opts, val, on, label) => { const s = el('select', { class: 'cp-input', 'aria-label': label }, ...opts.map(([v, t]) => el('option', { value: v, text: t, selected: String(v) === String(val) || null }))); s.addEventListener('change', () => { on(s.value); ed(); }); return s; };
    const fonts = SYNTAX_FONTS.some(f => f[0] === settings.fontFamily) ? SYNTAX_FONTS : [[settings.fontFamily, settings.fontFamily.split(',')[0].replace(/['"]/g, '')], ...SYNTAX_FONTS];
    const size = el('input', { class: 'cp-input ss-size', type: 'number', min: 9, max: 32, value: settings.fontSize, 'aria-label': 'Размер шрифта' });
    size.addEventListener('change', () => { settings.fontSize = clamp(+size.value || 14, 9, 32); size.value = settings.fontSize; ed(); });
    const chk = (key, text) => { const c = el('input', { type: 'checkbox', checked: settings[key] || null }); c.addEventListener('change', () => { settings[key] = c.checked; ed(); }); return el('label', { class: 'check' }, c, el('span', { text })); };
    return el('div', { class: 'ss-edit-in ss-font' }, el('div', { class: 'ss-edit-title' }, el('b', { text: 'Шрифт редактора' })),
      el('div', { class: 'ss-row' }, sel(fonts, settings.fontFamily, v => { settings.fontFamily = v; }, 'Шрифт'), size),
      el('div', { class: 'ss-row' }, el('span', { class: 'ss-lbl', text: 'Межстрочный интервал' }), sel([[0, 'Обычный'], [1.2, 'Плотный — 1,2'], [1.4, '1,4'], [1.6, '1,6'], [1.8, 'Свободный — 1,8'], [2.1, 'Двойной']], settings.lineHeight, v => { settings.lineHeight = +v; }, 'Межстрочный интервал')),
      chk('fontLigatures', 'Лигатуры (=> != в один знак, если есть в шрифте)'), chk('bracketColors', 'Раскрашивать парные скобки'));
  };
  const pick = (id, fromCode) => {
    S.group = id;
    if (!fromCode && !isUi() && S.lang === '*' && !SYNTAX_LANG[S.sample].groups.includes(id)) { S.sample = (SYNTAX_LANGS.find(l => l.groups.includes(id)) || SYNTAX_LANGS[0]).id; drawCode(); }
    if (S.lang !== '*' && !isUi() && !SYNTAX_LANG[S.lang].groups.includes(id)) SYNTAX_LANG[S.lang].groups.push(id);
    drawGroups(); markCode(); drawEdit();
    const on = $('.ss-group.on', groups); if (on && fromCode) { const t = on.offsetTop - groups.clientHeight / 2; groups.scrollTo ? groups.scrollTo({ top: t }) : (groups.scrollTop = t); }
  };
  const setLang = id => {
    S.lang = id; langSel.value = id;
    if (id !== '*') { S.sample = id; if (!isUi() && !SYNTAX_LANG[id].groups.includes(S.group)) S.group = SYNTAX_LANG[id].groups.find(g => g !== 'text') || 'text'; }
    drawGroups(); drawCode(); drawEdit();
    if (!SYNTAX_OWN.has(SYNTAX_LANG[S.sample].monaco)) Promise.resolve(monaco.editor.colorize('x', SYNTAX_LANG[S.sample].monaco, {})).then(() => drawCode(), () => { });
  };
  function refresh(cardsToo) { built = syntaxCurrent(); appSel.value = settings.theme; if (cardsToo) drawCards(); drawGroups(); drawCode(); drawEdit(); }
  langSel.addEventListener('change', () => setLang(langSel.value));
  appSel.addEventListener('change', () => { applyTheme(appSel.value); refresh(true); });

  /* свои темы, экспорт, импорт, сбросы */
  const own = () => String(built.id).startsWith('my-');
  const saveAs = async () => {
    const name = await promptDialog('Сохранить как свою тему', 'Название темы', own() ? theme().name + ' 2' : 'Моя — ' + theme().name, { okLabel: 'Сохранить' });
    if (!name) return;
    const t = syntaxFlattenTheme(theme(), custom(), 'my-' + uid(), name);
    setCustom({}); // изменения переехали в новую тему, исходная остаётся чистой
    settings.syntaxThemes = [...(settings.syntaxThemes || []), t];
    syntaxSetTheme(t.id); refresh(true); toast(`Тема «${name}» сохранена`, 'ok');
  };
  const exportTheme = () => saveGenerated(`${theme().name.replace(/[\\/:*?"<>|]/g, '')}.codepad-theme.json`,
    new Blob([JSON.stringify(Object.assign({ codepadTheme: 1 }, syntaxFlattenTheme(theme(), custom(), built.id, theme().name)), null, 2)], { type: 'application/json' }), [{ description: 'Тема CodePad', accept: { 'application/json': ['.json'] } }]);
  const importTheme = async () => {
    const [f] = await pickFiles({ multiple: false, accept: '.json,application/json' });
    if (!f) return;
    let t = null;
    try { t = syntaxCleanTheme(JSON.parse(await f.text())); } catch { }
    if (!t) { toast('Это не файл темы CodePad', 'error'); return; }
    t.id = 'my-' + uid();
    settings.syntaxThemes = [...(settings.syntaxThemes || []), t];
    syntaxSetTheme(t.id); refresh(true); toast(`Тема «${t.name}» добавлена`, 'ok');
  };
  const removeTheme = async () => {
    if (!(await confirmDialog('Удалить тему', `Удалить свою тему «${theme().name}»?`, { okLabel: 'Удалить', danger: true }))) return;
    const id = built.id;
    setCustom({}); settings.syntaxThemes = settings.syntaxThemes.filter(t => t.id !== id);
    for (const [app, key] of Object.entries(SYNTAX_SETTING)) if (settings[key] === id) settings[key] = SYNTAX_DEFAULT[app];
    syntaxApply(); refresh(true);
  };
  const reset = c => { setCustom(c); syntaxApply(); refresh(true); };
  const more = el('button', { class: 'btn', type: 'button', html: icon('more') + '<span>Тема</span>', title: 'Сохранить, экспорт, импорт, сброс' });
  more.addEventListener('click', () => showMenu([
    { label: 'Сохранить как свою тему…', icon: 'save', run: saveAs }, { label: 'Экспорт темы в файл…', icon: 'download', run: exportTheme }, { label: 'Импорт темы из файла…', icon: 'upload', run: importTheme }, { sep: true },
    S.lang !== '*' ? { label: 'Сбросить изменения: ' + SYNTAX_LANG[S.lang].label, icon: 'undo', disabled: !custom()[S.lang], run: () => { const c = Object.assign({}, custom()); delete c[S.lang]; reset(c); } } : null,
    { label: 'Сбросить все изменения темы', icon: 'undo', disabled: !Object.keys(custom()).length, run: () => reset({}) },
    own() ? { label: 'Удалить свою тему…', icon: 'trash', danger: true, run: removeTheme } : null,
  ], { anchor: more, owner: more, align: 'right', minWidth: 260 }));

  hint.textContent = picked && SYNTAX_GROUP[S.group] ? `Под курсором: ${SYNTAX_GROUP[S.group].label}` : 'Нажмите на слово в образце — откроется его стиль';
  const body = el('div', { class: 'ss' },
    el('div', { class: 'ss-top' }, appSel, langSel, hint, more),
    cards, groups, el('div', { class: 'ss-right' }, code, edit));
  appSel.value = settings.theme;
  drawCards(); setLang(S.lang); if (group) pick(group, true);
  const onCard = $('.ss-card.on', cards);
  openModal({ title: 'Стили и подсветка', width: 1120, className: 'ss-modal', body, autofocus: false, buttons: [{ label: 'Отмена', value: 'cancel' }, { label: 'Готово', primary: true, value: 'ok' }],
    onOpen: () => { if (onCard && onCard.scrollIntoView) onCard.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const g = $('.ss-group.on', groups); if (g && g.scrollIntoView) g.scrollIntoView({ block: 'nearest' }); if (!picked) body.parentNode.scrollTop = 0; } }).then(async v => {
    if (v !== 'ok' && snap() !== before) {
      const keep = v === 'cancel' ? false : await confirmDialog('Стили и подсветка', 'Сохранить сделанные изменения?', { okLabel: 'Сохранить', cancelLabel: 'Не сохранять' });
      if (!keep) restore();
    }
    saveSettings(); syntaxApply();
    if (state.active && state.active.type === 'md') renderMdPreview(true);
  });
}

cmd('syntaxStyles', 'Стили и подсветка…', o => openSyntaxStyles(o));
cmd('syntaxPick', 'Тема подсветки…', () => syntaxPickMenu());
cmd('syntaxInspect', 'Какой это стиль?', () => syntaxInspect(), { needsTab: true });

function syntaxInit() {
  monaco.editor.onDidCreateModel(m => syntaxBrackets([m]));
  editor.addAction({ id: 'codepad.syntaxInspect', label: 'Какой это стиль?', contextMenuGroupId: 'z_syntax', contextMenuOrder: 9, run: () => { runCmd('syntaxInspect'); } });
}
