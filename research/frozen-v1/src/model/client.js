// Talks to whichever language model the user has a key for. Keys come from the environment and are never written anywhere.
const PROVIDERS = {
  openai: { url: 'https://api.openai.com/v1', key: 'OPENAI_API_KEY' },
  openrouter: { url: 'https://openrouter.ai/api/v1', key: 'OPENROUTER_API_KEY' },
  nvidia: { url: 'https://integrate.api.nvidia.com/v1', key: 'NVIDIA_API_KEY' },
  ollama: { url: 'http://localhost:11434/v1' },
  gemini: { url: 'https://generativelanguage.googleapis.com/v1beta', key: 'GEMINI_API_KEY', style: 'gemini' },
  anthropic: { url: 'https://api.anthropic.com/v1', key: 'ANTHROPIC_API_KEY', style: 'anthropic' },
};

/** `spec` is "provider:model", for example "gemini:gemini-3.5-flash-lite" or "ollama:qwen4". Returns an async function (prompt) => text. */
export function connect(spec, { env = globalThis.process?.env ?? {}, key, url, tries = 5, timeout = 180000, maxOut = 8000, onUsage } = {}) {
  const [name, ...rest] = spec.split(':'), p = PROVIDERS[name], model = rest.join(':');
  if (!p || !model) throw new Error(`Name a model as provider:model. Known providers: ${Object.keys(PROVIDERS).join(', ')}.`);
  const secret = key ?? env[p.key], base = url ?? env.DOUBT_BASE_URL ?? p.url;
  if (p.key && !secret) throw new Error(`Set ${p.key} to use ${name}.`);
  return async (prompt, { max = maxOut } = {}) => {
    for (let n = 1; ; n++) {
      try {
        const r = await send(request(p.style, base, model, secret, prompt, max), timeout);
        if (!r.ok) { const e = new Error(`${name} answered ${r.status}`); e.fatal = [400, 401, 403, 404].includes(r.status); throw e; }
        const { text, tokensIn, tokensOut } = answer(p.style, await r.json());
        onUsage?.({ tokensIn, tokensOut });
        if (text.trim()) return text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
        throw new Error(`${name} sent an empty answer`);
      } catch (e) {
        if (e.fatal || n >= tries) throw e;
        await new Promise((done) => setTimeout(done, Math.min(45000, 2000 * 2 ** n) * (0.7 + Math.random() * 0.6)));
      }
    }
  };
}

function request(style, base, model, secret, prompt, max) {
  const post = (url, headers, body) => [url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }];
  if (style === 'gemini') return post(`${base}/models/${model}:generateContent`, { 'x-goog-api-key': secret }, { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0, maxOutputTokens: max } });
  if (style === 'anthropic') return post(`${base}/messages`, { 'x-api-key': secret, 'anthropic-version': '2023-06-01' }, { model, max_tokens: max, messages: [{ role: 'user', content: prompt }] });
  return post(`${base}/chat/completions`, secret ? { authorization: `Bearer ${secret}` } : {}, { model, max_tokens: max, temperature: 0, messages: [{ role: 'user', content: prompt }] });
}
function answer(style, j) {
  if (style === 'gemini') return { text: (j.candidates?.[0]?.content?.parts ?? []).filter((x) => !x.thought).map((x) => x.text ?? '').join(''), tokensIn: j.usageMetadata?.promptTokenCount ?? 0, tokensOut: (j.usageMetadata?.candidatesTokenCount ?? 0) + (j.usageMetadata?.thoughtsTokenCount ?? 0) };
  if (style === 'anthropic') return { text: (j.content ?? []).map((x) => x.text ?? '').join(''), tokensIn: j.usage?.input_tokens ?? 0, tokensOut: j.usage?.output_tokens ?? 0 };
  return { text: j.choices?.[0]?.message?.content ?? '', tokensIn: j.usage?.prompt_tokens ?? 0, tokensOut: j.usage?.completion_tokens ?? 0 };
}
const send = ([url, init], timeout) => fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
