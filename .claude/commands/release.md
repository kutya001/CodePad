---
description: Выпустить новую версию CodePad и опубликовать на GitHub Pages
argument-hint: "[новая версия X.Y, по умолчанию — следующая младшая]"
---

Выпусти версию CodePad $ARGUMENTS по скиллу `codepad-release` (`.claude/skills/codepad-release/SKILL.md`):

1. Подними версию в трёх местах: `js/core/config.js`, `package.json`, `sw.js`.
2. `npm run verify`.
3. Обнови `README.md`, `docs/ROADMAP.md` (отметь сделанное), при необходимости `docs/ARCHITECTURE.md`.
4. Коммит, push в рабочую ветку, PR в `main` с описанием «Было / Стало».
5. Дождись зелёного CI на PR. Владелец разрешил сливать самому после зелёных проверок — слей (squash) и проверь, что workflow публикации на `main` прошёл.
