/* ============================================================
   ИИ и файлы проекта:
   - правки инструментами edit_file / write_file — в том числе в закрытых файлах;
     изменения копятся и применяются пользователем после ответа (через сравнение);
   - файлы, упомянутые в вопросе (имя, путь или @путь), сами попадают в контекст;
   - список файлов проекта по «@» в поле ввода.
   ============================================================ */

/* ---------- Инструменты правки ---------- */
const EDIT_TOOLS = [
  {
    name: 'edit_file',
    description: 'Точечно меняет файл проекта (открытый или закрытый): заменяет фрагмент old_text на new_text. old_text копируй из файла дословно, с отступами, и бери столько строк, чтобы он встречался в файле ровно один раз. Для нескольких правок вызывай инструмент несколько раз. Изменения не применяются сразу — пользователь просмотрит и применит их после ответа.',
    schema: {
      type: 'object', properties: {
        path: { type: 'string', description: 'Путь от корня проекта, например sql/report.sql' },
        old_text: { type: 'string', description: 'Заменяемый фрагмент — точно как в файле' },
        new_text: { type: 'string', description: 'Новый текст фрагмента (пустая строка — удалить фрагмент)' },
        replace_all: { type: 'boolean', description: 'Заменить все вхождения old_text (например, переименование)' },
      }, required: ['path', 'old_text', 'new_text']
    },
  },
  {
    name: 'write_file',
    description: 'Создаёт новый файл проекта или полностью перезаписывает существующий. Чтобы изменить часть большого файла, используй edit_file — так быстрее и дешевле.',
    schema: { type: 'object', properties: { path: { type: 'string', description: 'Путь от корня проекта' }, content: { type: 'string', description: 'Полное содержимое файла' } }, required: ['path', 'content'] },
  },
];

/** Подготовленные (ещё не применённые) правки текущего ответа: путь → { path, text, isNew, orig } */
function aiStagedText(path) { const e = ai.staged && ai.staged.get(normalizePath(path)); return e ? e.text : null; }
async function aiEditBase(path) {
  const staged = aiStagedText(path);
  if (staged != null) return staged;
  const t = await readProjectText(path);
  return t == null ? null : normEol(t);
}
function aiStage(path, text, orig) {
  let e = ai.staged.get(path);
  if (!e) {
    e = { path, text, isNew: orig == null, orig: orig == null ? '' : orig };
    ai.staged.set(path, e);
    if (ai.stagedTo) ai.stagedTo.push(e);
  } else e.text = text;
  const st = aiLineStats(e.orig, e.text);
  e.add = st.add; e.del = st.del;
  return e;
}
/** Сколько строк добавлено и удалено (без учёта порядка — для подписи «+12 −3») */
function aiLineStats(a, b) {
  const lines = s => { if (!s) return []; const r = s.split('\n'); if (r[r.length - 1] === '') r.pop(); return r; };
  const cnt = new Map();
  for (const l of lines(a)) cnt.set(l, (cnt.get(l) || 0) + 1);
  let add = 0;
  for (const l of lines(b)) { const c = cnt.get(l); if (c) cnt.set(l, c - 1); else add++; }
  let del = 0; for (const c of cnt.values()) del += c;
  return { add, del };
}
const aiCountOcc = (text, part) => { let n = 0, i = text.indexOf(part); while (i >= 0) { n++; i = text.indexOf(part, i + part.length); } return n; };
const aiEscRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function editRunTool(name, input) {
  input = input || {};
  if (!state.project) return 'Проект не открыт — изменения можно предложить только блоком кода в ответе.';
  const raw = String(input.path || '').trim();
  if (aiHiddenPath(raw.replace(/^\.?\//, ''))) return 'Папки AI/chats и AI/db ведёт CodePad — менять их файлы инструментами нельзя.';
  const path = normalizePath(raw.replace(/^\.?\//, ''));
  if (!path || raw.split(/[\\/]/).includes('..')) return 'Укажите путь файла от корня проекта (без «..»).';
  if (BINARY_EXT.has(extOf(path))) return `«${path}» — двоичный файл, менять его как текст нельзя.`;
  const base = await aiEditBase(path);
  if (name === 'write_file') {
    const content = normEol(String(input.content == null ? '' : input.content));
    aiStage(path, content, ai.staged.has(path) ? ai.staged.get(path).orig : base);
    const lines = content.split('\n').length;
    return `Готово: ${base == null ? 'новый файл' : 'новое содержимое файла'} ${path} (${lines} стр.) подготовлен. Пользователь применит изменения после ответа.`;
  }
  if (name === 'edit_file') {
    if (base == null) return `Файл «${path}» не найден. Новый файл создавай инструментом write_file; список файлов — list_project_files.`;
    const oldT = normEol(String(input.old_text == null ? '' : input.old_text));
    const newT = normEol(String(input.new_text == null ? '' : input.new_text));
    if (!oldT) return 'old_text пустой — укажи заменяемый фрагмент или используй write_file.';
    if (oldT === newT) return 'old_text и new_text совпадают — менять нечего.';
    let n = aiCountOcc(base, oldT), at = base.indexOf(oldT), len = oldT.length;
    if (!n) {
      // мягкое сравнение: пробелы в конце строк не важны
      const re = new RegExp(oldT.split('\n').map(l => aiEscRe(l.replace(/[ \t]+$/, ''))).join('[ \\t]*\\n'), 'g');
      const ms = [...base.matchAll(re)];
      if (ms.length === 1) { n = 1; at = ms[0].index; len = ms[0][0].length; }
      else return `Фрагмент не найден в ${path}${ms.length > 1 ? ' (похожих мест: ' + ms.length + ')' : ''}. Прочитай нужные строки (read_project_file) и скопируй old_text дословно, с отступами.`;
    }
    if (n > 1 && !input.replace_all) return `Фрагмент встречается в ${path} ${n} раз(а). Добавь в old_text соседние строки, чтобы он был уникален, или укажи replace_all: true.`;
    const text = input.replace_all && n > 1 ? base.split(oldT).join(newT) : base.slice(0, at) + newT + base.slice(at + len);
    aiStage(path, text, ai.staged.has(path) ? ai.staged.get(path).orig : base);
    const line = base.slice(0, at).split('\n').length;
    return `Готово: правка в ${path}${n > 1 ? ` (заменено вхождений: ${n})` : `, строка ${line}`} подготовлена. Пользователь применит изменения после ответа.`;
  }
  return 'Неизвестный инструмент: ' + name;
}
function editToolLabel(name, input, result) {
  input = input || {};
  const ok = /^Готово/.test(result || '');
  if (name === 'write_file') return (ok ? 'Подготовил файл: ' : 'Не удалось записать: ') + (input.path || '');
  return (ok ? 'Правка: ' : 'Правка не удалась: ') + (input.path || '') + (ok ? '' : ' — пробую иначе');
}

/* ---------- Карточка изменений в ответе ---------- */
function aiEditsView(m) {
  const box = el('div', { class: 'ai-edits' });
  const n = m.edits.length;
  box.append(el('div', { class: 'ai-edits-head', html: icon('pencil') + `<span>Изменения в файлах: ${n}</span>` },
    el('span', { class: 'ai-edits-state' + (m.editsApplied ? ' ok' : ''), text: m.pending ? 'готовятся…' : m.editsApplied ? 'применены' : 'ещё не применены' })));
  for (const [i, e] of m.edits.entries()) {
    box.append(el('div', { class: 'ai-edits-row' },
      el('span', { class: 'apply-tag ' + (e.isNew ? 'new' : 'mod'), text: e.isNew ? 'новый' : 'изменён' }),
      el('code', { text: e.path, title: e.path }),
      el('span', { class: 'ai-edits-stat', html: `<b class="plus">+${e.add || 0}</b> <b class="minus">−${e.del || 0}</b>` }),
      m.pending ? null : el('button', { class: 'ai-code-btn', type: 'button', html: icon(e.isNew ? 'file-plus' : 'diff') + `<span>${e.isNew ? 'Создать' : 'Сравнить'}</span>`, dataset: { act: 'editone', i: String(i) } })));
  }
  if (!m.pending) box.append(el('div', { class: 'ai-edits-foot' },
    el('button', { class: 'btn btn-sm btn-primary', type: 'button', html: icon('check') + `<span>${m.editsApplied ? 'Применить ещё раз' : n > 1 ? 'Применить все (' + n + ')' : 'Применить'}</span>`, dataset: { act: 'editsall' } })));
  return box;
}
async function aiApplyEdits(m) {
  const stale = [];
  for (const e of m.edits) {
    const cur = e.base ? await readProjectText(e.path) : null;
    if (cur != null && hashStr(normEol(cur)) !== e.base && normEol(cur) !== normEol(e.text)) stale.push(e.path);
  }
  if (stale.length && !(await confirmDialog('Файлы изменились после ответа ИИ', stale.join('\n') + '\n\nПрименение заменит их целиком, ваши новые правки пропадут.', { okLabel: 'Заменить', danger: true }))) return;
  const r = await aiApplyAll(m.edits.map(e => ({ path: e.path, code: e.text })), { title: 'Применить изменения ИИ' });
  if (r) { m.editsApplied = true; aiUpdateMsg(m); aiSaveChat(); }
}
async function aiApplyEditOne(m, i) {
  const e = m.edits[i];
  if (e) await aiApplyFile(e.path, e.text);
}
/** Строка для истории разговора: какие файлы ИИ менял инструментами */
function aiEditsNote(m) {
  if (!m.edits || !m.edits.length) return '';
  return `\n\n[Изменения файлов в этом ответе: ${m.edits.map(e => e.path + (e.isNew ? ' (новый)' : '')).join(', ')} — ${m.editsApplied ? 'пользователь применил' : 'пользователь пока не применил'}]`;
}

/* ---------- Файлы, упомянутые в вопросе ---------- */
const AI_MENTION_MAX = 6, AI_MENTION_FILE = 60000, AI_MENTION_TOTAL = 160000;
/** Файлы проекта, названные в тексте: @путь, путь или имя файла с расширением */
async function aiMentionedFiles(question, skip = new Set()) {
  if (!state.project || !question) return [];
  const idx = (await getFileIndex()).filter(f => !BINARY_EXT.has(extOf(f.name)) && !aiHiddenPath(f.path));
  const q = question.toLowerCase();
  const before = c => !c || c === '@' || !/[\w./\\-]/.test(c);
  const after = (i) => { const c = q[i]; return !c || (c === '.' ? !/\w/.test(q[i + 1] || '') : !/[\w/\\-]/.test(c)); };
  const has = s => { s = s.toLowerCase(); for (let i = q.indexOf(s); i >= 0; i = q.indexOf(s, i + 1)) if (before(q[i - 1]) && after(i + s.length)) return true; return false; };
  const byName = new Map();
  for (const f of idx) { const k = f.name.toLowerCase(); byName.set(k, (byName.get(k) || 0) + 1); }
  const found = [];
  for (const f of idx) {
    if (found.length >= AI_MENTION_MAX) break;
    if (skip.has(f.path)) continue;
    const viaPath = f.path.includes('/') && has(f.path);
    const viaName = !viaPath && f.name.includes('.') && byName.get(f.name.toLowerCase()) <= 3 && has(f.name);
    if (viaPath || viaName) found.push(f);
  }
  const out = [];
  let total = 0;
  for (const f of found) {
    let text = await readProjectText(f.path);
    if (text == null) continue;
    const cut = text.length > AI_MENTION_FILE;
    if (cut) text = text.slice(0, AI_MENTION_FILE);
    if (total + text.length > AI_MENTION_TOTAL) break;
    total += text.length;
    out.push({ path: f.path, name: f.name, text, cut });
  }
  return out;
}

/* ---------- Список файлов по «@» ---------- */
function aiAtSetup(input) {
  const pop = el('div', { class: 'ai-at', hidden: true });
  input.parentElement.append(pop);
  let items = [], sel = 0, start = -1, seq = 0;
  const close = () => { pop.hidden = true; items = []; start = -1; };
  const render = () => {
    pop.innerHTML = '';
    items.forEach((f, i) => {
      const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/')) : '';
      pop.append(el('div', { class: 'ai-at-item' + (i === sel ? ' sel' : ''), onmousedown: e => { e.preventDefault(); pick(i); } },
        el('span', { class: 'ai-at-name', text: f.name }), dir ? el('span', { class: 'ai-at-dir', text: dir }) : null));
    });
    pop.hidden = false;
    const cur = pop.children[sel]; if (cur) cur.scrollIntoView({ block: 'nearest' });
  };
  const update = async () => {
    const my = ++seq;
    const pos = input.selectionStart;
    const m = /(^|\s)@([^\s@]*)$/.exec(input.value.slice(0, pos));
    if (!m || !state.project || input.selectionEnd !== pos) { close(); return; }
    const q = m[2].toLowerCase();
    const idx = await getFileIndex();
    if (my !== seq) return;
    const score = f => { const n = f.name.toLowerCase(), p = f.path.toLowerCase(); return !q ? 0 : n.startsWith(q) ? 0 : n.includes(q) ? 1 : p.includes(q) ? 2 : 9; };
    items = idx.filter(f => !BINARY_EXT.has(extOf(f.name)) && !aiHiddenPath(f.path) && score(f) < 9)
      .sort((a, b) => score(a) - score(b) || a.path.length - b.path.length || a.path.localeCompare(b.path)).slice(0, 8);
    if (!items.length) { close(); return; }
    start = pos - m[2].length - 1;
    sel = clamp(sel, 0, items.length - 1);
    render();
  };
  const pick = i => {
    const f = items[i]; if (!f) return;
    const pos = input.selectionStart;
    input.value = input.value.slice(0, start) + '@' + f.path + ' ' + input.value.slice(pos);
    const c = start + f.path.length + 2;
    close();
    input.focus(); input.setSelectionRange(c, c);
    input.dispatchEvent(new Event('input'));
  };
  input.addEventListener('input', () => { sel = 0; update(); });
  input.addEventListener('click', () => update());
  input.addEventListener('blur', () => setTimeout(close, 150));
  return {
    /** Обработка клавиш, пока список открыт; true — клавиша использована */
    key(e) {
      if (pop.hidden || !items.length) return false;
      if (e.key === 'ArrowDown') { sel = (sel + 1) % items.length; render(); return true; }
      if (e.key === 'ArrowUp') { sel = (sel - 1 + items.length) % items.length; render(); return true; }
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') { pick(sel); return true; }
      if (e.key === 'Escape') { close(); return true; }
      return false;
    },
  };
}
