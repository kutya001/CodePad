---
paths:
  - "sw.js"
  - "manifest.webmanifest"
  - "icons/**"
  - "js/ui/pwa.js"
  - "js/core/config.js"
  - ".github/workflows/**"
  - "tools/build.py"
---

# Установка (PWA), сборка и публикация

- Версия меняется **в трёх местах сразу**: `APP_VERSION` (`js/core/config.js`, `X.Y`), `package.json` (`X.Y.0`), `SW_VERSION` (`sw.js`, `X.Y`). Иначе `npm run check` падает, а установленные приложения не сбросят старый кэш.
- `sw.js`: свои файлы — из кэша своей версии (на localhost — сначала сеть), кэш ставится целиком; новая версия ждёт и предлагает обновиться (`pwaWatchUpdate`). `SW_BUILD` при публикации заменяется номером коммита (`pages.yml`), поэтому каждая публикация доходит до пользователей. CDN jsDelivr — «сначала кэш». Список файлов для кэша берётся из `index.html` — не дублировать.
- Установка работает только с http/https (сайт, `npm start`), не из `file://`; однофайловая версия без сети работает как обычная страница.
- Значки — `python3 tools/icons.py` (Pillow), в `manifest.webmanifest` нужны 192 и 512 px и maskable.
- Новый файл в корне, нужный сайту, — в шаг «Подготовка сайта» `.github/workflows/pages.yml` и в проверку в `tools/check.js`.
- Push в `main` = публикация на https://kutya001.github.io/CodePad/. На pull request — только проверки.
- `dist/` и `node_modules/` не коммитить.
