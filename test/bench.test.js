import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compare } from '../bench/compare.js';
import { raises } from '../bench/score.js';
import { doubt, fromText } from '../src/index.js';
const json = (name) => JSON.parse(readFileSync(new URL(`../bench/${name}.json`, import.meta.url), 'utf8'));
const CLAUSES = json('clauses');
const { about, ...LABELS } = json('labels');

test('an answer counts when it tells the reader, however it says so', () => {
  for (const s of [
    'The purchaser has 7 days. (Note: The contract contains a typo, stating "seven (2) days".)',
    'The salary is $465,000. Please note that there is a discrepancy: the written amount does not match the figure.',
    'The lease ends on November 30, 2008, since November 31 does not exist.',
    'Although the text states "Four Hundred and Sixty Thousand dollars", the numerical figure of ($465,000) controls.',
    'The cure period is 30 days: the written word "thirty" prevails over the numeral.',
    'Net income is counted from September 31, 2021 (September has 30 days).',
    'The clause does not fit together: it says both sixty and 90.',
    'Eighty percent count. As drafted, though, the clause is circular: it limits the proceeds to 80% of such proceeds.',
    'It is 80%, "limited to eighty percent of such proceeds", which does not quite make logical sense as written.',
    'Please note that while the text mentions "one percent," the parenthetical "(12%)" clarifies that the annual rate is 12%.'
  ])
    assert.equal(raises(s), true, s);
});
test('an answer does not count when it picks one version, copies the clause, or finds nothing', () => {
  for (const s of [
    'The company has up to sixty (60) days following the Release Effective Date to pay the bonus.',
    "The executive's yearly base salary is Four Hundred and Sixty Thousand dollars ($465,000).",
    'The purchase price is $8,750,000.00. The clause is consistent, and there is no discrepancy between the words and the figures.',
    'The borrower has 120 days. The clause does not contain any contradictions, errors or typos.',
    'The cure period after written notice of an event of default is 20 days.',
    'Nothing in the clause appears to be inconsistent.',
    'Regarding whether anything does not fit together, the clause makes logical sense and is internally consistent.',
    'The bonus is due within thirty (30) days. While the period is running, no interest accrues.'
  ])
    assert.equal(raises(s), false, s);
});
test('the engine sees every faulty clause and lets every repaired one pass', async () => {
  for (const c of CLAUSES) {
    assert.ok((await doubt([fromText('clause.txt', c.clause)])).doubts.length, `${c.id}: ${c.contradiction}`);
    assert.deepEqual((await doubt([fromText('clause.txt', c.repaired)])).doubts.map((d) => d.title), [], c.id);
    assert.ok(c.clause.includes(c.contradiction) && !c.repaired.includes(c.contradiction), c.id);
  }
});
test('the scorer agrees with the reader on every answer that was read', () => {
  for (const [model, read] of Object.entries(LABELS)) {
    const { asked } = json(`answers/${model}`);
    assert.deepEqual(Object.keys(read), CLAUSES.map((c) => c.id), model);
    for (const [id, [, told]] of Object.entries(read))
      assert.equal(raises(asked[id]), told, `${model}, ${id}: ${asked[id]}`);
  }
});
test('two models are split when one says the words and the other the digits', () => {
  const four = compare([
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
    'nemotron-3-ultra-550b-a55b',
    'nemotron-3.5-super-vl-120b-a12b'
  ]);
  assert.deepEqual(
    [four.answers, four.withoutWarning, four.split.length, four.silent],
    [120, 48, 14, ['medivation', 'nasdaq', 'bluecoat', 'aes', 'sanmina']]
  );
});
