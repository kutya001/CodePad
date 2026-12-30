/* ============================================================
   Анализ активного файла: маркеры ошибок, правая панель
   «Структура» (объекты, процедуры, оглавление, дерево JSON,
   структура страницы), список проблем, проверка
   ============================================================ */
const SEV = { error: 8, warning: 4, info: 2 };
let analyzeToken = 0;

function analyzeActive() {
  const t = state.active;
  if (!t) { renderRightPanel(); return; }
  const token = ++analyzeToken;
  const m = t.model, text = m.getValue();
  const own = [];          // наши проблемы: {severity, message, offset,length | line(1-based)}
  let a = null;
  try {
    if (t.type === 'sql') {
      a = sqlAnalyze(text);
      own.push(...a.problems);
      own.push(...dbCheck(text, a));
      const goDecos = a.goLines.map(g => { const p = m.getPositionAt(g.start); return { range: new monaco.Range(p.lineNumber, 1, p.lineNumber, 1), options: { isWholeLine: true, className: 'go-line' } }; });
      t.goDecoIds = m.deltaDecorations(t.goDecoIds, goDecos);
    } else if (t.type === 'json') {
      a = parseJSON(text);
      if (a.error) own.push({ offset: a.error.offset, length: a.error.length, severity: 'error', message: a.error.message });
    } else if (t.type === 'vba') {
      a = vbaAnalyze(text, extOf(t.name));
      for (const p of a.problems) own.push({ line: p.line + 1, severity: p.severity || 'error', message: p.message, code: p.code });
    } else if (t.type === 'md') {
      a = { headings: mdHeadings(text) };
    } else if (t.type === 'html') {
      a = htmlAnalyze(text);
      own.push(...a.problems);
    } else if (t.type === 'css') {
      a = cssAnalyze(text);
      own.push(...a.problems);
    } else if (t.type === 'js') {
      a = { items: jsOutline(text) };
    }
  } catch (e) { console.error('analyze', e); }
  t.analysis = a;
  t.ownProblems = own;
  setOwnMarkers(t);
  // проверка ссылок на файлы проекта (картинки, стили, скрипты)
  if ((t.type === 'html' || t.type === 'css') && a && a.resources && a.resources.length && state.project && t.path) {
    checkResources(t, a, token);
  }
  renderRightPanel();
}
/** Разбор после ввода: чем дольше он идёт на большом файле, тем реже запускаем — печатать остаётся легко */
let analyzeTimer = 0, analyzeCost = 0;
function analyzeSoon() {
  clearTimeout(analyzeTimer);
  analyzeTimer = setTimeout(() => { const t0 = performance.now(); analyzeActive(); analyzeCost = performance.now() - t0; }, clamp(250 + analyzeCost * 8, 250, 3000));
}

function setOwnMarkers(t) {
  const m = t.model;
  const markers = (t.ownProblems || []).map(p => {
    let s, e;
    if (p.offset != null) { s = m.getPositionAt(p.offset); e = m.getPositionAt(p.offset + (p.length || 1)); }
    else { const ln = clamp(p.line || 1, 1, m.getLineCount()); s = { lineNumber: ln, column: m.getLineFirstNonWhitespaceColumn(ln) || 1 }; e = { lineNumber: ln, column: m.getLineMaxColumn(ln) }; }
    return { severity: SEV[p.severity] || 4, message: p.message, startLineNumber: s.lineNumber, startColumn: s.column, endLineNumber: e.lineNumber, endColumn: Math.max(e.column, s.column + 1), source: 'CodePad' };
  });
  monaco.editor.setModelMarkers(m, 'codepad', markers);
  collectProblems(t);
}
/** Все проблемы вкладки: наши + от встроенных проверок Monaco (HTML/CSS/JS) */
function collectProblems(t) {
  const list = monaco.editor.getModelMarkers({ resource: t.model.uri })
    .filter(x => x.severity >= 4)
    .map(x => ({ severity: x.severity >= 8 ? 'error' : 'warning', message: x.message, line: x.startLineNumber, col: x.startColumn, source: x.owner === 'codepad' ? '' : x.owner }));
  list.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1) || a.line - b.line);
  t.problems = list;
  return list;
}
async function checkResources(t, a, token) {
  const seen = new Map();
  for (const r of a.resources) {
    const path = resolveUrl(t.path, r.url);
    if (!path) continue;
    if (!seen.has(path)) seen.set(path, await projectFileExists(path));
    if (token !== analyzeToken || state.active !== t) return;
    r.path = path; r.missing = !seen.get(path);
    if (r.missing) t.ownProblems.push({ offset: r.offset, length: r.length, severity: 'warning', message: `Файл «${path}» не найден в проекте` });
  }
  if (token !== analyzeToken || state.active !== t) return;
  setOwnMarkers(t);
  renderRightPanel();
}

/* ---------- Правая панель ---------- */
function showRightTab(tab) {
  settings.rightTab = tab; saveSettings();
  for (const b of $$('#rightPanel .rp-tab')) b.classList.toggle('on', b.dataset.tab === tab);
  $('#paneOutline').hidden = tab !== 'outline';
  $('#paneAi').hidden = tab !== 'ai';
  $('#rightPanel').classList.toggle('ai-mode', tab === 'ai');
  if (tab === 'ai') $('#rpType').hidden = true;
  if (tab === 'ai' && !ai.built) aiBuildPanel();
  if (tab === 'ai') aiRenderContext();
  else renderRightPanel();
  renderToolbarState();
  fitTypeToolsSoon();
  if (editor) editor.layout();
}
function rpSection(key, title, count, body, { open = true } = {}) {
  const collapsed = LS.get('rpc:' + key, !open);
  const sec = el('div', { class: 'rp-sec' + (collapsed ? ' collapsed' : '') });
  const head = el('div', { class: 'rp-sec-head' },
    el('span', { class: 'tree-chev open', html: icon('chevron-right') }),
    el('span', { text: title }),
    count != null ? el('span', { class: 'cp-count', text: count }) : null);
  head.addEventListener('click', () => { sec.classList.toggle('collapsed'); LS.set('rpc:' + key, sec.classList.contains('collapsed')); });
  sec.append(head, el('div', { class: 'rp-sec-body' }, body));
  return sec;
}
function olRow({ chip, chipColor, ic, label, meta, title, onClick, cls = '', line }) {
  const r = el('div', { class: 'ol-row ' + cls, title: title || label },
    chip ? el('span', { class: 'ol-chip', text: chip, style: chipColor ? { '--bc': `var(${chipColor})` } : null }) : null,
    ic ? el('span', { class: 'ol-ic', html: icon(ic) }) : null,
    el('span', { class: 'ol-label', text: label }),
    meta != null ? el('span', { class: 'ol-meta', text: meta }) : null);
  if (line) r.dataset.line = line;
  if (onClick) r.addEventListener('click', onClick);
  return r;
}
const lineOf = (t, off) => t.model.getPositionAt(off).lineNumber;
const goOff = (off, len = 0) => () => revealOffset(off, len);
const goLine = ln => () => revealLine(ln);
function rpEmpty(text, big) { return el('div', { class: 'rp-empty' + (big ? ' big' : ''), text }); }

function renderRightPanel() {
  if (!settings.rightPanel || settings.rightTab !== 'outline') { updateStatus(); return; }
  const body = $('#rpBody'), probs = $('#rpProblems');
  if (!body) return;
  const t = state.active;
  const chip = $('#rpType');
  body.innerHTML = ''; probs.innerHTML = '';
  if (!t) { chip.hidden = true; body.append(rpEmpty('Откройте файл — здесь появится его структура: объекты SQL, процедуры VBA, оглавление Markdown, дерево JSON, разметка HTML.', true)); updateStatus(); return; }
  chip.hidden = false;
  chip.textContent = TYPES[t.type].badge;
  chip.style.setProperty('--tc', `var(${TYPES[t.type].color})`);
  const a = t.analysis;
  const frag = document.createDocumentFragment();
  try {
    if (t.type === 'sql' && a) renderSqlOutline(t, a, frag);
    else if (t.type === 'vba' && a) renderVbaOutline(t, a, frag);
    else if (t.type === 'md' && a) renderMdOutline(t, a, frag);
    else if (t.type === 'json' && a) renderJsonOutline(t, a, frag);
    else if (t.type === 'html' && a) renderHtmlOutline(t, a, frag);
    else if (t.type === 'css' && a) renderCssOutline(t, a, frag);
    else if (t.type === 'js' && a) renderJsOutline(t, a, frag);
    else frag.append(renderStats(t));
  } catch (e) { console.error(e); frag.append(rpEmpty('Не удалось построить структуру: ' + e.message)); }
  body.append(frag);
  // проблемы
  const list = collectProblems(t);
  const ne = list.filter(x => x.severity === 'error').length;
  const box = el('div', { class: 'problems' });
  if (!list.length) box.append(el('div', { class: 'rp-empty', html: icon('check') + ' Проблем не найдено' }));
  for (const p of list.slice(0, 300)) {
    const row = el('div', { class: 'prob-row ' + (p.severity === 'error' ? 'err' : 'warn'), title: p.message },
      el('span', { class: 'prob-ic', html: icon(p.severity === 'error' ? 'error' : 'alert') }),
      el('span', { class: 'prob-msg', text: p.message + (p.source ? ` (${p.source})` : '') }),
      el('span', { class: 'ol-meta', text: 'стр. ' + p.line }));
    row.addEventListener('click', () => { const m = t.model; const ln = clamp(p.line, 1, m.getLineCount()); const r = new monaco.Range(ln, p.col || 1, ln, p.col || 1); editor.setSelection(r); editor.revealLineInCenterIfOutsideViewport(ln); editor.focus(); });
    box.append(row);
  }
  if (t.type === 'vba' && t.ownProblems && t.ownProblems.some(p => p.code === 'option-explicit'))
    box.append(el('div', { style: { padding: '4px 10px' } }, el('button', { class: 'btn btn-sm', type: 'button', text: 'Добавить Option Explicit', onclick: () => runCmd('vbaOptionExplicit') })));
  probs.append(rpSection('problems', 'Проблемы', list.length ? (ne ? `${ne} / ${list.length}` : list.length) : 0, box));
  updateOutlineCurrent();
  updateStatus();
}
function renderStats(t) {
  const text = t.model.getValue();
  const words = (text.match(/[\p{L}\p{N}_]+/gu) || []).length;
  return rpSection('stats', 'Статистика', null, el('div', { class: 'stats' },
    el('div', null, 'Строк: ', el('b', { text: t.model.getLineCount() })),
    el('div', null, 'Символов: ', el('b', { text: text.length })),
    el('div', null, 'Слов: ', el('b', { text: words })),
    el('div', null, 'Размер: ', el('b', { text: fmtSize(encodeText(text, t.encoding).bytes.length) }))));
}

/* ---------- SQL ---------- */
const SQL_KIND = { 'Процедура': ['PROC', '--c-sql'], 'Функция': ['FN', '--c-js'], 'Представление': ['VIEW', '--c-css'], 'Таблица': ['TAB', '--c-json'], 'Триггер': ['TRG', '--c-html'], 'Тип': ['TYPE', '--c-md'], 'Синоним': ['SYN', '--c-md'], 'Схема': ['SCH', '--c-md'], 'Индекс': ['IDX', '--c-vba'] };
function renderSqlOutline(t, a, frag) {
  dbOutlineSections(t, frag);
  const objs = el('div');
  for (const o of a.objects) {
    const [chip, col] = SQL_KIND[o.kind] || [o.kind.slice(0, 4), '--c-sql'];
    objs.append(olRow({ chip, chipColor: col, title: `${o.verb} ${o.kind.toLowerCase()} ${o.name}`, label: o.name, meta: (o.verb === 'ALTER' ? 'ALTER · ' : '') + 'стр. ' + lineOf(t, o.offset), onClick: goOff(o.offset, o.name.length), line: lineOf(t, o.offset) }));
  }
  if (!a.objects.length) objs.append(rpEmpty('Нет CREATE / ALTER — обычный скрипт'));
  frag.append(rpSection('sql-obj', 'Объекты', a.objects.length, objs));
  if (a.ctes.length) {
    const b = el('div');
    for (const c of a.ctes) b.append(olRow({ chip: 'CTE', chipColor: '--c-md', label: c.name, meta: 'стр. ' + lineOf(t, c.offset), onClick: goOff(c.offset, c.name.length) }));
    frag.append(rpSection('sql-cte', 'CTE (WITH)', a.ctes.length, b));
  }
  if (a.temps.length || a.tableVars.length) {
    const b = el('div');
    for (const x of a.temps) b.append(olRow({ chip: x.name.startsWith('##') ? '##' : '#', chipColor: '--c-vba', label: x.name, meta: (x.defined ? '' : 'не создана · ') + x.count + '×', cls: x.defined ? '' : 'dim', title: x.defined ? x.name : x.name + ' — в этом файле не создаётся', onClick: goOff(x.offset, x.name.length) }));
    for (const x of a.tableVars) b.append(olRow({ chip: '@', chipColor: '--c-vba', label: x.name, meta: 'стр. ' + lineOf(t, x.offset), onClick: goOff(x.offset, x.name.length) }));
    frag.append(rpSection('sql-tmp', 'Временные таблицы и переменные', a.temps.length + a.tableVars.length, b));
  }
  const tb = el('div');
  for (const x of a.tables.slice(0, 300)) tb.append(olRow({ ic: 'table', label: x.name, meta: x.count > 1 ? x.count + '×' : '', onClick: goOff(x.offset, x.name.length) }));
  if (!a.tables.length) tb.append(rpEmpty('Таблицы не найдены'));
  frag.append(rpSection('sql-tab', 'Используемые таблицы', a.tables.length, tb));
  frag.append(rpSection('sql-stat', 'Статистика', null, el('div', { class: 'stats' },
    el('div', null, 'Пакетов (GO): ', el('b', { text: a.batches.length })),
    el('div', null, 'Строк: ', el('b', { text: t.model.getLineCount() }))), { open: false }));
}

/* ---------- VBA ---------- */
function renderVbaOutline(t, a, frag) {
  frag.append(el('div', { class: 'rp-module' }, el('span', { class: 'ol-ic', html: icon('code') }), el('b', { text: a.moduleName || stemOf(t.name) }),
    el('span', { class: 'rp-module-meta', text: (a.hasOptionExplicit ? 'Option Explicit ✓' : 'без Option Explicit') })));
  const procs = el('div');
  for (const p of a.procs) {
    const k = p.kind.toLowerCase();
    const chip = k.startsWith('function') ? 'Fn' : k.startsWith('property') ? 'Pr' : 'Sub';
    const color = chip === 'Fn' ? '--c-js' : chip === 'Pr' ? '--c-css' : '--c-vba';
    procs.append(olRow({ chip, chipColor: color, label: p.name, meta: (/private/i.test(p.scope) ? 'private · ' : '') + 'стр. ' + (p.line + 1), title: `${p.scope ? p.scope + ' ' : ''}${p.kind} ${p.name}`, onClick: goLine(p.line + 1), line: p.line + 1 }));
  }
  if (!a.procs.length) procs.append(rpEmpty('Процедур пока нет — вставьте шаблон кнопкой «Сниппеты»'));
  frag.append(rpSection('vba-procs', 'Процедуры и функции', a.procs.length, procs));
  if (a.types.length) {
    const b = el('div');
    for (const x of a.types) b.append(olRow({ chip: x.kind, chipColor: '--c-json', label: x.name, meta: 'стр. ' + (x.line + 1), onClick: goLine(x.line + 1) }));
    frag.append(rpSection('vba-types', 'Type / Enum', a.types.length, b));
  }
}

/* ---------- Markdown ---------- */
function renderMdOutline(t, a, frag) {
  const toc = el('div', { class: 'toc' });
  const min = Math.min(...a.headings.map(h => h.level), 6);
  for (const h of a.headings) {
    const r = olRow({ label: h.text, meta: 'H' + h.level, onClick: () => { revealLine(h.line); if (t.viewMode !== 'editor') scrollPreviewToLine(h.line); }, line: h.line, cls: 'toc-l' + (h.level - min + 1) });
    r.style.paddingLeft = (10 + (h.level - min) * 14) + 'px';
    toc.append(r);
  }
  if (!a.headings.length) toc.append(rpEmpty('Заголовков нет. Добавьте их кнопками H1–H3.'));
  frag.append(rpSection('md-toc', 'Оглавление', a.headings.length, toc));
  frag.append(renderStats(t));
}

/* ---------- JSON ---------- */
function renderJsonOutline(t, a, frag) {
  if (a.empty) { frag.append(rpEmpty('Документ пуст', true)); return; }
  if (a.error) {
    const p = t.model.getPositionAt(a.error.offset);
    frag.append(el('div', { class: 'json-err' },
      el('div', { class: 'json-err-title', html: icon('error') + '<span>JSON содержит ошибку</span>' }),
      el('div', { class: 'json-err-msg', text: a.error.message }),
      el('div', { class: 'json-err-pos', text: `Строка ${p.lineNumber}, столбец ${p.column}` }),
      el('div', { class: 'json-err-actions' },
        el('button', { class: 'btn btn-sm', type: 'button', text: 'Перейти', onclick: goOff(a.error.offset, a.error.length) }),
        el('button', { class: 'btn btn-sm btn-primary', type: 'button', html: icon('zap') + '<span>Исправить</span>', onclick: () => runCmd('jsonFix') }))));
    return;
  }
  const path = el('div', { class: 'jpath' }, el('span', { class: 'jpath-label', text: 'Путь:' }), el('code', { id: 'jsonPathText', text: '$' }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Копировать путь', html: icon('copy'), onclick: () => runCmd('jsonCopyPath') }));
  frag.append(path);
  const tools = el('div', { class: 'jt-tools' },
    el('button', { class: 'btn btn-xs', type: 'button', html: icon('table') + '<span>Таблица</span>', onclick: () => runCmd('jsonTable') }),
    el('button', { class: 'btn btn-xs', type: 'button', html: icon('expand') + '<span>Раскрыть</span>', onclick: () => { jtExpandAll = true; renderRightPanel(); jtExpandAll = false; } }),
    el('button', { class: 'btn btn-xs', type: 'button', html: icon('collapse') + '<span>Свернуть</span>', onclick: () => { jtOpen.clear(); renderRightPanel(); } }));
  const tree = el('div', { class: 'jt' });
  const text = t.model.getValue();
  jtRender(tree, a.ast, null, '$', 0, text);
  frag.append(rpSection('json-tree', 'Дерево', null, el('div', null, tools, tree)));
  updateJsonPath();
}
const jtOpen = new Set(['$']);
let jtExpandAll = false;
function jtSummary(nd) {
  if (nd.type === 'object') return `{ ${nd.children.length} }`;
  if (nd.type === 'array') return `[ ${nd.items.length} ]`;
  return '';
}
function jtRender(host, nd, key, path, depth, text) {
  const isC = nd.type === 'object' || nd.type === 'array';
  const open = isC && (jtOpen.has(path) || jtExpandAll || depth === 0);
  if (jtExpandAll && isC && depth < 6) jtOpen.add(path);
  const row = el('div', { class: 'jt-row', style: { paddingLeft: (6 + depth * 14) + 'px' } });
  const chev = el('span', { class: 'jt-chev' + (open ? ' open' : ''), html: isC ? icon('chevron-right') : '' });
  row.append(chev);
  if (key != null) row.append(el('span', { class: typeof key === 'number' ? 'jt-idx' : 'jt-key', text: typeof key === 'number' ? key : key }), el('span', { class: 'jt-colon', text: ':' }));
  if (isC) row.append(el('span', { class: 'jt-type', text: nd.type === 'object' ? 'объект' : 'массив' }), el('span', { class: 'jt-count', text: jtSummary(nd) }));
  else {
    const raw = nd.type === 'string' ? nd.raw : nd.raw;
    row.append(el('span', { class: 'jt-val jt-' + nd.type, text: raw.length > 120 ? raw.slice(0, 120) + '…' : raw }));
  }
  row.addEventListener('click', e => {
    if (isC && e.target.closest('.jt-chev')) { if (jtOpen.has(path)) jtOpen.delete(path); else jtOpen.add(path); renderRightPanel(); return; }
    revealOffset(nd.start, 0);
  });
  row.addEventListener('dblclick', () => { if (isC) { if (jtOpen.has(path)) jtOpen.delete(path); else jtOpen.add(path); renderRightPanel(); } });
  host.append(row);
  if (!open) return;
  const kids = nd.type === 'object' ? nd.children.map(c => [c.key, c.node]) : nd.items.map((x, i) => [i, x]);
  const LIM = 200;
  for (const [k, ch] of kids.slice(0, LIM)) jtRender(host, ch, k, path + (typeof k === 'number' ? `[${k}]` : '.' + k), depth + 1, text);
  if (kids.length > LIM) host.append(el('div', { class: 'jt-more', style: { paddingLeft: (20 + depth * 14) + 'px' }, text: `… и ещё ${kids.length - LIM}` }));
}
function updateJsonPath() {
  const t = state.active, p = $('#jsonPathText');
  if (!t || t.type !== 'json' || !p || !t.analysis || !t.analysis.ast || editor.getModel() !== t.model) return;
  const off = t.model.getOffsetAt(editor.getPosition());
  const r = jsonPathAt(t.analysis.ast, off);
  p.textContent = jsonPathString(r.segs);
}

/* ---------- HTML / CSS / JS ---------- */
function renderHtmlOutline(t, a, frag) {
  frag.append(el('div', { class: 'rp-module' }, el('span', { class: 'ol-ic', html: icon('globe') }), el('b', { text: a.title || '(нет <title>)' }), el('span', { class: 'rp-module-meta', text: a.lang ? 'lang=' + a.lang : '' })));
  const hb = el('div', { class: 'toc' });
  for (const h of a.headings) { const r = olRow({ chip: 'H' + h.level, chipColor: '--c-html', label: h.text, onClick: goOff(h.offset), line: lineOf(t, h.offset) }); r.style.paddingLeft = (10 + (h.level - 1) * 12) + 'px'; hb.append(r); }
  if (!a.headings.length) hb.append(rpEmpty('Заголовков h1–h6 нет'));
  frag.append(rpSection('html-h', 'Заголовки', a.headings.length, hb));
  if (a.landmarks.length) {
    const b = el('div');
    for (const x of a.landmarks) b.append(olRow({ chip: x.name, chipColor: '--c-css', label: x.label, meta: 'стр. ' + lineOf(t, x.offset), onClick: goOff(x.offset), line: lineOf(t, x.offset) }));
    frag.append(rpSection('html-l', 'Разделы страницы', a.landmarks.length, b));
  }
  if (a.resources.length) {
    const b = el('div');
    const KIND = { css: 'CSS', js: 'JS', img: 'IMG', media: 'IMG', page: 'HTML' };
    const COL = { css: '--c-css', js: '--c-js', page: '--c-html' };
    for (const r of a.resources) {
      const row = olRow({ chip: KIND[r.kind] || r.kind, chipColor: COL[r.kind] || '--c-json', label: r.url, cls: r.missing ? 'bad' : '', title: r.missing ? `${r.url} — файл не найден в проекте` : r.url, meta: r.missing ? 'нет файла' : '', onClick: goOff(r.offset, r.length) });
      if (r.path && !r.missing && r.kind !== 'img' && r.kind !== 'media') row.addEventListener('dblclick', () => openFileByPath(r.path));
      b.append(row);
    }
    frag.append(rpSection('html-r', 'Подключённые файлы', a.resources.length, b));
  }
  if (a.ids.length) {
    const b = el('div');
    for (const x of a.ids.slice(0, 200)) b.append(olRow({ chip: '#', chipColor: '--c-vba', label: x.id, onClick: goOff(x.offset) }));
    frag.append(rpSection('html-id', 'Элементы с id', a.ids.length, b, { open: false }));
  }
}
function renderCssOutline(t, a, frag) {
  const rules = el('div');
  for (const r of a.rules.slice(0, 500)) { const row = olRow({ chip: r.at ? '@' : null, chipColor: '--c-css', label: r.text, onClick: goOff(r.offset), line: lineOf(t, r.offset) }); row.style.paddingLeft = (10 + r.depth * 12) + 'px'; rules.append(row); }
  if (!a.rules.length) rules.append(rpEmpty('Правил пока нет'));
  frag.append(rpSection('css-rules', 'Правила', a.rules.length, rules));
  if (a.vars.length) {
    const b = el('div');
    for (const v of a.vars) b.append(olRow({ chip: '--', chipColor: '--c-css', label: v.name, onClick: goOff(v.offset, v.name.length) }));
    frag.append(rpSection('css-vars', 'CSS-переменные', a.vars.length, b));
  }
  if (a.resources.length) {
    const b = el('div');
    for (const r of a.resources) b.append(olRow({ ic: r.kind === 'css' ? 'file-code' : 'image', label: r.url, cls: r.missing ? 'bad' : '', meta: r.missing ? 'нет файла' : '', onClick: goOff(r.offset, r.length) }));
    frag.append(rpSection('css-res', 'Файлы (url, @import)', a.resources.length, b));
  }
}
function renderJsOutline(t, a, frag) {
  const b = el('div');
  const CH = { function: ['ƒ', '--c-js'], class: ['C', '--c-css'], arrow: ['ƒ', '--c-js'], event: ['on', '--c-html'] };
  for (const x of a.items) { const [chip, col] = CH[x.kind] || ['•', '--c-txt']; b.append(olRow({ chip, chipColor: col, label: x.kind === 'event' ? '«' + x.name + '»' : x.name, meta: 'стр. ' + lineOf(t, x.offset), onClick: goOff(x.offset), line: lineOf(t, x.offset) })); }
  if (!a.items.length) b.append(rpEmpty('Функций и классов не найдено'));
  frag.append(rpSection('js-out', 'Функции, классы, события', a.items.length, b));
}

/** Подсветить в структуре элемент, внутри которого стоит курсор */
function updateOutlineCurrent() {
  const t = state.active;
  if (!t || !editor || editor.getModel() !== t.model || settings.rightTab !== 'outline') return;
  const ln = editor.getPosition() ? editor.getPosition().lineNumber : 1;
  let best = null, bestLn = -1;
  for (const r of $$('#rpBody .ol-row[data-line]')) {
    r.classList.remove('current');
    const l = +r.dataset.line;
    if (l <= ln && l > bestLn) { best = r; bestLn = l; }
  }
  if (best) best.classList.add('current');
  if (t.type === 'json') updateJsonPath();
}
const updateOutlineCurrentSoon = debounce(updateOutlineCurrent, 120);

/* ---------- Проверка ---------- */
function showCheckResult() {
  const t = state.active;
  analyzeActive();
  const list = t.problems || [];
  if (!list.length) { toast('Проверка пройдена — проблем не найдено', 'ok', 2000); return; }
  const ne = list.filter(p => p.severity === 'error').length;
  toast(`Найдено: ошибок — ${ne}, предупреждений — ${list.length - ne}. Список — в панели справа.`, ne ? 'error' : 'warn', 3500);
  settings.rightPanel = true; saveSettings(); applyLayout(); showRightTab('outline');
  const p = list[0];
  revealLine(p.line, true);
}

/* ---------- JSON как таблица ---------- */
function openJsonTable(node, text) {
  const { cols, rows, total } = jsonTableData(node, text);
  const fmt = v => v == null ? '' : typeof v === 'string' ? v : String(v);
  const table = el('table', { class: 'data-table' });
  table.append(el('thead', null, el('tr', null, el('th', { text: '#' }), ...cols.map(c => el('th', { text: c })))));
  const tb = el('tbody');
  rows.slice(0, 1000).forEach((r, i) => tb.append(el('tr', null, el('td', { class: 'rn', text: i + 1 }), ...cols.map(c => { const v = r[c]; return el('td', { class: typeof v === 'number' || (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) && !(c in r && typeof v === 'string' && v.startsWith('"'))) ? 'num' : '', text: fmt(v) }); }))));
  table.append(tb);
  const tsv = () => [cols.join('\t'), ...rows.map(r => cols.map(c => fmt(r[c]).replace(/[\t\r\n]+/g, ' ')).join('\t'))].join('\r\n');
  const csv = () => '﻿' + [cols, ...rows.map(r => cols.map(c => fmt(r[c])))].map(row => row.map(v => /[;"\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(';')).join('\r\n');
  openModal({
    title: `Таблица: ${total} ${plural(total, 'строка', 'строки', 'строк')} × ${cols.length} ${plural(cols.length, 'столбец', 'столбца', 'столбцов')}`, width: 'min(1100px, 94vw)',
    body: el('div', null, el('div', { class: 'table-wrap' }, table), rows.length < total || rows.length > 1000 ? el('div', { class: 'field-hint', text: `Показаны первые ${Math.min(1000, rows.length)} строк. В буфер и CSV попадут ${rows.length}.` }) : null),
    buttons: [
      { label: 'Копировать для Excel', icon: 'copy', onClick: async () => { await copyText(tsv()); toast('Скопировано — вставьте в Excel (Ctrl+V)', 'ok'); return false; } },
      { label: 'Скачать CSV', icon: 'download', onClick: () => { downloadBlob(stemOf(state.active ? state.active.name : 'data') + '.csv', new Blob([csv()], { type: 'text/csv' })); return false; } },
      { spacer: true },
      { label: 'Закрыть', primary: true, value: null },
    ]
  });
}

/* ---------- Вставка таблицы Markdown ---------- */
function openTablePicker() {
  const R = 8, C = 8;
  let rows = 3, cols = 3;
  const label = el('div', { class: 'tp-label' });
  const grid = el('div', { class: 'tp-grid', style: { gridTemplateColumns: `repeat(${C}, 22px)` } });
  const cells = [];
  const paint = () => { cells.forEach(c => c.classList.toggle('on', +c.dataset.r <= rows && +c.dataset.c <= cols)); label.textContent = `${rows} × ${cols} — строк × столбцов`; };
  let closeFn;
  for (let r = 1; r <= R; r++) for (let c = 1; c <= C; c++) {
    const cell = el('div', { class: 'tp-cell', dataset: { r, c } });
    cell.addEventListener('mouseenter', () => { rows = r; cols = c; paint(); });
    cell.addEventListener('click', () => closeFn && closeFn(true));
    cells.push(cell); grid.append(cell);
  }
  paint();
  openModal({
    title: 'Вставить таблицу', width: 300, body: el('div', { class: 'tp' }, grid, label),
    onOpen: ({ close }) => { closeFn = close; },
    buttons: [{ label: 'Отмена', value: null }, { label: 'Вставить', primary: true, value: true }]
  }).then(ok => {
    if (!ok) return;
    if (mdLiveOn()) { mdLiveSnippet(mdMakeTable(rows, cols).replace('Столбец 1', '${1:Столбец 1}'), true); return; }
    const nl = eolStr();
    const pos = editor.getPosition();
    const pre = pos.column > 1 ? nl + nl : '';
    editor.pushUndoStop();
    editor.executeEdits('md-table', [{ range: editor.getSelection(), text: pre + mdMakeTable(rows, cols).replace(/\n/g, nl) + nl }]);
    editor.pushUndoStop();
    editor.focus();
  });
}
