// The web pages: their figures come from the research, and the browser lets them do no more than they should.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { doubt, fromText } from '../src/index.js';
import { esc } from '../src/report/html.js';
import { inked, marksOf } from '../web/marks.js';
import { page } from '../scripts/build.mjs';
import { data } from '../scripts/page-data.mjs';
import { CASES, CLAUSES, COUNTS, MODELS } from '../web/data.js';
import { PHRASES } from '../web/samples.js';

const read = async (name) =>
  (await fs.readFile(new URL(`../${name}`, import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
const front = await read('web/index.html');
/** What a reader sees of a page, without the scripts and the marks of HTML. */
const text = front.replace(/<script[\s\S]*?<\/script>|<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the data of the front page is what research/ and bench/ say today', async () => {
  assert.equal(await read('web/data.js'), data, 'run "npm run build"');
  assert.equal(CASES.length, COUNTS.total);
  assert.equal(COUNTS.raised + COUNTS.repeated + COUNTS.silent, COUNTS.total);
  for (const c of CLAUSES) assert.equal(c.answers.length, MODELS.length);
});
test('every figure on the front page stands in the research', async () => {
  const shown = [...front.matchAll(/data-n="(\w+)">([^<]*)</g)];
  assert.ok(shown.length > 6);
  for (const [, name, figure] of shown) assert.equal(+figure, COUNTS[name], name);
  const known = `${await read('README.md')}\n${await read('research/NOTES.md')}`;
  const figures = ['0 of 492', '45%', '19 of 29', '18,192', '76 of 87', '10 of 87', '25 of 29', '4 of 11'];
  for (const f of figures) assert.ok(known.includes(f), f);
  for (const f of ['0 of 492', '45%', '19 of 29', '18,192', '76 of 87', '25 of 29', '4 of the 11', '1 in 64'])
    assert.ok(text.includes(f), `${f} is not on the page any more`);
  assert.ok(known.includes('284') && Math.round(18192 / 284) === 64);
});
test('one of seven models nearly always warns, as the page and the README say', async () => {
  const { about, ...models } = JSON.parse(await read('bench/labels.json'));
  const ids = JSON.parse(await read('bench/clauses.json')).map((c) => c.id);
  for (const m of Object.values(models)) assert.deepEqual(Object.keys(m), ids); // no answer is missing
  const warns = Object.values(models).map((m) => Object.values(m).filter(([, told]) => told).length);
  assert.ok(about);
  assert.deepEqual(warns.filter((n) => n > 25), [29]);
  assert.equal(warns.length, 7);
  assert.ok(text.includes('One of seven nearly always does'));
});
test('the first screen says without a script what the engine says', async () => {
  const [first] = PHRASES;
  const { doubts } = await doubt([fromText('clause', first.text)]);
  assert.ok(front.includes(`${inked(first.text, marksOf(first.text, doubts))}\n</div>`));
  assert.ok(front.includes(`<b>${doubts[0].title}.</b><p>${doubts[0].ask.replace(/ The answer can depend.*/, '')}</p>`));
  assert.ok(front.includes(`<a href="${esc(first.url)}">${esc(first.from)}</a>`));
});
test('the figures of a pasted table are marked where they stand', async () => {
  const text = ['Item\tQty\tAmount', 'Desk\t4\t$1,000', 'Desk\t4\t$1,000', '\t\t', 'Total\t\t$2,500'].join('\n');
  const { doubts } = await doubt([fromText('clause', text)]);
  const line = (at) => text.slice(0, at).split('\n').length;
  assert.deepEqual(marksOf(text, doubts).map(([a, b, side]) => [line(a), text.slice(a, b), side]), [
    [2, '$1,000', 2],
    [3, '$1,000', 2],
    [5, '$2,500', 1]
  ]);
});
test('the figure that the note is about can be found again in the marked text', () => {
  const marks = [[0, 4, 1], [5, 9, 2], [20, 24, 1]];
  const html = inked('five 55%. It is due in thirty (31) days.', marks, 20);
  assert.equal(html.match(/class="t1 lead"/g).length, 1);
  assert.ok(html.indexOf('lead') > html.indexOf('55%'));
});
test('the engine finds the contradiction in every clause and every example of the page', async () => {
  for (const s of [...PHRASES.map((p) => p.text), ...CLAUSES.map((c) => c.clause)]) {
    const r = await doubt([fromText('clause', s)]);
    assert.ok(r.doubts.length + r.housekeeping.length, s);
  }
});
for (const name of ['index.html', 'doubt-test.html', '404.html'])
  test(`${name} may run its own script and connect to nobody else`, async () => {
    const html = await page(name);
    const rules = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
    assert.match(rules, /^default-src 'none'/);
    for (const [, js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
      assert.ok(rules.includes(createHash('sha256').update(js).digest('base64')));
    const [, connect] = /connect-src ([^;]+)/.exec(rules);
    const models =
      'https://generativelanguage.googleapis.com https://api.openai.com https://api.anthropic.com https://openrouter.ai http://localhost:11434';
    assert.equal(connect, name === 'index.html' ? models : "'none'");
    assert.doesNotMatch(
      html.replace(/<script[\s\S]*?<\/script>/g, ''),
      /\son\w+=/,
      'a handler in the markup would not run'
    );
  });
test('links inside the site lead somewhere', async () => {
  for (const name of ['index.html', 'doubt-test.html', '404.html']) {
    const html = await read(`web/${name}`);
    for (const [, to] of html.matchAll(/href="([^"]+)"/g)) {
      if (/^(?:https?:|data:)|\.css$/.test(to)) continue;
      const [file, id] = to.replace(/^\//, '').split('#');
      const there = file ? await read(`docs/${file}`) : html;
      if (id) assert.ok(there.includes(`id="${id}"`), `${name}: ${to}`);
    }
  }
});
