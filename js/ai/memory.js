/* ============================================================
   Память проекта для ИИ — папка AI/:
   instructions.md (инструкция), buffer.md (буфер), decisions.md (решения),
   glossary.md (глоссарий), plan.md (план) — автоматически в контексте;
   AI/db/ — схема базы, AI/chats/ — история чатов (ИИ их не получает).
   Старые AI.md и memory/ в корне тоже читаются, их можно перенести.
   Инструменты чтения и поиска по файлам проекта; «Закрыть сессию».
   ============================================================ */
const MEM_INSTR = 'AI/instructions.md';
const MEM_AI_NAMES = [MEM_INSTR, 'AI.md', 'CLAUDE.md', 'AGENTS.md'];
const MEM_FILES = [
  { key: 'buffer', path: 'AI/buffer.md', old: 'memory/buffer.md', title: 'Буфер', hint: 'что сейчас в работе, следующий шаг, открытые вопросы' },
  { key: 'decisions', path: 'AI/decisions.md', old: 'memory/decisions.md', title: 'Решения', hint: 'что решили, почему, от чего отказались' },
  { key: 'glossary', path: 'AI/glossary.md', old: 'memory/glossary.md', title: 'Глоссарий', hint: 'термины предметной области и их имена в коде и базе' },
  { key: 'plan', path: 'AI/plan.md', old: 'memory/plan.md', title: 'План', hint: 'этапы и критерии «готово»' },
];
/** История чатов и снимки схемы БД: хранятся в проекте, но ИИ их не получает (ни в контексте, ни инструментами) */
const aiHiddenPath = p => /^AI\/(chats|db)\//i.test(p || '');
/** Путь файла памяти: существующий (новый или старый) или новый по умолчанию */
function memPath(st, key) {
  if (key === 'ai') return st && st.ai ? st.ai.path : MEM_INSTR;
  return st && st.files[key] ? st.files[key].path : MEM_FILES.find(f => f.key === key).path;
}
const memToday = () => new Date().toLocaleDateString('ru-RU');
const memIsoDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/* ---------- Заготовки ---------- */
function memTemplates(name) {
  return {
    [MEM_INSTR]: `# Инструкция для ИИ — ${name}

> CodePad автоматически передаёт этот файл ИИ-помощнику в каждом чате.
> Держите его коротким (1–2 страницы): только то, что верно надолго.

## О проекте
Что это, для кого и зачем — 2–3 предложения.

## Технологии и запуск
- Технологии: …
- Как запустить: …
- Как проверить, что всё работает: …

## Устройство
- \`папка/\` — за что отвечает
- …

## Правила
- Отвечать и писать комментарии в коде по-русски.
- Перед изменением — прочитать нужные файлы, не угадывать.
- …

## Нельзя
- Удалять или переименовывать файлы без явной просьбы.
- Менять решения из AI/decisions.md без обсуждения.
- …

## Память проекта (папка AI/)
- Текущее состояние — AI/buffer.md
- Принятые решения — AI/decisions.md
- Термины — AI/glossary.md
- План — AI/plan.md
- Схема базы данных — AI/db/ (ИИ получает список таблиц, столбцы смотрит инструментами)
- История чатов — AI/chats/ (ИИ её не получает)
- Документация — docs/
`,
    'AI/buffer.md': `# Буфер проекта
_Обновлено: ${memToday()}_

> Перезаписывается целиком в конце каждой сессии (кнопка «Закрыть сессию» в чате ИИ). Не дневник — только текущее состояние.

## Сейчас в работе
- …

## Следующий шаг
- …

## Открытые вопросы
- …

## Известные проблемы
- …
`,
    'AI/decisions.md': `# Журнал решений

Новые записи — сверху. Коротко: что решили, почему, от чего отказались.

## ${memIsoDay()} — Память проекта для ИИ
- **Решение:** вести память для ИИ в папке AI/ (инструкция, буфер, решения, глоссарий, план).
- **Почему:** ИИ не помнит прошлые чаты; так договорённости не теряются.
- **Отказались:** от одного большого файла «контекст» — он быстро устаревает.
`,
    'AI/glossary.md': `# Глоссарий

Термины предметной области и как они называются в коде и базе.

| Термин | В коде / в базе | Пояснение |
|---|---|---|
| … | … | … |
`,
    'AI/plan.md': `# План

## Этап 1 — …
- [ ] …

**Готово, когда:** …
`,
  };
}

/* ---------- Состояние памяти ---------- */
async function memFileInfo(path) {
  try {
    const tab = findTabByPath(path);
    const h = await resolveFileHandle(path);
    const f = await h.getFile();
    return { path, size: tab ? tab.model.getValueLength() : f.size, lm: f.lastModified };
  } catch { return null; }
}
async function memState() {
  if (!state.project) return null;
  const st = { ai: null, files: {} };
  for (const n of MEM_AI_NAMES) { const i = await memFileInfo(n); if (i) { st.ai = i; break; } }
  for (const f of MEM_FILES) st.files[f.key] = (await memFileInfo(f.path)) || (await memFileInfo(f.old));
  st.any = !!st.ai || Object.values(st.files).some(Boolean);
  // старое устройство: AI.md и memory/ в корне — можно перенести в AI/
  st.legacy = (st.ai && st.ai.path === 'AI.md') || MEM_FILES.some(f => st.files[f.key] && st.files[f.key].path === f.old);
  return st;
}
const memClip = (t, n) => t.length > n ? t.slice(0, n) + `\n… (обрезано, полностью — read_project_file)` : t;
/** Память проекта для контекста ИИ */
async function memContext() {
  const st = await memState();
  if (!st || !st.any) return null;
  const parts = ['Память проекта (договорённости и состояние из прошлых сессий):'];
  const labels = [];
  if (st.ai) { parts.push(`### ${st.ai.path} — инструкция, следуй ей\n${memClip(await readProjectText(st.ai.path) || '', 20000)}`); labels.push(st.ai.path); }
  const limits = { buffer: 10000, decisions: 8000, glossary: 10000, plan: 8000 };
  for (const f of MEM_FILES) {
    if (!st.files[f.key]) continue;
    parts.push(`### ${memPath(st, f.key)} — ${f.title.toLowerCase()}\n${memClip(await readProjectText(memPath(st, f.key)) || '', limits[f.key])}`);
    labels.push(f.title.toLowerCase());
  }
  const docs = (await getFileIndex()).filter(f => /^docs\//i.test(f.path) && /\.(md|txt)$/i.test(f.name)).slice(0, 60);
  if (docs.length) {
    const lines = [];
    for (const d of docs) { const t = (await readProjectText(d.path)) || ''; const h = (/^#\s+(.+)$/m.exec(t) || [])[1]; lines.push(`- ${d.path}${h ? ' — ' + h.trim() : ''}`); }
    parts.push('### Документация проекта (читай нужное инструментом read_project_file)\n' + lines.join('\n'));
    labels.push('docs: ' + docs.length);
  }
  return { text: parts.join('\n\n'), labels };
}

/* ---------- Инструменты чтения проекта ---------- */
const PROJECT_TOOLS = [
  {
    name: 'list_project_files',
    description: 'Список файлов открытого проекта с размерами. Можно ограничить папкой (например docs или memory).',
    schema: { type: 'object', properties: { folder: { type: 'string', description: 'Папка внутри проекта, необязательно' } } },
  },
  {
    name: 'read_project_file',
    description: 'Читает текстовый файл проекта (с несохранёнными правками, если файл открыт). Для больших файлов укажи диапазон строк. Используй для документации (docs/), памяти проекта (AI/) и кода — вместо догадок о содержимом.',
    schema: { type: 'object', properties: { path: { type: 'string', description: 'Путь от корня проекта, например docs/api.md' }, from_line: { type: 'integer' }, to_line: { type: 'integer' } }, required: ['path'] },
  },
  {
    name: 'search_project',
    description: 'Ищет текст во всех файлах проекта без учёта регистра и возвращает совпадения в виде «путь:строка: текст» (до 100). Можно ограничить маской файлов.',
    schema: { type: 'object', properties: { query: { type: 'string' }, mask: { type: 'string', description: 'Маска файлов, например *.sql, docs/** или !old/**' } }, required: ['query'] },
  },
];
async function projRunTool(name, input) {
  input = input || {};
  if (!state.project) return 'Проект не открыт.';
  if (name === 'list_project_files') {
    const folder = normalizePath(input.folder || '');
    const idx = (await getFileIndex()).filter(f => !aiHiddenPath(f.path) && (!folder || f.path === folder || f.path.startsWith(folder + '/')));
    if (!idx.length && !(ai.staged && ai.staged.size)) return folder ? `В папке «${folder}» файлов нет.` : 'В проекте нет файлов.';
    const rows = [];
    for (const f of idx.slice(0, 500)) { let size = ''; try { size = fmtSize((await f.handle.getFile()).size); } catch { } rows.push(`${f.path}${size ? ' (' + size + ')' : ''}`); }
    const fresh = ai.staged ? [...ai.staged.values()].filter(e => e.isNew && (!folder || e.path.startsWith(folder + '/'))).map(e => e.path) : [];
    return `Файлов: ${idx.length}${idx.length > 500 ? ' (показаны первые 500)' : ''}\n` + rows.join('\n') + (fresh.length ? '\nНовые файлы из твоих правок (ещё не применены): ' + fresh.join(', ') : '');
  }
  if (name === 'read_project_file') {
    const path = normalizePath(input.path || '');
    if (BINARY_EXT.has(extOf(path))) return `«${path}» — двоичный файл, прочитать как текст нельзя.`;
    if (aiHiddenPath(path)) return /^AI\/db\//i.test(path) ? 'Схему базы смотри инструментами search_schema, describe_tables, list_objects.' : 'История чатов ИИ не передаётся.';
    const staged = aiStagedText(path);
    const text = staged != null ? staged : await readProjectText(path);
    if (text == null) return `Файл «${path}» не найден. Посмотрите список: list_project_files.`;
    const lines = text.split(/\r?\n/);
    const from = clamp(+input.from_line || 1, 1, lines.length), to = clamp(+input.to_line || lines.length, from, lines.length);
    let body = lines.slice(from - 1, to).join('\n');
    let note = '';
    if (body.length > 60000) { body = body.slice(0, 60000); note = '\n… (обрезано — запросите следующий диапазон строк)'; }
    return `Файл ${path}${staged != null ? ' (с твоими подготовленными правками)' : ''} — строки ${from}–${to} из ${lines.length}:\n${body}${note}`;
  }
  if (name === 'search_project') {
    const q = String(input.query || '').trim();
    if (!q) return 'Пустой запрос.';
    const re = buildSearchRegex(q, { matchCase: false, word: false, regex: false });
    const mask = parseMask(input.mask || '');
    const out = [];
    for await (const f of walkFiles(state.project.handle)) {
      if (!maskMatch(mask, f) || BINARY_EXT.has(extOf(f.name)) || aiHiddenPath(f.path)) continue;
      const text = await readProjectText(f.path);
      if (text == null || text.length > 2 * 1024 * 1024) continue;
      for (const h of searchText(text, re, 20)) { out.push(`${f.path}:${h.line}: ${h.text.trim().slice(0, 200)}`); if (out.length >= 100) break; }
      if (out.length >= 100) break;
    }
    return out.length ? out.join('\n') : `«${q}» не найдено.`;
  }
  return 'Неизвестный инструмент: ' + name;
}
function projToolLabel(name, input, result) {
  input = input || {};
  if (name === 'read_project_file') return 'Читаю файл: ' + (input.path || '') + (input.from_line ? ` (строки ${input.from_line}–${input.to_line || '…'})` : '');
  if (name === 'search_project') { const n = /не найдено/.test(result) ? 0 : result.split('\n').length; return `Поиск в проекте: «${input.query}» — ${n ? n + ' совп.' : 'ничего'}`; }
  if (name === 'list_project_files') return 'Список файлов' + (input.folder ? ' в ' + input.folder : '');
  return name;
}

/* ---------- Создать память ---------- */
async function memSetupDialog() {
  if (!state.project) { toast('Откройте или создайте проект — память хранится в его файлах', 'info', 3000); return; }
  const st = await memState();
  const tpl = memTemplates(state.project.name);
  const rows = [{ path: memPath(st, 'ai'), tpl: MEM_INSTR, title: 'Инструкция для ИИ', hint: 'о проекте, технологии, правила, что нельзя', exists: !!st.ai }, ...MEM_FILES.map(f => ({ path: memPath(st, f.key), tpl: f.path, title: f.title, hint: f.hint, exists: !!st.files[f.key] }))];
  const list = el('div', { class: 'mem-list' });
  for (const r of rows) {
    r.cb = el('input', { type: 'checkbox', checked: !r.exists || null, disabled: r.exists || null });
    list.append(el('label', { class: 'mem-row' + (r.exists ? ' done' : '') }, r.cb, el('div', null, el('b', { text: r.path }), el('span', { text: ` — ${r.title.toLowerCase()}: ${r.hint}` })), r.exists ? el('span', { class: 'apply-tag same', text: 'уже есть' }) : null));
  }
  const fill = el('input', { type: 'checkbox', checked: aiReady() || null, disabled: !aiReady() || null });
  const res = await openModal({
    title: 'Память проекта для ИИ', width: 600, autofocus: false,
    body: el('div', null,
      el('div', { class: 'modal-text', style: { marginBottom: '10px' } }, 'ИИ не помнит прошлые чаты. Эти файлы в папке AI/ CodePad сам передаёт ему в каждом разговоре — так договорённости, решения и состояние работы не теряются.'),
      list,
      el('label', { class: 'check', style: { marginTop: '12px' } }, fill, el('span', { text: aiReady() ? 'Заполнить инструкцию, глоссарий и план с помощью ИИ — он изучит файлы проекта' : 'Заполнить с помощью ИИ (сначала подключите ИИ)' })),
      el('div', { class: 'field-hint', text: 'Файлы создаются в проекте и уходят на GitHub вместе с остальными. Не храните в них пароли, ключи и реальные данные клиентов.' })),
    buttons: [{ label: 'Отмена', value: null }, { label: 'Создать', primary: true, value: true }]
  });
  if (!res) return;
  let n = 0;
  for (const r of rows) {
    if (r.exists || !r.cb.checked) continue;
    try { await writeFileAt(state.project.handle, r.path, encodeText(tpl[r.tpl] || '', 'utf-8').bytes); n++; } catch (e) { toast(r.path + ': ' + e.message, 'error'); }
  }
  await refreshTree();
  memRenderBar();
  if (n) toast(`Создано файлов памяти: ${n}`, 'ok', 2000);
  if (fill.checked && aiReady()) {
    aiOpenPanel({ focus: false });
    const st2 = await memState();
    await aiSend(`Изучи проект (используй list_project_files, read_project_file, search_project) и заполни по реальному содержимому файлы памяти: ${memPath(st2, 'ai')} (о проекте, технологии и запуск, устройство по папкам, правила, что нельзя), ${memPath(st2, 'glossary')} (термины предметной области и их имена в коде/базе) и ${memPath(st2, 'plan')} (что уже сделано и разумные следующие этапы). Пиши коротко и по делу, без выдумок: чего не знаешь — оставь «…» и задай вопрос в конце. Запиши файлы целиком (write_file).`, { auto: 'mem', label: 'Заполнить память проекта по его файлам: инструкция, глоссарий, план' });
  } else if (n) await openFileByPath(rows[0].path);
}

/* ---------- Закрыть сессию: обновить буфер ---------- */
async function memChangedFiles(since) {
  const out = [];
  if (!state.project) return out;
  for await (const f of walkFiles(state.project.handle, 20000)) {
    if (/^(memory|AI)\//.test(f.path)) continue;
    try { const file = await f.handle.getFile(); if (file.lastModified >= since) out.push(f.path); } catch { }
    if (out.length > 200) break;
  }
  return out;
}
async function memCloseSession() {
  if (!state.project) { toast('Откройте проект', 'info'); return; }
  if (!aiReady()) { aiSettingsDialog(); return; }
  const st = await memState();
  if (!st.files.buffer) {
    const ok = await confirmDialog('Буфера ещё нет', 'В проекте нет AI/buffer.md. Создать память проекта сейчас?', { okLabel: 'Создать' });
    if (ok) await memSetupDialog();
    return;
  }
  const since = ai.messages.length ? ai.messages[0].ts : ai.sessionStart;
  const changed = await memChangedFiles(since - 1000);
  let gitInfo = '';
  if (git.link && git.status) gitInfo = `\nНе отправлено на GitHub (${git.link.owner}/${git.link.repo}): ` + (git.status.changes.length ? git.status.changes.map(c => `${c.kind} ${c.path}`).slice(0, 60).join(', ') : 'всё отправлено');
  const prompt = `Закрываем сессию. Подведи итог и обнови память проекта.
Файлы, изменённые в этой сессии: ${changed.length ? changed.slice(0, 80).join(', ') : 'нет'}.${gitInfo}

Обнови файлы:
1. ${memPath(st, 'buffer')} — перепиши полностью (не дописывай!): дата ${memToday()}; что сейчас в работе; следующий шаг; открытые вопросы; известные проблемы. Коротко, только актуальное.
2. ${memPath(st, 'decisions')} — только если в сессии были решения: добавь новые записи сверху, старые не удаляй.
3. ${memPath(st, 'glossary')} — только если появились новые термины: добавь строки, старые не удаляй.
${memPath(st, 'ai')} и ${memPath(st, 'plan')} не трогай, если в сессии явно не договорились их изменить. Если чего-то не знаешь — читай файлы инструментами, не выдумывай.`;
  aiOpenPanel({ focus: false });
  await aiSend(prompt, { auto: 'mem', label: 'Закрыть сессию: обновить буфер и память проекта' });
}

/* ---------- Полоса «Память проекта» в панели ИИ ---------- */
let memBarToken = 0;
async function memRenderBar() {
  const bar = $('#aiMem');
  if (!bar) return;
  const token = ++memBarToken;
  if (!state.project || ai.mode === 'chat') { bar.hidden = true; return; }
  const st = await memState();
  if (token !== memBarToken) return;
  bar.hidden = false; bar.innerHTML = '';
  if (!st.any) {
    bar.append(el('span', { class: 'ol-ic', html: icon('book') }), el('span', { class: 'mem-text', text: 'Память проекта не настроена — ИИ забывает договорённости между чатами.' }),
      el('button', { class: 'btn btn-xs btn-primary', type: 'button', text: 'Настроить…', onclick: () => memSetupDialog() }));
    return;
  }
  const bits = [];
  if (st.ai) bits.push(st.ai.path);
  if (st.files.buffer) bits.push('буфер ' + fmtDate(st.files.buffer.lm));
  if (st.files.decisions) { const t = await readProjectText(memPath(st, 'decisions')) || ''; const n = (t.match(/^##\s/gm) || []).length; bits.push(`решений ${n}`); }
  if (st.files.glossary) bits.push('глоссарий');
  if (st.files.plan) bits.push('план');
  if (token !== memBarToken) return;
  const files = el('button', { class: 'btn btn-xs', type: 'button', title: 'Открыть файлы памяти', html: icon('book') + '<span>Память</span>' + icon('chevron-down', 'ai-caret') });
  files.addEventListener('click', () => {
    if (files.classList.contains('open')) { closeMenus(); return; }
    showMenu([
      st.ai ? { label: st.ai.path, icon: 'file-code', key: 'инструкция', run: () => openFileByPath(st.ai.path) } : { label: 'Создать инструкцию…', icon: 'plus', run: () => memSetupDialog() },
      ...MEM_FILES.map(f => st.files[f.key] ? { label: st.files[f.key].path, icon: 'file', key: f.title.toLowerCase(), run: () => openFileByPath(st.files[f.key].path) } : null),
      { sep: true },
      st.legacy ? { label: 'Перенести в папку AI…', icon: 'folder', run: () => memMigrate() } : null,
      { label: 'Добавить решение', icon: 'plus', run: () => memAddDecision() },
      { label: 'Настроить память…', icon: 'settings', run: () => memSetupDialog() },
    ], { anchor: files, owner: files, minWidth: 260 });
  });
  bar.append(el('span', { class: 'ol-ic', html: icon('book') }), el('span', { class: 'mem-text', title: 'Эти файлы ИИ получает в каждом чате (переключатель «память» над полем ввода)', text: bits.join(' · ') }), files,
    ...(st.legacy ? [el('button', { class: 'btn btn-xs', type: 'button', title: 'Перенести AI.md и memory/ в папку AI/', html: icon('folder') + '<span>В папку AI</span>', onclick: () => memMigrate() })] : []),
    el('button', { class: 'btn btn-xs', type: 'button', title: 'ИИ подведёт итог сессии и предложит обновлённый буфер, решения и глоссарий', html: icon('save') + '<span>Закрыть сессию</span>', onclick: () => memCloseSession() }));
}
const memRenderBarSoon = debounce(() => memRenderBar(), 500);
async function memAddDecision() {
  if (!state.project) return;
  const path = memPath(await memState(), 'decisions');
  if (!(await projectFileExists(path))) {
    await writeFileAt(state.project.handle, path, encodeText(memTemplates(state.project.name)['AI/decisions.md'], 'utf-8').bytes);
    await refreshTree();
  }
  const t = await openFileByPath(path);
  if (!t) return;
  const m = t.model, text = m.getValue();
  const i = text.search(/^##\s/m);
  const pos = i >= 0 ? m.getPositionAt(i) : { lineNumber: m.getLineCount() + 1, column: 1 };
  editor.setPosition(pos);
  insertSnippet(`## ${memIsoDay()} — \${1:Название решения}\n- **Решение:** \${2:…}\n- **Почему:** \${3:…}\n- **Отказались:** \${4:…}\n\n`);
}

/* ---------- Перенос AI.md и memory/ в папку AI/ ---------- */
async function memMigrate() {
  if (!state.project) return;
  const st = await memState();
  const moves = [];
  if (st.ai && st.ai.path === 'AI.md') moves.push(['AI.md', MEM_INSTR]);
  for (const f of MEM_FILES) if (st.files[f.key] && st.files[f.key].path === f.old) moves.push([f.old, f.path]);
  if (!moves.length) { toast('Память уже в папке AI', 'info', 1500); return; }
  for (const [from] of moves) { const t = findTabByPath(from); if (t && t.dirty) { toast(`Сохраните ${from} перед переносом`, 'warn', 3000); return; } }
  const ok = await confirmDialog('Перенести память в папку AI',
    'Файлы переедут:\n' + moves.map(([a, b]) => `${a} → ${b}`).join('\n') + '\n\nСсылки внутри файлов на memory/ и AI.md обновятся.', { okLabel: 'Перенести' });
  if (!ok) return;
  let n = 0;
  for (const [from, to] of moves) {
    try {
      if (await projectFileExists(to)) { toast(`${to} уже есть — ${from} оставлен как есть`, 'warn', 3500); continue; }
      const text = (await readProjectText(from) || '').replace(/\bmemory\//g, 'AI/').replace(/(^|[^/\w])AI\.md\b/g, '$1' + MEM_INSTR);
      await writeFileAt(state.project.handle, to, encodeText(text, 'utf-8').bytes);
      const t = findTabByPath(from); if (t) await closeTab(t, { force: true });
      const segs = from.split('/');
      await (await resolveDirHandle(segs.slice(0, -1).join('/'))).removeEntry(segs[segs.length - 1]);
      n++;
    } catch (e) { toast(from + ': ' + e.message, 'error'); }
  }
  // пустая папка memory/ больше не нужна
  try { const d = await resolveDirHandle('memory'); let empty = true; for await (const _ of d.keys()) { empty = false; break; } if (empty) await state.project.handle.removeEntry('memory'); } catch { }
  state.fileIndex = null;
  await refreshTree();
  memRenderBar(); aiRenderContext();
  toast(`Перенесено файлов: ${n}`, 'ok', 2000);
}
