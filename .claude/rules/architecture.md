---
paths:
  - "js/**"
  - "index.html"
  - "tools/check.js"
---

# Архитектура: слои и глобальная область

Скрипты подключаются обычными `<script>` в `index.html` и делят **одну глобальную область видимости**. Порядок подключения — слои снизу вверх:

`core → lang → fs → editor → db → ai → git → ui → app`

| Слой | Папка | Что внутри | Правило |
|---|---|---|---|
| core | `js/core/` | `config` (версия, CDN), `utils` (DOM `$`/`el`, строки, `LS`/`SS`/`IDB`), `state` (`settings`, `state`, `editor`), `icons`, `ui` (окна, меню, тосты), `zip` | ни от кого не зависит (исключение — в `ALLOW` в `tools/check.js`) |
| lang | `js/lang/` | `types`, `sql`, `json`, `vba`, `markdown`, `web` — разбор, форматирование, анализ **без DOM** | только core; тестируется в Node |
| fs | `js/fs/` | `encoding`, `vfs` (проекты в браузере), `project`, `templates`, `ovba`, `office` (файлы Office) | |
| editor | `js/editor/` | `tabs` (вкладки, сохранение, сессия), `providers` (Monaco) | |
| db | `js/db/` | `schema`, `ui`, `explorer` (граф, ERD) | |
| ai | `js/ai/` | `providers`, `assistant`, `memory`, `files`, `chats` | |
| git | `js/git/` | `github` (API), `panel` | |
| ui | `js/ui/` | `commands` (`CMD`, `TOOLBARS`), `chrome` (`MENUS`, `KEYMAP`), `tree`, `search`, `outline`, `preview`, `diff`, `dialogs`, `layout`, `projects`, `pwa` | |
| app | `js/app.js` | Monaco и `init()` | последним |

## Что проверяет `npm run check`

1. Каждый файл `js/**` и `css/*` подключён в `index.html` ровно один раз; `js/app.js` — последним.
2. Глобальное имя объявлено только в одном файле — повтор `const`/`let` в двух `<script>` роняет запуск.
3. Код, выполняемый **при загрузке файла** (вне функций), не обращается к именам из файлов ниже по списку. Внутри функций — можно.
4. `core` и `lang` не зависят от верхних слоёв.
5. Версии `APP_VERSION` = `package.json` = `SW_VERSION`; файлы PWA на месте; `pages.yml` их копирует.

## Правила

- Новый модуль — в папку своего слоя и в `index.html` в блок этого слоя. Порядок модулей и карта зависимостей — `npm run map`.
- Общее состояние (`settings`, `state`, `editor`) объявляется только в `js/core/state.js`; своё состояние подсистемы — один объект в начале её модуля (`ai`, `dbState`, `web`, `pwa`).
- Всё, что трогает DOM, Monaco или хранилища при старте, — в функции `xxInit()`, которую вызывает `init()` в `js/app.js`.
- Без сборщика: никаких `import`/`export`, npm-пакетов в рантайме, TypeScript, фреймворков. Библиотеки — только с CDN jsDelivr с точной версией (`js/core/config.js` или `index.html`), тяжёлые — через `loadScript` по требованию.
- Переносить код между файлами целыми функциями без переименований, потом `grep -rn имя js/ tests/`.
- Изменилось устройство — обновить `docs/ARCHITECTURE.md` (таблица модулей — вывод `npm run map`) и раздел «Структура» в `README.md`.
