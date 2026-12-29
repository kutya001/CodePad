/* ============================================================
   Редактор Monaco: создание, форматирование, подсказки,
   всплывающие описания, сворачивание, символы, действия меню,
   события, Emmet
   ============================================================ */
/** Вид редактора по настройкам — общий для основного и второго окна */
function editorLook() {
  const phone = document.body.classList.contains('phone');
  return {
    fontSize: settings.fontSize, fontFamily: settings.fontFamily, fontLigatures: !!settings.fontLigatures, lineHeight: settings.lineHeight || 0,
    wordWrap: settings.wordWrap || phone ? 'on' : 'off', wrappingIndent: 'same', minimap: { enabled: settings.minimap && !phone },
    renderWhitespace: settings.whitespace ? 'all' : 'selection', stickyScroll: { enabled: settings.stickyScroll },
    lineNumbers: settings.lineNumbers ? 'on' : 'off', lineNumbersMinChars: phone ? 2 : 4, lineDecorationsWidth: phone ? 4 : 10, glyphMargin: !!(state.active && state.active.bmIds && state.active.bmIds.length),
    smoothScrolling: true, cursorBlinking: 'smooth', cursorSmoothCaretAnimation: 'explicit', renderLineHighlight: 'all', scrollBeyondLastLine: false, mouseWheelZoom: true,
    bracketPairColorization: { enabled: settings.bracketColors !== false }, guides: { bracketPairs: 'active', indentation: true }, matchBrackets: 'always', occurrencesHighlight: 'singleFile',
    folding: !phone, foldingStrategy: 'auto', showFoldingControls: 'mouseover', unicodeHighlight: { ambiguousCharacters: false }, padding: { top: 4, bottom: phone ? 60 : 4 },
    scrollbar: phone ? { verticalScrollbarSize: 14, horizontalScrollbarSize: 14 } : { verticalScrollbarSize: 12, horizontalScrollbarSize: 12 },
  };
}
function createEditor() {
  registerLanguages();
  try {
    monaco.languages.json.jsonDefaults.setDiagnosticsOptions({ validate: false });          // ошибки JSON показываем свои, по-русски
    monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({ noSemanticValidation: true, noSyntaxValidation: false });
    monaco.languages.typescript.javascriptDefaults.setCompilerOptions({ allowNonTsExtensions: true, allowJs: true, target: monaco.languages.typescript.ScriptTarget.ES2020, lib: ['es2020', 'dom', 'dom.iterable'] });
  } catch (e) { console.warn(e); }
  editor = monaco.editor.create($('#editorHost'), Object.assign({
    model: null, theme: 'cp-' + settings.theme, automaticLayout: true, readOnly: false,
    // меню правой кнопки рисуем сами (js/ui/text-tools.js), оно понятнее и короче
    contextmenu: false, linkedEditing: true, dragAndDrop: true, multiCursorModifier: 'alt', fixedOverflowWidgets: true,
    suggest: { showWords: true, preview: true, localityBonus: true }, quickSuggestions: { other: true, comments: false, strings: false },
    suggestSelection: 'recentlyUsedByPrefix', wordBasedSuggestions: 'allDocuments', acceptSuggestionOnCommitCharacter: false,
  }, editorLook()));
  registerProviders();
  registerEditorActions();
  setupEditorEvents();
  typingInit(); marksInit(); macroInit(); sideInit();
  if (settings.emmet) setupEmmet();
}

/* ---------- Форматирование ---------- */
function registerProviders() {
  const L = monaco.languages;
  const fullEdit = (model, text) => text == null || text === model.getValue() ? [] : [{ range: model.getFullModelRange(), text }];
  L.registerDocumentFormattingEditProvider('sql', {
    displayName: 'CodePad T-SQL',
    provideDocumentFormattingEdits(model) {
      try { return fullEdit(model, formatSQL(model.getValue(), sqlFormatOpts())); }
      catch (e) { toast(e.message, 'error', 6000); return []; }
    }
  });
  L.registerDocumentRangeFormattingEditProvider('sql', {
    displayName: 'CodePad T-SQL',
    provideDocumentRangeFormattingEdits(model, range) {
      try { return [{ range, text: formatSQL(model.getValueInRange(range), sqlFormatOpts()) }]; }
      catch (e) { toast(e.message, 'error', 6000); return []; }
    }
  });
  L.registerDocumentFormattingEditProvider('json', {
    displayName: 'CodePad JSON',
    provideDocumentFormattingEdits(model) {
      const r = parseJSON(model.getValue());
      if (r.error || r.empty) { if (r.error) toast('Ошибка JSON: ' + r.error.message, 'error', 5000); return []; }
      return fullEdit(model, printJSON(r.ast, settings.jsonIndent) + '\n');
    }
  });
  L.registerDocumentFormattingEditProvider('vba', {
    displayName: 'CodePad VBA',
    provideDocumentFormattingEdits(model) {
      const t = findTabByModel(model), o = model.getOptions();
      return fullEdit(model, vbaIndent(model.getValue(), t ? extOf(t.name) : 'bas', o.indentSize || o.tabSize || 4, !o.insertSpaces));
    }
  });

  /* ---------- Подсказки ---------- */
  const K = L.CompletionItemKind, SNIP = L.CompletionItemInsertTextRule.InsertAsSnippet;
  const wordRange = (model, pos) => { const w = model.getWordUntilPosition(pos); return new monaco.Range(pos.lineNumber, w.startColumn, pos.lineNumber, w.endColumn); };
  const snippetItems = (list, range) => list.map(s => ({ label: s.prefix, kind: K.Snippet, detail: s.name, documentation: { value: '```\n' + s.body.replace(/\$\{\d+:([^}]*)\}/g, '$1').replace(/\$\d/g, '') + '\n```' }, insertText: s.body, insertTextRules: SNIP, range, sortText: '0' + s.prefix }));
  L.registerCompletionItemProvider('sql', {
    triggerCharacters: ['.', '@', '#'],
    provideCompletionItems(model, pos) {
      const range = wordRange(model, pos);
      const line = model.getLineContent(pos.lineNumber).slice(0, pos.column - 1);
      const kc = w => settings.sqlKeywordCase === 'lower' ? w.toLowerCase() : w;
      // схема базы данных: столбцы после «псевдоним.», таблицы, условия JOIN, процедуры
      const dbr = dbCompletions(model, pos);
      if (dbr && dbr.exclusive) return { suggestions: dbr.items };
      const items = [];
      const merge = () => { if (dbr) { const have = new Set(items.map(i => i.label)); for (const i of dbr.items) if (!have.has(i.label)) items.push(i); } };
      const t = findTabByModel(model);
      const a = t && t.analysis && t.type === 'sql' ? t.analysis : null;
      // после «схема.» — только имена объектов
      const dot = /([\w\]]+)\.\w*$/.exec(line);
      if (dot) {
        const schema = dot[1].replace(/[[\]]/g, '').toLowerCase();
        const seen = new Set();
        for (const n of sqlNameList(a)) { const p = n.name.split('.'); if (p.length > 1 && p[p.length - 2].toLowerCase() === schema && !seen.has(p[p.length - 1])) { seen.add(p[p.length - 1]); items.push({ label: p[p.length - 1], kind: K.Struct, detail: n.kind, insertText: p[p.length - 1], range }); } }
        merge();
        return { suggestions: items };
      }
      if (/@\w*$/.test(line)) {
        const vars = new Set((model.getValue().match(/@@?[A-Za-z_]\w*/g) || []));
        for (const v of vars) items.push({ label: v, kind: K.Variable, insertText: v.slice(1), range, detail: 'переменная' });
        return { suggestions: items };
      }
      for (const k of SQL_KEYWORDS) items.push({ label: kc(k), kind: K.Keyword, insertText: kc(k), range, sortText: '3' + k });
      for (const k of SQL_TYPES) items.push({ label: kc(k), kind: K.TypeParameter, insertText: kc(k), range, detail: 'тип данных', sortText: '4' + k });
      for (const [name, sig, doc] of SQL_FUNCS) items.push({ label: kc(name), kind: K.Function, detail: sig, documentation: doc, insertText: kc(name) + '($0)', insertTextRules: SNIP, range, sortText: '2' + name });
      for (const n of sqlNameList(a)) items.push({ label: n.name, kind: n.kind === 'таблица' ? K.Struct : K.Module, detail: n.kind + (n.src ? ' · ' + n.src : ''), insertText: n.name, range, sortText: '1' + n.name });
      if (a) for (const x of a.temps) items.push({ label: x.name, kind: K.Struct, detail: 'временная таблица', insertText: x.name, range, sortText: '1' + x.name });
      items.push(...snippetItems(SQL_SNIPPETS, range));
      merge();
      return { suggestions: items };
    }
  });
  L.registerHoverProvider('sql', { provideHover: (model, pos) => dbHover(model, pos) });
  L.registerCompletionItemProvider('vba', {
    provideCompletionItems(model, pos) {
      if (/\.\w*$/.test(model.getLineContent(pos.lineNumber).slice(0, pos.column - 1))) return { suggestions: [] }; // после точки — свойства объекта (js/editor/typing.js)
      const range = wordRange(model, pos);
      const items = [];
      for (const k of VBA_KEYWORDS) items.push({ label: k, kind: K.Keyword, insertText: k, range, sortText: '3' + k });
      for (const k of VBA_TYPES) items.push({ label: k, kind: K.Class, insertText: k, range, detail: 'тип', sortText: '4' + k });
      for (const k of VBA_BUILTINS) items.push({ label: k, kind: K.Function, insertText: k, range, detail: 'встроенная функция', sortText: '2' + k });
      for (const k of VBA_CONSTANTS) items.push({ label: k, kind: K.Constant, insertText: k, range, sortText: '5' + k });
      const t = findTabByModel(model);
      if (t && t.analysis && t.type === 'vba') for (const p of t.analysis.procs) items.push({ label: p.name, kind: K.Method, detail: p.kind, insertText: p.name, range, sortText: '1' + p.name });
      const vars = new Set();
      for (const m of model.getValue().matchAll(/\b(?:Dim|Private|Public|Static|Const)\s+(?:WithEvents\s+)?([A-Za-z_Ѐ-ӿ][\wЀ-ӿ]*)/gi)) vars.add(m[1]);
      for (const v of vars) items.push({ label: v, kind: K.Variable, insertText: v, range, sortText: '1' + v });
      items.push(...snippetItems(VBA_SNIPPETS, range));
      return { suggestions: items };
    }
  });
  for (const [lang, list] of [['html', HTML_SNIPPETS], ['css', CSS_SNIPPETS], ['javascript', JS_SNIPPETS]]) {
    L.registerCompletionItemProvider(lang, { provideCompletionItems(model, pos) { return { suggestions: snippetItems(list, wordRange(model, pos)) }; } });
  }

  /* ---------- Описания при наведении ---------- */
  const FN = new Map(SQL_FUNCS.map(f => [f[0], f]));
  L.registerHoverProvider('sql', {
    provideHover(model, pos) {
      const w = model.getWordAtPosition(pos);
      if (!w) return null;
      const f = FN.get(w.word.toUpperCase());
      if (!f) return null;
      return { range: new monaco.Range(pos.lineNumber, w.startColumn, pos.lineNumber, w.endColumn), contents: [{ value: '```sql\n' + f[1] + '\n```' }, { value: f[2] }] };
    }
  });

  /* ---------- Сворачивание VBA ---------- */
  L.registerFoldingRangeProvider('vba', {
    provideFoldingRanges(model) {
      const t = findTabByModel(model);
      const a = t && t.analysis && t.type === 'vba' ? t.analysis : vbaAnalyze(model.getValue(), t ? extOf(t.name) : 'bas');
      return a.folds.filter(f => f.end > f.start).map(f => ({ start: f.start + 1, end: f.end + 1, kind: L.FoldingRangeKind.Region }));
    }
  });

  /* ---------- Символы документа (Ctrl+Shift+O, «хлебные крошки») ---------- */
  const SK = L.SymbolKind;
  const sym = (model, name, detail, kind, a, b) => {
    const s = typeof a === 'number' ? model.getPositionAt(a) : a;
    const range = new monaco.Range(s.lineNumber, 1, b || s.lineNumber, model.getLineMaxColumn(b || s.lineNumber));
    return { name, detail: detail || '', kind, range, selectionRange: new monaco.Range(s.lineNumber, s.column || 1, s.lineNumber, (s.column || 1) + 1), tags: [] };
  };
  L.registerDocumentSymbolProvider('vba', {
    displayName: 'VBA',
    provideDocumentSymbols(model) {
      const t = findTabByModel(model);
      const a = t && t.analysis && t.type === 'vba' ? t.analysis : vbaAnalyze(model.getValue(), t ? extOf(t.name) : 'bas');
      const out = a.procs.map(p => sym(model, p.name, p.kind, /function/i.test(p.kind) ? SK.Function : /property/i.test(p.kind) ? SK.Property : SK.Method, { lineNumber: p.line + 1, column: 1 }, p.endLine != null ? p.endLine + 1 : p.line + 1));
      for (const x of a.types) out.push(sym(model, x.name, x.kind, x.kind === 'Enum' ? SK.Enum : SK.Struct, { lineNumber: x.line + 1, column: 1 }));
      return out;
    }
  });
  L.registerDocumentSymbolProvider('sql', {
    displayName: 'T-SQL',
    provideDocumentSymbols(model) {
      const a = sqlAnalyze(model.getValue());
      const out = a.objects.map(o => sym(model, o.name, o.kind, /функц/i.test(o.kind) ? SK.Function : /процед/i.test(o.kind) ? SK.Method : SK.Class, o.offset));
      for (const c of a.ctes) out.push(sym(model, c.name, 'CTE', SK.Variable, c.offset));
      for (const x of a.temps) if (x.defined) out.push(sym(model, x.name, 'временная таблица', SK.Struct, x.offset));
      return out;
    }
  });
  L.registerDocumentSymbolProvider('markdown', {
    displayName: 'Markdown',
    provideDocumentSymbols(model) { return mdHeadings(model.getValue()).map(h => sym(model, '#'.repeat(h.level) + ' ' + h.text, '', SK.String, { lineNumber: h.line, column: 1 })); }
  });
}
/** Имена таблиц и объектов: из открытого файла и из всех SQL-файлов проекта */
function sqlNameList(a) {
  const map = new Map();
  if (a) {
    for (const x of a.tables) if (!map.has(x.name.toLowerCase())) map.set(x.name.toLowerCase(), { name: x.name, kind: 'таблица', src: 'в файле' });
    for (const x of a.objects) map.set(x.name.toLowerCase(), { name: x.name, kind: x.kind.toLowerCase(), src: 'в файле' });
  }
  if (state.sqlNames) for (const [name, kind] of state.sqlNames) if (!map.has(name.toLowerCase())) map.set(name.toLowerCase(), { name, kind, src: 'в проекте' });
  return [...map.values()].slice(0, 3000);
}

/* ---------- Действия в контекстном меню и палитре команд ---------- */
function registerEditorActions() {
  const add = (id, label, run) => editor.addAction({ id: 'cp.' + id, label, run: () => run() });
  // остальные команды CodePad — в палитре F1
  const skip = new Set(['undo', 'redo', 'find', 'replace', 'gotoLine', 'gotoSymbol', 'comment', 'dupLine', 'delLine', 'moveUp', 'moveDown', 'selectAllOcc', 'upper', 'lower', 'trimTrailing', 'toSpaces', 'toTabs', 'foldAll', 'unfoldAll', 'palette', 'cut', 'copy', 'paste', 'selectAll', 'findNext', 'findPrev', 'suggest', 'paramHints', 'newInProject']);
  for (const id of Object.keys(CMD)) if (!skip.has(id)) add(id, 'CodePad: ' + CMD[id].label, () => runCmd(id));
  // Monaco: F7 — следующее отличие в окне сравнения
}

/* ---------- События редактора ---------- */
function setupEditorEvents() {
  editor.onDidChangeCursorPosition(() => { updateStatusSoon(); updateOutlineCurrentSoon(); });
  editor.onDidChangeCursorSelection(() => { updateStatusSoon(); aiContextSoon(); });
  editor.onDidScrollChange(e => { if (e.scrollTopChanged) syncPreviewFromEditor(); });
  editor.onDidChangeModelOptions(() => updateStatusSoon());
  // со схемой базы: после FROM / JOIN … ON / EXEC подсказки открываются сами
  editor.onDidChangeModelContent(e => {
    const t = state.active;
    if (!t || t.type !== 'sql' || !dbHasAny() || e.isUndoing || e.changes.length !== 1 || e.changes[0].text !== ' ') return;
    const p = editor.getPosition();
    const before = editor.getModel().getLineContent(p.lineNumber).slice(0, p.column - 1);
    if (/\b(FROM|JOIN|EXEC|EXECUTE|UPDATE|INTO)\s$/i.test(before) || /\bJOIN\b.*\bON\s$/i.test(before)) setTimeout(() => editor.trigger('db', 'editor.action.triggerSuggest', {}), 0);
  });
  const md = $('#mdPreview');
  md.addEventListener('scroll', () => syncEditorFromPreview(), { passive: true });
  md.addEventListener('click', mdOnPreviewClick);
  md.addEventListener('dblclick', mdOnPreviewDblClick);
  mdCodeInit();
  let markerSig = '';
  const markersSoon = debounce(() => {
    const t = state.active;
    if (!t) return;
    const sig = monaco.editor.getModelMarkers({ resource: t.model.uri }).filter(m => m.owner !== 'codepad').map(m => m.startLineNumber + ':' + m.message).join('|');
    if (sig === markerSig) return;
    markerSig = sig;
    renderRightPanel();
  }, 400);
  monaco.editor.onDidChangeMarkers(uris => { const t = state.active; if (t && uris.some(u => u.toString() === t.model.uri.toString())) markersSoon(); });
}

/* ---------- Emmet (HTML, CSS) ---------- */
let emmetReady = false;
async function setupEmmet() {
  if (emmetReady) return;
  try {
    await loadScript(EMMET_URL);
    if (!window.emmetMonaco) return;
    window.emmetMonaco.emmetHTML(monaco, ['html']);
    window.emmetMonaco.emmetCSS(monaco, ['css']);
    emmetReady = true;
  } catch (e) { console.warn('Emmet не загрузился', e); }
}
