# CodePad — инструкция для работы с репозиторием

CodePad — редактор кода в браузере в духе Notepad++: SQL (T-SQL), VBA, JSON, Markdown, HTML/CSS/JS, проекты (папка на диске или в браузере), GitHub, схема MS SQL, ИИ-помощник на ключе пользователя. Сайт: https://kutya001.github.io/CodePad/ (GitHub Pages), однофайловая версия — `CodePad.html`. Устанавливается как приложение (PWA) на компьютер и телефон.

Подробное устройство — [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), план развития — [docs/ROADMAP.md](docs/ROADMAP.md). Пошаговые сценарии — скиллы в `.claude/skills/`.

## Главные ограничения (не нарушать)

- **Без сборщика и фреймворков.** Обычные HTML, CSS и JS. Скрипты подключаются тегами `<script>` в `index.html` и делят **одну глобальную область видимости**. Не вводите `import`/`export`, npm-зависимости в рантайме, TypeScript, React. Так проект работает с GitHub Pages, из файла (`file://`) и одним файлом `dist/CodePad.html`.
- **Внешние библиотеки — только с CDN jsDelivr с точной версией** (Monaco 0.52.2, marked, DOMPurify, highlight.js, sql-formatter, Mermaid, Emmet, vis-network). Адреса — в `js/core/config.js` или в `index.html`. Тяжёлое подгружается по требованию (`loadScript`).
- **Интерфейс, сообщения, комментарии в коде — на русском.** Пользователи — аналитики и разработчики в Кыргызстане (MS SQL, Excel/VBA, Windows-1251).
- **Целевые браузеры — Chrome и Edge** (File System Access API). В остальных должно работать всё, кроме папок на диске (проекты в браузере через IndexedDB).
- **Ключи ИИ и токен GitHub** — только в `localStorage`/`sessionStorage` этого браузера, уходят напрямую сервису. Никаких своих серверов, телеметрии, сторонних прокси.
- **Ничего не ломать для пользователя:** настройки (`codepad.settings`), проекты в IndexedDB, папка `AI/` в проектах — форматы меняются только с миграцией.

## Слои и модули

`index.html` подключает модули снизу вверх — порядок важен:

| Слой | Папка | Что внутри | Правило |
|---|---|---|---|
| core | `js/core/` | `config` (версия, CDN), `utils` (DOM `$`/`el`, строки, `LS`/`SS`/`IDB`), `state` (`settings`, `state`, `editor`), `icons`, `ui` (окна, меню, тосты), `zip` | ни от кого не зависит (одно исключение — в `tools/check.js`) |
| lang | `js/lang/` | `types` (типы файлов, языки), `sql`, `json`, `vba`, `markdown`, `web` — разбор, форматирование, анализ **без DOM** | только core; тестируется в Node |
| fs | `js/fs/` | `encoding`, `vfs` (проекты в браузере), `project` (открытие, чтение/запись, ZIP, индекс), `templates` | |
| editor | `js/editor/` | `tabs` (вкладки, сохранение, сессия), `providers` (подсказки, форматирование, символы Monaco) | |
| db | `js/db/` | `schema` (выгрузка, разбор, проверка, инструменты ИИ), `ui`, `explorer` (граф, ERD) | |
| ai | `js/ai/` | `providers` (Claude, Gemini, OpenAI-совместимые; потоковые ответы, инструменты), `assistant` (чат), `memory` (папка `AI/`), `files` (правки файлов), `chats` | |
| git | `js/git/` | `github` (API), `panel` (вкладка) | |
| ui | `js/ui/` | `commands` (все команды `CMD`, панели по типам `TOOLBARS`), `chrome` (меню, тулбар, вкладки, статус, `KEYMAP`), `tree`, `search`, `outline`, `preview`, `diff`, `dialogs`, `layout`, `projects`, `pwa` | |
| app | `js/app.js` | загрузка Monaco и `init()` | подключается последним |

CSS: `css/theme.css` (цвета тем и типов `--c-<тип>`), `base`, `layout`, `panels`, `preview`, `ai`, `git`, `db`, `db-explorer`.

Правила, которые проверяет `npm run check` (`tools/check.js`):
1. Каждый файл `js/**` и `css/*` подключён в `index.html` ровно один раз; `js/app.js` — последним.
2. Глобальное имя объявлено только в одном файле (повтор `const` в двух `<script>` — ошибка при запуске).
3. Код, который выполняется **при загрузке файла** (вне функций), не обращается к именам из файлов ниже по списку. Внутри функций можно вызывать что угодно — к моменту вызова всё загружено.
4. Слои `core` и `lang` не зависят от верхних слоёв.
5. `APP_VERSION` (`js/core/config.js`) = версия `package.json` = `SW_VERSION` (`sw.js`); значки из `manifest.webmanifest` существуют; `pages.yml` копирует нужные файлы.

Карта зависимостей модулей: `npm run map`.

## Команды

```bash
npm ci              # один раз: зависимости для проверок и тестов (в браузере они не нужны)
npm run verify      # всё сразу: check + build + test — запускать перед каждым коммитом
npm run check       # проверка архитектуры
npm run build       # dist/CodePad.html — однофайловая версия (python3 tools/build.py)
npm test            # модульные тесты логики + тест запуска приложения в jsdom
npm run map         # карта зависимостей модулей (Markdown)
npm start           # http://localhost:8080 — локальный сервер
python3 tools/icons.py  # перерисовать значки приложения (нужен Pillow)
```

Тесты:
- `tests/unit.test.js` — логика слоёв core/lang/db/ai в Node (`tests/load.js` грузит модули из списка `HEADLESS` в порядке `index.html`). Новый модуль без DOM — добавьте в `HEADLESS` и покройте тестами.
- `tests/smoke.test.js` — всё приложение в jsdom: Monaco и CDN заменены заглушками, проверяется загрузка без ошибок, `init()`, новые файлы всех типов, основные окна и однофайловая сборка. Новый тип файла или окно — добавьте в списки этого теста.

## Как писать код

- Стиль как в существующих файлах: 2 пробела, одинарные кавычки, точка с запятой, плотные однострочные функции допустимы. Заголовок файла — блок-комментарий `/* ==== … ==== */` с назначением модуля.
- DOM — через `el(tag, props, ...children)`, `$`, `$$`; иконки — `icon('name')` (`js/core/icons.js`, набор Lucide). Сообщения — `toast(text, 'ok'|'info'|'warn'|'error')`, окна — `openModal`, `confirmDialog`, `promptDialog`, `choiceDialog`, меню — `showMenu`.
- Хранилища: `LS`/`SS` (JSON в `localStorage`/`sessionStorage` с префиксом `codepad.`), `IDB` (IndexedDB `codepad`). Настройки — поля `settings` + `saveSettings()`; новое поле добавляйте в `DEFAULT_SETTINGS` (`js/core/state.js`).
- Действия пользователя — команды: `cmd(id, 'Подпись', run, { needsTab: true })` в `js/ui/commands.js`, запуск `runCmd(id)`. Кнопки, меню, палитра (`F1`) и горячие клавиши (`KEYMAP` в `js/ui/chrome.js`) ссылаются на id команды.
- Глобальные имена уникальны на всё приложение — давайте префикс модуля: `sql…`, `json…`, `vba…`, `md…`, `ai…`, `db…`, `gh…`, `pwa…`.
- Логику (разбор, форматирование, анализ) кладите в `js/lang/` или в чистые функции без DOM — их можно тестировать. Отрисовку — в `js/ui/`.
- Вставка HTML из чужих данных — только через `DOMPurify.sanitize` или `el(..., { text })`.
- Новый файл: положить в нужную папку слоя, подключить в `index.html` в своём слое, при необходимости — в `HEADLESS` тестов, описать в `docs/ARCHITECTURE.md` и в разделе «Структура» `README.md`.

## Частые задачи (скиллы)

- Новый язык / тип файла — `.claude/skills/codepad-add-language/`
- Новая команда, кнопка на панели, пункт меню, горячая клавиша — `.claude/skills/codepad-add-command/`
- Новый ИИ-провайдер или модель — `.claude/skills/codepad-add-ai-provider/`
- Новый модуль или перенос кода между модулями — `.claude/skills/codepad-new-module/`
- Выпуск версии и публикация на GitHub Pages — `.claude/skills/codepad-release/`

## Выпуск и публикация

- Версия: `APP_VERSION` в `js/core/config.js`, `version` в `package.json` (`X.Y.0`), `SW_VERSION` в `sw.js` — меняются вместе (иначе `npm run check` падает, а у установленных приложений не обновится кэш).
- Push в `main` → GitHub Actions (`.github/workflows/pages.yml`): `npm ci` → `check` → `build` → `test` → сайт на GitHub Pages (`index.html`, `manifest.webmanifest`, `sw.js`, `icons/`, `css/`, `js/`, `CodePad.html`). На pull request — только проверки.
- Новый файл в корне, который нужен сайту, добавьте в шаг «Подготовка сайта» в `pages.yml` и в список проверки в `tools/check.js`.
- Работа без сети: `sw.js` — файлы CodePad «сначала сеть», CDN — «сначала кэш». Запросы к ИИ и GitHub не кэшируются и не перехватываются.

## Чего не делать

- Не переименовывать глобальные функции без поиска всех вызовов (`grep -rn имя js/`) — ссылки между файлами не видны редактору.
- Не добавлять обращения к DOM в `js/lang/` и `js/core/utils.js` вне функций.
- Не менять формат `AI/` в проектах пользователя, ключи `localStorage` и `IndexedDB` без миграции.
- Не класть ключи API, токены и данные клиентов в репозиторий и в примеры.
- Не коммитить `dist/` и `node_modules/` (в `.gitignore`).
