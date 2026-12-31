/* ============================================================
   CSV и TSV таблицей: поиск, сортировка, итоги, перевод в JSON,
   SQL и Markdown. Разбор — lang/table.js.
   ============================================================ */
function tableOpen() {
  const t = state.active, { text } = textPicked(), all = tableParse(text);
  if (!all.length) { toast('В файле нет строк', 'info', 1800); return; }
  const width = all.reduce((a, r) => Math.max(a, r.cells.length), 0);
  if (width < 2) { toast('Не похоже на таблицу: не найден разделитель столбцов (; , табуляция или |)', 'info', 3500); return; }
  let cols = tableHead(all[0].cells, width), body = all.slice(1), sort = null, q = '', closeFn, num;
  const wrap = el('div', { class: 'table-wrap' }), info = el('div', { class: 'field-hint' });
  const pick = () => {
    const w = q.toLowerCase().split(/\s+/).filter(Boolean); let r = w.length ? body.filter(x => { const s = x.cells.join('\t').toLowerCase(); return w.every(y => s.includes(y)); }) : body.slice();
    if (sort) { const { i, d } = sort, v = x => x.cells[i] || ''; r.sort(num[i] ? (a, b) => d * ((tableNum(v(a)) || 0) - (tableNum(v(b)) || 0)) : (a, b) => d * v(a).localeCompare(v(b), 'ru', { numeric: true })); }
    return r;
  };
  const draw = () => {
    const rows = pick(), tb = el('tbody'); wrap.innerHTML = '';
    wrap.append(el('table', { class: 'data-table' }, el('thead', null, el('tr', null, el('th', { text: '#' }), ...cols.map((c, i) => el('th', { 'aria-sort': sort && sort.i === i ? (sort.d > 0 ? 'ascending' : 'descending') : null }, el('button', { class: 'th-btn', type: 'button', title: 'Сортировать', text: c + (sort && sort.i === i ? (sort.d > 0 ? ' ↑' : ' ↓') : ''), onclick: () => { sort = sort && sort.i === i ? (sort.d > 0 ? { i, d: -1 } : null) : { i, d: 1 }; draw(); } }))))), tb));
    for (const r of rows.slice(0, 1000)) tb.append(el('tr', { title: 'Двойной щелчок — к строке в файле', ondblclick: () => { closeFn(); if (text === t.model.getValue()) revealLine(r.line); } }, el('td', { class: 'rn', text: r.line }), ...cols.map((_, i) => el('td', { class: num[i] ? 'num' : '', text: r.cells[i] || '' }))));
    const sums = cols.map((c, i) => num[i] ? `${c}: ${rows.reduce((a, r) => a + (tableNum(r.cells[i] || '') || 0), 0).toLocaleString('ru-RU', { maximumFractionDigits: 2 })}` : '').filter(Boolean).slice(0, 6);
    info.textContent = `Строк: ${rows.length}${rows.length !== body.length ? ' из ' + body.length : ''}${rows.length > 1000 ? ', показаны первые 1000' : ''}${sums.length ? ' · Сумма — ' + sums.join('; ') : ''}`;
  };
  const prep = () => { num = tableNumCols(cols, body.map(r => r.cells)); sort = null; draw(); };
  const find = el('input', { class: 'cp-input', type: 'search', placeholder: 'Найти в таблице', spellcheck: 'false' }); find.addEventListener('input', debounce(() => { q = find.value; draw(); }, 150));
  const head = el('input', { type: 'checkbox', checked: true }); head.addEventListener('change', () => { cols = tableHead(head.checked ? all[0].cells : [], width); body = head.checked ? all.slice(1) : all; prep(); });
  prep();
  const data = () => pick().map(r => r.cells), stem = stemOf(t.name);
  const to = (type, name, s) => { closeFn(); const x = newUntitled(type, s); x.name = name; renderTabs(); updateTitle(); };
  openModal({
    title: t.name, width: 'min(1100px, 94vw)', autofocus: false, onOpen: ({ close }) => { closeFn = () => close(null); },
    body: el('div', { class: 'tv' }, el('div', { class: 'tv-bar' }, find, el('label', { class: 'check' }, head, el('span', { text: 'Первая строка — заголовки' }))), wrap, info),
    buttons: [
      { label: 'Копировать для Excel', icon: 'copy', onClick: async () => { await copyText([cols, ...data()].map(r => cols.map((_, i) => String(r[i] || '').replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\r\n')); toast('Скопировано — вставьте в Excel', 'ok'); return false; } },
      { label: 'В SQL', onClick: () => { to('sql', stem + '.sql', tableToSql(cols, data())); return false; } }, { label: 'В JSON', onClick: () => { to('json', stem + '.json', tableToJson(cols, data())); return false; } }, { label: 'В Markdown', onClick: () => { to('md', stem + '.md', tableToMd(cols, data())); return false; } },
      { spacer: true }, { label: 'Закрыть', primary: true, value: null }],
  });
}
cmd('tableView', 'CSV: показать таблицей…', () => tableOpen(), { needsTab: true });
