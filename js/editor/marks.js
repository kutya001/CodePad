/* ============================================================
   Закладки на строках и цветные пометки слов (как в Notepad++).
   Хранятся как украшения модели — сдвигаются вместе с текстом.
   ============================================================ */
const MARK_COLORS = 5;

/* ---------- Закладки ---------- */
function bmLines(tab) {
  if (!tab || !tab.bmIds) return [];
  const out = new Set();
  for (const id of tab.bmIds) { const r = tab.model.getDecorationRange(id); if (r) out.add(r.startLineNumber); }
  return [...out].sort((a, b) => a - b);
}
function bmSet(tab, lines) {
  const max = tab.model.getLineCount();
  tab.bmIds = tab.model.deltaDecorations(tab.bmIds || [], [...new Set(lines)].filter(l => l >= 1 && l <= max).map(l => ({
    range: new monaco.Range(l, 1, l, 1),
    options: { isWholeLine: true, className: 'bm-line', glyphMarginClassName: 'bm-glyph', stickiness: 1, overviewRuler: { color: '#4f8cff', position: 7 }, glyphMarginHoverMessage: { value: 'Закладка: F2 — следующая, Ctrl+F2 — убрать' } },
  })));
  bmGlyphs();
  saveSessionSoon();
}
/** Поле для значков закладок показываем, только когда они есть, — так чище */
function bmGlyphs() { if (editor && editor.updateOptions) editor.updateOptions({ glyphMargin: !!(state.active && state.active.bmIds && state.active.bmIds.length) }); }
function bmToggle(line) {
  const t = state.active, sel = editor.getSelection(), cur = bmLines(t);
  const lines = line ? [line] : Array.from({ length: sel.endLineNumber - sel.startLineNumber + 1 }, (_, i) => sel.startLineNumber + i);
  const all = lines.every(l => cur.includes(l));
  bmSet(t, all ? cur.filter(l => !lines.includes(l)) : [...cur, ...lines]);
}
function bmGo(dir) {
  const list = bmLines(state.active);
  if (!list.length) { toast('Закладок нет. Поставить: Ctrl+F2 или щелчок слева от номера строки', 'info', 2600); return; }
  const cur = editor.getPosition().lineNumber;
  const n = dir > 0 ? list.find(l => l > cur) || list[0] : list.slice().reverse().find(l => l < cur) || list[list.length - 1];
  revealLine(n);
}
function bmText() { const t = state.active; return bmLines(t).map(l => t.model.getLineContent(l)).join(eolStr()); }
/** Удалить строки: keep=false — с закладками, keep=true — без закладок */
function bmDelete(keep) {
  const t = state.active, m = t.model, marks = new Set(bmLines(t));
  if (!marks.size) { toast('Закладок нет', 'info', 1400); return; }
  const out = [];
  for (let l = 1; l <= m.getLineCount(); l++) if (marks.has(l) === !!keep) out.push(m.getLineContent(l));
  bmSet(t, []);
  replaceAllText(out.join(eolStr()), 'bookmarks');
}
function bmCopy(cut) {
  const n = bmLines(state.active).length;
  if (!n) { toast('Закладок нет', 'info', 1400); return; }
  copyText(bmText()).then(ok => { if (!ok) { toast('Не удалось скопировать', 'error'); return; } if (cut) bmDelete(false); toast(`${cut ? 'Вырезано' : 'Скопировано'} строк: ${n}`, 'ok', 1500); });
}
/** Закладки на всех строках, где встречается выделенный текст */
function bmFromSelection() {
  const t = state.active, q = markQuery();
  if (!q) return;
  const lines = t.model.findMatches(q, false, false, false, null, false, 20000).map(x => x.range.startLineNumber);
  bmSet(t, [...bmLines(t), ...lines]);
  toast(`Отмечено строк: ${new Set(lines).size}`, 'ok', 1600);
}

/* ---------- Цветные пометки ---------- */
function markQuery() {
  const m = editor.getModel(), s = editor.getSelection();
  if (!s.isEmpty()) return m.getValueInRange(s);
  const w = m.getWordAtPosition(editor.getPosition());
  if (!w) toast('Выделите текст или поставьте курсор на слово', 'info', 1800);
  return w ? w.word : '';
}
function markAll(n) {
  const t = state.active, q = markQuery();
  if (!q) return;
  t.marks = t.marks || {};
  const hits = t.model.findMatches(q, false, false, true, null, false, 20000);
  t.marks[n] = t.model.deltaDecorations(t.marks[n] || [], hits.map(h => ({ range: h.range, options: { inlineClassName: 'mark-' + n, overviewRuler: { color: ['#00c8c8', '#ff9632', '#e6c800', '#b45fff', '#50be50'][n - 1], position: 2 } } })));
  setStatusFlash(`Помечено: ${hits.length}`, 'ok');
}
function markClear() { const t = state.active; for (const n in t.marks || {}) t.marks[n] = t.model.deltaDecorations(t.marks[n], []); }

function marksInit() {
  editor.onMouseDown(e => {
    const T = monaco.editor.MouseTargetType;
    if (e.target && e.target.position && (e.target.type === T.GUTTER_GLYPH_MARGIN || (e.target.type === T.GUTTER_LINE_NUMBERS && e.event.ctrlKey))) bmToggle(e.target.position.lineNumber);
  });
  editor.onDidChangeModel(() => bmGlyphs());
}
