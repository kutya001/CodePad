#!/usr/bin/env node
/* ============================================================
   Проверка архитектуры CodePad: npm run check
   Скрипты подключаются обычными <script> и делят одну глобальную
   область видимости, поэтому ошибки устройства не видны сразу.
   Скрипт ловит их до браузера:
   - каждый файл js/ и css/ подключён в index.html ровно один раз;
   - глобальные имена не объявлены дважды в разных файлах;
   - код, который выполняется при загрузке файла, не обращается
     к именам из файлов, подключённых позже;
   - нижние слои (core, lang) не зависят от верхних;
   - версия в js/core/config.js совпадает с package.json.
   node tools/check.js --map  — карта зависимостей модулей (Markdown).
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const acorn = require('acorn');
const walk = require('acorn-walk');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

/* Слои снизу вверх. Модуль может зависеть от своего слоя и слоёв ниже.
   Для слоёв из STRICT это правило обязательно (они без DOM-интерфейса и
   тестируются в Node); остальные вызывают друг друга во время работы —
   это допустимо, карта показывает такие связи. */
const LAYERS = ['core', 'lang', 'fs', 'editor', 'db', 'ai', 'git', 'design', 'ui', 'app'];
const STRICT = new Set(['core', 'lang']);
/* Известные исключения: «файл → имя», с причиной */
const ALLOW = {
  'js/core/ui.js → refreshTreeSoon': 'после сохранения файла через диалог обновляет дерево проекта',
};

const layerOf = f => f === 'js/app.js' ? 'app' : f.split('/')[1];
const errors = [], warnings = [];

/* ---------- Подключение файлов ---------- */
const html = read('index.html');
const scripts = [...html.matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
const styles = [...html.matchAll(/<link rel="stylesheet"(?: id="[^"]*")? href="(css\/[^"]+)">/g)].map(m => m[1]);
function listFiles(dir, ext) {
  const out = [];
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const p = dir + '/' + e.name;
    if (e.isDirectory()) out.push(...listFiles(p, ext));
    else if (p.endsWith(ext)) out.push(p);
  }
  return out;
}
for (const [kind, linked, all] of [['JS', scripts, listFiles('js', '.js')], ['CSS', styles, listFiles('css', '.css')]]) {
  for (const f of all) if (!linked.includes(f)) errors.push(`${kind}: ${f} не подключён в index.html`);
  for (const f of linked) {
    if (!all.includes(f)) errors.push(`${kind}: в index.html подключён несуществующий ${f}`);
    if (linked.indexOf(f) !== linked.lastIndexOf(f)) errors.push(`${kind}: ${f} подключён дважды`);
  }
}
if (scripts[scripts.length - 1] !== 'js/app.js') errors.push('js/app.js должен подключаться последним — он запускает приложение');

/* ---------- Разбор модулей ---------- */
const FN = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
function patternNames(p, out) {
  if (!p) return out;
  if (p.type === 'Identifier') out.push(p.name);
  else if (p.type === 'ObjectPattern') for (const pr of p.properties) patternNames(pr.type === 'RestElement' ? pr.argument : pr.value, out);
  else if (p.type === 'ArrayPattern') for (const e of p.elements) patternNames(e, out);
  else if (p.type === 'AssignmentPattern') patternNames(p.left, out);
  else if (p.type === 'RestElement') patternNames(p.argument, out);
  return out;
}
/** Ссылки на имя (не свойство объекта, не метка, не ключ) */
function isReference(node, parent) {
  if (!parent) return true;
  switch (parent.type) {
    case 'MemberExpression': return parent.object === node || parent.computed;
    case 'Property': return parent.value === node || parent.computed;
    case 'MethodDefinition': case 'PropertyDefinition': return parent.computed && parent.key === node;
    case 'LabeledStatement': case 'BreakStatement': case 'ContinueStatement': return false;
    default: return true;
  }
}
const mods = {};
for (const f of scripts) {
  let ast;
  try { ast = acorn.parse(read(f), { ecmaVersion: 'latest', sourceType: 'script', locations: true }); }
  catch (e) { errors.push(`${f}: синтаксическая ошибка — ${e.message}`); continue; }
  const top = [];
  for (const n of ast.body) {
    if (n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') top.push(n.id.name);
    else if (n.type === 'VariableDeclaration') for (const d of n.declarations) patternNames(d.id, top);
  }
  const local = new Set();
  walk.full(ast, n => {
    if (n.type === 'VariableDeclarator') patternNames(n.id, []).forEach(x => local.add(x));
    if ((n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ClassDeclaration' || n.type === 'ClassExpression') && n.id) local.add(n.id.name);
    if (FN.has(n.type)) for (const p of n.params) patternNames(p, []).forEach(x => local.add(x));
    if (n.type === 'CatchClause' && n.param) patternNames(n.param, []).forEach(x => local.add(x));
  });
  const refs = new Map(); // имя → { line, atLoad }
  walk.fullAncestor(ast, (n, _st, anc) => {
    if (n.type !== 'Identifier') return;
    if (!isReference(n, anc[anc.length - 2])) return;
    const atLoad = !anc.some(a => FN.has(a.type) || a.type === 'MethodDefinition' || a.type === 'PropertyDefinition');
    const r = refs.get(n.name);
    if (!r) refs.set(n.name, { line: n.loc.start.line, atLoad, loadLine: atLoad ? n.loc.start.line : 0 });
    else if (atLoad && !r.atLoad) { r.atLoad = true; r.loadLine = n.loc.start.line; }
  });
  mods[f] = { top, local, refs };
}

/* ---------- Глобальные имена ---------- */
const owner = {};
for (const f of scripts) {
  if (!mods[f]) continue;
  for (const n of mods[f].top) {
    if (owner[n] && owner[n] !== f) errors.push(`Имя «${n}» объявлено и в ${owner[n]}, и в ${f}`);
    else owner[n] = f;
  }
}

/* ---------- Зависимости и слои ---------- */
const deps = {};
for (const f of scripts) {
  const m = mods[f];
  if (!m) continue;
  deps[f] = new Map();
  const own = new Set(m.top);
  for (const [name, r] of m.refs) {
    const o = owner[name];
    if (!o || o === f || (m.local.has(name) && !own.has(name))) continue;
    if (!deps[f].has(o)) deps[f].set(o, []);
    deps[f].get(o).push(name);
    if (r.atLoad && scripts.indexOf(o) > scripts.indexOf(f))
      errors.push(`${f}:${r.loadLine}: при загрузке обращается к «${name}» из ${o}, который подключён позже`);
    const lf = layerOf(f), lo = layerOf(o);
    if (STRICT.has(lf) && LAYERS.indexOf(lo) > LAYERS.indexOf(lf)) {
      const key = `${f} → ${name}`;
      if (!ALLOW[key]) errors.push(`${f}: слой «${lf}» не должен зависеть от «${lo}» (${name} из ${o})`);
    }
  }
}

/* ---------- Версия ---------- */
const ver = (read('js/core/config.js').match(/APP_VERSION = '([^']+)'/) || [])[1];
const pkg = JSON.parse(read('package.json')).version;
if (!ver) errors.push('js/core/config.js: не найдена APP_VERSION');
else if (!pkg.startsWith(ver + '.') && pkg !== ver) errors.push(`Версии расходятся: APP_VERSION ${ver}, package.json ${pkg}`);

/* ---------- Установка как приложение (PWA) ---------- */
try {
  const man = JSON.parse(read('manifest.webmanifest'));
  for (const i of man.icons || []) if (!fs.existsSync(path.join(ROOT, i.src))) errors.push(`manifest.webmanifest: нет значка ${i.src}`);
  if (!(man.icons || []).some(i => i.sizes === '512x512') || !(man.icons || []).some(i => i.sizes === '192x192')) errors.push('manifest.webmanifest: нужны значки 192x192 и 512x512');
} catch (e) { errors.push('manifest.webmanifest: ' + e.message); }
try { acorn.parse(read('sw.js'), { ecmaVersion: 'latest', sourceType: 'script' }); } catch (e) { errors.push('sw.js: ' + e.message); }
const swVer = ((fs.existsSync(path.join(ROOT, 'sw.js')) ? read('sw.js') : '').match(/SW_VERSION = '([^']+)'/) || [])[1];
if (swVer !== ver) errors.push(`sw.js: SW_VERSION ${swVer} не равна APP_VERSION ${ver} — без этого старый кэш не обновится`);
for (const f of [...html.matchAll(/<link rel="(?:manifest|apple-touch-icon)" href="([^"]+)">/g)].map(m => m[1]))
  if (!fs.existsSync(path.join(ROOT, f))) errors.push(`index.html: нет файла ${f}`);
const wf = read('.github/workflows/pages.yml');
for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'icons', 'css', 'js'])
  if (!new RegExp('cp -r [^\\n]*\\b' + f.replace('.', '\\.') + '\\b').test(wf)) errors.push(`pages.yml: ${f} не копируется на сайт`);

/* ---------- Вывод ---------- */
if (process.argv.includes('--map')) {
  console.log('| Модуль | Строк | Глобальных имён | Зависит от |');
  console.log('|---|---:|---:|---|');
  for (const f of scripts) {
    if (!mods[f]) continue;
    const d = [...(deps[f] || new Map()).keys()].sort((a, b) => scripts.indexOf(a) - scripts.indexOf(b)).map(x => x.replace(/^js\//, '').replace(/\.js$/, ''));
    console.log(`| ${f.replace(/^js\//, '')} | ${read(f).split('\n').length} | ${mods[f].top.length} | ${d.join(', ') || '—'} |`);
  }
}
for (const w of warnings) console.warn('• ' + w);
if (errors.length) {
  console.error(`Проверка архитектуры: ошибок ${errors.length}`);
  for (const e of errors) console.error('✗ ' + e);
  process.exit(1);
}
console.log(`Проверка архитектуры пройдена: ${scripts.length} JS, ${styles.length} CSS, ${Object.keys(owner).length} глобальных имён`);
