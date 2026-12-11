/* global vis */
/* ============================================================
   Обозреватель схемы БД: список таблиц с поиском и фильтрами,
   карточка таблицы с заметками, граф связей (vis-network) и
   ERD-диаграмма (SVG: связи от столбца FK к столбцу PK,
   перетаскивание карточек, масштаб, подсветка связей)
   ============================================================ */
const VIS_URL = CDN + 'vis-network@9.1.9/standalone/umd/vis-network.min.js';
const DBX_LIST_MAX = 400, DBX_GRAPH_MAX = 1500, DBX_ERD_MAX = 40;
const dbx = { el: null, view: LS.get('dbxView', 'graph'), depth: LS.get('dbxDepth', 1), physics: true, sel: null, selCol: null, set: [], whole: false, net: null, erd: null, f: { q: '', schema: '', type: 'UV', linked: false } };

/* ---------- Связи ---------- */
function dbxEdges(m) {
  if (m._edges && m._edgesVer === m.objects.length) return m._edges;
  const list = [], adj = new Map();
  const add = (k, v) => { if (!adj.has(k)) adj.set(k, []); adj.get(k).push(v); };
  for (const o of m.objects) if (o.t === 'U' || o.t === 'V') for (const c of o.cols) if (c.fk) {
    const p = c.fk.split('.');
    const to = m.byKey.get((p[0] + '.' + p[1]).toLowerCase());
    if (!to) continue;
    const e = { from: o, fc: c, to, tc: p.slice(2).join('.') };
    list.push(e); add(o.key, { o: to, e }); if (to !== o) add(to.key, { o, e });
  }
  m._edges = { list, adj }; m._edgesVer = m.objects.length;
  return m._edges;
}
const dbxDegree = (m, o) => (dbxEdges(m).adj.get(o.key) || []).length;
/** Таблица и её соседи по внешним ключам до глубины depth */
function dbxNeighborhood(m, start, depth, cap = 300) {
  const { adj } = dbxEdges(m);
  const seen = new Map([[start.key, 0]]);
  let frontier = [start];
  for (let d = 1; d <= depth && seen.size < cap; d++) {
    const next = [];
    for (const o of frontier) for (const { o: x } of adj.get(o.key) || []) {
      if (seen.has(x.key)) continue;
      seen.set(x.key, d); next.push(x);
      if (seen.size >= cap) break;
    }
    frontier = next;
  }
  return [...seen.keys()].map(k => m.byKey.get(k));
}

/* ---------- Окно ---------- */
async function dbExplorer(focus = null) {
  if (!dbHasAny()) { dbDialog(); return; }
  if (!dbx.el) dbxBuild();
  dbx.el.hidden = false;
  document.body.classList.add('dbx-open');
  dbxRenderHead(); dbxRenderList();
  const m = dbActive();
  const start = focus ? dbResolve(focus) : dbx.sel && m.byKey.get(dbx.sel.key);
  if (start && (start.t === 'U' || start.t === 'V')) await dbxSelect(start, { show: true });
  else if (!dbx.set.length) await dbxShowWhole();
  else await dbxRenderView();
  setTimeout(() => $('#dbxQ') && $('#dbxQ').focus(), 30);
}
function dbxClose() {
  if (!dbx.el) return;
  dbx.el.hidden = true;
  document.body.classList.remove('dbx-open');
}
function dbxBuild() {
  const sel = (id, opts, val, on) => { const s = el('select', { class: 'cp-input dbx-sel', id }); for (const [v, t] of opts) s.append(el('option', { value: v, text: t, selected: String(v) === String(val) || null })); s.addEventListener('change', () => on(s.value)); return s; };
  const head = el('div', { class: 'dbx-head' });
  const side = el('aside', { class: 'dbx-side' },
    el('input', { class: 'cp-input', id: 'dbxQ', type: 'search', placeholder: 'Поиск: имя, описание, заметка, столбец…', oninput: debounce(e => { dbx.f.q = e.target.value.trim(); dbxRenderList(); }, 150) }),
    el('div', { class: 'dbx-filters' },
      sel('dbxSchema', [['', 'Все схемы']], '', v => { dbx.f.schema = v; dbxRenderList(); }),
      sel('dbxType', [['UV', 'Таблицы и представления'], ['U', 'Только таблицы'], ['V', 'Только представления']], dbx.f.type, v => { dbx.f.type = v; dbxRenderList(); })),
    el('label', { class: 'check dbx-check' }, el('input', { type: 'checkbox', onchange: e => { dbx.f.linked = e.target.checked; dbxRenderList(); } }), el('span', { text: 'Только со связями' })),
    el('div', { class: 'dbx-count', id: 'dbxCount' }),
    el('div', { class: 'dbx-list', id: 'dbxList' }));
  const canvas = el('div', { class: 'dbx-canvas', id: 'dbxCanvas' },
    el('div', { class: 'dbx-graph', id: 'dbxGraph' }),
    el('div', { class: 'dbx-erd', id: 'dbxErd', hidden: true }),
    el('div', { class: 'dbx-empty', id: 'dbxEmpty', hidden: true }));
  const info = el('aside', { class: 'dbx-info', id: 'dbxInfo' });
  dbx.el = el('div', { class: 'dbx', hidden: true }, head, el('div', { class: 'dbx-body' }, side, canvas, info));
  document.body.append(dbx.el);
  dbx.el.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('.modal-back') && !e.defaultPrevented) { e.preventDefault(); dbxClose(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && dbx.el && !dbx.el.hidden && !$('.modal-back') && !dbx.el.contains(document.activeElement)) dbxClose(); });
}
function dbxRenderHead() {
  const head = $('.dbx-head', dbx.el), m = dbActive();
  head.innerHTML = '';
  const dbSel = el('select', { class: 'cp-input dbx-sel', title: 'База' });
  for (const x of dbState.dbs.values()) dbSel.append(el('option', { value: x.name, text: x.name, selected: x.name === m.name || null }));
  dbSel.addEventListener('change', async () => { dbSetActive(dbSel.value); dbChanged(); dbx.sel = null; dbx.set = []; dbxRenderHead(); dbxRenderList(); await dbxShowWhole(); });
  const seg = el('div', { class: 'segment' },
    el('button', { class: 'seg-btn' + (dbx.view === 'graph' ? ' on' : ''), type: 'button', title: 'Граф связей: таблицы — узлы, внешние ключи — стрелки', html: icon('network') + '<span>Граф</span>', onclick: () => dbxSetView('graph') }),
    el('button', { class: 'seg-btn' + (dbx.view === 'erd' ? ' on' : ''), type: 'button', title: 'ERD: таблицы со столбцами, связи от столбца к столбцу', html: icon('erd') + '<span>ERD</span>', onclick: () => dbxSetView('erd') }));
  const depth = el('select', { class: 'cp-input dbx-sel', title: 'Глубина связей от выбранной таблицы' });
  for (const d of [1, 2, 3]) depth.append(el('option', { value: d, text: 'Глубина ' + d, selected: d === dbx.depth || null }));
  depth.addEventListener('change', () => { dbx.depth = +depth.value; LS.set('dbxDepth', dbx.depth); if (dbx.sel) dbxFocus(dbx.sel); });
  const s = m.stats;
  head.append(el('span', { class: 'dbx-title', html: icon('database') + '<b>Схема</b>' }), dbState.dbs.size > 1 ? dbSel : el('b', { class: 'dbx-db', text: m.name }),
    el('span', { class: 'dbx-stat', text: `таблиц ${fmtNum(s.tables)} · представлений ${fmtNum(s.views)} · связей ${fmtNum(dbxEdges(m).list.length)}${m.src === 'project' ? ' · в проекте' : ''}` }),
    el('div', { class: 'flex1' }), seg, depth,
    el('button', { class: 'btn btn-sm', type: 'button', title: 'Все таблицы со связями по текущим фильтрам', html: icon('grid') + '<span>Вся схема</span>', onclick: () => dbxShowWhole() }),
    el('button', { class: 'btn btn-sm', id: 'dbxPhys', type: 'button', title: 'Физика графа: узлы расталкиваются и сами раскладываются', html: icon('zap') + `<span>Физика: ${dbx.physics ? 'вкл' : 'выкл'}</span>`, hidden: dbx.view !== 'graph', onclick: () => dbxTogglePhysics() }),
    el('button', { class: 'btn btn-sm', type: 'button', title: 'Вписать в окно', html: icon('maximize') + '<span>Вписать</span>', onclick: () => dbxFit() }),
    el('button', { class: 'btn btn-sm', type: 'button', id: 'dbxSvgBtn', hidden: dbx.view !== 'erd', title: 'Сохранить диаграмму как SVG', html: icon('download') + '<span>SVG</span>', onclick: () => dbxExportSvg() }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Закрыть (Esc)', html: icon('x'), onclick: () => dbxClose() }));
  const schemas = [...new Set(m.objects.map(o => o.s))].sort();
  const ss = $('#dbxSchema');
  ss.innerHTML = '';
  ss.append(el('option', { value: '', text: `Все схемы (${schemas.length})` }));
  for (const x of schemas) ss.append(el('option', { value: x, text: x, selected: x === dbx.f.schema || null }));
  if (!schemas.includes(dbx.f.schema)) dbx.f.schema = '';
}
async function dbxSetView(v) {
  dbx.view = v; LS.set('dbxView', v);
  dbxRenderHead();
  await dbxRenderView();
}

/* ---------- Список таблиц ---------- */
function dbxFiltered(m) {
  const q = dbx.f.q.toLowerCase(), words = q.split(/\s+/).filter(Boolean);
  return m.objects.filter(o => {
    if (!dbx.f.type.includes(o.t)) return false;
    if (dbx.f.schema && o.s !== dbx.f.schema) return false;
    if (dbx.f.linked && !dbxDegree(m, o)) return false;
    if (!words.length) return true;
    const hay = (o.s + '.' + o.n + ' ' + (o.d || '') + ' ' + (o.note || '')).toLowerCase();
    return words.every(w => hay.includes(w) || o.cols.some(c => c.n.toLowerCase().includes(w)));
  });
}
function dbxRenderList() {
  const m = dbActive(), box = $('#dbxList');
  if (!box) return;
  const all = dbxFiltered(m);
  const q = dbx.f.q.toLowerCase();
  // сначала совпадения по имени
  if (q) all.sort((a, b) => (b.n.toLowerCase().includes(q) - a.n.toLowerCase().includes(q)) || a.n.localeCompare(b.n));
  else all.sort((a, b) => a.s.localeCompare(b.s) || a.n.localeCompare(b.n));
  $('#dbxCount').textContent = all.length > DBX_LIST_MAX ? `Найдено ${fmtNum(all.length)}, показаны первые ${DBX_LIST_MAX} — уточните поиск` : `Найдено: ${fmtNum(all.length)}`;
  box.innerHTML = '';
  const multi = m.schemas.size > 1;
  for (const o of all.slice(0, DBX_LIST_MAX)) {
    const deg = dbxDegree(m, o);
    const row = el('div', { class: 'dbx-item' + (dbx.sel === o ? ' sel' : '') + (o.t === 'V' ? ' view' : ''), title: [dbFullName(o), o.d, o.note && '📝 ' + o.note].filter(Boolean).join('\n') },
      el('div', { class: 'dbx-item-top' },
        el('span', { class: 'dbx-name', html: (multi ? `<i>${escHtml(o.s)}.</i>` : '') + escHtml(o.n) }),
        o.note ? el('span', { class: 'dbx-badge note', html: icon('note') }) : null,
        deg ? el('span', { class: 'dbx-badge', text: '⇄ ' + deg, title: 'Связей по внешним ключам' }) : null),
      (o.d || o.note) ? el('div', { class: 'dbx-desc', text: o.d || o.note }) : null);
    row.addEventListener('click', () => dbxSelect(o, { show: true }));
    row.addEventListener('dblclick', () => { dbxSetView('erd'); dbxFocus(o); });
    row._o = o;
    box.append(row);
  }
}
function dbxMarkList() {
  for (const r of $$('#dbxList .dbx-item')) r.classList.toggle('sel', r._o === dbx.sel);
}

/* ---------- Выбор таблицы ---------- */
/** Выбрать таблицу: карточка справа; show — показать её окрестность, если её нет на холсте */
async function dbxSelect(o, { show = false, col = null } = {}) {
  dbx.sel = o; dbx.selCol = col;
  dbxMarkList();
  dbxRenderInfo();
  if (show && !dbx.set.includes(o)) { await dbxFocus(o); return; }
  if (dbx.view === 'graph' && dbx.net) { try { dbx.net.selectNodes([o.key]); dbx.net.focus(o.key, { scale: Math.max(dbx.net.getScale(), .8), animation: { duration: 300 } }); } catch { } }
  if (dbx.view === 'erd' && dbx.erd) dbx.erd.highlight(o, col);
}
async function dbxFocus(o) {
  const m = dbActive();
  dbx.sel = o; dbx.whole = false;
  const cap = dbx.view === 'erd' ? DBX_ERD_MAX : 300;
  dbx.set = dbxNeighborhood(m, o, dbx.depth, cap);
  dbxMarkList(); dbxRenderInfo();
  await dbxRenderView();
}
async function dbxShowWhole() {
  const m = dbActive();
  dbx.whole = true;
  let list = dbxFiltered(m).filter(o => dbxDegree(m, o));
  const max = dbx.view === 'erd' ? DBX_ERD_MAX : DBX_GRAPH_MAX;
  dbx.cut = list.length > max ? list.length : 0;
  if (list.length > max) list = list.sort((a, b) => dbxDegree(m, b) - dbxDegree(m, a)).slice(0, max);
  dbx.set = list;
  await dbxRenderView();
}
async function dbxRenderView() {
  const g = $('#dbxGraph'), e = $('#dbxErd'), empty = $('#dbxEmpty');
  g.hidden = dbx.view !== 'graph'; e.hidden = dbx.view !== 'erd';
  empty.hidden = true;
  if (dbx.net && dbx.view !== 'graph') { dbx.net.destroy(); dbx.net = null; }
  if (!dbx.set.length) {
    empty.hidden = false;
    empty.textContent = 'Нет таблиц со связями по этим фильтрам. Выберите таблицу в списке слева — покажу её и связанные с ней.';
    if (dbx.net) { dbx.net.destroy(); dbx.net = null; }
    e.innerHTML = '';
    return;
  }
  if (dbx.view === 'graph') await dbxRenderGraph();
  else dbxRenderErd();
  if (dbx.cut) toast(`Показаны ${dbx.set.length} самых связанных из ${fmtNum(dbx.cut)} — сузьте фильтры или выберите таблицу`, 'info', 3500);
}
function dbxFit() {
  if (dbx.view === 'graph' && dbx.net) dbx.net.fit({ animation: { duration: 300 } });
  if (dbx.view === 'erd' && dbx.erd) dbx.erd.fit();
}

/* ---------- Карточка таблицы и заметки ---------- */
function dbxRenderInfo() {
  const box = $('#dbxInfo'), o = dbx.sel, m = dbActive();
  if (!box) return;
  box.innerHTML = '';
  if (!o) { box.append(el('div', { class: 'rp-empty', text: 'Выберите таблицу в списке или на схеме — здесь будут столбцы, связи и заметки.' })); return; }
  const { adj } = dbxEdges(m);
  const out = (adj.get(o.key) || []).filter(x => x.e.from === o), inc = (adj.get(o.key) || []).filter(x => x.e.to === o && x.e.from !== o);
  const note = el('textarea', { class: 'cp-input dbx-note', rows: '3', placeholder: 'Заметка к таблице: что в ней хранится, особенности, как использовать… ИИ увидит её вместе со списком таблиц.' });
  note.value = o.note || '';
  note.addEventListener('input', () => { dbSetNote(m, o, null, note.value); dbxMarkNotes(); });
  const link = x => { const a = el('button', { class: 'dbx-link', type: 'button', text: dbFullName(x) }); a.addEventListener('click', () => dbxSelect(x, { show: true })); return a; };
  const cols = el('div', { class: 'dbx-cols' });
  for (const c of o.cols) {
    const isSel = dbx.selCol && dbx.selCol.toLowerCase() === c.n.toLowerCase();
    const row = el('div', { class: 'dbx-col' + (isSel ? ' sel' : '') },
      el('span', { class: 'dbx-key', html: c.pk ? icon('key') : c.fk ? icon('link') : '' }),
      el('div', { class: 'dbx-col-main' },
        el('div', null, el('b', { text: c.n }), el('code', { text: ' ' + c.ty + (c.nl ? '' : ' NOT NULL') + (c.idn ? ' IDENTITY' : '') })),
        c.fk ? el('div', { class: 'dbx-col-sub', text: '→ ' + c.fk }) : null,
        c.d ? el('div', { class: 'dbx-col-sub', text: c.d }) : null,
        c.note && !isSel ? el('div', { class: 'dbx-col-sub note', text: '📝 ' + c.note }) : null));
    if (isSel) {
      const ci = el('input', { class: 'cp-input', type: 'text', placeholder: 'Заметка к столбцу…', value: c.note || '' });
      ci.addEventListener('input', () => dbSetNote(m, o, c.n, ci.value));
      ci.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); dbx.selCol = null; dbxRenderInfo(); } });
      row.querySelector('.dbx-col-main').append(ci);
      setTimeout(() => ci.focus(), 20);
    }
    row.addEventListener('click', e => { if (e.target.tagName === 'INPUT') return; dbx.selCol = isSel ? null : c.n; dbxRenderInfo(); if (dbx.erd) dbx.erd.highlight(o, dbx.selCol); });
    row.title = 'Щелчок — заметка к столбцу';
    cols.append(row);
  }
  box.append(...[
    el('div', { class: 'dbx-info-head' }, el('span', { class: 'dbx-kind', text: o.t === 'V' ? 'VIEW' : 'TABLE' }), el('b', { text: dbFullName(o) })),
    el('div', { class: 'dbx-meta', text: [o.rows != null ? '~' + dbRowsStr(o.rows) + ' строк' : null, `столбцов ${o.cols.length}`, `связей ${out.length + inc.length}`].filter(Boolean).join(' · ') }),
    o.d ? el('div', { class: 'dbx-d', text: o.d }) : null,
    el('label', { class: 'field-label', text: 'Заметка' }), note,
    el('div', { class: 'dbx-btns' },
      el('button', { class: 'btn btn-xs', type: 'button', html: icon('network') + '<span>Граф</span>', title: 'Граф от этой таблицы', onclick: async () => { await dbxSetView('graph'); dbxFocus(o); } }),
      el('button', { class: 'btn btn-xs', type: 'button', html: icon('erd') + '<span>ERD</span>', title: 'ERD этой таблицы и связанных', onclick: async () => { dbx.view = 'erd'; LS.set('dbxView', 'erd'); dbxRenderHead(); dbxFocus(o); } }),
      el('button', { class: 'btn btn-xs', type: 'button', html: icon('code') + '<span>SELECT</span>', title: 'Вставить SELECT в редактор', onclick: () => dbxSelectSql(o) }),
      el('button', { class: 'btn btn-xs', type: 'button', html: icon('sparkles') + '<span>Спросить ИИ</span>', onclick: () => dbxAskAi(o) })),
    el('label', { class: 'field-label', text: `Столбцы (${o.cols.length})` }), cols,
    out.length ? el('label', { class: 'field-label', text: `Ссылается на (${out.length})` }) : null,
    out.length ? el('div', { class: 'dbx-rel' }, ...out.map(x => el('div', null, el('code', { text: x.e.fc.n + ' → ' }), link(x.o), el('code', { text: '.' + x.e.tc })))) : null,
    inc.length ? el('label', { class: 'field-label', text: `На неё ссылаются (${inc.length})` }) : null,
    inc.length ? el('div', { class: 'dbx-rel' }, ...inc.slice(0, 200).map(x => el('div', null, link(x.o), el('code', { text: '.' + x.e.fc.n })))) : null].filter(Boolean));
}
function dbxMarkNotes() {
  for (const r of $$('#dbxList .dbx-item')) {
    const has = !!r._o.note, b = r.querySelector('.dbx-badge.note');
    if (has && !b) r.querySelector('.dbx-item-top .dbx-name').after(el('span', { class: 'dbx-badge note', html: icon('note') }));
    if (!has && b) b.remove();
  }
}
function dbxSelectSql(o) {
  const cols = o.cols.slice(0, 60).map(c => '    ' + dbQuote(c.n)).join(',\n');
  const sql = `SELECT TOP (100)\n${cols}\nFROM ${dbQuote(o.s)}.${dbQuote(o.n)};\n`;
  dbxClose();
  if (state.active && state.active.type === 'sql') dbInsertAtCursor(sql); else newUntitled('sql', sql);
}
function dbxAskAi(o) {
  dbxClose();
  const go = () => { const i = $('#aiInput'); if (!i) return; i.value = `Расскажи о таблице ${dbFullName(o)}: для чего она, ключевые столбцы, связи с другими таблицами и типичные запросы к ней.`; i.focus(); i.dispatchEvent(new Event('input')); };
  if (ai.mode === 'chat') aiSetMode('dev', { quiet: true }).then(() => { aiOpenPanel(); setTimeout(go, 60); });
  else { aiOpenPanel(); setTimeout(go, 60); }
}

/* ---------- Граф (vis-network) ---------- */
let dbxVisLoading = null;
/** vis-network в сборке UMD: при загрузчике Monaco (AMD) она не создаёт глобальный vis,
    поэтому выполняем её текст, спрятав define и module */
function dbxLoadVis() {
  if (window.vis && window.vis.Network) return Promise.resolve(window.vis);
  if (!dbxVisLoading) dbxVisLoading = (async () => {
    const res = await fetch(VIS_URL);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const code = await res.text();
    new Function('define', 'module', 'exports', code + '\n//# sourceURL=vis-network.min.js')(undefined, undefined, undefined);
    if (!window.vis || !window.vis.Network) throw new Error('библиотека не создала vis');
    return window.vis;
  })().catch(e => { dbxVisLoading = null; throw e; });
  return dbxVisLoading;
}
const dbxVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const DBX_SCHEMA_COLORS = ['--c-sql', '--c-json', '--c-md', '--c-vba', '--c-css', '--c-html', '--c-js', '--c-ai'];
function dbxSchemaColor(m, s) {
  const list = [...m.schemas].sort();
  return dbxVar(DBX_SCHEMA_COLORS[Math.max(0, list.indexOf(s.toLowerCase())) % DBX_SCHEMA_COLORS.length]) || '#4f9dff';
}
async function dbxRenderGraph() {
  const box = $('#dbxGraph'), m = dbActive();
  try { await dbxLoadVis(); }
  catch (e) { box.innerHTML = ''; box.append(el('div', { class: 'dbx-empty', text: 'Не удалось загрузить библиотеку графа (нужен интернет): ' + e.message })); return; }
  const keys = new Set(dbx.set.map(o => o.key));
  const multi = m.schemas.size > 1;
  const text = dbxVar('--text'), muted = dbxVar('--muted'), panel = dbxVar('--panel'), accent = dbxVar('--accent');
  const nodes = dbx.set.map(o => {
    const col = dbxSchemaColor(m, o.s), deg = dbxDegree(m, o);
    return {
      id: o.key, label: (multi ? o.s + '.' : '') + o.n, title: [dbFullName(o) + (o.t === 'V' ? ' (представление)' : ''), o.d, o.note && 'Заметка: ' + o.note, `связей: ${deg}, столбцов: ${o.cols.length}`].filter(Boolean).join('\n'),
      shape: o === dbx.sel ? 'box' : 'dot', size: 8 + Math.min(22, Math.sqrt(deg) * 4),
      color: { background: col, border: col, highlight: { background: accent, border: accent }, hover: { background: col, border: text } },
      font: { color: text, size: o === dbx.sel ? 15 : 12, face: dbxVar('--font-ui') || 'sans-serif', strokeWidth: 3, strokeColor: panel },
      borderWidth: o.note ? 3 : 1, shapeProperties: { borderDashes: o.t === 'V' ? [4, 3] : false },
    };
  });
  const pairs = new Map();
  for (const e of dbxEdges(m).list) {
    if (!keys.has(e.from.key) || !keys.has(e.to.key)) continue;
    const id = e.from.key + '>' + e.to.key;
    const t = `${dbFullName(e.from)}.${e.fc.n} → ${dbFullName(e.to)}.${e.tc}`;
    if (pairs.has(id)) pairs.get(id).title += '\n' + t;
    else pairs.set(id, { id, from: e.from.key, to: e.to.key, title: t, arrows: 'to' });
  }
  const n = nodes.length;
  const data = { nodes: new vis.DataSet(nodes), edges: new vis.DataSet([...pairs.values()]) };
  const options = {
    autoResize: true,
    layout: { improvedLayout: n <= 150, randomSeed: 7 },
    physics: { enabled: dbx.physics, solver: 'forceAtlas2Based', forceAtlas2Based: { gravitationalConstant: -60, springLength: 110, avoidOverlap: .4 }, stabilization: { enabled: true, iterations: n > 600 ? 80 : n > 200 ? 160 : 300, updateInterval: 40 } },
    interaction: { hover: true, tooltipDelay: 200, hideEdgesOnDrag: n > 400, multiselect: false, keyboard: false },
    edges: { color: { color: muted, opacity: .55, highlight: accent, hover: text }, width: 1, selectionWidth: 2, smooth: n > 400 ? false : { type: 'continuous' }, arrows: { to: { scaleFactor: .45 } } },
  };
  if (dbx.net) dbx.net.destroy();
  box.innerHTML = '';
  dbx.net = new vis.Network(box, data, options);
  dbx.net.on('click', p => { const k = p.nodes[0]; if (k) dbxSelect(m.byKey.get(k)); });
  dbx.net.on('doubleClick', p => { const k = p.nodes[0]; if (k) dbxFocus(m.byKey.get(k)); });
  dbx.net.once('stabilizationIterationsDone', () => { if (dbx.net) { dbx.net.fit(); if (dbx.sel && keys.has(dbx.sel.key)) dbx.net.selectNodes([dbx.sel.key]); } });
  if (!dbx.physics) dbx.net.fit();
}
function dbxTogglePhysics() {
  dbx.physics = !dbx.physics;
  if (dbx.net) dbx.net.setOptions({ physics: { enabled: dbx.physics } });
  const b = $('#dbxPhys'); if (b) b.querySelector('span').textContent = 'Физика: ' + (dbx.physics ? 'вкл' : 'выкл');
}

/* ---------- ERD (SVG) ---------- */
const ERD = { w: 250, head: 30, row: 20, maxRows: 24, gapX: 110, gapY: 36 };
const SVGNS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v); for (const k of kids) if (k != null) n.append(k); return n; };
const erdCut = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
/** Какие столбцы показать в карточке: при большом числе — сначала ключи и связи */
function erdRows(o, used) {
  if (o.cols.length <= ERD.maxRows) return { rows: o.cols, more: 0 };
  const key = o.cols.filter(c => c.pk || c.fk || used.has(c.n.toLowerCase()));
  const rest = o.cols.filter(c => !key.includes(c));
  const rows = [...key, ...rest].slice(0, ERD.maxRows - 1).sort((a, b) => a.i - b.i);
  return { rows, more: o.cols.length - rows.length };
}
/** Раскладка: выбранная таблица в центре, на кого она ссылается — справа, кто ссылается на неё — слева */
function erdLayout(m, set, focus) {
  const pos = new Map(), inSet = new Set(set.map(o => o.key));
  const { adj } = dbxEdges(m);
  const level = new Map();
  if (focus && inSet.has(focus.key)) {
    level.set(focus.key, 0);
    const q = [focus];
    while (q.length) {
      const o = q.shift(), l = level.get(o.key);
      for (const { o: x, e } of adj.get(o.key) || []) {
        if (!inSet.has(x.key) || level.has(x.key)) continue;
        level.set(x.key, e.from === o ? l + 1 : l - 1);
        q.push(x);
      }
    }
  }
  const cols = new Map();
  const rest = set.filter(o => !level.has(o.key));
  for (const o of set) if (level.has(o.key)) { const l = level.get(o.key); if (!cols.has(l)) cols.set(l, []); cols.get(l).push(o); }
  // без выбранной таблицы — сетка по числу связей
  const per = Math.max(1, Math.ceil(Math.sqrt(rest.length * 1.6)));
  rest.sort((a, b) => dbxDegree(m, b) - dbxDegree(m, a)).forEach((o, i) => { const l = 100 + (i % per); if (!cols.has(l)) cols.set(l, []); cols.get(l).push(o); });
  const levels = [...cols.keys()].sort((a, b) => a - b);
  levels.forEach((l, ci) => {
    const list = cols.get(l).sort((a, b) => a.n.localeCompare(b.n));
    const hs = list.map(o => ERD.head + erdRows(o, new Set()).rows.length * ERD.row + (o.cols.length > ERD.maxRows ? ERD.row : 0) + 8);
    const total = hs.reduce((a, b) => a + b, 0) + ERD.gapY * (list.length - 1);
    let y = -total / 2;
    list.forEach((o, i) => { pos.set(o.key, { x: ci * (ERD.w + ERD.gapX), y }); y += hs[i] + ERD.gapY; });
  });
  return pos;
}
function dbxRenderErd() {
  const host = $('#dbxErd'), m = dbActive();
  host.innerHTML = '';
  const set = dbx.set.slice(0, DBX_ERD_MAX);
  const inSet = new Set(set.map(o => o.key));
  const edges = dbxEdges(m).list.filter(e => inSet.has(e.from.key) && inSet.has(e.to.key));
  const used = new Map();   // столбцы, участвующие в связях, — показываем всегда
  for (const e of edges) { (used.get(e.from.key) || used.set(e.from.key, new Set()).get(e.from.key)).add(e.fc.n.toLowerCase()); (used.get(e.to.key) || used.set(e.to.key, new Set()).get(e.to.key)).add(e.tc.toLowerCase()); }
  const pos = erdLayout(m, set, dbx.sel);
  const svg = svgEl('svg', { class: 'erd-svg', width: '100%', height: '100%' });
  const world = svgEl('g', { class: 'erd-world' });
  const gEdges = svgEl('g', { class: 'erd-edges' }), gCards = svgEl('g', { class: 'erd-cards' });
  world.append(gEdges, gCards); svg.append(world); host.append(svg);
  const cards = new Map();
  for (const o of set) {
    const p = pos.get(o.key);
    const { rows, more } = erdRows(o, used.get(o.key) || new Set());
    const h = ERD.head + rows.length * ERD.row + (more ? ERD.row : 0) + 8;
    const g = svgEl('g', { class: 'erd-card' + (o.t === 'V' ? ' view' : '') + (o.note ? ' noted' : ''), transform: `translate(${p.x},${p.y})` });
    const color = dbxSchemaColor(m, o.s);
    g.append(svgEl('rect', { class: 'erd-box', width: ERD.w, height: h, rx: 7 }),
      svgEl('rect', { class: 'erd-head', width: ERD.w, height: ERD.head, rx: 7, style: `fill:${color}` }),
      svgEl('rect', { class: 'erd-head', y: ERD.head - 7, width: ERD.w, height: 7, style: `fill:${color}` }),
      svgEl('text', { class: 'erd-title', x: 10, y: 19 }, erdCut((m.schemas.size > 1 ? o.s + '.' : '') + o.n, 30)));
    const title = svgEl('title'); title.textContent = [dbFullName(o), o.d, o.note && 'Заметка: ' + o.note].filter(Boolean).join('\n'); g.prepend(title);
    const rowIdx = new Map();
    rows.forEach((c, i) => {
      const y = ERD.head + 4 + i * ERD.row;
      rowIdx.set(c.n.toLowerCase(), i);
      const r = svgEl('g', { class: 'erd-row' + (c.pk ? ' pk' : '') + (c.fk ? ' fk' : ''), transform: `translate(0,${y})` });
      r.append(svgEl('rect', { class: 'erd-row-bg', width: ERD.w, height: ERD.row }),
        svgEl('text', { class: 'erd-mark', x: 8, y: 14 }, c.pk ? '🔑' : c.fk ? '↗' : ''),
        svgEl('text', { class: 'erd-col', x: 26, y: 14 }, erdCut(c.n, 20)),
        svgEl('text', { class: 'erd-type', x: ERD.w - 8, y: 14, 'text-anchor': 'end' }, erdCut(c.ty, 14)));
      const tt = svgEl('title'); tt.textContent = dbColLine(c); r.prepend(tt);
      r.addEventListener('click', ev => { ev.stopPropagation(); dbxSelect(o, { col: c.n }); });
      g.append(r);
    });
    if (more) g.append(svgEl('text', { class: 'erd-more', x: 26, y: ERD.head + 4 + rows.length * ERD.row + 14 }, `… ещё ${more} столбцов`));
    gCards.append(g);
    cards.set(o.key, { o, g, x: p.x, y: p.y, h, rowIdx });
  }
  // связи: от строки FK к строке PK, сбоку, обращённому к другой карточке
  const anchor = (card, col, side) => {
    const i = card.rowIdx.get(String(col).toLowerCase());
    const y = card.y + (i == null ? ERD.head / 2 : ERD.head + 4 + i * ERD.row + ERD.row / 2);
    return { x: card.x + (side === 'r' ? ERD.w : 0), y };
  };
  const paths = [];
  for (const e of edges) {
    const a = cards.get(e.from.key), b = cards.get(e.to.key);
    const path = svgEl('path', { class: 'erd-edge' });
    const t = svgEl('title'); t.textContent = `${dbFullName(e.from)}.${e.fc.n} → ${dbFullName(e.to)}.${e.tc}`; path.append(t);
    gEdges.append(path);
    paths.push({ e, a, b, path });
  }
  const draw = () => {
    for (const p of paths) {
      const { a, b, e } = p;
      let d;
      if (a === b) {
        const s = anchor(a, e.fc.n, 'r'), t = anchor(b, e.tc, 'r');
        d = `M${s.x},${s.y} C${s.x + 50},${s.y} ${t.x + 50},${t.y} ${t.x},${t.y}`;
      } else {
        const right = b.x >= a.x + ERD.w / 2;
        const s = anchor(a, e.fc.n, right ? 'r' : 'l'), t = anchor(b, e.tc, right ? 'l' : 'r');
        const dx = Math.max(40, Math.abs(t.x - s.x) / 2) * (right ? 1 : -1);
        d = `M${s.x},${s.y} C${s.x + dx},${s.y} ${t.x - dx},${t.y} ${t.x},${t.y}`;
      }
      p.path.setAttribute('d', d);
    }
  };
  draw();
  // масштаб и сдвиг
  const view = { k: 1, tx: 0, ty: 0 };
  const apply = () => world.setAttribute('transform', `translate(${view.tx},${view.ty}) scale(${view.k})`);
  const fit = () => {
    const r = host.getBoundingClientRect();
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const c of cards.values()) { x1 = Math.min(x1, c.x); y1 = Math.min(y1, c.y); x2 = Math.max(x2, c.x + ERD.w); y2 = Math.max(y2, c.y + c.h); }
    if (!isFinite(x1)) return;
    const pad = 40, w = x2 - x1 + pad * 2, h = y2 - y1 + pad * 2;
    view.k = clamp(Math.min(r.width / w, r.height / h), .15, 1.4);
    view.tx = (r.width - (x2 - x1) * view.k) / 2 - x1 * view.k;
    view.ty = (r.height - (y2 - y1) * view.k) / 2 - y1 * view.k;
    apply();
  };
  svg.addEventListener('wheel', ev => {
    ev.preventDefault();
    const r = svg.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
    const k2 = clamp(view.k * (ev.deltaY < 0 ? 1.12 : 1 / 1.12), .1, 3);
    view.tx = mx - (mx - view.tx) * (k2 / view.k); view.ty = my - (my - view.ty) * (k2 / view.k); view.k = k2;
    apply();
  }, { passive: false });
  let drag = null;
  svg.addEventListener('pointerdown', ev => {
    if (ev.button !== 0) return;
    const cardEl = ev.target.closest('.erd-card');
    const card = cardEl && [...cards.values()].find(c => c.g === cardEl);
    const onHead = card && ev.target.closest('.erd-head, .erd-title, .erd-box');
    drag = card && onHead ? { card, sx: ev.clientX, sy: ev.clientY, x: card.x, y: card.y, moved: false } : !card ? { pan: true, sx: ev.clientX, sy: ev.clientY, tx: view.tx, ty: view.ty, moved: false } : null;
    if (drag) svg.setPointerCapture(ev.pointerId);
  });
  svg.addEventListener('pointermove', ev => {
    if (!drag) return;
    const dx = ev.clientX - drag.sx, dy = ev.clientY - drag.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    if (drag.pan) { view.tx = drag.tx + dx; view.ty = drag.ty + dy; apply(); }
    else { drag.card.x = drag.x + dx / view.k; drag.card.y = drag.y + dy / view.k; drag.card.g.setAttribute('transform', `translate(${drag.card.x},${drag.card.y})`); draw(); }
  });
  svg.addEventListener('pointerup', () => {
    if (drag && !drag.moved) { if (drag.card) dbxSelect(drag.card.o); else { dbx.selCol = null; highlight(null); } }
    drag = null;
  });
  // подсветка: исходящие связи — розовые, входящие — голубые
  const highlight = (o, col = null) => {
    svg.classList.toggle('focused', !!o);
    for (const c of cards.values()) c.g.classList.toggle('sel', c.o === o);
    for (const p of paths) {
      const out = o && p.e.from === o && (!col || p.e.fc.n.toLowerCase() === col.toLowerCase());
      const inc = o && p.e.to === o && (!col || p.e.tc.toLowerCase() === col.toLowerCase());
      p.path.classList.toggle('out', !!out); p.path.classList.toggle('in', !!inc && !out);
    }
    for (const c of cards.values()) for (const r of c.g.querySelectorAll('.erd-row')) r.classList.remove('hit');
    if (o && col) { const c = cards.get(o.key); const i = c && c.rowIdx.get(col.toLowerCase()); if (i != null) c.g.querySelectorAll('.erd-row')[i].classList.add('hit'); }
  };
  for (const c of cards.values()) {
    c.g.addEventListener('pointerenter', () => { if (!dbx.sel || !inSet.has(dbx.sel.key)) highlight(c.o); });
    c.g.addEventListener('pointerleave', () => highlight(dbx.sel && inSet.has(dbx.sel.key) ? dbx.sel : null, dbx.selCol));
  }
  dbx.erd = { fit, highlight, svg };
  requestAnimationFrame(() => { fit(); if (dbx.sel) highlight(dbx.sel, dbx.selCol); });
}
/** Сохранить ERD как SVG-файл со встроенными стилями */
function dbxExportSvg() {
  if (!dbx.erd) return;
  const src = dbx.erd.svg, clone = src.cloneNode(true);
  const world = src.querySelector('.erd-world').getBBox();
  clone.setAttribute('xmlns', SVGNS);
  clone.setAttribute('viewBox', `${world.x - 20} ${world.y - 20} ${world.width + 40} ${world.height + 40}`);
  clone.setAttribute('width', Math.round(world.width + 40)); clone.setAttribute('height', Math.round(world.height + 40));
  clone.querySelector('.erd-world').removeAttribute('transform');
  const v = n => dbxVar(n);
  const style = svgEl('style');
  style.textContent = `text{font-family:${v('--font-ui') || 'sans-serif'};font-size:12px}.erd-box{fill:${v('--panel')};stroke:${v('--border2')}}.erd-title{fill:#fff;font-weight:700}.erd-col{fill:${v('--text')}}.erd-type,.erd-more{fill:${v('--muted')};font-size:11px}.erd-row-bg{fill:transparent}.erd-edge{fill:none;stroke:${v('--muted')};stroke-width:1.4}`;
  clone.prepend(svgEl('rect', { x: world.x - 20, y: world.y - 20, width: world.width + 40, height: world.height + 40, fill: v('--editor-bg') || '#fff' }));
  clone.prepend(style);
  const name = `ERD ${dbActive().name}${dbx.sel ? ' ' + dbx.sel.n : ''}.svg`;
  downloadBlob(name, new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
}
