/* Подсветка синтаксиса: правила, группы, темы, свои изменения. Точность на примерах проверяется в браузере */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const C = load();
const eq = (actual, expected) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected);
const G = C.syntaxGrammars();
const ruleRe = r => Array.isArray(r) ? r[0] : r.regex;
const ruleAct = r => Array.isArray(r) ? r[1] : r.action !== undefined ? r.action : r;
/** Все действия правила: вложенные массивы групп и ветки cases */
function* actions(a) {
  if (Array.isArray(a)) { for (const x of a) yield* actions(x); return; }
  if (typeof a === 'string') { yield { token: a }; return; }
  if (!a || typeof a !== 'object') return;
  yield a;
  if (a.cases) for (const x of Object.values(a.cases)) yield* actions(x);
}

test('Подсветка: регулярные выражения собираются, ссылки @имя существуют', () => {
  for (const [lang, g] of Object.entries(G)) for (const [st, rules] of Object.entries(g.tokenizer)) for (const r of rules) {
    if (r.include) continue;
    const re = ruleRe(r), where = `${lang}/${st}: ${re}`;
    assert.ok(re, where);
    let src = typeof re === 'string' ? re : re.source;
    src = src.replace(/@@/g, '\u0001').replace(/@(\w+)/g, (m, n) => { const v = g[n]; assert.ok(v !== undefined, `${where} — нет @${n}`); return '(?:' + (typeof v === 'string' ? v : v.source || 'x') + ')'; }).replace(/\u0001/g, '@');
    assert.doesNotThrow(() => new RegExp(src, (g.ignoreCase ? 'i' : '') + (g.unicode ? 'u' : '')), where);
  }
});
test('Подсветка: все состояния и include существуют', () => {
  for (const [lang, g] of Object.entries(G)) {
    const has = n => { const s = String(n).replace(/^@/, '').split('.')[0]; return ['pop', 'push', 'popall'].includes(s) || s.includes('$') || s in g.tokenizer; };
    for (const [st, rules] of Object.entries(g.tokenizer)) for (const r of rules) {
      if (r.include) { assert.ok(has(r.include), `${lang}/${st}: include ${r.include}`); continue; }
      const nexts = [Array.isArray(r) ? r[2] : r.next, ...[...actions(ruleAct(r))].flatMap(a => [a.next, a.switchTo])].filter(n => typeof n === 'string');
      for (const n of nexts) assert.ok(has(n), `${lang}/${st}: переход ${n}`);
    }
  }
});
test('Подсветка: у каждого токена есть группа', () => {
  for (const [lang, g] of Object.entries(G)) for (const [st, rules] of Object.entries(g.tokenizer)) for (const r of rules) {
    if (r.include) continue;
    for (const a of actions(ruleAct(r))) {
      const t = a.token;
      if (!t || t[0] === '@' || t.includes('$')) continue;
      const p = t.split('.');
      assert.ok(p.some((_, i) => p.slice(0, p.length - i).join('.') in C.SYNTAX_TOKENS), `${lang}/${st}: токен «${t}» без группы`);
    }
  }
});
test('Подсветка: тип токена → группа и язык', () => {
  eq(C.syntaxGroupOf('string.value.json'), { group: 'string', lang: 'json' });
  eq(C.syntaxGroupOf('keyword.control.sql'), { group: 'control', lang: 'sql' });
  eq(C.syntaxGroupOf('heading.h1.md'), { group: 'h1', lang: 'md' });
  assert.equal(C.syntaxGroupOf('').group, 'text');
  assert.equal(C.syntaxGroupOf('нет.такого').group, 'text');
  for (const l of C.SYNTAX_LANGS) for (const g of l.groups) assert.ok(C.SYNTAX_GROUP[g], `${l.id}: ${g}`);
});
test('Темы подсветки: не меньше 12, все группы и цвета редактора заданы', () => {
  assert.ok(C.SYNTAX_THEMES.length >= 12);
  assert.equal(new Set(C.SYNTAX_THEMES.map(t => t.id)).size, C.SYNTAX_THEMES.length);
  for (const t of C.SYNTAX_THEMES) {
    const b = C.syntaxBuildTheme(t);
    for (const g of C.SYNTAX_GROUPS) assert.ok(C.syntaxIsHex(b.styles[g.id].fg), `${t.id}: ${g.id}`);
    for (const u of C.SYNTAX_UI) assert.match(String(b.ui[u.id]), /^#[0-9a-f]{6}([0-9a-f]{2})?$/i, `${t.id}: ${u.id}`);
    assert.equal(C.syntaxLum(b.ui.bg) < .5, !!t.dark, t.id + ': яркость фона');
  }
  for (const [app, id] of Object.entries(C.SYNTAX_DEFAULT)) assert.equal(!!C.syntaxFindTheme(id).dark, app === 'dark', app);
});
test('Темы подсветки: контраст 4,5 для основных стилей и 3 для второстепенных', () => {
  const bad = [];
  for (const t of C.SYNTAX_THEMES) {
    const b = C.syntaxBuildTheme(t);
    for (const g of C.SYNTAX_GROUPS) for (const st of [b.styles[g.id], ...Object.values(b.langs).map(l => l[g.id]).filter(Boolean)]) {
      const r = C.syntaxContrast(st.fg, st.bg || b.ui.bg);
      if (r < (C.SYNTAX_MUTED.has(g.id) ? 3 : 4.5)) bad.push(`${t.id}/${g.id} ${st.fg}: ${r.toFixed(2)}`);
    }
  }
  assert.deepEqual(bad, []);
});
test('Свои изменения: общий стиль, стиль языка, сброс', () => {
  const t = C.syntaxFindTheme('cp-dark');
  let c = C.syntaxPatch({}, '*', 'keyword', { fg: '#ff0000' });
  c = C.syntaxPatch(c, 'sql', 'keyword', { fg: '#00ff00', b: false });
  const b = C.syntaxBuildTheme(t, c);
  assert.equal(C.syntaxStyleFor(b, 'keyword', 'js').fg, '#ff0000');
  assert.equal(C.syntaxStyleFor(b, 'keyword', 'sql').fg, '#00ff00');
  assert.ok(!C.syntaxStyleFor(b, 'keyword', 'sql').b);
  const rules = C.syntaxMonacoTheme(b).data.rules;
  assert.ok(rules.some(r => r.token === 'keyword' && /ff0000/i.test(r.foreground)));
  assert.ok(rules.some(r => r.token === 'keyword.sql' && /00ff00/i.test(r.foreground)));
  const none = { fg: null, bg: null, b: null, i: null, u: null, s: null };
  eq(C.syntaxPatch(C.syntaxPatch(c, 'sql', 'keyword', none), '*', 'keyword', none), {});
  eq(C.syntaxBuildTheme(t).styles, JSON.parse(JSON.stringify(C.syntaxBuildTheme(t, {}).styles)));
});
test('Файл темы: сохраняется и читается без потерь, чужое отбрасывается', () => {
  const c = C.syntaxPatch(C.syntaxPatch({}, '*', 'string', { fg: '#123456' }), 'sql', 'string', { i: true });
  const flat = C.syntaxFlattenTheme(C.syntaxFindTheme('cp-light'), c, 'my-1', 'Моя');
  const back = C.syntaxCleanTheme(JSON.parse(JSON.stringify(flat)));
  assert.equal(back.name, 'Моя');
  eq(C.syntaxBuildTheme(back).styles, JSON.parse(JSON.stringify(C.syntaxBuildTheme(flat).styles)));
  assert.equal(C.syntaxBuildTheme(back).styles.string.fg, '#123456');
  for (const x of [null, {}, [], 'x', { ui: 1 }]) assert.ok(!C.syntaxCleanTheme(x));
  const evil = JSON.parse(JSON.stringify(flat)); evil.ui.bg = 'red;}body{display:none'; evil.styles = Object.assign({}, evil.styles, { keyword: { fg: 'url(x)' } });
  const cl = C.syntaxCleanTheme(evil);
  assert.ok(!cl || !JSON.stringify(cl).match(/display|url\(/));
});
test('Код в HTML экранируется, стили CSS создаются для всех групп', () => {
  const html = C.syntaxHtml('<b>&', [[{ offset: 0, type: 'keyword.sql' }]]);
  assert.match(html, /&lt;b&gt;&amp;/); assert.match(html, /syn-keyword/);
  const css = C.syntaxCss(C.syntaxBuildTheme(C.syntaxFindTheme('npp')));
  for (const g of C.SYNTAX_GROUPS) assert.ok(css.includes(`--syn-${g.id}:`), g.id);
  for (const v of ['--syn-bg:', '--syn-code-bg:', '.hljs-keyword', '.hljs-string', '.hljs-comment']) assert.ok(css.includes(v), v);
});
