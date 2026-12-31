/* ============================================================
   Markdown: умная правка (без DOM). Разбивка документа на блоки,
   разметка внутри строки, списки, таблицы, вставка из буфера,
   подсказки. Общая логика «Живого» режима и режима «Код».
   Правки списков и таблиц возвращают { lines, at: [строка, столбец], to? } —
   новый текст построчно и место курсора (всё с нуля).
   ============================================================ */

/* ---------- Блоки документа ---------- */
const MD_HR_RE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const MD_HEAD_RE = /^ {0,3}(#{1,6})[ \t]+/;
const MD_FENCE_RE = /^([ \t]*)(`{3,}|~{3,})([^`]*)$/;
const MD_DELIM_RE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const MD_HTML_RE = /^ {0,3}<(?:!--|\/?(?:address|article|aside|blockquote|center|details|dialog|div|dl|dt|dd|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|iframe|li|main|nav|ol|p|pre|section|summary|table|tbody|td|tfoot|th|thead|tr|ul|video|audio|svg|style|script)(?:\s|>|\/>|$)|(?:\/?[a-z][\w-]*(?:\s[^<>]*)?\/?>\s*$))/i;
const MD_FOOT_RE = /^\[\^([^\]\s]+)\]:[ \t]*/;
const MD_LINKDEF_RE = /^ {0,3}\[(?!\^)[^\]]+\]:[ \t]*\S/;
const MD_CALLOUT_RE = /^ {0,3}>[ \t]*\[!([\p{L}\w-]+)\]([+-]?)[ \t]*(.*)$/u;

/** Ширина отступа в столбцах (табуляция — до следующих 4) */
function mdIndentW(ws) { let w = 0; for (const ch of ws) w += ch === '\t' ? 4 - w % 4 : 1; return w; }
/** Пункт списка в строке или null */
function mdParseItem(line) {
  const m = /^([ \t]*)([-*+]|(\d{1,9})([.)]))([ \t]+)(?:(\[)([ xX])\](?:[ \t]+|$))?/.exec(line);
  if (!m || MD_HR_RE.test(line)) return null;
  const task = m[6] ? m[7] : null;
  return {
    ind: m[1].length, w: mdIndentW(m[1]), marker: m[2], ordered: m[3] != null, num: m[3] != null ? +m[3] : null, delim: m[4] || '',
    gap: m[5], task, taskAt: task == null ? -1 : m[1].length + m[2].length + m[5].length + 1, content: m[0].length,
    inner: mdIndentW(m[1]) + m[2].length + Math.min(m[5].length, 4),
  };
}
function mdIsTableAt(lines, i) {
  return i + 1 < lines.length && lines[i].includes('|') && lines[i + 1].includes('|') && MD_DELIM_RE.test(lines[i + 1])
    && mdSplitRow(lines[i]).length === mdSplitRow(lines[i + 1]).length;
}
/** Начинается ли в строке новый блок посреди абзаца */
function mdInterrupts(lines, i) {
  const l = lines[i];
  if (!l.trim()) return true;
  const c = l.trimStart()[0];
  if (c === '#') return MD_HEAD_RE.test(l);
  if (c === '>') return /^ {0,3}>/.test(l);
  if (c === '`' || c === '~') return MD_FENCE_RE.test(l);
  if (c === '$') return mdSpanEnd(lines, i, '$$') > 0;
  if (c === '%') return mdSpanEnd(lines, i, '%%') > 0;
  if (c === '<') return /^ {0,3}<(?:!--|\/?(?:details|div|table|ul|ol|p|pre|section|summary|h[1-6])\b)/i.test(l);
  if (c === '[') return MD_FOOT_RE.test(l);
  if (/[-*_+\d]/.test(c)) { if (MD_HR_RE.test(l)) return true; const it = mdParseItem(l); if (it) return !it.ordered || it.num === 1; }
  return mdIsTableAt(lines, i);
}
/** Конец блока $$…$$ или %%…%% (строка после него) либо 0, если блок не закрыт */
function mdSpanEnd(lines, i, mark) {
  const t = lines[i].trim();
  if (!t.startsWith(mark)) return 0;
  if (t.length >= 4 && t.endsWith(mark)) return i + 1;
  if (t.indexOf(mark, 2) > 0) return 0;
  for (let j = i + 1; j < lines.length && j < i + 2000; j++) if (lines[j].trimEnd().endsWith(mark)) return j + 1;
  return 0;
}
/**
 * Документ → блоки верхнего уровня (каждый пункт списка — отдельный блок).
 * [{ type, s, e, ind, lvl, text, tight, … }] — строки s..e-1; ind — сколько символов отступа скрыто.
 * keep — пустая строка, которую надо показать блоком (в ней стоит курсор).
 */
function mdBlocks(lines, keep = -1) {
  const out = [], n = lines.length;
  let i = 0, list = []; // list — открытые уровни списка: { w, inner }
  const push = (type, e, o) => {
    const b = { type, s: i, e, ind: 0, lvl: 0, text: '', tight: out.length > 0 && out[out.length - 1].e === i };
    if (o) Object.assign(b, o);
    b.text = e - i === 1 ? lines[i] : lines.slice(i, e).join('\n');
    out.push(b); i = e;
  };
  if (n > 1 && /^---\s*$/.test(lines[0])) {
    let j = 1; while (j < n && !/^(?:---|\.\.\.)\s*$/.test(lines[j])) j++;
    if (j < n && (j === 1 || /^\s*(?:[^\s:#][^:]*:(?:\s|$)|#|-\s)/.test(lines[1]) || !lines[1].trim())) push('front', j + 1);
  }
  while (i < n) {
    const l = lines[i];
    if (!l.trim()) {
      let j = i; while (j < n && !lines[j].trim()) j++;
      const from = i, first = !out.length, last = j >= n;
      for (let k = from; k < j; k++) {
        const show = k === keep || (first && last) || (first ? k < j - 1 : last ? k > from : k > from && k < j - 1);
        if (show) { i = k; push('blank', k + 1, { tight: false }); }
      }
      i = j; continue;
    }
    const ws = /^[ \t]*/.exec(l)[0], w = mdIndentW(ws);
    const it = mdParseItem(l);
    if (it && (w < 4 || list.length)) {
      while (list.length && list[list.length - 1].w >= it.w) list.pop();
      if (list.length && it.w < list[list.length - 1].inner && it.w - list[list.length - 1].w < 2) list.pop();
      const lvl = list.length;
      list.push({ w: it.w, inner: it.inner });
      let j = i + 1;
      while (j < n && !mdInterrupts(lines, j) && !mdParseItem(lines[j]) && !(MD_FENCE_RE.test(lines[j]))) j++;
      push('item', j, { ind: it.ind, lvl, it }); continue;
    }
    // продолжение пункта после пустой строки: абзац, код, таблица с отступом
    let ind = 0, lvl = 0, src = lines;
    if (list.length && w >= 2) {
      while (list.length && list[list.length - 1].inner > w) list.pop();
      if (list.length) { lvl = list.length; ind = ws.length; let acc = 0, k = 0; const need = list[list.length - 1].inner; while (k < ws.length && acc < need) { acc += ws[k] === '\t' ? 4 : 1; k++; } ind = k; }
    } else list = [];
    if (!lvl) list = [];
    const at = ind ? k => mdCutIndent(lines[k], ind) : k => lines[k];
    const cur = at(i), o = { ind, lvl };
    let m;
    if ((m = MD_FENCE_RE.exec(cur)) && mdIndentW(m[1]) < 4) {
      const re = new RegExp('^[ \\t]*' + (m[2][0] === '`' ? '`' : '~') + '{' + m[2].length + ',}\\s*$');
      let j = i + 1; while (j < n && !re.test(lines[j])) j++;
      push('fence', Math.min(n, j + 1), Object.assign(o, { closed: j < n, lang: m[3].trim().split(/[\s{]/)[0].toLowerCase() })); continue;
    }
    if (w - mdIndentW(ws.slice(0, ind)) >= 4 && (!out.length || out[out.length - 1].e < i || out[out.length - 1].type !== 'para')) {
      let j = i + 1, end = j;
      while (j < n && (!lines[j].trim() || mdIndentW(/^[ \t]*/.exec(at(j))[0]) >= 4)) { if (lines[j].trim()) end = j + 1; j++; }
      push('code', end, o); continue;
    }
    if (MD_HR_RE.test(cur)) { push('hr', i + 1, o); continue; }
    if ((m = MD_HEAD_RE.exec(cur))) { push('head', i + 1, Object.assign(o, { level: m[1].length })); continue; }
    const c = cur.trimStart()[0];
    if (c === '$' && (m = mdSpanEnd(lines, i, '$$'))) { push('math', m, o); continue; }
    if (c === '%' && (m = mdSpanEnd(lines, i, '%%'))) { push('comment', m, o); continue; }
    if (c === '>') {
      let j = i + 1; while (j < n && (/^\s{0,3}>/.test(at(j)) || !mdInterrupts(lines, j) && !/^ {0,3}>\s*$/.test(at(j - 1)))) j++;
      const cm = MD_CALLOUT_RE.exec(cur);
      push('quote', j, Object.assign(o, cm ? { callout: cm[1].toLowerCase() } : null)); continue;
    }
    if (c === '[' && MD_FOOT_RE.test(cur)) {
      let j = i + 1; while (j < n && !mdInterrupts(lines, j)) j++;
      push('footdef', j, Object.assign(o, { id: MD_FOOT_RE.exec(cur)[1] })); continue;
    }
    if (c === '[' && MD_LINKDEF_RE.test(cur)) { push('linkdef', i + 1, o); continue; }
    if (c === '<' && MD_HTML_RE.test(cur)) {
      let j = i + 1;
      if (/^\s*<!--/.test(cur)) { j = i; while (j < n && !lines[j].includes('-->')) j++; j = j < n ? j + 1 : i + 1; }
      else while (j < n && lines[j].trim()) j++;
      push('html', j, o); continue;
    }
    if (mdIsTableAt(lines, i)) {
      let j = i + 2; while (j < n && lines[j].trim() && (lines[j].includes('|') || !mdInterrupts(lines, j)) && !MD_FENCE_RE.test(lines[j])) j++;
      push('table', j, o); continue;
    }
    let j = i + 1, setext = 0;
    while (j < n) {
      if (/^ {0,3}=+\s*$/.test(lines[j])) { setext = 1; j++; break; }
      if (/^ {0,3}-+\s*$/.test(lines[j]) && !lvl) { setext = 2; j++; break; }
      if (mdInterrupts(lines, j)) break;
      j++;
    }
    push(setext ? 'head' : 'para', j, setext ? Object.assign(o, { level: setext, setext: true }) : o);
  }
  return out;
}
/** Убрать до ind символов отступа */
function mdCutIndent(line, ind) { let k = 0; while (k < ind && (line[k] === ' ' || line[k] === '\t')) k++; return line.slice(k); }
/** Номер блока, которому принадлежит строка (или ближайшего выше); -1 — выше всех */
function mdBlockAt(blocks, line) {
  let a = 0, b = blocks.length - 1, r = -1;
  while (a <= b) { const m = (a + b) >> 1; if (blocks[m].s <= line) { r = m; a = m + 1; } else b = m - 1; }
  return r;
}

/* ---------- Разметка внутри строки ---------- */
const MDF = { B: 1, I: 2, S: 4, H: 8, C: 16, L: 32, U: 64, T: 128, M: 256, K: 512, X: 1024 };
const MDF_CLS = [['b', 1], ['i', 2], ['s', 4], ['h', 8], ['c', 16], ['l', 32], ['u', 64], ['t', 128], ['m', 256], ['k', 512], ['x', 1024]];
/** Флаги оформления каждого символа: жирный, курсив, код, ссылка, служебный знак (K), адрес (U), комментарий (X) */
function mdInlineFlags(text, F = new Uint16Array(text.length), a = 0, b = text.length, base = 0) {
  const fill = (s, e, f) => { for (let k = s; k < e; k++) F[k] |= f; };
  const word = ch => ch !== undefined && /[\p{L}\p{N}_]/u.test(ch);
  if (base) fill(a, b, base);
  let i = a, m;
  const rest = () => text.slice(i, b);
  while (i < b) {
    const c = text[i];
    if (c === '\\' && i + 1 < b && /[!-/:-@[-`{-~]/.test(text[i + 1])) { F[i] |= MDF.K; i += 2; continue; }
    if (c === '`') {
      let k = i; while (k < b && text[k] === '`') k++;
      const q = text.slice(i, k);
      let e = k;
      while ((e = text.indexOf(q, e)) >= 0 && e < b && (text[e + q.length] === '`' || text[e - 1] === '`')) { while (text[e] === '`') e++; }
      if (e > 0 && e < b) { fill(i, k, MDF.K | MDF.C); fill(k, e, MDF.C); fill(e, e + q.length, MDF.K | MDF.C); i = e + q.length; } else i = k;
      continue;
    }
    if (c === '%' && text[i + 1] === '%') { const e = text.indexOf('%%', i + 2); if (e > 0 && e < b) { fill(i, e + 2, MDF.X); i = e + 2; continue; } i += 2; continue; }
    if (c === '$') {
      if ((m = /^\$\$([^$\n]+?)\$\$/.exec(rest())) || (m = /^\$(?![\s$])((?:\\.|[^\\$\n])*?[^\s\\$]|\\.)\$(?!\d)/.exec(rest()))) {
        const d = m[0].startsWith('$$') ? 2 : 1;
        fill(i, i + d, MDF.K); fill(i + d, i + m[0].length - d, MDF.M); fill(i + m[0].length - d, i + m[0].length, MDF.K); i += m[0].length; continue;
      }
      i++; continue;
    }
    if ((c === '[' || c === '!' && text[i + 1] === '[') && (m = /^(!?)\[\[([^[\]\n]+?)\]\]/.exec(rest()))) {
      const s = i + m[1].length + 2, e = i + m[0].length - 2, bar = m[2].indexOf('|');
      fill(i, s, MDF.K); fill(e, e + 2, MDF.K);
      if (m[1]) fill(s, e, MDF.U); else if (bar >= 0) { fill(s, s + bar, MDF.U); F[s + bar] |= MDF.K; fill(s + bar + 1, e, MDF.L); } else fill(s, e, MDF.L);
      i += m[0].length; continue;
    }
    if (c === '[' && (m = /^\[\^[^\]\s]+\]/.exec(rest()))) { fill(i, i + m[0].length, MDF.T); i += m[0].length; continue; }
    if (c === '[' || c === '!' && text[i + 1] === '[') {
      const img = c === '!', s = i + (img ? 2 : 1);
      let d = 1, k = s; while (k < b && d) { if (text[k] === '\\') k++; else if (text[k] === '[') d++; else if (text[k] === ']') d--; k++; }
      if (!d && text[k] === '(') {
        let p = 1, e = k + 1; while (e < b && p) { if (text[e] === '\\') e++; else if (text[e] === '(') p++; else if (text[e] === ')') p--; e++; }
        if (!p) {
          fill(i, s, MDF.K); fill(k - 1, k + 1, MDF.K); fill(k + 1, e - 1, MDF.U); fill(e - 1, e, MDF.K);
          if (img) fill(s, k - 1, MDF.U); else mdInlineFlags(text, F, s, k - 1, base | MDF.L);
          i = e; continue;
        }
      }
      i++; continue;
    }
    if (c === '<') {
      if ((m = /^<(?:https?:\/\/|mailto:)[^\s<>]+>/i.exec(rest()))) { F[i] |= MDF.K; fill(i + 1, i + m[0].length - 1, MDF.L); F[i + m[0].length - 1] |= MDF.K; i += m[0].length; continue; }
      if ((m = /^(?:<\/?[a-z][\w-]*(?:\s[^<>]*)?\/?>|<!--[\s\S]*?-->)/i.exec(rest()))) { fill(i, i + m[0].length, MDF.K); i += m[0].length; continue; }
      i++; continue;
    }
    if (c === 'h' && !word(text[i - 1]) && (m = /^https?:\/\/[^\s<>)\]]*[^\s<>)\].,;:!?'"*_~]/.exec(rest()))) { fill(i, i + m[0].length, MDF.L); i += m[0].length; continue; }
    if (c === '#' && (i === a || /[\s(]/.test(text[i - 1])) && (m = /^#[\p{L}\p{N}_/-]*[\p{L}_][\p{L}\p{N}_/-]*/u.exec(rest()))) { fill(i, i + m[0].length, MDF.T); i += m[0].length; continue; }
    if (c === '*' || c === '_' || c === '~' || c === '=') {
      let k = i; while (k < b && text[k] === c) k++;
      let len = k - i;
      if ((c === '~' || c === '=') && len !== 2 || len > 3) { i = k; continue; }
      const open = k < b && !/\s/.test(text[k]) && !(c === '_' && word(text[i - 1]));
      let e = -1;
      if (open) for (let j = k + 1; j < b; j++) {
        if (text[j] === '\\') { j++; continue; }
        if (text[j] === '`') { const z = text.indexOf('`', j + 1); if (z > 0 && z < b) { j = z; continue; } }
        if (text[j] !== c) continue;
        let q = j; while (q < b && text[q] === c) q++;
        const run = q - j;
        if (!/\s/.test(text[j - 1]) && !(c === '_' && word(text[q])) && (run === len || run > len && (len === 1 ? run === 3 : true) || run === 3 && len === 3)) { e = run > len ? q - len : j; break; }
        j = q - 1;
      }
      if (e > 0) {
        const f = c === '~' ? MDF.S : c === '=' ? MDF.H : len === 1 ? MDF.I : len === 2 ? MDF.B : MDF.B | MDF.I;
        fill(i, k, MDF.K | base); fill(e, e + len, MDF.K | base);
        mdInlineFlags(text, F, k, e, base | f);
        i = e + len; continue;
      }
      i = k; continue;
    }
    i++;
  }
  return F;
}
const MD_BLOCK_PLAIN = new Set(['fence', 'code', 'math', 'front', 'comment', 'html']);
/** Флаги для всего блока: служебные знаки начала строки + разметка внутри */
function mdBlockFlags(type, text) {
  const F = new Uint16Array(text.length);
  const mark = (s, e, f) => { for (let k = s; k < e; k++) F[k] |= f; };
  if (type === 'fence') {
    const nl = text.indexOf('\n'); mark(0, nl < 0 ? text.length : nl, MDF.K);
    const last = text.lastIndexOf('\n'); if (last > 0 && /^\s*(?:`{3,}|~{3,})\s*$/.test(text.slice(last + 1))) mark(last + 1, text.length, MDF.K);
    return F;
  }
  if (type === 'comment') { mark(0, text.length, MDF.X); return F; }
  if (type === 'math') { for (const m of text.matchAll(/\$\$/g)) mark(m.index, m.index + 2, MDF.K); for (let k = 0; k < F.length; k++) if (!F[k]) F[k] = MDF.M; return F; }
  if (type === 'front') { let p = 0; for (const l of text.split('\n')) { const m = /^(?:---|\.\.\.)\s*$/.test(l) ? l.length : 0; if (m) mark(p, p + m, MDF.K); else { const k = /^\s*[^\s:#-][^:]*:/.exec(l); if (k) mark(p, p + k[0].length, MDF.T); } p += l.length + 1; } return F; }
  if (type === 'code' || type === 'hr') { if (type === 'hr') mark(0, text.length, MDF.K); return F; }
  let p = 0, first = true, start = 0;
  // разметка может переходить через перенос строки внутри абзаца — разбираем блок целиком, знаки начала строк ставим поверх
  const lines = text.split('\n'), pre = [];
  for (const l of lines) {
    let m, k = 0;
    if (type === 'head' && first && (m = MD_HEAD_RE.exec(l))) k = m[0].length;
    else if (type === 'head' && !first && /^ {0,3}(?:=+|-+)\s*$/.test(l)) k = l.length;
    else if (type === 'item' && first && (m = mdParseItem(l))) k = m.content;
    else if (type === 'quote' && (m = /^ {0,3}(?:>[ \t]?)+/.exec(l))) { k = m[0].length; const co = first && /^\[![\p{L}\w-]+\][+-]?/u.exec(l.slice(k)); if (co) { pre.push([p, k]); mark(p + k, p + k + co[0].length, MDF.T); start = p + k + co[0].length; p += l.length + 1; first = false; continue; } const q = mdParseItem(l.slice(k)); if (q) k += q.content; else if ((m = MD_HEAD_RE.exec(l.slice(k)))) k += m[0].length; }
    else if (type === 'footdef' && first && (m = MD_FOOT_RE.exec(l))) k = m[0].length;
    pre.push([p, k]); p += l.length + 1; first = false;
  }
  if (type === 'table') { for (let i = 0; i < text.length; i++) if (text[i] === '|' && text[i - 1] !== '\\') F[i] |= MDF.K; if (lines[1]) { const s = lines[0].length + 1; mark(s, s + lines[1].length, MDF.K); } }
  if (pre.length === 1) { mdInlineFlags(text, F, Math.max(start, pre[0][1]), text.length); mark(0, pre[0][1], MDF.K); return F; }
  if (type === 'quote' || type === 'table') { pre.forEach(([s, k], i) => { const a = Math.max(start, s + k), e = s + lines[i].length; if (a < e) mdInlineFlags(text, F, a, e); }); } else mdInlineFlags(text, F, Math.max(start, pre[0][1]), text.length);
  for (const [s, k] of pre) if (k) { for (let j = s; j < s + k; j++) F[j] = MDF.K; }
  return F;
}
/** Блок → HTML слоя подсветки: каждый символ исходника на месте, меняется только оформление */
function mdHighlightHtml(type, text) {
  const F = mdBlockFlags(type, text);
  let out = '', i = 0;
  while (i < text.length) {
    let j = i + 1; while (j < text.length && F[j] === F[i]) j++;
    const s = escHtml(text.slice(i, j));
    if (F[i]) { let c = ''; for (const [n, f] of MDF_CLS) if (F[i] & f) c += (c ? ' ' : '') + 'mh-' + n; out += `<span class="${c}">${s}</span>`; } else out += s;
    i = j;
  }
  return out;
}
/** Место в исходнике блока по тексту, который на экране левее курсора */
function mdSourceOffset(type, text, shown) {
  if (type === 'fence') { const nl = text.indexOf('\n'); return nl < 0 ? text.length : Math.min(text.length, nl + 1 + shown.length); }
  if (MD_BLOCK_PLAIN.has(type) && type !== 'html') return Math.min(text.length, shown.length);
  const F = mdBlockFlags(type, text), hidden = MDF.K | MDF.U | MDF.X;
  const vis = [];
  for (let i = 0; i < text.length; i++) if (!(F[i] & hidden)) vis.push(i);
  if (type === 'quote' && MD_CALLOUT_RE.test(text.split('\n')[0])) { let k = 0; while (k < vis.length && F[vis[k]] & MDF.T) k++; vis.splice(0, k); }
  let p = 0;
  const ws = ch => /\s/.test(ch);
  for (const ch of shown) {
    if (ws(ch)) { while (p < vis.length && ws(text[vis[p]])) p++; continue; }
    let q = p; while (q < vis.length && q < p + 80 && text[vis[q]] !== ch) q++;
    if (q < vis.length && text[vis[q]] === ch) p = q + 1;
  }
  if (p > 0) return vis[p - 1] + 1;
  return vis.length ? vis[0] : text.length;
}
/** Ссылка под курсором: { kind: 'wiki'|'url', target, s, e } */
function mdLinkAt(line, col) {
  const hit = m => col >= m.index && col <= m.index + m[0].length;
  for (const m of line.matchAll(/!?\[\[([^[\]\n]+?)\]\]/g)) if (hit(m)) return { kind: 'wiki', target: m[1].split('|')[0].trim(), s: m.index, e: m.index + m[0].length };
  for (const m of line.matchAll(/!?\[(?:[^[\]]|\[[^\]]*\])*\]\(\s*<?([^\s()<>]*(?:\([^\s()]*\)[^\s()<>]*)*)>?[^)]*\)/g)) if (hit(m) && m[1]) return { kind: 'url', target: m[1], s: m.index, e: m.index + m[0].length };
  for (const m of line.matchAll(/https?:\/\/[^\s<>)\]]*[^\s<>)\].,;:!?'"*_~]/g)) if (hit(m)) return { kind: 'url', target: m[0], s: m.index, e: m.index + m[0].length };
  return null;
}

/* ---------- Списки, цитаты ---------- */
/** Строка внутри блока кода, формулы или свойств (там списки не продолжаются) */
function mdInCode(lines, l) {
  let f = null, i = 0;
  if (/^---\s*$/.test(lines[0] || '')) { let j = 1; while (j < lines.length && !/^(?:---|\.\.\.)\s*$/.test(lines[j])) j++; if (j < lines.length) { if (l <= j) return true; i = j + 1; } }
  for (; i < l; i++) { const m = /^\s*(`{3,}|~{3,})/.exec(lines[i]); if (!m) continue; if (!f) f = m[1]; else if (m[1][0] === f[0] && m[1].length >= f.length) f = null; }
  return !!f;
}
/** Перенумеровать нумерованный список вокруг строки l; reset — строка, с которой начинается новый список */
function mdRenumber(lines, l, reset = -1) {
  let a = l; while (a > 0 && (lines[a - 1].trim() ? mdParseItem(lines[a - 1]) || /^\s/.test(lines[a - 1]) || mdParseItem(lines[a]) == null : a > 1 && (mdParseItem(lines[a - 2]) || /^\s+\S/.test(lines[a - 2])))) a--;
  const st = [];
  for (let i = a; i < lines.length; i++) {
    const t = lines[i];
    if (!t.trim()) { if (i > l && !(lines[i + 1] && (mdParseItem(lines[i + 1]) || /^\s/.test(lines[i + 1])))) break; continue; }
    const it = mdParseItem(t);
    if (!it) { if (i > l && !/^\s/.test(t) && !lines[i - 1].trim()) break; continue; }
    while (st.length && st[st.length - 1].w > it.w + 1) st.pop();
    let top = st[st.length - 1];
    if (!top || it.w > top.w + 1) { top = { w: it.w, next: it.ordered ? (i === reset ? 1 : it.num) : null, ordered: it.ordered }; st.push(top); }
    else if (top.ordered !== it.ordered) { top.ordered = it.ordered; top.next = it.ordered ? (i === reset ? 1 : it.num) : null; }
    if (it.ordered) {
      if (it.num !== top.next) lines[i] = t.slice(0, it.ind) + top.next + it.delim + t.slice(it.ind + it.marker.length);
      top.next++;
    }
  }
}
/** Enter в списке или цитате. null — обычный перенос. own — строка пункта (если курсор в его продолжении).
    para — после выхода из списка оставлять пустую строку, чтобы новый текст стал абзацем */
function mdEnter(lines, l, c, { own = l, para = false } = {}) {
  const line = lines[l];
  const q = /^ {0,3}(?:>[ \t]?)+/.exec(line);
  const pre = q ? q[0] : '';
  if (q && c < pre.length) return null;
  const body = line.slice(pre.length), it = mdParseItem(own === l ? body : lines[own]);
  const out = lines.slice();
  if (!it) {
    if (!q) return null;
    if (!body.trim()) { // пустая строка цитаты — выход на уровень вверх
      const up = pre.replace(/>[ \t]?$/, '');
      if (up.trim()) { out[l] = up; return { lines: out, at: [l, up.length] }; }
      const before = para && l > 0 && lines[l - 1].trim(), after = para && lines[l + 1] && lines[l + 1].trim();
      out.splice(l, 1, ...(before ? [''] : []), '', ...(after ? [''] : []));
      return { lines: out, at: [l + (before ? 1 : 0), 0] };
    }
    const p = pre.replace(/>$/, '> ');
    out.splice(l, 1, line.slice(0, c), p + line.slice(c).trimStart());
    return { lines: out, at: [l + 1, p.length] };
  }
  if (own === l && c < pre.length + it.content) return null;
  if (own === l && !body.slice(it.content).trim()) { // пустой пункт — выход из списка
    const up = it.ind > 0 && !pre ? mdIndentItems(lines, l, l, -1) : null;
    if (up) return { lines: up.lines, at: [l, up.lines[l].length] };
    if (it.ind > 0 && !pre) return { lines: Object.assign(out, { [l]: body.slice(it.ind) }), at: [l, line.length - it.ind] };
    if (pre) { out[l] = pre; return { lines: out, at: [l, pre.length] }; }
    const before = para && l > 0 && lines[l - 1].trim(), after = para && lines[l + 1] && lines[l + 1].trim();
    out.splice(l, 1, ...(before ? [''] : []), '', ...(after ? [''] : []));
    const at = l + (before ? 1 : 0), k = at + (after ? 2 : 1), next = it.ordered && out[k] != null && mdParseItem(out[k]);
    if (next && next.ordered && next.w === it.w) { out[k] = out[k].slice(0, next.ind) + it.num + out[k].slice(next.ind + next.marker.length - 1); mdRenumber(out, k); } // остаток списка продолжает счёт
    return { lines: out, at: [at, 0] };
  }
  let num = it.num, same = false;
  if (it.ordered) {
    const near = k => { const x = lines[k] != null && mdParseItem(lines[k].slice(pre.length)); return x && x.ordered && x.w === it.w ? x.num : null; };
    same = near(own - 1) === it.num || near(own + 1) === it.num;
    num = same ? it.num : it.num + 1;
  }
  const lead = pre + (own === l ? body : lines[own]).slice(0, it.ind) + (it.ordered ? num + it.delim : it.marker) + it.gap + (it.task != null ? '[ ] ' : '');
  out.splice(l, 1, line.slice(0, c).replace(/[ \t]+$/, m => c <= pre.length + it.content ? m : ''), lead + line.slice(c).trimStart());
  if (it.ordered && !same && !pre) mdRenumber(out, l + 1);
  return { lines: out, at: [l + 1, lead.length] };
}
/** Последняя строка пункта вместе с вложенными */
function mdItemEnd(lines, l) {
  const w = mdParseItem(lines[l]).w;
  let e = l + 1;
  for (let i = l + 1; i < lines.length; i++) {
    if (!lines[i].trim()) { if (!(lines[i + 1] && mdIndentW(/^[ \t]*/.exec(lines[i + 1])[0]) > w + 1 && lines[i + 1].trim())) break; continue; }
    const it = mdParseItem(lines[i]);
    if (it ? it.w <= w : mdIndentW(/^[ \t]*/.exec(lines[i])[0]) <= w && !lines[i - 1].trim()) break;
    e = i + 1;
  }
  return e;
}
/** Tab / Shift+Tab: вложенность пунктов a..b (вместе с их подпунктами). null — нечего делать */
function mdIndentItems(lines, a, b, dir) {
  const it = mdParseItem(lines[a]);
  if (!it) return null;
  let target = null;
  for (let i = a - 1; i >= 0; i--) {
    const p = mdParseItem(lines[i]);
    if (!p) { if (lines[i].trim() && !/^\s/.test(lines[i]) && !(lines[i - 1] || '').trim()) break; continue; }
    if (dir > 0) { if (p.w <= it.w + 1) { if (p.w > it.w - 2) target = p.inner; break; } } else if (p.w < it.w - 1) { target = p.w; break; }
  }
  if (target == null) { if (dir > 0 || !it.w) return null; target = 0; }
  const d = target - it.w;
  if (!d) return null;
  let e = b + 1;
  for (let i = a; i <= b; i++) if (mdParseItem(lines[i])) e = Math.max(e, mdItemEnd(lines, i));
  const out = lines.slice();
  for (let i = a; i < e; i++) {
    const l = lines[i]; if (!l.trim()) continue;
    const ws = /^[ \t]*/.exec(l)[0], w = Math.max(0, mdIndentW(ws) + d);
    if (!mdParseItem(l) && !ws) continue;
    out[i] = ' '.repeat(w) + l.slice(ws.length);
  }
  mdRenumber(out, a, dir > 0 && !mdHasSiblingAbove(out, a) ? a : -1);
  return { lines: out, at: [a, 0] };
}
function mdHasSiblingAbove(lines, l) {
  const w = mdParseItem(lines[l]).w;
  for (let i = l - 1; i >= 0; i--) { const p = mdParseItem(lines[i]); if (!p) { if (!lines[i].trim() || /^\s/.test(lines[i])) continue; return false; } if (Math.abs(p.w - w) < 2) return true; if (p.w < w) return false; }
  return false;
}
/** Строка без маркера списка, заголовка, цитаты */
function mdStripPrefix(line) {
  const it = mdParseItem(line);
  if (it) return line.slice(it.content);
  return line.replace(/^\s*(?:#{1,6}[ \t]+|>[ \t]?)?/, '');
}
/** Склеить строку b с концом строки a (Backspace в начале блока, Delete в конце) */
function mdJoin(lines, a, b) {
  const out = lines.slice(), left = lines[a].replace(/[ \t]+$/, ''), right = mdStripPrefix(lines[b]);
  const sp = left && right && !mdParseItem(left + ' ') && /\S$/.test(lines[a]) ? '' : lines[a].slice(left.length);
  out.splice(a, b - a + 1, left + sp + right);
  if (mdParseItem(out[a])) mdRenumber(out, a);
  return { lines: out, at: [a, (left + sp).length] };
}
/** Заголовок, список, чек-лист, цитата на строках (повторный вызов снимает) */
function mdPrefixLines(lines, kind) {
  const re = { h: /^\s{0,3}#{1,6}\s+/, ul: /^(\s*)[-*+]\s+(?!\[[ xX]\]\s)/, ol: /^(\s*)\d+[.)]\s+/, task: /^(\s*)[-*+]\s+\[[ xX]\]\s+/, quote: /^\s*>\s?/ };
  if (/^h\d$/.test(kind)) {
    const lvl = +kind[1], pre = '#'.repeat(lvl) + ' ';
    return lines.map(l => {
      const m = /^\s{0,3}(#{1,6})\s+/.exec(l);
      if (m && m[1].length === lvl) return l.replace(re.h, '');
      return !l.trim() && lines.length > 1 ? l : pre + (m ? l.replace(re.h, '') : mdParseItem(l) ? mdStripPrefix(l) : l);
    });
  }
  const r = re[kind], all = lines.some(l => l.trim()) && lines.filter(l => l.trim()).every(l => r.test(l));
  let n = 1;
  return lines.map(l => {
    if (!l.trim() && lines.length > 1) return l;
    if (all) return kind === 'quote' ? l.replace(r, '') : l.replace(r, '$1');
    if (kind === 'quote') return '> ' + l;
    const ind = /^\s*/.exec(l)[0];
    const body = l.replace(re.task, '$1').replace(re.ul, '$1').replace(re.ol, '$1').replace(re.quote, '').replace(re.h, '').trimStart();
    return ind + { ul: '- ', ol: (n++) + '. ', task: '- [ ] ' }[kind] + body;
  });
}
/** k-й флажок чек-листа начиная со строки s: [строка, столбец] знака внутри [ ] */
function mdTaskAt(lines, s, k) {
  let n = -1;
  for (let i = s; i < lines.length; i++) {
    const q = /^\s*(?:>\s?)*/.exec(lines[i])[0].replace(/[ \t]+$/, m => m.startsWith(' ') && !lines[i].includes('>') ? '' : m);
    const pre = lines[i].includes('>') && /^\s*>/.test(lines[i]) ? q.length : 0;
    const it = mdParseItem(lines[i].slice(pre));
    if (it && it.task != null && ++n === k) return [i, pre + it.taskAt];
  }
  return null;
}

/* ---------- Таблицы ---------- */
/** Строки таблицы → { cells: [[…]], align: ['l'|'c'|'r'|''] }; cells[0] — шапка */
function mdParseTable(lines) {
  const rows = lines.map(mdSplitRow), cols = Math.max(...rows.map(r => r.length)); // ячейки сверх шапки не теряются: шапка расширяется
  const align = rows[1].map(c => c.startsWith(':') && c.endsWith(':') && c.length > 1 ? 'c' : c.endsWith(':') ? 'r' : c.startsWith(':') ? 'l' : '');
  const fit = r => { const x = r.slice(); while (x.length < cols) x.push(''); return x; };
  return { cells: [rows[0], ...rows.slice(2)].map(fit), align: fit(align) };
}
function mdTableLines(t) {
  const sep = t.align.map(a => ({ l: ':--', c: ':-:', r: '--:' }[a] || '---'));
  const row = r => '| ' + r.map(c => c || ' ').join(' | ') + ' |';
  return mdFormatTable([row(t.cells[0]), row(sep), ...t.cells.slice(1).map(row)]);
}
/** Правка таблицы: op — 'rowAdd','rowDel','rowMove','colAdd','colDel','colMove','align'. Возвращает новую таблицу и ячейку */
function mdTableEdit(t, op, r, c, arg) {
  const cells = t.cells.map(x => x.slice()), align = t.align.slice(), cols = align.length;
  if (op === 'rowAdd') { const at = Math.max(1, r + (arg === 'before' ? 0 : 1)); cells.splice(at, 0, new Array(cols).fill('')); r = at; }
  else if (op === 'rowDel') { if (r === 0) { if (cells.length < 2) return null; cells.shift(); } else cells.splice(r, 1); r = Math.min(r, cells.length - 1); }
  else if (op === 'rowMove') { const to = r + arg; if (r < 1 || to < 1 || to >= cells.length) return null; [cells[r], cells[to]] = [cells[to], cells[r]]; r = to; }
  else if (op === 'colAdd') { const at = c + (arg === 'before' ? 0 : 1); for (const x of cells) x.splice(at, 0, ''); align.splice(at, 0, ''); c = at; }
  else if (op === 'colDel') { if (cols < 2) return null; for (const x of cells) x.splice(c, 1); align.splice(c, 1); c = Math.min(c, cols - 2); }
  else if (op === 'colMove') { const to = c + arg; if (to < 0 || to >= cols) return null; for (const x of cells) [x[c], x[to]] = [x[to], x[c]]; [align[c], align[to]] = [align[to], align[c]]; c = to; }
  else if (op === 'align') align[c] = align[c] === arg ? '' : arg;
  else return null;
  return { cells, align, r, c };
}
const mdCellToText = s => s.replace(/\\\|/g, '|').replace(/<br\s*\/?>/gi, '\n');
const mdTextToCell = s => s.replace(/\\\|/g, '|').replace(/\|/g, '\\|').replace(/\r\n|\r|\n/g, '<br>');
/** Текст с табуляцией (Excel, Google Таблицы) → строки ячеек или null */
function mdParseTsv(text) {
  if (!text.includes('\t')) return null;
  const rows = [[]]; let cur = '', q = false;
  const s = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"' && !cur && /"(?:[^"]|"")*"(?=[\t\n]|$)/y.test(s.slice(i))) { q = true; continue; }
    if (ch === '\t') { rows[rows.length - 1].push(cur); cur = ''; } else if (ch === '\n') { rows[rows.length - 1].push(cur); cur = ''; rows.push([]); } else cur += ch;
  }
  rows[rows.length - 1].push(cur);
  const cols = rows[0].length;
  if (rows.every(r => !r[0])) return null; // код с отступом, а не таблица
  return cols > 1 && rows.every(r => r.length === cols || r.length === 1 && !r[0]) ? rows.filter(r => r.length === cols) : null;
}
function mdTableFromRows(rows) {
  const cells = rows.map(r => r.map(c => mdTextToCell(c.trim())));
  const num = /^[-+]?\d[\d\s .,]*%?$/;
  const align = cells[0].map((_, c) => { const v = cells.slice(1).map(r => r[c]).filter(Boolean); return v.length && v.every(x => num.test(x)) ? 'r' : ''; });
  return mdTableLines({ cells, align }).join('\n');
}

/* ---------- HTML из буфера обмена → Markdown ---------- */
const MD_HTML_ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', laquo: '«', raquo: '»', hellip: '…', bull: '•', copy: '©', reg: '®', trade: '™', times: '×', rarr: '→', larr: '←' };
const mdDecodeEnt = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) || 32) : MD_HTML_ENT[e] || m);
/** Небольшое дерево HTML: { tag, attrs, kids } | строка */
function mdHtmlTree(html) {
  const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'col', 'wbr', 'source', 'area', 'base', 'embed']);
  const CLOSES = { li: ['li'], tr: ['tr', 'td', 'th'], td: ['td', 'th'], th: ['td', 'th'], p: ['p'], option: ['option'], dt: ['dt', 'dd'], dd: ['dt', 'dd'] };
  const root = { tag: '', attrs: '', kids: [] }, st = [root];
  const s = html.replace(/<!--[\s\S]*?-->|<!doctype[^>]*>|<\?[\s\S]*?\?>|<(style|script|head|title|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, '');
  const re = /<(\/?)([a-z][\w:-]*)((?:[^<>"']|"[^"]*"|'[^']*')*)>/gi;
  let p = 0, m;
  const top = () => st[st.length - 1];
  const text = t => { if (t) top().kids.push(mdDecodeEnt(t)); };
  while ((m = re.exec(s))) {
    text(s.slice(p, m.index)); p = re.lastIndex;
    const tag = m[2].toLowerCase();
    if (m[1]) { const k = st.map(x => x.tag).lastIndexOf(tag); if (k > 0) st.length = k; continue; }
    if (CLOSES[tag] && CLOSES[tag].includes(top().tag)) st.pop();
    if (tag === 'tr' && top().tag === 'tr') st.pop();
    const node = { tag, attrs: m[3], kids: [] };
    top().kids.push(node);
    if (!VOID.has(tag) && !/\/$/.test(m[3])) st.push(node);
  }
  text(s.slice(p));
  return root;
}
function mdHtmlAttr(node, name) { const m = new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i').exec(node.attrs); return m ? mdDecodeEnt(m[1] || m[2] || m[3] || '') : ''; }
/** HTML → Markdown; null — оформления нет, лучше вставить обычный текст */
function mdFromHtml(html) {
  if (!html || html.length > 3e6) return null;
  const frag = /<!--StartFragment-->([\s\S]*?)<!--EndFragment-->/i.exec(html);
  if (frag && !/<table/i.test(html) && !/^\s*<(?:td|tr|li)/i.test(frag[1])) html = frag[1];
  if (!/<(?:h[1-6]|ul|ol|li|table|a|strong|b|em|i|img|blockquote|pre|code|del|s|mark|hr)\b/i.test(html) && !/font-(?:weight|style)\s*:\s*(?:bold|[6-9]00|italic)/i.test(html)) return null;
  if (/^\s*(?:<meta[^>]*>)?\s*<div[^>]*font-family:[^"]*(?:consolas|menlo|monaco|courier|monospace)/i.test(html)) return null; // код из редактора
  const BLOCK = new Set(['p', 'div', 'section', 'article', 'main', 'header', 'footer', 'aside', 'figure', 'figcaption', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'table', 'blockquote', 'pre', 'hr', 'dl', 'dt', 'dd', 'body', 'html', 'address', 'details', 'summary']);
  const plain = n => typeof n === 'string' ? n : n.tag === 'br' ? '\n' : n.kids.map(plain).join('');
  const wrap = (s, m) => { const t = s.trim(); if (!t) return s; if (t.startsWith(m) && t.endsWith(m) && t.length > 2 * m.length) return s; return /^\s*/.exec(s)[0] + m + t + m + /\s*$/.exec(s)[0]; };
  const isBlock = n => typeof n !== 'string' && (BLOCK.has(n.tag) || n.kids.some(isBlock) && !['td', 'th'].includes(n.tag));
  const inline = n => {
    if (typeof n === 'string') return n.replace(/[\s ]+/g, ' ').replace(/([\\`*[\]<])/g, (m, c) => c === '*' || c === '`' || c === '<' ? '\\' + c : c);
    const kids = () => n.kids.map(inline).join('');
    const st = mdHtmlAttr(n, 'style').toLowerCase();
    switch (n.tag) {
      case 'br': return '  \n';
      case 'strong': case 'b': return /font-weight:\s*(?:normal|[1-5]00)/.test(st) ? kids() : wrap(kids(), '**');
      case 'em': case 'i': return /font-style:\s*normal/.test(st) ? kids() : wrap(kids(), '*');
      case 'del': case 's': case 'strike': return wrap(kids(), '~~');
      case 'mark': return wrap(kids(), '==');
      case 'code': case 'kbd': case 'samp': case 'tt': { const t = plain(n).replace(/\s+/g, ' ').trim(); return t ? (t.includes('`') ? '`` ' + t + ' ``' : '`' + t + '`') : ''; }
      case 'img': { const src = mdHtmlAttr(n, 'src'); return !src || /^(?:data:|file:|blob:)/i.test(src) ? '' : `![${mdHtmlAttr(n, 'alt').replace(/[[\]\n]/g, ' ').trim()}](${src.replace(/\s/g, '%20')})`; }
      case 'input': return /checkbox/i.test(mdHtmlAttr(n, 'type')) ? (/\bchecked\b/i.test(n.attrs) ? '[x] ' : '[ ] ') : '';
      case 'a': {
        const t = kids().replace(/\s*\n\s*/g, ' '), h = mdHtmlAttr(n, 'href');
        if (!h || !t.trim() || /^(?:javascript|file|about):/i.test(h)) return t;
        if (h.startsWith('#') && !/\w/.test(h.slice(1))) return t;
        return t.trim() === h ? h : /^\s*/.exec(t)[0] + `[${t.trim()}](${h.replace(/\s/g, '%20').replace(/\)/g, '%29')})` + /\s*$/.exec(t)[0];
      }
      case 'span': case 'font': { let t = kids(); if (/font-weight:\s*(?:bold|[6-9]00)/.test(st)) t = wrap(t, '**'); if (/font-style:\s*italic/.test(st)) t = wrap(t, '*'); if (/text-decoration[^;]*line-through/.test(st)) t = wrap(t, '~~'); return t; }
      default: return kids();
    }
  };
  const tidy = s => s.replace(/[ \t]+\n/g, m => m.length > 2 ? '  \n' : '\n').replace(/\n[ \t]+/g, '\n').replace(/^\s+|\s+$/g, '').replace(/^(\d+)([.)] )/gm, '$1\\$2').replace(/^([-+#>])(?= )/gm, '\\$1');
  /** Узлы → блоки; соседние строчные узлы собираются в абзац */
  const blocks = nodes => {
    const res = []; let run = '';
    const flush = () => { const t = tidy(run); if (t) res.push(t); run = ''; };
    for (const n of nodes) { if (isBlock(n)) { flush(); res.push(...block(n)); } else run += inline(n); }
    flush();
    return res;
  };
  const list = (n, ordered) => {
    let k = parseInt(mdHtmlAttr(n, 'start'), 10) || 1; const out = [];
    for (const li of n.kids) {
      if (typeof li === 'string') continue;
      if (li.tag === 'ul' || li.tag === 'ol') { out.push(list(li, li.tag === 'ol').replace(/^/gm, '  ')); continue; } // вложенный список рядом с пунктами (Google Документы)
      if (li.tag !== 'li') continue;
      const mk = ordered ? k++ + '. ' : '- ', pad = ' '.repeat(mk.length);
      const parts = blocks(li.kids);
      const isList = s => /^(?:[-*+]|\d+\.)\s/.test(s);
      let body = parts[0] || '';
      for (const x of parts.slice(1)) body += (isList(x) ? '\n' : '\n\n') + x;
      if (/^aria-checked/i.test(li.attrs.trim()) || /aria-checked="(true|false)"/i.test(li.attrs)) body = (/aria-checked="true"/i.test(li.attrs) ? '[x] ' : '[ ] ') + body;
      out.push(mk + body.replace(/\n(?=[^\n])/g, '\n' + pad));
    }
    return out.join('\n');
  };
  const table = n => {
    const rows = [];
    const walk = x => { for (const k of x.kids) { if (typeof k === 'string') continue; if (k.tag === 'tr') { const cells = []; for (const c of k.kids) if (typeof c !== 'string' && (c.tag === 'td' || c.tag === 'th')) { cells.push(blocks(c.kids).join('<br>').replace(/\s*\n\s*/g, '<br>').replace(/\|/g, '\\|')); for (let q = +mdHtmlAttr(c, 'colspan') || 1; q > 1 && q < 50; q--) cells.push(''); } if (cells.length) rows.push(cells); } else if (k.tag !== 'table') walk(k); } };
    walk(n);
    if (!rows.length) return '';
    const cols = Math.max(...rows.map(r => r.length));
    if (cols === 1 && rows.length === 1) return rows[0][0].replace(/<br>/g, '\n');
    for (const r of rows) while (r.length < cols) r.push('');
    return mdTableLines({ cells: rows, align: new Array(cols).fill('') }).join('\n');
  };
  const block = n => {
    const one = t => t ? [t] : [];
    if (/^h[1-6]$/.test(n.tag)) { const t = tidy(n.kids.map(inline).join('')).replace(/\s*\n\s*/g, ' ').replace(/^\*\*([^*]+)\*\*$/, '$1'); return one(t && '#'.repeat(+n.tag[1]) + ' ' + t); }
    switch (n.tag) {
      case 'ul': return one(list(n, false));
      case 'ol': return one(list(n, true));
      case 'li': return one(list({ kids: [n], attrs: '' }, false));
      case 'table': return one(table(n));
      case 'hr': return ['---'];
      case 'pre': { const lang = /(?:language|lang|highlight-source)-([\w+#-]+)/i.exec(n.attrs + ' ' + n.kids.map(k => k.attrs || '').join(' ')); const t = plain(n).replace(/^\n|\s+$/g, ''); return one(t && '```' + (lang ? lang[1] : '') + '\n' + t + '\n```'); }
      case 'blockquote': return one(blocks(n.kids).join('\n\n').replace(/^/gm, '> ').replace(/^> $/gm, '>'));
      default: return blocks(n.kids);
    }
  };
  const out = blocks(mdHtmlTree(html).kids).join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  return out || null;
}
/** Что вставить из буфера: { text, kind } или null — вставлять как есть */
function mdPasteText({ text = '', html = '', sel = '' }) {
  const t = text.trim();
  if (sel && !/\n/.test(sel) && /^(?:https?:\/\/|mailto:)\S+$/i.test(t) && !/^https?:\/\//i.test(sel.trim())) return { text: `[${sel}](${t.replace(/\)/g, '%29')})`, kind: 'link' };
  const rows = mdParseTsv(text);
  if (rows && (rows.length > 1 || /<table/i.test(html))) return { text: mdTableFromRows(rows), kind: 'table' };
  if (html && !/^\s*(?:#{1,6}\s|```|\|.*\|\s*$)/m.test(t)) { const md = mdFromHtml(html); if (md && md.replace(/\s+/g, ' ') !== t.replace(/\s+/g, ' ')) return { text: md, kind: 'html' }; }
  return null;
}

/* ---------- Подсказки ---------- */
/** Что подсказывать по тексту строки до курсора: { kind: 'wiki'|'section'|'link'|'lang'|'tag'|'callout'|'slash', q, from, file? } */
function mdSuggestAt(before) {
  let m;
  if ((m = /\[\[([^[\]|#]*)#([^[\]|]*)$/.exec(before))) return { kind: 'section', file: m[1].trim(), q: m[2], from: before.length - m[2].length };
  if ((m = /\[\[([^[\]|]*)$/.exec(before))) return { kind: 'wiki', q: m[1], from: before.length - m[1].length };
  if ((m = /\]\(([^()\s#]*)#([^()\s]*)$/.exec(before))) return { kind: 'section', link: true, file: m[1], q: m[2], from: before.length - m[2].length };
  if ((m = /\]\(([^()\s]*)$/.exec(before))) return { kind: 'link', q: m[1], from: before.length - m[1].length };
  if ((m = /^\s*(?:`{3,}|~{3,})([\w+#-]*)$/.exec(before))) return { kind: 'lang', q: m[1], from: before.length - m[1].length };
  if ((m = /^\s*>\s*\[!([\w-]*)$/.exec(before))) return { kind: 'callout', q: m[1], from: before.length - m[1].length };
  if ((m = /(?:^|[\s(])#([\p{L}\p{N}_/-]*)$/u.exec(before)) && (m[1] || before.trim() !== '#')) return { kind: 'tag', q: m[1], from: before.length - m[1].length };
  if ((m = /^\s*\/([\p{L}\p{N}]*)$/u.exec(before))) return { kind: 'slash', q: m[1], from: before.length - m[1].length - 1 };
  return null;
}
const MD_LANGS = ['sql', 'vba', 'json', 'html', 'css', 'javascript', 'typescript', 'python', 'powershell', 'bash', 'csharp', 'java', 'xml', 'yaml', 'ini', 'markdown', 'diff', 'mermaid', 'text'];
/** #теги документа */
function mdTags(text) {
  const res = new Set(); let fence = false;
  for (const l of text.split(/\r\n|\r|\n/)) {
    if (/^\s*(?:`{3,}|~{3,})/.test(l)) { fence = !fence; continue; }
    if (fence || !l.includes('#')) continue;
    for (const m of l.replace(/`[^`]*`/g, '').matchAll(/(?:^|[\s(])#([\p{L}\p{N}_/-]*[\p{L}_][\p{L}\p{N}_/-]*)/gu)) res.add(m[1]);
  }
  return [...res];
}
/** Слова, знаки (без пробелов) и минуты чтения. Разметка, код и свойства не считаются словами */
function mdStats(text) {
  let s = text.replace(/\r\n?/g, '\n').replace(/^---\n[\s\S]*?\n---(?:\n|$)/, '').replace(/^\s*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n\s*\1[^\n]*|$)/gm, '\n').replace(/%%[\s\S]*?%%|<!--[\s\S]*?-->/g, '')
    .replace(/!\[\[[^\]]*\]\]/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>\n]+>/g, '');
  s = s.replace(/^\s*(?:#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '').replace(/[*_`~=|]/g, ' ');
  const words = (s.match(/[\p{L}\p{N}]+(?:[-'’.,][\p{L}\p{N}]+)*/gu) || []).length;
  return { words, chars: s.replace(/\s/g, '').length, minutes: words ? Math.max(1, Math.round(words / 180)) : 0 };
}

/* ---------- Точечная правка модели ---------- */
/** Наименьшая замена, превращающая строки a в строки b: { range: [стр1, стб1, стр2, стб2] (с единицы), text } или null */
function mdMinEdit(a, b) {
  let s = 0, ea = a.length, eb = b.length;
  while (s < ea && s < eb && a[s] === b[s]) s++;
  if (s === ea && s === eb) return null;
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
  if (ea === s) return s < a.length ? { range: [s + 1, 1, s + 1, 1], text: b.slice(s, eb).join('\n') + '\n' } : { range: [s, a[s - 1].length + 1, s, a[s - 1].length + 1], text: '\n' + b.slice(s, eb).join('\n') };
  if (eb === s) return ea < a.length ? { range: [s + 1, 1, ea + 1, 1], text: '' } : s > 0 ? { range: [s, a[s - 1].length + 1, ea, a[ea - 1].length + 1], text: '' } : { range: [1, 1, ea, a[ea - 1].length + 1], text: '' };
  const x = a[s], y = b[s], xl = a[ea - 1], yl = b[eb - 1];
  let p = 0; while (p < x.length && p < y.length && x[p] === y[p]) p++;
  let q = 0;
  const mx = ea - s === 1 ? x.length - p : xl.length, my = eb - s === 1 ? y.length - p : yl.length;
  while (q < mx && q < my && xl[xl.length - 1 - q] === yl[yl.length - 1 - q]) q++;
  const seg = b.slice(s, eb).join('\n');
  return { range: [s + 1, p + 1, ea, xl.length - q + 1], text: seg.slice(p, seg.length - q) };
}
/** Где оказалось место [строка, столбец] после замены строк a на b; null — этой строки больше нет */
function mdMapCaret(a, b, [l, c]) {
  let s = 0, ea = a.length, eb = b.length;
  while (s < ea && s < eb && a[s] === b[s]) s++;
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
  if (l < s) return [l, c];
  if (l >= ea) return [l + eb - ea, c];
  const x = a[l];
  if (ea - s === 1 && eb - s === 1) { // изменилась только эта строка
    const y = b[s]; let p = 0, q = 0;
    while (p < x.length && p < y.length && x[p] === y[p]) p++;
    while (q < x.length - p && q < y.length - p && x[x.length - 1 - q] === y[y.length - 1 - q]) q++;
    return [l, c < p ? c : c >= x.length - q ? c + y.length - x.length : y.length - q];
  }
  // та же строка на новом месте; из одинаковых — с самыми похожими соседями, затем ближайшая
  let best = null, top = -1;
  for (let i = s; i < eb; i++) {
    if (b[i] !== x) continue;
    let k = 0; for (const d of [-2, -1, 1, 2]) if (a[l + d] !== undefined && a[l + d] === b[i + d]) k += a[l + d].trim() ? 2 : 1;
    const score = k * 1e6 - Math.abs(i - l);
    if (!best || score > top) { best = [i, c]; top = score; }
  }
  return best;
}
