#!/usr/bin/env node
/* PreToolUse (Edit, Write): защищает файлы, которые нельзя править руками. */
'use strict';
const path = require('path');
const { readEvent, projectDir, block } = require('./lib');

const ev = readEvent();
const file = String((ev.tool_input && (ev.tool_input.file_path || ev.tool_input.notebook_path)) || '');
if (!file) process.exit(0);
const rel = path.relative(projectDir(ev), path.resolve(file)).split(path.sep).join('/');
const RULES = [
  [/^dist\//, 'dist/ создаётся сборкой: правь исходники и запусти npm run build.'],
  [/^node_modules\//, 'node_modules/ не правится руками.'],
  [/^package-lock\.json$/, 'package-lock.json меняется только через npm (npm install --save-dev --save-exact …).'],
  [/(^|\/)\.env(\.|$)/, '.env с секретами не правится и не читается ИИ.'],
  [/^icons\/.*\.png$/, 'Значки рисует python3 tools/icons.py — правь скрипт.'],
];
for (const [re, msg] of RULES) if (re.test(rel)) block(`Правка ${rel} остановлена хуком .claude/hooks/protect-files.js: ${msg}`);
process.exit(0);
