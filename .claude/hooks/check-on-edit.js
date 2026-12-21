#!/usr/bin/env node
/* PostToolUse (Edit, Write): после правки кода сразу проверяет архитектуру
   (tools/check.js), а после правки логики языков — модульные тесты.
   Ошибки уходят модели (код 2), чтобы она исправила их сразу. */
'use strict';
const path = require('path');
const { spawnSync } = require('child_process');
const { readEvent, projectDir } = require('./lib');

const ev = readEvent();
const root = projectDir(ev);
const file = String((ev.tool_input && ev.tool_input.file_path) || '');
if (!file) process.exit(0);
const rel = path.relative(root, path.resolve(file)).split(path.sep).join('/');
if (!/^(js\/|css\/|index\.html$|sw\.js$|manifest\.webmanifest$|package\.json$|\.github\/workflows\/)/.test(rel)) process.exit(0);

const run = (args, timeout) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout });
const problems = [];
const check = run([path.join('tools', 'check.js')], 30000);
if (check.error && check.error.code === 'MODULE_NOT_FOUND') process.exit(0);
if (check.status !== 0) {
  const out = (check.stderr || '') + (check.stdout || '');
  if (/Cannot find module/.test(out)) process.exit(0);   // не установлены зависимости (npm ci) — проверку пропускаем
  problems.push('npm run check:\n' + out.trim());
}
if (/^js\/(lang|core|db\/schema|ai\/(providers|memory|files)|fs\/encoding)/.test(rel)) {
  const t = run(['--test', path.join('tests', 'unit.test.js')], 60000);
  if (t.status !== 0 && !/Cannot find module/.test((t.stderr || '') + (t.stdout || ''))) {
    const fails = ((t.stdout || '') + (t.stderr || '')).split('\n').filter(l => /^not ok|error:|expected|actual/.test(l.trim())).slice(0, 30).join('\n');
    problems.push('Модульные тесты упали:\n' + fails);
  }
}
if (problems.length) { process.stderr.write(`После правки ${rel}:\n` + problems.join('\n\n') + '\n'); process.exit(2); }
process.exit(0);
