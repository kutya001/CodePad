/* Конструктор HTML: разбор с позициями и точечные правки не теряют код */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const { load, ROOT } = require('./load.js');
const cp = load();

const DOMParser = new JSDOM('').window.DOMParser;
const dom = html => new DOMParser().parseFromString(html, 'text/html');
/** Правка целиком: текст, функция (tx) → новый текст; шаги обязаны воспроизводить результат */
function edit(text, fn) {
  const tx = cp.dzTx(text); const r = fn(tx);
  let t = text; for (const s of tx.steps) t = cp.dzApplyEdits(t, s);
  assert.equal(t, tx.text, 'шаги правок не дают итоговый текст');
  return { text: tx.text, r, tx };
}
const find = (doc, tag, k = 0) => doc.els.filter(n => n.tag === tag)[k];

const PAGES = {
  fragment: '<h1>Привет</h1>\n<p>Один\n<p>Два <b>жирный</b>\n<ul>\n  <li>a\n  <li>b\n</ul>',
  noBody: '<!doctype html><title>Т</title><meta charset=utf-8><style>.a{color:red}</style><div class=a>x</div>',
  svg: '<body><svg viewBox="0 0 10 10"><title>Знак</title><path d="M0 0"/><g><circle r=1 /></g><foreignObject><div>x<p>y</div></foreignObject></svg><p>после</p></body>',
  script: '<html><head><script>if (a<b) document.write("<div></p>");</script></head><body><!-- <div> коммент --><div title="a>b" data-x=\'"\'>x</div><script>var s = "</div>";</script></body></html>',
  table: '<table><tr><td>1<td>2<tr><td><table><tr><td>x</table></table><select><option>1<option selected>2</select><dl><dt>a<dd>b<dt>c</dl>',
  after: '<html><body>\n<p>1</p>\n</body>\n</html>\n<!-- хвост -->\n<script src=x></script>',
  buttons: '<p>текст<div>блок</div></p><button>a<button>b</button></button><h2>x<h3>y</h3></h2>',
};
for (const f of ['index.html']) PAGES[f] = fs.readFileSync(path.join(ROOT, f), 'utf8');

test('Конструктор: дерево совпадает с разбором браузера', () => {
  for (const [name, html] of Object.entries(PAGES)) {
    const doc = cp.dzParse(html);
    const bad = cp.dzVerify(doc, dom(cp.dzAnnotate(doc)));
    assert.equal(bad, 0, name + ': не совпали ' + doc.els.filter(n => n.unsure).map(n => n.tag).join(', '));
    for (const n of doc.els) assert.ok(n.start < n.openEnd && n.openEnd <= n.closeStart && n.closeStart <= n.end || n.void, name + ': диапазон ' + n.tag);
  }
});

/** Вид дерева без пробелов и служебных меток — для сравнения «до» и «после» */
function shape(node) {
  const w = []; node.normalize();
  (function walk(e) {
    for (const c of e.childNodes) {
      if (c.nodeType === 3) { const s = c.data.replace(/\s+/g, ' ').trim(); if (s) w.push(s); }
      else if (c.nodeType === 8) w.push('<!--' + c.data + '-->');
      else if (c.nodeType === 1) { w.push('<' + c.nodeName + [...c.attributes].filter(a => a.name !== 'data-dz').map(a => ` ${a.name}=${a.value}`).join('') + '>'); walk(c); w.push('</>'); }
    }
  })(node);
  return w.join('').replace(/<TBODY><\/>/g, '').replace(/></g, '>\n<');
}
/** Сравнение деревьев: в ошибке — только первое расхождение */
function same(got, want, msg) {
  const a = shape(dom(got)).split('\n'), b = shape(want).split('\n');
  const k = b.findIndex((x, i) => x !== a[i]);
  if (k >= 0 || a.length !== b.length) assert.fail(`${msg}: строка ${k}\nбыло бы: ${b.slice(k - 2, k + 3).join('')}\nстало:   ${a.slice(k - 2, k + 3).join('')}`);
}
const canTouch = n => !n.unsure && !n.inert && !n.void !== null && !['html', 'head', 'body'].includes(n.tag) && !(function in_(p) { return p && (p.foreign || p.tag === 'svg' || p.tag === 'head' || in_(p.parent)); })(n.parent);

test('Конструктор: удаление, перенос и копия равны тем же действиям браузера', () => {
  let ops = 0;
  for (const [name, html] of Object.entries(PAGES)) {
    if (name === 'buttons') continue; // ошибочная вложенность: браузер сам достраивает пустые теги
    const doc = cp.dzParse(html); cp.dzVerify(doc, dom(cp.dzAnnotate(doc)));
    const list = doc.els.filter(canTouch);
    const step = Math.max(1, Math.floor(list.length / 40));
    list.forEach((n, k) => {
      if (k % step) return;
      const at = (t, id) => t.querySelector(`[data-dz="${id}"]`);
      // удаление
      let want = dom(cp.dzAnnotate(doc)); at(want, n.id).remove();
      let got = edit(html, tx => { cp.dzRemove(tx, tx.doc.nodes[n.id]); });
      same(got.text, want, `${name}: удаление ${n.tag}#${n.id}`);
      // копия
      if (!/\bid=/.test(cp.dzOuter(doc, n))) {
        want = dom(cp.dzAnnotate(doc)); at(want, n.id).after(at(want, n.id).cloneNode(true));
        got = edit(html, tx => cp.dzDuplicate(tx, tx.doc.nodes[n.id]));
        same(got.text, want, `${name}: копия ${n.tag}#${n.id}`);
        assert.equal(got.r.node().tag, n.tag);
      }
      // перенос перед/после других узлов
      for (const where of ['before', 'after', 'into']) {
        const ref = list[(k * 7 + where.length) % list.length];
        const p = where === 'into' ? ref : cp.dzParent(ref);
        if (ref === n || /^(style|title|meta|link|script)$/.test(ref.tag) || cp.dzContains(n, ref) || !cp.dzFits(p || doc.root, n.tag, cp.dzTags(n)) || where === 'into' && cp.dzKids(ref).pop() === n) continue;
        want = dom(cp.dzAnnotate(doc));
        const e = at(want, n.id), r = at(want, ref.id);
        if (where === 'before') r.before(e); else if (where === 'after') r.after(e); else r.append(e);
        got = edit(html, tx => cp.dzMove(tx, tx.doc.nodes[n.id], tx.doc.nodes[ref.id], where));
        same(got.text, want, `${name}: перенос ${n.tag}#${n.id} ${where} ${ref.tag}#${ref.id}`);
        assert.equal(got.r.node().tag, n.tag, 'закладка на перенесённом');
        ops++;
      }
    });
  }
  assert.ok(ops > 60, 'проверено переносов: ' + ops);
});

test('Конструктор: атрибуты и стили меняются точечно', () => {
  const src = '<div  class=box   id=\'a\' disabled\n  style="color: red;background:url(a;b.png)">x</div>';
  assert.equal(edit(src, tx => tx.apply(cp.dzAttrEdit(tx.doc, find(tx.doc, 'div'), 'class', 'box big'))).text, src.replace('class=box', 'class="box big"'));
  assert.equal(edit(src, tx => tx.apply(cp.dzAttrEdit(tx.doc, find(tx.doc, 'div'), 'id', "it's"))).text, src.replace("'a'", "'it&#39;s'"));
  assert.equal(edit(src, tx => tx.apply(cp.dzAttrEdit(tx.doc, find(tx.doc, 'div'), 'disabled', null))).text, src.replace(' disabled', ''));
  assert.equal(edit(src, tx => tx.apply(cp.dzStyleEdit(tx.doc, find(tx.doc, 'div'), { color: 'blue', margin: '4px' }))).text, src.replace('color: red;background:url(a;b.png)', 'color: blue;background:url(a;b.png); margin: 4px'));
  assert.equal(edit('<br/>', tx => tx.apply(cp.dzStyleEdit(tx.doc, find(tx.doc, 'br'), { margin: '1px' }))).text, '<br style="margin: 1px"/>');
  assert.equal(edit('<img src="a.png">', tx => tx.apply(cp.dzAttrEdit(tx.doc, find(tx.doc, 'img'), 'alt', 'Кот «A&B» "x"'))).text, '<img src="a.png" alt="Кот «A&B» &quot;x&quot;">');
  assert.equal(edit('<p style="color:red">a</p>', tx => tx.apply(cp.dzStyleEdit(tx.doc, find(tx.doc, 'p'), { color: null }))).text, '<p>a</p>');
  assert.equal(edit('<p style="padding-top:1px;font-family:&quot;A B&quot;,serif">a</p>', tx => tx.apply(cp.dzStyleEdit(tx.doc, find(tx.doc, 'p'), { padding: '8px' }))).text, '<p style="font-family:&quot;A B&quot;,serif; padding: 8px">a</p>');
});

test('Конструктор: правила CSS, телефон и наведение', () => {
  const src = '<!DOCTYPE html>\n<html>\n<head>\n  <style>\n    /* .btn{} */\n    .btn { color: red }\n    @media (max-width: 640px) {\n      .btn { color: blue; }\n    }\n    .card {\n      padding: 1px;\n      background: #fff\n    }\n  </style>\n</head>\n<body>\n  <a class="btn">x</a>\n  <div class="card">y</div>\n</body>\n</html>\n';
  const st = (props, o, tag = 'a') => edit(src, tx => cp.dzStyle(tx, tx.keep(find(tx.doc, tag)), props, o)).text;
  assert.equal(st({ color: 'green' }, { scope: 'btn' }), src.replace('{ color: red }', '{ color: green }'));
  assert.equal(st({ margin: '1px' }, { scope: 'btn' }), src.replace('{ color: red }', '{ color: red; margin: 1px; }'));
  assert.equal(st({ color: 'green' }, { scope: 'btn', device: 'phone' }), src.replace('color: blue', 'color: green'));
  assert.equal(st({ 'background-color': '#000', gap: '2px' }, { scope: 'card' }, 'div'), src.replace('background: #fff\n', 'background: #000;\n      gap: 2px;\n'));
  const p = st({ color: 'green' }, { device: 'phone' });
  const cls = /class="btn (dz-\w+)"/.exec(p)[1];
  assert.ok(p.includes(`<style data-codepad>\n@media (max-width: 640px) {\n  .${cls} { color: green !important; }\n}\n</style>\n</head>`), p);
  const p2 = edit(p, tx => { const m = tx.keep(find(tx.doc, 'a')); cp.dzStyle(tx, m, { margin: '2px' }, { device: 'phone' }); cp.dzStyle(tx, m, { color: 'red' }, { state: ':hover' }); }).text;
  assert.ok(p2.includes(`.${cls} { color: green !important; margin: 2px !important; }`) && p2.includes(`.${cls}:hover { color: red !important; }`), p2);
  // копия получает свой класс со своими стилями
  const d = edit(p2, tx => cp.dzDuplicate(tx, find(tx.doc, 'a'))).text;
  const classes = [...d.matchAll(/class="btn (dz-\w+)"/g)].map(m => m[1]);
  assert.equal(new Set(classes).size, 2, d);
  assert.ok(d.includes(`.${classes[1]} { color: green !important; margin: 2px !important; }`), d);
  // сброс последнего свойства убирает и правило
  assert.ok(!edit(p, tx => cp.dzStyle(tx, tx.keep(find(tx.doc, 'a')), { color: null }, { device: 'phone' })).text.includes(cls + ' {'));
});

test('Конструктор: переменные темы', () => {
  const src = '<style>:root{--accent:#f00;--x:1}</style><p>a</p>';
  assert.equal(edit(src, tx => cp.dzSetVars(tx, { '--accent': '#0f0', '--bg': '#fff' })).text, '<style>:root{--accent:#0f0;--x:1; --bg: #fff;}</style><p>a</p>');
  assert.equal(edit('<p>a</p>', tx => cp.dzSetVars(tx, { '--bg': '#fff' })).text, '<style data-codepad>\n:root {\n  --bg: #fff;\n}\n</style>\n<p>a</p>');
  assert.equal(cp.dzVars(cp.dzParse(src))['--accent'], '#f00');
});

test('Конструктор: вставка с отступами, обёртка, CRLF', () => {
  const src = '<body>\r\n  <main>\r\n    <p>a</p>\r\n  </main>\r\n</body>';
  let r = edit(src, tx => cp.dzInsert(tx, find(tx.doc, 'p'), 'after', '<div>\n  <b>x</b>\n</div>'));
  assert.equal(r.text, src.replace('<p>a</p>', '<p>a</p>\r\n    <div>\r\n      <b>x</b>\r\n    </div>'));
  assert.equal(r.r.node().tag, 'div');
  assert.equal(edit(src, tx => cp.dzUnwrap(tx, cp.dzWrap(tx, find(tx.doc, 'p'), '<div class="w">').node())).text, src);
  assert.equal(edit('<ul></ul>', tx => cp.dzInsert(tx, find(tx.doc, 'ul'), 'into', '<li>1</li>')).text, '<ul>\n  <li>1</li>\n</ul>');
  assert.equal(edit('', tx => cp.dzInsert(tx, tx.doc.root, 'into', '<p>1</p>')).text, '<p>1</p>\n');
  assert.equal(edit('<h2 class="a">x</h2>', tx => cp.dzRetag(tx, find(tx.doc, 'h2'), 'h3')).text, '<h3 class="a">x</h3>');
  // правка туда и обратно не меняет исходник
  const page = PAGES['index.html'];
  const doc = cp.dzParse(page), n = doc.els.find(x => cp.dzAttr(x, 'id') === 'toolbar');
  const back = edit(page, tx => { const next = cp.dzKids(n.parent)[cp.dzKids(n.parent).indexOf(n) + 1]; const a = tx.keep(tx.doc.nodes[next.id]); const m = cp.dzMove(tx, tx.doc.nodes[n.id], tx.doc.nodes[next.id], 'after'); cp.dzMove(tx, m.node(), a.node(), 'before'); });
  assert.equal(back.text.replace(/\s+/g, ' '), page.replace(/\s+/g, ' '));
});

test('Конструктор: правка текста на холсте сохраняет вложенные теги и сущности', () => {
  const src = '<p>\n  Цена&nbsp;&mdash; <b class=x>100</b> сом <!--к--><img src="a.png" alt=q> конец\n</p>';
  const doc = cp.dzParse(src), p = find(doc, 'p'), b = find(doc, 'b'), img = find(doc, 'img');
  const tree = t => [{ t: '\n  Цена\u00a0— ' }, { id: b.id, tag: 'b', attrs: {}, c: [{ t }] }, { t: ' сом ' }, { cm: 'к' }, { id: img.id, tag: 'img', attrs: { src: 'data:…' }, c: [] }, { t: ' конец\n' }];
  assert.equal(cp.dzMergeInner(doc, p, tree('100')), cp.dzInner(doc, p));
  assert.equal(cp.dzMergeInner(doc, p, tree('250 <x>')), cp.dzInner(doc, p).replace('100', '250 &lt;x>'));
  const added = [{ t: 'a' }, { tag: 'a', attrs: { href: 'x.html', onclick: 'evil()' }, c: [{ t: 'b' }] }, { tag: 'span', attrs: {}, c: [{ t: 'c' }] }];
  assert.equal(cp.dzMergeInner(doc, p, added), 'a<a href="x.html">b</a>c');
});

test('Конструктор: копия получает новые id, пустая страница узнаётся', () => {
  const src = '<label for="n">И</label><input id="n"><a href="#n">x</a><input type=radio name=t>';
  assert.equal(cp.dzFreshIds(src, src), '<label for="n-2">И</label><input id="n-2"><a href="#n-2">x</a><input type=radio name=t-2>');
  assert.ok(cp.dzIsBlank('')); assert.ok(cp.dzIsBlank('<!DOCTYPE html>\n<html><head><title>Длинный заголовок страницы для проверки</title></head><body>\n</body></html>'));
  assert.ok(!cp.dzIsBlank(PAGES['index.html']));
});

test('Конструктор: библиотека и готовые страницы целы', () => {
  const blocks = [...cp.DZ_ELEMENTS.flatMap(g => g[1]), ...cp.DZ_SECTIONS];
  assert.ok(cp.DZ_SECTIONS.length >= 40 && cp.DZ_PAGES.length >= 12, 'мало готовых секций или страниц');
  assert.equal(new Set(blocks.map(b => b.id)).size, blocks.length, 'повторяется id блока');
  for (const b of blocks) if (b.icon) assert.ok(cp.ICONS[b.icon], `нет значка ${b.icon}`);
  const check = (html, css, where) => {
    const doc = cp.dzParse(html); cp.dzVerify(doc, dom(cp.dzAnnotate(doc)));
    assert.equal(doc.els.filter(n => n.unsure).length, 0, where + ': разметка расходится с браузером');
    const ids = doc.els.map(n => cp.dzAttr(n, 'id')).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length, where + ': повторяются id');
    assert.ok(!/\{\{|undefined/.test(html), where + ': не подставлен значок или данные');
    for (const n of doc.els) for (const c of cp.dzClasses(n)) if (c.startsWith('ui-')) assert.ok(css.includes('.' + c), `${where}: класс ${c} без стилей`);
  };
  for (const b of blocks) {
    // вставка в пустой файл даёт полную страницу, повторная — не дублирует стили
    const one = edit('', tx => cp.dzInsertBlock(tx, null, 'into', b.html)).text;
    check(one, one, b.id);
    const two = edit(one, tx => cp.dzInsertBlock(tx, null, 'into', b.html)).text;
    check(two, two, b.id + ' дважды');
    assert.equal(two.split('<style').length, 2); assert.equal((two.match(/ui:core/g) || []).length, 1, b.id);
  }
  for (const p of cp.DZ_PAGES) { const h = cp.dzPageHtml(p.id); check(h, h, p.id); assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(h), p.id + ': внешняя ссылка'); }
});

test('Конструктор: темы читаемы, чужая страница получает стили блока и свои переменные', () => {
  for (const t of cp.DZ_THEMES) for (const dark of [false, true]) {
    const v = cp.dzThemeVars(t, dark);
    assert.ok(cp.dzContrast(v['--text'], v['--bg']) >= 7, t.id + ' текст');
    assert.ok(cp.dzContrast(v['--muted'], v['--surface']) >= 4.5, t.id + (dark ? ' тёмная' : '') + ' приглушённый');
    assert.ok(cp.dzContrast(v['--on-accent'], v['--accent']) >= 4.5, t.id + ' кнопка');
    assert.ok(cp.dzContrast(v['--link'], v['--surface']) >= 4.5, t.id + ' ссылка');
  }
  const src = '<html><head><style>\n:root { --primary: #c00; }\nbody { margin: 0 }\n</style></head><body>\n<div id="a">1</div>\n</body></html>';
  const out = edit(src, tx => cp.dzInsertBlock(tx, find(tx.doc, 'div'), 'after', cp.dzSection('kpi').html)).text;
  assert.ok(out.includes('--accent: var(--primary)') && !out.includes('ui:page') && out.includes('<div id="a">1</div>\n<div class="ui-kpis">'));
});
