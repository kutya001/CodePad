---
name: codepad-add-language
description: Добавить в CodePad новый тип файла или язык (например, Python, YAML, PowerShell, XML) с подсветкой, цветом, панелью инструментов, структурой, подсказками и тестами. Используй, когда просят «поддержку .xxx», «новый язык», «инструменты для файлов …».
---

# Новый тип файла в CodePad

Сначала прочитай `CLAUDE.md`, `.claude/rules/architecture.md`, `.claude/rules/code-style.md` и раздел «Точки расширения» в `docs/ARCHITECTURE.md`. Ниже `xx` — id нового типа (коротко, латиницей: `py`, `yaml`, `ps`).

## 0. Решить объём

- **Только подсветка** (Monaco уже знает язык, своих инструментов не нужно): достаточно добавить расширение в `EXT_MONACO` и подпись в `MONACO_LABEL` (`js/lang/types.js`). Файл откроется как тип `text` с подсветкой. На этом всё — дальше шаг 7.
- **Полноценный тип** (свой цвет, панель инструментов, структура, проверки) — все шаги.

## 1. Тип и расширения — `js/lang/types.js`

- `TYPES.xx = { id: 'xx', label: 'Название', badge: 'XX', monaco: '<язык Monaco>', color: '--c-xx', tools: 'Инструменты …' }`
- `EXT_TYPE`: все расширения → `'xx'` (и убрать их из `EXT_MONACO`, если были).
- `langToType` и `fenceLang`: соответствие языка Monaco ↔ типа (для блоков кода в Markdown и ответах ИИ).
- `fileDefaults`: кодировка и конец строки по умолчанию, если отличаются (как у VBA: Windows-1251 и CRLF).
- Если Monaco не знает язык — зарегистрировать его так же, как `vba` (`monaco.languages.register` + токенизатор `setMonarchTokensProvider` рядом с ним).

## 2. Цвет — `css/theme.css`

`--c-xx` в **трёх** темах (тёмная, светлая, классическая) — рядом с `--c-sql`. Цвет должен отличаться от соседних типов и читаться на фоне.

## 3. Логика без DOM — `js/lang/xx.js`

Новый файл со своим заголовком. Чистые функции с префиксом `xx`: `xxAnalyze(text)` → `{ outline: [...], problems: [{ line, col, msg, level }] , ... }`, `xxFormat(text, opts)` и т. п. Никакого `document`, `editor`, `state` вне функций (слой `lang` проверяется).

- Подключить в `index.html` в блоке «языки» после `web.js`.
- Добавить в `HEADLESS` в `tests/load.js` и написать тесты в `tests/unit.test.js` (форматирование, анализ, ошибки).

## 4. Структура и проблемы — `js/ui/outline.js`

- В `analyzeActive()` — ветка `t.type === 'xx'` → `a = xxAnalyze(text)`.
- В `renderRightPanel()` — ветка → `renderXxOutline(t, a, frag)` (по образцу `renderVbaOutline`: список с переходом к строке).
- Проблемы — в общем формате, чтобы попали в счётчик строки состояния и маркеры редактора.

## 5. Команды и панель — `js/ui/commands.js`, `js/ui/chrome.js`

- `cmd('newXx', 'Новый … файл', () => newUntitled('xx'))` и команды инструментов (`cmd('xxFormat', …, { needsTab: true })`).
- `TOOLBARS.xx = [...]` — кнопки панели типа (образец — `TOOLBARS.vba`); первая важная кнопка с `show: true` и подписью.
- `newFileMenuItems()` в `js/ui/chrome.js` — пункт «Новый файл».
- Подробно про команды — скилл `codepad-add-command`.

## 6. Редактор и ИИ

- `js/editor/providers.js`: форматирование документа (`registerDocumentFormattingEditProvider`), сниппеты/подсказки, символы — по образцу VBA.
- `js/ai/assistant.js`: быстрые запросы `AI_QUICK.xx` (3–5 типовых просьб).
- Содержимое нового пустого файла — `initialContentFor()` в `js/fs/project.js`, если нужно.

## 7. Установка, тесты, документация

- `manifest.webmanifest` → `file_handlers` → `accept`: расширения, чтобы установленное приложение открывало такие файлы.
- `tests/smoke.test.js`: добавить `newXx` в список команд и `'xx'` в ожидаемые типы вкладок.
- `README.md` (возможности, структура), `docs/ARCHITECTURE.md` при изменении потоков.
- `npm run verify` — всё зелёное. Открыть `npm start` → http://localhost:8080, создать файл нового типа, проверить цвет, панель, структуру, форматирование (если есть браузер).
