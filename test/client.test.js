// The client is tested against a small server on this computer that answers the way each provider does. No key is
// needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { connect } from '../src/model/client.js';

const chat = (text) => ({
  choices: [{ message: { content: text } }],
  usage: { prompt_tokens: 7, completion_tokens: 3 }
});
const REPLY = {
  gemini: (t) => ({
    candidates: [{ content: { parts: [{ text: 'let me think', thought: true }, { text: t }] } }],
    usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 2, thoughtsTokenCount: 1 }
  }),
  anthropic: (t) => ({
    content: [{ type: 'thinking', thinking: 'let me think' }, { type: 'text', text: t }],
    usage: { input_tokens: 7, output_tokens: 3 }
  }),
  openai: chat,
  openrouter: chat,
  nvidia: chat,
  ollama: chat
};
async function serve(t, handler) {
  const seen = [];
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    seen.push({ path: req.url, headers: req.headers, body: JSON.parse(body) });
    const [status, reply] = handler(seen.length);
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(reply));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  return { seen, url: `http://127.0.0.1:${server.address().port}` };
}

for (const name of Object.keys(REPLY))
  test(`${name}: the prompt goes out and the answer comes back`, async (t) => {
    const { seen, url } = await serve(t, () => [200, REPLY[name]('1 | RAISED')]);
    const used = [];
    const ask = connect(`${name}:some/model:7b`, {
      key: name === 'ollama' ? undefined : 'k-123',
      url,
      env: {},
      onUsage: (u) => used.push(u)
    });
    assert.equal(await ask('Is it so?'), '1 | RAISED');
    assert.deepEqual(used, [{ tokensIn: 7, tokensOut: 3 }]);
    const { path, headers, body } = seen[0];
    assert.match(JSON.stringify(body), /Is it so\?/);
    assert.doesNotMatch(path + JSON.stringify(body), /k-123/, 'the key travels in a header only');
    assert.equal(
      name === 'gemini' ? path : body.model,
      name === 'gemini' ? '/models/some/model:7b:generateContent' : 'some/model:7b'
    );
    assert.equal(
      {
        gemini: headers['x-goog-api-key'],
        anthropic: headers['x-api-key'],
        ollama: headers.authorization ?? 'none'
      }[name] ??
        headers.authorization,
      { gemini: 'k-123', anthropic: 'k-123', ollama: 'none' }[name] ?? 'Bearer k-123'
    );
    if (name === 'anthropic') assert.equal(headers['anthropic-dangerous-direct-browser-access'], 'true');
    if (name === 'openai')
      assert.ok(!('temperature' in body) && !('max_tokens' in body) && body.max_completion_tokens > 0);
  });
test('a busy server and an empty answer are tried again, a refused key is not', async (t) => {
  const busy = await serve(
    t,
    (n) => (n === 1 ? [429, {}] : n === 2 ? [200, chat('')] : [200, chat('<think>hm</think> yes')])
  );
  assert.equal(await connect('openrouter:m', { key: 'k', url: busy.url, pause: 1 })('?'), 'yes');
  assert.equal(busy.seen.length, 3);
  const shut = await serve(t, () => [401, {}]);
  await assert.rejects(connect('openrouter:m', { key: 'k', url: shut.url, pause: 1 })('?'), /openrouter answered 401/);
  assert.equal(shut.seen.length, 1);
  const down = await serve(t, () => [503, {}]);
  await assert.rejects(connect('openrouter:m', { key: 'k', url: down.url, pause: 1, tries: 2 })('?'), /503/);
  assert.equal(down.seen.length, 2);
});
test('a missing key or an unknown provider is named before anything is sent', () => {
  assert.throws(() => connect('gemini:m', { env: {} }), /Set GEMINI_API_KEY to use gemini/);
  assert.throws(() => connect('nobody:m', { env: {} }), /Known providers: openai/);
  assert.throws(() => connect('gemini', { env: {} }), /provider:model/);
});
test('a server that is not there, or refuses the key, ends the matter at once and says why', async (t) => {
  const gone = await new Promise((done) => {
    const s = http.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => done(`http://127.0.0.1:${port}`));
    });
  });
  const start = performance.now();
  const ask = connect('ollama:m', { url: gone, env: {} });
  await assert.rejects(ask('?'), (e) => e.shut && e.message === `ollama cannot be reached at ${gone}. Is it running?`);
  await assert.rejects(ask('again'), /cannot be reached/);
  assert.ok(performance.now() - start < 1500, 'no waiting for a server that does not exist');
  const shut = await serve(t, () => [403, {}]);
  const refused = connect('gemini:m', { key: 'wrong', url: shut.url });
  await assert.rejects(refused('one'), /gemini answered 403: it did not accept the key/);
  await assert.rejects(refused('two'), /403/);
  assert.equal(shut.seen.length, 1, 'the second question is not sent');
  const bad = await serve(t, (n) => (n === 1 ? [400, {}] : [200, chat('fine')]));
  const one = connect('openrouter:m', { key: 'k', url: bad.url });
  await assert.rejects(one('too long'), /answered 400/);
  assert.equal(await one('short'), 'fine', 'one refused question does not end the others');
});
