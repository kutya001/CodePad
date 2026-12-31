/* ============================================================
   Обучение: короткие уроки прямо в редакторе. Нужное место
   подсвечивается, шаг засчитывается, когда действие сделано.
   ============================================================ */
const tour = { lesson: null, i: 0, timer: 0, tabs: [], ctx: null, done: false };
const TOUR_SQL = 'select c.Name, sum(o.Total) as Total\nfrom dbo.Orders o join dbo.Clients c on c.Id = o.ClientId\nwhere o.OrderDate >= \'20260101\' group by c.Name order by Total desc';
const TOUR_MD = '# Мои заметки\n\nЩёлкните по любой строке — она откроется для правки.\n\n## Дела\n\n- [ ] Позвонить в банк\n- [x] Сдать отчёт\n\n| Месяц | Сумма |\n|---|---|\n| Январь | 1200 |\n| Февраль | 1500 |\n\n> Совет: **жирный**, *курсив* и `код` оформляются сразу.\n';

/** Открыть учебный файл: он закроется сам после урока */
function tourFile(type, text, mode) {
  const t = newUntitled(type, text);
  t.tour = true; t.langFixed = true; t.savedAlt = t.model.getAlternativeVersionId(); t._wasDirty = false;
  tour.tabs.push(t);
  if (mode) setViewMode(mode);
  return t;
}
const tourText = () => state.active ? state.active.model.getValue() : '';
const tourPhone = () => document.body.classList.contains('phone');
const tourPanels = (l, r) => { settings.sidebar = l; settings.rightPanel = r; applyLayout(); };

/** Шаг: { at — что подсветить, title, text, before(), check() — действие выполнено, phone: false — не показывать на телефоне } */
const TOUR_LESSONS = [
  {
    id: 'base', icon: 'file', name: 'Первые шаги', about: 'Меню, вкладки, панели, поиск', min: 2,
    steps: [
      { at: '#editorHost', title: 'Чистый лист', text: 'CodePad открывается как Notepad++: сразу можно печатать. Наберите любое слово.', before: () => { tourPanels(false, false); tourFile('text', ''); }, check: () => tourText().trim().length > 2 },
      { at: '#menus, #mnMenu', title: 'Все функции — в меню', text: 'Откройте любое меню. Здесь есть всё: кодировка, синтаксис, макросы, инструменты. Рядом подписаны клавиши.', check: () => !!openMenuEl },
      { at: '#toolbar', title: 'Кнопки — самое частое', text: 'Слева — файл, буфер, отмена и поиск. Рядом — кнопка с типом файла: в ней все его инструменты.' },
      { at: '#btnSidebar, #mnFiles', title: 'Панели — когда нужны', text: 'Нажмите эту кнопку: откроются файлы проекта, поиск по файлам и GitHub.', check: () => settings.sidebar },
      { at: '#btnSidebar, #mnFiles', title: 'И так же убрать', text: 'Нажмите ещё раз — снова останется только редактор.', check: () => !settings.sidebar },
      { at: '#editorHost', title: 'Мультикурсор', text: () => `Нажмите ${kbd('Ctrl+Shift+L')} — выделятся все слова «цена». Наберите новое слово: оно изменится везде сразу.`, phone: false, before: () => { tourFile('text', 'цена 100\nцена 200\nцена 300\n'); editor.setSelection(new monaco.Range(1, 1, 1, 5)); editor.focus(); }, check: () => !/цена/.test(tourText()) },
      { at: '#sbType', title: 'Язык и кодировка — внизу', text: 'Щёлкните по названию языка или кодировке в строке состояния, чтобы сменить их.', phone: false },
    ],
  },
  {
    id: 'sql', icon: 'database', name: 'SQL', about: 'Форматирование, подсказки, список для IN', min: 1,
    steps: [
      { at: '#typeTools [data-cmd="sqlFormat"]', title: 'Привести запрос в порядок', text: 'Запрос написан кое-как. Нажмите «Форматировать».', before: () => { tourPanels(false, false); tourFile('sql', TOUR_SQL); }, check: () => /SELECT\s*\n/.test(tourText()) },
      { at: '#btnTypeMenu', title: 'Все инструменты SQL', text: 'Откройте кнопку «SQL»: сжать в строку, проверить, скопировать как строку VBA или C#, готовые фрагменты, схема базы.', check: () => !!openMenuEl },
      { at: '#editorHost', title: 'Столбец из Excel → IN (…)', text: 'Здесь столбец значений. Меню «Инструменты» → «Столбец значений → список для IN (…)».', before: () => { closeMenus(); tourFile('sql', 'Бишкек\nОш\nКарабалта'); }, check: () => /^\(N?'/.test(tourText()) },
      { at: '#editorHost', title: 'Подсказки сами', text: () => `Начните писать SEL — появится список. Enter вставляет. Подсказки в любой момент — ${kbd('Ctrl+Пробел')}.`, before: () => { tourFile('sql', ''); if (!tourPhone()) editor.focus(); }, check: () => tourText().trim().length > 4 },
    ],
  },
  {
    id: 'md', icon: 'book', name: 'Markdown', about: 'Живой режим, задачи, таблицы', min: 2,
    steps: [
      { at: '#mdLive', title: 'Живой режим', text: 'Текст уже оформлен, но его можно править на месте. Щёлкните по любому абзацу и измените его.', before: () => { tourPanels(false, false); tour.ctx = tourFile('md', TOUR_MD, 'live').model.getValue(); }, check: () => tourText() !== tour.ctx },
      { at: '#mdLive', title: 'Дела отмечаются щелчком', text: 'Поставьте галочку у дела «Позвонить в банк».', before: () => { if (document.activeElement) document.activeElement.blur(); }, check: () => /\[x\] Позвонить/i.test(tourText()) },
      { at: '#typeTools .segment, #mnView', title: 'Четыре вида', text: 'Редактор — исходный текст, «Живой» — правка в оформленном, «Рядом» — оба сразу, «Просмотр» — только чтение. Переключите вид.', check: () => state.active && state.active.viewMode !== 'live' },
    ],
  },
  {
    id: 'design', icon: 'layout', name: 'Конструктор страниц', about: 'Готовые блоки, правка мышью', min: 3,
    steps: [
      { at: '#dzStage', title: 'Страница собирается мышью', text: () => `${tourPhone() ? 'Коснитесь заголовка' : 'Щёлкните заголовок'} «Моя страница» — вокруг него появится рамка с кнопками.`, before: () => { tourPanels(false, false); tourFile('html', '<!DOCTYPE html>\n<html lang="ru">\n<head>\n<meta charset="UTF-8">\n<title>Учебная</title>\n<style>body { font-family: system-ui, sans-serif; margin: 0; padding: 110px 24px 60px; text-align: center; background: #f5f7fb; color: #14213d; } h1 { font-size: 40px; margin: 0 0 14px; } p { font-size: 18px; margin: 0 0 26px; } button { padding: 13px 24px; border: 0; border-radius: 10px; font-size: 16px; background: #2563eb; color: #fff; }</style>\n</head>\n<body>\n  <h1>Моя страница</h1>\n  <p>Меняйте всё прямо здесь.</p>\n  <button>Кнопка</button>\n</body>\n</html>\n', 'design'); }, check: () => dz.sel >= 0 && dzActive() },
      { at: '#dzStage', title: 'Текст — прямо на месте', text: () => `Дважды ${tourPhone() ? 'коснитесь заголовка' : 'щёлкните заголовок'}, напишите своё и ${tourPhone() ? 'коснитесь другого места' : 'нажмите Esc'}.`, before: () => { if (dz.phone) designPanel(null); }, check: () => !/Моя страница/.test(tourText()) },
      { at: '#dzLibrary, #dzBottom [data-panel="library"]', title: 'Добавьте готовый блок', text: 'Нажмите на любой блок — он встанет на страницу. На компьютере его можно и перетащить.', before: () => { tour.ctx = tourText().length; if (!dz.phone) designPanel('library'); }, check: () => tourText().length > tour.ctx + 15 },
      { at: '#dzProps, #dzBottom [data-panel="props"]', title: 'Цвет, размер, отступы', text: 'Это свойства выбранного элемента. Поменяйте любое: цвет, размер текста или скругление.', before: () => { if (!dz.phone) { dz.right = true; designRender('all'); } else designPanel(null); tour.ctx = tourText(); }, check: () => tourText() !== tour.ctx },
      { at: '#dzTab-theme, #dzBottom [data-panel="theme"]', title: 'Тема — одним щелчком', text: 'Здесь готовые темы: цвета, шрифт и скругления меняются сразу на всей странице. А команда «Файл» → «Создать страницу из шаблона…» откроет готовые страницы.' },
      { at: '#typeTools .segment, #mnView', title: 'Код всегда рядом', text: 'Переключитесь на «Код»: увидите чистый HTML. Правки в коде и в конструкторе — одно и то же.', check: () => state.active && state.active.viewMode !== 'design' },
    ],
  },
  {
    id: 'keys', icon: 'zap', name: 'Быстрая работа', about: 'Строки, столбцы, макросы, второе окно', min: 2, phone: false,
    steps: [
      { at: '#editorHost', title: 'Дублировать строку', text: () => `Поставьте курсор на строку и нажмите ${keyLabel('dupLine')}.`, before: () => { tourPanels(false, false); tourFile('text', 'яблоки\nгруши\nсливы'); editor.focus(); }, check: () => state.active.model.getLineCount() > 3 },
      { at: '#editorHost', title: 'Переместить строку', text: () => `${kbd('Alt+↑')} и ${kbd('Alt+↓')} двигают строку вверх и вниз.`, before: () => { tour.ctx = tourText(); }, check: () => tourText() !== tour.ctx },
      { at: '#editorHost', title: 'Нумерация столбцом', text: () => `${kbd('Alt+C')} — редактор столбцов: поставит числа по порядку в начале каждой строки. Попробуйте «Числа по порядку».`, before: () => { editor.setPosition({ lineNumber: 1, column: 1 }); editor.focus(); }, check: () => /^\d/.test(tourText()) && !$('.modal-back') },
      { at: '#btnRec', title: 'Макрос', text: 'Круглая кнопка записывает ваши действия, треугольник рядом повторяет их сколько нужно раз.' },
      { at: '#editorHost', title: 'Любая команда — F1', text: 'Нажмите F1 и начните писать название: «сортировать», «кодировка», «тема». Не нужно помнить, где что лежит.', before: () => editor.focus(), check: () => !!$('.quick-input-widget:not([style*="display: none"])') },
    ],
  },
];

function tourLessons() { return TOUR_LESSONS.filter(l => l.phone !== false || !tourPhone()); }
function tourDialog() {
  const done = LS.get('tourDone', []);
  let closeFn;
  const box = el('div', { class: 'tour-list' });
  for (const l of tourLessons()) box.append(el('button', { class: 'tour-item' + (done.includes(l.id) ? ' done' : ''), type: 'button', onclick: () => { closeFn(); tourStart(l.id); } },
    el('span', { class: 'tour-ic', html: icon(done.includes(l.id) ? 'check' : l.icon) }), el('span', { class: 'tour-name' }, el('b', { text: l.name }), el('small', { text: l.about })), el('span', { class: 'tour-min', text: `≈ ${l.min} мин` })));
  openModal({ title: 'Обучение', width: 480, body: el('div', null, el('div', { class: 'modal-text', text: 'Короткие уроки: всё делается прямо в редакторе. Ваши файлы не затрагиваются.' }), box), autofocus: false, onOpen: ({ close }) => { closeFn = () => close(null); }, buttons: [{ label: 'Закрыть', value: null }] });
}
cmd('tour', 'Обучение…', () => tourDialog());

/** При первом запуске — небольшая карточка в углу, не мешает работать */
function tourOffer() {
  if (LS.get('tourSeen', false)) return;
  const moved = !!settings.migratedFrom;
  const card = el('div', { class: 'tour-offer', role: 'status' });
  const hide = () => { LS.set('tourSeen', true); card.remove(); if (!tourPhone()) editor.focus(); };
  card.addEventListener('mousedown', e => e.preventDefault()); // набор текста не прерывается
  card.append(el('b', { text: moved ? 'CodePad обновился' : 'Добро пожаловать в CodePad' }),
    el('span', { text: moved ? 'Теперь сначала — только редактор и меню, панели открываются по желанию. Файлы и настройки на месте.' : 'Можно сразу печатать. А за две минуты — узнать главное.' }),
    el('div', { class: 'tour-row' }, el('button', { class: 'btn btn-sm', type: 'button', text: 'Не сейчас', onclick: hide }), el('button', { class: 'btn btn-sm btn-primary', type: 'button', text: 'Пройти обучение', onclick: () => { hide(); tourDialog(); } })));
  document.body.append(card);
}

/* ---------- Ход урока ---------- */
function tourStart(id) {
  tourStop(true);
  LS.set('tourSeen', true);
  const offer = $('.tour-offer'); if (offer) offer.remove();
  tour.lesson = TOUR_LESSONS.find(l => l.id === id);
  tour.panels = [settings.sidebar, settings.rightPanel];
  tour.modes = [settings.mdMode, settings.webMode];
  tour.back = state.active;
  tour.steps = tour.lesson.steps.filter(s => s.phone !== false || !tourPhone());
  document.body.append(el('div', { id: 'tourSpot' }), el('div', { id: 'tourCard', role: 'dialog', 'aria-label': 'Обучение' }));
  tourGo(0);
}
function tourGo(i) {
  const s = tour.steps[i];
  if (!s) { tourFinish(); return; }
  tour.i = i; tour.done = false;
  clearInterval(tour.timer);
  try { if (s.before) s.before(); } catch (e) { console.warn('урок:', e); }
  tourRender();
  let checked = 0;
  tour.timer = setInterval(() => {
    tourPlace();
    if (!s.check || tour.done || ++checked < 2) return;
    let ok = false;
    try { ok = s.check(); } catch { /* файл урока закрыли — ждём */ }
    if (!ok) return;
    tour.done = true;
    tourRender();
    setTimeout(() => { if (tour.lesson && tour.i === i && tour.done) tourGo(i + 1); }, 1100);
  }, 200);
}
function tourRender() {
  const s = tour.steps[tour.i], c = $('#tourCard');
  if (!c) return;
  c.innerHTML = '';
  c.classList.toggle('ok', tour.done);
  const last = tour.i === tour.steps.length - 1;
  c.append(el('div', { class: 'tour-head' }, el('span', { text: `${tour.lesson.name} · ${tour.i + 1} из ${tour.steps.length}` }), el('button', { class: 'icon-btn', type: 'button', title: 'Закончить обучение', html: icon('x'), onclick: () => tourStop() })),
    el('b', { class: 'tour-title', text: s.title }), el('p', { text: typeof s.text === 'function' ? s.text() : s.text }),
    el('div', { class: 'tour-row' },
      el('span', { class: 'tour-state', html: s.check ? icon(tour.done ? 'check' : 'cursor') + `<span>${tour.done ? 'Получилось!' : 'Попробуйте'}</span>` : '' }),
      tour.i ? el('button', { class: 'btn btn-sm', type: 'button', text: 'Назад', onclick: () => tourGo(tour.i - 1) }) : null,
      el('button', { class: 'btn btn-sm' + (s.check && !tour.done ? '' : ' btn-primary'), type: 'button', text: last ? 'Готово' : s.check && !tour.done ? 'Пропустить' : 'Дальше', onclick: () => tourGo(tour.i + 1) })));
  tourPlace();
}
/** Подсветка вокруг нужного места и карточка рядом с ним */
function tourPlace() {
  const s = tour.lesson && tour.steps[tour.i], spot = $('#tourSpot'), c = $('#tourCard');
  if (!s || !spot || !c) return;
  const target = $$(s.at).find(n => n.offsetParent !== null || getComputedStyle(n).position === 'fixed');
  const busy = !!$('.modal-back') || !!$('.sheet-back');
  spot.hidden = !target || busy;
  const vw = innerWidth, vh = innerHeight, W = c.offsetWidth, H = c.offsetHeight;
  if (!target) { c.style.left = Math.max(8, (vw - W) / 2) + 'px'; c.style.top = Math.max(8, vh - H - 24) + 'px'; return; }
  const r = target.getBoundingClientRect(), p = 4;
  const box = { l: Math.max(2, r.left - p), t: Math.max(2, r.top - p), r: Math.min(vw - 2, r.right + p), b: Math.min(vh - 2, r.bottom + p) };
  Object.assign(spot.style, { left: box.l + 'px', top: box.t + 'px', width: box.r - box.l + 'px', height: box.b - box.t + 'px' });
  let x, y;
  if (tourPhone()) { x = 8; y = r.top > vh / 2 || busy ? 56 : box.b + 10 + H < vh - 60 ? box.b + 10 : vh - H - 64; }
  else if ((box.b - box.t) * (box.r - box.l) > vw * vh * 0.3) { x = box.r - W - 24; y = box.b - H - 20; } // большая область — карточка внутри, в углу
  else if (box.b - box.t > vh * 0.5) { x = box.r + 16 + W < vw ? box.r + 16 : box.l - W - 16; y = box.b - H - 20; } // высокая боковая панель — карточка сбоку
  else { x = box.l; y = box.b + 12 + H < vh ? box.b + 12 : box.t - H - 12; if (openMenuEl && !openMenuEl._back) { const m = openMenuEl.getBoundingClientRect(); x = m.right + 16 + W < vw ? m.right + 16 : m.left - W - 16; } }
  c.style.left = clamp(x, 8, Math.max(8, vw - W - 8)) + 'px';
  c.style.top = clamp(y, 8, Math.max(8, vh - H - 8)) + 'px';
}
function tourFinish() {
  const l = tour.lesson, all = tourLessons(), done = [...new Set([...LS.get('tourDone', []), l.id])];
  LS.set('tourDone', done);
  const next = all.find(x => !done.includes(x.id));
  tourStop();
  openModal({
    title: 'Урок пройден', width: 420,
    body: el('div', { class: 'modal-text', text: next ? `«${l.name}» — готово. Дальше — «${next.name}»: ${next.about.toLowerCase()}.` : 'Все уроки пройдены. Вернуться к ним можно в меню «Справка» → «Обучение».' }),
    buttons: next ? [{ label: 'Хватит', value: null }, { label: 'Продолжить', primary: true, value: 'next' }] : [{ label: 'Отлично', primary: true, value: null }],
  }).then(v => { if (v) tourStart(next.id); });
}
/** Конец урока: убрать подсветку, учебные файлы и вернуть панели */
function tourStop(silent) {
  clearInterval(tour.timer);
  for (const id of ['#tourSpot', '#tourCard']) { const n = $(id); if (n) n.remove(); }
  if (!tour.lesson) return;
  closeMenus();
  tour.lesson = null;
  const files = tour.tabs.splice(0);
  if (tour.back && state.tabs.includes(tour.back)) activateTab(tour.back, { focus: false });
  for (const t of files) closeTab(t, { force: true });
  if (tour.modes) [settings.mdMode, settings.webMode] = tour.modes;
  if (tour.panels) tourPanels(...tour.panels);
  saveSettings();
  if (!silent && !tourPhone() && editor.getModel() && state.active && VIEW_WITH_EDITOR.has(state.active.viewMode)) editor.focus();
}
