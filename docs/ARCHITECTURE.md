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
design     визуальный конструктор HTML: модель страницы, холст, свойства, блоки, темы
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
| core/config.js | 15 | 8 | — |
| core/utils.js | 157 | 29 | — |
| core/state.js | 39 | 7 | core/utils |
| core/icons.js | 130 | 3 | — |
| core/ui.js | 296 | 20 | core/utils, core/state, core/icons, ui/tree |
| core/zip.js | 129 | 1 | — |
| lang/types.js | 190 | 24 | core/utils, core/state, lang/syntax |
| lang/syntax-grammar.js | 526 | 13 | lang/types |
| lang/syntax.js | 520 | 38 | core/utils, core/state, lang/syntax-grammar |
| lang/sql.js | 854 | 27 | lang/types |
| lang/json.js | 266 | 10 | — |
| lang/vba.js | 218 | 12 | — |
| lang/xml.js | 101 | 6 | — |
| lang/vba-links.js | 409 | 21 | core/utils, lang/vba, lang/xml |
| lang/ribbon.js | 171 | 31 | lang/xml, lang/vba-links |
| lang/vba-rename.js | 95 | 8 | lang/vba, lang/xml, lang/vba-links, lang/ribbon |
| lang/text-ops.js | 167 | 24 | core/utils |
| lang/table.js | 85 | 10 | — |
| lang/smart.js | 208 | 19 | — |
| lang/markdown.js | 308 | 32 | core/utils |
| lang/md-edit.js | 730 | 53 | core/utils, lang/markdown |
| lang/web.js | 435 | 22 | core/utils |
| fs/encoding.js | 143 | 16 | core/utils |
| fs/ovba.js | 535 | 27 | core/utils, fs/encoding |
| fs/office.js | 258 | 36 | core/utils, core/zip, lang/xml, fs/encoding, fs/ovba |
| fs/vfs.js | 211 | 1 | core/utils |
| fs/project.js | 284 | 31 | core/utils, core/state, core/ui, core/zip, lang/sql, fs/encoding, fs/vfs, editor/tabs, db/schema, ai/assistant, ai/chats, git/panel, ui/commands, ui/chrome, ui/tree, ui/preview, ui/dialogs, ui/layout, ui/addin |
| fs/templates.js | 259 | 2 | lang/types, fs/encoding |
| editor/tabs.js | 661 | 54 | core/utils, core/state, core/icons, core/ui, lang/types, lang/smart, lang/md-edit, fs/encoding, fs/office, fs/project, editor/marks, editor/split, ai/assistant, git/panel, design/designer, ui/commands, ui/chrome, ui/tree, ui/outline, ui/preview, ui/md-live, ui/diff, ui/dialogs, ui/history, ui/npp, ui/addin |
| editor/providers.js | 245 | 7 | core/config, core/utils, core/state, core/ui, lang/types, lang/sql, lang/json, lang/vba, lang/markdown, lang/web, editor/tabs, editor/typing, editor/marks, editor/macro, editor/split, db/schema, db/ui, ai/assistant, ui/commands, ui/chrome, ui/outline, ui/preview, ui/md-assist |
| editor/typing.js | 166 | 9 | core/utils, core/state, lang/types, lang/smart, fs/project, editor/tabs, ui/commands |
| editor/marks.js | 87 | 14 | core/state, core/ui, editor/tabs, ui/commands, ui/chrome |
| editor/macro.js | 122 | 11 | core/utils, core/state, core/ui, editor/tabs, ui/commands, ui/chrome |
| editor/split.js | 96 | 11 | core/utils, core/state, core/icons, core/ui, lang/types, editor/tabs, editor/providers, ui/commands, ui/preview |
| db/schema.js | 675 | 59 | core/utils, core/state, lang/types, lang/sql, fs/encoding, fs/project, db/ui, ui/tree |
| db/ui.js | 290 | 12 | core/utils, core/state, core/icons, core/ui, lang/sql, fs/encoding, editor/tabs, db/schema, db/explorer, ai/assistant, ui/outline |
| db/explorer.js | 544 | 40 | core/config, core/utils, core/state, core/icons, core/ui, editor/tabs, db/schema, db/ui, ai/assistant, ai/chats |
| ai/providers.js | 509 | 33 | core/utils |
| ai/assistant.js | 918 | 64 | core/utils, core/state, core/icons, core/ui, lang/types, lang/markdown, fs/encoding, fs/project, editor/tabs, db/schema, db/ui, ai/providers, ai/memory, ai/files, ai/chats, ui/chrome, ui/tree, ui/outline, ui/syntax-themes, ui/diff, ui/layout |
| ai/memory.js | 381 | 23 | core/utils, core/state, core/icons, core/ui, lang/types, fs/encoding, fs/project, editor/tabs, ai/providers, ai/assistant, ai/files, git/panel, ui/commands, ui/tree, ui/search |
| ai/files.js | 233 | 18 | core/utils, core/state, core/icons, core/ui, lang/types, fs/project, editor/tabs, ai/assistant, ai/memory |
| ai/chats.js | 317 | 28 | core/utils, core/state, core/icons, core/ui, fs/encoding, fs/project, editor/tabs, ai/providers, ai/assistant, ai/memory, ui/tree, ui/layout, ui/projects |
| git/github.js | 388 | 40 | core/utils, core/state, core/ui, fs/vfs, fs/project, editor/tabs, ui/tree, ui/projects |
| git/panel.js | 383 | 17 | core/utils, core/state, core/icons, core/ui, lang/types, fs/project, editor/tabs, git/github, ui/diff, ui/layout |
| design/model.js | 795 | 79 | lang/web |
| design/kit.js | 287 | 18 | core/icons |
| design/blocks.js | 560 | 14 | design/model, design/kit |
| design/pages.js | 139 | 4 | design/model, design/kit, design/blocks |
| design/frame.js | 523 | 1 | — |
| design/canvas.js | 351 | 48 | core/utils, core/state, core/icons, core/ui, lang/web, design/model, design/kit, design/blocks, design/frame, design/props, design/designer, ui/chrome, ui/preview, ui/layout |
| design/props.js | 427 | 52 | core/utils, core/state, core/icons, core/ui, fs/project, design/model, design/kit, design/canvas, design/panels, design/designer, ui/chrome |
| design/panels.js | 247 | 26 | core/utils, core/state, core/icons, core/ui, editor/tabs, design/model, design/kit, design/blocks, design/pages, design/canvas, design/props, design/designer, ui/commands |
| design/designer.js | 210 | 22 | core/utils, core/state, core/icons, core/ui, ai/assistant, design/model, design/blocks, design/canvas, design/props, design/panels, ui/commands, ui/chrome, ui/preview, ui/layout |
| ui/commands.js | 638 | 35 | core/utils, core/state, core/ui, lang/types, lang/sql, lang/json, lang/vba, lang/markdown, lang/md-edit, lang/web, fs/encoding, fs/project, editor/tabs, editor/macro, editor/split, db/ui, db/explorer, ai/assistant, ai/memory, ai/chats, git/panel, ui/text-tools, ui/chrome, ui/tree, ui/search, ui/outline, ui/preview, ui/md-live, ui/diff, ui/dialogs, ui/layout, ui/projects, ui/addin, ui/pwa |
| ui/text-tools.js | 288 | 12 | core/utils, core/state, core/icons, core/ui, lang/types, lang/text-ops, fs/encoding, editor/tabs, editor/marks, editor/macro, editor/split, ui/commands, ui/chrome, ui/preview, ui/md-live, ui/dialogs, ui/layout, ui/addin, ui/mobile |
| ui/chrome.js | 653 | 38 | core/config, core/utils, core/state, core/icons, core/ui, lang/types, lang/md-edit, lang/web, fs/encoding, editor/tabs, editor/providers, editor/marks, editor/macro, editor/split, db/schema, db/ui, ai/providers, ai/assistant, git/github, git/panel, ui/commands, ui/text-tools, ui/tree, ui/outline, ui/preview, ui/syntax-themes, ui/diff, ui/dialogs, ui/layout, ui/history, ui/keys, ui/npp, ui/addin, ui/addin-dock, ui/pwa, ui/mobile |
| ui/tree.js | 305 | 19 | core/utils, core/state, core/icons, core/ui, lang/types, fs/encoding, fs/project, editor/tabs, ai/assistant, ai/chats, git/panel, ui/commands, ui/chrome, ui/preview, ui/diff, ui/layout, ui/history, ui/addin, ui/addin-dock, ui/pwa |
| ui/search.js | 289 | 17 | core/utils, core/state, core/icons, core/ui, lang/types, fs/encoding, fs/project, editor/tabs, git/panel, ui/commands, ui/chrome |
| ui/outline.js | 455 | 36 | core/utils, core/state, core/icons, core/ui, lang/types, lang/sql, lang/json, lang/vba, lang/markdown, lang/web, fs/encoding, fs/project, editor/tabs, db/schema, db/ui, ai/assistant, ui/commands, ui/chrome, ui/preview, ui/md-live, ui/layout |
| ui/preview.js | 574 | 49 | core/config, core/utils, core/state, core/icons, core/ui, lang/markdown, lang/md-edit, lang/web, fs/project, editor/tabs, editor/split, design/designer, ui/commands, ui/chrome, ui/md-assist, ui/md-live, ui/syntax-themes |
| ui/md-assist.js | 347 | 21 | core/config, core/utils, core/state, core/icons, core/ui, lang/markdown, lang/md-edit, lang/web, fs/project, editor/tabs, ui/commands, ui/tree, ui/preview, ui/md-live, ui/syntax-themes, ui/diff |
| ui/md-live.js | 1360 | 128 | core/utils, core/state, core/icons, core/ui, lang/markdown, lang/md-edit, ui/commands, ui/preview, ui/md-assist, ui/syntax-themes, ui/diff |
| ui/syntax-themes.js | 352 | 21 | core/utils, core/state, core/icons, core/ui, lang/syntax, ui/commands, ui/chrome, ui/preview |
| ui/diff.js | 130 | 12 | core/utils, core/state, core/icons, core/ui, lang/types, fs/encoding |
| ui/dialogs.js | 197 | 8 | core/config, core/utils, core/state, core/icons, core/ui, lang/types, fs/project, editor/providers, ai/providers, ai/assistant, ui/commands, ui/chrome, ui/layout, ui/history, ui/keys |
| ui/layout.js | 195 | 14 | core/utils, core/state, core/icons, core/ui, lang/types, fs/project, editor/tabs, ai/assistant, git/panel, ui/commands, ui/chrome, ui/tree, ui/search, ui/outline, ui/preview, ui/md-assist, ui/diff, ui/projects |
| ui/history.js | 104 | 18 | core/utils, core/state, core/ui, lang/types, fs/project, editor/tabs, ui/commands, ui/chrome, ui/diff |
| ui/results.js | 65 | 9 | core/utils, core/state, core/icons, core/ui, editor/tabs, ui/commands, ui/search |
| ui/keys.js | 61 | 6 | core/utils, core/state, core/icons, core/ui, ui/commands, ui/chrome, ui/layout |
| ui/table-view.js | 40 | 1 | core/utils, core/state, core/ui, lang/table, editor/tabs, ui/commands, ui/text-tools, ui/chrome |
| ui/npp.js | 183 | 20 | core/utils, core/state, core/icons, core/ui, fs/encoding, fs/project, editor/tabs, editor/marks, ui/commands, ui/text-tools, ui/chrome, ui/tree, ui/search, ui/history, ui/results |
| ui/projects.js | 209 | 8 | core/utils, core/state, core/icons, core/ui, core/zip, fs/encoding, fs/vfs, fs/project, fs/templates, editor/tabs, ai/memory, ui/chrome, ui/tree, ui/preview, ui/dialogs |
| ui/addin.js | 824 | 79 | core/utils, core/state, core/icons, core/ui, core/zip, lang/xml, lang/vba-links, lang/ribbon, fs/encoding, fs/ovba, fs/office, fs/vfs, fs/project, editor/tabs, ui/commands, ui/chrome, ui/tree, ui/projects, ui/addin-dock, ui/addin-tools, ui/pwa |
| ui/addin-dock.js | 487 | 58 | core/utils, core/state, core/ui, lang/vba-links, lang/ribbon, fs/encoding, fs/office, fs/project, editor/tabs, ui/commands, ui/chrome, ui/tree, ui/layout, ui/addin, ui/addin-tools, ui/pwa |
| ui/addin-tools.js | 193 | 17 | core/utils, core/state, core/icons, core/ui, lang/vba-links, lang/ribbon, lang/vba-rename, fs/encoding, fs/office, fs/project, editor/tabs, ui/commands, ui/chrome, ui/tree, ui/layout, ui/addin, ui/addin-dock |
| ui/pwa.js | 129 | 11 | core/config, core/utils, core/state, core/ui, editor/tabs, ui/commands, ui/layout |
| ui/mobile.js | 142 | 9 | core/utils, core/state, core/icons, core/ui, lang/types, editor/tabs, ui/commands, ui/chrome, ui/md-live |
| ui/tour.js | 191 | 17 | core/utils, core/state, core/icons, core/ui, editor/tabs, design/canvas, design/designer, ui/commands, ui/chrome, ui/layout |
| app.js | 95 | 3 | core/config, core/utils, core/state, core/icons, fs/project, editor/tabs, editor/providers, db/schema, ai/assistant, git/panel, design/designer, ui/commands, ui/text-tools, ui/chrome, ui/tree, ui/outline, ui/preview, ui/md-live, ui/syntax-themes, ui/layout, ui/npp, ui/addin, ui/pwa, ui/mobile, ui/tour |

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

**Конструктор HTML:** `designShow()` (`design/designer.js`) при режиме вкладки `design`. Текст вкладки разбирается с точными позициями (`design/model.js`), правки — точечные замены в модели Monaco одной отменой. Холст — `iframe` без `allow-same-origin`, скрипты страницы в нём запрещены; «Проверить» запускает их в отдельной песочнице. Подробно — [DESIGNER.md](DESIGNER.md).

**Подсветка:** грамматики — `lang/syntax-grammar.js` (T-SQL, VBA, Markdown и др.), категории, темы и правила — `lang/syntax.js` (без DOM), применение к Monaco, highlight.js и экспорту, окно настройки — `ui/syntax-themes.js`. Код вне редактора красить через `syntaxPaintCode()` / `syntaxCodeHtml()`, чтобы цвета совпадали.

**Телефон:** `mobileInit()` (`ui/mobile.js`) при узком экране ставит `body.phone`, строит нижнюю навигацию и ряд клавиш; `showMenu()` и `openModal()` показываются листом снизу (`uiSheetMode()`).

**Надстройка Office:** `openFileHandle()` отдаёт `.xlam/.xlsm/…` в `addinOpenFile()` (`ui/addin.js`) → `officeSplit()` (`fs/office.js`) раскладывает ZIP, `vbaProjectRead()` (`fs/ovba.js`: контейнер OLE, сжатие MS-OVBA, разметка форм) — модули → проект с папками `Макросы/`, `Лента/`, `Пакет/`, `Исходник/` и паспортом `addin.json`, по которому проект узнаётся (`addinOnProjectChange`).
- *Связи:* `vbaLinks()` (`lang/vba-links.js`, без DOM) по модулям, XML ленты и частям листов строит граф `{nodes, edges, problems}`; окно рисует его через `vlNeighbors` и `vlModuleMap`.
- *Лента + код:* `adkShow()` (`ui/addin-dock.js`) ставит панель над редактором, список модулей слева. Элемент ленты задаётся путём (номера детей от корня). `adkEdit(fn)` берёт текст XML из вкладки, меняет его чистой функцией `lang/ribbon.js` (`ribSet`, `ribAdd`, `ribMove`, `ribCopy`, `ribRemove` — остальной текст не трогают), вносит в модель Monaco одной отменой и сохраняет. `adnSoft()` пересчитывает связи по открытым вкладкам, `adkFiles()` — после изменения файлов проекта. Ключи `localStorage`: `adnDock` (открывать ли панель), `adnDockHR` и `adnDockHF` (высота для ленты и форм). Вкладки, открытые самой панелью, помечены `tab.quiet` и в полосе вкладок не видны.
- *Сохранение как документа:* команда `save` в проекте надстройки зовёт `addinSave()`: вкладки → `addinBuild(true)` → `adnWriteBack()` (резерв, запись, новая точка отсчёта). `adnWatch()` при возврате в окно сверяет время файла; `adnMerge()` забирает правки из Excel и сохраняет вместе. Состояние — `adn.rec` (`addin:<id>`: `handle`, `lm`, `dirty`, `at`).
- *Меню, мастер кнопки, цепочка, ошибки:* `ui/addin-tools.js`. Переименование — `vbaRename()` (`lang/vba-rename.js`) по точным местам `refs` из `vbaLinks()`; исправления ошибок — поля `stub` и `fix` у проблем.
- *Сборка:* `officeBuild()` берёт исходник за основу и меняет только отличия. Модули не менялись — `vbaProject.bin` остаётся байт в байт. Менялись — пишется исходный текст модулей, кэш компиляции (`__SRP_*`, `_VBA_PROJECT`) сбрасывается, и код компилирует сам Office. Пароль проекта не трогаем, подпись макросов снимаем с предупреждением; связи ленты и картинок прописываются сами (`officeFixRibbon`).
- *Обновление из файла:* `officeMerge()` — трёхсторонняя сверка: общий предок, проект, новый файл. Предка выбирает `officePickBase()` среди `Исходник/` и резервных копий: собранный файл могли скачать, но не поставить. Модули сопоставляются по `VB_Name`; служебные части (`officeIsService`) всегда из файла.
- *Порядок записи:* сначала копия в `Исходник/Резерв/`, потом файл пользователя, потом `Пакет/`, последним — `Исходник/` (`adnWriteBack`, `adnDelivered`). Без копии файл не трогаем.
- Файл чужой и недоверенный: разбор — с проверкой границ, в интерфейс — только `textContent`/`escHtml`.

**Сохранность правок:** `saveTab()` сначала сверяет файл на диске (`checkExternal`), запоминает версию текста до записи — набранное во время записи остаётся несохранённым; автосохранение чужие изменения не затирает. Черновик отдельного файла хранится по номеру файла (`tab.fileId` из `recentTouch`), а не по имени. Пока идёт запись надстройки (`adn.hold`) или обмен с GitHub (`git.busy`), проект не закрывается.

**Как в Notepad++:** `ui/results.js` — «Найти всё», `ui/history.js` — версии (`histAdd` из `markSaved`, прореживание `histThin`) и недавние файлы, `ui/keys.js` — свои клавиши (`settings.keys` поверх `KEYMAP` в `keysRebuild`), `ui/table-view.js` + `lang/table.js` — CSV, `ui/npp.js` — остальное (`nppInit` из `init`).

**Обучение:** уроки `TOUR_LESSONS` (`ui/tour.js`): шаг — цель (селектор), текст, проверка `done()`.

## Точки расширения

| Что добавить | Где |
|---|---|
| Тип файла / язык | `lang/types.js` (`TYPES`, `EXT_TYPE`, `langToType`, `fenceLang`, `fileDefaults`), `css/theme.css` (`--c-<тип>` в трёх темах), `lang/<язык>.js`, `ui/outline.js`, `ui/commands.js` (`TOOLBARS`, `new<Тип>`), `ui/chrome.js` (`newFileMenuItems`), `editor/providers.js`, `ai/assistant.js` (`AI_QUICK`), `manifest.webmanifest` (`file_handlers`), тесты — скилл `codepad-add-language` |
| Команда, кнопка, меню, клавиши | `ui/commands.js` (`cmd`, `TOOLBARS`), `ui/chrome.js` (`MENUS`, `KEYMAP`, `buildMainToolbar`) — скилл `codepad-add-command` |
| ИИ-провайдер, модели | `ai/providers.js` (`AI_PROVIDERS`, ветки по `proto` в `aiStream`) — скилл `codepad-add-ai-provider` |
| Инструмент для ИИ | массив описаний инструментов + функция выполнения, подключение в `aiToolsets()` (`ai/assistant.js`) |
| Блок, секция, тема, готовая страница конструктора | `design/blocks.js`, `design/kit.js`, `design/pages.js` — [DESIGNER.md](DESIGNER.md) |
| Шаблон проекта | `fs/templates.js` (`PROJECT_TEMPLATES`) |
| Свойство или вид элемента ленты | `lang/ribbon.js`: `RIB_PROPS`, `RIB_IN`, `RIB_NEW`; подпись свойства — `ADK_NAME`, значок Office — `ADK_MSO` в `ui/addin-dock.js` |
| Проверка надстройки, вид связи | `lang/vba-links.js` (`problems`, `VL_EDGE`), параметры обработчиков ленты — `ribbonArgs` |
| Настройка | `DEFAULT_SETTINGS` (`core/state.js`), окно настроек (`ui/dialogs.js`) |
| Иконка | `ICONS` (`core/icons.js`), контурные 24×24 в стиле Lucide |
| Тема подсветки, категория цвета | `lang/syntax.js` (готовые темы, категории), грамматика — `lang/syntax-grammar.js` |
| Тема | `css/theme.css` — блоки `[data-theme="…"]`, `applyTheme` (`ui/chrome.js`), `cycleTheme` |

## Хранилища

- `localStorage`, ключи с префиксом `codepad.`: `settings`, `ai` (настройки ИИ), `aiKeys` (ключи, если «Запомнить ключ»), `aiMode`, `ghToken`, `ghUser`, `dbList`, `dbActive`, `lastProject`, `untitledN` и др. `sessionStorage` — ключи «до закрытия вкладки».
- IndexedDB `codepad` (`IDB` в `core/utils.js`): недавние проекты (`recent`), безымянные вкладки и черновики (`untitled`, `draft:…`), схемы и заметки БД (`dbschema:<база>`, `dbnotes:<база>`), чаты вне проекта (`aichats`, `aichat:g:…`). Файл надстройки, из которой разложен проект, — `addin:<id проекта>`. История версий — `hist:p:<проект>:<путь>`, `hist:f:<файл>`, список `histIndex`; недавние файлы — `recentFiles`, сеансы — `sessions`. Проекты в браузере — `fs/vfs.js`.
- В проекте пользователя — папка `AI/`: `instructions.md`, `buffer.md`, `decisions.md`, `glossary.md`, `plan.md`, `db/` (схема и заметки), `chats/` (история, в `.gitignore`).
- Кэш service worker: `codepad-shell-<версия>-<сборка>` (файлы CodePad), `codepad-cdn-v1` (библиотеки CDN).

## Проверки

| Что | Где | Запуск |
|---|---|---|
| Архитектура: подключение, имена, порядок загрузки, слои, версии, PWA | `tools/check.js` | `npm run check` |
| Логика языков, кодировок, ZIP, схемы БД, правок ИИ | `tests/unit.test.js` | `npm test` |
| Строки, умный ввод, подсветка, Markdown, конструктор | `tests/text.test.js`, `tests/syntax.test.js`, `tests/markdown.test.js`, `tests/design.test.js` | `npm test` |
| Надстройки: OLE, VBA, разложение и сборка, XML, связи | `tests/addin.test.js`, образцы `tests/fixtures/` | `npm test` |
| Запуск всего приложения и однофайловой версии в jsdom | `tests/smoke.test.js` | `npm test` (после `npm run build`) |
| Настройки Claude Code: JSON, хуки, команды, агенты, скиллы, правила | `tests/claude.test.js` | `npm test` |

В CI (`.github/workflows/pages.yml`) всё это идёт перед публикацией; на pull request — без публикации.
