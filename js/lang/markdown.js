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
    .replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/==(.*?)==/g, '$1').replace(/`([^`]*)`/g, '$1').replace(/(\*\*|__)(.*?)\1/g, '$2').replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1').replace(/<[^>]+>/g, '').trim();
}
/** Сколько строк занимают свойства YAML в начале документа (0 — свойств нет) */
function mdFrontEnd(lines) {
  if (!/^---\s*$/.test(lines[0] || '')) return 0;
  let j = 1; while (j < lines.length && !/^(?:---|\.\.\.)\s*$/.test(lines[j])) j++;
  return j < lines.length && (j === 1 || !lines[1].trim() || /^\s*(?:[^\s:#][^:]*:(?:\s|$)|#|-\s)/.test(lines[1])) ? j + 1 : 0;
}
/** Заголовки документа: [{level, text, line(1-based), slug}] */
function mdHeadings(text) {
  const lines = text.split(/\r\n|\r|\n/);
  const res = [];
  const slug = mdSlugger();
  let fence = null;
  for (let i = mdFrontEnd(lines); i < lines.length; i++) {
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

/* ---------- Расширения синтаксиса (как в Obsidian) ---------- */
/** Виды выносок: [цвет, иконка, заголовок по умолчанию]; остальные имена — синонимы */
const MD_CALLOUTS = {
  note: ['info', 'pencil', 'Заметка'], info: ['info', 'info', 'Информация'], todo: ['info', 'check-square', 'Сделать'], abstract: ['tip', 'list', 'Кратко'],
  tip: ['tip', 'zap', 'Совет'], success: ['ok', 'check', 'Готово'], question: ['warn', 'help', 'Вопрос'], warning: ['warn', 'alert', 'Внимание'],
  failure: ['err', 'x', 'Не получилось'], danger: ['err', 'error', 'Опасно'], bug: ['err', 'error', 'Ошибка'], example: ['ex', 'list-ordered', 'Пример'], quote: ['quote', 'quote', 'Цитата'],
};
const MD_CALLOUT_ALIAS = { summary: 'abstract', tldr: 'abstract', hint: 'tip', important: 'tip', check: 'success', done: 'success', help: 'question', faq: 'question', caution: 'warning', attention: 'warning', fail: 'failure', missing: 'failure', error: 'danger', cite: 'quote' };
const mdCalloutKind = t => { t = String(t).toLowerCase(); return MD_CALLOUTS[t] ? t : MD_CALLOUT_ALIAS[t] || 'note'; };
const MD_IMG_RE = /\.(?:png|jpe?g|gif|webp|svg|bmp|avif|ico)$/i;

let _mdMarked = null;
/** Состояние разбора: номера сносок — по порядку первого упоминания */
const mdEnv = { notes: new Map(), defs: '' };
/** Отдельный экземпляр marked с расширениями: чат ИИ пользуется обычным, без них */
function mdMarked() {
  if (_mdMarked) return _mdMarked;
  mdSetup();
  const M = new window.marked.Marked({ gfm: true, breaks: false });
  const at = (src, s) => { const i = src.indexOf(s); return i < 0 ? undefined : i; };
  const inline = (name, mark, re, make, render) => ({ name, level: 'inline', start: src => at(src, mark), tokenizer(src) { const m = re.exec(src); return m ? Object.assign({ type: name, raw: m[0] }, make.call(this, m)) : undefined; }, renderer: render });
  const block = (name, startRe, tok, render) => ({ name, level: 'block', start: src => { const e = src.search(/\n[ \t]*\n/), m = startRe.exec(e < 0 ? src : src.slice(0, e)); return m ? m.index : undefined; }, tokenizer: tok, renderer: render });
  M.use({
    extensions: [
      inline('mdWiki', '[[', /^(!?)\[\[([^[\]\n]+?)\]\]/, m => {
        const [target, ...alias] = m[2].split('|');
        return { embed: !!m[1], target: target.trim(), alias: alias.join('|').trim() };
      }, t => {
        if (t.embed && MD_IMG_RE.test(t.target)) {
          const size = /^(\d{1,4})(?:x(\d{1,4}))?$/.exec(t.alias);
          return `<img class="md-embed" src="${escHtml(encodeURI(t.target))}" alt="${escHtml(size ? '' : t.alias || t.target)}"${size ? ` width="${size[1]}"` + (size[2] ? ` height="${size[2]}"` : '') : ''}>`;
        }
        const label = t.alias || (t.target.startsWith('#') ? t.target.slice(1) : t.target.replace(/#/g, ' › '));
        return `<a class="md-wiki" href="#" data-wiki="${escHtml(t.target)}">${escHtml(label)}</a>`;
      }),
      inline('mdMark', '==', /^==(?=[^\s=])([^\n]*?[^\s=])==(?!=)/, function (m) { return { tokens: this.lexer.inlineTokens(m[1]) }; }, function (t) { return `<mark>${this.parser.parseInline(t.tokens)}</mark>`; }),
      inline('mdMath', '$', /^(?:\$\$([^$\n]+?)\$\$|\$(?![\s$])((?:\\.|[^\\$\n])*?[^\s\\$]|\\.)\$(?!\d))/, m => ({ tex: m[1] || m[2], display: !!m[1] }), t => `<span class="md-math${t.display ? ' md-math-d' : ''}">${escHtml(t.tex)}</span>`),
      inline('mdNote', '%%', /^%%[\s\S]*?%%/, () => ({}), () => ''),
      inline('mdFnRef', '[^', /^\[\^([^\]\s]+)\]/, m => ({ id: m[1] }), t => {
        const n = mdNoteNum(t.id);
        return `<sup class="md-fn"><a href="#fn-${escHtml(encodeURIComponent(t.id))}" id="fnref-${escHtml(encodeURIComponent(t.id))}">${n}</a></sup>`;
      }),
      block('mdMathBlock', /^ {0,3}\$\$/m, src => { const m = /^ {0,3}\$\$([\s\S]+?)\$\$[ \t]*(?:\n|$)/.exec(src); return m && !/\n[ \t]*\n[ \t]*\n/.test(m[1]) ? { type: 'mdMathBlock', raw: m[0], tex: m[1].trim() } : undefined; }, t => `<div class="md-math md-math-d">${escHtml(t.tex)}</div>`),
      block('mdNoteBlock', /^ {0,3}%%/m, src => { const m = /^ {0,3}%%[\s\S]*?%%[ \t]*(?:\n|$)/.exec(src); return m ? { type: 'mdNoteBlock', raw: m[0] } : undefined; }, () => ''),
      block('mdFnDef', /^\[\^[^\]\s]+\]:/m, function (src) {
        const m = /^\[\^([^\]\s]+)\]:[ \t]*([^\n]*(?:\n(?!\[\^[^\]\s]+\]:)(?:[ \t]*\n(?=(?: {2,}|\t)\S))?[^\n]*\S[^\n]*)*)(?:\n|$)/.exec(src);
        if (!m) return undefined;
        const t = { type: 'mdFnDef', raw: m[0], id: m[1], tokens: [] };
        this.lexer.blockTokens(m[2].replace(/\n(?: {1,4}|\t)/g, '\n'), t.tokens);
        return t;
      }, () => ''),
      block('mdCallout', /^ {0,3}>[ \t]*\[!/m, function (src) {
        const m = /^ {0,3}>[ \t]*\[!([\p{L}\w-]+)\]([+-]?)[ \t]*([^\n]*)(?:\n|$)/u.exec(src);
        if (!m) return undefined;
        const rest = /^(?: {0,3}>[^\n]*(?:\n|$))*/.exec(src.slice(m[0].length))[0];
        const t = { type: 'mdCallout', raw: m[0] + rest, kind: m[1], fold: m[2], title: this.lexer.inlineTokens(m[3].trim()), tokens: [] };
        this.lexer.blockTokens(rest.replace(/^ {0,3}>[ \t]?/gm, ''), t.tokens);
        return t;
      }, function (t) {
        const k = mdCalloutKind(t.kind), [color, ic, label] = MD_CALLOUTS[k];
        const title = t.title.length ? this.parser.parseInline(t.title) : k === 'note' && t.kind.toLowerCase() !== 'note' ? escHtml(t.kind) : label;
        const body = t.tokens.length ? `<div class="md-callout-body">${this.parser.parse(t.tokens)}</div>` : '';
        const head = `<span class="md-callout-ic" data-ic="${ic}"></span><span>${title}</span>`;
        return t.fold ? `<details class="md-callout" data-co="${color}"${t.fold === '+' ? ' open' : ''}><summary class="md-callout-title">${head}</summary>${body}</details>`
          : `<div class="md-callout" data-co="${color}"><div class="md-callout-title">${head}</div>${body}</div>`;
      }),
    ],
    renderer: {
      text(text) { return text.replace(/(^|[\s(])#([\p{L}\p{N}_/-]*[\p{L}_][\p{L}\p{N}_/-]*)/gu, '$1<span class="md-tag" data-tag="$2">#$2</span>'); },
    },
  });
  return (_mdMarked = M);
}
function mdNoteNum(id) { if (!mdEnv.notes.has(id)) mdEnv.notes.set(id, mdEnv.notes.size + 1); return mdEnv.notes.get(id); }
/** Номера сносок и определения ссылок всего документа — чтобы отдельный блок показывался как в документе */
function mdSetEnv(text) {
  mdEnv.notes = new Map(); mdEnv.defs = '';
  if (text.includes('[^')) for (const m of text.replace(/^(\s*)(`{3,}|~{3,})[\s\S]*?^\s*\2/gm, '').matchAll(/\[\^([^\]\s]+)\](?!:)/g)) mdNoteNum(m[1]);
  if (/^ {0,3}\[(?!\^)[^\]\n]+\]:/m.test(text)) mdEnv.defs = (text.match(/^ {0,3}\[(?!\^)[^\]\n]+\]:[ \t]*\S.*$/gm) || []).join('\n');
}
const mdEnvSig = raw => (raw.includes('[^') ? '|' + [...mdEnv.notes.keys()].join(',') : '') + (mdEnv.defs && raw.includes('[') ? '|' + mdEnv.defs : '');
/* Очистка разметки. HTML в Markdown разрешён, но документ может быть чужим: формы, поля и кнопки не пропускаем
   (поддельное окно «введите ключ»), из стилей — только оформление текста, без position и url(), классы — только свои */
const MD_CSS_OK = /^(?:color|background-color|text-align|vertical-align|white-space|line-height|letter-spacing|text-decoration(?:-[a-z]+)?|text-indent|font(?:-[a-z]+)?|(?:min-|max-)?(?:width|height)|(?:margin|padding|border)(?:-[a-z]+)*|float|clear|list-style-type|opacity|columns?|column-[a-z]+|gap)$/;
const MD_CLASS_OK = /^(?:md-|ml-|mh-|syn-|hljs|language-|mermaid$|ic$|lead$|center$)/;
let _mdPurify = null;
function mdPurify() {
  if (_mdPurify) return _mdPurify;
  const P = DOMPurify(window); // свой экземпляр: правила не влияют на остальной CodePad
  P.addHook('uponSanitizeAttribute', (n, d) => {
    if (d.attrName === 'style') {
      d.attrValue = d.attrValue.split(';').filter(x => { const k = x.indexOf(':'); return k > 0 && MD_CSS_OK.test(x.slice(0, k).trim().toLowerCase()) && !/url\s*\(|image|expression|\\|-\d*\.?\d+(?:px|em|rem|vw|vh|%)/i.test(x.slice(k + 1)); }).join(';');
      if (!d.attrValue.trim()) d.keepAttr = false;
    } else if (d.attrName === 'class') {
      d.attrValue = d.attrValue.split(/\s+/).filter(c => MD_CLASS_OK.test(c)).join(' ');
      if (!d.attrValue) d.keepAttr = false;
    }
  });
  P.addHook('uponSanitizeElement', (n, d) => { if (d.tagName === 'input' && (n.getAttribute('type') || '').toLowerCase() !== 'checkbox') n.remove(); });
  return (_mdPurify = P);
}
const mdClean = html => window.DOMPurify ? mdPurify().sanitize(html, { ADD_ATTR: ['data-line', 'target'], FORBID_TAGS: ['style', 'form', 'button', 'select', 'textarea', 'option', 'fieldset', 'dialog'], FORBID_ATTR: ['formaction', 'action', 'popover', 'popovertarget'] }) : escHtml(html);

/** Свойства YAML → [[имя, [значения]]]; сложные значения — как текст */
function mdParseFront(raw) {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n').slice(1), res = [];
  const unq = s => s.trim().replace(/^(["'])([\s\S]*)\1$/, '$2');
  for (const l of lines) {
    if (/^(?:---|\.\.\.)\s*$/.test(l)) break;
    if (!l.trim() || /^\s*#/.test(l)) continue;
    let m = /^([^\s:#-][^:]*):(?:\s+(.*))?$/.exec(l);
    if (m) {
      const v = (m[2] || '').trim();
      res.push([m[1].trim(), v ? (/^\[.*\]$/.test(v) ? v.slice(1, -1).split(',').map(unq).filter(Boolean) : /^[|>][+-]?$/.test(v) ? [] : [unq(v)]) : []]);
    } else if (res.length) { m = /^\s*-\s+(.*)$/.exec(l); res[res.length - 1][1].push(unq(m ? m[1] : l)); }
  }
  return res;
}
function mdFrontHtml(raw) {
  const props = mdParseFront(raw);
  if (!props.length) return '<div class="md-props md-props-empty">Свойств нет</div>';
  const val = (k, v) => /^(?:tags?|теги?)$/i.test(k) ? `<span class="md-tag" data-tag="${escHtml(v.replace(/^#/, ''))}">#${escHtml(v.replace(/^#/, ''))}</span>`
    : /^https?:\/\/\S+$/.test(v) ? `<a href="${escHtml(v)}">${escHtml(v)}</a>` : /^\[\[[^\]]+\]\]$/.test(v) ? mdMarked().parseInline(v) : `<span>${escHtml(v)}</span>`;
  return `<table class="md-props"><tbody>${props.map(([k, vs]) => `<tr><th>${escHtml(k)}</th><td>${vs.map(v => val(k, v)).join(' ') || '<span class="md-props-no">—</span>'}</td></tr>`).join('')}</tbody></table>`;
}
/** Фрагмент (часть документа) → HTML без очистки; номера сносок и ссылки берутся из mdEnv */
function mdPieceHtml(src, isInline) {
  const M = mdMarked(), defs = mdEnv.defs && src.includes('[') ? '\n\n' + mdEnv.defs : '';
  try {
    if (!isInline) return M.parse(src + defs);
    if (!defs) return M.parseInline(src);
    const lx = new window.marked.Lexer(M.defaults); lx.lex(mdEnv.defs);
    return window.marked.Parser.parseInline(lx.inlineTokens(src), M.defaults);
  } catch (e) { return `<pre class="md-error">${escHtml(e.message)}</pre>`; }
}
/** Документ → блоки просмотра: { line, key, html() }. key меняется, только если блок надо перерисовать */
function mdRenderBlocks(text) {
  const res = [];
  text = text.replace(/\r\n?/g, '\n');
  mdSetEnv(text);
  const fe = mdFrontEnd(text.split('\n', 400));
  let line = 1;
  const nl = s => { let n = 0; for (let i = s.indexOf('\n'); i >= 0; i = s.indexOf('\n', i + 1)) n++; return n; };
  if (fe) {
    const raw = text.split('\n', fe).join('\n');
    res.push({ line: 1, key: 'front|' + raw, html: () => mdFrontHtml(raw) });
    text = text.slice(raw.length + 1); line += fe;
  }
  const M = mdMarked(), notes = [];
  const tokens = M.lexer(text);
  for (const t of tokens) {
    const at = line;
    line += nl(t.raw);
    if (t.type === 'space' || t.type === 'def' || t.type === 'mdNoteBlock') continue;
    if (t.type === 'mdFnDef') { notes.push([t, at]); continue; }
    res.push({ line: at, key: t.raw + mdEnvSig(t.raw), html: () => { const arr = [t]; arr.links = tokens.links; try { return M.parser(arr); } catch (e) { return `<pre class="md-error">${escHtml(e.message)}</pre>`; } } });
  }
  if (notes.length) {
    notes.sort((a, b) => mdNoteNum(a[0].id) - mdNoteNum(b[0].id));
    res.push({
      line: notes[0][1], key: 'notes|' + notes.map(([t]) => t.raw).join('') + mdEnvSig('[^['), html: () => '<section class="md-footnotes"><ol>' + notes.map(([t]) => {
        const id = escHtml(encodeURIComponent(t.id)), back = `<a class="md-fn-back" href="#fnref-${id}" title="Вернуться к тексту">↩</a>`;
        let h = ''; try { h = M.parser(t.tokens).trim(); } catch { h = escHtml(t.raw); }
        return `<li id="fn-${id}" value="${mdNoteNum(t.id)}">${/<\/p>$/.test(h) ? h.replace(/<\/p>$/, ' ' + back + '</p>') : h + back}</li>`;
      }).join('') + '</ol></section>'
    });
  }
  return res;
}
/** HTML предпросмотра; каждый блок верхнего уровня обёрнут в div[data-line] для синхронной прокрутки */
function mdRender(text) {
  if (!window.marked) return '<p class="md-error">Модуль Markdown не загрузился (нет доступа к интернету?).</p>';
  return mdClean(mdRenderBlocks(text).map(b => `<div class="md-blk" data-line="${b.line}">${b.html()}</div>`).join(''));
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
const MD_EXPORT_CSS = `body{margin:0;background:#fff;color:#1f2328;font:16px/1.65 -apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.md-body,.markdown-body{max-width:820px;margin:0 auto;padding:40px 32px;overflow-wrap:break-word}
h1,h2{border-bottom:1px solid #d1d9e0;padding-bottom:.3em}h1,h2,h3,h4{margin:1.4em 0 .6em;line-height:1.25}
code{font-family:Consolas,"Cascadia Code",monospace;background:#f2f4f7;padding:.15em .4em;border-radius:5px;font-size:.88em}
pre{background:#f6f8fa;padding:14px 16px;border-radius:8px;overflow:auto}pre code,pre code.hljs{background:none;padding:0}
table{border-collapse:collapse;margin:1em 0;display:block;overflow:auto}th,td{border:1px solid #d1d9e0;padding:6px 12px}th{background:#f6f8fa}
blockquote{margin:1em 0;padding:.2em 1em;color:#59636e;border-left:4px solid #d1d9e0}img{max-width:100%}a{color:#0969da}
hr{border:0;border-top:1px solid #d1d9e0;margin:2em 0}.mermaid svg{max-width:100%;height:auto}
li:has(>input[type=checkbox]),li:has(>p:first-child>input[type=checkbox]){list-style:none}li input[type=checkbox]{margin:0 .4em 0 -1.4em}
mark{background:#fff3a3;color:inherit;padding:0 .1em;border-radius:3px}.md-tag{color:#0969da;background:#ddf4ff;border-radius:10px;padding:.05em .5em;font-size:.88em}
.md-callout{margin:1em 0;padding:10px 14px;border-left:4px solid var(--co);border-radius:6px;background:color-mix(in srgb,var(--co) 8%,transparent);--co:#0969da}
.md-callout[data-co=tip]{--co:#0f8a99}.md-callout[data-co=ok]{--co:#1a7f37}.md-callout[data-co=warn]{--co:#b36b00}.md-callout[data-co=err]{--co:#cf222e}.md-callout[data-co=ex]{--co:#7c4ddb}.md-callout[data-co=quote]{--co:#6a7280}
.md-callout-title{display:flex;align-items:center;gap:8px;font-weight:600;color:var(--co)}.md-callout-ic{display:inline-flex}.md-callout-ic svg{width:18px;height:18px}.md-callout-body>:last-child{margin-bottom:0}.md-callout-body>:first-child{margin-top:6px}summary.md-callout-title{cursor:pointer;list-style:none}
table.md-props{font-size:.92em}table.md-props th{text-align:left;font-weight:600;color:#59636e}
.md-math-d{display:block;text-align:center;margin:1em 0}.md-fn a{text-decoration:none}.md-footnotes{margin-top:2.5em;padding-top:1em;border-top:1px solid #d1d9e0;font-size:.9em}
@media(max-width:640px){.md-body,.markdown-body{padding:20px 16px}}
@media print{.md-body,.markdown-body{padding:0;max-width:none}pre{white-space:pre-wrap}pre,table,img,.md-callout{break-inside:avoid}h1,h2,h3{break-after:avoid}}`;
