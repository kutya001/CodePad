---
name: codepad-add-ai-provider
description: Добавить или обновить ИИ-провайдера или список моделей в CodePad (Claude, Gemini, OpenRouter, DeepSeek, OpenAI-совместимые сервисы), уровни мышления, лимиты. Используй, когда просят «добавить модель», «подключить сервис ИИ», «обновить модели Claude».
---

# ИИ-провайдер в CodePad

Всё в `js/ai/providers.js`. Запросы идут **прямо из браузера** на ключе пользователя — сервис должен разрешать CORS (иначе — через OpenRouter или свой прокси, как OpenAI).

## Обновить модели существующего провайдера

1. `AI_PROVIDERS.<id>.models` и `def` (модель по умолчанию). Для Claude — актуальные id моделей из документации Anthropic (не по памяти: проверь свежий список).
2. Если у моделей разные лимиты ответа — `claudeMaxOut(model)`; уровни мышления — где формируется `effort`/`thinking` для `proto === 'anthropic'` в `aiStream()` и выбор уровня в панели чата (`ai/assistant.js`).
3. Версия API Anthropic — `ANTHROPIC_VERSION`.
4. Тесты лимитов — `tests/unit.test.js` (`claudeMaxOut`, `aiMaxTokensLimit`).

## Новый провайдер с OpenAI-совместимым API

Достаточно записи в `AI_PROVIDERS`:

```js
mistral: {
  label: 'Mistral', short: 'Mistral', proto: 'openai', base: 'https://api.mistral.ai/v1',
  keyUrl: 'https://console.mistral.ai/api-keys', keyHint: '…',
  models: ['mistral-large-latest'], def: 'mistral-large-latest',
  note: 'Подсказка в окне подключения.',
},
```

Потоковые ответы, инструменты (`list_project_files`, `edit_file`, `search_schema` …), загрузка списка моделей (`/models`) работают через общую ветку `proto: 'openai'`.

## Провайдер со своим протоколом

1. Новое значение `proto` и ветки в `aiStream()`: формирование запроса (заголовки, system, messages, tools), разбор потока событий, вызовы инструментов, причины остановки (обрыв по лимиту → продолжение), ошибки (`AiError`, `retryable` для 429/5xx).
2. Преобразование истории сообщений и результатов инструментов в формат сервиса.
3. `aiToolsets()` в `ai/assistant.js` — если инструменты не поддерживаются, исключить их для этого `proto` (как у Gemini).

## Обязательно

- Ключ — только через `aiGetKey`/`aiSetKey` (localStorage или sessionStorage), не логировать, не отправлять никуда, кроме `base` провайдера.
- Окно подключения (`aiSettingsDialog` в `ai/assistant.js`) показывает `label`, `note`, `keyUrl`, `keyHint`, `warn`.
- `README.md` — раздел «ИИ-помощник» и «Ключ ИИ и безопасность».
- `npm run verify`. Реальный запрос можно проверить только с ключом пользователя — не проси и не вставляй ключи в код и тесты.
