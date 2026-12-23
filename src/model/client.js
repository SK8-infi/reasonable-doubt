// Talks to whichever language model the user has a key for. Keys come from the environment and are never written
// anywhere.
export const PROVIDERS = {
  openai: { url: 'https://api.openai.com/v1', key: 'OPENAI_API_KEY', style: 'openai' },
  openrouter: { url: 'https://openrouter.ai/api/v1', key: 'OPENROUTER_API_KEY' },
  nvidia: {
    url: 'https://integrate.api.nvidia.com/v1',
    key: 'NVIDIA_API_KEY',
    extra: { chat_template_kwargs: { enable_thinking: false, thinking: false } }
  },
  ollama: { url: 'http://localhost:11434/v1' },
  gemini: { url: 'https://generativelanguage.googleapis.com/v1beta', key: 'GEMINI_API_KEY', style: 'gemini' },
  anthropic: { url: 'https://api.anthropic.com/v1', key: 'ANTHROPIC_API_KEY', style: 'anthropic' }
};

/**
 * `spec` is "provider:model", for example "gemini:gemini-3.5-flash-lite" or "ollama:qwen4". Returns an async function
 * (prompt) => text.
 */
export function connect(
  spec,
  {
    env = globalThis.process?.env ?? {},
    key,
    url,
    tries = 5,
    timeout = 180000,
    pause = 2000,
    maxOut = 8000,
    onUsage
  } = {}
) {
  const [name, ...rest] = spec.split(':');
  const p = PROVIDERS[name];
  const model = rest.join(':');
  if (!p || !model)
    throw new Error(`Name a model as provider:model. Known providers: ${Object.keys(PROVIDERS).join(', ')}.`);
  const secret = key ?? env[p.key];
  const base = url ?? env.DOUBT_BASE_URL ?? p.url;
  if (p.key && !secret) throw new Error(`Set ${p.key} to use ${name}.`);
  // a refused key or a server that is not there would fail every question, so the first failure ends them all
  let shut = null;
  return async (prompt, { max = maxOut } = {}) => {
    for (let n = 1;; n++) {
      if (shut) throw shut;
      try {
        const r = await send(request(p, base, model, secret, prompt, max), timeout);
        if (!r.ok)
          throw Object.assign(new Error(`${name} answered ${r.status}${meaning(r.status, model)}`), {
            fatal: r.status === 400,
            shut: [401, 403, 404].includes(r.status)
          });
        const { text, tokensIn, tokensOut } = answer(p.style, await r.json());
        onUsage?.({ tokensIn, tokensOut });
        if (text.trim()) return text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
        throw new Error(`${name} sent an empty answer`);
      } catch (error) {
        const e = lost(error, name, base, timeout);
        if (e.shut) shut = e;
        if (e.shut || e.fatal || n >= Math.min(tries, e.tries ?? tries)) throw e;
        await new Promise((done) => setTimeout(done, Math.min(45000, pause * 2 ** n) * (0.7 + Math.random() * 0.6)));
      }
    }
  };
}

/** What the answer code of a server means to the person who asked. */
const meaning = (status, model) =>
  ({
    401: ': it did not accept the key',
    403: ': it did not accept the key',
    404: `: it knows no model called ${model}`,
    429: ': too many questions for this key, or for the moment'
  })[status] ??
  '';

/** Says in plain words why no answer came. A browser gives no reason, so there it is tried once more. */
function lost(e, name, base, timeout) {
  if (e.name === 'TimeoutError')
    return Object.assign(new Error(`${name} did not answer within ${Math.round(timeout / 1000)} seconds`), {
      tries: 2
    });
  if (!(e instanceof TypeError)) return e;
  const code = e.cause?.code;
  const gone = ['ECONNREFUSED', 'ENOTFOUND'].includes(code);
  const local = code ? 'Is it running?' : 'Is it running, and does it let this page in?';
  const hint = name === 'ollama' ? local : 'Is this computer online?';
  const said = new Error(`${name} cannot be reached at ${base}. ${hint}`);
  return Object.assign(said, gone ? { shut: true } : code ? {} : { tries: 2 });
}

function request({ style, extra }, base, model, secret, prompt, max) {
  const post = (url, headers, body) => [
    url,
    { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }
  ];
  if (style === 'gemini')
    return post(
      `${base}/models/${model}:generateContent`,
      { 'x-goog-api-key': secret },
      {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0, maxOutputTokens: max }
      }
    );
  // the header lets a browser page call the API; the room is for thinking, too
  if (style === 'anthropic')
    return post(
      `${base}/messages`,
      { 'x-api-key': secret, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      { model, max_tokens: 2 * max, messages: [{ role: 'user', content: prompt }] }
    );
  // newer models take no temperature
  if (style === 'openai')
    return post(
      `${base}/chat/completions`,
      { authorization: `Bearer ${secret}` },
      { model, max_completion_tokens: 2 * max, messages: [{ role: 'user', content: prompt }] }
    );
  return post(`${base}/chat/completions`, secret ? { authorization: `Bearer ${secret}` } : {}, {
    model,
    max_tokens: max,
    temperature: 0,
    ...extra,
    messages: [{ role: 'user', content: prompt }]
  });
}
function answer(style, j) {
  if (style === 'gemini')
    return {
      text: (j.candidates?.[0]?.content?.parts ?? []).filter((x) => !x.thought).map((x) => x.text ?? '').join(''),
      tokensIn: j.usageMetadata?.promptTokenCount ?? 0,
      tokensOut: (j.usageMetadata?.candidatesTokenCount ?? 0) + (j.usageMetadata?.thoughtsTokenCount ?? 0)
    };
  if (style === 'anthropic')
    return {
      text: (j.content ?? []).map((x) => x.text ?? '').join(''),
      tokensIn: j.usage?.input_tokens ?? 0,
      tokensOut: j.usage?.output_tokens ?? 0
    };
  return {
    text: j.choices?.[0]?.message?.content ?? '',
    tokensIn: j.usage?.prompt_tokens ?? 0,
    tokensOut: j.usage?.completion_tokens ?? 0
  };
}
const send = ([url, init], timeout) => fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
