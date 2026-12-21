#!/usr/bin/env node
/* PreToolUse (Bash): не даёт выполнить опасные команды в репозитории CodePad.
   Код 2 — команда не выполняется, причина уходит модели. */
'use strict';
const { readEvent, block } = require('./lib');

const ev = readEvent();
const cmd = String((ev.tool_input && ev.tool_input.command) || '');
const RULES = [
  [/\bgit\s+push\b[^\n;&|]*(\s--force(?!-with-lease)\b|\s-f\b)/, 'Принудительный push запрещён: история ветки теряется. Слей изменения (git merge) и отправь обычным push.'],
  [/\bgit\s+push\b[^\n;&|]*\s(origin\s+)?(HEAD:)?(main|master)\b(?![\w/-])/, 'Push прямо в main запрещён: в main изменения попадают только через PR с зелёными проверками (main сразу публикуется на GitHub Pages).'],
  [/\bgit\s+reset\s+--hard\b/, 'git reset --hard стирает несохранённую работу. Сохрани её (git stash) или опиши, зачем нужен сброс.'],
  [/\bgit\s+clean\s+-[a-z]*f/, 'git clean -f удаляет неотслеживаемые файлы без возврата. Удали нужные файлы по именам.'],
  [/\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+(\/|~|\$HOME|\.\.?\/?)(\s|$)/, 'Удаление корня, домашней папки или всего проекта запрещено.'],
  [/\bgit\s+add\b[^\n;&|]*\b(dist|node_modules)\b/, 'dist/ и node_modules/ не коммитятся (они в .gitignore).'],
  [/\bgit\s+commit\b[^\n;&|]*--no-verify\b/, 'Коммит в обход проверок запрещён: сначала npm run verify.'],
  [/\bnpm\s+(install|i|add)\s+(?!--?save-dev|-D)[^\n;&|-][^\n;&|]*/, 'В CodePad нет зависимостей времени выполнения: библиотеки браузера — только с CDN jsDelivr. Для тестов и проверок — npm install --save-dev --save-exact <пакет>.'],
];
for (const [re, msg] of RULES) if (re.test(cmd)) block('Команда остановлена хуком .claude/hooks/validate-bash.js: ' + msg);
process.exit(0);
