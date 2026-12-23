import test from 'node:test';
import assert from 'node:assert/strict';
import { fromText } from '../src/read/index.js';
import { evaluate, verify, locate } from '../src/kernel.js';
import { shift } from '../src/calendar.js';
import { day } from '../src/quantity.js';

const page = fromText(
  'deed.txt',
  'The Tenant shall pay within thirty (45) days of the invoice.\n\nThe fee is $1.2 million, that is 12% of $10 million.\n\nThe term of three years runs from January 1, 2020 to December 31, 2023.\n\nSigned on Thursday, March 14, 2025.\n\n"Affiliate" means any company under common control.\n\nSee Section 14.9 for the exceptions.'
);
const at = (n) => page.blocks[n].at;
const ex = (n, quote = page.blocks[n].text) => ({ file: 'deed.txt', at: at(n), quote });
const check = (d) => verify(d, [page]);

test('formulas keep intervals, brackets and order', () => {
  const v = { a: { lo: 9, hi: 11 }, b: { lo: 2, hi: 2 } };
  assert.deepEqual([evaluate('a*b+1', v).lo, evaluate('a*b+1', v).hi], [19, 23]);
  assert.deepEqual([evaluate('(a-b)/2', v).lo, evaluate('(a-b)/2', v).hi], [3.5, 4.5]);
  assert.equal(evaluate('-a', v).lo, -11);
  for (const bad of ['a+', 'a b', 'c+1', 'a/(b-2)', 'process.exit()', 'a;b', '(a'])
    assert.throws(() => evaluate(bad, v), undefined, bad);
});
test('dates move like a calendar', () => {
  assert.equal(shift(day(2024, 1, 31), 1, 'month'), day(2024, 2, 29));
  assert.equal(shift(day(2025, 9, 1), 18, 'month'), day(2027, 3, 1));
  assert.equal(shift(day(2024, 2, 29), 1, 'year'), day(2025, 2, 28));
  assert.equal(shift(day(2025, 3, 1), -1, 'month'), day(2025, 2, 1));
});
test('a passage must be there letter for letter; only white space may differ', () => {
  assert.ok(locate([page], ex(0, 'within  thirty\n(45) days')));
  assert.equal(locate([page], ex(0, 'within thirty (30) days')), null);
  assert.equal(locate([page], ex(1, 'within thirty (45) days')), null, 'right words, wrong place');
});
test('words against digits', () => {
  const d = (raw) =>
    check({
      rule: 'words-digits',
      exhibits: [ex(0)],
      proof: { figures: { w: { exhibit: 0, raw: 'thirty' }, d: { exhibit: 0, raw } } }
    });
  assert.equal(d('45').ok, true);
  assert.equal(d('45').grade, 'proved');
  assert.match(d('30').why, /not in the quoted passage/);
});
test('values written down by the proposer are ignored', () =>
  assert.equal(
    check({
      rule: 'words-digits',
      exhibits: [ex(0)],
      proof: { figures: { w: { exhibit: 0, raw: 'thirty', value: 99 }, d: { exhibit: 0, raw: '45', value: 1 } } }
    }).shown,
    'words: 30; digits: 45'
  ));
test('rounding never makes a doubt', () =>
  assert.match(
    check({
      rule: 'formula',
      exhibits: [ex(1)],
      proof: {
        stated: 'a',
        formula: 'b*c',
        figures: {
          a: { exhibit: 0, raw: '$1.2 million' },
          b: { exhibit: 0, raw: '12%' },
          c: { exhibit: 0, raw: '$10 million' }
        }
      }
    }).why,
    /add up/
  ));
test('a formula may not use the figure it checks', () =>
  assert.match(
    check({
      rule: 'formula',
      exhibits: [ex(1)],
      proof: {
        stated: 'a',
        formula: 'a*b',
        figures: { a: { exhibit: 0, raw: '$1.2 million' }, b: { exhibit: 0, raw: '12%' } }
      }
    }).why,
    /other figures/
  ));
test('a period and its end date', () => {
  const r = check({
    rule: 'date-shift',
    exhibits: [ex(2)],
    proof: {
      figures: {
        from: { exhibit: 0, raw: 'January 1, 2020' },
        to: { exhibit: 0, raw: 'December 31, 2023' },
        period: { exhibit: 0, raw: 'three' }
      }
    }
  });
  assert.match(r.shown, /plus 3 years is 1 January 2023, not 31 December 2023/);
});
test('days between dates, counting one end or both', () => {
  const f = fromText('n.txt', 'Posted from August 5, 2024 to September 3, 2024, for 31 days, or 30 days, or 29 days.');
  const run = (n) =>
    verify(
      {
        rule: 'day-count',
        exhibits: [{ file: 'n.txt', quote: f.blocks[0].text }],
        proof: {
          figures: {
            from: { exhibit: 0, raw: 'August 5, 2024' },
            to: { exhibit: 0, raw: 'September 3, 2024' },
            n: { exhibit: 0, raw: n }
          }
        }
      },
      [f]
    );
  assert.equal(run('31').ok, true);
  assert.equal(run('30').ok, false);
  assert.equal(run('29').ok, false);
});
test('weekdays', () => {
  const d = (weekday) =>
    check({
      rule: 'weekday',
      exhibits: [ex(3)],
      proof: { weekday, figures: { date: { exhibit: 0, raw: 'March 14, 2025' } } }
    });
  assert.match(d('Thursday').shown, /was a Friday/);
  assert.equal(d('Friday').ok, false);
});
test('absence is searched again, and one hit is enough to sink it', () => {
  const d = (terms) => check({ rule: 'absent', exhibits: [], proof: { terms } });
  assert.equal(d(['indemnity']).ok, true);
  assert.match(d(['indemnity', 'affiliate']).why, /does appear/);
  assert.match(d(['exception']).why, /does appear/);
  assert.equal(d([]).ok, false);
});
test('hyphens do not hide a word', () => {
  const f = fromText('x.txt', 'A non-compete applies.');
  for (const t of ['noncompete', 'non compete', 'non-compete'])
    assert.equal(verify({ rule: 'absent', proof: { terms: [t] } }, [f]).ok, false, t);
});
test('two statements of one figure', () => {
  const f = fromText('y.txt', 'about $5 million in one place\n\n$5,010,000 in another\n\n$5,250,000 in a third');
  const d = (a, b) =>
    verify(
      {
        rule: 'same-quantity',
        exhibits: [a, b].map((i) => ({ file: 'y.txt', quote: f.blocks[i].text })),
        proof: {
          figures: {
            a: { exhibit: 0, raw: ['$5 million', '$5,010,000', '$5,250,000'][a] },
            b: { exhibit: 1, raw: ['$5 million', '$5,010,000', '$5,250,000'][b] }
          }
        }
      },
      [f]
    );
  assert.equal(d(0, 1).ok, false);
  assert.equal(d(1, 2).ok, true);
});
test('bracketed deductions pass with either sign', () => {
  const f = {
    name: 't',
    blocks: [
      { at: 'r1', text: 'Net | 86 | 100 | (14.00)', cells: ['Net', '86', '100', '(14.00)'].map((text) => ({ text })) }
    ]
  };
  const d = (formula) =>
    verify(
      {
        rule: 'formula',
        exhibits: [{ file: 't', quote: f.blocks[0].text }],
        proof: {
          stated: 'a',
          formula,
          figures: { a: { exhibit: 0, raw: '86' }, b: { exhibit: 0, raw: '100' }, c: { exhibit: 0, raw: '14.00' } }
        }
      },
      [f]
    );
  assert.equal(d('b+c').ok, false);
  assert.equal(d('b-c').ok, false);
  assert.equal(d('b*c').ok, true);
});
test('unknown rules and missing exhibits are refused', () => {
  assert.equal(check({ rule: 'constructor', exhibits: [ex(0)] }).ok, false);
  assert.equal(check({ rule: 'toString', exhibits: [ex(0)] }).ok, false);
  assert.equal(check({ rule: 'said', exhibits: [] }).ok, false);
});
