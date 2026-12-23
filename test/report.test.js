// The reports: what they say about a draft, and about a total that is wrong in several columns.
import test from 'node:test';
import assert from 'node:assert/strict';
import { doubt, read, fromText, markdown, html, docx } from '../src/index.js';
import { terminal } from '../src/report/terminal.js';
import { verdictOn, isReport, FOLLOW } from '../src/report/words.js';

const staff =
  '| Site | Full time | Seasonal | All staff |\n|---|---|---|---|\n| Lakeside | 285 | 130 | 415 |\n| Hilltop | 240 | 145 | 385 |\n| Riverbend | 220 | 155 | 375 |\n| Stonegate | 195 | 165 | 360 |\n| Total | 1,040 | 595 | 1,635 |\n';

test('every wrong column of a total is named in every report', async () => {
  const r = await doubt([fromText('staff.md', staff)]);
  const wrong = r.doubts.filter((d) => /"Total"/.test(d.title));
  assert.equal(wrong.length, 1);
  assert.equal(wrong[0].others.length, 1);
  for (const text of [markdown(r), html(r), terminal(r)]) {
    const flat = text.replace(/&#34;/g, '"').replace(/\s+/g, ' ');
    assert.match(flat, /The lines add up to 1,535, but "Total" says 1,635/);
    assert.match(flat, /The same total is off in 1 other column: Full time 1,040, where the lines give 940/);
  }
});

test('the sentence on a draft counts what it raised, repeated, passed over and only mentioned', () => {
  const follow = ['raised', 'repeated', 'repeated', 'silent', 'unsure'].map((verdict, i) => ({
    id: `D${i}`,
    title: '',
    verdict
  }));
  assert.equal(
    verdictOn({ doubts: [], follow }),
    'The draft repeated 2 doubtful points as fact, gave no warning about 1 more, mentioned 1 point in a way that a person has to read and raised 1.'
  );
  assert.equal(verdictOn({ doubts: [], follow: [] }), 'Every quotation and sum in the draft checks out.');
});

test('the Word report holds the same words as the Markdown one, and reads back whole', async () => {
  const files = [
    fromText(
      'Lease & <notes>.md',
      'The rent for "Suite 4" is Five Thousand Dollars ($6,000) a month.\n\nAll | sums are in dollars.'
    ),
    fromText('staff.md', staff)
  ];
  const r = await doubt(files, {
    draft: fromText(
      'memo.md',
      'The rent for Suite 4 is $6,000 a month. "The rent for "Suite 4" is Five Thousand Dollars"'
    )
  });
  const bytes = docx(r);
  const back = await read('report.docx', bytes);
  const said = back.blocks.map((b) => b.text).join('\n');
  assert.equal(new TextDecoder().decode(bytes.slice(0, 2)), 'PK');
  assert.deepEqual(docx(r), bytes); // equal reports are equal files
  assert.match(said, /^Reasonable Doubt: \d+ doubts to settle/);
  for (const d of [...r.doubts, ...r.draft.doubts]) {
    assert.ok(said.includes(d.title), d.title);
    if (d.shown) assert.ok(said.includes(d.shown), d.shown);
    assert.ok(said.includes(d.ask));
  }
  assert.ok(said.includes('Lease & <notes>.md, line 1'));
  assert.ok(said.includes('The rent for "Suite 4" is Five Thousand Dollars ($6,000) a month.'));
  assert.doesNotMatch(said, /\*\*|<br>/);
  assert.ok(r.draft.follow.some((f) => f.quote));
  for (const f of r.draft.follow) { // what the draft does with each doubt, with its own words as the proof
    const cell = back.blocks.find((b) => b.cells?.length === 2 && b.cells[0].text === f.title)?.cells[1].text;
    assert.ok(cell?.startsWith(FOLLOW[f.verdict]), `${f.title}: ${cell}`);
    if (f.quote) assert.ok(cell.includes(f.at) && cell.includes(f.quote.replace(/\s+/g, ' ')), cell);
  }
});

test('a Word report survives signs that XML does not allow', async () => {
  const r = await doubt([fromText('odd.md', 'Pay fifteen (20) days after\u0007 notice \u{1F4C4} \u2014 na\u00efve.')]);
  const back = await read('r.docx', docx(r));
  assert.equal(r.doubts.length, 1);
  assert.ok(back.blocks.some((b) => b.text.includes('\u{1F4C4} \u2014 na\u00efve')));
});

test('the tool knows its own reports, whatever their form, and nothing else', async () => {
  const r = await doubt([fromText('staff.md', staff)]);
  const bytes = (t) => new TextEncoder().encode(t);
  for (const f of [
    await read('a.docx', docx(r)),
    await read('a.md', bytes(markdown(r))),
    await read('a.html', bytes(html(r, { date: '2026-01-02' })))
  ])
    assert.equal(isReport(f), true, f.name);
  for (const t of [
    'Reasonable Doubt Holdings LLC\n\nThis agreement has 3 parties.',
    'Memo\n\nReasonable Doubt: 3 doubts to settle',
    staff
  ])
    assert.equal(isReport(fromText('x.md', t)), false, t);
});
