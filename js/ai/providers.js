/* ============================================================
   ИИ: провайдеры и потоковые запросы прямо из браузера.
   Claude (Anthropic) — свой протокол, Gemini — свой,
   OpenRouter / OpenAI / DeepSeek / свой сервер — OpenAI-совместимый.
   Ключи хранятся только в этом браузере и уходят напрямую провайдеру.
   ============================================================ */
const AI_PROVIDERS = {
  anthropic: {
    label: 'Claude (Anthropic)', short: 'Claude', proto: 'anthropic', base: 'https://api.anthropic.com',
    keyUrl: 'https://platform.claude.com/', keyHint: 'sk-ant-…',
    models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-fable-5-2', 'claude-haiku-5-5'], def: 'claude-sonnet-5-5',
    note: 'Рекомендуется. Ключ создаётся в консоли Claude Platform (раздел API keys).',
  },
  gemini: {
    label: 'Google Gemini', short: 'Gemini', proto: 'gemini', base: 'https://generativelanguage.googleapis.com/v1beta',
    keyUrl: 'https://aistudio.google.com/apikey', keyHint: 'AIza…',
    models: ['gemini-3.8-flash', 'gemini-4-argon', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'], def: 'gemini-3.8-flash',
    note: 'Ключ бесплатно выдаётся в Google AI Studio.',
  },
  openrouter: {
    label: 'OpenRouter — GPT, Claude, Gemini, DeepSeek… одним ключом', short: 'OpenRouter', proto: 'openai', base: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/keys', keyHint: 'sk-or-…',
    models: ['anthropic/claude-sonnet-5.5', 'openai/gpt-5.2', 'google/gemini-3.1-pro-preview', 'deepseek/deepseek-chat', 'openrouter/auto'], def: 'openrouter/auto',
    note: 'Один ключ — сотни моделей разных компаний. Нажмите «Загрузить список», чтобы выбрать модель.',
  },
  openai: {
    label: 'OpenAI (ChatGPT)', short: 'OpenAI', proto: 'openai', base: 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys', keyHint: 'sk-…',
    models: ['gpt-5.2', 'gpt-5-mini'], def: 'gpt-5.2',
    note: 'OpenAI не принимает запросы напрямую из браузера. Укажите адрес своего прокси или используйте OpenRouter — через него доступны те же модели GPT.',
    warn: true,
  },
  deepseek: {
    label: 'DeepSeek', short: 'DeepSeek', proto: 'openai', base: 'https://api.deepseek.com',
    keyUrl: 'https://platform.deepseek.com/api_keys', keyHint: 'sk-…',
    models: ['deepseek-chat', 'deepseek-reasoner'], def: 'deepseek-chat',
    note: 'Если запрос блокируется браузером, используйте DeepSeek через OpenRouter.',
  },
  custom: {
    label: 'Свой сервер (OpenAI-совместимый: Ollama, LM Studio, шлюз)', short: 'Свой сервер', proto: 'openai', base: 'http://localhost:11434/v1',
    keyUrl: '', keyHint: 'можно оставить пустым', keyOptional: true,
    models: [], def: '',
    note: 'Например, Ollama: адрес http://localhost:11434/v1 (запустите Ollama с переменной OLLAMA_ORIGINS=*).',
  },
};
const ANTHROPIC_VERSION = '2026-10-21';

/* ---------- Настройки и ключи ---------- */
function aiConfig() {
  const c = Object.assign({ provider: 'anthropic', models: {}, bases: {}, effort: {}, modelLists: {}, showThinking: true, maxOut: 0, remember: true, extra: '', ctx: { file: true, selection: true, tabs: false, tree: true, db: true, mem: true } }, LS.get('ai', {}));
  c.effort = c.effort || {}; c.modelLists = c.modelLists || {};
  return c;
}
function aiSaveConfig(cfg) { LS.set('ai', cfg); }
function aiGetKey(provider) {
  const s = SS.get('aiKeys', {});
  if (s[provider]) return s[provider];
  return (LS.get('aiKeys', {}) || {})[provider] || '';
}
function aiSetKey(provider, key, remember) {
  const ls = LS.get('aiKeys', {}) || {}, ss = SS.get('aiKeys', {}) || {};
  delete ls[provider]; delete ss[provider];
  if (key) (remember ? ls : ss)[provider] = key;
  LS.set('aiKeys', ls); SS.set('aiKeys', ss);
}
function aiCurrent() {
  const cfg = aiConfig();
  const p = AI_PROVIDERS[cfg.provider] ? cfg.provider : 'anthropic';
  const def = AI_PROVIDERS[p];
  return { cfg, provider: p, def, key: aiGetKey(p), model: cfg.models[p] || def.def, effort: cfg.effort[p] || 'auto', base: (cfg.bases[p] || def.base).replace(/\/+$/, '') };
}
function aiReady() { const c = aiCurrent(); return !!(c.model && (c.key || c.def.keyOptional)); }

/* ---------- Модели и уровни мышления ---------- */
const AI_MODEL_INFO = {
  'claude-sonnet-5-5': ['Sonnet 5.5', 'быстрый и умный — для большинства задач'],
  'claude-opus-5-5': ['Opus 5.5', 'сложные задачи, большой код'],
  'claude-fable-5-2': ['Fable 5.2', 'самый мощный — медленнее и дороже'],
  'claude-haiku-5-5': ['Haiku 5.5', 'самый быстрый и дешёвый'],
  'gemini-3.8-flash': ['Gemini 3.8 Flash', 'быстрый'],
  'gemini-4-argon': ['Gemini 4 Argon', 'самый мощный Gemini'],
  'gemini-3.6-flash': ['Gemini 3.6 Flash', 'быстрый, стабильный'],
  'gemini-3.5-flash-lite': ['Gemini 3.5 Flash-Lite', 'самый дешёвый'],
  'deepseek-chat': ['DeepSeek Chat', 'без размышлений, быстро'],
  'deepseek-reasoner': ['DeepSeek Reasoner', 'с размышлениями'],
};
/** Короткое название модели для кнопки */
function aiModelLabel(id) {
  if (!id) return 'модель не выбрана';
  if (AI_MODEL_INFO[id]) return AI_MODEL_INFO[id][0];
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d+))?(?:-\d{8})?$/.exec(id);
  if (m) return m[1][0].toUpperCase() + m[1].slice(1) + ' ' + m[2] + (m[3] ? '.' + m[3] : '');
  return id.includes('/') ? id.slice(id.lastIndexOf('/') + 1) : id;
}
/** Возможности модели Claude по документации: уровни effort, можно ли выключить размышления */
function claudeCaps(model) {
  const m = (model || '').toLowerCase();
  const v5 = /claude-(fable|mythos|opus|sonnet|haiku)-5|mythos-preview/.test(m);
  const legacyAdaptive = /opus-4-[678]|sonnet-4-6/.test(m);
  const levels = [];
  if (v5 || legacyAdaptive || /opus-4-5/.test(m)) levels.push('low', 'medium', 'high');
  if ((v5 && !/mythos-preview/.test(m)) || /opus-4-[78]/.test(m)) levels.push('xhigh');
  if (v5 || legacyAdaptive) levels.push('max');
  return {
    v5, legacyAdaptive, levels,
    off: /sonnet-5-5/.test(m) ? 'between_tools' : /haiku-5-5/.test(m) ? 'disabled' : null,
    def: /opus-5-5|haiku-5-5/.test(m) ? 'medium' : 'high',
  };
}
const EFFORT_LABEL = { auto: 'Авто', off: 'Без размышлений', none: 'Без размышлений', minimal: 'Минимальный', low: 'Низкий', medium: 'Средний', high: 'Высокий', xhigh: 'Очень высокий', max: 'Максимум' };
const EFFORT_HINT = { off: 'отвечает сразу', minimal: 'почти без размышлений', low: 'быстро и дёшево', medium: 'баланс', high: 'тщательно', xhigh: 'для сложного кода', max: 'дольше и дороже всего' };
/** Уровни мышления, доступные для провайдера и модели: { levels: [...], note } */
function aiThinkingOptions(provider, model) {
  const def = AI_PROVIDERS[provider];
  const m = (model || '').toLowerCase();
  if (def.proto === 'anthropic') {
    const c = claudeCaps(model);
    const levels = c.levels.length ? ['auto', ...(c.off ? ['off'] : []), ...c.levels] : ['auto'];
    return { levels, autoHint: c.levels.length ? 'как у модели: ' + EFFORT_LABEL[c.def].toLowerCase() : 'модель не поддерживает выбор' };
  }
  if (def.proto === 'gemini') {
    if (/gemini-2\.5/.test(m)) return { levels: ['auto', ...(/flash/.test(m) ? ['off'] : []), 'low', 'medium', 'high'], autoHint: 'модель решает сама' };
    return { levels: ['auto', ...(/flash|lite/.test(m) ? ['minimal'] : []), 'low', 'medium', 'high'], autoHint: 'как у модели' };
  }
  if (provider === 'openrouter') return { levels: ['auto', 'off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'], autoHint: 'как у модели' };
  if (provider === 'deepseek') return { levels: ['auto'], autoHint: 'размышления включает модель deepseek-reasoner' };
  return { levels: ['auto', 'off', 'low', 'medium', 'high', 'xhigh'], autoHint: 'как у модели' };   // OpenAI и свой сервер: reasoning_effort
}
function aiEffortFor(provider, model, effort) {
  return aiThinkingOptions(provider, model).levels.includes(effort) ? effort : 'auto';
}

/* ---------- Длина ответа ---------- */
// Лимит длины не тратит деньги и не расходует лимиты в минуту: оплачиваются только написанные токены.
// Поэтому по умолчанию просим максимум модели; если сервис назовёт меньший предел — запоминаем его.
function aiMaxOutLearned() { return LS.get('aiMaxOutLearned', {}) || {}; }
function claudeMaxOut(model) {
  const m = (model || '').toLowerCase();
  const learned = aiMaxOutLearned()[m];
  if (learned) return learned;
  if (claudeCaps(m).v5 || /opus-4-[678]/.test(m)) return 128000;
  if (/sonnet-4|opus-4-5|haiku-4-5|3-7-sonnet/.test(m)) return 64000;
  return 32000;
}
/** Предел длины ответа из сообщения об ошибке («max_tokens: 128000 > 64000…», «at most 16384») */
function aiMaxTokensLimit(msg) {
  msg = String(msg || '');
  let m = /max_tokens[^0-9]{0,40}(\d+)\s*>\s*(\d+)/i.exec(msg);
  if (m) return +m[2];
  m = /(?:max_tokens|max_completion_tokens|maxOutputTokens|output tokens)[\s\S]{0,160}?(?:at most|maximum(?: value)?(?: is| of)?|up to|<=)\s*(\d{3,7})/i.exec(msg);
  return m ? +m[1] : 0;
}
const aiTruncated = stop => stop === 'max_tokens' || stop === 'length' || stop === 'MAX_TOKENS' || stop === 'model_context_window_exceeded';

/* ---------- Чтение потока SSE ---------- */
async function* sseEvents(response, signal) {
  const reader = response.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  try {
    for (; ;) {
      if (signal && signal.aborted) return;
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.search(/\r?\n\r?\n/)) >= 0) {
        const chunk = buf.slice(0, i);
        buf = buf.slice(i).replace(/^\r?\n\r?\n/, '');
        let event = 'message', data = '';
        for (const line of chunk.split(/\r?\n/)) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) data += (data ? '\n' : '') + line.slice(5).replace(/^ /, '');
        }
        if (data) yield { event, data };
      }
    }
    if (buf.trim()) {
      const data = buf.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n');
      if (data) yield { event: 'message', data };
    }
  } finally { try { reader.releaseLock(); } catch { } }
}

class AiError extends Error { constructor(msg, kind) { super(msg); this.kind = kind; } }

/** Разбор ответа сервиса с ошибкой: { status, msg, type, code, retryAfter } */
async function aiReadError(res) {
  let body = '';
  try { body = await res.text(); } catch { }
  let msg = '', type = '', code = '';
  try {
    const j = JSON.parse(body);
    const e = Array.isArray(j) ? j[0] && j[0].error : j.error;
    msg = (e && (e.message || e.msg)) || j.message || '';
    type = String((e && (e.type || e.status || e.code)) || '');
    code = String((e && e.details && !Array.isArray(e.details) && e.details.error_code) || '');
  } catch { msg = body.slice(0, 300); }
  let retryAfter = 0;
  try { retryAfter = parseFloat(res.headers.get('retry-after')) || 0; } catch { }
  const rd = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(body);   // Gemini: RetryInfo
  if (!retryAfter && rd) retryAfter = +rd[1];
  return { status: res.status, msg: String(msg), type, code, retryAfter: Math.ceil(retryAfter), body };
}
/** Месячный лимит расходов, пустой баланс или дневная квота — повтор не поможет */
function aiIsSpendLimit(err) {
  return err.code === 'enforced_spend_limit_reached' || err.status === 402 ||
    /usage limits|spend(ing)? limit|credit balance|insufficient (credits|balance|funds)|billing|PerDay|per day|daily/i.test(err.msg);
}
function aiIsContextTooLong(err) {
  return /prompt is too long|context length|context window|maximum context|too many tokens|input is too long|exceeds the (maximum )?(context|input)|input token count/i.test(err.msg);
}
const AI_HTTP_HINT = {
  400: 'Запрос отклонён. Проверьте название модели.',
  401: 'Ключ не подошёл — проверьте его в настройках ИИ.',
  402: 'Недостаточно средств на счёте сервиса — пополните баланс.',
  403: 'Нет доступа: ключ не имеет прав на эту модель или регион не поддерживается.',
  404: 'Модель или адрес не найдены — проверьте название модели и адрес API.',
  413: 'Слишком большой запрос — отключите часть контекста (например, открытые вкладки) или начните новый чат.',
  429: 'Слишком много запросов или токенов за минуту. CodePad уже повторял запрос с паузой — подождите минуту и нажмите «Повторить».',
  500: 'Ошибка на стороне сервиса — попробуйте позже.',
  503: 'Сервис временно недоступен — попробуйте позже.',
  529: 'Сервис перегружен — попробуйте через минуту.',
};
function aiErrorFrom(err, provider) {
  const name = AI_PROVIDERS[provider].short;
  let hint = AI_HTTP_HINT[err.status] || '', kind = err.status === 401 ? 'auth' : 'http';
  if (/credit balance/i.test(err.msg)) hint = 'На счёте закончились средства — пополните баланс в консоли сервиса (раздел Billing).';
  else if (aiIsSpendLimit(err)) hint = provider === 'anthropic'
    ? 'Достигнут месячный лимит расходов организации в Claude Platform (зависит от уровня аккаунта). Доступ вернётся в дату из сообщения ниже; поднять лимит можно в консоли Claude Platform на странице лимитов.'
    : 'Исчерпана квота ключа (дневная или по балансу) — подождите, пополните баланс или смените ключ.';
  else if (aiIsContextTooLong(err)) { hint = 'Разговор и присланные файлы не помещаются в контекст модели. Начните новый чат (+) или отключите лишнее: вкладки, структуру проекта.'; kind = 'context'; }
  return new AiError(`${name}: ошибка ${err.status}. ${hint}${err.msg ? '\nОтвет сервиса: ' + err.msg : ''}`, kind);
}
async function aiHttpError(res, provider) { return aiErrorFrom(await aiReadError(res), provider); }
/** Сколько секунд ждать перед повтором (0 — не повторять) */
function aiRetryWait(err, attempt) {
  if (attempt >= 4) return 0;
  const s = err.status;
  if (s === 429) { if (aiIsSpendLimit(err)) return 0; }
  else if (![500, 502, 503, 504, 529].includes(s)) return 0;
  if (err.retryAfter > 120) return 0;
  return err.retryAfter > 0 ? err.retryAfter : [5, 15, 30, 60][attempt];
}
let AI_RETRY_MS = 1000;   // длина «секунды» паузы перед повтором (тесты уменьшают)
function aiSleep(ms, signal) {
  return new Promise((resolve, reject) => {
    const abortErr = () => { const e = new Error('Остановлено'); e.name = 'AbortError'; return e; };
    if (signal && signal.aborted) { reject(abortErr()); return; }
    const ab = () => { clearTimeout(t); reject(abortErr()); };
    const t = setTimeout(() => { if (signal) signal.removeEventListener('abort', ab); resolve(); }, ms);
    if (signal) signal.addEventListener('abort', ab, { once: true });
  });
}
function aiNetworkError(provider, base, e) {
  if (e && e.name === 'AbortError') return e;
  let host = base; try { host = new URL(base).host; } catch { }
  const extra = provider === 'openai' ? ' OpenAI блокирует запросы из браузера — используйте OpenRouter или свой прокси.' : '';
  return new AiError(`Не удалось связаться с ${host}. Возможные причины: нет интернета, адрес заблокирован сетью (корпоративный прокси/фаервол) или сервис не разрешает запросы из браузера.${extra}`, 'network');
}

/**
 * Потоковый запрос.
 * system — системная подсказка; systemExtra — устойчивый контекст (память проекта, структура):
 *   у Claude он кэшируется и в следующих запросах стоит в ~20 раз дешевле и не расходует лимит в минуту.
 * messages: [{ role: 'user'|'assistant', content: string }]
 * on: { text(delta), thinking(delta), usage({input, output, cacheRead, cacheWrite}), done(stopReason),
 *       tool({name, input, result}), retry({status, wait, attempt}) }
 * tools: [{ name, description, schema }] + runTool(name, input) → string — ИИ может вызывать инструменты
 * (Claude и OpenAI-совместимые сервисы; у Gemini инструменты не передаются).
 * Ошибки 429 / 5xx повторяются с паузой; слишком большой max_tokens уменьшается до предела модели.
 */
async function aiStream({ system, systemExtra = '', messages, maxTokens, signal, on = {}, override = {}, tools = null, runTool = null }) {
  const cur = Object.assign(aiCurrent(), override);
  const { provider, def, key, model, base } = cur;
  if (!model) throw new AiError('Не выбрана модель — откройте настройки ИИ.', 'config');
  if (!key && !def.keyOptional) throw new AiError('Не указан ключ API — откройте настройки ИИ.', 'auth');
  const effort = aiEffortFor(provider, model, cur.effort || 'auto');
  const showThinking = cur.cfg.showThinking !== false;
  const useTools = !!(tools && tools.length && runTool && def.proto !== 'gemini');
  const userMax = +cur.cfg.maxOut || 0;
  let maxTok = maxTokens || userMax || (def.proto === 'anthropic' ? claudeMaxOut(model) : 0);
  // на высоких уровнях модели нужно место и для размышлений, и для ответа
  if (def.proto === 'anthropic' && (effort === 'xhigh' || effort === 'max') && !maxTokens && maxTok < 64000) maxTok = Math.min(64000, claudeMaxOut(model));
  // устойчивые части подсказки (схема БД, память проекта) — отдельными блоками, у Claude у каждого своя точка кэша
  const extras = (Array.isArray(systemExtra) ? systemExtra : [systemExtra]).filter(x => typeof x === 'string' && x.trim()).slice(0, 2);
  const sysText = [system, ...extras].filter(Boolean).join('\n\n');
  const msgs = messages.map(m => Object.assign({}, m));
  const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  let stop = null, wroteText = false;
  const MAX_ROUNDS = 25;

  const buildRequest = lastRound => {
    if (def.proto === 'anthropic') {
      const headers = { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': ANTHROPIC_VERSION, 'anthropic-dangerous-direct-browser-access': 'true' };
      const caps = claudeCaps(model);
      // автоматическое кэширование: повторно отправляемое начало разговора читается из кэша
      const body = { model, max_tokens: maxTok, stream: true, cache_control: { type: 'ephemeral' }, messages: msgs };
      if (system || extras.length) {
        body.system = [system, ...extras].filter(Boolean).map(text => ({ type: 'text', text }));
        // точки кэша: после инструкций и после каждой устойчивой части (всего не больше 4 вместе с автоматической)
        body.system.forEach((b, i) => { if (i > 0 || body.system.length === 1) b.cache_control = { type: 'ephemeral' }; });
      }
      if (effort === 'off' && caps.off) body.thinking = { type: caps.off };
      else {
        if (effort !== 'auto' && effort !== 'off') body.output_config = { effort };
        // у Claude 5 размышления включены всегда, но их текст по умолчанию скрыт — просим краткое изложение
        if (showThinking && (caps.v5 || caps.legacyAdaptive)) body.thinking = { type: 'adaptive', display: 'summarized' };
      }
      if (useTools) {
        body.tools = tools.map(t => ({ name: t.name, description: t.description, input_schema: t.schema }));
        if (lastRound) body.tool_choice = { type: 'none' };
      }
      return { url: base + '/v1/messages', headers, body };
    }
    if (def.proto === 'gemini') {
      const headers = { 'content-type': 'application/json', 'x-goog-api-key': key };
      const body = { contents: msgs.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })) };
      if (sysText) body.systemInstruction = { parts: [{ text: sysText }] };
      const gc = {}, tc = {};
      if (showThinking && effort !== 'off') tc.includeThoughts = true;
      if (effort !== 'auto') {
        if (/gemini-2\.5/i.test(model)) tc.thinkingBudget = { off: 0, low: 1024, medium: 8192, high: 24576 }[effort];
        else tc.thinkingLevel = effort;
      }
      if (Object.keys(tc).length) gc.thinkingConfig = tc;
      if (maxTokens || userMax) gc.maxOutputTokens = maxTok;
      if (Object.keys(gc).length) body.generationConfig = gc;
      return { url: `${base}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, headers, body };
    }
    const headers = { 'content-type': 'application/json' };
    if (key) headers.authorization = 'Bearer ' + key;
    if (provider === 'openrouter') { headers['X-Title'] = 'CodePad'; }
    const body = { model, stream: true, messages: sysText ? [{ role: 'system', content: sysText }, ...msgs] : msgs };
    if (provider === 'openai') body.stream_options = { include_usage: true };
    if (maxTokens || userMax) body[provider === 'openai' ? 'max_completion_tokens' : 'max_tokens'] = maxTok;
    if (effort !== 'auto') {
      if (provider === 'openrouter') body.reasoning = { effort: effort === 'off' ? 'none' : effort };
      else body.reasoning_effort = effort === 'off' ? 'none' : effort;
    }
    if (useTools) {
      body.tools = tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.schema } }));
      if (lastRound) body.tool_choice = 'none';
    }
    return { url: base + '/chat/completions', headers, body };
  };

  /** Читает поток одного круга; st — состояние круга */
  const readRound = async (res, st) => {
    const text = d => { if (!d) return; st.emitted = true; if (!st.roundText && wroteText) on.text && on.text('\n\n'); st.roundText = wroteText = true; on.text && on.text(d); };
    for await (const ev of sseEvents(res, signal)) {
      if (ev.data === '[DONE]') break;
      let j; try { j = JSON.parse(ev.data); } catch { continue; }
      if (def.proto === 'anthropic') {
        if (j.type === 'content_block_start') {
          const b = Object.assign({}, j.content_block);
          if (b.type === 'tool_use') { b._json = ''; b.input = {}; }
          st.blocks[j.index] = b;
        } else if (j.type === 'content_block_delta') {
          const b = st.blocks[j.index] || (st.blocks[j.index] = { type: 'text', text: '' });
          if (j.delta.type === 'text_delta') { b.text = (b.text || '') + j.delta.text; text(j.delta.text); }
          else if (j.delta.type === 'thinking_delta') { b.thinking = (b.thinking || '') + j.delta.thinking; if (j.delta.thinking) { st.emitted = true; on.thinking && on.thinking(j.delta.thinking); } }
          else if (j.delta.type === 'signature_delta') b.signature = (b.signature || '') + j.delta.signature;
          else if (j.delta.type === 'input_json_delta') { b._json += j.delta.partial_json || ''; st.emitted = true; }
        } else if (j.type === 'content_block_stop') {
          const b = st.blocks[j.index];
          if (b && b.type === 'tool_use') { try { b.input = b._json ? JSON.parse(b._json) : {}; } catch { b.input = {}; } delete b._json; }
        } else if (j.type === 'message_start' && j.message && j.message.usage) {
          const u = j.message.usage;
          usage.input += u.input_tokens || 0; usage.cacheRead += u.cache_read_input_tokens || 0; usage.cacheWrite += u.cache_creation_input_tokens || 0;
        }
        else if (j.type === 'message_delta') { if (j.usage) usage.output += j.usage.output_tokens || 0; if (j.delta && j.delta.stop_reason) st.stop = j.delta.stop_reason; }
        else if (j.type === 'error') {
          const et = (j.error && j.error.type) || '';
          throw Object.assign(new AiError('Claude: ' + ((j.error && j.error.message) || 'ошибка во время ответа'), 'http'), { retryable: /overloaded|api_error|rate_limit/.test(et) });
        }
      } else if (def.proto === 'gemini') {
        const c = j.candidates && j.candidates[0];
        if (c && c.content && c.content.parts) for (const part of c.content.parts) { if (!part.text) continue; if (part.thought) { st.emitted = true; on.thinking && on.thinking(part.text); } else text(part.text); }
        if (c && c.finishReason) st.stop = c.finishReason;
        if (j.usageMetadata) {
          const um = j.usageMetadata, cached = um.cachedContentTokenCount || 0;
          st.gUsage = { input: (um.promptTokenCount || 0) - cached, cacheRead: cached, output: (um.candidatesTokenCount || 0) + (um.thoughtsTokenCount || 0) };
        }
        if (j.promptFeedback && j.promptFeedback.blockReason) throw new AiError('Gemini отказался отвечать: ' + j.promptFeedback.blockReason, 'http');
        if (j.error) throw Object.assign(new AiError('Gemini: ' + j.error.message, 'http'), { retryable: /UNAVAILABLE|INTERNAL/.test(j.error.status || '') });
      } else {
        if (j.error) throw Object.assign(new AiError(AI_PROVIDERS[provider].short + ': ' + (j.error.message || 'ошибка'), 'http'), { retryable: [429, 500, 502, 503, 529].includes(+j.error.code) });
        const ch = j.choices && j.choices[0];
        if (ch && ch.delta) {
          const d = ch.delta;
          if (Array.isArray(d.reasoning_details)) for (const r of d.reasoning_details) {
            const prev = st.oaReasoning[st.oaReasoning.length - 1];
            if (prev && prev.type === r.type && (prev.index === r.index || r.index == null)) { for (const k of ['text', 'summary', 'data', 'signature']) if (r[k]) prev[k] = (prev[k] || '') + r[k]; }
            else st.oaReasoning.push(Object.assign({}, r));
          }
          const rd = Array.isArray(d.reasoning_details) ? d.reasoning_details.map(x => x.text || x.summary || '').join('') : '';
          const r = rd || d.reasoning || d.reasoning_content;
          if (r) { st.emitted = true; on.thinking && on.thinking(r); }
          if (d.content) { st.oaText += d.content; text(d.content); }
          if (Array.isArray(d.tool_calls)) for (const tc of d.tool_calls) {
            st.emitted = true;
            const k = tc.index != null ? tc.index : st.calls.length;
            const c = st.calls[k] || (st.calls[k] = { id: '', name: '', args: '' });
            if (tc.id) c.id = tc.id;
            if (tc.function && tc.function.name) c.name += tc.function.name;
            if (tc.function && tc.function.arguments) c.args += tc.function.arguments;
          }
        }
        if (ch && ch.finish_reason) st.stop = ch.finish_reason;
        if (j.usage) {
          const cached = (j.usage.prompt_tokens_details && j.usage.prompt_tokens_details.cached_tokens) || 0;
          usage.input += (j.usage.prompt_tokens || 0) - cached; usage.cacheRead += cached; usage.output += j.usage.completion_tokens || 0;
        }
      }
    }
  };

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const lastRound = round === MAX_ROUNDS - 1;
    let st;
    for (let attempt = 0; ; attempt++) {
      const req = buildRequest(lastRound);
      let res;
      try { res = await fetch(req.url, { method: 'POST', headers: req.headers, body: JSON.stringify(req.body), signal }); }
      catch (e) { throw aiNetworkError(provider, base, e); }
      if (!res.ok) {
        const err = await aiReadError(res);
        // модель не умеет столько писать — берём её предел и запоминаем
        const lim = res.status === 400 ? aiMaxTokensLimit(err.msg) : 0;
        if (lim && maxTok && lim < maxTok && attempt < 3) {
          maxTok = lim;
          if (def.proto === 'anthropic') { const l = aiMaxOutLearned(); l[model.toLowerCase()] = lim; LS.set('aiMaxOutLearned', l); }
          continue;
        }
        const wait = aiRetryWait(err, attempt);
        if (!wait) throw aiErrorFrom(err, provider);
        on.retry && on.retry({ status: err.status, wait, attempt: attempt + 1 });
        await aiSleep(wait * AI_RETRY_MS, signal);
        continue;
      }
      if (!res.body) throw new AiError('Сервис вернул пустой ответ.', 'http');
      st = { blocks: [], calls: [], oaText: '', oaReasoning: [], roundText: false, emitted: false, stop: null, gUsage: null };
      try { await readRound(res, st); break; }
      catch (e) {
        // сервис оборвал ответ, не успев ничего написать (перегрузка) — повторяем круг
        if (e.retryable && !st.emitted && attempt < 3) {
          const wait = [5, 15, 30][attempt];
          on.retry && on.retry({ status: 529, wait, attempt: attempt + 1 });
          await aiSleep(wait * AI_RETRY_MS, signal);
          continue;
        }
        throw e;
      }
    }
    stop = st.stop;
    if (st.gUsage) { usage.input += st.gUsage.input; usage.cacheRead += st.gUsage.cacheRead; usage.output += st.gUsage.output; }
    if (!useTools) break;
    // вызовы инструментов → выполняем и продолжаем разговор
    if (def.proto === 'anthropic') {
      const uses = st.blocks.filter(b => b && b.type === 'tool_use');
      if (stop !== 'tool_use' || !uses.length) break;
      msgs.push({ role: 'assistant', content: st.blocks.filter(Boolean) });
      const results = [];
      for (const u of uses) {
        let out;
        try { out = String(await runTool(u.name, u.input)); } catch (e) { out = 'Ошибка инструмента: ' + e.message; }
        on.tool && on.tool({ name: u.name, input: u.input, result: out });
        results.push({ type: 'tool_result', tool_use_id: u.id, content: out });
      }
      msgs.push({ role: 'user', content: results });
    } else {
      const list = st.calls.filter(c => c && c.name);
      if (!list.length) break;
      const am = { role: 'assistant', content: st.oaText || null, tool_calls: list.map((c, k) => ({ id: c.id || 'call_' + round + '_' + k, type: 'function', function: { name: c.name, arguments: c.args || '{}' } })) };
      if (st.oaReasoning.length) am.reasoning_details = st.oaReasoning;
      msgs.push(am);
      for (const tc of am.tool_calls) {
        let input = {}; try { input = JSON.parse(tc.function.arguments || '{}'); } catch { }
        let out;
        try { out = String(await runTool(tc.function.name, input)); } catch (e) { out = 'Ошибка инструмента: ' + e.message; }
        on.tool && on.tool({ name: tc.function.name, input, result: out });
        msgs.push({ role: 'tool', tool_call_id: tc.id, content: out });
      }
    }
    if (signal && signal.aborted) break;
  }
  on.usage && on.usage(usage);
  on.done && on.done(stop);
  return { stop, usage, model, effort };
}

/** Список моделей провайдера */
async function aiListModels(provider, key, base) {
  const def = AI_PROVIDERS[provider];
  base = (base || def.base).replace(/\/+$/, '');
  let res;
  try {
    if (def.proto === 'anthropic') res = await fetch(base + '/v1/models?limit=100', { headers: { 'x-api-key': key, 'anthropic-version': ANTHROPIC_VERSION, 'anthropic-dangerous-direct-browser-access': 'true' } });
    else if (def.proto === 'gemini') res = await fetch(base + '/models?pageSize=200', { headers: { 'x-goog-api-key': key } });
    else res = await fetch(base + '/models', { headers: key ? { authorization: 'Bearer ' + key } : {} });
  } catch (e) { throw aiNetworkError(provider, base, e); }
  if (!res.ok) throw await aiHttpError(res, provider);
  const j = await res.json();
  if (def.proto === 'anthropic') return (j.data || []).map(m => ({ id: m.id, name: m.display_name || m.id }));
  if (def.proto === 'gemini') return (j.models || []).filter(m => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent')).map(m => ({ id: m.name.replace(/^models\//, ''), name: m.displayName || m.name }));
  return (j.data || []).map(m => ({ id: m.id, name: m.name || m.id })).sort((a, b) => a.id.localeCompare(b.id));
}
