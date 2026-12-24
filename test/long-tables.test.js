// Bills, ledgers and claims lists are long, and a wrong total at their end is the slip nobody finds by reading. These
// tables are checked like short ones, and quickly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { doubt, fromText, markdown } from '../src/index.js';
import { examine } from '../src/examine.js';

const money = (cents) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
const table = (rows) => fromText('bill.tsv', rows.map((cells) => cells.join('\t')).join('\n'));
const titles = (file) => examine([file]).doubts.map((d) => d.title);

/**
 * A bill of `size` lines, in cents, with a subtotal after every `group` lines. `slip` changes the figures before they
 * are printed: slip(kind, number, fee) returns the fee that the bill shows.
 */
function bill(size, { group = 0, slip = (kind, n, fee) => fee } = {}) {
  const rows = [['Date', 'Name', 'Hours', 'Rate', 'Fee']];
  let all = { tenths: 0, fee: 0 };
  let part = { tenths: 0, fee: 0 };
  const sum = (name, s, fee) => rows.push([name, '', (s.tenths / 10).toFixed(1), '', money(fee)]);
  for (let i = 1; i <= size; i++) {
    const tenths = 1 + ((i * 37) % 80);
    const rate = 20000 + 2500 * ((i * 11) % 16);
    const fee = (tenths * rate) / 10;
    rows.push([
      `${1 + (i % 12)}/${1 + (i % 28)}/2025`,
      `Person ${1 + (i % 9)}`,
      (tenths / 10).toFixed(1),
      money(rate),
      money(slip('line', i, fee))
    ]);
    all = { tenths: all.tenths + tenths, fee: all.fee + fee };
    part = { tenths: part.tenths + tenths, fee: part.fee + fee };
    if (group && i % group === 0) {
      sum(`Subtotal ${i / group}`, part, slip('subtotal', i / group, part.fee));
      part = { tenths: 0, fee: 0 };
    }
  }
  sum('Total', all, slip('total', 1, all.fee));
  return table(rows);
}
const more = (cents, kind, n = 1) => (k, i, fee) => (k === kind && i === n ? fee + cents : fee);

for (const size of [30, 79, 81, 300, 700, 3000])
  test(`a total over ${size} lines that is $1,000 too high is found, and a right one is left alone`, () => {
    assert.deepEqual(titles(bill(size)), []);
    const [title, ...rest] = titles(bill(size, { slip: more(100000, 'total') }));
    assert.match(title, /^The lines add up to \$[\d,.]+, but "Total" says \$[\d,.]+$/);
    assert.deepEqual(rest, []);
  });

test('a long table with subtotals is checked down to every one of them', () => {
  const right = examine([bill(1200, { group: 12 })]);
  assert.deepEqual(right.doubts, []);
  assert.ok(right.checked.sums > 200, `${right.checked.sums} sums`);
  const wrong = titles(bill(1200, { group: 12, slip: more(100000, 'total') }));
  assert.equal(wrong.length, 1);
  assert.match(wrong[0], /"Total" says/);
});

test('a later total that fits shows that the subtotal is wrong, and is no doubt of its own', () => {
  for (const size of [60, 1200]) {
    const { doubts } = examine([bill(size, { group: 12, slip: more(100000, 'subtotal', 2) })]);
    assert.equal(doubts.length, 1);
    assert.match(doubts[0].title, /"Subtotal 2" says/);
    assert.equal(
      doubts[0].hint,
      '"Total" further down fits what the lines give, so the slip is probably in this figure.'
    );
  }
});

test('in a long table too, a slip in one line does not hide a different slip in the total', () => {
  const both = (kind, i, fee) => (kind === 'line' && i === 500 ? fee - 30000 : kind === 'total' ? fee + 60000 : fee);
  const found = titles(bill(1000, { slip: both }));
  assert.equal(found.length, 2);
  assert.match(found.join('\n'), /breaks the rule the rest of its table follows/);
  assert.match(found.join('\n'), /but "Total" says/);
});

test('the working of a long sum shows its first and last amounts, and how many there are', async () => {
  const result = await doubt([bill(300, { slip: more(100000, 'total') })]);
  assert.match(
    result.doubts[0].shown,
    /^(?:\$[\d,.]+ \+ ){5}… \+ (?:\$[\d,.]+ \+ ){2}\$[\d,.]+ \(300 figures\) = \$[\d,.]+, not \$[\d,.]+$/
  );
  assert.equal(result.doubts[0].exhibits.length, 301);
  assert.match(markdown(result), /\(289 more lines\)/);
});

test('4,000 lines take seconds, not a minute', () => {
  const file = bill(4000, { slip: more(100000, 'total') });
  const start = performance.now();
  assert.equal(titles(file).length, 1);
  const time = Math.round(performance.now() - start);
  assert.ok(time < 15000, `${time} ms`);
});

test('a table that is too long to check is named in the report', async () => {
  const rows = Array.from({ length: 20000 }, (_, i) => [`Item ${i}`, i % 7]);
  const result = await doubt([table([['Name', 'Pieces'], ...rows, ['Total', 1]])]);
  assert.deepEqual(result.doubts, []);
  assert.match(markdown(result), /Too long to check: a table of 20,002 rows in bill\.tsv\./);
});

// A budget for each visit, with one column for every procedure.
const visits = (slip = 0) => {
  const names = Array.from({ length: 19 }, (_, k) => `Procedure ${String.fromCharCode(65 + k)}`);
  const rows = Array.from({ length: 12 }, (_, r) => {
    const costs = names.map((_, k) => 25 * ((r * 7 + k * 5) % 23));
    const total = costs.reduce((a, b) => a + b, 0) + (r === 7 ? slip : 0);
    return [`Visit ${r + 1}`, ...[...costs, total].map((n) => `$${n.toLocaleString('en-US')}`)];
  });
  return table([['Visit', ...names, 'Per visit'], ...rows]);
};

test('a row of a very wide table is added up across', () => {
  assert.deepEqual(titles(visits()), []);
  const found = titles(visits(-200));
  assert.equal(found.length, 1);
  assert.match(found[0], /^"Visit 8" breaks the rule the rest of its table follows/);
});

test('among many columns of any amounts, none is taken for the sum or the product of others', () => {
  let seed = 11;
  const any = () => money(((seed = (seed * 48271) % 2147483647) % 1e7) + 100);
  const names = Array.from({ length: 30 }, (_, k) => `Item ${k + 1}`);
  const rows = Array.from({ length: 60 }, (_, r) => [`Person ${r + 1}`, ...names.map(any)]);
  assert.deepEqual(titles(table([['Name', ...names], ...rows])), []);
});
