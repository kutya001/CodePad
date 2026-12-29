/* ============================================================
   Умный ввод в редакторе Monaco: автозакрытие тегов и блоков,
   подсказка параметров, свойства объектов VBA, классы и пути
   в HTML/CSS, ключи JSON. Правила — в js/lang/smart.js.
   ============================================================ */
function typingInit() {
  if (editor.onDidType) editor.onDidType(text => {
    const t = state.active;
    if (!t || editor.getModel() !== t.model || editor.getSelections().length > 1) return;
    if (text === '>' && t.type === 'html') typingCloseTag();
    else if (settings.closeBlocks && (text === '\n' || text === '\r\n') && (t.type === 'vba' || t.type === 'sql')) typingCloseBlock(t);
    else if (settings.autoCase && t.type === 'sql' && /^[\s,;()]$/.test(text)) typingUpperKeyword();
  });
  typingProviders();
}
function typingCloseTag() {
  const m = editor.getModel(), p = editor.getPosition();
  const from = Math.max(0, m.getOffsetAt(p) - 20000);
  const a = m.getPositionAt(from);
  const before = m.getValueInRange(new monaco.Range(a.lineNumber, a.column, p.lineNumber, p.column));
  const tag = smartCloseTag(before, m.getLineContent(p.lineNumber).slice(p.column - 1));
  if (!tag) return;
  editor.executeEdits('close-tag', [{ range: new monaco.Range(p.lineNumber, p.column, p.lineNumber, p.column), text: `</${tag}>` }], [new monaco.Selection(p.lineNumber, p.column, p.lineNumber, p.column)]);
}
function typingCloseBlock(t) {
  const m = t.model, p = editor.getPosition();
  if (p.lineNumber < 2 || m.getLineCount() > 20000 || m.getLineContent(p.lineNumber).slice(p.column - 1).trim()) return;
  const end = smartBlockEnd(t.type, m.getLinesContent(), p.lineNumber - 2);
  if (!end) return;
  const ind = /^\s*/.exec(m.getLineContent(p.lineNumber - 1))[0];
  const o = m.getOptions(), step = o.insertSpaces ? ' '.repeat(o.indentSize || o.tabSize) : '\t';
  const cur = m.getLineContent(p.lineNumber);
  const inner = cur.length > ind.length ? cur : ind + step;
  const text = inner + eolStr() + end.split('\n').map(l => ind + l.replace(/^\t/, step)).join(eolStr());
  editor.executeEdits('close-block', [{ range: new monaco.Range(p.lineNumber, 1, p.lineNumber, m.getLineMaxColumn(p.lineNumber)), text }],
    [new monaco.Selection(p.lineNumber, inner.length + 1, p.lineNumber, inner.length + 1)]);
}
let typingKw = null;
/** Ключевое слово SQL перед курсором — в верхний регистр (если включено в настройках) */
function typingUpperKeyword() {
  const m = editor.getModel(), p = editor.getPosition();
  const pos = p.column > 1 ? { lineNumber: p.lineNumber, column: p.column - 1 } : p;
  const line = m.getLineContent(pos.lineNumber).slice(0, pos.column - 1);
  const w = /(^|[^\w@#.[\]"'А-Яа-яЁё])([a-z_]+)$/.exec(line);
  if (!w || (line.match(/'/g) || []).length % 2 || line.includes('--')) return;
  if (!typingKw) typingKw = SQL_CASE_WORDS;
  if (!typingKw.has(w[2].toUpperCase())) return;
  const sel = editor.getSelections();
  editor.executeEdits('auto-case', [{ range: new monaco.Range(pos.lineNumber, pos.column - w[2].length, pos.lineNumber, pos.column), text: w[2].toUpperCase() }], sel);
}

/* ---------- Имена из стилей и страниц проекта (с кэшем) ---------- */
const typingNames = { at: 0, data: null, key: '' };
async function typingProjectNames(model) {
  const own = model.getValue();
  const res = { classes: new Set(), ids: new Set(), vars: new Set() };
  const add = n => { for (const k in n) for (const x of n[k]) res[k].add(x); };
  add(smartCssNames((own.match(/<style\b[^>]*>[\s\S]*?<\/style>/gi) || []).join('\n') || (model.getLanguageId() === 'css' ? own : '')));
  if (model.getLanguageId() === 'html') add(smartHtmlNames(own));
  for (const t of state.tabs) if (t.model !== model) { if (t.type === 'css') add(smartCssNames(t.model.getValue())); else if (t.type === 'html') add(smartHtmlNames(t.model.getValue())); }
  if (state.project) {
    const key = state.project.id;
    if (typingNames.key !== key || Date.now() - typingNames.at > 15000) {
      const acc = { classes: new Set(), ids: new Set(), vars: new Set() };
      const files = (await getFileIndex()).filter(f => /\.(css|html?)$/i.test(f.name) && !/\.min\./.test(f.name)).slice(0, 60);
      for (const f of files) {
        const txt = await readProjectText(f.path).catch(() => null);
        if (!txt || txt.length > 500000) continue;
        const n = /\.css$/i.test(f.name) ? smartCssNames(txt) : smartHtmlNames(txt);
        for (const k in n) for (const x of n[k]) acc[k].add(x);
      }
      Object.assign(typingNames, { key, at: Date.now(), data: acc });
    }
    add(typingNames.data);
  }
  return res;
}

function typingProviders() {
  const L = monaco.languages, K = L.CompletionItemKind;
  const before = (model, pos) => model.getLineContent(pos.lineNumber).slice(0, pos.column - 1);
  const range = (pos, len) => new monaco.Range(pos.lineNumber, pos.column - len, pos.lineNumber, pos.column);

  /* Параметры функций SQL и VBA */
  const sigs = { sql: new Map(SQL_FUNCS.map(f => [f[0].toLowerCase(), f])), vba: new Map(VBA_SIGS.map(f => [f[0].toLowerCase(), f])) };
  for (const lang of ['sql', 'vba']) L.registerSignatureHelpProvider(lang, {
    signatureHelpTriggerCharacters: ['(', ','], signatureHelpRetriggerCharacters: [')'],
    provideSignatureHelp(model, pos) {
      const from = lang === 'vba' ? pos.lineNumber : Math.max(1, pos.lineNumber - 12);
      const call = smartCallAt(model.getValueInRange(new monaco.Range(from, 1, pos.lineNumber, pos.column)));
      const f = call && sigs[lang].get(call.name.toLowerCase());
      if (!f) return null;
      const parameters = smartSigParams(f[1]).map(label => ({ label }));
      return { value: { signatures: [{ label: f[1], documentation: f[2], parameters }], activeSignature: 0, activeParameter: Math.min(call.arg, Math.max(0, parameters.length - 1)) }, dispose() { } };
    }
  });

  /* VBA: «Range("A1").» → свойства и методы */
  L.registerCompletionItemProvider('vba', {
    triggerCharacters: ['.'],
    provideCompletionItems(model, pos) {
      const w = /\.(\w*)$/.exec(before(model, pos));
      if (!w) return { suggestions: [] };
      const list = vbaMembersAt(model.getValue(), model.getValueInRange(new monaco.Range(1, 1, pos.lineNumber, pos.column)));
      return { suggestions: (list || []).map(x => ({ label: x.name, kind: x.method ? K.Method : K.Property, detail: x.type || (x.method ? 'метод' : 'свойство'), insertText: x.name, range: range(pos, w[1].length) })) };
    }
  });

  /* HTML: классы, id и файлы проекта внутри кавычек */
  L.registerCompletionItemProvider('html', {
    triggerCharacters: ['"', "'", ' ', '/', '#'],
    async provideCompletionItems(model, pos) {
      const line = before(model, pos);
      const m = /\b(class|for|href|src|id)\s*=\s*(["'])([^"']*)$/i.exec(line);
      if (!m) return { suggestions: [] };
      const attr = m[1].toLowerCase(), val = m[3];
      if (attr === 'class') {
        const word = /[^\s]*$/.exec(val)[0], names = await typingProjectNames(model);
        return { suggestions: [...names.classes].map(c => ({ label: c, kind: K.Class, detail: 'класс', insertText: c, range: range(pos, word.length) })) };
      }
      if (attr === 'for' || (attr === 'href' && val.startsWith('#'))) {
        const names = await typingProjectNames(model), h = attr === 'href' ? '#' : '';
        return { suggestions: [...names.ids].map(c => ({ label: h + c, kind: K.Reference, detail: 'id на странице', insertText: h + c, range: range(pos, val.length) })) };
      }
      if ((attr === 'src' || attr === 'href') && state.project) {
        const t = findTabByModel(model), dir = t && t.path ? dirOf(t.path) : '';
        const rx = attr === 'src' ? /\.(png|jpe?g|gif|webp|svg|avif|ico|js|mjs|mp4|webm|mp3)$/i : /\.(html?|css|svg|ico|pdf|webmanifest)$/i;
        return { suggestions: (await getFileIndex()).filter(f => rx.test(f.name)).slice(0, 300).map(f => { const p = typingRelPath(dir, f.path); return { label: p, kind: K.File, detail: 'файл проекта', insertText: p, range: range(pos, val.length) }; }) };
      }
      return { suggestions: [] };
    }
  });

  /* CSS: классы и id со страниц, переменные --x внутри var() */
  L.registerCompletionItemProvider('css', {
    triggerCharacters: ['.', '#', '-', '('],
    async provideCompletionItems(model, pos) {
      const line = before(model, pos);
      const v = /var\(\s*(-*[\w-]*)$/.exec(line);
      if (v) { const n = await typingProjectNames(model); return { suggestions: [...n.vars].map(x => ({ label: x, kind: K.Variable, detail: 'переменная', insertText: x, range: range(pos, v[1].length) })) }; }
      const s = /(^|[\s,>+~}])([.#])([\w-]*)$/.exec(line);
      if (!s || line.includes(':')) return { suggestions: [] };
      const n = await typingProjectNames(model);
      return { suggestions: [...(s[2] === '.' ? n.classes : n.ids)].map(x => ({ label: s[2] + x, filterText: s[2] + x, kind: K.Class, detail: s[2] === '.' ? 'класс' : 'id', insertText: s[2] + x, range: range(pos, s[3].length + 1) })) };
    }
  });

  /* JSON: ключи, которые уже есть в документе */
  L.registerCompletionItemProvider('json', {
    triggerCharacters: ['"'],
    provideCompletionItems(model, pos) {
      const line = before(model, pos), m = /(^|[{,]\s*)"([^"\\]*)$/.exec(line.trimStart());
      if (!m || model.getValueLength() > 2e6) return { suggestions: [] };
      const after = model.getLineContent(pos.lineNumber).slice(pos.column - 1);
      const tail = after.startsWith('"') ? '' : '": ';
      return { suggestions: smartJsonKeys(model.getValue()).filter(k => k !== m[2]).map(k => ({ label: k, kind: K.Property, detail: 'ключ', insertText: k + tail, range: range(pos, m[2].length) })) };
    }
  });
}
/** Путь к файлу проекта относительно папки dir */
function typingRelPath(dir, path) {
  const a = dir ? dir.split('/') : [], b = path.split('/');
  while (a.length && b.length > 1 && a[0] === b[0]) { a.shift(); b.shift(); }
  return '../'.repeat(a.length) + b.join('/');
}
