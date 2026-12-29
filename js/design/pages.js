/* ============================================================
   Конструктор HTML: готовые страницы.
   Собираются из секций библиотеки и собственной вёрстки, каждая —
   в своей теме. Результат — один самостоятельный HTML-файл
   без внешних зависимостей. Данные вымышленные.
   ============================================================ */

/** Секция с заменами: dzSec('bar', ['Орион', 'Линия'], [/что/, 'на что']) */
function dzSec(id, ...swaps) {
  let h = dzSection(id).html;
  for (const [a, b] of swaps) h = typeof a === 'string' ? h.split(a).join(b) : h.replace(a, b);
  return h;
}
const dzApp = (name, on, body, swaps = []) => `<div class="ui-app">${dzSec('side', ['Орион', name], [' class="ui-on"', ''], [new RegExp(`<a href="#">(\\{\\{[\\w-]+\\}\\}${on})`), '<a class="ui-on" href="#">$1'], ...swaps)}<div class="ui-app-main">${body}</div>${dzSec('tabbar', ['Операции', 'Заявки'], ['Отчёты', 'Обзор'], ['Профиль', 'Клиенты'])}</div>`;

const DZ_PAGES = [
  { id: 'company', g: 'Сайты', name: 'Компания или услуга', note: 'Первый экран, цены, отзывы, заявка', theme: 'blue', title: 'Орион — бухгалтерия для небольших компаний',
    body: () => dzSec('bar') + `<main>${['hero', 'facts', 'bento', 'steps', 'pricing', 'reviews', 'faq', 'leadform'].map(id => dzSec(id)).join('')}</main>` + dzSec('footer') },
  { id: 'workshop', g: 'Сайты', name: 'Мастерская', note: 'Крупные снимки работ и заявка', theme: 'sage', title: 'Северный двор — мебель из массива',
    body: () => dzSec('bar2') + `<main><section class="ui-poster"><div class="ui-wrap"><h1 class="ui-h1">Мебель, которую чинят, а не выбрасывают</h1><div class="ui-poster-row"><p class="ui-lead">Столы, лестницы и шкафы из ясеня и дуба. Делаем по вашим размерам за пять недель.</p><a class="ui-btn" href="#lead">Обсудить заказ</a></div><div class="ui-photo ui-poster-photo"><svg viewBox="0 0 1200 460" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path class="ui-p1" d="M0 0h1200v460H0z"/><path class="ui-p2" d="M0 360h1200v100H0z"/><path class="ui-p3" d="M840 60h210v170H840z"/><path class="ui-p4" d="M856 76h84v138h-84zM950 76h84v138h-84z"/><path class="ui-p5" d="M210 236h520v22H210zM248 258h18l-10 144h-14zM676 258h18l6 144h-14z"/><path class="ui-p6" d="M330 300h96v12h-96zM338 312h9v90h-9zM409 312h9v90h-9zM330 214h9v86h-9zM417 214h9v86h-9zM330 214h96v14h-96z"/><path class="ui-p7" d="M548 176c22-40 60-40 66-76 22 34 10 60-14 76zM548 178h52l-7 58h-38z"/></svg></div></div></section>${dzSec('features', ['Почему к нам возвращаются', 'Делаем медленно и один раз'], ['Работаем по записи, поэтому не заставляем ждать.', 'В работе не больше шести заказов одновременно.'], ['Начинаем вовремя', 'Срок в договоре'], ['Опоздали больше чем на десять минут — скидка пятнадцать процентов.', 'За каждую неделю задержки возвращаем пять процентов.'], ['Проверенные материалы', 'Дерево с историей'], ['Показываем упаковку и состав до начала работы.', 'Покажем, откуда доска и сколько она сохла.'], ['Исправим бесплатно', 'Чиним своё'], ['Не понравился результат — переделаем в течение недели.', 'Заменим петлю или обновим масло и через десять лет.'])}${dzSec('gallery')}${dzSec('about')}${dzSec('quote1', ['Мы перевели на Орион три филиала за выходные. В понедельник менеджеры просто открыли телефон и начали работать.', 'Стол пережил переезд, двух детей и кота. Масло обновляли один раз.'], ['директор сети оптик', 'стол из ясеня, 2019 год'])}${dzSec('leadform')}</main>` + dzSec('footer1', ['Студия «Орион»', 'Мастерская «Северный двор»']),
    css: `.ui-poster { padding-top: clamp(36px, 5vw, 72px); }
.ui-poster .ui-h1 { max-width: 15ch; font-size: clamp(40px, 7.4vw, 96px); }
.ui-poster-row { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 20px; margin: 24px 0 36px; }
.ui-poster-photo { min-height: clamp(260px, 38vw, 460px); }
.ui-poster-photo svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.ui-p1 { fill: color-mix(in srgb, var(--accent) 22%, var(--surface)); }
.ui-p2 { fill: color-mix(in srgb, var(--accent) 34%, var(--surface)); }
.ui-p3 { fill: var(--surface); }
.ui-p4 { fill: color-mix(in srgb, var(--accent) 10%, #fff); }
.ui-p5, .ui-p6 { fill: color-mix(in srgb, var(--accent) 82%, #000); }
.ui-p7 { fill: var(--accent); }` },
  { id: 'appland', g: 'Сайты', name: 'Приложение или сервис', note: 'Окно программы, сравнение, тарифы', theme: 'island', title: 'Орион — все заявки в одном месте',
    body: () => dzSec('bar', ['Оставить заявку', 'Войти'], ['Услуги', 'Возможности']) + `<main>${dzSec('heroapp')}${dzSec('features', ['Почему к нам возвращаются', 'Меньше щёлкать, больше отвечать'], ['Работаем по записи, поэтому не заставляем ждать.', 'Настройка занимает один вечер.'], ['Начинаем вовремя', 'Ответ за минуту'], ['Опоздали больше чем на десять минут — скидка пятнадцать процентов.', 'Готовые ответы и подсказки по прошлым заявкам.'], ['Проверенные материалы', 'Ничего не потеряется'], ['Показываем упаковку и состав до начала работы.', 'Звонок, письмо и сообщение попадают в одну карточку.'], ['Исправим бесплатно', 'Клиент вернётся'], ['Не понравился результат — переделаем в течение недели.', 'Напомним, кому пора позвонить ещё раз.'])}${dzSec('quote1')}${dzSec('compare', ['Отчёты в срок', 'Заявки с сайта и почты'], ['Расчёт зарплаты', 'Мессенджеры и звонки'], ['Сверка с контрагентами', 'Счета и оплата'], ['Управленческий отчёт', 'Отчёты для руководителя'], ['Документов в месяц', 'Сотрудников'], ['<td>20</td>', '<td>1</td>'], ['<td>100</td>', '<td>10</td>'])}${dzSec('pricing', ['Цена зависит от числа документов', 'Платите за тех, кто работает'], [/До 20 документов в месяц/, 'Один сотрудник'], [/До 100 документов в месяц/, 'До десяти сотрудников'], ['Документы без ограничений', 'Сколько угодно сотрудников'], ['Отчёты по расписанию', 'Заявки с сайта и почты'], ['Один сотрудник</span>', 'Напоминания</span>'], ['Зарплата до десяти человек', 'Мессенджеры и звонки'], ['Сверка с контрагентами', 'Счета и оплата'], ['Звонок раз в неделю', 'Обучение команды'], ['Управленческий отчёт', 'Отчёты для руководителя'], ['Выезд бухгалтера в офис', 'Личный помощник по настройке'])}${dzSec('cta', ['Посчитаем стоимость за один звонок', 'Попробуйте две недели бесплатно'], ['Расскажите о задаче, а мы пришлём смету в тот же день.', 'Перенесём ваших клиентов из таблицы сами.'], ['{{phone}}Позвонить', 'Начать'])}</main>` + dzSec('footer', ['Бухгалтерия для небольших компаний. Работаем по всей стране.', 'Заявки, клиенты и задачи для небольших команд.'], ['Ведение учёта', 'Заявки'], ['Зарплата', 'Календарь'], ['Восстановление', 'Отчёты'], ['Услуги', 'Возможности']) },
  { id: 'salon', g: 'Сайты', name: 'Салон и запись', note: 'Услуги, мастера, выбор времени', theme: 'powder', title: 'Линия — салон красоты',
    body: () => dzSec('bar', ['Орион', 'Линия'], ['Оставить заявку', 'Записаться'], ['href="#lead"', 'href="#slots"'], ['href="#services"', 'href="#masters"'], ['Услуги', 'Мастера'], ['#prices', '#pricelist']) + `<main>${dzSec('herobook')}<div id="masters">${dzSec('masters')}</div><section class="ui-sec ui-tint" id="slots"><div class="ui-wrap ui-split"><div class="ui-stack"><h2 class="ui-h2">Запись без звонков</h2><p class="ui-lead">Выберите день и время. Напомним за два часа, перенести можно по ссылке из сообщения.</p></div>${dzSec('slots')}</div></section>${dzSec('pricelist')}${dzSec('reviews', ['сеть пекарен', 'стрижка'], ['студия танцев', 'окрашивание'], ['автосервис', 'мужская стрижка'], ['Раньше я узнавал о налогах из письма со штрафом. Теперь мне пишут за неделю, а я просто подтверждаю сумму.', 'Впервые объяснил, что хочу, с первого раза. Записался на полгода вперёд.'], ['За два дня нашли переплату за прошлый год — она окупила полгода обслуживания.', 'Цвет держится третий месяц, и волосы живые. Дина честно отговорила от лишней процедуры.'], ['Можно спросить любую глупость и получить нормальный ответ без терминов.', 'Быстро, спокойно, без навязывания.'])}${dzSec('contacts')}</main>` + dzSec('footer1', ['Студия «Орион»', 'Салон «Линия»']) },
  { id: 'shop', g: 'Сайты', name: 'Магазин', note: 'Витрина, товар и корзина', theme: 'honey', title: 'Берег — вещи для дома',
    body: () => dzSec('bar2', ['Северный двор', 'Берег']) + `<main><section class="ui-wrap ui-shopfront"><div class="ui-shop-main"><h1 class="ui-h1">Тёплый дом без лишних вещей</h1><p>Керамика, лён и латунь от семи мастерских. Собираем заказ за день.</p><a class="ui-btn" href="#new">Смотреть новинки</a></div><a class="ui-shop-side" href="#"><h2 class="ui-h3">Скидка 20 % на стекло</h2><p>До конца недели</p>{{leaf}}</a><a class="ui-shop-side ui-shop-dark" href="#"><h2 class="ui-h3">Подарочные наборы</h2><p>От 1 500 сом, упакуем красиво</p>{{heart}}</a></section><div id="new">${dzSec('products')}</div>${dzSec('product')}<section class="ui-sec ui-tint"><div class="ui-wrap ui-split"><div class="ui-stack"><h2 class="ui-h2">Доставим завтра</h2><p class="ui-lead">По городу бесплатно от 2 000 сом. В другие города — почтой за три-пять дней.</p></div>${dzSec('cart1')}</div></section></main>` + dzSec('footer', ['Орион', 'Берег'], ['Бухгалтерия для небольших компаний. Работаем по всей стране.', 'Вещи для дома от небольших мастерских.'], ['Услуги', 'Каталог'], ['Ведение учёта', 'Посуда'], ['Зарплата', 'Текстиль'], ['Восстановление', 'Свет']),
    css: `.ui-shopfront { display: grid; grid-template-columns: 2fr 1fr; gap: 18px; padding-top: 24px; }
.ui-shop-main { grid-row: span 2; display: grid; align-content: end; justify-items: start; gap: 18px; min-height: 460px; padding: clamp(24px, 4vw, 52px); border-radius: calc(var(--radius) * 1.6); background: radial-gradient(circle at 78% 24%, var(--surface) 0 9%, transparent 9.3%), radial-gradient(circle at 100% 0%, color-mix(in srgb, var(--accent) 80%, #fff) 0 42%, transparent 42.3%), var(--accent); color: var(--on-accent); }
.ui-shop-main h1 { max-width: 11ch; }
.ui-shop-main .ui-btn { background: var(--on-accent); color: var(--link); }
.ui-shop-side { position: relative; display: grid; align-content: start; gap: 6px; padding: 26px; border-radius: calc(var(--radius) * 1.6); background: var(--tint); overflow: hidden; }
.ui-shop-side > .ui-ic { position: absolute; right: -14px; bottom: -18px; width: 120px; height: 120px; opacity: .35; stroke-width: 1; }
.ui-shop-dark { background: var(--text); color: var(--bg); }
@media (max-width: 800px) { .ui-shopfront { grid-template-columns: 1fr 1fr; gap: 12px; } .ui-shop-main { grid-column: 1 / -1; min-height: 380px; } .ui-shop-side { min-height: 180px; padding: 18px; } }` },
  { id: 'resume', g: 'Сайты', name: 'Резюме', note: 'Опыт, навыки, проекты, контакты', theme: 'press', title: 'Марат Осмонов — аналитик данных',
    body: () => `<main>${dzSec('heroperson')}<section class="ui-wrap ui-cv"><h2 class="ui-h2">Опыт</h2><div>${[['2022 — сейчас', 'Ведущий аналитик, «Вектор»', 'Построил хранилище данных для сети из сорока магазинов. Отчёт о продажах собирается за шесть минут вместо двух дней.'], ['2019 — 2022', 'Аналитик, банк «Опора»', 'Автоматизировал кредитную отчётность: девять ручных таблиц заменил одной витриной.'], ['2017 — 2019', 'Специалист по отчётам, «Маршрут»', 'Считал загрузку машин и нашёл, как сократить пустые рейсы на 18 процентов.']].map(([d, t, s]) => `<article class="ui-job"><time>${d}</time><div><h3 class="ui-h3">${t}</h3><p class="ui-muted">${s}</p></div></article>`).join('')}</div></section><section class="ui-wrap ui-cv"><h2 class="ui-h2">Навыки</h2><div class="ui-skills">${[['SQL и хранилища данных', 95], ['Excel, VBA, Power Query', 90], ['Power BI', 80], ['Python для анализа', 65]].map(([n, v]) => `<div><div class="ui-row ui-spread"><span>${n}</span></div><div class="ui-progress" style="--value: ${v}%"><i></i></div></div>`).join('')}</div></section><section class="ui-wrap ui-cv"><h2 class="ui-h2">Проекты</h2><div class="ui-grid">${[['Прогноз спроса', 'Заказ товара по истории продаж. Остатки снизились на четверть.'], ['Сверка платежей', 'Находит расхождения между банком и учётом за две минуты.']].map(([n, t]) => `<article class="ui-card ui-stack ui-tight"><h3 class="ui-h3">${n}</h3><p class="ui-muted">${t}</p></article>`).join('')}</div></section><section class="ui-wrap ui-cv"><h2 class="ui-h2">Контакты</h2><ul class="ui-contacts"><li>{{phone}}<a href="tel:+996000000000">+996 (000) 00-00-00</a></li><li>{{mail}}<a href="mailto:hello@example.com">hello@example.com</a></li></ul></section></main>` + dzSec('footer1', ['© 2026 Студия «Орион»', 'Обновлено в марте 2026 года'], [/<nav.*<\/nav>/, '']),
    css: `.ui-cv { display: grid; grid-template-columns: 240px 1fr; gap: 24px 56px; padding: 48px 0; border-top: 1px solid var(--border); }
.ui-cv h2 { font-size: 28px; }
.ui-job { display: grid; grid-template-columns: 140px 1fr; gap: 24px; }
.ui-job + .ui-job { margin-top: 28px; }
.ui-job time { color: var(--muted); font-size: 15px; line-height: 1.7; }
.ui-job p { max-width: 62ch; margin-top: 6px; }
.ui-skills { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 22px 40px; }
.ui-skills .ui-progress { height: 4px; margin-top: 10px; }
.ui-contacts { margin-top: 0; }
@media (max-width: 800px) { .ui-cv { grid-template-columns: 1fr; padding: 36px 0; } .ui-job { grid-template-columns: 1fr; gap: 2px; } }
@media print { .ui-cv { padding: 20px 0; break-inside: avoid; } }` },
  { id: 'links', g: 'Сайты', name: 'Ссылка-визитка', note: 'Одна страница для профиля в соцсетях', theme: 'copper', title: 'Студия «Линия»', w: 480,
    body: () => `<main class="ui-links"><span class="ui-avatar ui-lg">Л</span><div class="ui-stack ui-tight"><h1 class="ui-h2">Студия «Линия»</h1><p class="ui-muted">Танцы для взрослых, которые «не умеют танцевать»</p></div><nav>${[['calendar', 'Записаться на пробное занятие'], ['card', 'Расписание и цены'], ['play', 'Видео с занятий'], ['message', 'Написать в мессенджер'], ['map-pin', 'Как нас найти']].map(([i, t], k) => `<a href="#"${k ? '' : ' class="ui-main-link"'}>{{${i}}}<span>${t}</span>{{chevron-right}}</a>`).join('')}</nav><p class="ui-muted ui-small">ул. Садовая, 12. Каждый день с 9:00 до 21:00</p></main>`,
    css: `.ui-links { display: grid; align-content: center; justify-items: center; gap: 22px; width: min(460px, 100% - 36px); min-height: 100vh; margin-inline: auto; padding: 48px 0; text-align: center; }
.ui-links .ui-avatar { width: 104px; height: 104px; background: var(--accent); color: var(--on-accent); font-size: 46px; }
.ui-links nav { display: grid; gap: 12px; width: 100%; margin: 10px 0; }
.ui-links nav a { display: flex; align-items: center; gap: 14px; min-height: 60px; padding: 10px 18px; border: 1px solid var(--border); border-radius: calc(var(--radius) * 1.3); background: var(--surface); font-weight: 600; text-align: left; transition: transform .15s, border-color .15s; }
.ui-links nav a span { flex: 1; }
.ui-links nav a > :first-child { color: var(--link); }
.ui-links nav a:hover { border-color: var(--accent); transform: translateY(-2px); }
.ui-links nav .ui-main-link { background: var(--accent); border-color: transparent; color: var(--on-accent); }
.ui-links nav .ui-main-link > :first-child { color: inherit; }` },

  { id: 'crm', g: 'Программы', name: 'Обзор CRM', note: 'Показатели, график, сроки, таблица', theme: 'island', title: 'Орион — обзор',
    body: () => dzApp('Орион', 'Обзор', dzSec('topbar', ['Заявки', 'Обзор']) + `<main class="ui-app-body">${dzSec('kpi')}<div class="ui-two">${dzSec('linechart')}${dzSec('barchart')}</div>${dzSec('datatable', ['Отчёт<', 'Заявка<'], ['Налог с продаж', 'Кухня на заказ'], ['Подоходный налог', 'Офисные столы'], ['Единый налог', 'Дверь и коробка'], ['Соцфонд', 'Зеркала в зал'], ['Сдан', 'Оплачена'], ['Просрочен', 'Опаздывает'])}<div class="ui-two">${dzSec('inbox')}${dzSec('donut', ['Отчёты за квартал', 'План по заявкам'], ['Сдано 34 из 50. До конца срока осталось девять дней.', 'Закрыто 34 из 50. До конца месяца девять дней.'], ['68 процентов отчётов', '68 процентов заявок'], ['Сдано', 'Закрыто'])}</div></main>`) },
  { id: 'kanbanp', g: 'Программы', name: 'Доска заявок', note: 'Карточки по этапам, перетаскиваются', theme: 'night', title: 'Орион — заявки',
    body: () => dzApp('Орион', 'Заявки', dzSec('topbar') + `<main class="ui-app-body"><div class="ui-row ui-spread"><div class="ui-chips"><button type="button" class="ui-on">Все заявки</button><button type="button">Мои</button><button type="button">Срочные</button></div><p class="ui-muted">8 заявок на 636 500 сом</p></div>${dzSec('kanban')}</main>`) },
  { id: 'clientp', g: 'Программы', name: 'Карточка клиента', note: 'Данные, история, переписка', theme: 'lavender', title: 'Елена Павлова — клиент',
    body: () => dzApp('Орион', 'Клиенты', `<main class="ui-app-body">${dzSec('client')}<div class="ui-two"><div class="ui-stack"><section class="ui-card ui-stack"><h2 class="ui-h3">История</h2>${dzSec('timeline')}</section>${dzSec('deadlines', ['Ближайшие сроки', 'Задачи по клиенту'], ['Все 18', 'Добавить'], ['Единый налог', 'Позвонить и согласовать дату'], ['ИП Раимов', 'Анна Лебедева'], ['Подоходный налог', 'Отправить договор'], ['ОсОО «Вектор»', 'Анна Лебедева'], ['Отчёт в соцфонд', 'Замер зала'], ['Студия «Линия»', 'Илья Соколов'])}</div>${dzSec('chat')}</div></main>`) },
  { id: 'reports', g: 'Программы', name: 'Бухгалтерия: отчёты', note: 'Сроки, состояния, выполнение', theme: 'paper', title: 'Отчёты и сроки',
    body: () => dzApp('Баланс', 'Документы', dzSec('topbar', ['Заявки', 'Отчёты'], ['Клиент, телефон, номер', 'Клиент или вид отчёта'], ['Новая заявка', 'Новый отчёт']) + `<main class="ui-app-body">${dzSec('kpi', ['Выручка за месяц', 'Всего отчётов'], ['1 284 500', '50'], [' сом</p><span class="ui-kpi-delta ui-ok">+12 %', '</p><span class="ui-kpi-delta ui-ok">за первый квартал'], ['Новые заявки', 'Сдано'], ['86', '34'], ['+9 к прошлому месяцу', '68 % от плана'], ['Средний чек', 'К оплате'], ['14 936', '98 460'], ['ui-danger">−3 %', 'ui-warn">до 15 марта'])}${dzSec('datatable')}<div class="ui-two">${dzSec('deadlines')}${dzSec('donut')}</div></main>`, [['Анна Лебедева', 'Дина Ким'], ['Руководитель', 'Главный бухгалтер'], ['>АЛ<', '>ДК<'], ['Заявки', 'Задачи']]) },
  { id: 'finance', g: 'Программы', name: 'Личные финансы', note: 'Для телефона: баланс, операции, траты', theme: 'ocean', title: 'Мои деньги', w: 420,
    body: () => `<div class="ui-phone"><header class="ui-row ui-spread"><div><p class="ui-muted ui-small">Март 2026</p><h1 class="ui-h3">Мои деньги</h1></div><a class="ui-avatar" href="#" aria-label="Профиль">МО</a></header><main class="ui-stack"><section class="ui-balance"><p>Доступно</p><b>84 320 сом</b><div class="ui-row"><span>{{arrow-down}}Доходы 96 000</span><span>{{arrow-up}}Расходы 44 950</span></div></section><div class="ui-quick"><a href="#">{{plus}}Доход</a><a href="#">{{minus}}Расход</a><a href="#">{{refresh}}Перевод</a><a href="#">{{chart}}Отчёт</a></div><section class="ui-card ui-stack ui-tight"><div class="ui-row ui-spread"><b>Бюджет на месяц</b><span class="ui-muted ui-small">осталось 15 050</span></div><div class="ui-progress" style="--value: 75%"><i></i></div></section>${dzSec('ops')}${dzSec('hbars')}</main></div>` + dzSec('tabbar'),
    css: `.ui-phone { width: min(520px, 100%); margin-inline: auto; padding: 18px 16px 28px; }
.ui-phone header { margin-bottom: 16px; }
.ui-balance { padding: 24px; border-radius: calc(var(--radius) * 2); background: linear-gradient(140deg, var(--accent), color-mix(in srgb, var(--accent) 62%, #001018)); color: var(--on-accent); }
.ui-balance b { display: block; margin: 2px 0 18px; font-size: 38px; letter-spacing: -.03em; }
.ui-balance span { display: flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 99px; background: rgb(255 255 255 / .16); font-size: 14px; }
.ui-balance .ui-ic { width: 16px; height: 16px; }
.ui-quick { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.ui-quick a { display: grid; justify-items: center; gap: 8px; padding: 14px 4px; border: 1px solid var(--border); border-radius: calc(var(--radius) * 1.3); background: var(--surface); font-size: 13.5px; font-weight: 600; }
.ui-quick .ui-ic { color: var(--link); }
.ui-tabbar { width: min(520px, 100%); margin-inline: auto; }` },
  { id: 'loginp', g: 'Программы', name: 'Вход в программу', note: 'Форма и спокойная половина экрана', theme: 'garnet', title: 'Вход',
    body: () => `<main class="ui-enter"><div class="ui-enter-form">${dzLogo('Орион')}${dzSec('login')}<p class="ui-muted ui-small">Не получается войти? <a class="ui-link" href="mailto:hello@example.com">Напишите нам</a></p></div><aside class="ui-enter-art"><svg viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><circle cx="470" cy="190" r="120"/><path d="M-40 620 210 300l150 200 90-110 220 270v220H-40Z"/><path d="M-40 720 160 520l170 180 110-90 230 190v80H-40Z"/></svg><p class="ui-h2">Понедельник начинается с порядка в делах</p></aside></main>`,
    css: `${DZ_CSS_LOGO}
.ui-enter { display: grid; grid-template-columns: minmax(420px, 1fr) 1.15fr; min-height: 100vh; }
.ui-enter-form { display: grid; align-content: space-between; gap: 32px; padding: clamp(20px, 4vw, 44px); }
.ui-enter .ui-login { width: min(400px, 100%); padding: 0; border: 0; background: none; box-shadow: none; }
.ui-enter-art { position: relative; display: grid; align-content: start; padding: clamp(28px, 5vw, 64px); background: var(--accent); color: var(--on-accent); overflow: hidden; }
.ui-enter-art svg { position: absolute; inset: 0; width: 100%; height: 100%; fill: rgb(255 255 255 / .13); }
.ui-enter-art circle { fill: rgb(255 255 255 / .22); }
.ui-enter-art p { position: relative; max-width: 12ch; }
@media (max-width: 860px) { .ui-enter { grid-template-columns: 1fr; } .ui-enter-art { display: none; } }` },
  { id: 'surveyp', g: 'Документы и формы', name: 'Опрос', note: 'Вопрос на экран, крупные варианты', theme: 'ocean', dark: true, title: 'Опрос о кофе', w: 860,
    body: () => `<main class="ui-ask">${dzSec('survey')}</main>`, css: '.ui-ask { display: grid; align-content: center; width: min(680px, 100% - 36px); min-height: 100vh; margin-inline: auto; padding: 40px 0; }' },
  { id: 'offer', g: 'Документы и формы', name: 'Коммерческое предложение', note: 'Для печати и отправки в PDF', theme: 'garnet', title: 'Предложение по кухне', w: 900,
    body: () => `<main class="ui-offer"><header><div>${dzLogo('Северный двор')}</div><p>Предложение от 12 марта 2026 года, действует до 26 марта</p></header><section class="ui-offer-top"><h1 class="ui-h1">Кухня из ясеня для дома на Садовой</h1><p class="ui-lead">Елена, вы просили светлую кухню без ручек и с местом для завтрака у окна. Вот решение, срок и цена.</p></section><dl class="ui-offer-facts"><div><dt>Стоимость</dt><dd>386 000 сом</dd></div><div><dt>Срок</dt><dd>5 недель</dd></div><div><dt>Гарантия</dt><dd>5 лет</dd></div></dl><section><h2 class="ui-h2">Из чего складывается цена</h2><table class="ui-table"><thead><tr><th>Работа</th><th class="ui-right">Кол-во</th><th class="ui-right">Сумма, сом</th></tr></thead><tbody>${[['Замер и чертёж', '1', 'Бесплатно'], ['Нижние шкафы, ясень', '6 шт.', '168 000'], ['Верхние шкафы', '5 шт.', '96 000'], ['Столешница, камень', '4,2 м', '84 000'], ['Доставка и сборка', '2 дня', '38 000']].map(r => `<tr><td>${r[0]}</td><td class="ui-right">${r[1]}</td><td class="ui-right">${r[2]}</td></tr>`).join('')}<tr class="ui-sumrow"><td>Итого</td><td></td><td class="ui-right">386 000</td></tr></tbody></table></section><section><h2 class="ui-h2">Порядок работы</h2>${/<ol[\s\S]*<\/ol>/.exec(dzSec('steps', ['Созвон на 20 минут', 'Предоплата 40 %'], ['Узнаём, что болит, и называем вилку цены.', 'Закупаем дерево и камень.'], ['Проверка документов', 'Изготовление'], ['За три дня находим ошибки и долги.', 'Три недели, присылаем фотографии.'], ['Договор и доступы', 'Сборка'], ['Подписываем онлайн, забираем текучку.', 'Два дня, мусор увозим.'], ['Первый отчёт', 'Остаток 60 %'], ['Через месяц показываем, что изменилось.', 'После того как вы всё проверили.']))[0]}</section><footer class="ui-row ui-spread"><div><b>Тимур Асанов</b><br><span class="ui-muted">Рассчитал и ведёт ваш заказ</span></div><div><b>+996 (000) 00-00-00</b><br><span class="ui-muted">hello@example.com</span></div></footer></main>`,
    css: `${DZ_CSS_LOGO}
.ui-offer { display: grid; gap: 44px; width: min(860px, 100% - 40px); margin-inline: auto; padding: 44px 0 64px; }
.ui-offer header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; padding-bottom: 20px; border-bottom: 2px solid var(--accent); color: var(--muted); }
.ui-offer header .ui-logo { color: var(--text); }
.ui-offer-top { display: grid; gap: 20px; }
.ui-offer-top h1 { font-size: clamp(32px, 5.6vw, 54px); }
.ui-offer-facts { display: grid; grid-template-columns: 1.4fr 1fr 1fr; gap: 2px; }
.ui-offer-facts > div { padding: 20px 22px; background: var(--tint); }
.ui-offer-facts > div:first-child { background: var(--accent); color: var(--on-accent); }
.ui-offer-facts dt { font-size: 14px; opacity: .8; }
.ui-offer-facts dd { font-size: clamp(20px, 3vw, 30px); font-weight: 700; letter-spacing: -.02em; }
.ui-offer h2 { margin-bottom: 18px; font-size: 26px; }
.ui-offer .ui-table :is(th, td) { padding-inline: 0 12px; }
.ui-offer .ui-table th { background: none; }
.ui-offer .ui-sumrow td { border-top: 2px solid var(--text); font-size: 19px; font-weight: 700; }
.ui-offer footer { padding-top: 22px; border-top: 1px solid var(--border); }
@media (max-width: 560px) { .ui-offer-facts { grid-template-columns: 1fr 1fr; } .ui-offer-facts > div:first-child { grid-column: 1 / -1; } }
@media print { .ui-offer { width: 100%; padding: 0; gap: 28px; } body { background: #fff; } }` },
  { id: 'invoicep', g: 'Документы и формы', name: 'Счёт на оплату', note: 'Реквизиты, услуги, итог, подписи', theme: 'press', title: 'Счёт № 148', w: 900,
    body: () => `<main class="ui-sheet">${dzSec('invoice')}<p class="ui-noprint"><button class="ui-btn" type="button" onclick="print()">{{printer}}Распечатать</button></p></main>`,
    css: `.ui-sheet { display: grid; gap: 20px; padding: 32px 16px 48px; }
.ui-noprint { text-align: center; }
@media print { .ui-sheet { padding: 0; } .ui-noprint { display: none; } }` },
];

/** Полный HTML страницы-пресета. theme/dark можно заменить своими */
function dzPageHtml(id, { theme, dark } = {}) {
  const p = typeof id === 'string' ? DZ_PAGES.find(x => x.id === id) : id;
  const t = dzTheme(theme || p.theme), body = dzPretty(dzIcons(p.body()));
  let css = dzJoinPieces([DZ_PIECES.find(x => x.id === 'page'), ...dzPiecesFor(body)]);
  if (p.css) css += `\n/* страница */\n` + p.css.split('\n').filter(l => !css.includes('\n' + l + '\n')).join('\n');
  return dzSkeleton(p.title, dzThemeVars(t, dark == null ? p.dark != null ? p.dark : !!t.dark : dark), css, body);
}
