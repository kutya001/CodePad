/* ============================================================
   Чаты с ИИ: история чатов, режим «Чат» (обычный разговор без кода),
   перевод разговора в разработку, широкий вид.
   - чаты проекта — файлы AI/chats/*.json: видны в дереве, но ИИ их не получает
     (ни в контексте, ни инструментами), на GitHub не уходят (.gitignore);
   - обычные чаты и чаты без проекта — в этом браузере.
   ============================================================ */
const CHAT_DIR = 'AI/chats';
const AI_CHAT_SYSTEM = `Ты — ИИ-собеседник в приложении CodePad. Это режим обычного чата: пользователь просто разговаривает с тобой — вопросы, идеи, советы, тексты, обсуждение задач и планов.
Правила:
- Отвечай по-русски, если пользователь не пишет на другом языке.
- Пиши живо и по делу; используй Markdown (списки, таблицы, заголовки), когда это помогает читать.
- У тебя нет доступа к файлам, проекту и базе пользователя. Если разговор переходит к разработке, можно напомнить, что чат переводится в разработку кнопкой «В разработку» — тогда ты увидишь проект.`;
const AI_CHAT_EXAMPLES = [
  'Помоги составить план проекта: учёт заявок для небольшого отдела',
  'Объясни простыми словами, чем отличается индекс от первичного ключа',
  'Напиши вежливое письмо коллеге с просьбой выгрузить данные за квартал',
  'Давай обсудим идею: что нужно продумать перед стартом нового сервиса?',
];
ai.mode = LS.get('aiMode', 'dev') === 'chat' ? 'chat' : 'dev';
ai.chat = null;   // { id, title, created, mode, file, legacyKey }

/* ---------- Где хранится текущий чат ---------- */
const aiInProject = () => ai.mode === 'dev' && !!state.project;
/** Ячейка «текущего чата»: обычный чат, разработка без проекта или конкретный проект */
const aiChatSlot = () => ai.mode === 'chat' ? 'chat' : state.project ? 'p:' + state.project.id : 'dev';
const aiChatTitleOf = msgs => {
  const u = msgs.find(m => m.role === 'user');
  const t = u ? (u.display || u.text || '') : '';
  return t.replace(/\s+/g, ' ').trim().slice(0, 70) || 'Новый чат';
};
const aiChatClean = msgs => msgs.filter(m => !m.pending).slice(-200).map(m => { const c = Object.assign({}, m); delete c._el; delete c._blocks; return c; });
const pad2 = n => String(n).padStart(2, '0');
function aiChatStem(title, ts) {
  const d = new Date(ts);
  const slug = title.replace(/[\\/:*?"<>|#%\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40).trim() || 'чат';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}_${pad2(d.getHours())}-${pad2(d.getMinutes())} ${slug}`;
}

/* ---------- Список чатов ---------- */
async function aiChatIndex() {
  if (aiInProject()) {
    const out = [];
    let dir;
    try { dir = await resolveDirHandle(CHAT_DIR); } catch { return out; }
    for await (const [name, h] of dir.entries()) {
      if (h.kind !== 'file' || !/\.json$/i.test(name)) continue;
      try {
        const f = await h.getFile();
        const j = JSON.parse(bytesToText(new Uint8Array(await f.arrayBuffer()), name));
        out.push({ id: name.replace(/\.json$/i, ''), title: j.title || name, mode: 'dev', created: j.created || f.lastModified, updated: j.updated || f.lastModified, count: (j.messages || []).length, file: CHAT_DIR + '/' + name });
      } catch { out.push({ id: name.replace(/\.json$/i, ''), title: name, mode: 'dev', created: 0, updated: 0, count: 0, file: CHAT_DIR + '/' + name, broken: true }); }
    }
    return out.sort((a, b) => b.updated - a.updated);
  }
  const all = (await IDB.get('aichats')) || [];
  return all.filter(c => (c.mode || 'dev') === ai.mode).sort((a, b) => b.updated - a.updated);
}

/* ---------- Открыть / новый / сохранить ---------- */
function aiChatFresh() {
  ai.chat = { id: null, title: '', created: Date.now(), mode: ai.mode, file: null, pid: aiInProject() ? state.project.id : null };
  ai.messages = [];
  ai.sessionStart = Date.now();
}
/** Чат закрывают посреди ответа: сохранить то, что уже пришло */
function aiChatSettle() {
  const last = ai.messages[ai.messages.length - 1];
  if (last && last.pending) { last.pending = false; last.stopped = true; aiSaveChat(); }
  aiSaveChat.flush();
}
async function aiChatOpen(id) {
  if (ai.busy) aiStop();
  aiChatSettle();
  let data = null, file = null;
  if (aiInProject()) {
    file = CHAT_DIR + '/' + id + '.json';
    try { const f = await (await resolveFileHandle(file)).getFile(); data = JSON.parse(bytesToText(new Uint8Array(await f.arrayBuffer()), file)); }
    catch (e) { toast('Не удалось открыть чат: ' + e.message, 'error'); return false; }
  } else data = await IDB.get('aichat:g:' + id);
  if (!data) { toast('Чат не найден', 'warn'); return false; }
  ai.chat = { id, title: data.title || 'Чат', created: data.created || Date.now(), mode: ai.mode, file, pid: file ? state.project.id : null };
  ai.messages = (data.messages || []).filter(m => !m.pending);
  ai.sessionStart = Date.now();
  LS.set('aiCurChat:' + aiChatSlot(), id);
  aiRenderMessages(); aiRenderBar();
  return true;
}
/** Загрузить текущий чат ячейки (при запуске, смене проекта или режима) */
async function aiLoadChat() {
  const slot = aiChatSlot();
  const cur = LS.get('aiCurChat:' + slot, null);
  if (cur && (await aiChatOpenQuiet(cur))) return;
  aiChatFresh();
  // чат из прежних версий (один на проект) — станет первым в истории при следующем сохранении
  const legacyKey = ai.mode === 'chat' ? null : 'aichat:' + (state.project ? state.project.id : 'global');
  if (legacyKey) {
    const d = await IDB.get(legacyKey);
    if (d && d.messages && d.messages.length) { ai.messages = d.messages.filter(m => !m.pending); ai.chat.legacyKey = legacyKey; ai.chat.created = d.updated || Date.now(); aiSaveChat(); }
  }
  aiRenderMessages(); aiRenderBar();
}
async function aiChatOpenQuiet(id) {
  try {
    if (aiInProject()) { if (!(await projectFileExists(CHAT_DIR + '/' + id + '.json'))) return false; }
    else if (!(await IDB.get('aichat:g:' + id))) return false;
    return await aiChatOpen(id);
  } catch { return false; }
}
let aiGitignoreChecked = null;
/** Чаты проекта не отправляются на GitHub: строка AI/chats/ в .gitignore */
async function aiChatEnsureIgnore() {
  if (!state.project || aiGitignoreChecked === state.project.id) return;
  aiGitignoreChecked = state.project.id;
  const text = (await readProjectText('.gitignore')) || '';
  if (/^\/?AI\/chats\/?\s*$/m.test(text)) return;
  const add = (text && !text.endsWith('\n') ? '\n' : '') + (text ? '\n' : '') + '# Чаты с ИИ (CodePad): хранятся в проекте, но не отправляются на GitHub\nAI/chats/\n';
  const tab = findTabByPath('.gitignore');
  if (tab) { tab.model.setValue(tab.model.getValue() + add); await saveTab(tab, { quiet: true }); }
  else await writeFileAt(state.project.handle, '.gitignore', encodeText(text + add, 'utf-8').bytes);
  await treeAfterWrite('.gitignore');
}
/** Сохранить текущий чат (вызывается через aiSaveChat с задержкой) */
async function aiChatPersist() {
  const msgs = aiChatClean(ai.messages);
  if (!ai.chat || !msgs.length) return;
  const c = ai.chat;
  if (!c.title) c.title = aiChatTitleOf(msgs);
  const now = Date.now();
  const data = { format: 'codepad-chat', version: 1, title: c.title, mode: c.mode, created: c.created, updated: now, messages: msgs };
  const proj = state.project;
  try {
    if (c.pid) {
      if (!proj || proj.id !== c.pid) return;   // проект уже закрыт — чат сохранён раньше
      const isNew = !c.file;
      if (isNew) {
        let stem = aiChatStem(c.title, c.created), k = 2;
        while (await projectFileExists(CHAT_DIR + '/' + stem + '.json')) stem = aiChatStem(c.title, c.created) + ` (${k++})`;
        c.id = stem; c.file = CHAT_DIR + '/' + stem + '.json';
        LS.set('aiCurChat:' + aiChatSlot(), stem);
      }
      data.id = c.id;
      await writeFileAt(proj.handle, c.file, encodeText(JSON.stringify(data, null, 1), 'utf-8').bytes);
      if (isNew) { await aiChatEnsureIgnore(); await treeAfterWrite(c.file); }
    } else {
      if (!c.id) { c.id = 'c' + now.toString(36) + Math.random().toString(36).slice(2, 6); LS.set('aiCurChat:' + aiChatSlot(), c.id); }
      data.id = c.id;
      await IDB.set('aichat:g:' + c.id, data);
      const all = ((await IDB.get('aichats')) || []).filter(x => x.id !== c.id);
      all.push({ id: c.id, title: c.title, mode: c.mode, created: c.created, updated: now, count: msgs.length });
      await IDB.set('aichats', all);
    }
    if (c.legacyKey) { await IDB.del(c.legacyKey); delete c.legacyKey; }
    aiRenderBar();
  } catch (e) { console.warn('chat save', e); }
}
function aiNewChat() {
  if (ai.busy) aiStop();
  aiChatSettle();
  aiChatFresh();
  LS.set('aiCurChat:' + aiChatSlot(), null);
  aiRenderMessages(); aiRenderBar();
  const i = $('#aiInput'); if (i) i.focus();
}
async function aiChatDelete(item) {
  if (item.file) {
    const segs = item.file.split('/');
    await (await resolveDirHandle(segs.slice(0, -1).join('/'))).removeEntry(segs[segs.length - 1]);
    state.fileIndex = null; refreshTreeSoon();
  } else {
    await IDB.del('aichat:g:' + item.id);
    await IDB.set('aichats', ((await IDB.get('aichats')) || []).filter(x => x.id !== item.id));
  }
  if (ai.chat && ai.chat.id === item.id) { aiChatFresh(); LS.set('aiCurChat:' + aiChatSlot(), null); aiRenderMessages(); aiRenderBar(); }
}
async function aiChatRename(item, title) {
  title = title.replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!title) return;
  if (ai.chat && ai.chat.id === item.id) { ai.chat.title = title; await aiChatPersist(); return; }
  if (item.file) {
    const t = await readProjectText(item.file); const j = JSON.parse(t); j.title = title;
    await writeFileAt(state.project.handle, item.file, encodeText(JSON.stringify(j, null, 1), 'utf-8').bytes);
  } else {
    const d = await IDB.get('aichat:g:' + item.id); if (d) { d.title = title; await IDB.set('aichat:g:' + item.id, d); }
    await IDB.set('aichats', ((await IDB.get('aichats')) || []).map(x => x.id === item.id ? Object.assign(x, { title }) : x));
  }
}
/** Чат из дерева проекта (AI/chats/*.json) */
async function aiOpenChatFile(path) {
  if (ai.mode !== 'dev') await aiSetMode('dev', { quiet: true });
  aiOpenPanel({ focus: false });
  await aiChatOpen(path.split('/').pop().replace(/\.json$/i, ''));
}

/* ---------- Окно «История чатов» ---------- */
async function aiChatsDialog() {
  aiSaveChat.flush();
  await sleep(30);
  let list = await aiChatIndex(), closeFn = null;
  const where = aiInProject() ? `проекта «${state.project.name}» — файлы ${CHAT_DIR}/ (ИИ их не получает, на GitHub не уходят)` : ai.mode === 'chat' ? 'обычного чата — хранятся в этом браузере' : 'разработки без проекта — хранятся в этом браузере';
  const q = el('input', { class: 'cp-input', type: 'search', placeholder: 'Поиск по названию…' });
  const box = el('div', { class: 'chats-list' });
  const render = () => {
    box.innerHTML = '';
    const s = q.value.trim().toLowerCase();
    const rows = list.filter(c => !s || c.title.toLowerCase().includes(s));
    if (!rows.length) { box.append(el('div', { class: 'rp-empty', text: list.length ? 'Ничего не найдено' : 'Чатов пока нет' })); return; }
    for (const c of rows) {
      const cur = ai.chat && ai.chat.id === c.id;
      const ren = el('button', { class: 'icon-btn', type: 'button', title: 'Переименовать', html: icon('pencil') });
      const del = el('button', { class: 'icon-btn', type: 'button', title: 'Удалить', html: icon('trash') });
      const row = el('div', { class: 'chats-row' + (cur ? ' cur' : '') },
        el('span', { class: 'ol-ic', html: icon(c.mode === 'chat' ? 'message' : 'sparkles') }),
        el('div', { class: 'chats-main' }, el('b', { text: c.title }), el('span', { text: `${fmtDate(c.updated)} · сообщений ${c.count}${cur ? ' · открыт' : ''}` })), ren, del);
      row.addEventListener('click', async e => { if (e.target.closest('.icon-btn')) return; closeFn && closeFn(); await aiChatOpen(c.id); });
      ren.addEventListener('click', async () => {
        const t = await promptDialog('Название чата', 'Новое название', c.title);
        if (t == null) return;
        await aiChatRename(c, t); c.title = t.trim() || c.title; render(); aiRenderBar();
      });
      del.addEventListener('click', async () => {
        if (!(await confirmDialog('Удалить чат', `Удалить чат «${c.title}»? Это нельзя отменить.`, { okLabel: 'Удалить', danger: true }))) return;
        try { await aiChatDelete(c); list = list.filter(x => x.id !== c.id); render(); } catch (err) { toast('Не удалось удалить: ' + err.message, 'error'); }
      });
      box.append(row);
    }
  };
  q.addEventListener('input', render);
  render();
  await openModal({
    title: 'История чатов', width: 620, autofocus: false,
    body: el('div', null, el('div', { class: 'field-hint', style: { marginTop: 0, marginBottom: '8px' }, text: 'Чаты ' + where + '.' }), q, box),
    onOpen: ({ close }) => { closeFn = close; setTimeout(() => q.focus(), 40); },
    buttons: [{ label: 'Новый чат', value: 'new' }, { label: 'Закрыть', primary: true, value: null }],
  }).then(v => { if (v === 'new') aiNewChat(); });
}

/* ---------- Режим: разработка или обычный чат ---------- */
async function aiSetMode(mode, { quiet = false } = {}) {
  if (mode === ai.mode) return;
  if (ai.busy) aiStop();
  aiChatSettle();
  ai.mode = mode; LS.set('aiMode', mode);
  $('#paneAi .ai') && $('#paneAi .ai').classList.toggle('chat-mode', mode === 'chat');
  const input = $('#aiInput'); if (input) input.placeholder = mode === 'chat' ? 'Напишите сообщение…' : 'Спросите или опишите задачу…';
  await aiLoadChat();
  aiRenderContext(); memRenderBar();
  if (!quiet) toast(mode === 'chat' ? 'Обычный чат: ИИ не видит файлы и проект' : 'Разработка: ИИ видит проект и код', 'info', 1800);
}
function aiToggleWide(on = !document.body.classList.contains('ai-wide')) {
  document.body.classList.toggle('ai-wide', on);
  if (on) aiOpenPanel({ focus: false });
  applyLayout();
  aiRenderBar();
}
/** Полоса под выбором модели: режим, название чата, история, «В разработку», развернуть */
function aiRenderBar() {
  const bar = $('#aiBar');
  if (!bar) return;
  bar.innerHTML = '';
  const seg = el('div', { class: 'segment ai-seg' },
    el('button', { class: 'seg-btn' + (ai.mode === 'dev' ? ' on' : ''), type: 'button', title: 'Разработка: ИИ видит проект, файлы, схему БД и правит код', html: icon('code') + '<span>Код</span>', onclick: () => aiSetMode('dev') }),
    el('button', { class: 'seg-btn' + (ai.mode === 'chat' ? ' on' : ''), type: 'button', title: 'Обычный чат без кода: ИИ не видит файлы и проект', html: icon('message') + '<span>Чат</span>', onclick: () => aiSetMode('chat') }));
  const title = (ai.chat && (ai.chat.title || (ai.messages.length ? aiChatTitleOf(ai.messages) : ''))) || 'Новый чат';
  const hist = el('button', { class: 'ai-chat-title', type: 'button', title: 'История чатов — открыть другой, переименовать, удалить', html: icon('clock') + `<span>${escHtml(title)}</span>`, onclick: () => aiChatsDialog() });
  bar.append(seg, hist);
  if (ai.mode === 'chat' && ai.messages.some(m => m.role === 'assistant' && !m.pending))
    bar.append(el('button', { class: 'btn btn-xs btn-primary', type: 'button', title: 'Перенести разговор в проект и продолжить уже с кодом', html: icon('code') + '<span>В разработку</span>', onclick: () => aiToDevDialog() }));
  const wide = document.body.classList.contains('ai-wide');
  bar.append(el('button', { class: 'icon-btn', type: 'button', title: wide ? 'Свернуть чат обратно в панель' : 'Развернуть чат на всё окно', html: icon(wide ? 'minimize' : 'maximize'), onclick: () => aiToggleWide() }));
}

/* ---------- «В разработку»: разговор → проект ---------- */
function aiDevFillPrompt(name) {
  return `Мы обсудили задачу в разговоре выше, теперь переходим к разработке в проекте «${name}». По этому разговору (и по файлам проекта, если они уже есть — смотри list_project_files) заполни память проекта в папке AI/:
- ${MEM_INSTR} — о проекте, цель, технологии, правила и ограничения;
- AI/plan.md — этапы работ с критериями «готово»;
- AI/glossary.md — термины предметной области;
- AI/decisions.md — решения, принятые в разговоре (если были), с причинами;
- AI/buffer.md — с чего начинаем, следующий шаг, открытые вопросы.
Если файл уже есть — дополни его, сохранив существующее. Пиши кратко и только то, что обсуждалось; чего не знаешь — оставь «…». Записывай файлы инструментом write_file.`;
}
async function aiToDevDialog() {
  const msgs = aiChatClean(ai.messages);
  if (!msgs.length) return;
  const fill = el('input', { type: 'checkbox', checked: aiReady() || null, disabled: !aiReady() || null });
  const choices = [];
  if (state.project) choices.push({ label: `В проект «${state.project.name}»`, primary: true, value: 'cur' });
  choices.unshift({ label: 'Отмена', value: null });
  choices.push({ label: 'Новый проект…', primary: !state.project, value: 'new' });
  const res = await openModal({
    title: 'Перевести чат в разработку', width: 560, autofocus: false,
    body: el('div', null,
      el('div', { class: 'modal-text', text: 'Разговор станет чатом разработки в проекте: ИИ увидит файлы, схему БД и сможет править код. Из обычных чатов он переедет в историю чатов проекта.' }),
      el('label', { class: 'check', style: { marginTop: '12px' } }, fill, el('span', { text: 'ИИ заполнит по разговору память проекта: инструкцию, план, глоссарий, решения, буфер' }))),
    buttons: choices,
  });
  if (!res) return;
  const title = (ai.chat && ai.chat.title) || aiChatTitleOf(msgs);
  const fromId = ai.chat && ai.chat.id;
  const move = async () => {
    await aiSetMode('dev', { quiet: true });
    aiChatFresh();
    ai.messages = msgs; ai.chat.title = title;
    aiRenderMessages(); aiRenderBar();
    await aiChatPersist();
    if (fromId) { try { await aiChatDelete({ id: fromId }); } catch { } }
    toast(`Чат перенесён в проект «${state.project.name}»`, 'ok', 2200);
    if (fill.checked && aiReady()) await aiSend(aiDevFillPrompt(state.project.name), { auto: 'mem', label: 'Перевести разговор в разработку: заполнить память проекта (AI/)' });
  };
  if (res === 'cur') await move();
  else {
    const name = title.replace(/[\\/:*?"<>|]/g, '').slice(0, 40).trim() || 'Новый проект';
    await newProjectDialog('empty', { name, memory: true, after: move });
  }
}
