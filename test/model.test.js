import test from 'node:test';
import assert from 'node:assert/strict';
import { fromText } from '../src/read/index.js';
import { layOut, readings, figureAt, point } from '../src/model/matter.js';
import { propose, redirect, order } from '../src/model/examine.js';
import { settle } from '../src/examine.js';
import { doubt, markdown, html, docx, read } from '../src/index.js';
import { terminal } from '../src/report/terminal.js';

const files = [
  fromText(
    'agreement.md',
    'The purchase price is $5,000,000.\n\nThe permit starts on September 1, 2025 and runs for 18 months, ending on February 28, 2027.\n\nThe seller will “promptly” deliver the records.\n\nTax is $45,864, plus $682,500, less $14,000, in all $724,364.'
  ),
  fromText(
    'memo.md',
    'Dana Ortiz prepared this memo.\n\nThe price agreed is $5,250,000.\n\nThe agreement was signed by Daniel Ortiz.'
  )
];
const says = (answers) => async (prompt, { step }) =>
  ['missing', 'sums'].includes(step) && prompt.startsWith('===== DOCUMENT 2') ? 'NONE' : answers[step] ?? 'NONE';
const run = async (answers) => settle((await propose(files, says(answers), { only: Object.keys(answers) })).raw, files);

test('passages are numbered once across all documents', () => {
  const [t] = readings(layOut(files), files, 1e6);
  assert.match(t, /\[1\] The purchase price/);
  assert.match(t, /\[5\] Dana Ortiz/);
});
test('a long matter is split so that every pair of documents is read together', () => {
  const big = ['a', 'b', 'c', 'd'].map((n) =>
    fromText(`${n}.txt`, Array.from({ length: 40 }, (_, i) => `${n}${i} ${'word '.repeat(20)}`).join('\n\n')));
  const all = readings(layOut(big), big, 9500);
  for (const x of big)
    for (const y of big)
      assert.ok(all.some((t) => t.includes(x.name) && t.includes(y.name)), `${x.name} with ${y.name}`);
  assert.ok(all.every((t) => t.length <= 9900), all.map((t) => t.length).join());
});
test('a figure counts only if the page has it', () => {
  const m = layOut(files);
  assert.equal(figureAt(m, 1, '$5,000,000').q.value, 5e6);
  assert.equal(figureAt(m, 2, '$5,000,000').q.value, 5e6, 'one passage off is forgiven');
  assert.equal(figureAt(m, 1, '$5,000,001'), null);
});
test('a quote is found despite curly quotes and case, and comes back as printed', () => {
  const e = point(layOut(files), 3, 'the seller will "promptly" deliver');
  assert.match(e.quote, /The seller will “promptly” deliver/);
  assert.equal(point(layOut(files), 3, 'the seller may deliver'), null);
});
test('the calculator decides, not the model', async () => {
  const { doubts, rejected } = await run({
    sums:
      'CALC | [4] $724,364 = [4] $45,864 + [4] $682,500 - [4] $14,000 | total tax\nDATE | [2] February 28, 2027 = [2] September 1, 2025 + [2] 18 months | last day of the permit\nCALC | [4] $724,364 = [4] $999 + [4] $14,000 | invented'
  });
  assert.equal(doubts.length, 1);
  assert.match(doubts[0].shown, /= \$714,364, not \$724,364/);
  assert.match(rejected[0].why, /dates agree/);
});
test('the ledger shows a conflict nobody pointed out', async () => {
  const { doubts } = await run({
    ledger:
      'FACT | purchase price | [1] "$5,000,000" | [6] "$5,250,000"\nFACT | author | [5] "Dana Ortiz" | [7] "Daniel Ortiz"\nFACT | price | [1] "$5,000,000" | [1] "$5,000,000"'
  });
  assert.deepEqual(doubts.map((d) => d.rule).sort(), ['same-fact', 'same-quantity']);
  assert.ok(doubts.every((d) => d.grade === 'if' && d.premise));
});
test('an absence is proved by a search, and becomes a reading when the search finds something', async () => {
  const { doubts } = await run({
    missing:
      'MISSING | There is no indemnity | [1] "purchase price" | practice | indemnity; hold harmless | loss | 80\nMISSING | Records are not described | [3] "deliver the records" | practice | purchase price | gap | 40'
  });
  assert.deepEqual(doubts.map((d) => [d.rule, d.grade]), [['absent', 'if'], ['said', 'argued']]);
  assert.ok(doubts[1].near.length);
});
test('made-up quotes are dropped', async () => {
  const { doubts } = await run({
    clashes:
      'CLASH | [1] "price is $5,000,000" | [6] "price agreed is $5,250,000" | two prices | money | 90\nCLASH | [1] "the buyer shall pay nothing" | [6] "price agreed" | nonsense | x | 90'
  });
  assert.equal(doubts.length, 1);
});
test('the review can only drop a doubt by quoting the page', async () => {
  const { doubts } = await run({
    clashes:
      'CLASH | [1] "price is $5,000,000" | [6] "price agreed is $5,250,000" | two prices | money | 90\nWRONG | [3] "deliver the records" | nothing is due | x | 50'
  });
  await redirect(doubts, files, async () =>
    '1 | SETTLED | "words that are not there"\n2 | SETTLED | "will “promptly” deliver"');
  assert.deepEqual(doubts.map((d) => d.reviewed), ['stands', 'explained']);
});
test('doubts are put in order, and doubles join the better proof', async () => {
  const d = [
    { title: 'a', grade: 'argued', exhibits: [] },
    { title: 'b', grade: 'proved', exhibits: [] },
    { title: 'c', grade: 'if', exhibits: [] },
    { title: 'd', grade: 'argued', exhibits: [] }
  ];
  // names points whatever order they are shown in
  const by = (want) => async (prompt) =>
    want.map((g) => g.map((t) => new RegExp(`^(\\d+)\\. ${t}$`, 'm').exec(prompt)[1]).join(', ')).join('\n');
  const k = await order(d, by([['c'], ['a', 'b']]));
  assert.deepEqual(k.map((x) => [x.title, x.top, x.also?.[0].title]), [
    ['c', true, undefined],
    ['b', true, 'a'],
    ['d', false, undefined]
  ]);
  assert.equal(
    (await order(d, async () => {
      throw new Error('down');
    })).length,
    4
  );
});
test('the review reads answers that number every line "1", and cannot talk a proof away', async () => {
  const make = (grade) => ({
    title: 'x',
    grade,
    weight: 50,
    exhibits: [{ file: 'a.md', at: 'line 1', quote: 'Total 5' }]
  });
  const d = [make('proved'), make('argued'), make('if')];
  const f = [fromText('a.md', 'Total 5')];
  await redirect(d, f, async () => '1 | NO | no\n1 | NO | no\n1 | YES | 77');
  assert.deepEqual(d.map((x) => [x.reviewed, x.weight]), [['stands', 30], ['mistaken', 50], ['stands', 77]]);
});
test('calculation lines are read in the many ways models write them', async () => {
  const f = [
    fromText(
      'n.md',
      'Rent is $240,000 a year at 7.2% interest, so $1,540 a month.\n\nThe seven areas are 1,200 square feet and 800 square feet, together 2,100 square feet.\n\nThe share is 3 of 8 sites, or 40%.'
    )
  ];
  const run1 = async (line) => {
    const r = settle((await propose(f, async () => line, { only: ['sums'] })).raw, f);
    return r.doubts[0]?.shown ?? r.rejected[0]?.why ?? null;
  };
  assert.match(await run1('CALC | [1] $1,540 = [1] $240,000 * 7.2% / 12 | monthly interest'), /= \$1,440, not \$1,540/);
  assert.match(
    await run1('**CALC** | [1] "$1,540" = ([1] "$240,000" × [1] "7.2%") ÷ 12 | monthly interest'),
    /not \$1,540/
  );
  assert.match(
    await run1('- CALC | [2] 2,100 square feet = [2] 1,200 square feet + [2] 800 square feet | area'),
    /= 2,000, not 2,100/
  );
  assert.equal(await run1('CALC | [1] $1,540 = [1] $1,540 | rent'), null, 'a figure is not a result of itself');
  assert.equal(await run1('CALC | [1] $1,540 = [1] $250,000 * 7.2% / 12 | not on the page'), null);
  assert.equal(await run1('CALC | [1] $1,540 = process.exit(1) + [1] 7.2% | x'), null);
});
test('questions that stay without an answer are named in every report, and no answer at all is an error', async () => {
  const half = async (prompt, { step }) => {
    if (['sums', 'clashes', 'order', 'draft'].includes(step)) throw new Error('down');
    return 'NONE';
  };
  const said = [];
  const r = await doubt(files, {
    ask: half,
    draft: fromText('draft.md', 'The price is $5,000,000.'),
    onStep: (step, n, e) => {
      if (e) said.push(step);
    }
  });
  assert.ok(said.includes('sums') && said.includes('clashes'));
  assert.ok(r.stats.failed >= 3 && r.stats.failed < r.stats.asked);
  const line = `The language model did not answer ${r.stats.failed} of ${r.stats.asked} questions, so it may have missed something.`;
  for (const t of [
    markdown(r),
    html(r),
    terminal(r),
    (await read('r.docx', docx(r))).blocks.map((b) => b.text).join('\n')
  ])
    assert.ok(t.replace(/\s+/g, ' ').includes(line));
  assert.doesNotMatch(markdown(await doubt(files, { ask: async () => 'NONE' })), /did not answer/);
  await assert.rejects(
    doubt(files, {
      ask: async () => {
        throw new Error('nobody there');
      }
    }),
    /nobody there/
  );
});
test('a doubt that the model passes over in a draft is followed without it', async () => {
  const papers = [
    fromText(
      'a.md',
      'Pay within thirty (45) days.\n\nThe fee is Five Hundred Dollars ($600) a month.\n\nThe term starts on February 30, 2025.'
    )
  ];
  const draft = fromText('memo.md', 'The invoice is due within 45 days. The monthly fee is $600.');
  const only = async (prompt, { step }) =>
    step === 'draft' ? '1 | TOUCHED | "The invoice is due within 45 days."' : 'NONE';
  const r = await doubt(papers, { ask: only, draft });
  assert.equal(r.draft.follow.length, r.doubts.length, 'no doubt goes missing');
  assert.equal(r.draft.follow[0].verdict, 'touched');
  assert.deepEqual(r.draft.follow.slice(1).map((f) => f.verdict).sort(), ['repeated', 'silent']);
  for (const t of [markdown(r), html(r)]) {
    assert.match(t, /Touched the subject, gave no warning/);
    assert.doesNotMatch(t, /undefined/);
  }
});
