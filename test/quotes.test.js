import test from 'node:test';
import assert from 'node:assert/strict';
import { fromText } from '../src/read/index.js';
import { examine } from '../src/examine.js';
import { clip } from '../src/draft.js';

const source = fromText(
  'lease.txt',
  'The Tenant shall pay each invoice within thirty (45) days of receipt, without set-off or deduction of any kind.\n\nThe Landlord may not enter the premises without two days’ written notice.'
);
const draft = (t) => examine([source], { draft: fromText('memo.md', t) });

test('a quotation that tidies up the source is caught', () => {
  const { draft: [d] } = draft('Under the lease, “pay each invoice within forty-five (45) days of receipt” applies.');
  assert.equal(d.rule, 'altered-quote');
  assert.equal(d.grade, 'proved');
  assert.match(d.title, /source says "thirty", the draft says "forty-five"/);
  assert.equal(d.weight, 90);
  assert.equal(d.exhibits[0].quote.slice(...d.exhibits[0].mark[0]), 'forty-five');
  assert.equal(d.exhibits[1].quote.slice(...d.exhibits[1].mark[0]), 'thirty');
});
test('a dropped "not" is caught', () =>
  assert.match(
    draft('The lease says "The Landlord may enter the premises without two days\' written notice."').draft[0].title,
    /the draft leaves out "not"/
  ));
test('true quotations pass, whatever the quotation marks, case or punctuation', () => {
  const r = draft(
    'It says "the tenant shall pay each invoice within thirty (45) days of receipt", and “without two days\' written notice”.'
  );
  assert.deepEqual(r.draft, []);
  assert.equal(r.checked.quotes, 2);
});
test('dots and square brackets are honest edits', () =>
  assert.deepEqual(
    draft(
      'It says "The Tenant shall pay each invoice ... without set-off or deduction of any kind" and "[t]he Landlord may not enter the premises [at all] without two days\' written notice".'
    ).draft,
    []
  ));
test('quotations from elsewhere are left alone', () =>
  assert.deepEqual(
    draft('As Holmes wrote, "The life of the law has not been logic: it has been experience."').draft,
    []
  ));
test('the draft gets its own arithmetic checked', () =>
  assert.deepEqual(
    draft('| Item | Cost |\n| Rent | $500 |\n| Water | $25 |\n| Power | $75 |\n| Total | $650 |').draft.map((d) =>
      d.rule),
    ['formula']
  ));
test('text between two quotations is not a quotation', () =>
  assert.deepEqual(
    draft(
      'The "Tenant" shall pay each invoice within forty-five (45) days of receipt, says the "Landlord" to all of them.'
    ).draft,
    []
  ));
test('proposed wording is not a quotation', () =>
  assert.deepEqual(
    draft(
      'We propose the following: "The Tenant shall pay each invoice within sixty (60) days of receipt, without set-off or deduction of any kind."'
    ).draft,
    []
  ));
test('the line numbers of a transcript do not count', () => {
  const t = fromText(
    't.txt',
    '1 If a claim required a runner who runs a mile 21 in less than 10 minutes, you could not.'
  );
  assert.deepEqual(
    examine([t], { draft: fromText('m', 'He said "a runner who runs a mile in less than 10 minutes" twice.') }).draft,
    []
  );
});

test('an excerpt of the draft is cut between words, and still holds the place it is about', () => {
  const text = `${'The parties agree on many small things. '.repeat(8)}Either side may walk away by 18 May 2026. ${'Nothing else follows from this. '.repeat(12)}`;
  const at = text.indexOf('18 May');
  const cut = clip(text, at);
  assert.match(cut, /18 May 2026/);
  const words = cut.replace(/^\.\.\.|\.\.\.$/g, '').split(' ');
  const all = new Set(text.split(' '));
  assert.ok(words.every((w) => all.has(w)), cut);
  assert.equal(clip('short', 2), 'short');
  assert.match(clip('x'.repeat(900), 450), /^\.\.\.x+\.\.\.$/);
});
