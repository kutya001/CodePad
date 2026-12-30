# CodePad

Редактор кода в браузере в духе Notepad++: SQL (T-SQL), VBA, JSON, Markdown, HTML/CSS/JS; проекты (папка на диске или в браузере), GitHub без git, схема MS SQL, ИИ-помощник на ключе пользователя. Устанавливается как приложение (PWA). Сайт — https://kutya001.github.io/CodePad/ (GitHub Pages), однофайловая версия — `CodePad.html`.

## Стек и главные ограничения

- Обычные HTML, CSS и JS **без сборщика и фреймворков**. Модули — `<script>` в `index.html` с **общей глобальной областью**, подключаются слоями: `core → lang → fs → editor → db → ai → git → design → ui → app`.
- Библиотеки браузера — только с CDN jsDelivr с точной версией (Monaco 0.52.2, marked, DOMPurify, highlight.js, sql-formatter…). npm — только для проверок и тестов.
- Интерфейс, комментарии, сообщения, документы — **на русском**. Пользователи — аналитики и разработчики в Кыргызстане (MS SQL, Excel/VBA, Windows-1251).
- Целевые браузеры — Chrome и Edge. Ключи ИИ и токен GitHub живут только в браузере пользователя; никаких своих серверов.
- Данные пользователя (`codepad.settings`, IndexedDB, папка `AI/` в проектах) — меняются только с миграцией.

## Команды

```bash
npm ci              # один раз: зависимости для проверок и тестов
npm run verify      # check + build + test — перед каждым коммитом
npm run check       # проверка архитектуры (tools/check.js)
npm test            # логика, запуск приложения в jsdom, настройки .claude
npm run build       # dist/CodePad.html
npm run map         # карта зависимостей модулей
npm start           # http://localhost:8080
```

## Где что лежит

| Что | Где |
|---|---|
| Устройство, слои, потоки, точки расширения | `docs/ARCHITECTURE.md` |
| Конструктор HTML: устройство, как добавить блок или страницу | `docs/DESIGNER.md` |
| План улучшений | `docs/ROADMAP.md` |
| Правила по темам (подгружаются для своих файлов) | `.claude/rules/`: `architecture`, `code-style`, `testing`, `security`, `pwa-release`, `docs` |
| Пошаговые сценарии | `.claude/skills/`: `codepad-add-language`, `codepad-add-command`, `codepad-add-ai-provider`, `codepad-new-module`, `codepad-release` |
| Свои команды | `.claude/commands/`: `/review`, `/verify`, `/fix-issue <номер>`, `/new-language <язык>`, `/roadmap [пункт]`, `/release [версия]` |
| Субагенты | `.claude/agents/`: `code-reviewer`, `security-auditor`, `test-writer` |
| Хуки | `.claude/hooks/`: `validate-bash.js` (опасные команды), `protect-files.js` (сборка, зависимости, секреты), `check-on-edit.js` (проверка архитектуры и тестов после правки) |
| Права и подключение хуков | `.claude/settings.json` |
| MCP | `.mcp.json`: `playwright` — настоящий браузер, чтобы открыть CodePad и проверить сценарий |
| Личное (не в git) | `CLAUDE.local.md`, `.claude/settings.local.json` |

## Как работать

- Перед правкой прочитай нужные правила в `.claude/rules/` и подходящий скилл.
- Действия пользователя — команды `cmd(id, …)` в `js/ui/commands.js`; новые глобальные имена — с префиксом модуля; логика без DOM — в `js/lang/` с тестами.
- Новый файл, тип, окно — подключить в `index.html` в своём слое и добавить в тесты; изменилось устройство — обновить `docs/ARCHITECTURE.md` и «Структуру» в `README.md`.
- Версия — в трёх местах сразу: `js/core/config.js`, `package.json`, `sw.js`.
- Работа — в ветке, в `main` только через PR с зелёными проверками. Владелец разрешил сливать PR самому после зелёного CI (push в `main` сразу публикует сайт).
