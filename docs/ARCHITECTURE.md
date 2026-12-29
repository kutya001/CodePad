# Устройство CodePad

Документ для разработчиков и ИИ-агентов. Коротко о проекте и командах — [CLAUDE.md](../CLAUDE.md), правила по темам — `.claude/rules/`, план — [ROADMAP.md](ROADMAP.md).

## Принцип

CodePad — статический сайт без сборщика. `index.html` содержит разметку окна и подключает:

1. стили `css/*.css`;
2. библиотеки с CDN jsDelivr (marked, DOMPurify, highlight.js, sql-formatter; Monaco — загрузчиком AMD);
3. модули CodePad `js/**/*.js` — обычными `<script>`, **по слоям снизу вверх**;
4. `js/app.js` — запуск: загружает Monaco, вызывает `init()`.

Все модули делят одну глобальную область видимости: функция из `js/lang/sql.js` видна в `js/ui/commands.js` без импорта. Плата за простоту — дисциплина: уникальные имена, порядок подключения, ограничения слоёв. Её проверяет `tools/check.js` (`npm run check`) до браузера.

Однофайловая версия: `tools/build.py` встраивает все локальные `<link>` и `<script>` в `dist/CodePad.html` (CDN остаётся ссылками). Публикуется на сайте как `CodePad.html` и может открываться с диска.

## Слои

```
app        js/app.js — Monaco + init()
ui         команды, меню, тулбар, вкладки, дерево, поиск, структура, просмотр, сравнение, диалоги, PWA
git        GitHub: API, вкладка
ai         провайдеры, чат, память проекта AI/, правки файлов, история чатов
db         схема MS SQL: выгрузка, подсказки, проверка, обозреватель, инструменты ИИ
editor     вкладки и сессия; подключение языков к Monaco
fs         кодировки, проекты в браузере (IndexedDB), проект, шаблоны
lang       типы файлов и логика языков без DOM (тестируется в Node)
core       константы, утилиты, состояние, иконки, окна/меню/тосты, ZIP
```

- **core** и **lang** — строгие слои: не зависят от верхних (проверяется). Здесь чистая логика, её покрывают `tests/unit.test.js`.
- Остальные слои вызывают друг друга во время работы (например, `fs/project.js` после открытия проекта перерисовывает вкладки из `ui/chrome.js`). Это допустимо: при загрузке файла верхние ещё не объявлены, но к моменту вызова функций загружено всё. Запрещено только обращаться к ним **при загрузке** (вне функций) — это ловит проверка.

## Модули

| Модуль | Строк | Глобальных имён | Зависит от |
|---|---:|---:|---|
| core/config.js | 14 | 7 | — |
| core/utils.js | 156 | 28 | — |
| core/state.js | 19 | 5 | core/utils |
| core/icons.js | 109 | 3 | — |
| core/ui.js | 208 | 13 | core/utils, core/state, core/icons, ui/tree |
| core/zip.js | 120 | 1 | — |
| lang/types.js | 327 | 24 | core/utils, core/state |
| lang/sql.js | 850 | 27 | lang/types |
| lang/json.js | 266 | 10 | — |
| lang/vba.js | 203 | 10 | — |
| lang/markdown.js | 137 | 12 | core/utils |
| lang/web.js | 433 | 21 | core/utils |
| fs/encoding.js | 120 | 12 | core/utils |
| fs/vfs.js | 210 | 1 | core/utils |
| fs/project.js | 277 | 31 | core/utils, core/state, core/ui, core/zip, lang/sql, fs/encoding, fs/vfs, editor/tabs, db/schema, ai/assistant, git/panel, ui/commands, ui/chrome, ui/tree, ui/preview, ui/dialogs, ui/layout |
| fs/templates.js | 259 | 2 | lang/types, fs/encoding |
| editor/tabs.js | 513 | 41 | core/utils, core/state, core/icons, core/ui, lang/types, fs/encoding, fs/project, ai/assistant, git/panel, ui/chrome, ui/tree, ui/outline, ui/preview, ui/diff, ui/dialogs |
| editor/providers.js | 246 | 7 | core/config, core/utils, core/state, core/ui, lang/types, lang/sql, lang/json, lang/vba, lang/markdown, lang/web, editor/tabs, db/schema, db/ui, ai/assistant, ui/commands, ui/chrome, ui/outline, ui/preview |
| db/schema.js | 675 | 59 | core/utils, core/state, lang/types, lang/sql, fs/encoding, fs/project, db/ui, ui/tree |
| db/ui.js | 290 | 12 | core/utils, core/state, core/icons, core/ui, lang/sql, fs/encoding, editor/tabs, db/schema, db/explorer, ai/assistant, ui/outline |
| db/explorer.js | 544 | 40 | core/config, core/utils, core/state, core/icons, core/ui, editor/tabs, db/schema, db/ui, ai/assistant, ai/chats |
| ai/providers.js | 509 | 33 | core/utils |
| ai/assistant.js | 904 | 63 | core/utils, core/state, core/icons, core/ui, lang/types, lang/markdown, fs/encoding, fs/project, editor/tabs, db/schema, db/ui, ai/providers, ai/memory, ai/files, ai/chats, ui/chrome, ui/tree, ui/outline, ui/diff, ui/layout |
| ai/memory.js | 381 | 23 | core/utils, core/state, core/icons, core/ui, lang/types, fs/encoding, fs/project, editor/tabs, ai/providers, ai/assistant, ai/files, git/panel, ui/commands, ui/tree, ui/search |
| ai/files.js | 227 | 18 | core/utils, core/state, core/icons, lang/types, fs/project, editor/tabs, ai/assistant, ai/memory |
| ai/chats.js | 311 | 27 | core/utils, core/state, core/icons, core/ui, fs/encoding, fs/project, editor/tabs, ai/providers, ai/assistant, ai/memory, ui/tree, ui/layout, ui/projects |
| git/github.js | 365 | 38 | core/utils, core/state, core/ui, fs/vfs, fs/project, editor/tabs, ui/tree, ui/projects |
| git/panel.js | 382 | 17 | core/utils, core/state, core/icons, core/ui, lang/types, fs/project, editor/tabs, git/github, ui/diff, ui/layout |
| ui/commands.js | 578 | 29 | core/utils, core/state, core/ui, lang/types, lang/sql, lang/json, lang/vba, lang/markdown, lang/web, fs/project, editor/tabs, db/ui, db/explorer, ai/assistant, ai/memory, ai/chats, git/panel, ui/chrome, ui/tree, ui/search, ui/outline, ui/preview, ui/diff, ui/dialogs, ui/layout, ui/projects, ui/pwa |
| ui/chrome.js | 513 | 26 | core/config, core/utils, core/state, core/icons, core/ui, lang/types, fs/encoding, editor/tabs, db/schema, db/ui, ai/providers, ai/assistant, git/github, git/panel, ui/commands, ui/tree, ui/outline, ui/preview, ui/diff, ui/dialogs, ui/layout, ui/pwa |
| ui/tree.js | 287 | 18 | core/utils, core/state, core/icons, core/ui, lang/types, fs/encoding, fs/project, editor/tabs, ai/assistant, ai/chats, git/panel, ui/commands, ui/chrome, ui/preview, ui/diff, ui/layout, ui/pwa |
| ui/search.js | 196 | 11 | core/utils, core/state, core/icons, lang/types, fs/encoding, fs/project, editor/tabs |
| ui/outline.js | 449 | 34 | core/utils, core/state, core/icons, core/ui, lang/types, lang/sql, lang/json, lang/vba, lang/markdown, lang/web, fs/encoding, fs/project, editor/tabs, db/schema, db/ui, ai/assistant, ui/commands, ui/chrome, ui/preview, ui/layout |
| ui/preview.js | 462 | 41 | core/config, core/utils, core/state, core/icons, core/ui, lang/markdown, lang/web, fs/project, editor/tabs, ui/commands, ui/chrome |
| ui/diff.js | 128 | 11 | core/utils, core/state, core/icons, core/ui, lang/types, fs/encoding |
| ui/dialogs.js | 176 | 8 | core/config, core/utils, core/state, core/icons, core/ui, lang/types, fs/project, editor/providers, ai/providers, ai/assistant, ui/commands, ui/chrome, ui/layout |
| ui/layout.js | 176 | 12 | core/utils, core/state, core/icons, core/ui, lang/types, fs/project, editor/tabs, ai/assistant, git/panel, ui/commands, ui/chrome, ui/tree, ui/search, ui/outline, ui/preview, ui/diff, ui/projects |
| ui/projects.js | 209 | 8 | core/utils, core/state, core/icons, core/ui, core/zip, fs/encoding, fs/vfs, fs/project, fs/templates, editor/tabs, ai/memory, ui/chrome, ui/tree, ui/preview, ui/dialogs |
| ui/pwa.js | 100 | 10 | core/config, core/utils, core/state, core/ui, editor/tabs, ui/commands, ui/layout |
| app.js | 85 | 3 | core/config, core/utils, core/state, core/icons, fs/project, editor/tabs, editor/providers, db/schema, ai/assistant, git/panel, ui/chrome, ui/tree, ui/outline, ui/preview, ui/dialogs, ui/layout, ui/pwa |

(таблица — вывод `npm run map`; «зависит от» — чьи глобальные имена модуль использует)

## Общее состояние (`js/core/state.js`)

- `settings` — настройки пользователя (`DEFAULT_SETTINGS` + сохранённое в `localStorage` `codepad.settings`), сохранение — `saveSettings()`.
- `state` — открытый проект (`state.project`: `{ id, name, kind: 'disk'|'browser', handle, root }`), вкладки `state.tabs`, активная `state.active`, индекс файлов, имена SQL-объектов проекта, собранная веб-страница.
- `editor` — экземпляр Monaco (создаётся в `editor/providers.js` → `createEditor()`).

Свои состояния у подсистем: `ai` (`ai/assistant.js`), `dbState` (`db/schema.js`), `web` (`ui/preview.js`), `pwa` (`ui/pwa.js`), состояние GitHub (`git/github.js`).

### Вкладка

Объект из `editor/tabs.js`: `name`, `path` (в проекте), `handle` (файл на диске или в браузере), `type` (`sql`, `md`, `json`, `vba`, `html`, `css`, `js`, `text`), `lang` (язык Monaco), `model` (модель Monaco), `encoding`, `eol`, `viewMode` (редактор / просмотр / рядом), `analysis` (результат анализа языка), признаки несохранённости и внешних изменений.

## Основные потоки

**Открытие файла:** дерево (`ui/tree.js`) или диалог → `openFileHandle()` (`editor/tabs.js`) → чтение и определение кодировки (`fs/encoding.js`) → тип по расширению (`lang/types.js`: `typeFor`, `monacoLangFor`) → модель Monaco → вкладка → `activateTab()` → панель инструментов типа (`TOOLBARS` в `ui/commands.js`, отрисовка `renderToolbar` в `ui/chrome.js`), структура и проблемы (`ui/outline.js`), просмотр (`ui/preview.js`).

**Анализ и структура:** `analyzeActive()` (`ui/outline.js`) вызывает анализатор языка (`sqlAnalyze`, `vbaAnalyze`, `mdHeadings`, `htmlAnalyze`, `cssAnalyze`, `jsOutline`, разбор JSON) → `tab.analysis` → `renderRightPanel()` рисует структуру и проблемы, маркеры в редакторе.

**Подсказки и форматирование в редакторе:** `editor/providers.js` регистрирует в Monaco автодополнение, форматирование, символы, наведение для каждого языка; для SQL — с учётом схемы БД (`db/`).

**Кодировка VBA:** `tabFixVbaEncoding()` (`editor/tabs.js`) при открытии `.bas/.cls/.frm/.dcm` не в Windows-1251 помечает вкладку изменённой, сохранение переводит файл. **Копирование для VBE:** `vbaCopyVbe` (`ui/commands.js`) узнаёт раскладку по нажатой клавише; VBE читает из буфера ANSI-текст, который Windows делает по раскладке, поэтому при латинской `vbaClipText()` (`fs/encoding.js`) кладёт байты 1251 под видом 1252.

**Сохранение:** `saveTab()` (`editor/tabs.js`) → кодирование (`encodeText`) → запись через `handle` (диск — File System Access API, браузер — `fs/vfs.js`) → обновление дерева и статуса GitHub.

**ИИ:** `aiSend()` (`ai/assistant.js`) собирает контекст (`aiBuildContext`: файл, выделение, вкладки, дерево, схема БД, память `AI/`) → `aiStream()` (`ai/providers.js`) — потоковый запрос к Claude / Gemini / OpenAI-совместимому сервису прямо из браузера → инструменты (`aiToolsets`: `DB_TOOLS`, `PROJECT_TOOLS`, `EDIT_TOOLS`) → правки копятся в карточке изменений (`ai/files.js`) → применение через окно сравнения (`ui/diff.js`).

**GitHub:** `git/github.js` работает с REST API напрямую (дерево, блобы, коммиты) по токену пользователя; `git/panel.js` — вкладка изменений, отправка, получение, публикация с GitHub Pages.

**Установка (PWA):** `manifest.webmanifest` + `sw.js` + `ui/pwa.js`. Service worker: свои файлы — из кэша своей версии (на localhost — сначала сеть), новая версия ставится целиком и ждёт согласия (`pwaWatchUpdate`), CDN — «сначала кэш». `pwaInit()` регистрирует его (только http/https), ловит `beforeinstallprompt` для кнопки «Установить», принимает файлы из «Открыть с помощью» (`launchQueue`) и ярлыки `?new=sql|md`. На узком экране панели проекта и структуры выезжают поверх редактора.

**Ввод и строки:** `typingInit`, `marksInit`, `macroInit`, `sideInit` вызываются из `createEditor()`. `editor/typing.js` решает, что дописать при вводе, по чистым функциям `lang/smart.js`; команды строк (`ui/text-tools.js`) применяют функции `lang/text-ops.js` через `textApplyLines()`. Макрос пишет команды Monaco (обёртка `executeCommand`) и команды CodePad (`macroOnCmd` из `runCmd`).

**Чистый лист:** `init()` → `restoreUntitled()` → `openBlank()`: пустая безымянная вкладка уступает место первому открытому файлу (`tabIsBlank`, `tabDrop`).

**Markdown:** одна модель Monaco, четыре вида. «Живой» (`ui/md-live.js`) делит текст на блоки (`mdBlocks` из `lang/md-edit.js`), показывает их оформленными; щелчок открывает поле с исходным текстом блока, правка уходит в модель наименьшей заменой (`mdMinEdit`) — отмена, сохранение и черновики общие. `ui/md-assist.js` — общее оформление HTML (`mdHydrate`), формулы, ссылки `[[…]]`, вставка картинок. Любой HTML из Markdown проходит `mdClean()` (`lang/markdown.js`): без форм, полей и кнопок, стили и классы — по списку разрешённых.

**Диаграммы Mermaid:** `renderMermaid()` (`ui/preview.js`) рисует в скрытом `iframe` с `sandbox="allow-scripts"`: библиотека получает текст из файла, а он может быть чужим. Обратно приходит SVG и показывается картинкой.

**Подсветка:** грамматики — `lang/syntax-grammar.js` (T-SQL, VBA, Markdown и др.), категории, темы и правила — `lang/syntax.js` (без DOM), применение к Monaco, highlight.js и экспорту, окно настройки — `ui/syntax-themes.js`. Код вне редактора красить через `syntaxPaintCode()` / `syntaxCodeHtml()`, чтобы цвета совпадали.

**Телефон:** `mobileInit()` (`ui/mobile.js`) при узком экране ставит `body.phone`, строит нижнюю навигацию и ряд клавиш; `showMenu()` и `openModal()` показываются листом снизу (`uiSheetMode()`).

**Обучение:** уроки `TOUR_LESSONS` (`ui/tour.js`): шаг — цель (селектор), текст, проверка `done()`.

## Точки расширения

| Что добавить | Где |
|---|---|
| Тип файла / язык | `lang/types.js` (`TYPES`, `EXT_TYPE`, `langToType`, `fenceLang`, `fileDefaults`), `css/theme.css` (`--c-<тип>` в трёх темах), `lang/<язык>.js`, `ui/outline.js`, `ui/commands.js` (`TOOLBARS`, `new<Тип>`), `ui/chrome.js` (`newFileMenuItems`), `editor/providers.js`, `ai/assistant.js` (`AI_QUICK`), `manifest.webmanifest` (`file_handlers`), тесты — скилл `codepad-add-language` |
| Команда, кнопка, меню, клавиши | `ui/commands.js` (`cmd`, `TOOLBARS`), `ui/chrome.js` (`MENUS`, `KEYMAP`, `buildMainToolbar`) — скилл `codepad-add-command` |
| ИИ-провайдер, модели | `ai/providers.js` (`AI_PROVIDERS`, ветки по `proto` в `aiStream`) — скилл `codepad-add-ai-provider` |
| Инструмент для ИИ | массив описаний инструментов + функция выполнения, подключение в `aiToolsets()` (`ai/assistant.js`) |
| Шаблон проекта | `fs/templates.js` (`PROJECT_TEMPLATES`) |
| Настройка | `DEFAULT_SETTINGS` (`core/state.js`), окно настроек (`ui/dialogs.js`) |
| Иконка | `ICONS` (`core/icons.js`), контурные 24×24 в стиле Lucide |
| Тема подсветки, категория цвета | `lang/syntax.js` (готовые темы, категории), грамматика — `lang/syntax-grammar.js` |
| Тема | `css/theme.css` — блоки `[data-theme="…"]`, `applyTheme` (`ui/chrome.js`), `cycleTheme` |

## Хранилища

- `localStorage`, ключи с префиксом `codepad.`: `settings`, `ai` (настройки ИИ), `aiKeys` (ключи, если «Запомнить ключ»), `aiMode`, `ghToken`, `ghUser`, `dbList`, `dbActive`, `lastProject`, `untitledN` и др. `sessionStorage` — ключи «до закрытия вкладки».
- IndexedDB `codepad` (`IDB` в `core/utils.js`): недавние проекты (`recent`), безымянные вкладки и черновики (`untitled`, `draft:…`), схемы и заметки БД (`dbschema:<база>`, `dbnotes:<база>`), чаты вне проекта (`aichats`, `aichat:g:…`). Проекты в браузере — `fs/vfs.js`.
- В проекте пользователя — папка `AI/`: `instructions.md`, `buffer.md`, `decisions.md`, `glossary.md`, `plan.md`, `db/` (схема и заметки), `chats/` (история, в `.gitignore`).
- Кэш service worker: `codepad-shell-<версия>-<сборка>` (файлы CodePad), `codepad-cdn-v1` (библиотеки CDN).

## Проверки

| Что | Где | Запуск |
|---|---|---|
| Архитектура: подключение, имена, порядок загрузки, слои, версии, PWA | `tools/check.js` | `npm run check` |
| Логика языков, кодировок, ZIP, схемы БД, правок ИИ | `tests/unit.test.js` | `npm test` |
| Строки, умный ввод, подсветка, Markdown | `tests/text.test.js`, `tests/syntax.test.js`, `tests/markdown.test.js` | `npm test` |
| Запуск всего приложения и однофайловой версии в jsdom | `tests/smoke.test.js` | `npm test` (после `npm run build`) |
| Настройки Claude Code: JSON, хуки, команды, агенты, скиллы, правила | `tests/claude.test.js` | `npm test` |

В CI (`.github/workflows/pages.yml`) всё это идёт перед публикацией; на pull request — без публикации.
