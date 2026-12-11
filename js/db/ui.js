/* ============================================================
   Схема БД в интерфейсе: окно загрузки, подсказки, описания
   при наведении, раздел «База данных» в панели структуры
   ============================================================ */

/* ---------- Окно «Схема базы данных» ---------- */
async function dbDialog() {
  let closeFn = null;
  const listBox = el('div', { class: 'db-list' });
  const renderList = () => {
    listBox.innerHTML = '';
    if (!dbHasAny()) { listBox.append(el('div', { class: 'rp-empty', text: 'Схема ещё не загружена — выполните запрос и вставьте результат ниже.' })); return; }
    for (const m of dbState.dbs.values()) {
      const s = m.stats;
      const radio = el('input', { type: 'radio', name: 'dbact', checked: m.name === dbState.active || null, title: 'Основная база: имена без указания базы ищутся в ней' });
      radio.addEventListener('change', () => { dbSetActive(m.name); dbChanged(); });
      const del = el('button', { class: 'icon-btn', type: 'button', title: 'Убрать схему', html: icon('trash') });
      del.addEventListener('click', async () => { if (!(await confirmDialog('Убрать схему', m.src === 'project' ? `Удалить схему «${m.name}» и заметки к ней из проекта (${DB_DIR}/)? Саму базу это не затрагивает.` : `Убрать схему базы «${m.name}» из CodePad? Саму базу это не затрагивает.`, { okLabel: 'Убрать', danger: true }))) return; await dbRemove(m.name); renderList(); dbChanged(); });
      const toProj = m.src !== 'project' && state.project ? el('button', { class: 'btn btn-xs', type: 'button', title: `Сохранить схему в проект «${state.project.name}» (${dbProjPath(m.name)}) вместе с заметками`, html: icon('folder') + '<span>В проект</span>' }) : null;
      if (toProj) toProj.addEventListener('click', async e => { e.preventDefault(); try { await dbCopyToProject(m); renderList(); dbChanged(); toast('Схема сохранена в проект: ' + dbProjPath(m.name), 'ok', 2500); } catch (err) { toast(err.message, 'error'); } });
      const where = m.src === 'project' ? `в проекте: ${dbProjPath(m.name)}` : 'в браузере';
      const notes = Object.keys(m.notes || {}).length;
      listBox.append(el('label', { class: 'db-row' }, radio, el('span', { class: 'ol-ic', html: icon('database') }),
        el('div', { class: 'db-main' }, el('b', { text: m.name }), el('span', { text: `таблиц ${fmtNum(s.tables)}, представлений ${fmtNum(s.views)}, столбцов ${fmtNum(s.cols)}, процедур ${fmtNum(s.procs)}, функций ${fmtNum(s.funcs)} · загружено ${fmtDate(m.loaded)} · ${where}${notes ? ' · заметок ' + notes : ''}` })),
        toProj, del));
    }
  };
  renderList();
  const status = el('div', { class: 'db-status' });
  const toProject = el('input', { type: 'checkbox', checked: !!state.project || null, disabled: !state.project || null });
  const projRow = el('label', { class: 'check', style: { marginTop: '8px' } }, toProject, el('span', { text: state.project ? `Сохранить в проект «${state.project.name}» — ${DB_DIR}/ (схема и заметки хранятся вместе с проектом)` : 'Сохранить в проект — сначала откройте проект; без него схема хранится в браузере' }));
  const zone = el('div', { class: 'db-zone', tabindex: '0', html: icon('upload') + '<div><b>Щёлкните здесь и нажмите Ctrl+V</b><span>или перетащите файл CSV / TXT / JSON с результатом</span></div>' });
  const accept = async (text, from) => {
    status.className = 'db-status'; status.textContent = 'Обрабатываю ' + from + '…';
    await sleep(20);
    try {
      const built = dbBuild(dbParseText(text));
      const names = [];
      for (const m of built.values()) { await dbSaveModel(m, { project: toProject.checked }); names.push(m.name); }
      renderList(); dbChanged();
      const m = dbState.dbs.get(names[0]);
      status.className = 'db-status ok';
      status.textContent = `✓ Загружено: ${names.join(', ')} — таблиц ${fmtNum(m.stats.tables)}, столбцов ${fmtNum(m.stats.cols)}, процедур ${fmtNum(m.stats.procs)}${m.src === 'project' ? ' · сохранено в ' + dbProjPath(m.name) : ''}. Подсказки уже работают.`;
    } catch (e) { status.className = 'db-status err'; status.textContent = e.message; }
  };
  zone.addEventListener('paste', e => { e.preventDefault(); const t = e.clipboardData.getData('text/plain'); accept(t, `вставленный текст (${fmtSize(t.length)})`); });
  zone.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', async e => { e.preventDefault(); e.stopPropagation(); zone.classList.remove('over'); $('#dropOverlay').hidden = true; const f = e.dataTransfer.files[0]; if (f) accept(bytesToText(new Uint8Array(await f.arrayBuffer()), f.name), f.name); });
  const pick = el('button', { class: 'btn btn-sm', type: 'button', html: icon('folder-open') + '<span>Выбрать файл…</span>', onclick: async () => { const [f] = await pickFiles({ multiple: false, accept: '.csv,.tsv,.txt,.json' }); if (f) accept(bytesToText(new Uint8Array(await f.arrayBuffer()), f.name), f.name); } });
  const body = el('div', { class: 'db-dlg' },
    el('h4', { text: 'Загруженные базы' }), listBox,
    el('h4', { text: 'Загрузить или обновить схему' }),
    el('ol', { class: 'db-steps' },
      el('li', null, el('b', { text: 'Выполните запрос в нужной базе' }), ' — в SSMS или SQL Runner (MyTools) под своей учётной записью Windows. Запрос читает только описание таблиц и столбцов, без данных.',
        el('div', { class: 'db-btns' },
          el('button', { class: 'btn btn-sm btn-primary', type: 'button', html: icon('copy') + '<span>Копировать запрос</span>', onclick: () => copyText(DB_QUERY).then(() => toast('Запрос скопирован — вставьте его в SSMS и выполните (F5)', 'ok', 3000)) }),
          el('button', { class: 'btn btn-sm', type: 'button', html: icon('file-code') + '<span>Открыть во вкладке</span>', onclick: () => { closeFn && closeFn(); newUntitled('sql', DB_QUERY); } }))),
      el('li', null, el('b', { text: 'Скопируйте результат с заголовками' }), ': SSMS — щёлкните по таблице результата, Ctrl+A, затем Ctrl+Shift+C. Excel — выделите таблицу и Ctrl+C. Можно сохранить результат в CSV.'),
      el('li', null, el('b', { text: 'Вставьте сюда' }), ':', zone, projRow, el('div', { class: 'db-btns' }, pick), status)),
    el('div', { class: 'field-hint', text: 'Если подключён ИИ-помощник, он получает список всех таблиц с описаниями и заметками, а столбцы нужных таблиц смотрит сам — данных из таблиц в схеме нет. Отключить: переключатель «схема БД» над полем ввода чата.' }));
  const r = await openModal({ title: 'Схема базы данных', width: 680, body, autofocus: false, onOpen: ({ close }) => { closeFn = close; setTimeout(() => zone.focus(), 60); }, buttons: [{ label: 'Обозреватель схемы', icon: 'network', onClick: () => dbHasAny() ? 'explore' : (toast('Сначала загрузите схему', 'info', 2000), false) }, { spacer: true }, { label: 'Готово', primary: true, value: null }] });
  if (r === 'explore' && dbHasAny()) dbExplorer();
}
const fmtNum = n => (n || 0).toLocaleString('ru-RU');
function dbChanged() {
  if (state.active && state.active.type === 'sql') analyzeActive();
  dbRenderStatus();
  if (typeof aiRenderContext === 'function') aiRenderContext();
}
function dbMenu() {
  const items = [{ label: 'Схема базы данных…', icon: 'database', run: () => dbDialog() },
    { label: 'Обозреватель схемы: граф и ERD', icon: 'network', disabled: !dbHasAny(), run: () => dbExplorer() },
    { label: 'Копировать запрос для выгрузки схемы', icon: 'copy', run: () => copyText(DB_QUERY).then(() => toast('Запрос скопирован', 'ok', 1500)) }];
  if (dbState.dbs.size > 1) { items.push({ sep: true }, { header: 'Основная база' }); for (const m of dbState.dbs.values()) items.push({ label: m.name, checked: m.name === dbState.active, run: () => { dbSetActive(m.name); dbChanged(); } }); }
  return items;
}
function dbRenderStatus() {
  const b = $('#sbDb');
  if (!b) return;
  const show = dbHasAny() && state.active && state.active.type === 'sql';
  b.hidden = !show;
  if (show) { const m = dbActive(); b.innerHTML = icon('database') + `<span>${escHtml(m.name)}</span>`; b.title = `Схема базы ${m.name}: таблиц ${fmtNum(m.stats.tables)}. Нажмите, чтобы обновить или выбрать другую`; }
}

/* ---------- Подсказки ---------- */
const dbSingular = n => n.replace(/(?:ies)$/i, 'y').replace(/(?:ses|xes|ches|shes)$/i, m => m.slice(0, -2)).replace(/s$/i, '');
function dbCompletions(model, pos) {
  if (!dbHasAny()) return null;
  const K = monaco.languages.CompletionItemKind, SNIP = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
  const text = model.getValue(), off = model.getOffsetAt(pos);
  const line = model.getLineContent(pos.lineNumber).slice(0, pos.column - 1);
  const w = model.getWordUntilPosition(pos);
  const range = new monaco.Range(pos.lineNumber, w.startColumn, pos.lineNumber, w.endColumn);
  const many = dbState.dbs.size > 1;
  const colItem = (o, c, sort, prefix) => ({
    label: prefix ? prefix + '.' + c.n : c.n, kind: K.Field, range, sortText: sort + String(c.i).padStart(4, '0'), filterText: c.n,
    detail: `${c.ty}${c.nl ? '' : ' NOT NULL'}${c.pk ? ' · PK' : ''}${c.fk ? ' → ' + c.fk : ''} · ${prefix ? prefix + ' = ' : ''}${o.n}`,
    documentation: c.d || undefined, insertText: (prefix ? dbQuote(prefix) + '.' : '') + dbQuote(c.n),
  });
  const objItem = (o, withSchema, sort) => ({
    label: withSchema ? dbFullName(o) : o.n, filterText: withSchema ? o.n + ' ' + dbFullName(o) : o.n, range, sortText: sort + o.n,
    kind: o.t === 'U' ? K.Struct : o.t === 'V' ? K.Interface : K.Function,
    detail: `${DB_KIND[o.t]}${o.rows != null ? ' · ~' + dbRowsStr(o.rows) + ' строк' : ''}${many ? ' · ' + o.db : ''}`,
    documentation: o.d || undefined, insertText: withSchema ? dbQuote(o.s) + '.' + dbQuote(o.n) : dbQuote(o.n),
  });
  // 1. После точки: псевдоним./таблица. → столбцы; схема. → объекты; база. → схемы
  const q = /((?:(?:\[[^\]]+\]|[\w#@Ѐ-ӿ]+)\s*\.\s*){1,3})\[?[\wЀ-ӿ]*$/.exec(line);
  if (q) {
    const parts = dbSplitName(q[1]);
    let objs = [];
    if (parts.length === 1) {
      objs = dbLookupAlias(text, off, parts[0]);
      if (!objs.length) { const sch = parts[0].toLowerCase(); const act = dbActive(); if (!act.schemas.has(sch)) { const o = dbResolve(parts[0]); if (o && o.colMap) objs = [o]; } }
      if (!objs.length) {
        const sch = parts[0].toLowerCase(), list = [];
        for (const m of dbState.dbs.values()) if (m.schemas.has(sch)) for (const o of m.objects) if (o.s.toLowerCase() === sch) list.push(objItem(o, false, '1'));
        if (list.length) return { items: list, exclusive: false };
        const m = dbByName(parts[0]);
        if (m) return { items: [...new Set(m.objects.map(o => o.s))].map(s => ({ label: s, kind: K.Module, insertText: dbQuote(s), range, detail: 'схема ' + m.name })), exclusive: true };
        return null;
      }
    } else if (parts.length === 2) {
      const o = dbResolve(parts.join('.'));
      if (o && o.colMap) objs = [o];
      else { const m = dbByName(parts[0]); if (m) return { items: m.objects.filter(o => o.s.toLowerCase() === parts[1].toLowerCase()).map(o => objItem(o, false, '1')), exclusive: true }; }
    } else { const o = dbResolve(parts.join('.')); if (o && o.colMap) objs = [o]; }
    if (objs.length) {
      const items = [];
      for (const o of objs) for (const c of o.cols) items.push(colItem(o, c, '0'));
      return { items, exclusive: true };
    }
    return null;
  }
  const items = [];
  // 2. EXEC процедура — с параметрами
  if (/\bEXEC(?:UTE)?\s+(?:@\w+\s*=\s*)?[\w[\]]*$/i.test(line)) {
    for (const m of dbState.dbs.values()) for (const o of m.objects) if (o.t === 'P') {
      const it = objItem(o, true, '0');
      it.sortText = '!' + o.n;
      if (o.cols.length) { it.insertText = dbQuote(o.s) + '.' + dbQuote(o.n) + ' ' + o.cols.map((c, k) => `${c.n} = \${${k + 1}:${c.n}}${c.out ? ' OUTPUT' : ''}`).join(', '); it.insertTextRules = SNIP; it.documentation = 'Параметры: ' + o.cols.map(c => `${c.n} ${c.ty}${c.out ? ' OUTPUT' : ''}`).join(', '); }
      items.push(it);
    }
    return { items, exclusive: false };
  }
  const { m1 } = sqlMask(text);
  const ch = dbChunk(m1, off);
  // 3. JOIN … ON — условия по внешним ключам
  const jm = new RegExp('\\bJOIN\\s+(' + SQL_NAME + ')(?:\\s+(?:AS\\s+)?(' + SQL_ID + '))?\\s+ON\\s+[\\w.\\[\\]]*$', 'i').exec(m1.slice(ch.start, off));
  if (jm) {
    const no = dbResolve(jm[1]);
    const na = jm[2] && !DB_NOT_ALIAS.has(dbUnq(jm[2]).toUpperCase()) ? dbUnq(jm[2]) : dbSplitName(jm[1]).pop();
    if (no) {
      const seen = new Set();
      const add = (cond, why) => { if (seen.has(cond)) return; seen.add(cond); items.push({ label: cond, kind: K.Reference, insertText: cond, range, sortText: '!' + String(seen.size).padStart(3, '0'), detail: why, filterText: cond, preselect: seen.size === 1 }); };
      for (const r of dbRefs(m1, ch.start, ch.start + jm.index)) {
        if (!r.obj || r.obj === no) continue;
        const oa = r.alias || dbSplitName(r.name).pop();
        for (const c of no.cols) if (c.fk && c.fk.split('.').slice(0, 2).join('.').toLowerCase() === r.obj.key) add(`${na}.${dbQuote(c.n)} = ${oa}.${dbQuote(c.fk.split('.')[2])}`, 'внешний ключ ' + no.n + ' → ' + r.obj.n);
        for (const c of r.obj.cols) if (c.fk && c.fk.split('.').slice(0, 2).join('.').toLowerCase() === no.key) add(`${na}.${dbQuote(c.fk.split('.')[2])} = ${oa}.${dbQuote(c.n)}`, 'внешний ключ ' + r.obj.n + ' → ' + no.n);
        const guess = (a, A, b, B) => { const pk = B.cols.find(c => c.pk); if (!pk) return; const want = (dbSingular(B.n) + pk.n).toLowerCase(); const c = A.cols.find(x => x.n.toLowerCase() === want); if (c) add(`${a}.${dbQuote(c.n)} = ${b}.${dbQuote(pk.n)}`, 'по именам столбцов'); };
        guess(na, no, oa, r.obj); guess(oa, r.obj, na, no);
      }
    }
  }
  // 4. Таблицы — особенно после FROM / JOIN / UPDATE / INTO
  const afterFrom = /\b(FROM|JOIN|UPDATE|INTO|APPLY|TABLE|MERGE)\s+[\w[\]]*$/i.test(line);
  const act = dbActive();
  for (const m of dbState.dbs.values()) for (const o of m.objects) {
    if (afterFrom && o.t !== 'U' && o.t !== 'V' && o.t !== 'IF' && o.t !== 'TF') continue;
    if (!afterFrom && o.t === 'P') continue;
    const it = objItem(o, true, afterFrom ? '0' : '5');
    if (m !== act) it.insertText = dbQuote(m.name) + '.' + it.insertText;
    items.push(it);
  }
  // 5. Столбцы таблиц текущего запроса
  if (!afterFrom) {
    const refs = dbRefs(m1, ch.start, ch.end).filter(r => r.obj && r.obj.colMap);
    const multi = refs.length > 1;
    for (const r of refs) { const a = r.alias || dbSplitName(r.name).pop(); for (const c of r.obj.cols) items.push(colItem(r.obj, c, '0', multi ? a : null)); }
  }
  return { items, exclusive: false };
}

/* ---------- Описание при наведении ---------- */
function dbHover(model, pos) {
  if (!dbHasAny()) return null;
  const word = model.getWordAtPosition(pos);
  if (!word) return null;
  const line = model.getLineContent(pos.lineNumber);
  let s = word.startColumn - 1;
  while (s > 0 && /[\wЀ-ӿ.[\]#@]/.test(line[s - 1])) s--;
  let e = word.endColumn - 1;
  if (line[e] === ']') e++;
  const upto = line.slice(s, e);
  const parts = dbSplitName(upto);
  if (!parts.length) return null;
  const range = new monaco.Range(pos.lineNumber, word.startColumn, pos.lineNumber, word.endColumn);
  const text = model.getValue(), off = model.getOffsetAt(pos);
  const objMd = o => {
    const lines = [`**${dbFullName(o)}** — ${DB_KIND[o.t]}${o.rows != null ? ', ~' + dbRowsStr(o.rows) + ' строк' : ''}${dbState.dbs.size > 1 ? ' · база ' + o.db : ''}`];
    if (o.d) lines.push(o.d);
    if (o.note) lines.push('📝 ' + o.note);
    if (o.colMap) lines.push('```\n' + o.cols.slice(0, 30).map(dbColLine).join('\n') + (o.cols.length > 30 ? `\n… ещё ${o.cols.length - 30}` : '') + '\n```');
    else lines.push('Параметры: ' + (o.cols.length ? o.cols.map(c => `\`${c.n} ${c.ty}${c.out ? ' OUTPUT' : ''}\``).join(', ') : 'нет'));
    return { range, contents: lines.map(v => ({ value: v })) };
  };
  const colMd = (o, c) => ({ range, contents: [{ value: `**${c.n}** \`${c.ty}${c.nl ? ' NULL' : ' NOT NULL'}\`${c.pk ? ' · первичный ключ' : ''}${c.idn ? ' · IDENTITY' : ''}` }, { value: `${DB_KIND[o.t]} ${dbFullName(o)}${c.fk ? ' · ссылается на ' + c.fk : ''}` }, ...(c.d ? [{ value: c.d }] : []), ...(c.note ? [{ value: '📝 ' + c.note }] : [])] });
  if (parts.length >= 2) {
    const head = parts.slice(0, -1), last = parts[parts.length - 1].toLowerCase();
    let objs = head.length === 1 ? dbLookupAlias(text, off, head[0]) : [];
    if (!objs.length) { const o = dbResolve(head.join('.')); if (o) objs = [o]; }
    for (const o of objs) { const c = o.colMap && o.colMap.get(last); if (c) return colMd(o, c); }
  }
  const o = dbResolve(parts.join('.'));
  if (o) return objMd(o);
  if (parts.length === 1) { const al = dbLookupAlias(text, off, parts[0]); if (al.length === 1) return objMd(al[0]); }
  return null;
}

/* ---------- Раздел «База данных» в панели структуры ---------- */
let dbPanelQuery = '';
function dbInsertAtCursor(s) {
  if (!state.active || !editor) return;
  editor.pushUndoStop();
  editor.executeEdits('db-insert', editor.getSelections().map(r => ({ range: r, text: s, forceMoveMarkers: true })));
  editor.pushUndoStop(); editor.focus();
}
function dbOutlineSections(t, frag) {
  if (!dbHasAny()) {
    frag.append(rpSection('db-none', 'База данных', null, el('div', { class: 'rp-empty' }, 'Загрузите схему базы — появятся подсказки таблиц и столбцов, проверка имён и помощь ИИ. ',
      el('button', { class: 'link-btn', type: 'button', text: 'Загрузить схему…', onclick: () => dbDialog() })), { open: true }));
    return;
  }
  const m = dbActive();
  const { m1 } = sqlMask(t.model.getValue());
  const refs = dbRefs(m1, 0, m1.length);
  const used = [], seen = new Set();
  for (const r of refs) if (r.obj && !seen.has(r.obj)) { seen.add(r.obj); used.push(r.obj); }
  // таблицы запроса со столбцами
  if (used.length) {
    const box = el('div');
    for (const o of used) box.append(dbTreeNode(o, true));
    frag.append(rpSection('db-used', 'Таблицы в коде', used.length, box));
  }
  // поиск по схеме
  const inp = el('input', { class: 'cp-input db-search', type: 'search', placeholder: `Поиск в ${m.name}: таблица, столбец, описание…`, spellcheck: 'false' });
  inp.value = dbPanelQuery;
  const res = el('div');
  const run = () => {
    dbPanelQuery = inp.value;
    res.innerHTML = '';
    if (!inp.value.trim()) { res.append(el('div', { class: 'rp-empty', text: `${fmtNum(m.stats.tables)} таблиц, ${fmtNum(m.stats.views)} представлений, ${fmtNum(m.stats.procs)} процедур. Начните вводить имя.` })); return; }
    const hits = dbSearch(inp.value, { limit: 60 });
    if (!hits.length) res.append(el('div', { class: 'rp-empty', text: 'Ничего не найдено' }));
    for (const h of hits) res.append(dbTreeNode(h.o, false, h.cols));
  };
  inp.addEventListener('input', debounce(run, 150));
  run();
  frag.append(rpSection('db-search', 'База данных · ' + m.name, null, el('div', null, el('div', { class: 'db-search-row' }, inp,
    el('button', { class: 'icon-btn', type: 'button', title: 'Схема базы данных…', html: icon('settings'), onclick: () => dbDialog() })), res)));
}
function dbTreeNode(o, open, hitCols) {
  const wrap = el('div', { class: 'db-node' });
  const isTab = !!o.colMap;
  const head = olRow({ chip: { U: 'TAB', V: 'VIEW', P: 'PROC' }[o.t] || 'FN', chipColor: { U: '--c-json', V: '--c-css', P: '--c-sql' }[o.t] || '--c-js', label: dbFullName(o), meta: o.rows != null ? '~' + dbRowsStr(o.rows) : '', title: (o.d ? o.d + '\n' : '') + 'Щелчок — раскрыть, двойной — вставить имя' });
  const body = el('div', { class: 'db-cols' });
  const fill = () => {
    body.innerHTML = '';
    if (o.d) body.append(el('div', { class: 'db-desc', text: o.d }));
    for (const c of o.cols) {
      const r = el('div', { class: 'db-col' + (hitCols && hitCols.includes(c.n) ? ' hit' : ''), title: (c.d ? c.d + '\n' : '') + 'Щелчок — вставить в код' },
        el('span', { class: 'db-col-n', text: c.n }),
        el('span', { class: 'db-col-t', text: c.ty + (isTab ? (c.nl ? '' : ' NN') : (c.out ? ' OUT' : '')) }),
        c.pk ? el('span', { class: 'db-tag pk', text: 'PK' }) : null,
        c.fk ? el('span', { class: 'db-tag fk', text: '→ ' + c.fk.split('.').slice(1).join('.'), title: 'Ссылается на ' + c.fk }) : null);
      r.addEventListener('click', () => dbInsertAtCursor(dbQuote(c.n)));
      body.append(r);
    }
    if (!o.cols.length) body.append(el('div', { class: 'rp-empty', text: isTab ? 'Нет столбцов' : 'Без параметров' }));
  };
  let isOpen = !!open;
  const toggle = () => { isOpen = !isOpen; body.hidden = !isOpen; if (isOpen) fill(); };
  head.addEventListener('click', toggle);
  head.addEventListener('dblclick', e => { e.preventDefault(); dbInsertAtCursor(dbQuote(o.s) + '.' + dbQuote(o.n)); });
  body.hidden = !isOpen; if (isOpen) fill();
  wrap.append(head, body);
  return wrap;
}
