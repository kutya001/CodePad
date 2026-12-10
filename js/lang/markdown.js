/* ============================================================
   Markdown: рендер с привязкой к строкам, оглавление, таблицы
   ============================================================ */
function mdSlugger() {
  const used = new Map();
  return text => {
    let s = String(text).toLowerCase().trim()
      .replace(/<[^>]+>/g, '')
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/\s/g, '-');
    if (!s) s = 'section';
    const c = used.get(s) || 0;
    used.set(s, c + 1);
    return c ? `${s}-${c}` : s;
  };
}
function mdStripInline(s) {
  return s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1').replace(/(\*\*|__)(.*?)\1/g, '$2').replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1').replace(/<[^>]+>/g, '').trim();
}
/** Заголовки документа: [{level, text, line(1-based), slug}] */
function mdHeadings(text) {
  const lines = text.split(/\r\n|\r|\n/);
  const res = [];
  const slug = mdSlugger();
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(l);
    if (f) { if (!fence) fence = f[1][0]; else if (f[1][0] === fence) fence = null; continue; }
    if (fence) continue;
    let m = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l);
    if (m && m[2]) { const t = mdStripInline(m[2]); res.push({ level: m[1].length, text: t, line: i + 1, slug: slug(t) }); continue; }
    if (i > 0 && lines[i - 1].trim() && !/^\s*([-*+]|\d+\.)\s/.test(lines[i - 1]) && !/^\s{0,3}#/.test(lines[i - 1])) {
      if (/^\s{0,3}=+\s*$/.test(l)) { const t = mdStripInline(lines[i - 1]); res.push({ level: 1, text: t, line: i, slug: slug(t) }); }
      else if (/^\s{0,3}-{2,}\s*$/.test(l) && !/^\s*\|/.test(lines[i - 1])) { const t = mdStripInline(lines[i - 1]); res.push({ level: 2, text: t, line: i, slug: slug(t) }); }
    }
  }
  return res;
}

let _mdReady = false;
function mdSetup() {
  if (_mdReady || !window.marked) return;
  _mdReady = true;
  window.marked.setOptions({ gfm: true, breaks: false });
  if (window.hljs) {
    try {
      hljs.registerAliases(['vba', 'bas', 'vb', 'cls', 'frm'], { languageName: 'vbnet' });
      hljs.registerAliases(['tsql', 'mssql', 't-sql'], { languageName: 'sql' });
    } catch { }
  }
}

/** HTML предпросмотра; каждый блок верхнего уровня обёрнут в div[data-line] для синхронной прокрутки */
function mdRender(text) {
  if (!window.marked) return '<p class="md-error">Модуль Markdown не загрузился (нет доступа к интернету?).</p>';
  mdSetup();
  const tokens = window.marked.lexer(text);
  let line = 1, html = '';
  const nl = s => (s.match(/\n/g) || []).length;
  for (const t of tokens) {
    if (t.type === 'space') { line += nl(t.raw); continue; }
    const arr = [t]; arr.links = tokens.links;
    let inner;
    try { inner = window.marked.parser(arr); } catch (e) { inner = `<pre class="md-error">${escHtml(e.message)}</pre>`; }
    html += `<div class="md-blk" data-line="${line}">${inner}</div>`;
    line += nl(t.raw);
  }
  return window.DOMPurify ? DOMPurify.sanitize(html, { ADD_ATTR: ['data-line', 'target'], FORBID_TAGS: ['style'] }) : escHtml(html);
}

/* ---------- Таблицы Markdown ---------- */
function mdSplitRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = []; let cur = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') { cur += '\\|'; i++; continue; }
    if (s[i] === '|') { cells.push(cur.trim()); cur = ''; continue; }
    cur += s[i];
  }
  cells.push(cur.trim());
  return cells;
}
const strWidth = s => [...s].length;
function mdFormatTable(lines) {
  const rows = lines.map(mdSplitRow);
  const sepIdx = rows.findIndex(r => r.every(c => /^:?-{1,}:?$/.test(c)));
  const cols = Math.max(...rows.map(r => r.length));
  const align = new Array(cols).fill('');
  if (sepIdx >= 0) rows[sepIdx].forEach((c, i) => { align[i] = c.startsWith(':') && c.endsWith(':') ? 'c' : c.endsWith(':') ? 'r' : c.startsWith(':') ? 'l' : ''; });
  const w = new Array(cols).fill(3);
  rows.forEach((r, ri) => { if (ri === sepIdx) return; for (let i = 0; i < cols; i++) w[i] = Math.max(w[i], strWidth(r[i] || '')); });
  return rows.map((r, ri) => {
    const cells = [];
    for (let i = 0; i < cols; i++) {
      if (ri === sepIdx) {
        const a = align[i];
        cells.push((a === 'l' || a === 'c' ? ':' : '-') + '-'.repeat(w[i] - 2) + (a === 'r' || a === 'c' ? ':' : '-'));
      } else {
        const c = r[i] || '', pad = w[i] - strWidth(c);
        if (align[i] === 'r') cells.push(' '.repeat(pad) + c);
        else if (align[i] === 'c') cells.push(' '.repeat(pad >> 1) + c + ' '.repeat(pad - (pad >> 1)));
        else cells.push(c + ' '.repeat(pad));
      }
    }
    return '| ' + cells.join(' | ') + ' |';
  });
}
function mdMakeTable(rows, cols) {
  const head = [], sep = [];
  for (let c = 1; c <= cols; c++) { head.push('Столбец ' + c); sep.push('-'.repeat(('Столбец ' + c).length)); }
  const lines = ['| ' + head.join(' | ') + ' |', '| ' + sep.join(' | ') + ' |'];
  for (let r = 0; r < rows; r++) lines.push('| ' + head.map(h => ' '.repeat(h.length)).join(' | ') + ' |');
  return lines.join('\n');
}
function mdTocText(text) {
  const hs = mdHeadings(text).filter(h => !/^(оглавление|содержание|table of contents)$/i.test(h.text));
  if (!hs.length) return null;
  const min = Math.min(...hs.map(h => h.level));
  return ['<!-- TOC -->', ...hs.map(h => '  '.repeat(h.level - min) + `- [${h.text}](#${h.slug})`), '<!-- /TOC -->'].join('\n');
}

/* Стили для экспортированного HTML */
const MD_EXPORT_CSS = `body{margin:0;background:#fff;color:#1f2328;font:16px/1.6 -apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.md-body{max-width:860px;margin:0 auto;padding:40px 32px}
h1,h2{border-bottom:1px solid #d1d9e0;padding-bottom:.3em}h1,h2,h3,h4{margin:1.4em 0 .6em;line-height:1.25}
code{font-family:Consolas,"Cascadia Code",monospace;background:#f2f4f7;padding:.15em .4em;border-radius:5px;font-size:.88em}
pre{background:#f6f8fa;padding:14px 16px;border-radius:8px;overflow:auto}pre code{background:none;padding:0}
table{border-collapse:collapse;margin:1em 0;display:block;overflow:auto}th,td{border:1px solid #d1d9e0;padding:6px 12px}th{background:#f6f8fa}
blockquote{margin:1em 0;padding:.2em 1em;color:#59636e;border-left:4px solid #d1d9e0}img{max-width:100%}a{color:#0969da}
hr{border:0;border-top:1px solid #d1d9e0;margin:2em 0}.mermaid svg{max-width:100%}
@media print{.md-body{padding:0;max-width:none}pre{white-space:pre-wrap}}`;
