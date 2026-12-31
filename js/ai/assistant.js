/* ============================================================
   ИИ-помощник: панель чата, контекст из редактора, быстрые действия,
   применение ответа к файлам, «Изменить с ИИ» (через сравнение), настройки
   ============================================================ */
const AI_SYSTEM = `Ты — ИИ-помощник, встроенный в редактор кода CodePad. Пользователь — аналитик данных и разработчик: пишет на T-SQL (MS SQL Server), Excel VBA, HTML/CSS/JavaScript, Markdown и JSON.
Правила:
- Отвечай по-русски, по делу и без лишней воды.
- SQL — диалект T-SQL (MS SQL Server). VBA — Excel VBA. Комментарии в коде пиши по-русски.
- Код всегда оформляй в блоках \`\`\` с указанием языка.
- Для сайтов подключай стили и скрипты отдельными файлами по относительным путям (css/style.css, js/app.js) — так работает просмотр в редакторе.`;
/** Изменение файлов, когда инструментов нет (Gemini, файлы без проекта) */
const AI_FILES_BLOCKS = `Изменение файлов:
- Когда создаёшь или меняешь файл, выводи файл ЦЕЛИКОМ в отдельном блоке и укажи путь после языка, например: \`\`\`html file=index.html
- Пути — относительно корня проекта, через «/». Не сокращай содержимое файла комментариями вроде «остальной код без изменений»: редактор заменит файл ровно тем, что ты напишешь.
- Если правка маленькая, можно показать только фрагмент без file= и объяснить, куда его вставить.`;
/** Изменение файлов инструментами */
const AI_FILES_TOOLS = `Работа с файлами проекта:
- Любой файл проекта, в том числе закрытый, читай сам: list_project_files, read_project_file, search_project. Не проси пользователя открыть файл. Перед правкой файла, который не прислан целиком, прочитай нужное место.
- Меняй файлы инструментами: edit_file — точечная замена фрагмента (old_text дословно из файла и уникальный), write_file — новый файл или полная перезапись небольшого файла.
- НЕ выводи изменённые файлы целиком в тексте ответа — это долго, дорого и упирается в лимит длины. Код в ответе показывай, только если он нужен для объяснения или пользователь просит именно код.
- Изменения не применяются сразу: после ответа пользователь увидит список файлов, сравнит и применит. В ответе кратко перечисли, что и где изменил.
- Пути — относительно корня проекта, через «/».`;
/** Сообщение для продолжения ответа, оборванного по лимиту длины */
const AI_CONTINUE = 'Твой предыдущий ответ оборвался по лимиту длины. Продолжи ровно с места остановки — без повторов и вступлений. Если оборвался блок кода, продолжай его со следующего символа, не открывая блок заново.';

const AI_EDIT_SYSTEM = `Ты редактируешь фрагмент кода прямо в редакторе.
Верни ТОЛЬКО новый вариант фрагмента целиком — один блок \`\`\` без пояснений до и после.
Сохраняй отступы, стиль и язык исходного кода. SQL — T-SQL (MS SQL Server), VBA — Excel VBA. Комментарии — по-русски.
Если дан фрагмент схемы базы — используй только её таблицы и столбцы, не придумывай имена.`;

const AI_QUICK = {
  common: [['Объясни код', 'Объясни, что делает этот код — кратко и по шагам.'], ['Найди ошибки', 'Найди ошибки и слабые места в этом коде и предложи исправления.'], ['Добавь комментарии', 'Добавь понятные комментарии к коду. Верни файл целиком.'], ['Улучши', 'Улучши читаемость и качество этого кода, не меняя поведение. Верни файл целиком.']],
  sql: [['Запрос к базе…', 'Напиши запрос к базе: ', true], ['Оптимизируй запрос', 'Оптимизируй этот запрос для MS SQL Server: индексы, условия, лишние подзапросы. Объясни, что изменил.'], ['Объясни запрос', 'Объясни запрос по шагам: какие таблицы, соединения, фильтры и что получится в результате.'], ['Найди ошибки', 'Проверь этот T-SQL на ошибки и опасные места (NULL, деление на ноль, дубли при JOIN).'], ['Перепиши через CTE', 'Перепиши запрос через CTE, чтобы его было легче читать.']],
  vba: [['Обработка ошибок', 'Добавь в процедуры обработку ошибок (On Error GoTo) и корректное восстановление настроек Application. Верни модуль целиком.'], ['Ускорь макрос', 'Ускорь макрос: массивы вместо ячеек, ScreenUpdating, Calculation. Верни модуль целиком.'], ['Найди ошибки', 'Найди ошибки в этом VBA-коде и предложи исправления.'], ['Объясни макрос', 'Объясни, что делает этот макрос, по шагам.']],
  html: [['Сделай адаптивным', 'Сделай страницу адаптивной для телефона и планшета. Верни изменённые файлы целиком.'], ['Улучши дизайн', 'Сделай дизайн страницы современнее и аккуратнее. Верни изменённые файлы целиком.'], ['Проверь доступность', 'Проверь страницу на доступность и SEO: alt, заголовки, контраст, семантика. Предложи исправления.'], ['Добавь раздел…', 'Добавь на страницу раздел: ', true]],
  css: [['Сделай адаптивным', 'Добавь адаптивность (медиа-запросы) к этим стилям. Верни файл целиком.'], ['Тёмная тема', 'Добавь тёмную тему через prefers-color-scheme и CSS-переменные. Верни файл целиком.'], ['Упрости стили', 'Упрости и упорядочь эти стили, убери дублирование. Верни файл целиком.']],
  js: [['Найди ошибки', 'Найди ошибки в этом JavaScript и предложи исправления.'], ['Современный синтаксис', 'Перепиши на современный JavaScript (const/let, стрелочные функции, async/await). Верни файл целиком.'], ['Обработка ошибок', 'Добавь обработку ошибок и проверки входных данных. Верни файл целиком.']],
  json: [['Опиши структуру', 'Опиши структуру этого JSON: поля, типы, вложенность.'], ['JSON Schema', 'Сгенерируй JSON Schema для этих данных.'], ['В SQL INSERT', 'Преобразуй этот JSON в T-SQL: CREATE TABLE и INSERT для данных.']],
  md: [['Исправь текст', 'Исправь орфографию, пунктуацию и стиль текста, сохрани разметку Markdown. Верни файл целиком.'], ['Сократи', 'Сократи текст, сохранив смысл и структуру.'], ['Структура', 'Улучши структуру документа: заголовки, списки, таблицы.']],
};
const AI_EXAMPLES = [
  'Создай сайт-визитку для кофейни: index.html, css/style.css и js/app.js',
  'Напиши T-SQL процедуру отчёта по продажам за период с параметрами @DateFrom и @DateTo',
  'Напиши макрос VBA, который собирает данные со всех листов книги на один лист',
  'Объясни, что делает открытый файл',
];

const ai = { messages: [], busy: false, ctrl: null, chatKey: null, built: false, ctx: null, sending: null, sessionStart: Date.now() };

/* ---------- Сохранение чата: история чатов — в chats.js ---------- */
let aiChatDirty = false;
const aiSaveChatSoon = debounce(() => { aiChatDirty = false; aiChatPersist(); }, 400);
/** Отметить, что чат изменился, и сохранить с задержкой; flush — сохранить сразу, если есть что */
function aiSaveChat() { aiChatDirty = true; aiSaveChatSoon(); }
aiSaveChat.flush = () => { if (aiChatDirty) aiSaveChatSoon.flush(); };
function aiOnProjectChange() {
  if (!ai.built) return;
  if (ai.busy) aiStop();
  ai.sessionStart = Date.now();
  aiLoadChat(); aiRenderContext(); memRenderBar();
}

/* ---------- Панель ---------- */
function aiBuildPanel() {
  const pane = $('#paneAi');
  pane.innerHTML = '';
  const pick = (id, title, fn) => el('button', { class: 'ai-pick', id, type: 'button', title, onclick: e => { const b = e.currentTarget; if (b.classList.contains('open')) { closeMenus(); return; } fn(b); } });
  const top = el('div', { class: 'ai-top' },
    pick('aiProvBtn', 'Сервис ИИ', aiProviderMenu),
    pick('aiModelBtn', 'Модель', aiModelMenu),
    pick('aiEffortBtn', 'Уровень мышления: сколько модель размышляет перед ответом', aiEffortMenu),
    el('div', { class: 'flex1' }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Новый чат (прежний останется в истории)', html: icon('plus'), onclick: () => aiNewChat() }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Настройки ИИ', html: icon('key'), onclick: () => aiSettingsDialog() }));
  const msgs = el('div', { class: 'ai-msgs', id: 'aiMsgs' });
  const input = el('textarea', { class: 'ai-input', id: 'aiInput', rows: '1', placeholder: ai.mode === 'chat' ? 'Напишите сообщение…' : 'Спросите или опишите задачу…', spellcheck: 'true' });
  const send = el('button', { class: 'ai-send', id: 'aiSend', type: 'button', title: 'Отправить (Enter)', html: icon('send') });
  const composer = el('div', { class: 'ai-composer' },
    el('div', { class: 'ai-ctx', id: 'aiCtx' }),
    el('div', { class: 'ai-quick', id: 'aiQuick' }),
    el('div', { class: 'ai-input-wrap' }, input, send),
    el('div', { class: 'ai-hint', text: 'Enter — отправить · Shift+Enter — новая строка · @ — файл проекта · Ctrl+I — изменить выделенное' }));
  pane.append(el('div', { class: 'ai' + (ai.mode === 'chat' ? ' chat-mode' : '') }, top, el('div', { class: 'ai-bar', id: 'aiBar' }), el('div', { class: 'ai-mem', id: 'aiMem', hidden: true }), msgs, composer));
  const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(200, input.scrollHeight) + 'px'; };
  input.addEventListener('input', grow);
  ai.at = aiAtSetup(input);
  input.addEventListener('keydown', e => {
    if (ai.at.key(e)) { e.preventDefault(); return; }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); aiSend(); }
    else if (e.key === 'Escape' && ai.busy) { e.preventDefault(); aiStop(); }
  });
  send.addEventListener('click', () => ai.busy ? aiStop() : aiSend());
  msgs.addEventListener('click', aiOnMessagesClick);
  ai.built = true;
  ai.ctx = Object.assign({ file: true, selection: true, tabs: false, tree: true, db: true, mem: true }, aiConfig().ctx);
  aiRenderTop(); aiRenderBar(); aiRenderContext(); memRenderBar();
  aiLoadChat();
}
function aiRenderTop() {
  const c = aiCurrent();
  const pb = $('#aiProvBtn'), mb = $('#aiModelBtn'), eb = $('#aiEffortBtn');
  if (pb) {
    const caret = icon('chevron-down', 'ai-caret');
    pb.innerHTML = icon('sparkles') + `<span>${escHtml(aiReady() ? c.def.short : 'Подключить ИИ')}</span>` + caret;
    pb.title = aiReady() ? 'Сервис ИИ: ' + c.def.label : 'Выберите сервис и вставьте ключ API';
    mb.hidden = eb.hidden = !aiReady();
    mb.innerHTML = `<span>${escHtml(aiModelLabel(c.model))}</span>` + caret;
    mb.title = 'Модель: ' + (c.model || 'не выбрана') + ' — нажмите, чтобы выбрать другую';
    const opts = aiThinkingOptions(c.provider, c.model);
    const ef = aiEffortFor(c.provider, c.model, c.effort);
    eb.innerHTML = icon('zap') + `<span>${escHtml(EFFORT_LABEL[ef])}</span>` + caret;
    eb.title = 'Уровень мышления: ' + EFFORT_LABEL[ef].toLowerCase() + (ef === 'auto' ? ' (' + opts.autoHint + ')' : '');
    eb.classList.toggle('dim', opts.levels.length < 2);
  }
  const pill = $('#mbAi');
  if (pill) {
    pill.classList.toggle('off', !aiReady());
    pill.title = aiReady() ? 'ИИ-помощник: ' + aiCurrent().def.short + ' · ' + aiCurrent().model + ' (Ctrl+L)' : 'Подключить ИИ-помощника';
  }
  const sb = $('#sbAi');
  if (sb) { sb.innerHTML = icon('sparkles'); sb.append(document.createTextNode(aiReady() ? aiCurrent().def.short : 'ИИ выключен')); sb.classList.toggle('sb-ai', aiReady()); }
}
function aiRenderSend() {
  const b = $('#aiSend');
  if (!b) return;
  b.classList.toggle('stop', ai.busy);
  b.innerHTML = icon(ai.busy ? 'stop' : 'send');
  b.title = ai.busy ? 'Остановить (Esc)' : 'Отправить (Enter)';
}

/* ---------- Быстрый выбор: сервис, модель, уровень мышления ---------- */
function aiSetChoice(fn) {
  const cfg = aiConfig(); fn(cfg); aiSaveConfig(cfg);
  aiRenderTop();
  if (!ai.messages.length) aiRenderMessages();
}
function aiProviderMenu(anchor) {
  const cur = aiConfig().provider;
  const items = [{ header: 'Сервис ИИ' }];
  for (const [id, p] of Object.entries(AI_PROVIDERS)) {
    const has = !!aiGetKey(id) || p.keyOptional;
    items.push({ label: p.short, checked: id === cur && aiReady(), key: has ? '' : 'нужен ключ', title: p.label, run: () => {
      if (!has) { aiSetChoice(c => { c.provider = id; }); aiSettingsDialog(); return; }
      aiSetChoice(c => { c.provider = id; });
      toast('ИИ: ' + p.short + ' · ' + aiModelLabel(aiCurrent().model), 'ok', 1400);
    } });
  }
  items.push({ sep: true }, { label: 'Ключи и настройки…', icon: 'key', run: () => aiSettingsDialog() });
  showMenu(items, { anchor, owner: anchor, minWidth: 230 });
}
function aiModelMenu(anchor) {
  const c = aiCurrent();
  const known = c.def.models.slice();
  const loaded = (c.cfg.modelLists[c.provider] || []).filter(m => !known.includes(m));
  const pickModel = id => () => aiSetChoice(cfg => { cfg.models[c.provider] = id; });
  const row = id => ({ label: aiModelLabel(id), checked: id === c.model, key: AI_MODEL_INFO[id] ? AI_MODEL_INFO[id][1] : (aiModelLabel(id) !== id ? id : ''), title: id, run: pickModel(id) });
  const items = [{ header: 'Модель · ' + c.def.short }, ...known.map(row)];
  if (c.model && !known.includes(c.model) && !loaded.includes(c.model)) items.push(row(c.model));
  if (loaded.length) { items.push({ sep: true }, { header: 'Все модели сервиса' }); items.push(...loaded.slice(0, 60).map(row)); if (loaded.length > 60) items.push({ label: `… ещё ${loaded.length - 60} — выберите в настройках`, run: () => aiSettingsDialog() }); }
  items.push({ sep: true },
    { label: 'Загрузить список моделей', icon: 'refresh', run: async () => {
      try {
        const list = await aiListModels(c.provider, c.key, c.base);
        aiSetChoice(cfg => { cfg.modelLists[c.provider] = list.map(m => m.id).slice(0, 400); });
        toast(`Доступно моделей: ${list.length}`, 'ok', 1600);
        aiModelMenu(anchor);
      } catch (e) { toast(e.message, 'error', 6000); }
    } },
    { label: 'Другая модель…', icon: 'pencil', run: async () => {
      const id = await promptDialog('Модель', 'Точное название модели (как в документации сервиса):', c.model, { okLabel: 'Выбрать' });
      if (id) aiSetChoice(cfg => { cfg.models[c.provider] = id.trim(); });
    } });
  showMenu(items, { anchor, owner: anchor, minWidth: 300 });
}
function aiEffortMenu(anchor) {
  const c = aiCurrent();
  const opts = aiThinkingOptions(c.provider, c.model);
  const cur = aiEffortFor(c.provider, c.model, c.effort);
  const items = [{ header: 'Уровень мышления · ' + aiModelLabel(c.model) }];
  for (const lv of opts.levels) items.push({ label: EFFORT_LABEL[lv], checked: lv === cur, key: lv === 'auto' ? opts.autoHint : (EFFORT_HINT[lv] || ''), run: () => aiSetChoice(cfg => { cfg.effort[c.provider] = lv; }) });
  items.push({ sep: true }, { label: 'Показывать ход рассуждений', checked: c.cfg.showThinking !== false, run: () => aiSetChoice(cfg => { cfg.showThinking = cfg.showThinking === false; }) });
  showMenu(items, { anchor, owner: anchor, minWidth: 290 });
}

/* ---------- Контекст ---------- */
const tokEst = n => n < 1000 ? n + '' : (n / 1000).toFixed(n < 10000 ? 1 : 0).replace('.', ',') + ' тыс.';
/**
 * Контекст вопроса. stable — то, что редко меняется (память проекта, структура): уходит в системную подсказку
 * и у Claude кэшируется между сообщениями; text — текущий файл, выделение, упомянутые файлы, схема БД.
 */
async function aiBuildContext(question) {
  const parts = [], labels = [], stable = [];
  if (ai.mode === 'chat') return { text: '', stable: [], labels: [], tokens: 0 };   // обычный чат: без файлов и проекта
  const t = state.active;
  if (ai.ctx.mem && state.project) {
    const mem = await memContext();
    if (mem) { stable.push(mem.text); labels.push('память: ' + mem.labels.join(', ')); }
  }
  if (t && ai.ctx.file) {
    let content = t.model.getValue();
    const cut = content.length > 150000;
    if (cut) content = content.slice(0, 150000);
    parts.push(`Текущий файл: ${t.path || t.name} (${TYPES[t.type] ? (t.type === 'text' ? (MONACO_LABEL[t.lang] || 'текст') : TYPES[t.type].label) : t.lang})${cut ? ' — показаны первые 150 000 символов' : ''}\n\`\`\`${fenceLang(t.type, t.lang)}\n${content}\n\`\`\``);
    labels.push(t.name);
  }
  if (t && ai.ctx.selection && editor.getModel() === t.model) {
    const s = editor.getSelection();
    if (s && !s.isEmpty()) {
      const txt = t.model.getValueInRange(s);
      parts.push(`Пользователь выделил фрагмент (строки ${s.startLineNumber}–${s.endLineNumber}):\n\`\`\`${fenceLang(t.type, t.lang)}\n${txt}\n\`\`\``);
      labels.push(`выделение ${s.startLineNumber}–${s.endLineNumber}`);
    }
  }
  if (ai.ctx.tabs) {
    const others = state.tabs.filter(x => x !== t).slice(0, 8);
    for (const o of others) {
      let c = o.model.getValue(); if (c.length > 40000) c = c.slice(0, 40000) + '\n…';
      parts.push(`Открытый файл: ${o.path || o.name}\n\`\`\`${fenceLang(o.type, o.lang)}\n${c}\n\`\`\``);
    }
    if (others.length) labels.push(`вкладки: ${others.length}`);
  }
  // файлы, названные в вопросе (имя, путь или @путь), — даже если они закрыты
  if (question && state.project) {
    const skip = new Set();
    if (t && ai.ctx.file && t.path) skip.add(t.path);
    if (ai.ctx.tabs) for (const o of state.tabs) if (o.path) skip.add(o.path);
    for (const f of await aiMentionedFiles(question, skip)) {
      parts.push(`Файл проекта ${f.path} (упомянут в вопросе)${f.cut ? ' — показаны первые 60 000 символов, остальное читай read_project_file' : ''}:\n\`\`\`${AI_EXT_LANG[extOf(f.path)] || ''}\n${f.text}\n\`\`\``);
      labels.push('📎 ' + f.name);
    }
  }
  if (ai.ctx.tree && state.project) {
    const idx = (await getFileIndex()).filter(f => !aiHiddenPath(f.path));
    if (idx.length) {
      stable.push(`Проект «${state.project.name}» (${state.project.kind === 'browser' ? 'хранится в браузере' : 'папка на диске'}), файлы:\n` + idx.slice(0, 400).map(f => '- ' + f.path).join('\n') + (idx.length > 400 ? `\n… и ещё ${idx.length - 400}` : ''));
      labels.push('структура проекта');
    }
  }
  if (ai.ctx.db && dbHasAny()) {
    const sel = t && editor && editor.getModel() === t.model && !editor.getSelection().isEmpty() ? t.model.getValueInRange(editor.getSelection()) : '';
    const code = t ? (sel || t.model.getValue()).slice(0, 200000) : '';
    parts.push(dbContextFor(code, question || ''));
    labels.push('схема ' + dbActive().name);
  }
  // список всех таблиц базы — отдельным устойчивым блоком (меняется реже памяти и структуры)
  const list = ai.ctx.db && dbHasAny() ? dbTableList() : '';
  if (list) labels.push('таблицы: ' + fmtNum(dbActive().stats.tables + dbActive().stats.views));
  const text = parts.join('\n\n'), st = stable.join('\n\n');
  return { text, stable: [list, st].filter(Boolean), labels, tokens: Math.round((text.length + st.length + list.length) / 3.5) };
}
/** Можно ли дать ИИ инструменты поиска по схеме */
function aiDbTools() { return !!(ai.ctx.db && dbHasAny() && aiCurrent().def.proto !== 'gemini'); }
/** Чтение и правка файлов проекта инструментами — всегда, когда открыт проект (кроме Gemini) */
function aiProjTools() { return !!(state.project && aiCurrent().def.proto !== 'gemini'); }
/** Наборы инструментов, доступные ИИ сейчас */
function aiToolsets() {
  const sets = [];
  if (ai.mode === 'chat') return sets;
  if (aiDbTools()) sets.push({ tools: DB_TOOLS, run: dbRunTool, label: dbToolLabel, icon: 'database' });
  if (aiProjTools()) {
    sets.push({ tools: PROJECT_TOOLS, run: projRunTool, label: projToolLabel, icon: 'file-code' });
    sets.push({ tools: EDIT_TOOLS, run: editRunTool, label: editToolLabel, icon: 'pencil' });
  }
  return sets;
}
function aiCtxChip(key, label, title) {
  const b = el('button', { class: 'chip' + (ai.ctx[key] ? ' on' : ''), type: 'button', title, text: label });
  b.addEventListener('click', () => { ai.ctx[key] = !ai.ctx[key]; const cfg = aiConfig(); cfg.ctx = ai.ctx; aiSaveConfig(cfg); aiRenderContext(); });
  return b;
}
async function aiRenderContext() {
  if (!ai.built) return;
  const token = ai.ctxToken = (ai.ctxToken || 0) + 1;
  const ms = state.project ? await memState() : null;
  if (token !== ai.ctxToken) return;
  const box = $('#aiCtx'), quick = $('#aiQuick');
  if (ai.mode === 'chat') { box.innerHTML = ''; quick.innerHTML = ''; return; }
  const t = state.active;
  const sel = t && editor && editor.getModel() === t.model ? editor.getSelection() : null;
  box.innerHTML = '';
  if (t) box.append(aiCtxChip('file', '📄 ' + t.name, 'Отправлять текущий файл целиком'));
  if (sel && !sel.isEmpty()) box.append(aiCtxChip('selection', `✂ строки ${sel.startLineNumber}–${sel.endLineNumber}`, 'Отметить выделенный фрагмент'));
  if (state.tabs.length > 1) box.append(aiCtxChip('tabs', `🗂 вкладки (${state.tabs.length - 1})`, 'Отправлять остальные открытые файлы'));
  if (state.project) box.append(aiCtxChip('tree', '🌳 структура', 'Отправлять список файлов проекта. Читать и менять файлы ИИ может и без этого, когда открыт проект'));
  if (ms && ms.any) box.append(aiCtxChip('mem', '🧠 память', 'Передавать ИИ память проекта: AI.md, буфер, решения, глоссарий, план и список документации'));
  if (dbHasAny()) box.append(aiCtxChip('db', '🗄 схема БД', `ИИ видит схему базы ${dbActive().name}: имена таблиц, столбцов, типы, связи и описания — данных из таблиц нет. ` + (aiCurrent().def.proto !== 'gemini' ? 'Нужные таблицы он находит сам через поиск по схеме.' : 'С Gemini передаётся только фрагмент схемы по текущему коду и вопросу.')));
  const size = el('span', { class: 'ai-ctx-size', text: '' });
  box.append(size);
  const c = await aiBuildContext();
  size.textContent = c.tokens ? '≈ ' + tokEst(c.tokens) + ' ток.' : '';
  size.title = 'Примерный размер контекста, который уйдёт вместе с вопросом';
  quick.innerHTML = '';
  const list = t ? (AI_QUICK[t.type] || AI_QUICK.common) : [];
  for (const [label, prompt, fill] of list) {
    quick.append(el('button', {
      class: 'chip', type: 'button', text: label, title: prompt, onclick: () => {
        if (fill) { const i = $('#aiInput'); i.value = prompt; i.focus(); i.setSelectionRange(prompt.length, prompt.length); i.dispatchEvent(new Event('input')); }
        else aiSend(aiAdaptPrompt(prompt));
      }
    }));
  }
}
const aiContextSoon = debounce(() => { aiRenderContext(); memRenderBarSoon(); }, 400);
/** «Верни файл целиком» → «внеси изменения», когда ИИ может править файлы инструментами */
function aiAdaptPrompt(prompt) {
  if (!aiProjTools() || !state.active || !state.active.path) return prompt;
  return prompt.replace(/ Верни (файл|модуль|изменённые файлы) целиком\./, ' Внеси изменения в файлы проекта.');
}

/* ---------- Отправка ---------- */
function aiSystemPrompt() {
  if (ai.mode === 'chat') {
    const extra = (aiConfig().extra || '').trim();
    return AI_CHAT_SYSTEM + (extra ? '\n\nДополнительные указания пользователя:\n' + extra : '');
  }
  let s = AI_SYSTEM;
  s += '\n\n' + (aiProjTools() ? AI_FILES_TOOLS + '\n- Документацию из docs/ читай по необходимости, не угадывай содержимое.' : AI_FILES_BLOCKS);
  if (ai.ctx.mem && state.project) s += '\n\nВ конце системной подсказки может быть «Память проекта»: инструкция (AI.md и подобные) — следуй ей; журнал решений — не меняй принятые решения без явной просьбы; буфер — текущее состояние работы; глоссарий — используй эти термины и имена.';
  if (ai.ctx.db && dbHasAny()) {
    s += `\n\nУ пользователя загружена схема базы данных MS SQL Server (${dbSummary()}). Ниже в системной подсказке — список всех таблиц и представлений с описаниями и заметками пользователя. Пиши запросы только по реальным таблицам и столбцам этой схемы и не придумывай имена.`;
    if (aiDbTools()) s += ' Если точных имён нет в присланном фрагменте — сначала найди их инструментами: search_schema (поиск по словам, имена обычно английские), describe_tables (столбцы, типы, ключи, связи), list_objects. Ищи несколькими словами сразу и смотри связи через внешние ключи, прежде чем писать JOIN.';
    s += ' Учитывай размер таблиц: для больших таблиц избегай SELECT * без условий и предлагай фильтры по ключам и датам.';
  }
  const extra = (aiConfig().extra || '').trim();
  if (extra) s += '\n\nДополнительные указания пользователя:\n' + extra;
  return s;
}
/** Старые ответы: длинные блоки кода заменяются пометкой — актуальный текст ИИ прочитает в проекте */
function aiCompactOld(text) {
  return text.replace(/```([^\n`]*)\n([\s\S]*?)```/g, (all, info, code) => {
    const n = code.split('\n').length;
    if (n <= 30) return all;
    const { path, lang } = aiParseInfo(info);
    return '```' + info + '\n[' + (path ? 'файл ' + path : 'код ' + (lang || '')).trim() + `: ${n} строк — опущено ради экономии; актуальный текст — в проекте]\n` + '```';
  });
}
const AI_HISTORY_BUDGET = 240000;   // символов истории (≈ 70 тыс. токенов) без текущего вопроса
function aiHistory(upto) {
  const src = ai.messages.slice(0, upto);
  const lastUser = src.map(m => m.role).lastIndexOf('user');
  const asstIdx = src.map((m, i) => m.role === 'assistant' ? i : -1).filter(i => i >= 0);
  const keepFull = new Set(asstIdx.slice(-2));
  const out = [];
  src.forEach((m, i) => {
    if (m.role === 'user') {
      const content = i === lastUser && m.ctx ? m.ctx + '\n\n---\n' + m.text : m.text;
      out.push({ role: 'user', content });
    } else if (m.role === 'assistant' && (m.text || (m.edits && m.edits.length)) && !m.error) {
      const text = keepFull.has(i) ? m.text : aiCompactOld(m.text || '');
      out.push({ role: 'assistant', content: ((text || '(изменения внесены инструментами)') + aiEditsNote(m)).trim() });
    }
  });
  const merged = [];
  for (const m of out) {
    const last = merged[merged.length - 1];
    if (last && last.role === m.role) last.content += '\n\n' + m.content; else merged.push(Object.assign({}, m));
  }
  while (merged.length && merged[0].role !== 'user') merged.shift();
  let res = merged.slice(-24);
  // слишком длинная история — отбрасываем самые старые пары вопрос-ответ
  const size = () => res.slice(0, -1).reduce((n, m) => n + m.content.length, 0);
  while (res.length > 2 && size() > AI_HISTORY_BUDGET) { res = res.slice(2); while (res.length && res[0].role !== 'user') res.shift(); }
  return res;
}
async function aiSend(text, opts = {}) {
  if (!ai.built) aiBuildPanel();
  const input = $('#aiInput');
  const fromInput = text == null;
  text = (fromInput ? input.value : text).trim();
  if (!text || ai.busy || ai.sending) return;
  if (!aiReady()) { aiOpenPanel(); aiSettingsDialog(); return; }
  ai.sending = true;
  let ctx;
  try { ctx = await aiBuildContext(text); } finally { ai.sending = false; }
  ai.messages.push({ role: 'user', text, display: opts.label || null, auto: opts.auto || null, ctx: ctx.text, stable: ctx.stable, ctxLabels: ctx.labels, ts: Date.now() });
  aiSaveChat(); // вопрос не пропадёт, если ответа не дождутся
  if (fromInput) { input.value = ''; input.style.height = 'auto'; }
  await aiRun();
}
const aiAddUsage = (a, b) => { const r = Object.assign({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, a); for (const k of Object.keys(r)) r[k] += (b && b[k]) || 0; return r; };
/**
 * Получить ответ ИИ на последний вопрос. cont — продолжить последний ответ, оборванный по лимиту длины.
 * Оборванный ответ продолжается сам (до 2 раз); правки файлов инструментами копятся в asst.edits.
 */
async function aiRun({ cont = false } = {}) {
  const cur = aiCurrent();
  let asst = ai.messages[ai.messages.length - 1];
  if (cont && asst && asst.role === 'assistant') { asst.pending = true; asst.stop = null; asst.stopped = false; asst.error = null; }
  else {
    cont = false;
    asst = { role: 'assistant', text: '', thinking: '', model: cur.model, provider: cur.provider, effort: aiEffortFor(cur.provider, cur.model, cur.effort), ts: Date.now(), pending: true };
    ai.messages.push(asst);
  }
  aiRenderMessages(true);
  ai.busy = true; ai.ctrl = new AbortController(); aiRenderSend();
  const asstAt = ai.messages.indexOf(asst);
  const history = aiHistory(asstAt);
  const sets = aiToolsets();
  const setOf = name => sets.find(s => s.tools.some(t => t.name === name));
  const userMsg = ai.messages.slice(0, asstAt).reverse().find(m => m.role === 'user');
  // правки файлов этого ответа (при продолжении — дополняем прежние)
  asst.edits = asst.edits || [];
  ai.staged = new Map(asst.edits.map(e => [e.path, e]));
  ai.stagedTo = asst.edits;
  const signal = ai.ctrl.signal;
  try {
    for (let pass = 0; ; pass++) {
      const msgs = asst.text ? [...history, { role: 'assistant', content: asst.text }, { role: 'user', content: AI_CONTINUE }] : history;
      const r = await aiStream({
        system: aiSystemPrompt(), systemExtra: (userMsg && userMsg.stable) || '', messages: msgs, signal,
        tools: sets.length ? sets.flatMap(s => s.tools) : null,
        runTool: sets.length ? (name, input) => { const s = setOf(name); return s ? s.run(name, input) : 'Неизвестный инструмент: ' + name; } : null,
        on: {
          tool: x => { asst.status = null; const s = setOf(x.name); (asst.steps = asst.steps || []).push({ ic: s ? s.icon : 'zap', text: s ? s.label(x.name, x.input, x.result) : x.name }); aiUpdateMsgSoon(asst); },
          text: d => { asst.status = null; asst.text += d; aiUpdateMsgSoon(asst); },
          thinking: d => { asst.status = null; asst.thinking += d; aiUpdateMsgSoon(asst); },
          retry: x => { asst.status = (x.status === 429 ? 'Лимит запросов сервиса' : 'Сервис перегружен') + ` — повтор через ${x.wait} с (попытка ${x.attempt})`; aiUpdateMsgSoon(asst); },
        }
      });
      asst.usage = aiAddUsage(asst.usage, r.usage);
      asst.stop = r.stop;
      if (!aiTruncated(r.stop) || !asst.text.trim() || pass >= 2 || signal.aborted) break;
      (asst.steps = asst.steps || []).push({ ic: 'refresh', text: 'Ответ длинный — продолжаю с места остановки' });
      aiUpdateMsgSoon(asst);
    }
  } catch (e) {
    if (e.name === 'AbortError') asst.stopped = true;
    else { asst.error = e.message; asst.errorKind = e.kind; }
  } finally {
    asst.pending = false; asst.status = null; ai.busy = false; ai.ctrl = null; ai.staged = null; ai.stagedTo = null;
    for (const e of asst.edits) { if (e.orig != null) e.base = hashStr(normEol(e.orig)); delete e.orig; } // base — от какого текста правка
    if (!asst.edits.length) delete asst.edits;
    aiUpdateMsg(asst); aiRenderSend(); aiSaveChat();
  }
  // «Закрыть сессию» / заполнение памяти — сразу предлагаем применить файлы из ответа
  if (userMsg && userMsg.auto === 'mem' && !asst.error && !asst.stopped) {
    const files = [...(asst._blocks || []).filter(b => b.path), ...(asst.edits || []).map(e => ({ path: e.path, code: e.text }))];
    if (files.length) {
      const r = await aiApplyAll(files, { autoSave: true, title: 'Обновить память проекта' });
      if (r && asst.edits) { asst.editsApplied = true; aiUpdateMsg(asst); aiSaveChat(); }
      memRenderBar();
    }
  }
}
function aiContinue() { if (!ai.busy) aiRun({ cont: true }); }
function aiStop() { if (ai.ctrl) ai.ctrl.abort(); }
function aiRegenerate() {
  if (ai.busy) return;
  while (ai.messages.length && ai.messages[ai.messages.length - 1].role === 'assistant') ai.messages.pop();
  if (!ai.messages.length) return;
  aiRun();
}
function aiOpenPanel({ focus = true } = {}) {
  settings.rightPanel = true; saveSettings(); applyLayout();
  showRightTab('ai');
  if (focus) setTimeout(() => { const i = $('#aiInput'); if (i) i.focus(); }, 30);
}
async function aiAsk(prompt) { aiOpenPanel({ focus: false }); await aiSend(prompt); }

/* ---------- Отрисовка сообщений ---------- */
const AI_EXT_LANG = { html: 'html', htm: 'html', css: 'css', js: 'javascript', mjs: 'javascript', json: 'json', sql: 'sql', md: 'markdown', bas: 'vba', cls: 'vba', vba: 'vba', py: 'python', ts: 'typescript', xml: 'xml', yml: 'yaml', yaml: 'yaml', sh: 'bash', ps1: 'powershell', txt: 'plaintext', csv: 'plaintext', svg: 'xml' };
function aiParseInfo(info) {
  info = (info || '').trim();
  let path = '', lang = '';
  const m = /(?:^|\s)(?:file|path|filename|файл)\s*[=:]\s*["']?([^\s"']+)["']?/i.exec(info);
  if (m) path = m[1];
  const first = info.split(/\s+/)[0] || '';
  if (/^(file|path|filename|файл)\s*[=:]/i.test(first)) lang = '';
  else if (/^[\w+#-]+:[^\s]+\.\w+$/.test(first) && !path) { lang = first.split(':')[0]; path = first.slice(lang.length + 1); }
  else if (!path && /\.[a-z0-9]{1,6}$/i.test(first) && /[\w-]/.test(first) && !/^\.\w+$/.test(first)) { path = first; }
  else lang = first;
  path = path ? normalizePath(path.replace(/^\.\//, '')) : '';
  if (!lang && path) lang = AI_EXT_LANG[extOf(path)] || '';
  return { lang: lang.toLowerCase(), path };
}
const AI_FILE_HINT = /(?:^|[\s*_`(])((?:[\w.-]+\/)*[\w.-]+\.(?:html?|css|js|mjs|json|sql|md|bas|cls|py|ts|xml|ya?ml|txt|svg|csv))[`*_)]*\s*[:：]?\s*$/i;
function aiRenderMarkdown(text, blocks) {
  if (!window.marked) return '<p>' + escHtml(text).replace(/\n/g, '<br>') + '</p>';
  mdSetup();
  const tokens = window.marked.lexer(text);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type !== 'code') continue;
    const info = aiParseInfo(t.lang);
    if (!info.path) {
      let k = i - 1; while (k >= 0 && tokens[k].type === 'space') k--;
      const prev = tokens[k];
      if (prev && (prev.type === 'paragraph' || prev.type === 'heading')) {
        const mm = AI_FILE_HINT.exec(prev.text.split('\n').pop());
        if (mm) t.lang = (t.lang ? t.lang.split(/\s+/)[0] : (AI_EXT_LANG[extOf(mm[1])] || '')) + ' file=' + mm[1];
      }
    }
  }
  const renderer = new window.marked.Renderer();
  renderer.code = function (a, b) {
    const code = typeof a === 'object' && a ? a.text : a;
    const infoStr = typeof a === 'object' && a ? a.lang : b;
    const { lang, path } = aiParseInfo(infoStr);
    const i = blocks.length;
    blocks.push({ code, lang, path });
    let hl = escHtml(code);
    const hlLang = { vba: 'vbnet', html: 'xml', tsql: 'sql' }[lang] || lang;
    const own = syntaxCodeHtml(code, lang); // своя подсветка — как в редакторе
    if (own) hl = own; else if (window.hljs && hlLang && hljs.getLanguage(hlLang)) { try { hl = hljs.highlight(code, { language: hlLang, ignoreIllegals: true }).value; } catch { } }
    const btn = (act, ic, label, cls = '') => `<button type="button" class="ai-code-btn ${cls}" data-act="${act}" data-i="${i}">${icon(ic)}<span>${label}</span></button>`;
    const head = path
      ? `<span class="ai-code-path">${icon('file-code')}<span>${escHtml(path)}</span></span><span class="flex1"></span>${btn('apply', 'check', 'Применить', 'primary')}${btn('copy', 'copy', '')}`
      : `<span class="ai-code-lang">${escHtml(lang || 'код')}</span><span class="flex1"></span>${btn('insert', 'arrow-down', 'Вставить')}${btn('newtab', 'file-plus', 'В новую вкладку')}${btn('copy', 'copy', '')}`;
    return `<div class="ai-code"><div class="ai-code-head">${head}</div><pre><code class="hljs">${hl}</code></pre></div>`;
  };
  renderer.checkbox = c => (c && typeof c === 'object' ? c.checked : c) ? '☑ ' : '☐ ';
  const html = window.marked.parser(tokens, { renderer, gfm: true });
  return window.DOMPurify ? aiSafeHtml(html) : escHtml(html);
}
/** Ответ ИИ — чужой текст: без стилей, форм и картинок (картинка с чужого сайта может унести данные), ссылки — в новой вкладке */
function aiSafeHtml(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = DOMPurify.sanitize(html, { ADD_ATTR: ['data-act', 'data-i', 'target'], FORBID_TAGS: ['style', 'form', 'input', 'select', 'textarea', 'dialog', 'image', 'feimage'], FORBID_ATTR: ['style', 'formaction', 'action', 'background'] });
  for (const i of tpl.content.querySelectorAll('img,video,audio,source,picture')) i.replaceWith(document.createTextNode(i.getAttribute('alt') || ''));
  for (const a of tpl.content.querySelectorAll('a[href]')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
  return tpl.innerHTML;
}
function aiHelloView() {
  const box = el('div', { class: 'ai-hello' });
  box.append(el('h4', { html: icon('sparkles') + '<span>ИИ-помощник</span>' }));
  if (!aiReady()) {
    box.append(el('div', { text: 'Подключите Claude или другой ИИ — понадобится ключ API. Ключ хранится только в этом браузере и отправляется напрямую выбранному сервису.' }));
    const sel = el('select', { class: 'cp-input' });
    for (const [id, p] of Object.entries(AI_PROVIDERS)) sel.append(el('option', { value: id, text: p.label, selected: id === aiConfig().provider || null }));
    const key = el('input', { class: 'cp-input', type: 'password', placeholder: 'Ключ API', autocomplete: 'off', spellcheck: 'false' });
    const hint = el('div', { class: 'field-hint' });
    const upd = () => { const p = AI_PROVIDERS[sel.value]; key.placeholder = 'Ключ API (' + p.keyHint + ')'; hint.innerHTML = escHtml(p.note) + (p.keyUrl ? ` <a href="${p.keyUrl}" target="_blank" rel="noopener">Получить ключ →</a>` : ''); };
    sel.addEventListener('change', upd); upd();
    const go = el('button', {
      class: 'btn btn-primary', type: 'button', html: icon('key') + '<span>Подключить</span>', onclick: () => {
        const p = sel.value, k = key.value.trim();
        if (!k && !AI_PROVIDERS[p].keyOptional) { key.focus(); return; }
        const cfg = aiConfig(); cfg.provider = p; aiSaveConfig(cfg);
        aiSetKey(p, k, cfg.remember);
        if (p === 'custom') { aiSettingsDialog(); return; }
        aiRenderTop(); aiRenderMessages(); toast('ИИ подключён: ' + AI_PROVIDERS[p].short, 'ok', 1600);
      }
    });
    key.addEventListener('keydown', e => { if (e.key === 'Enter') go.click(); });
    box.append(el('div', { class: 'ai-setup' }, sel, key, hint, el('div', { style: { display: 'flex', gap: '6px' } }, go, el('button', { class: 'btn', type: 'button', text: 'Подробнее…', onclick: () => aiSettingsDialog() }))));
    return box;
  }
  if (ai.mode === 'chat') box.append(el('div', { text: 'Обычный чат: вопросы, идеи, тексты, обсуждение задач — без файлов и кода. Когда дойдёт до разработки, нажмите «В разработку»: разговор переедет в проект, и ИИ заполнит по нему память проекта.' }));
  else box.append(el('div', { text: 'Спросите что угодно о коде. Я вижу открытый файл, а в проекте сам читаю и правлю нужные файлы — даже закрытые. Файл можно назвать в вопросе или выбрать через «@». Изменения применяются после просмотра.' }));
  const ex = el('div', { class: 'ai-examples' });
  for (const e of ai.mode === 'chat' ? AI_CHAT_EXAMPLES : AI_EXAMPLES) ex.append(el('button', { class: 'ai-example', type: 'button', text: e, onclick: () => { const i = $('#aiInput'); i.value = e; i.focus(); i.dispatchEvent(new Event('input')); } }));
  box.append(ex);
  return box;
}
function aiMsgView(m, isLast) {
  const wrap = el('div', { class: 'ai-msg ' + m.role });
  if (m.role === 'user') {
    wrap.append(el('div', { class: 'ai-bubble' + (m.auto ? ' auto' : ''), text: m.display || m.text, title: m.display ? m.text : null }));
    if (m.ctxLabels && m.ctxLabels.length) wrap.append(el('div', { class: 'ai-ctx-note' }, ...m.ctxLabels.map(l => el('span', { text: l }))));
    return wrap;
  }
  wrap.append(el('div', { class: 'ai-who', html: icon('sparkles') + '<span>ИИ</span>' }, el('small', { text: aiModelLabel(m.model) + (m.effort && m.effort !== 'auto' ? ' · ' + EFFORT_LABEL[m.effort].toLowerCase() : ''), title: m.model || '' })));
  if (m.steps && m.steps.length) wrap.append(el('div', { class: 'ai-steps' }, ...m.steps.map(s => el('div', { html: icon(typeof s === 'string' ? 'database' : s.ic) + `<span>${escHtml(typeof s === 'string' ? s : s.text)}</span>` }))));
  if (m.thinking) {
    const d = el('details', { class: 'ai-think' }, el('summary', { text: m.pending && !m.text ? 'Размышляет…' : 'Ход рассуждений' }), el('div', { text: m.thinking }));
    wrap.append(d);
  }
  const blocks = [];
  if (m.text) wrap.append(el('div', { class: 'ai-body', html: aiRenderMarkdown(m.text, blocks) }));
  m._blocks = blocks;
  if (m.edits && m.edits.length) wrap.append(aiEditsView(m));
  if (m.pending && (!m.text || m.status)) wrap.append(el('div', { class: 'ai-status' + (m.status ? ' wait' : '') }, el('span', { class: 'ai-typing', html: '<i></i><i></i><i></i>' }), el('span', { text: m.status || (m.thinking && !m.text ? 'Думает…' : 'Пишет…') })));
  if (m.error) {
    wrap.append(el('div', { class: 'ai-err' }, el('b', { text: 'Не удалось получить ответ' }), el('div', { text: m.error, style: { whiteSpace: 'pre-wrap' } }),
      el('div', { style: { display: 'flex', gap: '6px' } },
        el('button', { class: 'btn btn-sm', type: 'button', text: 'Настройки ИИ', onclick: () => aiSettingsDialog() }),
        isLast ? el('button', { class: 'btn btn-sm btn-primary', type: 'button', text: 'Повторить', onclick: () => aiRegenerate() }) : null)));
  }
  if (!m.pending && !m.error) {
    const files = blocks.filter(b => b.path);
    if (files.length >= 2) wrap.append(el('div', { class: 'ai-apply-all' }, el('button', { class: 'btn btn-sm', type: 'button', html: icon('check') + `<span>Применить все файлы (${files.length})</span>`, dataset: { act: 'applyall' } })));
    const foot = el('div', { class: 'ai-foot' });
    if (m.stopped) foot.append(el('span', { text: 'Остановлено' }));
    if (aiTruncated(m.stop)) {
      foot.append(el('span', { class: 'ai-cut', text: 'Ответ обрезан по лимиту длины' }));
      if (isLast) foot.append(el('button', { class: 'ai-code-btn primary', type: 'button', html: icon('play') + '<span>Продолжить</span>', dataset: { act: 'cont' } }));
    }
    if (m.usage && (m.usage.input || m.usage.output || m.usage.cacheRead)) {
      const u = m.usage, inAll = (u.input || 0) + (u.cacheRead || 0) + (u.cacheWrite || 0);
      foot.append(el('span', {
        text: `${tokEst(inAll)}${u.cacheRead ? ' (кэш ' + tokEst(u.cacheRead) + ')' : ''} → ${tokEst(u.output || 0)} ток.`,
        title: 'Токены: запрос → ответ' + (u.cacheRead ? `\nИз кэша: ${u.cacheRead} — стоят в 10–20 раз дешевле и не расходуют лимит в минуту` : '') + (u.cacheWrite ? `\nЗаписано в кэш: ${u.cacheWrite}` : ''),
      }));
    }
    foot.append(el('span', { class: 'flex1' }));
    if (m.text) foot.append(el('button', { class: 'ai-code-btn', type: 'button', html: icon('copy') + '<span>Копировать</span>', dataset: { act: 'copymsg' } }));
    if (isLast) foot.append(el('button', { class: 'ai-code-btn', type: 'button', html: icon('refresh') + '<span>Ещё раз</span>', dataset: { act: 'regen' } }));
    wrap.append(foot);
  }
  return wrap;
}
function aiRenderMessages(toBottom = true) {
  const box = $('#aiMsgs');
  if (!box) return;
  box.innerHTML = '';
  aiRenderBar();
  if (!ai.messages.length) { box.append(aiHelloView()); aiRenderTop(); return; }
  ai.messages.forEach((m, i) => { const v = aiMsgView(m, i === ai.messages.length - 1); v._msg = m; m._el = v; box.append(v); });
  if (toBottom) box.scrollTop = box.scrollHeight;
  aiRenderTop();
}
function aiUpdateMsg(m) {
  const box = $('#aiMsgs');
  if (!box || !m._el || !m._el.isConnected) { aiRenderMessages(); return; }
  const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  const v = aiMsgView(m, ai.messages[ai.messages.length - 1] === m);
  v._msg = m;
  const open = m._el.querySelector('details.ai-think[open]');
  if (open) { const d = v.querySelector('details.ai-think'); if (d) d.open = true; }
  m._el.replaceWith(v); m._el = v;
  if (stick) box.scrollTop = box.scrollHeight;
}
let _aiUpd = null;
function aiUpdateMsgSoon(m) { if (_aiUpd) return; _aiUpd = setTimeout(() => { _aiUpd = null; aiUpdateMsg(m); }, 60); }

async function aiOnMessagesClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const msgEl = b.closest('.ai-msg');
  const m = msgEl && msgEl._msg;
  if (!m) return;
  const act = b.dataset.act;
  const blk = m._blocks && m._blocks[+b.dataset.i];
  if (act === 'copy' && blk) copyText(blk.code).then(() => toast('Скопировано', 'ok', 1000));
  else if (act === 'insert' && blk) aiInsertCode(blk.code, blk.lang);
  else if (act === 'newtab' && blk) aiCodeToNewTab(blk.code, blk.lang);
  else if (act === 'apply' && blk) aiApplyFile(blk.path, blk.code);
  else if (act === 'applyall') aiApplyAll(m._blocks.filter(x => x.path));
  else if (act === 'copymsg') copyText(m.text).then(() => toast('Ответ скопирован', 'ok', 1000));
  else if (act === 'regen') aiRegenerate();
  else if (act === 'cont') aiContinue();
  else if (act === 'editsall' && m.edits) aiApplyEdits(m);
  else if (act === 'editone' && m.edits) aiApplyEditOne(m, +b.dataset.i);
}

/* ---------- Применение кода из ответа ---------- */
const AI_LANG_TYPE = { sql: 'sql', tsql: 'sql', markdown: 'md', md: 'md', json: 'json', vba: 'vba', vb: 'vba', vbnet: 'vba', html: 'html', xml: 'html', css: 'css', javascript: 'js', js: 'js' };
function aiInsertCode(code, lang) {
  const t = state.active;
  if (!t) { aiCodeToNewTab(code, lang); return; }
  activateTab(t);
  editor.pushUndoStop();
  editor.executeEdits('ai-insert', editor.getSelections().map(s => ({ range: s, text: code, forceMoveMarkers: true })));
  editor.pushUndoStop();
  editor.focus();
  toast('Код вставлен (Ctrl+Z — отменить)', 'ok', 1500);
}
function aiCodeToNewTab(code, lang) { newUntitled(AI_LANG_TYPE[lang] || 'text', code); }
function withNl(code) { return code.replace(/\s+$/, '') + '\n'; }
async function aiTargetStatus(path, code) {
  const tab = state.project ? findTabByPath(path) : state.tabs.find(t => t.untitled && t.name === baseName(path));
  if (tab) return normEol(tab.model.getValue()).trimEnd() === normEol(code).trimEnd() ? 'same' : 'mod';
  if (state.project && await projectFileExists(path)) { const cur = await readProjectText(path); return cur != null && normEol(cur).trimEnd() === normEol(code).trimEnd() ? 'same' : 'mod'; }
  return 'new';
}
async function aiCreateFile(path, code, { open = true } = {}) {
  if (state.project) {
    const d = fileDefaults(typeFor(path));
    const body = d.eol === 'CRLF' ? withNl(code).replace(/\r?\n/g, '\r\n') : withNl(code);
    const h = await writeFileAt(state.project.handle, path, encodeText(body, d.encoding).bytes);
    await treeAfterWrite(path);
    if (open) return openFileHandle(h, { path });
    return null;
  }
  const d = fileDefaults(typeFor(path));
  const t = createTab({ name: baseName(path), text: withNl(code), untitled: true, encoding: d.encoding, eol: d.eol });
  t._wasDirty = true;
  if (open) activateTab(t); else renderTabs();
  return t;
}
async function aiApplyFile(path, code) {
  path = normalizePath(path);
  if (!path) return;
  try {
    const st = await aiTargetStatus(path, code);
    if (st === 'new') { await aiCreateFile(path, code); toast('Файл создан: ' + path, 'ok', 1800); return; }
    if (st === 'same') { toast('В файле уже такой код', 'info', 1500); }
    const tab = state.project ? await openFileByPath(path) : state.tabs.find(t => t.untitled && t.name === baseName(path));
    if (!tab) return;
    activateTab(tab);
    if (st === 'same') return;
    openProposal(tab, withNl(code), `ИИ предлагает изменить ${tab.name}`);
  } catch (e) { toast('Не удалось применить: ' + e.message, 'error', 5000); }
}
async function aiApplyAll(blocks, { autoSave = false, title = 'Применить файлы из ответа' } = {}) {
  const uniq = new Map();
  for (const b of blocks) uniq.set(normalizePath(b.path), b.code);
  const rows = [];
  for (const [path, code] of uniq) rows.push({ path, code, status: await aiTargetStatus(path, code) });
  const list = el('div', { class: 'apply-list' });
  for (const r of rows) {
    const cb = el('input', { type: 'checkbox', checked: r.status !== 'same' || null });
    r.cb = cb;
    list.append(el('label', { class: 'apply-row' }, cb, el('code', { text: r.path }),
      el('span', { class: 'apply-tag ' + r.status, text: { new: 'новый', mod: 'изменён', same: 'без изменений' }[r.status] })));
  }
  const saveCb = el('input', { type: 'checkbox', checked: autoSave || null });
  const ok = await openModal({
    title, width: 520,
    body: el('div', null, list,
      state.project ? el('label', { class: 'check', style: { marginTop: '10px' } }, saveCb, el('span', { text: 'Сразу сохранить изменённые файлы' })) : null,
      el('div', { class: 'field-hint', text: state.project ? 'Новые файлы создаются и сохраняются в проекте. Изменённые открываются во вкладках с новым текстом. Отменить — Ctrl+Z в файле.' : 'Проект не открыт — файлы откроются как новые вкладки.' })),
    buttons: [{ label: 'Отмена', value: false }, { label: 'Применить', primary: true, value: true }]
  });
  if (!ok) return null;
  let created = 0, changed = 0, first = null;
  for (const r of rows) {
    if (!r.cb.checked) continue;
    try {
      if (r.status === 'new') { const t = await aiCreateFile(r.path, r.code, { open: false }); created++; first = first || r.path; if (t && !state.project) first = t; }
      else {
        const tab = state.project ? (findTabByPath(r.path) || await openFileHandle(await resolveFileHandle(r.path), { path: r.path, activate: false })) : state.tabs.find(t => t.untitled && t.name === baseName(r.path));
        if (!tab) continue;
        tab.model.pushStackElement();
        tab.model.pushEditOperations([], [{ range: tab.model.getFullModelRange(), text: withNl(r.code) }], () => null);
        tab.model.pushStackElement();
        if (saveCb.checked && state.project) await saveTab(tab, { quiet: true });
        changed++; first = first || r.path;
      }
    } catch (e) { toast(`${r.path}: ${e.message}`, 'error', 5000); }
  }
  if (state.project) {
    const html = rows.find(r => r.cb.checked && /\.html?$/i.test(r.path));
    const target = html ? html.path : (typeof first === 'string' ? first : null);
    if (target) await openFileByPath(target);
  } else if (first && typeof first === 'object') activateTab(first);
  renderTabs();
  toast(`Создано: ${created}, изменено: ${changed}${changed && !saveCb.checked ? ' — сохраните изменения' : ''}`, 'ok', 3000);
  return { created, changed };
}

/** Показать предложенные изменения в окне сравнения с кнопками «Принять» / «Отклонить» */
function openProposal(tab, newText, title) {
  openDiff({ kind: 'text', text: tab.model.getValue(), tab, title: tab.name + ' — сейчас' }, { kind: 'text', text: newText, tab, title: 'Предложение ИИ (можно править)' }, {
    proposal: true,
    note: title,
    onAccept: text => {
      if (!state.tabs.includes(tab)) return;
      activateTab(tab);
      editor.pushUndoStop();
      editor.executeEdits('ai-apply', [{ range: tab.model.getFullModelRange(), text }]);
      editor.pushUndoStop();
      toast('Изменения применены — сохраните файл (Ctrl+S). Отменить: Ctrl+Z', 'ok', 3000);
    },
  });
}

/* ---------- «Изменить с ИИ» (Ctrl+I) ---------- */
function aiExtractCode(text, md = false) {
  // в Markdown свои блоки кода: берём до последней ограды
  const m = (md && /```[^\n]*\n([\s\S]*)\n```\s*$/.exec(text.trim())) || /```[^\n]*\n([\s\S]*?)```/.exec(text) || /```[^\n]*\n([\s\S]*)$/.exec(text);
  return m ? m[1].replace(/\s+$/, '') : null;
}
async function aiEditSelection(preset) {
  const tab = state.active;
  if (!tab) { toast('Откройте файл', 'info'); return; }
  if (!aiReady()) { aiSettingsDialog(); return; }
  const m = tab.model;
  const sel = editor.getSelection();
  const whole = !sel || sel.isEmpty();
  const range = whole ? m.getFullModelRange() : new monaco.Range(sel.startLineNumber, 1, sel.endColumn === 1 && sel.endLineNumber > sel.startLineNumber ? sel.endLineNumber - 1 : sel.endLineNumber, 1);
  const r = whole ? range : new monaco.Range(range.startLineNumber, 1, range.endLineNumber, m.getLineMaxColumn(range.endLineNumber));
  const original = m.getValueInRange(r);
  let instruction = preset;
  if (!instruction) {
    const ta = el('textarea', { class: 'cp-input', rows: '3', placeholder: 'Например: добавь обработку ошибок; переведи комментарии на русский; оптимизируй запрос…' });
    const presets = { sql: ['Оптимизируй запрос', 'Отформатируй и добавь комментарии', 'Перепиши через CTE', 'Добавь TRY/CATCH'], vba: ['Добавь обработку ошибок', 'Ускорь через массивы', 'Добавь комментарии', 'Переименуй переменные понятно'], html: ['Сделай адаптивным', 'Улучши разметку (семантика)', 'Добавь стили для красоты'], css: ['Сделай адаптивным', 'Добавь тёмную тему', 'Упрости'], js: ['Исправь ошибки', 'Перепиши через async/await', 'Добавь комментарии'], json: ['Отсортируй по полю id', 'Добавь поле', 'Исправь ошибки'], md: ['Исправь опечатки', 'Сократи', 'Оформи списком'] }[tab.type] || ['Исправь ошибки', 'Добавь комментарии', 'Улучши читаемость'];
    let closeFn;
    const chips = el('div', { class: 'ai-edit-presets' }, ...presets.map(p => el('button', { class: 'chip', type: 'button', text: p, onclick: () => { ta.value = p; closeFn && closeFn(); } })));
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); closeFn && closeFn(); } });
    const res = await openModal({
      title: whole ? 'Изменить файл с ИИ' : `Изменить строки ${r.startLineNumber}–${r.endLineNumber} с ИИ`, width: 520,
      body: el('div', null, el('label', { class: 'field-label', text: 'Что сделать?' }), ta, chips, el('div', { class: 'field-hint', text: 'Результат откроется в окне сравнения — его можно поправить, принять или отклонить.' })),
      onOpen: ({ close }) => { closeFn = () => close(ta.value.trim() || null); setTimeout(() => ta.focus(), 40); },
      autofocus: false,
      buttons: [{ label: 'Отмена', value: null }, { label: 'Изменить', primary: true, onClick: () => ta.value.trim() || false }]
    });
    if (!res) return;
    instruction = res;
  }
  const lang = fenceLang(tab.type, tab.lang);
  const full = m.getValue();
  let prompt = `Файл: ${tab.path || tab.name}\n`;
  if (tab.type === 'sql' && ai.ctx.db && dbHasAny()) prompt += dbContextFor(original + '\n' + (whole ? '' : full.slice(0, 100000)), instruction, { budget: 16000 }) + '\n\n';
  if (!whole && full.length < 80000) prompt += `Весь файл для понимания контекста:\n\`\`\`${lang}\n${full}\n\`\`\`\n\n`;
  prompt += (whole ? 'Изменяемый код (весь файл):' : `Изменяемый фрагмент (строки ${r.startLineNumber}–${r.endLineNumber}):`) + `\n\`\`\`${lang}\n${original}\n\`\`\`\n\nЗадача: ${instruction}\n\nВерни только новый вариант ${whole ? 'файла' : 'фрагмента'} целиком в одном блоке кода.`;
  const ctrl = new AbortController();
  const n = $('#notice');
  n.className = 'notice notice-info'; n.innerHTML = '';
  const status = el('span', { class: 'notice-text', text: 'ИИ изменяет код…' });
  n.append(el('span', { class: 'notice-ic', html: icon('sparkles') }), status, el('button', { class: 'btn btn-sm', text: 'Отменить', onclick: () => ctrl.abort() }));
  n.hidden = false;
  let out = '', done; const ver = m.getVersionId();
  try {
    done = await aiStream({ system: AI_EDIT_SYSTEM, messages: [{ role: 'user', content: prompt }], signal: ctrl.signal, on: { text: d => { out += d; status.textContent = `ИИ изменяет код… получено ${out.length} символов`; }, thinking: () => { if (!out) status.textContent = 'ИИ обдумывает задачу…'; } } });
  } catch (e) {
    hideNotice();
    if (e.name !== 'AbortError') toast(e.message, 'error', 7000);
    return;
  }
  hideNotice();
  if (done && aiTruncated(done.stop)) { toast('Ответ оборвался по лимиту длины — выделите меньший фрагмент', 'warn', 6000); return; }
  if (m.isDisposed() || m.getVersionId() !== ver) { toast('Файл изменился, пока ИИ отвечал — повторите', 'warn', 6000); return; }
  let code = aiExtractCode(out, tab.type === 'md');
  if (code == null) code = out.trim();
  if (!code) { toast('ИИ вернул пустой ответ', 'warn'); return; }
  const so = m.getOffsetAt(r.getStartPosition()), eo = m.getOffsetAt(r.getEndPosition());
  const proposed = full.slice(0, so) + code.replace(/\r?\n/g, tab.eol === 'CRLF' ? '\r\n' : '\n') + full.slice(eo);
  openProposal(tab, proposed, `«${instruction}» — ${tab.name}`);
}

/* ---------- Настройки ИИ ---------- */
async function aiSettingsDialog() {
  const cfg = aiConfig();
  const draft = { provider: cfg.provider, keys: {}, models: Object.assign({}, cfg.models), bases: Object.assign({}, cfg.bases), lists: {} };
  for (const p of Object.keys(AI_PROVIDERS)) draft.keys[p] = aiGetKey(p);
  const sel = el('select', { class: 'cp-input' });
  for (const [id, p] of Object.entries(AI_PROVIDERS)) sel.append(el('option', { value: id, text: p.label }));
  const note = el('div', { class: 'field-hint' });
  const keyInp = el('input', { class: 'cp-input', type: 'password', autocomplete: 'off', spellcheck: 'false' });
  const eye = el('button', { class: 'btn', type: 'button', title: 'Показать / скрыть ключ', html: icon('eye'), onclick: () => { keyInp.type = keyInp.type === 'password' ? 'text' : 'password'; } });
  const keyLink = el('a', { target: '_blank', rel: 'noopener', text: 'Получить ключ →' });
  const modelInp = el('input', { class: 'cp-input', type: 'text', autocomplete: 'off', spellcheck: 'false', list: 'aiModelList' });
  const dl = el('datalist', { id: 'aiModelList' });
  const loadBtn = el('button', { class: 'btn', type: 'button', html: icon('refresh') + '<span>Загрузить список</span>' });
  const baseInp = el('input', { class: 'cp-input', type: 'text', autocomplete: 'off', spellcheck: 'false' });
  const maxInp = el('input', { class: 'cp-input', type: 'number', min: '1024', max: '1000000', step: '1024', value: cfg.maxOut || '', placeholder: 'авто — максимум модели' });
  const remember = el('input', { type: 'checkbox', checked: cfg.remember || null });
  const showTh = el('input', { type: 'checkbox', checked: cfg.showThinking !== false || null });
  const extra = el('textarea', { class: 'cp-input', rows: '2', placeholder: 'Например: отвечай кратко; имена таблиц у нас в схеме dbo; используй табы для отступов' });
  extra.value = cfg.extra || '';
  const test = el('div', { class: 'ai-test' });
  const testBtn = el('button', { class: 'btn', type: 'button', html: icon('zap') + '<span>Проверить подключение</span>' });
  const warn = el('div', { class: 'ai-note' });
  const stash = () => { const p = draft.provider; draft.keys[p] = keyInp.value.trim(); draft.models[p] = modelInp.value.trim(); const b = baseInp.value.trim().replace(/\/+$/, ''); if (b && b !== AI_PROVIDERS[p].base) draft.bases[p] = b; else delete draft.bases[p]; };
  const fill = () => {
    const p = draft.provider, def = AI_PROVIDERS[p];
    sel.value = p;
    note.textContent = def.note;
    warn.hidden = !def.warn; warn.textContent = def.warn ? def.note : '';
    note.hidden = !!def.warn;
    keyInp.value = draft.keys[p] || ''; keyInp.placeholder = def.keyHint;
    keyLink.hidden = !def.keyUrl; if (def.keyUrl) keyLink.href = def.keyUrl;
    modelInp.value = draft.models[p] || def.def; modelInp.placeholder = def.def || 'название модели';
    dl.innerHTML = ''; for (const m of def.models) dl.append(el('option', { value: m }));
    baseInp.value = draft.bases[p] || def.base; baseInp.placeholder = def.base;
    maxRow.hidden = false;
    test.textContent = ''; test.className = 'ai-test';
  };
  sel.addEventListener('change', () => { stash(); draft.provider = sel.value; fill(); if (sel.value === 'openrouter' && !draft.keys.openrouter) loadBtn.click(); });
  loadBtn.addEventListener('click', async () => {
    stash();
    const p = draft.provider;
    loadBtn.disabled = true; test.className = 'ai-test'; test.textContent = 'Загружаю список моделей…';
    try {
      const list = await aiListModels(p, draft.keys[p], draft.bases[p]);
      dl.innerHTML = ''; for (const m of list) dl.append(el('option', { value: m.id, label: m.name !== m.id ? m.name : null }));
      draft.lists[p] = list.map(m => m.id).slice(0, 400);
      test.className = 'ai-test ok'; test.textContent = `Доступно моделей: ${list.length}. Начните вводить название в поле «Модель».`;
      if (p === 'openrouter' && (!draft.models[p] || draft.models[p] === 'openrouter/auto')) {
        const pick = list.find(m => /anthropic\/claude-sonnet/.test(m.id));
        if (pick) { modelInp.value = pick.id; }
      }
    } catch (e) { test.className = 'ai-test err'; test.textContent = e.message; }
    loadBtn.disabled = false;
  });
  testBtn.addEventListener('click', async () => {
    stash();
    const p = draft.provider;
    testBtn.disabled = true; test.className = 'ai-test'; test.textContent = 'Проверяю…';
    let txt = '';
    try {
      await aiStream({ messages: [{ role: 'user', content: 'Ответь одним словом: «готово».' }], maxTokens: 2048, override: { provider: p, def: AI_PROVIDERS[p], key: draft.keys[p], model: draft.models[p] || AI_PROVIDERS[p].def, effort: 'low', base: (draft.bases[p] || AI_PROVIDERS[p].base).replace(/\/+$/, '') }, on: { text: d => { txt += d; } } });
      test.className = 'ai-test ok'; test.textContent = '✓ Подключение работает' + (txt.trim() ? ': «' + txt.trim().slice(0, 60) + '»' : '');
    } catch (e) { test.className = 'ai-test err'; test.textContent = e.message; }
    testBtn.disabled = false;
  });
  const row = (label, ...ctrl) => el('div', { style: { marginBottom: '12px' } }, el('label', { class: 'field-label', text: label }), ...ctrl);
  const maxRow = row('Максимальная длина ответа (токенов)', maxInp, el('div', { class: 'field-hint', text: 'Пусто — максимум модели (у Claude 5.5 — 128 000). Лимит ничего не стоит: оплачиваются только написанные токены, и в лимит запросов в минуту он не входит. Если ответ всё же оборвётся, ИИ продолжит сам.' }));
  const body = el('div', null,
    row('Сервис', sel, note, warn),
    row('Ключ API', el('div', { class: 'ai-key-row' }, keyInp, eye), el('div', { class: 'field-hint' }, 'Ключ хранится только в этом браузере и отправляется напрямую выбранному сервису. ', keyLink)),
    row('Модель', el('div', { class: 'ai-key-row' }, modelInp, loadBtn), dl),
    row('Адрес API', baseInp, el('div', { class: 'field-hint', text: 'Меняйте, только если работаете через свой прокси или локальный сервер.' })),
    maxRow,
    row('Дополнительные указания для ИИ', extra),
    el('label', { class: 'check' }, showTh, el('span', { text: 'Показывать ход рассуждений модели (краткое изложение)' })),
    el('label', { class: 'check' }, remember, el('span', { text: 'Запомнить ключ в этом браузере (иначе — до закрытия вкладки)' })),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', marginTop: '12px', flexWrap: 'wrap' } }, testBtn, test));
  fill();
  const ok = await openModal({
    title: 'Настройки ИИ-помощника', width: 560, body, autofocus: false,
    buttons: [{ label: 'Отмена', value: false }, { label: 'Сохранить', primary: true, onClick: () => { stash(); return true; } }]
  });
  if (!ok) return;
  const nc = aiConfig();
  nc.provider = draft.provider; nc.models = draft.models; nc.bases = draft.bases;
  nc.maxOut = +maxInp.value ? clamp(Math.round(+maxInp.value), 1024, 1000000) : 0;
  delete nc.maxTokens;
  nc.remember = remember.checked; nc.extra = extra.value; nc.showThinking = showTh.checked;
  Object.assign(nc.modelLists, draft.lists);
  aiSaveConfig(nc);
  for (const p of Object.keys(AI_PROVIDERS)) aiSetKey(p, draft.keys[p], nc.remember);
  aiRenderTop();
  if (!ai.messages.length) aiRenderMessages();
  toast(aiReady() ? 'ИИ готов: ' + aiCurrent().def.short + ' · ' + aiCurrent().model : 'Настройки сохранены', 'ok', 1800);
}
