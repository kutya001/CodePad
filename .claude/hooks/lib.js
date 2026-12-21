/* Общее для хуков Claude Code: чтение события из stdin и корень проекта */
'use strict';
const fs = require('fs');
const path = require('path');

function readEvent() {
  try { return JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { return {}; }
}
function projectDir(ev) {
  return process.env.CLAUDE_PROJECT_DIR || (ev && ev.cwd) || path.join(__dirname, '..', '..');
}
/** Остановить действие: код 2 — Claude Code покажет причину модели */
function block(msg) { process.stderr.write(msg + '\n'); process.exit(2); }
module.exports = { readEvent, projectDir, block };
