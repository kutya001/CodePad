/* ============================================================
   Конструктор HTML: библиотека элементов и готовых секций.
   Данные вымышленные. {{имя}} — значок из ICONS.
   Стили секции лежат рядом с её разметкой (css), общие — в kit.js.
   ============================================================ */

/* ---------- Элементы ---------- */
const DZ_ELEMENTS = [
  ['Текст', [
    { id: 'heading', name: 'Заголовок', icon: 'dz-heading', html: '<h2 class="ui-h2">Новый заголовок</h2>' },
    { id: 'text', name: 'Текст', icon: 'dz-text', html: '<p>Напишите здесь свой текст. Щёлкните по нему ещё раз, чтобы изменить.</p>' },
    { id: 'lead', name: 'Крупный текст', icon: 'dz-aj', html: '<p class="ui-lead">Коротко о главном: одна-две фразы, которые объясняют суть.</p>' },
    { id: 'link', name: 'Ссылка', icon: 'link', html: '<a class="ui-link" href="#">Подробнее об услуге</a>' },
    { id: 'list', name: 'Список', icon: 'list', html: '<ul class="ui-ticks"><li>{{check}}<span>Первый пункт</span></li><li>{{check}}<span>Второй пункт</span></li><li>{{check}}<span>Третий пункт</span></li></ul>' },
    { id: 'quote', name: 'Цитата', icon: 'quote', html: '<blockquote class="ui-lead">Работать стало спокойнее: всё видно на одном экране.</blockquote>' },
  ]],
  ['Кнопки и поля', [
    { id: 'btn', name: 'Кнопка', icon: 'dz-button', html: '<a class="ui-btn" href="#">Оставить заявку</a>' },
    { id: 'btn-alt', name: 'Вторая кнопка', icon: 'dz-badge', html: '<a class="ui-btn ui-alt" href="#">Узнать цены</a>' },
    { id: 'btns', name: 'Пара кнопок', icon: 'dz-row', html: '<div class="ui-row"><a class="ui-btn" href="#">Записаться</a><a class="ui-btn ui-alt" href="#">Позвонить</a></div>' },
    { id: 'input', name: 'Поле', icon: 'dz-input', html: '<label class="ui-field">Имя<input class="ui-input" type="text" name="name" placeholder="Как к вам обращаться"></label>' },
    { id: 'textarea', name: 'Большое поле', icon: 'dz-block', html: '<label class="ui-field">Сообщение<textarea class="ui-input" name="message" placeholder="Что нужно сделать"></textarea></label>' },
    { id: 'select', name: 'Список выбора', icon: 'dz-select', html: '<label class="ui-field">Услуга<select class="ui-input" name="service"><option>Консультация</option><option>Сопровождение</option><option>Разовая работа</option></select></label>' },
    { id: 'check', name: 'Флажок', icon: 'check-square', html: '<label class="ui-check"><input type="checkbox" name="agree" checked><span>Согласен на обработку данных</span></label>' },
    { id: 'switch', name: 'Переключатель', icon: 'dz-switch', html: '<label class="ui-switch"><span>Напоминать о сроках</span><input type="checkbox" role="switch" checked></label>' },
  ]],
  ['Картинки и видео', [
    { id: 'image', name: 'Картинка', icon: 'image', html: '<div class="ui-photo">{{image}}</div>' },
    { id: 'icon', name: 'Значок', icon: 'star', html: '<span class="ui-tile">{{star}}</span>' },
    { id: 'avatar', name: 'Аватар', icon: 'user', html: '<span class="ui-avatar">АЛ</span>' },
    { id: 'video', name: 'Видео', icon: 'play', html: '<video class="ui-video" controls preload="none"></video>' },
  ]],
  ['Раскладка', [
    { id: 'section', name: 'Секция', icon: 'layout', html: '<section class="ui-sec"><div class="ui-wrap ui-stack"><h2 class="ui-h2">Название раздела</h2><p class="ui-lead">Добавьте сюда блоки из библиотеки.</p></div></section>' },
    { id: 'box', name: 'Контейнер', icon: 'dz-block', html: '<div class="ui-stack"></div>' },
    { id: 'row', name: 'Строка', icon: 'dz-row', html: '<div class="ui-row"></div>' },
    { id: 'cols', name: 'Две колонки', icon: 'columns', html: '<div class="ui-split"><div class="ui-stack"><h3 class="ui-h3">Слева</h3><p>Текст первой колонки.</p></div><div class="ui-stack"><h3 class="ui-h3">Справа</h3><p>Текст второй колонки.</p></div></div>' },
    { id: 'grid', name: 'Сетка', icon: 'grid', html: '<div class="ui-grid"><div class="ui-card">Первая</div><div class="ui-card">Вторая</div><div class="ui-card">Третья</div></div>' },
    { id: 'card', name: 'Карточка', icon: 'app-window', html: '<article class="ui-card ui-stack"><h3 class="ui-h3">Название карточки</h3><p class="ui-muted">Пара строк описания.</p></article>' },
    { id: 'divider', name: 'Разделитель', icon: 'minus', html: '<hr class="ui-divider">' },
  ]],
  ['Данные и окна', [
    { id: 'table', name: 'Таблица', icon: 'table', html: '<div class="ui-scroll"><table class="ui-table"><thead><tr><th>Название</th><th>Срок</th><th class="ui-right">Сумма</th></tr></thead><tbody><tr><td>Первая строка</td><td>12 марта</td><td class="ui-right">4 200</td></tr><tr><td>Вторая строка</td><td>18 марта</td><td class="ui-right">8 950</td></tr></tbody></table></div>' },
    { id: 'badge', name: 'Метка', icon: 'dz-badge', html: '<span class="ui-badge ui-ok">Готово</span>' },
    { id: 'progress', name: 'Прогресс', icon: 'dz-progress', html: '<div class="ui-progress" style="--value: 65%"><i></i></div>' },
    { id: 'alert', name: 'Уведомление', icon: 'info', html: '<div class="ui-alert">{{info}}<div><b>Проверьте данные</b><br>Срок сдачи отчёта — через три дня.</div></div>' },
    { id: 'tabs', name: 'Вкладки', icon: 'dz-tabs', html: '<div class="ui-tabs"><input type="radio" name="tabs" id="tab-a" checked><input type="radio" name="tabs" id="tab-b"><input type="radio" name="tabs" id="tab-c"><div class="ui-tabs-bar"><label for="tab-a">Описание</label><label for="tab-b">Условия</label><label for="tab-c">Доставка</label></div><div class="ui-tabs-page"><p>Текст первой вкладки.</p></div><div class="ui-tabs-page"><p>Текст второй вкладки.</p></div><div class="ui-tabs-page"><p>Текст третьей вкладки.</p></div></div>' },
    { id: 'acc', name: 'Раскрывашка', icon: 'dz-accordion', html: '<details class="ui-acc" open><summary>Вопрос или заголовок</summary><p>Ответ, который раскрывается по щелчку.</p></details>' },
    { id: 'modal', name: 'Окно', icon: 'app-window', html: '<div><button class="ui-btn" type="button" popovertarget="modal-1">Открыть окно</button><div class="ui-modal" id="modal-1" popover><div class="ui-stack"><h3 class="ui-h3">Заголовок окна</h3><p class="ui-muted">Текст, форма или подтверждение действия.</p><div class="ui-row"><button class="ui-btn" type="button" popovertarget="modal-1">Понятно</button></div></div></div></div>' },
  ]],
];

/* ---------- Готовые секции ---------- */
const dzEach = (rows, fn) => rows.map(fn).join('');
const dzLogo = name => `<a class="ui-logo" href="#"><svg class="ui-mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M4 26 16 5l12 21Z"/><circle cx="16" cy="20" r="4"/></svg><span>${name}</span></a>`;
const DZ_CSS_LOGO = `.ui-logo { display: inline-flex; align-items: center; gap: 10px; font-size: 19px; font-weight: 750; letter-spacing: -.02em; }
.ui-mark { width: 30px; height: 30px; flex: none; fill: var(--accent); }
.ui-mark circle { fill: var(--surface); }`;
/** Плавная линия графика по точкам */
function dzLine(vals, w, h, min, max) {
  const p = vals.map((v, i) => [i * w / (vals.length - 1), h - (v - min) / (max - min) * h]);
  return p.map(([x, y], i) => i ? `C${((p[i - 1][0] + x) / 2).toFixed(1)} ${p[i - 1][1].toFixed(1)} ${((p[i - 1][0] + x) / 2).toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}` : `M${x.toFixed(1)} ${y.toFixed(1)}`).join('');
}
const DZ_SECTIONS = [
  /* ===== Шапки и меню ===== */
  { id: 'bar', g: 'Шапка и меню', name: 'Шапка сайта', html: `<header class="ui-bar"><div class="ui-wrap ui-bar-in">${dzLogo('Орион')}<nav class="ui-nav"><a href="#services">Услуги</a><a href="#prices">Цены</a><a href="#reviews">Отзывы</a><a href="#contacts">Контакты</a></nav><a class="ui-btn ui-sm" href="#lead">Оставить заявку</a><details class="ui-burger"><summary aria-label="Меню">{{menu}}</summary><nav><a href="#services">Услуги</a><a href="#prices">Цены</a><a href="#reviews">Отзывы</a><a href="#contacts">Контакты</a></nav></details></div></header>`,
    css: `${DZ_CSS_LOGO}
.ui-bar { position: sticky; top: 0; z-index: 20; border-bottom: 1px solid var(--border); background: color-mix(in srgb, var(--surface) 88%, transparent); backdrop-filter: blur(14px); }
.ui-bar-in { display: flex; align-items: center; gap: 28px; min-height: 68px; }
.ui-nav { display: flex; gap: 26px; margin-inline: auto; font-weight: 550; }
.ui-nav a { color: var(--muted); }
.ui-nav a:hover { color: var(--text); }
.ui-burger { display: none; position: relative; }
.ui-burger summary { display: grid; place-items: center; width: 44px; height: 44px; list-style: none; cursor: pointer; }
.ui-burger summary::-webkit-details-marker { display: none; }
.ui-burger summary .ui-ic { width: 26px; height: 26px; }
.ui-burger nav { position: absolute; top: 52px; right: 0; display: grid; min-width: 220px; padding: 8px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); box-shadow: 0 16px 48px rgb(0 0 0 / .2); }
.ui-burger nav a { padding: 12px 14px; border-radius: calc(var(--radius) * .6); font-weight: 600; }
.ui-burger nav a:hover { background: var(--tint); }
@media (max-width: 800px) { .ui-nav { display: none; } .ui-burger { display: block; } .ui-bar-in { gap: 8px; } .ui-bar-in .ui-logo { margin-right: auto; } }` },
  { id: 'bar2', g: 'Шапка и меню', name: 'Шапка с контактами', html: `<header class="ui-bar2"><div class="ui-bar2-top"><div class="ui-wrap ui-row ui-spread"><span class="ui-row">{{map-pin}} ул. Садовая, 12</span><span>Ежедневно с 9:00 до 20:00</span></div></div><div class="ui-wrap ui-bar2-main">${dzLogo('Северный двор')}<nav class="ui-row"><a href="#">Каталог</a><a href="#">Доставка</a><a href="#">О нас</a></nav><a class="ui-bar2-tel" href="tel:+996000000000">{{phone}}<b>+996 (000) 00-00-00</b></a></div></header>`,
    css: `${DZ_CSS_LOGO}
.ui-bar2 { background: var(--surface); border-bottom: 1px solid var(--border); }
.ui-bar2-top { padding: 8px 0; background: var(--tint); color: var(--muted); font-size: 14px; }
.ui-bar2-top .ui-ic { width: 16px; height: 16px; }
.ui-bar2-top .ui-row { gap: 6px; }
.ui-bar2-main { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 32px; padding: 18px 0; }
.ui-bar2-main nav { gap: 24px; font-weight: 550; }
.ui-bar2-main nav a:hover { color: var(--link); }
.ui-bar2-tel { display: flex; align-items: center; gap: 8px; margin-left: auto; font-size: 18px; }
.ui-bar2-tel .ui-ic { color: var(--link); }
@media (max-width: 640px) { .ui-bar2-tel { margin-left: 0; } .ui-bar2-main nav { order: 3; width: 100%; } }` },
  { id: 'side', g: 'Шапка и меню', name: 'Боковое меню', w: 300, bare: 1, html: `<aside class="ui-side">${dzLogo('Орион')}<nav class="ui-side-nav"><a class="ui-on" href="#">{{chart}}Обзор</a><a href="#">{{filter}}Заявки<i>12</i></a><a href="#">{{users}}Клиенты</a><a href="#">{{calendar}}Календарь</a><a href="#">{{file-text}}Документы</a><a href="#">{{wallet}}Финансы</a></nav><div class="ui-side-foot"><span class="ui-avatar">АЛ</span><div><b>Анна Лебедева</b><span>Руководитель</span></div></div></aside>`,
    css: `${DZ_CSS_LOGO}
.ui-side { display: flex; flex-direction: column; gap: 22px; padding: 22px 14px 16px; border-right: 1px solid var(--border); background: var(--surface); }
.ui-side .ui-logo { padding: 0 10px; }
.ui-side-nav { display: grid; gap: 2px; }
.ui-side-nav a { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: calc(var(--radius) * .7); color: var(--muted); font-weight: 550; }
.ui-side-nav a:hover { background: var(--tint); color: var(--text); }
.ui-side-nav a.ui-on { background: color-mix(in srgb, var(--accent) 12%, var(--surface)); color: var(--link); }
.ui-side-nav i { margin-left: auto; padding: 1px 8px; border-radius: 99px; background: var(--accent); color: var(--on-accent); font-size: 12.5px; font-style: normal; font-weight: 700; }
.ui-side-foot { display: flex; align-items: center; gap: 10px; margin-top: auto; padding: 14px 10px 0; border-top: 1px solid var(--border); font-size: 14px; }
.ui-side-foot span { display: block; color: var(--muted); }
.ui-side-foot .ui-avatar { display: inline-grid; color: var(--link); }` },
  { id: 'topbar', g: 'Шапка и меню', name: 'Строка приложения', html: `<header class="ui-topbar"><h1>Заявки</h1><label class="ui-search">{{search}}<input type="search" placeholder="Клиент, телефон, номер" aria-label="Поиск"></label><button class="ui-btn ui-sm" type="button">{{plus}}<span>Новая заявка</span></button><button class="ui-btn ui-alt ui-square" type="button" aria-label="Уведомления">{{bell}}</button></header>`,
    css: `.ui-topbar { display: flex; align-items: center; gap: 12px; padding: 14px 24px; border-bottom: 1px solid var(--border); background: var(--surface); }
.ui-topbar h1 { margin-right: 12px; font-size: 21px; font-weight: 700; }
.ui-topbar .ui-btn { min-height: 40px; }
.ui-search { display: flex; align-items: center; gap: 10px; flex: 1; max-width: 420px; margin-right: auto; padding: 0 14px; border: 1px solid var(--border); border-radius: calc(var(--radius) * .7); background: var(--bg); color: var(--muted); }
.ui-search input { width: 100%; min-width: 0; height: 40px; border: 0; outline: 0; background: none; color: var(--text); font-size: 16px; }
.ui-search:focus-within { border-color: var(--accent); }
@media (max-width: 640px) { .ui-topbar { padding: 12px 16px; } .ui-topbar .ui-btn span, .ui-topbar h1 { display: none; } .ui-topbar .ui-btn { width: 40px; padding: 0; } }` },
  { id: 'tabbar', g: 'Шапка и меню', name: 'Нижняя панель телефона', w: 420, html: `<nav class="ui-tabbar"><a class="ui-on" href="#">{{home}}Главная</a><a href="#">{{list}}Операции</a><a class="ui-tabbar-add" href="#" aria-label="Добавить">{{plus}}</a><a href="#">{{chart}}Отчёты</a><a href="#">{{user}}Профиль</a></nav>`,
    css: `.ui-tabbar { position: sticky; bottom: 0; z-index: 15; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; align-items: center; padding: 6px 8px calc(6px + env(safe-area-inset-bottom)); border-top: 1px solid var(--border); background: color-mix(in srgb, var(--surface) 90%, transparent); backdrop-filter: blur(16px); }
.ui-tabbar a { display: grid; justify-items: center; gap: 3px; padding: 6px 2px; color: var(--muted); font-size: 12px; font-weight: 550; }
.ui-tabbar a.ui-on { color: var(--link); }
.ui-tabbar .ui-ic { width: 23px; height: 23px; }
.ui-tabbar .ui-tabbar-add { justify-self: center; align-content: center; width: 50px; height: 50px; padding: 0; border-radius: 50%; background: var(--accent); color: var(--on-accent); }` },
  { id: 'pagehead', g: 'Шапка и меню', name: 'Заголовок страницы', html: `<div class="ui-pagehead"><nav class="ui-crumbs"><a href="#">Клиенты</a><span>/</span><a href="#">Действующие</a></nav><div class="ui-row ui-spread"><div><h1>Кофейня «Зерно»</h1><p class="ui-muted">На обслуживании с 14 марта 2024 года</p></div><div class="ui-row"><button class="ui-btn ui-alt ui-sm" type="button">Написать</button><button class="ui-btn ui-sm" type="button">Создать задачу</button></div></div></div>`,
    css: `.ui-pagehead { display: grid; gap: 10px; padding: 22px 0; }
.ui-pagehead h1 { font-size: clamp(24px, 3vw, 32px); font-weight: 700; }
.ui-crumbs { display: flex; gap: 8px; color: var(--muted); font-size: 14px; }
.ui-crumbs a:hover { color: var(--link); }` },

  /* ===== Первый экран ===== */
  { id: 'hero', g: 'Первый экран', name: 'Текст и карточка', html: `<section class="ui-sec ui-hero"><div class="ui-wrap ui-split"><div class="ui-stack ui-loose"><div class="ui-stack"><h1 class="ui-h1">Бухгалтерия, которая не будит по ночам</h1><p class="ui-lead">Ведём учёт, сдаём отчёты и отвечаем на письма налоговой. Вы видите сроки и суммы в одном окне.</p></div><div class="ui-row"><a class="ui-btn" href="#lead">Получить расчёт</a><a class="ui-btn ui-alt" href="#prices">Посмотреть цены</a></div><p class="ui-muted ui-small">Первый месяц бесплатно. Договор без срока.</p></div><div class="ui-hero-card"><div class="ui-card ui-flush"><div class="ui-card-head"><b>Сроки на этой неделе</b><span class="ui-badge ui-accent">4 отчёта</span></div><ul class="ui-list"><li class="ui-item"><span class="ui-tile">{{check}}</span><div class="ui-grow"><b>Налог с продаж</b><span>Сдан 12 марта</span></div><span class="ui-badge ui-ok">Готово</span></li><li class="ui-item"><span class="ui-tile">{{clock}}</span><div class="ui-grow"><b>Подоходный налог</b><span>До 15 марта</span></div><span class="ui-badge ui-warn">Завтра</span></li><li class="ui-item"><span class="ui-tile">{{file-text}}</span><div class="ui-grow"><b>Отчёт в соцфонд</b><span>До 20 марта</span></div><span class="ui-badge">В работе</span></li></ul></div></div></div></section>`,
    css: `.ui-hero { overflow: hidden; }
.ui-hero-card { position: relative; }
.ui-hero-card::before { content: ""; position: absolute; inset: -14% -30% -14% 22%; z-index: 0; border-radius: calc(var(--radius) * 3); background: color-mix(in srgb, var(--accent) 16%, var(--bg)); transform: rotate(-4deg); }
@media (max-width: 800px) { .ui-hero-card::before { inset: 18% -20% -8% 30%; } }
.ui-hero-card > * { position: relative; }` },
  { id: 'heroapp', g: 'Первый экран', name: 'По центру, с окном программы', html: `<section class="ui-sec ui-heroapp"><div class="ui-wrap ui-stack ui-loose ui-center"><div class="ui-head ui-center"><h1 class="ui-h1">Все заявки в одном месте</h1><p class="ui-lead">Орион собирает обращения с сайта, из мессенджеров и звонков, а менеджер видит, кому ответить первым.</p></div><div class="ui-row"><a class="ui-btn" href="#">Начать бесплатно</a><a class="ui-btn ui-plain" href="#">{{play}}Смотреть, как работает</a></div><div class="ui-window"><div class="ui-window-bar"><i></i><i></i><i></i><span>orion.example</span></div><div class="ui-window-body"><div class="ui-window-side"><b></b><b></b><b></b><b></b></div><div class="ui-window-cols">${dzEach([['Новые', [['Ремонт кухни', '180 000'], ['Доставка мебели', '4 500'], ['Замер окон', '12 000']]], ['В работе', [['Шкаф-купе', '64 000'], ['Лестница в дом', '210 000']]], ['Оплачено', [['Стол на заказ', '48 000'], ['Двери, 4 шт.', '92 000']]]], ([t, r]) => `<div><h4>${t}</h4>${dzEach(r, x => `<div class="ui-window-card"><b>${x[0]}</b><span>${x[1]} сом</span></div>`)}</div>`)}</div></div></div></div></section>`,
    css: `.ui-heroapp { padding-bottom: 0; background: linear-gradient(var(--bg), var(--tint)); }
.ui-heroapp .ui-stack { align-items: center; }
.ui-window { width: 100%; border: 1px solid var(--border); border-bottom: 0; border-radius: calc(var(--radius) * 1.4) calc(var(--radius) * 1.4) 0 0; background: var(--surface); box-shadow: 0 -8px 80px color-mix(in srgb, var(--accent) 18%, transparent); overflow: hidden; text-align: left; }
.ui-window-bar { display: flex; align-items: center; gap: 7px; padding: 13px 16px; border-bottom: 1px solid var(--border); color: var(--muted); font-size: 13px; }
.ui-window-bar i { width: 11px; height: 11px; border-radius: 50%; background: var(--border); }
.ui-window-bar span { margin-inline: auto; transform: translateX(-28px); }
.ui-window-body { display: grid; grid-template-columns: 64px 1fr; min-height: 330px; }
.ui-window-side { display: grid; align-content: start; gap: 14px; padding: 20px; border-right: 1px solid var(--border); }
.ui-window-side b { height: 24px; border-radius: 7px; background: var(--tint); }
.ui-window-side b:first-child { background: var(--accent); }
.ui-window-cols { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; padding: 20px; background: color-mix(in srgb, var(--tint) 45%, var(--surface)); }
.ui-window-cols h4 { margin-bottom: 10px; color: var(--muted); font-size: 14px; }
.ui-window-card { margin-bottom: 10px; padding: 13px 15px; border: 1px solid var(--border); border-radius: calc(var(--radius) * .7); background: var(--surface); }
.ui-window-card b, .ui-window-card span { display: block; }
.ui-window-card span { color: var(--muted); font-size: 14px; }
@media (max-width: 640px) { .ui-window-body { grid-template-columns: 1fr; } .ui-window-side { display: none; } .ui-window-cols { grid-template-columns: repeat(2, 1fr); padding: 14px; } .ui-window-cols > :last-child { display: none; } }` },
  { id: 'herobook', g: 'Первый экран', name: 'На фоне, с записью', html: `<section class="ui-herobook"><div class="ui-wrap ui-split"><div class="ui-stack"><h1 class="ui-h1">Час для себя в центре города</h1><p class="ui-lead">Стрижки, окрашивание и уход. Выберите удобное время — ответим за пять минут.</p></div><form class="ui-card ui-stack"><h2 class="ui-h3">Запись на приём</h2><label class="ui-field">Услуга<select class="ui-input" name="service"><option>Стрижка и укладка</option><option>Окрашивание</option><option>Уход за волосами</option></select></label><label class="ui-field">Дата<input class="ui-input" type="date" name="date"></label><label class="ui-field">Телефон<input class="ui-input" type="tel" name="phone" placeholder="+996 (000) 00-00-00"></label><button class="ui-btn ui-block" type="submit">Записаться</button></form></div></section>`,
    css: `.ui-herobook { padding: clamp(56px, 9vw, 120px) 0; background: radial-gradient(90% 130% at 0% 0%, color-mix(in srgb, var(--accent) 78%, #000), color-mix(in srgb, var(--accent) 52%, #000)); }
.ui-herobook .ui-split { grid-template-columns: 1.3fr minmax(300px, 420px); }
.ui-herobook :is(h1, .ui-lead):not(.ui-card *) { color: #fff; }
.ui-herobook .ui-lead:not(.ui-card *) { opacity: .86; }
.ui-herobook .ui-card { box-shadow: 0 30px 70px rgb(0 0 0 / .28); }
@media (max-width: 800px) { .ui-herobook .ui-split { grid-template-columns: 1fr; } }` },
  { id: 'heroperson', g: 'Первый экран', name: 'О себе', html: `<section class="ui-sec"><div class="ui-wrap ui-heroperson"><div class="ui-photo">{{user}}</div><div class="ui-stack"><h1 class="ui-h1">Марат Осмонов</h1><p class="ui-lead">Аналитик данных. Собираю отчётность из разрозненных таблиц и довожу её до решений.</p><div class="ui-row"><a class="ui-btn" href="mailto:hello@example.com">{{mail}}Написать</a><a class="ui-btn ui-alt" href="#">{{download}}Скачать резюме</a></div><dl class="ui-facts"><div><dt>Опыт</dt><dd>9 лет</dd></div><div><dt>Город</dt><dd>Бишкек</dd></div><div><dt>Формат</dt><dd>Удалённо или в офисе</dd></div></dl></div></div></section>`,
    css: `.ui-heroperson { display: grid; grid-template-columns: minmax(220px, 340px) 1fr; align-items: center; gap: clamp(28px, 5vw, 72px); }
.ui-heroperson .ui-photo { aspect-ratio: 4 / 5; }
.ui-heroperson .ui-photo > .ui-ic { width: 96px; height: 96px; stroke-width: 1; }
.ui-facts { display: flex; flex-wrap: wrap; gap: 12px 40px; margin-top: 12px; }
.ui-facts dt { color: var(--muted); font-size: 14px; }
.ui-facts dd { font-weight: 600; }
@media (max-width: 640px) { .ui-heroperson { grid-template-columns: 1fr; } .ui-heroperson .ui-photo { aspect-ratio: 4 / 3; } }` },

  /* ===== О компании ===== */
  { id: 'bento', g: 'О компании', name: 'Преимущества плиткой', html: `<section class="ui-sec" id="services"><div class="ui-wrap"><div class="ui-head"><h2 class="ui-h2">Берём на себя всё, что отвлекает от дела</h2></div><div class="ui-bento"><article class="ui-card ui-bento-big"><h3 class="ui-h3">Учёт с первого документа</h3><p>Разбираем первичку, сверяемся с контрагентами и закрываем месяц до десятого числа.</p><div class="ui-bento-bars" aria-hidden="true"><i style="height: 38%"></i><i style="height: 55%"></i><i style="height: 47%"></i><i style="height: 72%"></i><i style="height: 64%"></i><i style="height: 92%"></i></div></article><article class="ui-card"><span class="ui-tile">{{calendar-check}}</span><h3 class="ui-h3">Сроки под присмотром</h3><p class="ui-muted">Напоминаем за неделю и сдаём отчёты вовремя.</p></article><article class="ui-card"><span class="ui-tile">{{shield}}</span><h3 class="ui-h3">Отвечаем за ошибки</h3><p class="ui-muted">Штраф по нашей вине платим сами — это в договоре.</p></article><article class="ui-card ui-bento-wide"><span class="ui-tile">{{message}}</span><div><h3 class="ui-h3">Один бухгалтер на связи</h3><p class="ui-muted">Знает вашу компанию и отвечает в мессенджере в рабочее время, а не «передаёт в отдел».</p></div></article></div></div></section>`,
    css: `.ui-bento { display: grid; grid-template-columns: repeat(4, 1fr); gap: calc(18px * var(--space)); }
.ui-bento .ui-card { display: grid; align-content: start; gap: 12px; }
.ui-bento-big { grid-column: span 2; grid-row: span 2; background: var(--accent); border-color: transparent; color: var(--on-accent); }
.ui-bento-big h3 { font-size: 26px; }
.ui-bento-bars { display: flex; align-items: flex-end; gap: 10px; height: 170px; margin-top: 18px; }
.ui-bento-bars i { flex: 1; border-radius: 6px 6px 0 0; background: currentColor; opacity: .28; }
.ui-bento-bars i:last-child { opacity: .9; }
.ui-bento .ui-bento-wide { grid-column: span 2; display: flex; }
@media (max-width: 900px) { .ui-bento { grid-template-columns: 1fr 1fr; } }
@media (max-width: 520px) { .ui-bento { grid-template-columns: 1fr; } .ui-bento-big, .ui-bento .ui-bento-wide { grid-column: auto; } }` },
  { id: 'features', g: 'О компании', name: 'Преимущества в три колонки', html: `<section class="ui-sec"><div class="ui-wrap"><div class="ui-head"><h2 class="ui-h2">Почему к нам возвращаются</h2><p class="ui-lead">Работаем по записи, поэтому не заставляем ждать.</p></div><div class="ui-grid ui-features"><div class="ui-stack">{{clock}}<h3 class="ui-h3">Начинаем вовремя</h3><p class="ui-muted">Опоздали больше чем на десять минут — скидка пятнадцать процентов.</p></div><div class="ui-stack">{{leaf}}<h3 class="ui-h3">Проверенные материалы</h3><p class="ui-muted">Показываем упаковку и состав до начала работы.</p></div><div class="ui-stack">{{heart}}<h3 class="ui-h3">Исправим бесплатно</h3><p class="ui-muted">Не понравился результат — переделаем в течение недели.</p></div></div></div></section>`,
    css: `.ui-features { gap: clamp(24px, 4vw, 56px); }
.ui-features .ui-stack { gap: 10px; padding-top: 22px; border-top: 2px solid var(--text); }
.ui-features .ui-stack > .ui-ic { width: 30px; height: 30px; color: var(--link); stroke-width: 1.6; }` },
  { id: 'steps', g: 'О компании', name: 'Этапы работы', html: `<section class="ui-sec ui-tint"><div class="ui-wrap"><div class="ui-head"><h2 class="ui-h2">Как мы начнём</h2></div><ol class="ui-steps"><li><h3 class="ui-h3">Созвон на 20 минут</h3><p class="ui-muted">Узнаём, что болит, и называем вилку цены.</p></li><li><h3 class="ui-h3">Проверка документов</h3><p class="ui-muted">За три дня находим ошибки и долги.</p></li><li><h3 class="ui-h3">Договор и доступы</h3><p class="ui-muted">Подписываем онлайн, забираем текучку.</p></li><li><h3 class="ui-h3">Первый отчёт</h3><p class="ui-muted">Через месяц показываем, что изменилось.</p></li></ol></div></section>`,
    css: `.ui-steps { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 28px; padding: 0; list-style: none; counter-reset: step; }
.ui-steps li { counter-increment: step; display: grid; align-content: start; gap: 8px; }
.ui-steps li::before { content: counter(step); display: grid; place-items: center; width: 40px; height: 40px; margin-bottom: 8px; border-radius: 50%; background: var(--accent); color: var(--on-accent); font-weight: 700; }` },
  { id: 'facts', g: 'О компании', name: 'Цифры', html: `<section class="ui-sec"><div class="ui-wrap ui-numbers"><div><b>1 240</b><span>компаний на обслуживании</span></div><div><b>17 лет</b><span>на рынке</span></div><div><b>99,8 %</b><span>отчётов сданы в срок</span></div><div><b>25 мин</b><span>среднее время ответа</span></div></div></section>`,
    css: `.ui-numbers { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); border-block: 1px solid var(--border); }
.ui-numbers > div { padding: 28px 20px 28px 0; }
.ui-numbers b { display: block; font-size: clamp(32px, 4vw, 48px); font-weight: 700; line-height: 1.1; letter-spacing: -.03em; }
.ui-numbers span { color: var(--muted); }` },
  { id: 'about', g: 'О компании', name: 'Рассказ с картинкой', html: `<section class="ui-sec"><div class="ui-wrap ui-split"><div class="ui-photo ui-about-photo">{{image}}</div><div class="ui-stack"><h2 class="ui-h2">Мастерская на двенадцать человек</h2><p>Мы делаем мебель из массива с 2011 года. Не держим склад: каждый стол начинается с разговора о том, кто за ним будет сидеть.</p><ul class="ui-ticks"><li>{{check}}<span>Чертёж и смета за два дня</span></li><li>{{check}}<span>Сушим дерево сами, до восьми процентов влажности</span></li><li>{{check}}<span>Гарантия пять лет на каждое соединение</span></li></ul><div class="ui-row"><a class="ui-btn" href="#">Приехать в мастерскую</a></div></div></div></section>`, css: '.ui-about-photo { aspect-ratio: 5 / 4; }' },
  { id: 'team', g: 'О компании', name: 'Команда', html: `<section class="ui-sec"><div class="ui-wrap"><div class="ui-head"><h2 class="ui-h2">С кем вы будете работать</h2></div><div class="ui-grid" style="--min: 220px">${dzEach([['АЛ', 'Анна Лебедева', 'Ведёт проекты от первой встречи до сдачи'], ['ТА', 'Тимур Асанов', 'Считает сметы и отвечает за сроки'], ['ДК', 'Дина Ким', 'Подбирает материалы и цвет'], ['ИС', 'Илья Соколов', 'Собирает и проверяет готовую работу']], ([i, n, t]) => `<article class="ui-stack ui-tight ui-person"><div class="ui-photo"><span>${i}</span></div><h3 class="ui-h4">${n}</h3><p class="ui-muted ui-small">${t}</p></article>`)}</div></div></section>`,
    css: `.ui-person .ui-photo { aspect-ratio: 1; margin-bottom: 8px; }
.ui-person .ui-photo > span { font-size: 44px; font-weight: 700; letter-spacing: -.02em; }` },
  { id: 'gallery', g: 'О компании', name: 'Галерея работ', html: `<section class="ui-sec"><div class="ui-wrap"><div class="ui-head"><h2 class="ui-h2">Последние работы</h2></div><div class="ui-gallery">${dzEach(['Кухня в старом доме', 'Стол на десять человек', 'Лестница из ясеня', 'Шкаф под скатом крыши', 'Библиотека до потолка'], t => `<figure><div class="ui-photo">{{image}}</div><figcaption>${t}</figcaption></figure>`)}</div></div></section>`,
    css: `.ui-gallery { display: grid; grid-template-columns: repeat(6, 1fr); gap: 20px; }
.ui-gallery figure { grid-column: span 2; }
.ui-gallery figure:nth-child(-n+2) { grid-column: span 3; }
.ui-gallery .ui-photo { aspect-ratio: 4 / 3; min-height: 0; }
.ui-gallery figure:nth-child(-n+2) .ui-photo { aspect-ratio: 16 / 10; }
.ui-gallery figure:nth-child(even) .ui-photo { background: linear-gradient(200deg, color-mix(in srgb, var(--accent) 40%, var(--tint)), var(--tint)); }
.ui-gallery figcaption { margin-top: 10px; font-weight: 550; }
@media (max-width: 700px) { .ui-gallery, .ui-gallery figure:nth-child(n) { grid-template-columns: 1fr 1fr; grid-column: auto; } .ui-gallery { gap: 14px; } .ui-gallery figure:first-child { grid-column: 1 / -1; } }` },
  { id: 'cta', g: 'О компании', name: 'Призыв к действию', html: `<section class="ui-sec"><div class="ui-wrap"><div class="ui-cta"><div class="ui-stack ui-tight"><h2 class="ui-h2">Посчитаем стоимость за один звонок</h2><p>Расскажите о задаче, а мы пришлём смету в тот же день.</p></div><a class="ui-btn ui-cta-btn" href="tel:+996000000000">{{phone}}Позвонить</a></div></div></section>`,
    css: `.ui-cta { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 24px; padding: clamp(28px, 5vw, 56px); border-radius: calc(var(--radius) * 1.6); background: var(--accent); color: var(--on-accent); }
.ui-cta p { opacity: .85; }
.ui-cta .ui-cta-btn { background: var(--on-accent); color: var(--link); }` },

  /* ===== Цены и отзывы ===== */
  { id: 'pricing', g: 'Цены и отзывы', name: 'Тарифы', html: `<section class="ui-sec" id="prices"><div class="ui-wrap"><div class="ui-head ui-center"><h2 class="ui-h2">Цена зависит от числа документов</h2><p class="ui-lead">Тариф можно сменить в любой месяц.</p></div><div class="ui-plans">${dzEach([['Старт', '4 900', 'До 20 документов в месяц', ['Отчёты по расписанию', 'Ответы в мессенджере', 'Один сотрудник'], ''], ['Рост', '9 500', 'До 100 документов в месяц', ['Всё из «Старта»', 'Зарплата до десяти человек', 'Сверка с контрагентами', 'Звонок раз в неделю'], ' ui-plan-main'], ['Компания', '18 000', 'Документы без ограничений', ['Всё из «Роста»', 'Управленческий отчёт', 'Выезд бухгалтера в офис'], '']], ([n, p, t, l, c]) => `<article class="ui-card ui-plan${c}"><div class="ui-row ui-spread"><h3 class="ui-h3">${n}</h3>${c ? '<span class="ui-badge">Чаще выбирают</span>' : ''}</div><p class="ui-plan-price"><b>${p}</b> сом в месяц</p><p class="ui-plan-note">${t}</p><ul class="ui-ticks">${dzEach(l, x => `<li>{{check}}<span>${x}</span></li>`)}</ul><a class="ui-btn${c ? '' : ' ui-alt'} ui-block" href="#lead">Выбрать «${n}»</a></article>`)}</div></div></section>`,
    css: `.ui-plans { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: 20px; align-items: center; }
.ui-plan { display: grid; gap: 16px; padding: calc(28px * var(--space)); }
.ui-plan-price b { font-size: 40px; letter-spacing: -.03em; }
.ui-plan-note { color: var(--muted); padding-bottom: 16px; border-bottom: 1px solid var(--border); }
.ui-plan-main { padding-block: calc(40px * var(--space)); background: var(--accent); border-color: transparent; color: var(--on-accent); }
.ui-plan-main .ui-plan-note { color: inherit; opacity: .85; border-color: color-mix(in srgb, currentColor 30%, transparent); }
.ui-plan-main .ui-ticks .ui-ic { color: inherit; }
.ui-plan-main .ui-badge { background: color-mix(in srgb, var(--on-accent) 20%, transparent); color: inherit; }
.ui-plan-main .ui-btn, .ui-plan-main .ui-btn:hover { background: var(--on-accent); color: var(--link); }` },
  { id: 'pricelist', g: 'Цены и отзывы', name: 'Прайс-лист', html: `<section class="ui-sec" id="pricelist"><div class="ui-wrap ui-narrow"><div class="ui-head"><h2 class="ui-h2">Услуги и цены</h2></div>${dzEach([['Волосы', [['Женская стрижка', '1 200'], ['Мужская стрижка', '800'], ['Окрашивание в один тон', 'от 2 500'], ['Уход и укладка', '1 500']]], ['Ногти', [['Маникюр с покрытием', '1 100'], ['Педикюр', '1 600']]]], ([t, r]) => `<div class="ui-prices"><h3 class="ui-h3">${t}</h3><dl>${dzEach(r, ([n, p]) => `<div><dt>${n}</dt><dd>${p} сом</dd></div>`)}</dl></div>`)}</div></section>`,
    css: `.ui-prices + .ui-prices { margin-top: 36px; }
.ui-prices dl { margin-top: 10px; }
.ui-prices dl > div { display: flex; align-items: baseline; gap: 10px; padding: 11px 0; }
.ui-prices dl > div::before { content: ""; order: 1; flex: 1; border-bottom: 1px dotted var(--muted); opacity: .6; }
.ui-prices dd { order: 2; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }` },
  { id: 'compare', g: 'Цены и отзывы', name: 'Сравнение', html: `<section class="ui-sec"><div class="ui-wrap"><div class="ui-head"><h2 class="ui-h2">Что входит в тарифы</h2></div><div class="ui-card ui-flush ui-scroll"><table class="ui-table ui-compare"><thead><tr><th>Возможность</th><th>Старт</th><th>Рост</th><th>Компания</th></tr></thead><tbody>${dzEach([['Отчёты в срок', 1, 1, 1], ['Расчёт зарплаты', 0, 1, 1], ['Сверка с контрагентами', 0, 1, 1], ['Управленческий отчёт', 0, 0, 1], ['Документов в месяц', '20', '100', 'Сколько угодно']], r => `<tr><td>${r[0]}</td>${dzEach(r.slice(1), v => `<td>${v === 1 ? '{{check}}' : v === 0 ? '<span class="ui-muted">Нет</span>' : v}</td>`)}</tr>`)}</tbody></table></div></div></section>`,
    css: `.ui-compare :is(th, td):not(:first-child) { text-align: center; }
.ui-compare td:first-child { font-weight: 550; }
.ui-compare .ui-ic { display: inline-block; vertical-align: middle; color: var(--link); stroke-width: 2.6; }` },
  { id: 'reviews', g: 'Цены и отзывы', name: 'Отзывы', html: `<section class="ui-sec ui-tint" id="reviews"><div class="ui-wrap"><div class="ui-head"><h2 class="ui-h2">Что говорят клиенты</h2></div><div class="ui-reviews">${dzEach([['НР', 'Нурлан Раимов', 'сеть пекарен', 'Раньше я узнавал о налогах из письма со штрафом. Теперь мне пишут за неделю, а я просто подтверждаю сумму.'], ['ЕП', 'Елена Павлова', 'студия танцев', 'За два дня нашли переплату за прошлый год — она окупила полгода обслуживания.'], ['СЖ', 'Санжар Жумабеков', 'автосервис', 'Можно спросить любую глупость и получить нормальный ответ без терминов.']], ([i, n, c, t]) => `<figure class="ui-card"><blockquote>${t}</blockquote><figcaption><span class="ui-avatar">${i}</span><span><b>${n}</b><br>${c}</span></figcaption></figure>`)}</div></div></section>`,
    css: `.ui-reviews { columns: 3 300px; column-gap: 20px; }
.ui-reviews .ui-card { display: grid; gap: 18px; margin-bottom: 20px; break-inside: avoid; }
.ui-reviews blockquote { font-size: 17px; }
.ui-reviews figcaption { display: flex; align-items: center; gap: 12px; color: var(--muted); font-size: 14px; }
.ui-reviews b { color: var(--text); }` },
  { id: 'quote1', g: 'Цены и отзывы', name: 'Большой отзыв', html: `<section class="ui-sec"><div class="ui-wrap ui-quote"><div class="ui-row" aria-label="Оценка: пять из пяти">{{!star}}{{!star}}{{!star}}{{!star}}{{!star}}</div><blockquote>Мы перевели на Орион три филиала за выходные. В понедельник менеджеры просто открыли телефон и начали работать.</blockquote><div class="ui-row"><span class="ui-avatar">ДК</span><div><b>Дина Ким</b><br><span class="ui-muted">директор сети оптик</span></div></div></div></section>`,
    css: `.ui-quote { display: grid; gap: 26px; }
.ui-quote > .ui-row:first-child { gap: 4px; color: var(--link); }
.ui-quote blockquote { font-size: clamp(28px, 4.4vw, 52px); font-weight: 600; line-height: 1.14; letter-spacing: -.025em; max-width: 24em; }` },
  { id: 'faq', g: 'Цены и отзывы', name: 'Вопросы и ответы', html: `<section class="ui-sec" id="faq"><div class="ui-wrap ui-faq"><h2 class="ui-h2">Частые вопросы</h2><div>${dzEach([['Что нужно, чтобы начать?', 'Выписка из реестра и доступ к кабинету налогоплательщика. Остальное запросим сами.'], ['Можно ли перейти посреди года?', 'Да. Мы примем остатки и проверим уже сданные отчёты.'], ['Как передавать документы?', 'Сфотографируйте и отправьте в чат. Оригиналы забираем раз в месяц.'], ['Что будет, если мы уйдём?', 'Отдадим базу, архив документов и список ближайших сроков за один день.']], ([q, a], i) => `<details class="ui-acc"${i ? '' : ' open'}><summary>${q}</summary><p>${a}</p></details>`)}</div></div></section>`,
    css: `.ui-faq { display: grid; grid-template-columns: 1fr 1.7fr; gap: 28px 64px; }
@media (max-width: 800px) { .ui-faq { grid-template-columns: 1fr; } }` },

  /* ===== Формы ===== */
  { id: 'leadform', g: 'Формы и контакты', name: 'Заявка', html: `<section class="ui-sec" id="lead"><div class="ui-wrap ui-split ui-lead-form"><div class="ui-stack"><h2 class="ui-h2">Расскажите о задаче</h2><p class="ui-lead">Ответим в течение часа в рабочее время.</p><ul class="ui-contacts"><li>{{phone}}<a href="tel:+996000000000">+996 (000) 00-00-00</a></li><li>{{mail}}<a href="mailto:hello@example.com">hello@example.com</a></li><li>{{map-pin}}<span>ул. Садовая, 12, второй этаж</span></li></ul></div><form class="ui-card ui-stack"><label class="ui-field">Имя<input class="ui-input" name="name" autocomplete="name" required></label><label class="ui-field">Телефон<input class="ui-input" type="tel" name="phone" autocomplete="tel" placeholder="+996 (000) 00-00-00" required></label><label class="ui-field">Что нужно сделать<textarea class="ui-input" name="message"></textarea></label><button class="ui-btn ui-block" type="submit">Отправить заявку</button><p class="ui-muted ui-small">Телефон нужен только для ответа. Рассылок не будет.</p></form></div></section>`,
    css: `.ui-contacts { display: grid; gap: 14px; margin-top: 10px; padding: 0; list-style: none; font-size: 17px; }
.ui-contacts li { display: flex; align-items: center; gap: 12px; }
.ui-contacts .ui-ic { color: var(--link); }
.ui-lead-form .ui-card { padding: calc(28px * var(--space)); }` },
  { id: 'contacts', g: 'Формы и контакты', name: 'Контакты и карта', html: `<section class="ui-sec" id="contacts"><div class="ui-wrap ui-place"><div class="ui-map" role="img" aria-label="Схема проезда"><svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M-20 120 620 60M-20 300 620 250M140-20 190 420M420-20 470 420" stroke-width="26"/><path d="M-20 210 620 160M290-20 330 420M560-20 590 420" stroke-width="12"/></svg><span>{{!map-pin}}</span></div><div class="ui-stack"><h2 class="ui-h2">Как нас найти</h2><p>Вход со двора, рядом с кофейней. Есть парковка на шесть машин.</p><dl class="ui-hours"><div><dt>Понедельник — пятница</dt><dd>9:00 — 20:00</dd></div><div><dt>Суббота</dt><dd>10:00 — 18:00</dd></div><div><dt>Воскресенье</dt><dd>Выходной</dd></div></dl><div class="ui-row"><a class="ui-btn" href="tel:+996000000000">{{phone}}Позвонить</a><a class="ui-btn ui-alt" href="#">Построить маршрут</a></div></div></div></section>`,
    css: `.ui-place { display: grid; grid-template-columns: 1.4fr 1fr; align-items: center; gap: clamp(28px, 4vw, 56px); }
.ui-map { position: relative; min-height: 380px; border-radius: calc(var(--radius) * 1.4); background: var(--tint); overflow: hidden; }
.ui-map svg:not(.ui-ic) { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; stroke: var(--surface); }
.ui-map span { position: absolute; inset: 0; display: grid; place-items: center; color: var(--link); }
.ui-map .ui-ic { width: 52px; height: 52px; stroke: var(--surface); stroke-width: 1; }
.ui-hours > div { display: flex; justify-content: space-between; gap: 16px; padding: 10px 0; border-bottom: 1px solid var(--border); }
.ui-hours dd { font-weight: 600; font-variant-numeric: tabular-nums; }
@media (max-width: 800px) { .ui-place { grid-template-columns: 1fr; } .ui-map { min-height: 260px; } }` },
  { id: 'login', g: 'Формы и контакты', name: 'Вход', w: 520, html: `<form class="ui-card ui-stack ui-login"><div class="ui-stack ui-tight"><h1 class="ui-h2">С возвращением</h1><p class="ui-muted">Войдите, чтобы увидеть свои заявки.</p></div><label class="ui-field">Электронная почта<input class="ui-input" type="email" name="email" autocomplete="username" placeholder="name@example.com"></label><label class="ui-field">Пароль<input class="ui-input" type="password" name="password" autocomplete="current-password"></label><div class="ui-row ui-spread"><label class="ui-check"><input type="checkbox" name="remember" checked><span>Запомнить меня</span></label><a class="ui-link" href="#">Забыли пароль?</a></div><button class="ui-btn ui-block" type="submit">Войти</button><p class="ui-muted">Нет учётной записи? <a class="ui-link" href="#">Зарегистрироваться</a></p></form>`, css: '.ui-login { width: min(440px, 100%); margin-inline: auto; padding: calc(32px * var(--space)); gap: 20px; }' },
  { id: 'survey', g: 'Формы и контакты', name: 'Опрос', w: 760, html: `<form class="ui-stack ui-loose ui-survey"><div class="ui-stack ui-tight"><p class="ui-muted">Вопрос 2 из 5</p><div class="ui-progress" style="--value: 40%"><i></i></div></div><fieldset><legend class="ui-h2">Как часто вы покупаете кофе с собой?</legend><div class="ui-options">${dzEach([['Каждый день', 'Утро без него не начинается'], ['Несколько раз в неделю', 'Когда есть повод выйти'], ['Раз в неделю или реже', 'Обычно в выходные'], ['Почти никогда', 'Варю дома']], ([a, b], i) => `<label><input type="radio" name="answer"${i === 1 ? ' checked' : ''}><span><b>${a}</b><br>${b}</span></label>`)}</div></fieldset><div class="ui-row ui-spread"><button class="ui-btn ui-alt" type="button">Назад</button><button class="ui-btn" type="submit">Дальше</button></div></form>`,
    css: `.ui-survey fieldset { min-width: 0; padding: 0; border: 0; }
.ui-survey legend { margin-bottom: 22px; padding: 0; }
.ui-options { display: grid; gap: 12px; }
.ui-options label { display: flex; align-items: center; gap: 16px; padding: 16px 20px; border: 1.5px solid var(--border); border-radius: var(--radius); background: var(--surface); color: var(--muted); cursor: pointer; }
.ui-options b { color: var(--text); font-size: 17px; }
.ui-options input { width: 22px; height: 22px; margin: 0; flex: none; accent-color: var(--accent); }
.ui-options label:hover { border-color: color-mix(in srgb, var(--accent) 50%, var(--border)); }
.ui-options label:has(:checked) { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 7%, var(--surface)); }` },
  { id: 'settings', g: 'Формы и контакты', name: 'Настройки', w: 760, html: `<section class="ui-card ui-flush ui-settings"><div class="ui-card-head"><h2 class="ui-h3">Уведомления</h2></div>${dzEach([['Сроки отчётов', 'За семь дней и накануне', 1], ['Новые сообщения', 'Сразу, со звуком', 1], ['Итоги недели', 'По понедельникам на почту', 0]], ([a, b, c]) => `<label class="ui-switch"><span><b>${a}</b><br><span class="ui-muted ui-small">${b}</span></span><input type="checkbox" role="switch"${c ? ' checked' : ''}></label>`)}<div class="ui-settings-foot"><button class="ui-btn ui-sm" type="button">Сохранить изменения</button></div></section>`,
    css: `.ui-settings > .ui-switch { padding: 15px 20px; border-bottom: 1px solid var(--border); }
.ui-settings-foot { padding: 16px 20px; }` },
  { id: 'subscribe', g: 'Формы и контакты', name: 'Подписка', html: `<section class="ui-sec ui-tint"><div class="ui-wrap ui-narrow ui-stack ui-center"><h2 class="ui-h2">Одно письмо в месяц</h2><p class="ui-lead">Изменения в законах простыми словами. Отписаться можно одним щелчком.</p><form class="ui-subscribe"><input class="ui-input" type="email" name="email" placeholder="name@example.com" aria-label="Электронная почта" required><button class="ui-btn" type="submit">Подписаться</button></form></div></section>`,
    css: `.ui-center.ui-stack { align-items: center; }
.ui-subscribe { display: flex; flex-wrap: wrap; gap: 10px; width: 100%; max-width: 480px; margin-top: 8px; }
.ui-subscribe .ui-input { flex: 1 1 220px; }
.ui-subscribe .ui-btn { flex: 1 0 auto; }` },

  /* ===== Подвал ===== */
  { id: 'footer', g: 'Подвал', name: 'Подвал с колонками', html: `<footer class="ui-footer"><div class="ui-wrap"><div class="ui-footer-cols"><div class="ui-stack">${dzLogo('Орион')}<p>Бухгалтерия для небольших компаний. Работаем по всей стране.</p></div><nav><b>Услуги</b><a href="#">Ведение учёта</a><a href="#">Зарплата</a><a href="#">Восстановление</a></nav><nav><b>Компания</b><a href="#">О нас</a><a href="#">Вакансии</a><a href="#">Контакты</a></nav><nav><b>Связь</b><a href="tel:+996000000000">+996 (000) 00-00-00</a><a href="mailto:hello@example.com">hello@example.com</a></nav></div><div class="ui-footer-end"><span>© 2026 Орион</span><a href="#">Политика обработки данных</a></div></div></footer>`,
    css: `${DZ_CSS_LOGO}
.ui-footer { padding: 56px 0 28px; border-top: 1px solid var(--border); background: var(--surface); color: var(--muted); }
.ui-footer .ui-logo, .ui-footer nav b { color: var(--text); }
.ui-footer-cols { display: grid; grid-template-columns: 1.6fr repeat(3, 1fr); gap: 36px; }
.ui-footer nav { display: grid; align-content: start; gap: 10px; }
.ui-footer a:hover { color: var(--link); }
.ui-footer-end { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; margin-top: 44px; padding-top: 20px; border-top: 1px solid var(--border); font-size: 14px; }
@media (max-width: 800px) { .ui-footer-cols { grid-template-columns: 1fr 1fr; } .ui-footer-cols > :first-child { grid-column: 1 / -1; } }` },
  { id: 'footer1', g: 'Подвал', name: 'Подвал в одну строку', html: `<footer class="ui-footer1"><div class="ui-wrap ui-row ui-spread"><span>© 2026 Студия «Орион»</span><nav class="ui-row"><a href="#">Портфолио</a><a href="#">Цены</a><a href="mailto:hello@example.com">Написать</a></nav></div></footer>`,
    css: `.ui-footer1 { padding: 26px 0; border-top: 1px solid var(--border); color: var(--muted); }
.ui-footer1 nav { gap: 22px; }
.ui-footer1 a:hover { color: var(--link); }` },

  /* ===== Показатели и графики ===== */
  { id: 'kpi', g: 'Показатели и графики', name: 'Показатели', html: `<div class="ui-kpis">${dzEach([['Выручка за месяц', '1 284 500', 'сом', '+12 %', 'ok'], ['Новые заявки', '86', '', '+9 к прошлому месяцу', 'ok'], ['Средний чек', '14 936', 'сом', '−3 %', 'danger'], ['Просрочено', '4', 'отчёта', 'Нужно внимание', 'warn']], ([t, v, u, d, c]) => `<article class="ui-card ui-kpi"><h3>${t}</h3><p><b>${v}</b>${u ? ' ' + u : ''}</p><span class="ui-kpi-delta ui-${c}">${d}</span></article>`)}</div>`,
    css: `.ui-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 16px; }
.ui-kpi { display: grid; gap: 6px; padding: calc(18px * var(--space)) calc(20px * var(--space)); }
.ui-kpi h3 { color: var(--muted); font-size: 14.5px; font-weight: 500; letter-spacing: 0; }
.ui-kpi p { color: var(--muted); white-space: nowrap; }
.ui-kpi b { color: var(--text); font-size: 28px; font-weight: 700; letter-spacing: -.025em; }
.ui-kpi-delta { font-size: 14px; font-weight: 600; }
.ui-kpi-delta.ui-ok { color: var(--ok); }
.ui-kpi-delta.ui-warn { color: var(--warn); }
.ui-kpi-delta.ui-danger { color: var(--danger); }
@media (max-width: 520px) { .ui-kpis { grid-template-columns: 1fr 1fr; gap: 10px; } .ui-kpi { padding: 14px; } .ui-kpi b { font-size: 21px; } .ui-kpi p { white-space: normal; font-size: 14px; } }` },
  { id: 'linechart', g: 'Показатели и графики', name: 'График по месяцам', w: 800, html: (() => {
    const v = [620, 710, 680, 840, 905, 870, 1010, 1120, 1080, 1190, 1240, 1284], m = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'], X = i => 50 + i * 60, Y = a => 230 - (a - 400) / 1000 * 200, line = dzLine(v, 660, 200, 400, 1400);
    return `<figure class="ui-card ui-chart"><figcaption class="ui-row ui-spread"><b>Выручка за 2026 год</b><span class="ui-muted ui-small">тысяч сом</span></figcaption><svg viewBox="0 0 740 264" role="img" aria-label="Выручка выросла с 620 до 1284 тысяч сом">${dzEach([400, 900, 1400], y => `<path class="ui-grid-line" d="M50 ${Y(y)}H710"/><text x="40" y="${Y(y) + 4}" text-anchor="end">${y}</text>`)}<g transform="translate(50 30)"><path class="ui-area" d="${line}L660 200L0 200Z"/><path class="ui-line" d="${line}"/></g>${dzEach(m, (t, i) => i % 2 ? '' : `<text x="${X(i)}" y="256" text-anchor="middle">${t}</text>`)}${dzEach(v, (a, i) => `<circle cx="${X(i)}" cy="${Y(a).toFixed(1)}" r="${i === 11 ? 5 : 4}"${i === 11 ? ' class="ui-last"' : ''}><title>${m[i]}: ${a}</title></circle>`)}<text class="ui-value" x="710" y="${(Y(1284) - 14).toFixed(0)}" text-anchor="end">1 284</text></svg></figure>`;
  })(), css: `.ui-chart { display: grid; gap: 14px; }
.ui-chart > svg { width: 100%; height: auto; overflow: visible; }
.ui-chart text { fill: var(--muted); font: 13px var(--font); font-variant-numeric: tabular-nums; }
.ui-chart .ui-value { fill: var(--text); font-size: 15px; font-weight: 700; }
.ui-grid-line { stroke: var(--border); stroke-width: 1; }
.ui-line { fill: none; stroke: var(--accent); stroke-width: 2.5; stroke-linecap: round; }
.ui-area { fill: var(--accent); opacity: .1; }
.ui-chart circle { fill: var(--accent); stroke: var(--surface); stroke-width: 2; opacity: 0; }
.ui-chart circle:hover, .ui-chart circle.ui-last { opacity: 1; }
@media (max-width: 520px) { .ui-chart text { font-size: 20px; } .ui-chart .ui-value { font-size: 22px; } }` },
  { id: 'barchart', g: 'Показатели и графики', name: 'Столбцы', w: 560, html: `<figure class="ui-card ui-bars-card"><figcaption class="ui-row ui-spread"><b>Заявки по дням</b><span class="ui-muted ui-small">за неделю, всего 86</span></figcaption><div class="ui-bars">${dzEach([['Пн', 14], ['Вт', 18], ['Ср', 11], ['Чт', 16], ['Пт', 21], ['Сб', 6]], ([d, n]) => `<div title="${d}: ${n}"><i style="height: ${Math.round(n / 21 * 100)}%"><b>${n}</b></i><span>${d}</span></div>`)}</div></figure>`,
    css: `.ui-bars-card { display: grid; gap: 18px; }
.ui-bars { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 12px; height: 220px; padding-top: 24px; }
.ui-bars > div { display: grid; grid-template-rows: 1fr auto; gap: 8px; justify-items: center; min-height: 0; color: var(--muted); font-size: 14px; }
.ui-bars i { position: relative; align-self: end; width: min(36px, 72%); border-radius: 4px 4px 0 0; background: var(--accent); font-style: normal; }
.ui-bars b { position: absolute; bottom: calc(100% + 4px); left: 50%; transform: translateX(-50%); color: var(--text); }
.ui-bars > div:hover i { background: color-mix(in srgb, var(--accent) 80%, var(--text)); }` },
  { id: 'hbars', g: 'Показатели и графики', name: 'Доли по статьям', w: 560, html: `<section class="ui-card ui-stack ui-hbars"><h2 class="ui-h3">Расходы за март</h2>${dzEach([['Продукты', '18 400', 100], ['Дом и связь', '11 200', 61], ['Транспорт', '7 950', 43], ['Кафе', '5 300', 29], ['Здоровье', '2 100', 12]], ([n, v, p]) => `<div><div class="ui-row ui-spread"><span>${n}</span><b class="ui-num">${v}</b></div><div class="ui-progress" style="--value: ${p}%"><i></i></div></div>`)}</section>`, css: '.ui-hbars .ui-progress { margin-top: 7px; background: var(--tint); }' },
  { id: 'donut', g: 'Показатели и графики', name: 'Круг выполнения', w: 480, html: `<section class="ui-card ui-donut"><svg viewBox="0 0 120 120" role="img" aria-label="Сдано 68 процентов отчётов"><circle cx="60" cy="60" r="50"/><circle class="ui-donut-val" cx="60" cy="60" r="50" pathLength="100" stroke-dasharray="68 100" transform="rotate(-90 60 60)"/><text x="60" y="67" text-anchor="middle">68 %</text></svg><div class="ui-stack ui-tight"><h2 class="ui-h3">Отчёты за квартал</h2><p class="ui-muted">Сдано 34 из 50. До конца срока осталось девять дней.</p><a class="ui-link" href="#">Показать оставшиеся</a></div></section>`,
    css: `.ui-donut { display: flex; align-items: center; gap: 24px; }
.ui-donut svg { width: 120px; flex: none; }
.ui-donut circle { fill: none; stroke: var(--tint); stroke-width: 11; }
.ui-donut .ui-donut-val { stroke: var(--accent); stroke-linecap: round; }
.ui-donut text { fill: var(--text); font: 700 22px var(--font); }` },

  /* ===== Таблицы и списки ===== */
  { id: 'datatable', g: 'Таблицы и списки', name: 'Таблица с фильтрами', html: `<section class="ui-card ui-flush ui-data"><div class="ui-data-bar"><label class="ui-search">{{search}}<input type="search" placeholder="Найти клиента" aria-label="Найти клиента"></label><div class="ui-chips"><button type="button" class="ui-on">Все</button><button type="button">Сдан</button><button type="button">В работе</button><button type="button">Просрочен</button></div><button class="ui-btn ui-alt ui-sm" type="button">{{download}}Выгрузить</button></div><div class="ui-scroll"><table class="ui-table"><thead><tr><th>Клиент</th><th>Отчёт</th><th>Срок</th><th class="ui-right">Сумма, сом</th><th>Состояние</th></tr></thead><tbody>${dzEach([['Кофейня «Зерно»', 'Налог с продаж', '15 марта', '12 480', 'ok', 'Сдан'], ['ОсОО «Вектор»', 'Подоходный налог', '15 марта', '48 200', 'warn', 'В работе'], ['ИП Раимов', 'Единый налог', '10 марта', '6 150', 'danger', 'Просрочен'], ['Студия «Линия»', 'Соцфонд', '20 марта', '9 730', 'warn', 'В работе'], ['Автосервис «Мотор»', 'Налог с продаж', '15 марта', '21 900', 'ok', 'Сдан']], ([a, b, c, d, k, s]) => `<tr><td><b>${a}</b></td><td>${b}</td><td>${c}</td><td class="ui-right">${d}</td><td><span class="ui-badge ui-${k}">${s}</span></td></tr>`)}</tbody></table></div><script>
(function () {
  const box = document.currentScript.closest('.ui-data');
  const input = box.querySelector('input'), chips = [...box.querySelectorAll('.ui-chips button')];
  function apply() {
    const text = input.value.trim().toLowerCase(), on = box.querySelector('.ui-chips .ui-on').textContent;
    for (const row of box.querySelectorAll('tbody tr'))
      row.hidden = !row.textContent.toLowerCase().includes(text) || (on !== 'Все' && !row.querySelector('.ui-badge').textContent.includes(on));
  }
  input.addEventListener('input', apply);
  for (const chip of chips) chip.addEventListener('click', () => { chips.forEach(c => c.classList.toggle('ui-on', c === chip)); apply(); });
})();
</script></section>`,
    css: `.ui-search { display: flex; align-items: center; gap: 10px; flex: 1 1 220px; max-width: 360px; padding: 0 14px; border: 1px solid var(--border); border-radius: calc(var(--radius) * .7); background: var(--bg); color: var(--muted); }
.ui-search input { width: 100%; min-width: 0; height: 40px; border: 0; outline: 0; background: none; color: var(--text); font-size: 16px; }
.ui-search:focus-within { border-color: var(--accent); }
.ui-data-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 14px 16px; }
.ui-data-bar > .ui-btn { margin-left: auto; min-height: 40px; }
.ui-data td b { font-weight: 600; }
.ui-data td { white-space: nowrap; }
.ui-chips { display: flex; gap: 6px; overflow-x: auto; }
.ui-chips button { min-height: 40px; padding: 0 14px; border: 1px solid var(--border); border-radius: 99px; background: transparent; color: var(--muted); font-size: 14px; font-weight: 550; white-space: nowrap; cursor: pointer; }
.ui-chips button.ui-on { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--surface)); color: var(--link); }` },
  { id: 'kanban', g: 'Таблицы и списки', name: 'Доска заявок', html: `<section class="ui-board">${dzEach([['Новые', 3, [['Ремонт кухни, 14 м²', 'Елена П.', '180 000', 'Сегодня', 'accent'], ['Замер окон', 'Тимур А.', '12 000', 'Завтра', ''], ['Доставка дивана', 'Дина К.', '4 500', '18 марта', '']]], ['Договор', 2, [['Шкаф-купе в прихожую', 'Илья С.', '64 000', 'Ждёт подпись', 'warn'], ['Лестница на второй этаж', 'Нурлан Р.', '210 000', '20 марта', '']]], ['В работе', 2, [['Стол из ясеня', 'Анна Л.', '48 000', 'Сдача в пятницу', ''], ['Двери, 4 штуки', 'Санжар Ж.', '92 000', 'Опаздывает', 'danger']]], ['Оплачено', 1, [['Полки в кабинет', 'Марат О.', '26 000', 'Закрыта', 'ok']]]], ([t, n, c]) => `<div class="ui-col"><h3>${t}<span>${n}</span></h3>${dzEach(c, ([a, b, s, d, k]) => `<article class="ui-task" draggable="true"><b>${a}</b><p>${b}, ${s} сом</p><span class="ui-badge${k ? ' ui-' + k : ''}">${d}</span></article>`)}</div>`)}<script>
(function () {
  const board = document.currentScript.parentElement;
  let card = null;
  board.addEventListener('dragstart', e => { card = e.target.closest('.ui-task'); });
  board.addEventListener('dragover', e => { if (card && e.target.closest('.ui-col')) e.preventDefault(); });
  board.addEventListener('drop', e => {
    const col = e.target.closest('.ui-col');
    if (!col || !card) return;
    const next = e.target.closest('.ui-task');
    if (next && next !== card) next.before(card); else if (!next) col.append(card);
    for (const c of board.querySelectorAll('.ui-col')) c.querySelector('h3 span').textContent = c.querySelectorAll('.ui-task').length;
    card = null;
  });
})();
</script></section>`,
    css: `.ui-board { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(264px, 1fr); gap: 16px; overflow-x: auto; padding-bottom: 8px; scroll-snap-type: x proximity; }
.ui-col { display: grid; align-content: start; gap: 10px; padding: 14px; border-radius: calc(var(--radius) * 1.2); background: var(--tint); scroll-snap-align: start; }
.ui-col h3 { display: flex; justify-content: space-between; padding: 2px 4px 4px; font-size: 15.5px; font-weight: 650; }
.ui-col h3 span { color: var(--muted); font-weight: 500; }
.ui-task { display: grid; justify-items: start; gap: 8px; padding: 14px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); box-shadow: 0 1px 2px rgb(0 0 0 / .05); cursor: grab; }
.ui-task b { font-weight: 600; }
.ui-task p { color: var(--muted); font-size: 14px; }
.ui-task:hover { border-color: color-mix(in srgb, var(--accent) 45%, var(--border)); }` },
  { id: 'ops', g: 'Таблицы и списки', name: 'Список операций', w: 480, html: `<section class="ui-card ui-flush ui-ops">${dzEach([['Сегодня', [['cart', 'Продукты', 'Карта', '−1 840', ''], ['coffee', 'Кафе', 'Наличные', '−320', '']]], ['Вчера', [['briefcase', 'Зарплата', 'Карта', '+68 000', 'ui-plus'], ['car', 'Бензин', 'Карта', '−2 100', ''], ['home', 'Интернет', 'Карта', '−990', '']]]], ([d, r]) => `<h3>${d}</h3><ul class="ui-list">${dzEach(r, ([i, n, w, s, c]) => `<li class="ui-item"><span class="ui-tile">{{${i}}}</span><div class="ui-grow"><b>${n}</b><span>${w}</span></div><b class="ui-sum${c ? ' ' + c : ''}">${s}</b></li>`)}</ul>`)}</section>`,
    css: `.ui-ops h3 { padding: 16px 20px 4px; color: var(--muted); font-size: 14px; font-weight: 600; letter-spacing: 0; }
.ui-sum { font-variant-numeric: tabular-nums; white-space: nowrap; }
.ui-sum.ui-plus { color: var(--ok); }` },
  { id: 'deadlines', g: 'Таблицы и списки', name: 'Сроки', w: 560, html: `<section class="ui-card ui-flush"><div class="ui-card-head"><h2 class="ui-h3">Ближайшие сроки</h2><a class="ui-link" href="#">Все 18</a></div><ul class="ui-list ui-dates">${dzEach([['10', 'мар', 'Единый налог', 'ИП Раимов', 'danger', 'Просрочен'], ['15', 'мар', 'Подоходный налог', 'ОсОО «Вектор»', 'warn', 'Через 2 дня'], ['20', 'мар', 'Отчёт в соцфонд', 'Студия «Линия»', '', 'Через неделю']], ([a, m, t, c, k, s]) => `<li class="ui-item"><time><b>${a}</b>${m}</time><div class="ui-grow"><b>${t}</b><span>${c}</span></div><span class="ui-badge${k ? ' ui-' + k : ''}">${s}</span></li>`)}</ul></section>`,
    css: `.ui-dates time { display: grid; width: 48px; flex: none; justify-items: center; padding: 6px 0; border-radius: calc(var(--radius) * .7); background: var(--tint); color: var(--muted); font-size: 13px; line-height: 1.2; }
.ui-dates time b { color: var(--text); font-size: 19px; }` },
  { id: 'timeline', g: 'Таблицы и списки', name: 'Хронология', w: 720, html: `<ol class="ui-timeline">${dzEach([['14:20', 'Оплата получена', '42 000 сом, перевод на расчётный счёт'], ['11:05', 'Договор подписан', 'Клиент подписал в приложении'], ['Вчера', 'Отправлено предложение', 'Три варианта, срок — десять дней'], ['12 марта', 'Первый звонок', 'Нужен шкаф в прихожую, ширина 2,4 метра']], ([d, t, s]) => `<li><time>${d}</time><div><b>${t}</b><p>${s}</p></div></li>`)}</ol>`,
    css: `.ui-timeline { padding: 0; list-style: none; }
.ui-timeline li { position: relative; display: grid; grid-template-columns: 88px 1fr; gap: 34px; padding-bottom: 26px; }
.ui-timeline li::before { content: ""; position: absolute; top: 6px; left: 100px; width: 11px; height: 11px; border: 2px solid var(--accent); border-radius: 50%; background: var(--surface); }
.ui-timeline li:first-child::before { background: var(--accent); }
.ui-timeline li:not(:last-child)::after { content: ""; position: absolute; top: 21px; bottom: -3px; left: 106px; width: 1.5px; background: var(--border); }
.ui-timeline time { color: var(--muted); font-size: 14px; text-align: right; line-height: 24px; }
.ui-timeline p { color: var(--muted); }` },
  { id: 'inbox', g: 'Таблицы и списки', name: 'Уведомления', w: 520, html: `<section class="ui-card ui-flush"><div class="ui-card-head"><h2 class="ui-h3">Уведомления</h2><button class="ui-btn ui-plain ui-sm" type="button">Прочитать все</button></div><ul class="ui-list ui-inbox">${dzEach([['message', 'Елена Павлова написала в чат', '«Можно перенести замер на субботу?»', '5 мин', 1], ['card', 'Поступила оплата 42 000 сом', 'Заявка 1048, шкаф-купе', '1 ч', 1], ['calendar', 'Завтра срок по двум отчётам', 'ОсОО «Вектор» и ИП Раимов', 'Вчера', 0]], ([i, a, b, t, n]) => `<li class="ui-item${n ? ' ui-new' : ''}"><span class="ui-tile">{{${i}}}</span><div class="ui-grow"><b>${a}</b><span>${b}</span></div><time>${t}</time></li>`)}</ul></section>`,
    css: `.ui-inbox time { align-self: start; color: var(--muted); font-size: 13px; white-space: nowrap; }
.ui-inbox .ui-new { background: color-mix(in srgb, var(--accent) 6%, var(--surface)); }` },

  /* ===== Клиенты и запись ===== */
  { id: 'client', g: 'Клиенты и запись', name: 'Карточка клиента', w: 900, html: `<section class="ui-card ui-client"><div class="ui-client-top"><span class="ui-avatar ui-lg">ЕП</span><div class="ui-grow"><h2 class="ui-h3">Елена Павлова</h2><p class="ui-muted">Студия танцев «Линия», директор</p><div class="ui-row"><span class="ui-badge ui-ok">Действующий</span><span class="ui-badge">Тариф «Рост»</span></div></div><div class="ui-row"><a class="ui-btn ui-alt ui-square" href="tel:+996000000000" aria-label="Позвонить">{{phone}}</a><a class="ui-btn ui-alt ui-square" href="#" aria-label="Написать">{{message}}</a><button class="ui-btn ui-sm" type="button">Новая заявка</button></div></div><dl class="ui-props">${dzEach([['Телефон', '+996 (000) 00-00-00'], ['Почта', 'elena@example.com'], ['Менеджер', 'Анна Лебедева'], ['Оплачено всего', '318 400 сом'], ['Последняя заявка', '12 марта 2026'], ['Источник', 'По рекомендации']], ([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`)}</dl></section>`,
    css: `.ui-client { display: grid; gap: 22px; }
.ui-client-top { display: flex; flex-wrap: wrap; align-items: center; gap: 18px; }
.ui-client-top .ui-grow { flex-basis: 220px; }
.ui-client-top .ui-row { gap: 8px; }
.ui-client-top .ui-grow .ui-row { margin-top: 8px; }
.ui-client-top .ui-btn { min-height: 40px; }
.ui-props { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 16px 24px; padding-top: 20px; border-top: 1px solid var(--border); }
.ui-props dt { color: var(--muted); font-size: 14px; }
.ui-props dd { font-weight: 550; overflow-wrap: anywhere; }` },
  { id: 'calendar', g: 'Клиенты и запись', name: 'Календарь', w: 640, html: `<section class="ui-card ui-cal"><div class="ui-row ui-spread"><h2 class="ui-h3">Март 2026</h2><div class="ui-row"><button class="ui-btn ui-alt ui-square" type="button" aria-label="Предыдущий месяц">{{arrow-left}}</button><button class="ui-btn ui-alt ui-square" type="button" aria-label="Следующий месяц">{{arrow-right}}</button></div></div><div class="ui-cal-grid">${dzEach(['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'], d => `<b>${d}</b>`)}${Array.from({ length: 6 }, () => '<i></i>').join('')}${Array.from({ length: 31 }, (_, i) => { const d = i + 1, n = { 3: 2, 5: 1, 10: 3, 12: 2, 17: 1, 19: 4, 24: 2, 26: 1 }[d]; return `<button type="button"${d === 12 ? ' class="ui-on"' : ''}>${d}${n ? `<small>${n} ${n === 1 ? 'запись' : 'записи'}</small>` : ''}</button>`; }).join('')}</div></section>`,
    css: `.ui-cal { display: grid; gap: 16px; }
.ui-cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; }
.ui-cal-grid > b { padding: 4px 0; color: var(--muted); font-size: 13.5px; font-weight: 550; text-align: center; }
.ui-cal-grid button { display: grid; align-content: start; justify-items: start; gap: 2px; min-width: 0; min-height: 62px; padding: 7px 9px; border: 1px solid transparent; border-radius: calc(var(--radius) * .6); background: color-mix(in srgb, var(--tint) 45%, var(--surface)); font-weight: 600; cursor: pointer; overflow: hidden; }
.ui-cal-grid button:hover { border-color: var(--accent); }
.ui-cal-grid small { color: var(--link); font-size: 12.5px; font-weight: 550; white-space: nowrap; }
.ui-cal-grid .ui-on { background: var(--accent); color: var(--on-accent); }
.ui-cal-grid .ui-on small { color: inherit; }
@media (max-width: 560px) { .ui-cal-grid button { min-height: 44px; justify-items: center; padding: 7px 2px; } .ui-cal-grid small { width: 6px; height: 6px; border-radius: 50%; background: currentColor; font-size: 0; } }` },
  { id: 'slots', g: 'Клиенты и запись', name: 'Выбор времени', w: 560, html: `<form class="ui-card ui-stack ui-slots"><h2 class="ui-h3">Когда вам удобно?</h2><div class="ui-days">${dzEach([['Чт', '12'], ['Пт', '13'], ['Сб', '14'], ['Вс', '15'], ['Пн', '16'], ['Вт', '17']], ([a, b], i) => `<label><input type="radio" name="day"${i ? '' : ' checked'}><span>${a}<b>${b}</b></span></label>`)}</div><div class="ui-times">${dzEach(['10:00', '11:30', '12:00', '14:00', '15:30', '16:00', '17:30', '19:00'], (t, i) => `<label><input type="radio" name="time"${i === 3 ? ' checked' : ''}${i === 1 || i === 5 ? ' disabled' : ''}><span>${t}</span></label>`)}</div><button class="ui-btn ui-block" type="submit">Записаться</button></form>`,
    css: `.ui-slots input { position: absolute; opacity: 0; }
.ui-slots label { position: relative; cursor: pointer; }
.ui-slots label span { display: grid; place-items: center; min-height: 46px; padding: 6px 10px; border: 1.5px solid var(--border); border-radius: calc(var(--radius) * .7); font-weight: 600; font-variant-numeric: tabular-nums; }
.ui-slots input:checked + span { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
.ui-slots input:disabled + span { color: var(--muted); text-decoration: line-through; opacity: .55; cursor: default; }
.ui-slots input:focus-visible + span { outline: 2px solid var(--accent); outline-offset: 2px; }
.ui-days { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(58px, 1fr); gap: 8px; overflow-x: auto; }
.ui-days span { font-size: 13.5px; font-weight: 500; }
.ui-days b { font-size: 19px; }
.ui-times { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 8px; }` },
  { id: 'masters', g: 'Клиенты и запись', name: 'Мастера', html: `<section class="ui-sec"><div class="ui-wrap"><div class="ui-head"><h2 class="ui-h2">Выберите мастера</h2></div><div class="ui-grid">${dzEach([['ДК', 'Дина Ким', 'Стрижки и окрашивание', '4,9', '14:00'], ['АЛ', 'Анна Лебедева', 'Маникюр и педикюр', '5,0', '16:30'], ['АИ', 'Асель Исаева', 'Брови и ресницы', '4,8', 'завтра в 10:00']], ([i, n, s, r, t]) => `<article class="ui-card ui-master"><span class="ui-avatar ui-lg">${i}</span><div><h3 class="ui-h3">${n}</h3><p class="ui-muted">${s}</p><p class="ui-rate">{{!star}}<b>${r}</b></p></div><a class="ui-btn ui-alt ui-block" href="#">Ближайшее: ${t}</a></article>`)}</div></div></section>`,
    css: `.ui-master { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 18px; }
.ui-master .ui-btn { grid-column: 1 / -1; }
.ui-rate { display: flex; align-items: center; gap: 5px; margin-top: 4px; }
.ui-rate .ui-ic { width: 16px; height: 16px; color: var(--link); }` },
  { id: 'profile', g: 'Клиенты и запись', name: 'Профиль', w: 460, html: `<section class="ui-card ui-flush ui-profile"><div class="ui-profile-top"></div><div class="ui-stack ui-center"><span class="ui-avatar ui-lg">МО</span><div><h2 class="ui-h3">Марат Осмонов</h2><p class="ui-muted">С нами с 2021 года</p></div></div><ul class="ui-list"><li class="ui-item">{{user}}<span class="ui-grow">Личные данные</span>{{chevron-right}}</li><li class="ui-item">{{card}}<span class="ui-grow">Карты и счета</span>{{chevron-right}}</li><li class="ui-item">{{bell}}<span class="ui-grow">Уведомления</span>{{chevron-right}}</li><li class="ui-item">{{lock}}<span class="ui-grow">Безопасность</span>{{chevron-right}}</li></ul></section>`,
    css: `.ui-profile-top { height: 96px; background: linear-gradient(120deg, var(--accent), color-mix(in srgb, var(--accent) 45%, var(--tint))); }
.ui-profile > .ui-stack { align-items: center; margin-top: -38px; padding-bottom: 18px; }
.ui-profile .ui-avatar { border: 4px solid var(--surface); width: 80px; height: 80px; }
.ui-profile .ui-item { border-top: 1px solid var(--border); font-weight: 550; }
.ui-profile .ui-item > .ui-ic { color: var(--muted); }` },
  { id: 'chat', g: 'Клиенты и запись', name: 'Переписка', w: 520, html: `<section class="ui-card ui-flush ui-chat"><div class="ui-card-head"><div class="ui-row"><span class="ui-avatar">ЕП</span><div><b>Елена Павлова</b><br><span class="ui-muted ui-small">в сети</span></div></div></div><div class="ui-chat-body"><p>Добрый день! Можно перенести замер на субботу?</p><p class="ui-mine">Да, есть время в 11:00 и в 15:30. Как удобнее?</p><p>В 11:00, спасибо!</p></div><form class="ui-chat-form"><input class="ui-input" placeholder="Напишите сообщение" aria-label="Сообщение"><button class="ui-btn ui-square" type="submit" aria-label="Отправить">{{send}}</button></form></section>`,
    css: `.ui-chat-body { display: grid; gap: 10px; padding: 20px; background: color-mix(in srgb, var(--tint) 50%, var(--surface)); }
.ui-chat-body p { justify-self: start; max-width: 80%; padding: 10px 14px; border-radius: 16px 16px 16px 4px; background: var(--surface); }
.ui-chat-body .ui-mine { justify-self: end; border-radius: 16px 16px 4px 16px; background: var(--accent); color: var(--on-accent); }
.ui-chat-form { display: flex; gap: 8px; padding: 12px; border-top: 1px solid var(--border); }
.ui-chat-form .ui-btn { width: 46px; min-height: 46px; }` },

  /* ===== Магазин ===== */
  { id: 'products', g: 'Магазин и документы', name: 'Товары', html: `<section class="ui-sec"><div class="ui-wrap"><div class="ui-row ui-spread ui-head-row"><h2 class="ui-h2">Новинки недели</h2><a class="ui-link" href="#">Весь каталог</a></div><div class="ui-products">${dzEach([['Чашка «Туман»', '890', 'Керамика, 300 мл', 'coffee', ''], ['Плед из шерсти', '4 600', '130 × 180 см', 'home', 'Осталось 3'], ['Настольная лампа', '3 250', 'Латунь и лён', 'zap', ''], ['Ваза «Берег»', '1 980', 'Стекло ручной работы', 'leaf', 'Скидка 20 %']], ([n, p, d, i, b]) => `<article class="ui-product"><div class="ui-photo">{{${i}}}${b ? `<span class="ui-badge">${b}</span>` : ''}</div><h3 class="ui-h4">${n}</h3><p class="ui-muted ui-small">${d}</p><div class="ui-row ui-spread"><b>${p} сом</b><button class="ui-btn ui-alt ui-square" type="button" aria-label="В корзину">{{cart}}</button></div></article>`)}</div></div></section>`,
    css: `.ui-head-row { margin-bottom: 26px; }
.ui-products { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(46%, 240px), 1fr)); gap: 28px 20px; }
.ui-product { display: grid; align-content: start; gap: 4px; }
.ui-product .ui-photo { aspect-ratio: 1; min-height: 0; margin-bottom: 10px; transition: filter .2s; }
.ui-product:nth-child(even) .ui-photo { background: linear-gradient(210deg, color-mix(in srgb, var(--accent) 34%, var(--tint)), var(--tint)); }
.ui-product .ui-photo > .ui-ic { width: 64px; height: 64px; stroke-width: 1.1; }
.ui-product .ui-badge { position: absolute; top: 12px; left: 12px; background: var(--surface); }
.ui-product .ui-row { margin-top: 6px; }
.ui-product b { font-size: 18px; }` },
  { id: 'product', g: 'Магазин и документы', name: 'Страница товара', html: `<section class="ui-sec"><div class="ui-wrap ui-split"><div class="ui-photo ui-big-photo">{{coffee}}</div><div class="ui-stack"><h1 class="ui-h2">Чашка «Туман»</h1><p class="ui-price-now">890 сом</p><p>Каждую чашку обжигаем отдельно, поэтому рисунок глазури не повторяется. Держит тепло двадцать минут.</p><div class="ui-swatches">${dzEach(['#8fa3ad', '#c9b79c', '#5b6b5f'], (c, i) => `<label><input type="radio" name="color"${i ? '' : ' checked'}><span style="background: ${c}"></span></label>`)}</div><div class="ui-row"><button class="ui-btn" type="button">{{cart}}В корзину</button><button class="ui-btn ui-alt ui-square" type="button" aria-label="В избранное">{{heart}}</button></div><ul class="ui-ticks"><li>{{truck}}<span>Доставим завтра, по городу бесплатно</span></li><li>{{refresh}}<span>Вернуть можно в течение 14 дней</span></li></ul></div></div></section>`,
    css: `.ui-big-photo { aspect-ratio: 1; }
.ui-big-photo > .ui-ic { width: 38%; height: 38%; stroke-width: .7; }
.ui-price-now { font-size: 28px; font-weight: 700; }
.ui-swatches { display: flex; gap: 10px; }
.ui-swatches input { position: absolute; opacity: 0; }
.ui-swatches span { display: block; width: 38px; height: 38px; border-radius: 50%; box-shadow: 0 0 0 3px var(--bg), 0 0 0 4.5px var(--border); cursor: pointer; }
.ui-swatches :checked + span { box-shadow: 0 0 0 3px var(--bg), 0 0 0 5.5px var(--accent); }
.ui-split .ui-btn.ui-square { width: 46px; min-height: 46px; }` },
  { id: 'cart1', g: 'Магазин и документы', name: 'Корзина', w: 520, html: `<section class="ui-card ui-stack"><h2 class="ui-h3">Ваш заказ</h2>${dzEach([['coffee', 'Чашка «Туман»', '2 шт.', '1 780'], ['home', 'Плед из шерсти', '1 шт.', '4 600']], ([i, n, c, s]) => `<div class="ui-row"><span class="ui-tile">{{${i}}}</span><div class="ui-grow"><b>${n}</b><br><span class="ui-muted ui-small">${c}</span></div><b class="ui-num">${s}</b></div>`)}<dl class="ui-total"><div><dt>Доставка</dt><dd>Бесплатно</dd></div><div><dt>Итого</dt><dd>6 380 сом</dd></div></dl><button class="ui-btn ui-block" type="button">Оформить заказ</button></section>`,
    css: `.ui-total { padding-top: 14px; border-top: 1px solid var(--border); }
.ui-total > div { display: flex; justify-content: space-between; padding: 4px 0; }
.ui-total dt { color: var(--muted); }
.ui-total dd { font-variant-numeric: tabular-nums; }
.ui-total > div:last-child { margin-top: 6px; font-size: 20px; font-weight: 700; }
.ui-total > div:last-child dt { color: inherit; }` },
  { id: 'invoice', g: 'Магазин и документы', name: 'Счёт на оплату', w: 860, html: `<article class="ui-invoice"><header><div>${dzLogo('Орион')}</div><div class="ui-invoice-no"><h1>Счёт № 148</h1><p class="ui-muted">от 12 марта 2026 года</p></div></header><div class="ui-invoice-sides"><div><h2>Поставщик</h2><p><b>ОсОО «Орион»</b><br>ИНН 00000000000000<br>ул. Садовая, 12</p></div><div><h2>Покупатель</h2><p><b>Студия «Линия»</b><br>ИНН 00000000000000<br>пр. Мира, 40</p></div></div><table class="ui-table"><thead><tr><th>Услуга</th><th class="ui-right">Кол-во</th><th class="ui-right">Цена</th><th class="ui-right">Сумма</th></tr></thead><tbody><tr><td>Ведение бухгалтерии, март</td><td class="ui-right">1</td><td class="ui-right">9 500</td><td class="ui-right">9 500</td></tr><tr><td>Расчёт зарплаты, сотрудник</td><td class="ui-right">6</td><td class="ui-right">350</td><td class="ui-right">2 100</td></tr><tr><td>Сверка с контрагентами</td><td class="ui-right">2</td><td class="ui-right">800</td><td class="ui-right">1 600</td></tr></tbody></table><dl class="ui-total ui-invoice-total"><div><dt>Без налога</dt><dd>13 200</dd></div><div><dt>НДС не облагается</dt><dd>0</dd></div><div><dt>К оплате</dt><dd>13 200 сом</dd></div></dl><p class="ui-muted">Оплатите в течение пяти дней. В назначении платежа укажите номер счёта.</p><div class="ui-signs"><div>Руководитель</div><div>Бухгалтер</div></div></article>`,
    css: `${DZ_CSS_LOGO}
.ui-invoice { display: grid; gap: 28px; width: min(820px, 100%); margin-inline: auto; padding: clamp(22px, 5vw, 56px); border: 1px solid var(--border); background: var(--surface); }
.ui-invoice header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px; }
.ui-invoice h1 { font-size: 28px; }
.ui-invoice h2 { margin-bottom: 6px; color: var(--muted); font-size: 14px; font-weight: 600; letter-spacing: 0; }
.ui-invoice-no { text-align: right; }
.ui-invoice-sides { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 24px; }
.ui-invoice .ui-table th { background: none; border-bottom: 2px solid var(--text); padding-inline: 0 12px; }
.ui-invoice .ui-table td { padding-inline: 0 12px; }
.ui-invoice .ui-table :is(th, td):last-child { padding-right: 0; }
.ui-total > div { display: flex; justify-content: space-between; padding: 4px 0; }
.ui-total dt { color: var(--muted); }
.ui-total dd { font-variant-numeric: tabular-nums; }
.ui-total > div:last-child { margin-top: 8px; padding-top: 12px; border-top: 2px solid var(--text); font-size: 20px; font-weight: 700; }
.ui-total > div:last-child dt { color: inherit; }
.ui-invoice-total { width: min(320px, 100%); margin-left: auto; }
.ui-signs { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 24px; color: var(--muted); font-size: 14px; }
.ui-signs div { padding-top: 8px; border-top: 1px solid var(--text); }
@media (max-width: 520px) { .ui-invoice-no { text-align: left; } .ui-invoice .ui-table { font-size: 13.5px; } }
@media print { .ui-invoice { border: 0; padding: 0; } }` },
];
const dzSection = id => DZ_SECTIONS.find(s => s.id === id);

/* ---------- Какие стили нужны разметке ---------- */
/** Классы → куски CSS. Кусок отмечается в странице комментарием вида «ui:btn», чтобы не вставить дважды */
const DZ_PIECES = [...Object.entries(DZ_CSS).map(([id, css]) => ({ id, css })), ...DZ_SECTIONS.filter(s => s.css).map(s => ({ id: s.id, css: s.css }))];
const dzCssClasses = css => new Set([...css.matchAll(/\.(ui-[\w-]+)/g)].map(m => m[1]));
/** Куски CSS, без которых классы из html останутся без оформления; порядок — как в наборе */
function dzPiecesFor(html) {
  const used = new Set([...html.matchAll(/class="([^"]*)"/g)].flatMap(m => m[1].split(/\s+/)).filter(c => c.startsWith('ui-')));
  if (!used.size) return [];
  const out = new Set(['core']), covered = new Set();
  for (const p of DZ_PIECES) {
    // своя секция — если есть её главный класс; общий кусок — если нужен любой ещё не описанный класс
    const own = dzCssClasses(p.css), common = p.id in DZ_CSS;
    const main = [...own].find(c => c !== 'ui-logo' && c !== 'ui-mark' && c !== 'ui-search');
    if (common ? [...own].some(c => used.has(c)) && !/^(page|core)$/.test(p.id) : used.has(main)) { out.add(p.id); own.forEach(c => covered.add(c)); }
  }
  for (const c of used) if (!covered.has(c)) { const p = DZ_PIECES.find(x => dzCssClasses(x.css).has(c)); if (p) { out.add(p.id); dzCssClasses(p.css).forEach(x => covered.add(x)); } }
  return DZ_PIECES.filter(p => out.has(p.id));
}
/** Повторы правил между кусками (логотип, поиск, итог) убираем: правило с тем же текстом пишется один раз */
function dzJoinPieces(pieces, have = '') {
  const seen = new Set(have.split('\n').map(l => l.trim()).filter(l => l.startsWith('.ui-')));
  return pieces.map(p => `/* ui:${p.id} */\n` + p.css.split('\n').filter(l => { if (!l.startsWith('.ui-')) return true; if (seen.has(l)) return false; seen.add(l); return true; }).join('\n')).join('\n');
}

/* ---------- Вставка блока в страницу ---------- */
/** Скелет для пустого файла */
function dzSkeleton(title, vars, css, body, lang = 'ru') {
  const root = Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`).join('\n');
  return `<!DOCTYPE html>\n<html lang="${lang}">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${title}</title>\n<style data-codepad>\n:root {\n${root}\n}\n${css}\n</style>\n</head>\n<body>\n${body}\n</body>\n</html>\n`;
}
/** Дописать в страницу стили и переменные, которых не хватает блоку */
function dzEnsureCss(tx, html) {
  const pieces = dzPiecesFor(html);
  if (!pieces.length) return tx;
  const styles = dzStyles(tx.doc), css = styles.map(s => s.css).join('\n');
  const hasOwnCss = styles.some(s => s.css.trim()) || tx.doc.els.some(n => n.tag === 'link' && /stylesheet/i.test(dzAttr(n, 'rel') || ''));
  const need = pieces.filter(p => !css.includes(`/* ui:${p.id} */`));
  if (!hasOwnCss) need.unshift(DZ_PIECES.find(p => p.id === 'page'));
  if (need.length) dzAppendCss(tx, dzJoinPieces(need, css));
  const have = dzVars(tx.doc), vars = dzThemeVars(DZ_THEMES[0]), add = {};
  for (const k in vars) if (k.startsWith('--') && !(k in have)) { const alias = dzVarName(have, k); add[k] = alias !== k ? `var(${alias})` : vars[k]; }
  if (add['--accent'] || add['--accent'] == null && !('--link' in have)) add['--link'] = add['--accent'] && dzRgb(add['--accent']) ? add['--link'] : 'var(--accent)';
  if (!hasOwnCss) add['color-scheme'] = 'light';
  if (Object.keys(add).length) dzSetVars(tx, add);
  return tx;
}
/** Вставить блок библиотеки: ref/where — как в dzInsert */
function dzInsertBlock(tx, ref, where, html) {
  html = dzFreshIds(dzPretty(dzIcons(html)), tx.text);
  if (!tx.text.trim()) tx.apply([{ start: 0, end: tx.text.length, text: dzSkeleton('Новая страница', dzThemeVars(DZ_THEMES[0]), dzJoinPieces([DZ_PIECES.find(p => p.id === 'page')]), '') }]);
  // в корне нашей страницы одиночный элемент оборачиваем в секцию с полями, чтобы он не прилипал к краям
  const parent = !ref ? null : /into|first/.test(where) ? ref : dzParent(ref);
  const first = dzParse(html).els[0], cls = first ? dzClasses(first).join(' ') : '';
  if ((!parent || /^(body|main)$/.test(parent.tag) && !dzClasses(parent).length) && /\/\* ui:page \*\//.test(tx.text) && first && (/\bui-(card|board)\b/.test(cls) || !/^(section|header|footer|main|aside|script|style)$/.test(first.tag) && !/\bui-(tabbar|app|wrap|sec)\b/.test(cls)))
    html = dzPretty(`<section class="ui-sec"><div class="ui-wrap ui-stack">${html}</div></section>`);
  const mark = !ref || ref.id < 0 ? null : tx.keep(ref);
  dzEnsureCss(tx, html);
  const target = mark ? mark.node() : dzBody(tx.doc);
  return dzInsert(tx, target || dzBody(tx.doc), target ? where : 'into', html);
}
