/* ============================================================
   VBA: разбор модуля, процедуры, проверки блоков,
   автоформатирование отступов (в духе Smart Indenter), сворачивание
   ============================================================ */

/** Убирает строки и комментарии из физической строки. Строки заменяются пробелами (длина сохраняется). */
function vbaStripLine(line) {
  let out = '', inStr = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inStr) {
      if (c === '"') { if (line[i + 1] === '"') { out += '  '; i++; continue; } inStr = false; out += '"'; continue; }
      out += ' '; continue;
    }
    if (c === '"') { inStr = true; out += '"'; continue; }
    if (c === "'") return { code: out, comment: line.slice(i) };
    out += c;
  }
  const rm = /(^|:)\s*Rem(\s|$)/i.exec(out);
  if (rm) { const k = rm.index + rm[1].length; return { code: out.slice(0, k), comment: line.slice(k) }; }
  return { code: out, comment: '' };
}

function vbaHeaderEnd(lines) {
  let i = 0, depth = 0;
  while (i < lines.length) {
    const t = lines[i].trim();
    if (depth > 0) {
      if (/^Begin\b/i.test(t)) depth++;
      else if (/^End$/i.test(t)) depth--;
      i++; continue;
    }
    if (/^VERSION\s/i.test(t) || /^Object\s*=/i.test(t) || /^Attribute\s+VB_/i.test(t)) { i++; continue; }
    if (/^Begin\b/i.test(t)) { depth++; i++; continue; }
    break;
  }
  return i;
}

const VBA_BLOCK_NAME = { proc: 'Sub/Function', if: 'If', for: 'For', do: 'Do', while: 'While', with: 'With', select: 'Select Case', type: 'Type', enum: 'Enum', '#if': '#If' };
const VBA_CLOSE_NAME = { proc: 'End Sub/Function', if: 'End If', for: 'Next', do: 'Loop', while: 'Wend', with: 'End With', select: 'End Select', type: 'End Type', enum: 'End Enum', '#if': '#End If' };
const VBA_NONLABEL = new Set(['else', 'loop', 'next', 'wend', 'end', 'exit', 'resume', 'stop', 'beep', 'do', 'return']);

function vbaClassify(stmt) {
  const s = stmt.trim();
  if (!s) return null;
  let m;
  if (/^#If\b/i.test(s)) return { k: 'open', t: '#if' };
  if (/^#(ElseIf|Else)\b/i.test(s)) return { k: 'mid', t: '#if', w: s.split(/\s/)[0] };
  if (/^#End\s*If\b/i.test(s)) return { k: 'close', t: '#if' };
  if (!/\bDeclare\b/i.test(s) && (m = /^(?:(Public|Private|Friend|Global)\s+)?(?:(Static)\s+)?(Sub|Function|Property\s+(?:Get|Let|Set))\s+([A-Za-z_Ѐ-ӿ][\wЀ-ӿ]*)/i.exec(s)))
    return { k: 'open', t: 'proc', scope: m[1] || '', kind: m[3].replace(/\s+/, ' '), name: m[4] };
  if (/^End\s+(Sub|Function|Property)\b/i.test(s)) return { k: 'close', t: 'proc' };
  if ((m = /^(?:(?:Public|Private)\s+)?(Type|Enum)\s+([A-Za-z_Ѐ-ӿ][\wЀ-ӿ]*)/i.exec(s))) return { k: 'open', t: m[1].toLowerCase(), name: m[2] };
  if (/^End\s+Type\b/i.test(s)) return { k: 'close', t: 'type' };
  if (/^End\s+Enum\b/i.test(s)) return { k: 'close', t: 'enum' };
  if (/^If\b/i.test(s)) return /\bThen\s*$/i.test(s) ? { k: 'open', t: 'if' } : null;
  if (/^ElseIf\b/i.test(s)) return { k: 'mid', t: 'if', w: 'ElseIf' };
  if (/^Else\b/i.test(s)) return { k: 'mid', t: 'if', w: 'Else' };
  if (/^End\s*If\b/i.test(s)) return { k: 'close', t: 'if' };
  if (/^For\b/i.test(s)) return { k: 'open', t: 'for' };
  if (/^Next\b/i.test(s)) return { k: 'close', t: 'for' };
  if (/^Do\b/i.test(s)) return { k: 'open', t: 'do' };
  if (/^Loop\b/i.test(s)) return { k: 'close', t: 'do' };
  if (/^While\b/i.test(s)) return { k: 'open', t: 'while' };
  if (/^Wend\b/i.test(s)) return { k: 'close', t: 'while' };
  if (/^With\b/i.test(s)) return { k: 'open', t: 'with' };
  if (/^End\s+With\b/i.test(s)) return { k: 'close', t: 'with' };
  if (/^Select\s+Case\b/i.test(s)) return { k: 'open', t: 'select' };
  if (/^Case\b/i.test(s)) return { k: 'case', t: 'select' };
  if (/^End\s+Select\b/i.test(s)) return { k: 'close', t: 'select' };
  return null;
}

function vbaSplitStatements(code) {
  // ':' — разделитель операторов (кроме ':=' именованных аргументов). Строки уже замаскированы.
  return code.split(/:(?!=)/);
}

function vbaAnalyze(text, ext = 'bas') {
  const phys = text.split(/\r\n|\r|\n/);
  const headerEnd = vbaHeaderEnd(phys);
  const logical = [];
  let moduleName = '';
  for (let k = 0; k < headerEnd; k++) { const mm = /^Attribute\s+VB_Name\s*=\s*"([^"]*)"/i.exec(phys[k].trim()); if (mm) moduleName = mm[1]; }

  // Логические строки (продолжение « _»)
  for (let i = headerEnd; i < phys.length;) {
    const start = i;
    const parts = []; let anyComment = false;
    for (; ;) {
      const { code, comment } = vbaStripLine(phys[i]);
      if (comment) anyComment = true;
      const cont = !comment && /(^|\s)_\s*$/.test(code);
      parts.push(cont ? code.replace(/_\s*$/, ' ') : code);
      i++;
      if (!cont || i >= phys.length) break;
    }
    const code = parts.join(' ');
    const raw = phys[start].trim();
    logical.push({ start, end: i - 1, code, blank: !raw, commentOnly: !!raw && !code.trim() && anyComment, attribute: /^Attribute\s/i.test(raw) });
  }

  const procs = [], types = [], folds = [], problems = [];
  const stack = [];
  let level = 0, hasOptionExplicit = false;
  const prob = (line, msg, sev = 'error') => problems.push({ line, message: msg, severity: sev });

  for (const L of logical) {
    L.level = level;
    if (L.blank || L.attribute) continue;
    if (L.commentOnly) { L.level = level; continue; }
    if (/^\s*Option\s+Explicit\b/i.test(L.code)) hasOptionExplicit = true;
    const stmts = vbaSplitStatements(L.code);
    let printLevel = null;
    for (let si = 0; si < stmts.length; si++) {
      const st = stmts[si];
      if (si === 0 && stmts.length > 1) {
        const lm = /^\s*([A-Za-z_Ѐ-ӿ][\wЀ-ӿ]*|\d+)\s*$/.exec(st);
        if (lm && !VBA_NONLABEL.has(lm[1].toLowerCase())) { L.label = true; continue; }
      }
      const c = vbaClassify(st);
      let lv = level;
      if (!c) { lv = level; }
      else if (c.k === 'open') {
        if (c.t === 'proc' && stack.length) {
          for (const f of stack) prob(f.line, `Блок «${VBA_BLOCK_NAME[f.t]}» не закрыт до начала новой процедуры`);
          stack.length = 0; level = 0;
        }
        lv = level;
        const fr = { t: c.t, level, line: L.start, name: c.name };
        stack.push(fr);
        level++;
        if (c.t === 'proc') { fr.proc = { name: c.name, kind: c.kind, scope: c.scope, line: L.start, endLine: null }; procs.push(fr.proc); }
        if (c.t === 'type' || c.t === 'enum') types.push({ kind: c.t === 'type' ? 'Type' : 'Enum', name: c.name, line: L.start });
      } else if (c.k === 'mid' || c.k === 'case') {
        let idx = -1;
        for (let j = stack.length - 1; j >= 0; j--) if (stack[j].t === c.t) { idx = j; break; }
        if (idx < 0) { prob(L.start, `«${c.k === 'case' ? 'Case' : c.w}» без «${VBA_BLOCK_NAME[c.t]}»`); lv = Math.max(0, level - 1); }
        else {
          for (let j = stack.length - 1; j > idx; j--) prob(stack[j].line, `Блок «${VBA_BLOCK_NAME[stack[j].t]}» не закрыт (нет «${VBA_CLOSE_NAME[stack[j].t]}»)`);
          stack.length = idx + 1;
          const f = stack[idx];
          if (c.k === 'case') { lv = f.level + 1; level = f.level + 2; f.inCase = true; }
          else { lv = f.level; level = f.level + 1; }
        }
      } else if (c.k === 'close') {
        let idx = -1;
        for (let j = stack.length - 1; j >= 0; j--) if (stack[j].t === c.t) { idx = j; break; }
        if (idx < 0) {
          const nm = st.trim().split(/\s+/).slice(0, 2).join(' ');
          prob(L.start, `«${nm}» без открывающего «${VBA_BLOCK_NAME[c.t]}»`);
          lv = Math.max(0, level - 1); level = lv;
        } else {
          for (let j = stack.length - 1; j > idx; j--) prob(stack[j].line, `Блок «${VBA_BLOCK_NAME[stack[j].t]}» не закрыт (нет «${VBA_CLOSE_NAME[stack[j].t]}»)`);
          const f = stack[idx]; stack.length = idx;
          lv = f.level; level = f.level;
          if (L.start > f.line) folds.push({ start: f.line, end: L.start });
          if (f.proc) f.proc.endLine = L.end;
        }
      }
      if (printLevel === null) printLevel = lv;
    }
    L.level = printLevel === null ? level : printLevel;
  }
  for (const f of stack) prob(f.line, `Блок «${VBA_BLOCK_NAME[f.t]}» не закрыт (нет «${VBA_CLOSE_NAME[f.t]}»)`);

  const hasCode = logical.some(L => !L.blank && !L.commentOnly && !L.attribute && L.code.trim());
  if (hasCode && !hasOptionExplicit && ['bas', 'cls', 'frm'].includes(ext))
    problems.push({ line: headerEnd, message: 'Нет «Option Explicit» — опечатки в именах переменных не будут найдены', severity: 'warning', code: 'option-explicit' });

  return { phys, headerEnd, logical, procs, types, folds, problems, hasOptionExplicit, moduleName };
}

function vbaIndent(text, ext, unitSize = 4, useTabs = false) {
  const a = vbaAnalyze(text, ext);
  const unit = useTabs ? '\t' : ' '.repeat(unitSize);
  const out = a.phys.slice(0, a.headerEnd);
  const indentOf = s => (/^[ \t]*/.exec(s)[0]).replace(/\t/g, ' '.repeat(unitSize)).length;
  for (const L of a.logical) {
    const first = a.phys[L.start];
    const t = first.trim();
    if (L.blank) { out.push(''); continue; }
    if (L.attribute || L.label) { out.push(t); for (let k = L.start + 1; k <= L.end; k++) out.push(a.phys[k]); continue; }
    const pre = unit.repeat(Math.max(0, L.level));
    out.push(pre + t);
    const base = indentOf(first);
    for (let k = L.start + 1; k <= L.end; k++) {
      const line = a.phys[k];
      const extra = Math.max(unitSize, indentOf(line) - base);
      out.push(pre + ' '.repeat(extra) + line.trim());
    }
  }
  return out.join('\n');
}

function vbaAddOptionExplicit(text) {
  const phys = text.split(/\r\n|\r|\n/);
  let at = vbaHeaderEnd(phys);
  while (at < phys.length && /^\s*Option\s+(Compare|Base|Private)\b/i.test(phys[at])) at++;
  return { line: at, text: 'Option Explicit' };
}

/* ---------- Буфер обмена для VBE ----------
   VBE берёт из буфера не Unicode, а ANSI-текст. Его готовит Windows — по раскладке клавиатуры
   в момент копирования: при русской это Windows-1251, при английской — Windows-1252, и кириллица портится. */

/** Раскладка по нажатию буквенной клавиши: 'cyr', 'lat' или null (не буква) */
function vbaKeyLayout(e) {
  if (!/^Key[A-Z]$/.test(e.code || '') || !e.key || e.key.length !== 1) return null;
  return /[\u0400-\u04FF]/.test(e.key) ? 'cyr' : 'lat';
}
/** Код для вставки в окно модуля: без служебного заголовка и строк Attribute (в VBE они — ошибка), с CRLF */
function vbaCodeForVbe(text) {
  const lines = text.split(/\r\n|\r|\n/);
  return lines.slice(vbaHeaderEnd(lines)).filter(l => !/^\s*Attribute\s+[\w.\u0400-\u04FF]+\s*=/i.test(l)).join('\r\n');
}
