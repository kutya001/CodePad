/* Настройки Claude Code в .claude/: файлы на месте, JSON верный,
   хуки работают, у команд, агентов, скиллов и правил есть заголовки. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const C = p => path.join(ROOT, '.claude', p);
const list = (dir, ext) => fs.existsSync(C(dir)) ? fs.readdirSync(C(dir)).filter(f => f.endsWith(ext)) : [];
/** Заголовок YAML между --- … --- (только простые ключи и списки) */
function frontmatter(file) {
  const m = fs.readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return null;
  const out = {}; let key = null;
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (kv) { key = kv[1]; out[key] = kv[2] === '' ? [] : kv[2].replace(/^"|"$/g, ''); continue; }
    const li = line.match(/^\s+-\s+(.*)$/);
    if (li && key && Array.isArray(out[key])) out[key].push(li[1].replace(/^"|"$/g, ''));
  }
  return out;
}
function hook(name, input) {
  return spawnSync(process.execPath, [C('hooks/' + name)], { input: JSON.stringify(input), encoding: 'utf8', env: Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: ROOT }) });
}

test('Claude Code: settings.json и .mcp.json — верный JSON, хуки ссылаются на существующие файлы', () => {
  const s = JSON.parse(fs.readFileSync(C('settings.json'), 'utf8'));
  JSON.parse(fs.readFileSync(path.join(ROOT, '.mcp.json'), 'utf8'));
  let n = 0;
  for (const groups of Object.values(s.hooks || {})) for (const g of groups) for (const h of g.hooks) {
    const m = h.command.match(/\.claude\/hooks\/([\w.-]+)/);
    assert.ok(m, 'хук без файла в .claude/hooks: ' + h.command);
    assert.ok(fs.existsSync(C('hooks/' + m[1])), 'нет файла хука ' + m[1]);
    n++;
  }
  assert.ok(n >= 3, 'хуков меньше трёх');
  const ignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  assert.match(ignore, /CLAUDE\.local\.md/);
  assert.match(ignore, /\.claude\/settings\.local\.json/);
});

test('Claude Code: хук validate-bash останавливает опасные команды и пропускает обычные', () => {
  const code = cmd => hook('validate-bash.js', { tool_name: 'Bash', tool_input: { command: cmd } }).status;
  for (const bad of ['git push --force origin x', 'git push -f', 'git push origin main', 'git reset --hard HEAD~1', 'rm -rf /', 'git add dist', 'npm install lodash', 'git commit --no-verify -m x'])
    assert.equal(code(bad), 2, 'должна быть остановлена: ' + bad);
  for (const ok of ['npm run verify', 'npm ci', 'git push -u origin claude/x', 'git push --force-with-lease origin claude/x', 'npm install --save-dev --save-exact jsdom@26', 'rm -rf dist', 'git status'])
    assert.equal(code(ok), 0, 'должна пройти: ' + ok);
});

test('Claude Code: хук protect-files защищает сборку, зависимости и секреты', () => {
  const code = f => hook('protect-files.js', { tool_name: 'Edit', tool_input: { file_path: path.join(ROOT, f) } }).status;
  for (const f of ['dist/CodePad.html', 'node_modules/x/index.js', 'package-lock.json', '.env', 'icons/icon-192.png']) assert.equal(code(f), 2, f);
  for (const f of ['js/app.js', 'README.md', 'icons/icon.svg', 'tools/icons.py']) assert.equal(code(f), 0, f);
});

test('Claude Code: хук check-on-edit молчит при исправном проекте', () => {
  const r = hook('check-on-edit.js', { tool_name: 'Edit', tool_input: { file_path: path.join(ROOT, 'js/app.js') } });
  assert.equal(r.status, 0, r.stderr);
});

test('Claude Code: у команд, агентов, скиллов и правил есть заголовки', () => {
  const cmds = list('commands', '.md');
  assert.ok(cmds.length >= 3);
  for (const f of cmds) assert.ok((frontmatter(C('commands/' + f)) || {}).description, 'нет description: commands/' + f);
  const agents = list('agents', '.md');
  assert.ok(agents.length >= 2);
  for (const f of agents) {
    const fm = frontmatter(C('agents/' + f)) || {};
    assert.equal(fm.name, f.replace(/\.md$/, ''), 'name агента должен совпадать с файлом: ' + f);
    assert.ok(fm.description, 'нет description: agents/' + f);
  }
  const skills = fs.readdirSync(C('skills'));
  assert.ok(skills.length >= 3);
  for (const d of skills) {
    const fm = frontmatter(C(`skills/${d}/SKILL.md`)) || {};
    assert.equal(fm.name, d, 'name скилла должен совпадать с папкой: ' + d);
    assert.ok(fm.description, 'нет description: skills/' + d);
  }
  const rules = list('rules', '.md');
  assert.ok(rules.length >= 3);
  for (const f of rules) {
    const fm = frontmatter(C('rules/' + f));
    if (fm && fm.paths) assert.ok(Array.isArray(fm.paths) && fm.paths.length, 'paths — непустой список: rules/' + f);
  }
});
