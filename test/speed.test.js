// How the time grows with the length of a paper. The limits are wide, so that a busy computer does not fail them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fromText } from '../src/read/index.js';
import { examine } from '../src/examine.js';

test('a contract that comes as a single paragraph is read nearly as fast as one with many', () => {
  // Some filings are one paragraph of 700,000 characters, and text that is pasted from a PDF can look the same.
  const clause = (i) =>
    `${i}. The buyer pays $${i},250,000 within thirty (30) days after the Closing Date. ` +
    'A notice sent on 1 March 2026 is good for 60 days before the Closing Date.';
  const clauses = Array.from({ length: 400 }, (_, i) => clause(i + 1));
  const text = ['"Closing Date" means 31 March 2026.', ...clauses, 'Payment takes sixty (30) days.'];
  const time = (between) => {
    const file = fromText('contract.txt', text.join(between));
    const start = performance.now();
    assert.deepEqual(examine([file]).doubts.map((d) => d.title), ['The words say sixty, the digits say 30']);
    return Math.round(performance.now() - start);
  };
  time('\n\n'); // the first run is always slow
  const many = time('\n\n');
  const one = time(' ');
  assert.ok(one < 1000 + 30 * many, `${one} ms for one paragraph, ${many} ms for many`);
});
