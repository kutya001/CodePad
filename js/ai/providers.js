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
    models: ['gemini-flash-latest', 'gemini-pro-latest', 'gemini-flash-lite-latest'], def: 'gemini-flash-latest',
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
  return Object.assign({ provider: 'anthropic', models: {}, bases: {}, maxTokens: 32000, remember: true, extra: '', ctx: { file: true, selection: true, tabs: false, tree: true } }, LS.get('ai', {}));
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
  return { cfg, provider: p, def, key: aiGetKey(p), model: cfg.models[p] || def.def, base: (cfg.bases[p] || def.base).replace(/\/+$/, '') };
}
function aiReady() { const c = aiCurrent(); return !!(c.model && (c.key || c.def.keyOptional)); }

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

async function aiHttpError(res, provider) {
  let body = '';
  try { body = await res.text(); } catch { }
  let msg = '';
  try {
    const j = JSON.parse(body);
    const e = Array.isArray(j) ? j[0] && j[0].error : j.error;
    msg = (e && (e.message || e.msg)) || j.message || '';
  } catch { msg = body.slice(0, 300); }
  const name = AI_PROVIDERS[provider].short;
  const hint = {
    400: 'Запрос отклонён. Проверьте название модели.',
    401: 'Ключ не подошёл — проверьте его в настройках ИИ.',
    403: 'Нет доступа: ключ не имеет прав на эту модель или регион не поддерживается.',
    404: 'Модель или адрес не найдены — проверьте название модели и адрес API.',
    413: 'Слишком большой запрос — отключите часть контекста (например, открытые вкладки).',
    429: 'Превышен лимит запросов или закончились средства на счёте. Подождите или пополните баланс.',
    500: 'Ошибка на стороне сервиса — попробуйте позже.',
    503: 'Сервис временно недоступен — попробуйте позже.',
    529: 'Сервис перегружен — попробуйте через минуту.',
  }[res.status] || '';
  return new AiError(`${name}: ошибка ${res.status}. ${hint}${msg ? '\nОтвет сервиса: ' + msg : ''}`, res.status === 401 ? 'auth' : 'http');
}
function aiNetworkError(provider, base, e) {
  if (e && e.name === 'AbortError') return e;
  let host = base; try { host = new URL(base).host; } catch { }
  const extra = provider === 'openai' ? ' OpenAI блокирует запросы из браузера — используйте OpenRouter или свой прокси.' : '';
  return new AiError(`Не удалось связаться с ${host}. Возможные причины: нет интернета, адрес заблокирован сетью (корпоративный прокси/фаервол) или сервис не разрешает запросы из браузера.${extra}`, 'network');
}

/**
 * Потоковый запрос.
 * messages: [{ role: 'user'|'assistant', content: string }]
 * on: { text(delta), thinking(delta), usage({input, output}), done(stopReason) }
 */
async function aiStream({ system, messages, maxTokens, signal, on = {}, override = {} }) {
  const cur = Object.assign(aiCurrent(), override);
  const { provider, def, key, model, base } = cur;
  if (!model) throw new AiError('Не выбрана модель — откройте настройки ИИ.', 'config');
  if (!key && !def.keyOptional) throw new AiError('Не указан ключ API — откройте настройки ИИ.', 'auth');
  const maxTok = maxTokens || cur.cfg.maxTokens || 32000;
  let url, headers, body;
  if (def.proto === 'anthropic') {
    url = base + '/v1/messages';
    headers = { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': ANTHROPIC_VERSION, 'anthropic-dangerous-direct-browser-access': 'true' };
    body = { model, max_tokens: maxTok, stream: true, messages };
    if (system) body.system = system;
  } else if (def.proto === 'gemini') {
    url = `${base}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
    headers = { 'content-type': 'application/json', 'x-goog-api-key': key };
    body = { contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })) };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
  } else {
    url = base + '/chat/completions';
    headers = { 'content-type': 'application/json' };
    if (key) headers.authorization = 'Bearer ' + key;
    if (provider === 'openrouter') { headers['X-Title'] = 'CodePad'; }
    body = { model, stream: true, messages: system ? [{ role: 'system', content: system }, ...messages] : messages };
    if (provider === 'openai') body.stream_options = { include_usage: true };
  }
  let res;
  try { res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal }); }
  catch (e) { throw aiNetworkError(provider, base, e); }
  if (!res.ok) throw await aiHttpError(res, provider);
  if (!res.body) throw new AiError('Сервис вернул пустой ответ.', 'http');
  let stop = null;
  const usage = { input: 0, output: 0 };
  for await (const ev of sseEvents(res, signal)) {
    if (ev.data === '[DONE]') break;
    let j; try { j = JSON.parse(ev.data); } catch { continue; }
    if (def.proto === 'anthropic') {
      if (j.type === 'content_block_delta') {
        if (j.delta.type === 'text_delta') on.text && on.text(j.delta.text);
        else if (j.delta.type === 'thinking_delta' && j.delta.thinking) on.thinking && on.thinking(j.delta.thinking);
      } else if (j.type === 'message_start' && j.message && j.message.usage) usage.input = j.message.usage.input_tokens || 0;
      else if (j.type === 'message_delta') { if (j.usage) usage.output = j.usage.output_tokens || usage.output; if (j.delta && j.delta.stop_reason) stop = j.delta.stop_reason; }
      else if (j.type === 'error') throw new AiError('Claude: ' + ((j.error && j.error.message) || 'ошибка во время ответа'), 'http');
    } else if (def.proto === 'gemini') {
      const c = j.candidates && j.candidates[0];
      if (c && c.content && c.content.parts) for (const part of c.content.parts) { if (!part.text) continue; if (part.thought) on.thinking && on.thinking(part.text); else on.text && on.text(part.text); }
      if (c && c.finishReason) stop = c.finishReason;
      if (j.usageMetadata) { usage.input = j.usageMetadata.promptTokenCount || 0; usage.output = (j.usageMetadata.candidatesTokenCount || 0) + (j.usageMetadata.thoughtsTokenCount || 0); }
      if (j.promptFeedback && j.promptFeedback.blockReason) throw new AiError('Gemini отказался отвечать: ' + j.promptFeedback.blockReason, 'http');
      if (j.error) throw new AiError('Gemini: ' + j.error.message, 'http');
    } else {
      if (j.error) throw new AiError(AI_PROVIDERS[provider].short + ': ' + (j.error.message || 'ошибка'), 'http');
      const ch = j.choices && j.choices[0];
      if (ch && ch.delta) {
        const r = ch.delta.reasoning || ch.delta.reasoning_content;
        if (r) on.thinking && on.thinking(r);
        if (ch.delta.content) on.text && on.text(ch.delta.content);
      }
      if (ch && ch.finish_reason) stop = ch.finish_reason;
      if (j.usage) { usage.input = j.usage.prompt_tokens || 0; usage.output = j.usage.completion_tokens || 0; }
    }
  }
  on.usage && on.usage(usage);
  on.done && on.done(stop);
  return { stop, usage, model };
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
