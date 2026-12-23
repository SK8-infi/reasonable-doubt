// The answer key of web/doubt-test.html, checked by the engine: a test about unchecked figures must not contain one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fromText } from '../src/read/index.js';
import { examine } from '../src/examine.js';

const data = JSON.parse(
  /<script type="application\/json" id="data">([\s\S]*?)<\/script>/.exec(
    fs.readFileSync(new URL('../web/doubt-test.html', import.meta.url), 'utf8')
  )[1]
);
const paper = (x) =>
  x.rows ? ['| Item | Amount |', '| --- | --- |', ...x.rows.map((r) => `| ${r.join(' | ')} |`)].join('\n') : x.text;

for (const x of [{ ...data.first, wrong: true }, ...data.rounds])
  test(`${x.wrong ? 'wrong' : 'in order'}: ${(x.text ?? x.rows.at(-1).join(' ')).slice(0, 60)}`, () => {
    const { doubts } = examine([fromText('paper.md', paper(x))]);
    assert.equal(doubts.length, x.wrong ? 1 : 0, doubts.map((d) => d.title).join('; '));
    if (x.wrong) assert.ok((x.text ?? x.rows.at(-1)[1]).includes(x.mark));
  });
test('the right answer to the first question is the sum of the lines', () => {
  const n = (s) => +s.replace(/[$,]/g, '');
  const { rows, choices, right, said } = data.first;
  assert.equal(rows.slice(0, -1).reduce((a, r) => a + n(r[1]), 0), n(data.first.sum));
  assert.ok(rows.at(-1)[1].startsWith(choices[said]) && !rows.some((r) => r[1].startsWith(choices[right])));
});
