/* ============================================================
   Окна: настройки, горячие клавиши, о программе, недавние проекты,
   экран приветствия
   ============================================================ */

/* ---------- Настройки ---------- */
function openSettings() {
  const box = el('div', { class: 'settings' });
  const row = (label, hint, control) => el('div', { class: 'set-row' }, el('div', { class: 'set-label' }, label, hint ? el('div', { class: 'field-hint', text: hint }) : null), control);
  const sel = (key, opts, after) => {
    const s = el('select', { class: 'cp-input' });
    for (const [v, l] of opts) s.append(el('option', { value: v, text: l, selected: String(settings[key]) === String(v) || null }));
    s.addEventListener('change', () => { settings[key] = typeof DEFAULT_SETTINGS[key] === 'number' ? +s.value : s.value; saveSettings(); after && after(); });
    return s;
  };
  const num = (key, min, max, after) => {
    const i = el('input', { class: 'cp-input', type: 'number', min, max, value: settings[key], style: { width: '90px' } });
    i.addEventListener('change', () => { settings[key] = clamp(+i.value || DEFAULT_SETTINGS[key], min, max); i.value = settings[key]; saveSettings(); after && after(); });
    return i;
  };
  const chk = (key, label, after) => {
    const c = el('input', { type: 'checkbox', checked: settings[key] || null });
    c.addEventListener('change', () => { settings[key] = c.checked; saveSettings(); after && after(); });
    return el('label', { class: 'check' }, c, el('span', { text: label }));
  };
  const txt = (key, after) => {
    const i = el('input', { class: 'cp-input', type: 'text', value: settings[key], spellcheck: 'false' });
    i.addEventListener('change', () => { settings[key] = i.value.trim() || DEFAULT_SETTINGS[key]; saveSettings(); after && after(); });
    return i;
  };
  const ed = () => applyEditorOptions(), lay = () => { applyLayout(); renderToolbar(); };
  box.append(
    el('h4', { text: 'Внешний вид' }),
    row('Тема', null, sel('theme', [['classic', 'Классическая (Notepad++)'], ['light', 'Светлая'], ['dark', 'Тёмная']], () => applyTheme(settings.theme))),
    row('Подсветка синтаксиса', 'Тема, цвета и шрифт кода', el('button', { class: 'btn', type: 'button', html: icon('palette') + '<span>Стили и подсветка…</span>', onclick: () => runCmd('syntaxStyles') })),
    row('В окне', 'Панели проекта, структуры и ИИ — в меню «Вид»', el('div', { class: 'set-checks' }, chk('toolbar', 'Панель инструментов', lay), chk('typeBar', 'Все инструменты файла на панели', lay), chk('statusbar', 'Строка состояния', lay))),
    row('Размер шрифта', null, num('fontSize', 9, 32, ed)),
    row('Шрифт редактора', 'Через запятую, по порядку предпочтения', txt('fontFamily', ed)),
    row('Показывать', null, el('div', { class: 'set-checks' }, chk('lineNumbers', 'Номера строк', ed), chk('minimap', 'Миникарта', ed), chk('wordWrap', 'Перенос строк', ed), chk('whitespace', 'Пробелы и табуляция', ed), chk('stickyScroll', 'Закреплённые заголовки блоков', ed))),
    el('h4', { text: 'Редактор и файлы' }),
    row('Отступ для новых файлов', 'Для открытых файлов отступ определяется по содержимому', el('div', { class: 'set-checks' }, num('tabSize', 1, 8), chk('insertSpaces', 'Пробелами'))),
    row('Умный ввод', null, el('div', { class: 'set-checks' }, chk('closeBlocks', 'Закрывать блоки: End If, END…'), chk('autoCase', 'SQL: слова сразу ЗАГЛАВНЫМИ'), chk('nppKeys', 'Клавиши как в Notepad++', () => { keysRebuild(); buildMainToolbar(); applyLayout(); }))),
    row('Горячие клавиши', 'Своё сочетание для любой команды', el('button', { class: 'btn', type: 'button', html: icon('keyboard') + '<span>Настройка клавиш…</span>', onclick: () => keysDialog() })),
    row('Автосохранение', 'Только для файлов, которые уже сохранены на диске или в проекте', sel('autosave', [['off', 'Выключено'], ['delay', 'Через 1,5 с после правки'], ['blur', 'При переключении вкладки']])),
    row('Конец строки', 'Для новых файлов (SQL и VBA всегда CRLF)', sel('defaultEol', [['LF', 'LF — Unix, веб'], ['CRLF', 'CRLF — Windows']])),
    row('Кодировка VBA', 'Редактор VBE на русской Windows ожидает Windows-1251', sel('vbaEncoding', [['windows-1251', 'Windows-1251'], ['utf-8', 'UTF-8']])),
    el('h4', { text: 'SQL' }),
    row('Ключевые слова', null, sel('sqlKeywordCase', [['upper', 'ВЕРХНИЙ регистр'], ['lower', 'нижний регистр'], ['preserve', 'Не менять']])),
    row('Отступ', null, sel('sqlIndent', [['2', '2 пробела'], ['4', '4 пробела'], ['tab', 'Табуляция']])),
    row('Запятые в списках', null, sel('sqlCommas', [['trailing', 'В конце строки'], ['leading', 'В начале строки']])),
    row('AND / OR', null, sel('sqlLogical', [['before', 'Перенос перед AND/OR'], ['after', 'Перенос после AND/OR']])),
    el('h4', { text: 'JSON и Markdown' }),
    row('Отступ JSON', null, sel('jsonIndent', [['2', '2 пробела'], ['4', '4 пробела'], ['tab', 'Табуляция']])),
    row('Markdown открывать', null, sel('mdMode', [['live', 'Живой: правка в оформленном тексте'], ['editor', 'Только редактор'], ['split', 'Редактор и просмотр рядом'], ['preview', 'Только просмотр']])),
    el('h4', { text: 'Веб-разработка' }),
    row('HTML открывать', null, sel('webMode', [['editor', 'Только редактор'], ['design', 'Конструктор'], ['split', 'Редактор и страница рядом'], ['preview', 'Только страница']])),
    row('Просмотр страницы', null, el('div', { class: 'set-checks' }, chk('webAutoRefresh', 'Обновлять при вводе'), chk('emmet', 'Emmet (! + Tab, div.card + Tab)', () => { if (settings.emmet) setupEmmet(); else toast('Emmet отключится после перезагрузки страницы', 'info'); }))),
    el('h4', { text: 'ИИ-помощник' }),
    row('Подключение', aiReady() ? `${aiCurrent().def.label} · ${aiCurrent().model}` : 'Не подключён', el('button', { class: 'btn', type: 'button', html: icon('key') + '<span>Настройки ИИ…</span>', onclick: () => aiSettingsDialog() })),
    el('h4', { text: 'Данные' }),
    row('История версий', 'Прежний текст файлов при каждом сохранении остаётся в этом браузере', el('div', { class: 'set-checks' }, chk('history', 'Запоминать версии'), el('button', { class: 'btn', type: 'button', text: 'Очистить историю', onclick: async () => { if (await confirmDialog('История версий', 'Удалить все сохранённые версии файлов? Сами файлы не изменятся.', { okLabel: 'Удалить', danger: true })) { await histClear(); toast('История очищена', 'ok', 1500); } } }))),
    row('Сброс', 'Настройки вернутся к исходным. Проекты, ключи и черновики не затрагиваются.', el('button', { class: 'btn btn-danger', type: 'button', text: 'Сбросить настройки', onclick: async () => {
      if (!(await confirmDialog('Сбросить настройки', 'Вернуть все настройки к исходным значениям?', { okLabel: 'Сбросить', danger: true }))) return;
      settings = Object.assign({}, DEFAULT_SETTINGS, { ver: SETTINGS_VER }); saveSettings(); keysRebuild(); applyTheme(settings.theme); renderToolbar(); applyEditorOptions(); applyLayout();
      closeMenus(); $$('.modal-back').forEach(m => m.remove()); openSettings();
    } })),
  );
  // поиск по настройкам: разделы без подходящих строк скрываются
  const find = el('input', { class: 'cp-input', type: 'search', placeholder: 'Найти настройку', spellcheck: 'false' });
  find.addEventListener('input', () => {
    const q = find.value.trim().toLowerCase(); let head = null, whole = false;
    for (const n of box.children) {
      if (n.tagName === 'H4') { head = n; whole = !!q && n.textContent.toLowerCase().includes(q); n.hidden = !!q && !whole; continue; }
      if (!n.classList.contains('set-row')) continue;
      const ok = !q || whole || (n.textContent + ' ' + $$('option', n).map(o => o.textContent).join(' ')).toLowerCase().includes(q);
      n.hidden = !ok; if (ok && head) head.hidden = false;
    }
  });
  box.prepend(el('div', { class: 'set-find' }, find));
  openModal({ title: 'Настройки', width: 720, body: box, autofocus: false, buttons: [{ label: 'Готово', primary: true, value: null }] });
}

/* ---------- Горячие клавиши ---------- */
function openShortcuts() {
  const npp = settings.nppKeys;
  const groups = [
    ['Файлы и проекты', [['Новый файл', 'Alt+N'], ['Новый файл в проекте', 'Alt+Shift+N'], ['Открыть файл', 'Ctrl+O'], ['Открыть папку', 'Ctrl+Alt+O'], ['Сохранить', 'Ctrl+S'], ['Сохранить как', 'Ctrl+Shift+S'], ['Сохранить все', 'Ctrl+Alt+S'], ['Закрыть вкладку', 'Alt+W'], ['Вернуть закрытую', 'Alt+Shift+T'], ['Следующая / предыдущая вкладка', 'Alt+PgDn / Alt+PgUp'], ['Перейти к файлу', 'Ctrl+P']]],
    ['Правка', [['Форматировать', 'Shift+Alt+F'], ['Копировать для VBE', 'Ctrl+Alt+C'], ['Закомментировать', npp ? 'Ctrl+/ / Ctrl+Q' : 'Ctrl+/'], ['Дублировать строку', keyLabel('dupLine')], ['Удалить строку', 'Ctrl+Shift+K'], ['Переместить строку', npp ? 'Alt+↑↓ / Ctrl+Shift+↑↓' : 'Alt+↑ / Alt+↓'], npp ? ['Соединить строки', 'Ctrl+J'] : null, npp ? ['Нижний / ВЕРХНИЙ регистр', 'Ctrl+U / Ctrl+Shift+U'] : null, ['Редактор столбцов', 'Alt+C'], ['Выделить прямоугольник', 'Shift+Alt+мышь'], ['Несколько курсоров', 'Alt+клик'], ['Следующее такое же слово', keyLabel('addNextOcc')], ['Выделить все вхождения', 'Ctrl+Shift+L'], ['Подсказки', 'Ctrl+Пробел']].filter(Boolean)],
    ['Поиск и переходы', [['Найти / заменить', 'Ctrl+F / Ctrl+H'], ['Далее / ранее', 'F3 / Shift+F3'], ['Найти всё в файле', 'Alt+F3'], ['Найти всё во всех открытых', 'Alt+Shift+F3'], ['Найти / заменить в файлах', 'Ctrl+Shift+F / Ctrl+Shift+H'], ['Перейти к строке', 'Ctrl+G'], ['К процедуре / заголовку', 'Ctrl+Shift+O'], ['Закладка', 'Ctrl+F2'], ['Следующая / предыдущая закладка', 'F2 / Shift+F2'], ['Любая команда', 'F1'], ['Свернуть / развернуть блок', 'Ctrl+Shift+[ / ]']]],
    ['Вид и макросы', [['Проект и файлы', 'Ctrl+B'], ['Структура', 'Ctrl+Alt+B'], ['Перенос строк', 'Alt+Z'], ['Масштаб', 'Ctrl+= / Ctrl+−'], ['Режим Markdown/HTML', 'Ctrl+Shift+V'], ['Без отвлечений', 'Shift+F11'], ['Записать макрос', 'Alt+Shift+R'], ['Повторить макрос', 'Alt+Shift+P'], ['Настройки', 'Ctrl+,']]],
    ['Веб-разработка', [['Обновить просмотр', 'Ctrl+Enter'], ['Выполнить JavaScript', 'Ctrl+Enter (в .js)'], ['Консоль', 'Ctrl+`'], ['Emmet: шаблон страницы', '! + Tab'], ['Emmet: разметка', 'ul>li*3 + Tab']]],
    ['Как в Notepad++', [['Режим замены символов', 'Insert'], ['История буфера обмена', 'Alt+Shift+V'], ['Следующая / прошлая правка', 'Alt+F5 / Alt+Shift+F5'], ['Скрыть строки', 'Alt+Shift+H'], ['Печать', 'Ctrl+Alt+P']]],
    ['GitHub', [['Панель изменений', 'Ctrl+Shift+G'], ['Отправить из поля сообщения', 'Ctrl+Enter']]],
    ['ИИ-помощник', [['Открыть чат', 'Ctrl+L'], ['Изменить выделенное с ИИ', 'Ctrl+I'], ['Отправить сообщение', 'Enter'], ['Новая строка в сообщении', 'Shift+Enter'], ['Остановить ответ', 'Esc']]],
  ];
  const box = el('div', { class: 'shortcuts' });
  for (const [title, rows] of groups) {
    const g = el('div', { class: 'sc-group' }, el('h4', { text: title }));
    for (const [l, k] of rows) g.append(el('div', { class: 'sc-row' }, el('span', { text: l }), el('span', { class: 'sc-keys' }, ...kbd(k).split(' / ').flatMap((x, i) => [i ? ' / ' : null, el('kbd', { text: x })]))));
    box.append(g);
  }
  openModal({ title: 'Горячие клавиши', width: 780, body: box, buttons: [{ label: 'Настроить…', icon: 'keyboard', onClick: () => { setTimeout(() => runCmd('keysEdit'), 0); return null; } }, { spacer: true }, { label: 'Закрыть', primary: true, value: null }] });
}

/* ---------- О программе ---------- */
function openAbout() {
  openModal({
    title: 'О программе', width: 460,
    body: el('div', { class: 'about' },
      el('div', { html: logoSvg(56) }),
      el('div', { class: 'about-name', text: `${APP_NAME} ${APP_VERSION}` }),
      el('p', { text: 'Редактор кода в браузере для SQL, VBA, JSON, Markdown, HTML, CSS и JavaScript: проекты на диске и в браузере, архивы ZIP, просмотр страниц с консолью и ИИ-помощник (Claude, Gemini, OpenRouter и другие).' }),
      el('p', { text: 'Работает без установки и без сервера: файлы остаются на вашем компьютере или в этом браузере, ключ ИИ отправляется только выбранному сервису.' }),
      el('p', null, el('a', { href: REPO_URL, target: '_blank', rel: 'noopener', text: 'Исходный код на GitHub' })),
      el('p', { class: 'field-hint', text: 'Основа: Monaco Editor, marked, DOMPurify, highlight.js, sql-formatter, Mermaid, Emmet.' })),
    buttons: [{ label: 'Закрыть', primary: true, value: null }]
  });
}

/* ---------- Недавние проекты ---------- */
function recentRow(r, onOpen, onRemove) {
  const row = el('div', { class: 'recent-row', tabindex: '0', role: 'button', onkeydown: uiRowKey, title: r.kind === 'browser' ? 'Проект хранится в этом браузере' : 'Папка на компьютере' },
    el('span', { class: 'ol-ic', html: icon(r.kind === 'browser' ? 'app-window' : 'folder') }),
    el('span', { class: 'recent-name', text: r.name }),
    el('span', { class: 'recent-kind' + (r.kind === 'browser' ? ' browser' : ''), text: r.kind === 'browser' ? 'в браузере' : 'на диске' }),
    el('span', { class: 'recent-time', text: fmtDate(r.time) }));
  const del = el('button', { class: 'icon-btn recent-del', type: 'button', title: 'Убрать из списка', html: icon('x') });
  del.addEventListener('click', async e => { e.stopPropagation(); await removeRecent(r.id); onRemove && onRemove(); });
  row.append(del);
  row.addEventListener('click', () => onOpen(r));
  return row;
}
async function openRecentDialog() {
  const list = el('div', { class: 'recent-list' });
  let closeFn;
  const fill = async () => {
    list.innerHTML = '';
    const rec = await getRecent();
    if (!rec.length) list.append(el('div', { class: 'cp-empty small', text: 'Список пуст — откройте папку или создайте проект.' }));
    for (const r of rec) list.append(recentRow(r, x => { closeFn(); openRecentProject(x); }, fill));
  };
  await fill();
  openModal({ title: 'Недавние проекты', width: 520, body: list, onOpen: ({ close }) => { closeFn = () => close(null); }, buttons: [{ label: 'Закрыть', value: null }] });
}

/* ---------- Экран приветствия ---------- */
/** Начальная страница: по желанию, из меню «Справка» — при запуске открывается чистый лист */
function showWelcome() { $('#welcome').hidden = false; renderWelcome(); }
function hideWelcome() { $('#welcome').hidden = true; }
async function renderWelcome() {
  const w = $('#welcome');
  if (!w || w.hidden) return;
  const action = (ic, title, desc, run, color) => {
    const b = el('button', { class: 'wl-action', type: 'button', style: color ? { '--bc': `var(${color})` } : null },
      el('span', { class: 'wl-ic', html: icon(ic) }), el('span', { class: 'wl-title', text: title }), el('span', { class: 'wl-desc', text: desc }));
    b.addEventListener('click', run);
    return b;
  };
  const tile = (type, label, id) => {
    const b = el('button', { class: 'wl-file', type: 'button', style: { '--bc': `var(${TYPES[type].color})` } },
      el('span', { class: 'badge big', text: TYPES[type].badge, style: { '--bc': `var(${TYPES[type].color})` } }), el('span', { text: label }));
    b.addEventListener('click', () => runCmd(id));
    return b;
  };
  const box = el('div', { class: 'wl' });
  box.append(el('button', { class: 'icon-btn wl-close', type: 'button', title: 'Закрыть', html: icon('x'), onclick: () => { hideWelcome(); if (editor.getModel()) editor.focus(); } }));
  box.append(el('div', { class: 'wl-head' }, el('div', { html: logoSvg(52) }),
    el('div', null, el('h1', { text: APP_NAME }), el('p', { text: 'Редактор SQL, VBA, JSON, Markdown и веб-страниц — с проектами и ИИ-помощником' }))));
  if (!hasFS) box.append(el('div', { class: 'wl-warn' }, el('span', { html: icon('alert') }),
    el('div', null, el('b', { text: 'Этот браузер не даёт доступ к папкам на компьютере. ' }), 'Проекты в браузере, ZIP-архивы и ИИ работают. Чтобы сохранять файлы прямо в папки, откройте CodePad в Chrome или Edge.')));
  box.append(el('h3', { text: 'Начать' }), el('div', { class: 'wl-grid' },
    action('plus', 'Новый проект', 'Сайт, SQL-скрипты, VBA или документация — по шаблону', () => runCmd('newProject'), '--c-ai'),
    action('folder-open', 'Открыть папку', 'Работать с файлами прямо на диске', () => runCmd('openFolder')),
    action('file', 'Открыть файл', 'Один или несколько файлов', () => runCmd('openFile')),
    action('app-window', 'Мои проекты', 'Проекты, сохранённые в браузере', () => runCmd('projects'), '--c-css'),
    action('upload', 'Импорт из ZIP', 'Распаковать архив в новый проект', () => runCmd('importZip'), '--c-json'),
    action('github', 'Открыть с GitHub', 'Репозиторий как проект: правки и отправка обратно', () => runCmd('ghOpen'), '--c-html')));
  box.append(el('h3', { text: 'Новый файл' }), el('div', { class: 'wl-grid files' },
    tile('sql', 'SQL', 'newSql'), tile('vba', 'VBA', 'newVba'), tile('json', 'JSON', 'newJson'), tile('md', 'Markdown', 'newMd'), tile('html', 'HTML', 'newHtml'), tile('js', 'JavaScript', 'newJs')));
  const ready = aiReady();
  box.append(el('div', { class: 'wl-ai' }, el('span', { class: 'wl-ic', html: icon('sparkles') }),
    el('div', { class: 'wl-ai-text' }, el('b', { text: ready ? `ИИ-помощник подключён: ${aiCurrent().def.short}` : 'ИИ-помощник: Claude, Gemini и другие' }),
      el('span', { text: ready ? 'Спросите о коде, попросите написать запрос, макрос или целый сайт — ответ можно сразу применить к файлам.' : 'Вставьте свой ключ API — и работайте с ИИ прямо в редакторе: объяснение кода, правки, новые файлы.' })),
    el('button', { class: 'btn btn-primary', type: 'button', html: icon(ready ? 'message' : 'key') + `<span>${ready ? 'Открыть чат' : 'Подключить'}</span>`, onclick: () => ready ? runCmd('aiChat') : aiSettingsDialog() })));
  const recent = el('div', { class: 'recent-list wl-recent' });
  const rec = await getRecent();
  if (!rec.length) recent.append(el('div', { class: 'cp-empty small', text: 'Здесь появятся открытые папки и проекты.' }));
  for (const r of rec.slice(0, 8)) recent.append(recentRow(r, x => openRecentProject(x), () => renderWelcome()));
  const keys = el('div', { class: 'wl-keys' });
  for (const [k, l] of [['Ctrl+P', 'Перейти к файлу'], ['F1', 'Палитра команд'], ['Ctrl+S', 'Сохранить'], ['Shift+Alt+F', 'Форматировать'], ['Ctrl+L', 'Чат с ИИ'], ['Ctrl+I', 'Изменить с ИИ']])
    keys.append(el('div', null, el('kbd', { text: kbd(k) }), el('span', { text: l })));
  keys.append(el('button', { class: 'link-btn', type: 'button', text: 'Все горячие клавиши →', onclick: () => openShortcuts() }));
  box.append(el('div', { class: 'wl-cols' }, el('div', null, el('h3', { text: 'Недавние проекты' }), recent), el('div', null, el('h3', { text: 'Горячие клавиши' }), keys)));
  w.innerHTML = '';
  w.append(box);
}
