/* ============================================================
   Сравнение файлов (Monaco Diff): с сохранённой версией,
   с другим файлом, с буфером обмена; режим «предложение»
   для правок ИИ с кнопками «Принять» / «Отклонить»
   ============================================================ */
let diffEditor = null;
const diff = { temp: [], opts: null, changes: [], idx: -1 };

function diffSideModel(s, langFrom) {
  if (s.kind === 'tab') return s.tab.model;
  let text = s.text;
  if (s.kind === 'bytes') text = decodeBytes(s.bytes, detectEncoding(s.bytes, extOf((s.tab && s.tab.name) || s.name || '')));
  const lang = (s.tab && s.tab.lang) || (langFrom && langFrom.lang) || (s.name ? monacoLangFor(s.name) : 'plaintext');
  const m = monaco.editor.createModel(text, lang);
  diff.temp.push(m);
  return m;
}
function openDiff(a, b, opts = {}) {
  closeDiff(true);
  const view = $('#diffView');
  if (!diffEditor) {
    diffEditor = monaco.editor.createDiffEditor($('#diffHost'), {
      automaticLayout: true, renderSideBySide: true, useInlineViewWhenSpaceIsLimited: false, originalEditable: false,
      fontSize: settings.fontSize, fontFamily: settings.fontFamily, minimap: { enabled: false }, renderOverviewRuler: true,
      ignoreTrimWhitespace: false, scrollBeyondLastLine: false, wordWrap: settings.wordWrap ? 'on' : 'off',
    });
    diffEditor.onDidUpdateDiff(() => updateDiffCount());
  }
  diffEditor.updateOptions({ fontSize: settings.fontSize, wordWrap: settings.wordWrap ? 'on' : 'off' });
  const ref = (a.tab || b.tab);
  const original = diffSideModel(a, ref), modified = diffSideModel(b, ref);
  diffEditor.setModel({ original, modified });
  diffEditor.getModifiedEditor().updateOptions({ readOnly: !!opts.readOnly });
  diff.opts = opts; diff.idx = -1;
  const bar = $('#diffBar');
  bar.innerHTML = '';
  bar.className = 'diff-bar' + (opts.proposal ? ' proposal' : '');
  if (opts.proposal) bar.append(el('span', { class: 'notice-ic', html: icon('sparkles') }));
  bar.append(el('span', { class: 'diff-side', text: a.title || 'Было', title: a.title || '' }), el('span', { class: 'diff-arrow', text: '→' }),
    el('span', { class: 'diff-side', text: b.title || 'Стало', title: b.title || '' }), el('span', { class: 'diff-count', id: 'diffCount' }));
  if (opts.note) bar.append(el('span', { class: 'diff-note', text: opts.note }));
  bar.append(el('span', { class: 'flex1' }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Предыдущее отличие (Shift+F7)', html: icon('arrow-up'), onclick: () => diffNav(-1) }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Следующее отличие (F7)', html: icon('arrow-down'), onclick: () => diffNav(1) }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Рядом / в одной колонке', html: icon('columns'), onclick: () => { diff.inline = !diff.inline; diffEditor.updateOptions({ renderSideBySide: !diff.inline }); } }));
  if (opts.proposal) {
    bar.append(
      el('button', { class: 'btn btn-sm', type: 'button', html: icon('x') + '<span>Отклонить</span>', onclick: () => { closeDiff(); toast('Предложение отклонено', 'info', 1400); } }),
      el('button', { class: 'btn btn-sm btn-primary', type: 'button', html: icon('check') + '<span>Принять</span>', onclick: () => { const text = modified.getValue(); const cb = opts.onAccept; closeDiff(); if (cb) cb(text); } }));
  } else bar.append(el('button', { class: 'btn btn-sm', type: 'button', html: icon('x') + '<span>Закрыть</span>', title: 'Закрыть сравнение (Esc)', onclick: () => closeDiff() }));
  view.hidden = false;
  $('#work').classList.add('diffing');
  diffEditor.layout();
  setTimeout(() => { diffEditor.getModifiedEditor().focus(); }, 30);
}
function updateDiffCount() {
  if (!diffEditor) return;
  const ch = diffEditor.getLineChanges() || [];
  diff.changes = ch;
  const c = $('#diffCount');
  if (!c) return;
  c.textContent = ch.length ? `${ch.length} ${plural(ch.length, 'отличие', 'отличия', 'отличий')}` : 'Файлы совпадают';
  c.className = 'diff-count ' + (ch.length ? 'has' : 'same');
  if (diff.idx === -1 && ch.length) { diff.idx = 0; revealDiff(); }
}
function revealDiff() {
  const ch = diff.changes[diff.idx];
  if (!ch) return;
  const ed = diffEditor.getModifiedEditor();
  const ln = Math.max(1, ch.modifiedStartLineNumber || ch.modifiedEndLineNumber || 1);
  ed.revealLineInCenter(ln);
  ed.setPosition({ lineNumber: ln, column: 1 });
}
function diffNav(d) {
  if (!diff.changes.length) return;
  diff.idx = (diff.idx + d + diff.changes.length) % diff.changes.length;
  revealDiff();
}
function closeDiff(silent) {
  const view = $('#diffView');
  if (!view || view.hidden) return;
  view.hidden = true;
  $('#work').classList.remove('diffing');
  if (diffEditor) diffEditor.setModel(null);
  for (const m of diff.temp) m.dispose();
  diff.temp = []; diff.opts = null; diff.changes = [];
  if (!silent && editor && editor.getModel()) editor.focus();
}
/** Вкладку закрывают, а она открыта в сравнении */
function diffOnClose(tab) { const m = isDiffOpen() && diffEditor && diffEditor.getModel(); if (m && (m.original === tab.model || m.modified === tab.model)) closeDiff(true); }
function isDiffOpen() { const v = $('#diffView'); return v && !v.hidden; }

function compareWithSaved() {
  const t = state.active;
  if (!t) return;
  if (t.untitled) { toast('Файл ещё не сохранён — сравнивать не с чем', 'info'); return; }
  openDiff({ kind: 'text', text: t.savedText, tab: t, title: t.name + ' — сохранённый' }, { kind: 'tab', tab: t, title: t.name + ' — текущий' });
}
async function openCompareDialog(other) {
  const t = state.active;
  if (!t) return;
  if (other && other !== t) { openDiff({ kind: 'tab', tab: other, title: other.path || other.name }, { kind: 'tab', tab: t, title: t.path || t.name }); return; }
  const items = [];
  for (const o of state.tabs) if (o !== t) items.push({ label: o.path || o.name, badge: TYPES[o.type].badge, badgeColor: TYPES[o.type].color, run: () => openDiff({ kind: 'tab', tab: o, title: o.path || o.name }, { kind: 'tab', tab: t, title: t.path || t.name }) });
  const box = el('div', { class: 'recent-list' });
  let closeFn;
  const add = (label, sub, fn, ic) => {
    const r = el('div', { class: 'recent-row' }, el('span', { class: 'ol-ic', html: icon(ic || 'file') }), el('span', { class: 'recent-name', text: label }), sub ? el('span', { class: 'recent-meta', text: sub }) : null);
    r.addEventListener('click', () => { closeFn(); fn(); });
    box.append(r);
  };
  for (const it of items) add(it.label, 'открыт', it.run, 'file-code');
  if (!t.untitled) add('Сохранённая версия этого файла', '', () => compareWithSaved(), 'save');
  add('Текст из буфера обмена', '', async () => {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { toast('Браузер не дал прочитать буфер обмена', 'warn'); return; }
    openDiff({ kind: 'text', text, tab: t, title: 'Буфер обмена' }, { kind: 'tab', tab: t, title: t.name });
  }, 'copy');
  add('Файл с компьютера…', '', async () => {
    const [f] = await pickFiles({ multiple: false });
    if (!f) return;
    openDiff({ kind: 'bytes', bytes: new Uint8Array(await f.arrayBuffer()), name: f.name, tab: null, title: f.name }, { kind: 'tab', tab: t, title: t.name });
  }, 'folder-open');
  openModal({
    title: `Сравнить «${t.name}» с…`, width: 480, body: box,
    onOpen: ({ close }) => { closeFn = () => close(null); },
    buttons: [{ label: 'Отмена', value: null }]
  });
}
