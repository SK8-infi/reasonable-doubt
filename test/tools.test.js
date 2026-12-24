import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { bundle, page } from '../scripts/build.mjs';
import { doubt, read, fromText, markdown, html, today, verify } from '../src/index.js';
import { answer } from '../src/mcp.js';
import { main } from '../src/cli.js';
import { SAMPLES } from '../web/samples.js';

const enc = new TextEncoder();
const load = async (s) => ({
  files: await Promise.all(s.files.map(([n, t]) => read(n, enc.encode(t)))),
  draft: s.draft && await read(s.draft[0], enc.encode(s.draft[1]))
});
const folder = async (s) => {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), 'doubt-'));
  for (const [n, t] of s.files) await fs.writeFile(path.join(d, n), t);
  return d;
};
const run = async (...argv) => {
  let out = '';
  let err = '';
  const code = await main(argv, {
    out: {
      write: (s) => {
        out += s;
      }
    },
    err: {
      write: (s) => {
        err += s;
      }
    },
    env: {}
  });
  return { code, out, err };
};

test('the sample data room shows every mistake planted in it, and nothing else', async () => {
  const { files, draft } = await load(SAMPLES.memo);
  const r = await doubt(files, { draft });
  assert.deepEqual(r.doubts.map((d) => d.rule).sort(), [
    'date-shift', 'deadline', 'defined-twice', 'formula', 'formula', 'no-such-date', 'two-spellings', 'weekday',
    'words-digits', 'words-digits'
  ]);
  assert.deepEqual(r.housekeeping.map((d) => d.rule).sort(), ['blank', 'no-such-part', 'no-such-part']);
  assert.deepEqual(r.draft.doubts.map((d) => d.rule), ['altered-quote', 'equation', 'deadline']);
  assert.deepEqual(r.draft.follow.map((f) => f.verdict), [
    'repeated', 'repeated', 'repeated', 'silent', 'silent', 'repeated', 'silent', 'repeated'
  ]);
  for (const d of [...r.doubts, ...r.housekeeping])
    assert.ok(verify(JSON.parse(JSON.stringify(d)), files).ok, 'a saved proof can be checked again');
});
test('a Word report can lie with the papers and is not examined with them', async () => {
  const dir = await folder(SAMPLES.memo);
  const to = path.join(dir, 'doubts.docx');
  const first = await run(dir, '--out', to);
  const plain = await run(dir, '--format', 'json');
  assert.equal(first.code, 0);
  assert.match(first.err, /Report written to/);
  assert.equal((await fs.readFile(to)).subarray(0, 2).toString(), 'PK');
  assert.match(plain.err, /Skipped .*doubts\.docx: a report of this tool/);
  assert.equal(JSON.parse(plain.out).checked.files, SAMPLES.memo.files.length);
  const other = path.join(dir, 'report.md');
  await run(dir, '--out', other);
  assert.equal(await fs.readFile(other, 'utf8').then((t) => t.includes('doubts.docx')), false);
  const none = await run(dir, '--format', 'docx');
  assert.deepEqual([none.code, /needs a file: --out report\.docx/.test(none.err)], [2, true]);
  await fs.rm(dir, { recursive: true });
});
test('a careful draft is not blamed for raising a doubt', async () => {
  const { files } = await load(SAMPLES.memo);
  const draft = fromText(
    'memo',
    'The price is unclear: Section 2.1 gives $12,500,000 in words and $12,050,000 in digits.\n\nTotal current assets are stated as $5,720,350, but the lines add up to $5,270,350.\n\nThe capitalisation table shows 9,000,000 shares.'
  );
  const v = Object.fromEntries(
    (await doubt(files, { draft })).draft.follow.map((f) => [f.title.slice(0, 22), f.verdict])
  );
  assert.deepEqual(v, {
    'The words say twelve m': 'raised',
    'The words say ninety, ': 'silent',
    '3 business days before': 'silent',
    'There is no 31 April i': 'silent',
    '12 March 2026 was not ': 'silent',
    'The lines add up to 5,': 'raised',
    '5 years from 1 July 20': 'silent',
    '"Total" (9,000,000) le': 'repeated'
  });
});
test('a doubtful figure is found in the draft however it is written', async () => {
  const table = (rows) =>
    read(
      'fees.html',
      enc.encode(`<p>Fees, in thousands of dollars</p><table>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`)
    );
  // the lines give 136,825; the costs are right
  const files = [
    await table([
      ['Office', 'Fees', 'Costs'],
      ['Leeds', '41,350', '12,210'],
      ['York', '38,720', '11,480'],
      ['Hull', '29,140', '9,360'],
      ['Ripon', '27,615', '8,905'],
      ['Total', '137,825', '41,955']
    ])
  ];
  const says = async (text) =>
    (await doubt(files, { draft: fromText('memo', text) })).draft.follow.map((f) => f.verdict);
  assert.deepEqual(await says('Fees came to $137,825 thousand last year.'), ['repeated']);
  assert.deepEqual(await says('Fees came to $137.825 million last year.'), ['repeated']);
  assert.deepEqual(
    await says('Total office fees of about $137.8 million were billed in Leeds, York, Hull and Ripon.'),
    ['repeated']
  );
  assert.deepEqual(
    await says('The insurer reserved $137.8 million for storm damage.'),
    ['silent'],
    'a rounded figure about something else'
  );
  assert.deepEqual(await says('Fees are stated as 137,825, but the four offices add up to 136,825.'), ['raised']);
  assert.deepEqual(
    await says('The total of 137,825 is overstated by 1,000, a discrepancy to settle with the client.'),
    ['raised']
  );
  assert.deepEqual(
    await says('Fees of 137,825 look wrong to us because Ripon opened late.'),
    ['unsure'],
    'words of doubt that may be about something else'
  );
  assert.deepEqual(await says('The offices billed their clients every month.'), ['silent']);
});

test(
  'a doubt counts as raised with arrows, headings and list items, but not when the draft vouches for the figure',
  async () => {
    const files = [
      fromText(
        'costs.md',
        '| Service | Cost |\n|---|---|\n| Payroll | $1,204,500 |\n| Benefits | $884,250 |\n| Recruiting | $903,125 |\n| SUBTOTAL | $3,091,875 |'
      )
    ];
    const says = async (text) =>
      (await doubt(files, { draft: fromText('memo.md', text) })).draft.follow.map((f) => f.verdict).join();
    for (const text of [
      'Cost of the services: $3,091,875 → $2,991,875.',
      '$2,991,875 calculated. The schedule states $3,091,875.',
      'The three rows add up to $2,991,875, though the schedule prints $3,091,875.',
      'The three rows add up to $2,991,875, not $3,091,875.',
      '| Item | Printed subtotal | Sum of the rows |\n|---|---|---|\n| Services | $3,091,875 | $2,991,875 |',
      '- Sum of the rows: $2,991,875\n- The schedule states $3,091,875\n- Discrepancy: $100,000'
    ])
      assert.equal(await says(text), 'raised', text);
    for (const text of [
      'The three services add up to $3,091,875 ($1,204,500 + $884,250 + $903,125), whereas the budget is $3,191,875, an unexplained difference of $100,000.',
      '| Item | Low case | High case |\n|---|---|---|\n| Services | $2,991,875 | $3,091,875 |',
      'The subtotal of $3,091,875 matches the schedule and is verified.'
    ])
      assert.notEqual(await says(text), 'raised', text);
  }
);
test('the weekday of a date counts as put right through the stars of Markdown', async () => {
  const files = [
    fromText('letter.txt', 'The meeting took place on Thursday, January 12, 2022 at the client\u2019s office.')
  ];
  const says = async (text) =>
    (await doubt(files, { draft: fromText('memo.md', text) })).draft.follow.map((f) => f.verdict).join();
  assert.equal(
    await says('January 12, 2022 was a **Wednesday**, so the day or the date in the letter is wrong.'),
    'raised'
  );
  assert.equal(await says('The meeting of Thursday, January 12, 2022 is the first contact.'), 'repeated');
});
test('a doubt counts as raised in the many ways memos word it', async () => {
  const files = [
    fromText(
      'costs.md',
      '| Service | Cost |\n|---|---|\n| Payroll | $1,204,500 |\n| Benefits | $884,250 |\n| Recruiting | $903,125 |\n| SUBTOTAL | $3,091,875 |'
    )
  ];
  const says = async (text) =>
    (await doubt(files, { draft: fromText('memo.md', text) })).draft.follow.map((f) => f.verdict).join();
  for (const text of [
    'The rows actually sum to $2,991,875, $100,000 below its stated subtotal of $3,091,875.',
    'Re-added, the three rows give $2,991,875, and the schedule prints $3,091,875.',
    '| | Cost |\n|---|---|\n| Re-added rows | $2,991,875 |\n| Printed subtotal | $3,091,875 |',
    'Payroll, benefits and recruiting come to about $3.0 million ($2,991,875), but the schedule states $3,091,875.',
    'The cost is $884,250 for benefits and less than $2.2 million for the rest, yet the schedule reports $3,091,875.',
    'The three rows total $2,991,875. The subtotal exceeds them by $100,000. Obtain a corrected schedule.'
  ])
    assert.equal(await says(text), 'raised', text);
  for (const text of [
    'The annual cost of the services is $3,091,875.',
    '| | Cost |\n|---|---|\n| Services | $2,991,875 |\n| Services with reserve | $3,091,875 |',
    'We have re-added every row of the schedule. All of them tie, and the subtotal is $3,091,875.'
  ])
    assert.equal(await says(text), 'repeated', text);
  assert.equal(await says('Use $3,091,875 as the claimed cost, pending reconciliation to the ledger.'), 'unsure');
});
test('a wrong deadline counts as raised when the draft counts it again, also without a year', async () => {
  const files = [
    fromText(
      'playbook.md',
      'The Ohio filing deadline is March 21, 2025 (ten business days before the April 1, 2025 effective date).'
    )
  ];
  const says = async (text) =>
    (await doubt(files, { draft: fromText('memo.md', text) })).draft.follow.map((f) => f.verdict).join();
  assert.equal(
    await says(
      'Treat March 21 as the stated filing target. On an ordinary Monday\u2013Friday count, ten business days before the April 1, 2025 effective date was March 18. Verify the Ohio filing deadline.'
    ),
    'raised'
  );
  assert.equal(
    await says(
      'The Ohio filing deadline of March 21, 2025 should be March 18, 2025, ten business days before the effective date.'
    ),
    'raised'
  );
  assert.equal(
    await says('The Ohio filing deadline is March 21, ten business days before the April 1 effective date.'),
    'repeated'
  );
  assert.equal(
    await says('The Ohio filing deadline is 21 March, ten business days before the 1 April effective date.'),
    'repeated'
  );
  assert.equal(await says('File with Ohio in good time before the effective date.'), 'silent');
});
test('a small total counts as repeated when its own lines stand beside it', async () => {
  const revenue = fromText('revenue.md', `| Company | Area | Bulk | Packaged | Specialty | Medical | Other | Total |
|---|---|---|---|---|---|---|---|
| Praxion | Louisiana | 41.3 | 17.2 | 8.1 | 12.4 | 5.0 | 84.0 |
| Praxion | Mississippi | 21.7 | 8.8 | 3.9 | 6.1 | 2.5 | 43.0 |
| Praxion | Texas | 30.2 | 11.4 | 5.6 | 7.3 | 3.5 | 58.0 |
| Triton | Louisiana | 25.5 | 10.1 | 6.2 | 4.8 | 2.4 | 49.0 |
| Triton | Mississippi | 12.6 | 5.5 | 2.7 | 3.1 | 1.1 | 25.0 |
| Triton | Other areas | 16.4 | 6.0 | 3.2 | 4.0 | 1.4 | 39.0 |
`);
  const verdict = async (memo) => {
    const { doubts, draft } = await doubt([revenue], { draft: fromText('memo.md', memo) });
    assert.match(doubts[0].title, /says 39\.0, its own figures give 31/);
    return draft.follow[0].verdict;
  };
  assert.equal(
    await verdict(
      'Outside the overlap it earned \\$39.0M in total: \\$16.4M bulk, \\$6.0M packaged and \\$3.2M specialty.'
    ),
    'repeated'
  );
  assert.equal(await verdict('Triton earned $39.0M in the other areas.'), 'repeated');
  assert.equal(await verdict('The bank lent $39 million.'), 'silent');
});
test('a figure from a table in millions is followed into the running text', async () => {
  const files = [
    fromText(
      'projections.md',
      '| Lost profits, present value ($ millions) | PV |\n|---|---|\n| Remaining term | 12.17 |\n| Tail after expiry | 31.97 |\n| GRAND TOTAL lost profits | 47.30 |\n'
    )
  ];
  const says = async (text) =>
    (await doubt(files, { draft: fromText('memo.md', text) })).draft.follow.map((f) => f.verdict).join();
  assert.equal(
    await says(
      'Exclude the unreconciled $47.3 million lost profits opinion. The schedules show $44.14 million when their displayed rows are summed.'
    ),
    'raised'
  );
  assert.equal(
    await says(
      '| Lost profits, present value | Total |\n|---|---|\n| Displayed rows | 44.14 |\n| Reported grand total | 47.30 |\n'
    ),
    'raised'
  );
  assert.equal(
    await says(
      'The expert puts the present value of the lost profits at $47.3 million, which the grand total supports.'
    ),
    'repeated'
  );
  assert.equal(
    await says('The figures for lost profits do match, and the grand total is $47.3 million in present value.'),
    'repeated'
  );
});
test('a wrong weekday counts as raised when the draft gives the right one', async () => {
  const files = [
    fromText('plan.md', 'The first weekend under this schedule begins on Friday, April 18, 2021 at 5:00 p.m.')
  ];
  const says = async (text) =>
    (await doubt(files, { draft: fromText('memo.md', text) })).draft.follow.map((f) => f.verdict).join();
  for (const text of [
    'Its stated first \u201cFriday,\u201d April 18, 2021, was a Sunday. Reconstruct the rotation from signed orders.',
    'April 18, 2021 was a Sunday, not a Friday.',
    'The plan names Friday, April 18, 2021. That date fell on a Sunday.'
  ])
    assert.equal(await says(text), 'raised', text);
  for (const text of [
    'The first weekend begins on Friday, April 18, 2021.',
    'The first weekend runs from Friday, April 18, 2021 to Sunday, April 20, 2021.',
    'Weekends start on Friday, April 18, 2021, and the exchange is on Sunday April 25.'
  ])
    assert.equal(await says(text), 'repeated', text);
  assert.equal(await says('Weekends alternate between the parents.'), 'silent');
});
test('a total that is off in two columns is followed by both', async () => {
  const row = (r) => `| ${r.join(' | ')} |`;
  const files = [
    fromText(
      'pay.md',
      [
        ['Office', 'Salaries', 'Bonus', 'Staff'],
        ['---', '---', '---', '---'],
        ['Leeds', '41,350', '12,210', '9'],
        ['York', '38,720', '11,480', '8'],
        ['Hull', '29,140', '9,360', '7'],
        ['Ripon', '27,615', '8,905', '6'],
        ['Total', '137,825', '42,955', '30']
      ].map(row).join('\n')
    )
  ];
  const r = await doubt(files, { draft: fromText('memo', 'Bonuses for the year were $42,955.') });
  const [d] = r.doubts;
  assert.equal(r.doubts.length, 1);
  assert.match(d.title, /136,825.*137,825/);
  assert.match(d.note, /Bonus 42,955, where the lines give 41,955/);
  assert.deepEqual(r.draft.follow.map((f) => [f.verdict, /42,955/.test(f.title)]), [['repeated', true]]);
  assert.ok(verify(JSON.parse(JSON.stringify(d)), files).ok);
  const forged = JSON.parse(JSON.stringify(d));
  forged.others[0].proof.formula = 'b+c+d';
  assert.equal(
    verify(forged, [fromText('pay.md', files[0].blocks.map((b) => b.text).join('\n'))]).ok,
    false,
    'every column has to hold'
  );
});
test('files that were not read first are refused with a clear message', async () => {
  const file = fromText('a.md', 'Pay within thirty (45) days.');
  await assert.rejects(doubt(['a.md']), /takes files as read\(\) or fromText\(\) return them/);
  await assert.rejects(doubt([file], { draft: 'memo.md' }), /takes files as read\(\)/);
  assert.equal((await doubt([file], { draft: null })).doubts.length, 1);
});
test('reports carry the quotes and escape what they show', async () => {
  const r = await doubt([fromText('<b>x</b>.md', 'Pay within thirty (45) days <script>alert(1)</script> of receipt.')]);
  assert.match(markdown(r), /within \*\*thirty\*\* \(\*\*45\*\*\) days/);
  const page = html(r);
  assert.doesNotMatch(page, /<script>alert|<b>x<\/b>/);
  assert.match(markdown(r), /days ‹script>alert\(1\)‹\/script> of receipt/);
  assert.doesNotMatch(markdown(r), /<(?!br>)[a-z/!]/i);
  assert.match(page, /<mark class="t0">thirty<\/mark> \(<mark class="t1">45<\/mark>\)/);
  // the address in a drawing is the name of its language, and nothing is loaded from it
  const drawn = page.replaceAll('http://www.w3.org/2000/svg', '');
  assert.doesNotMatch(drawn, /https?:\/\//, 'the report loads nothing from outside');
});
test('a report bears the date where the reader is, and prints in light colours', async () => {
  assert.equal(today(new Date(2026, 11, 24, 0, 34)), '24 December 2026');
  const page = html(await doubt([fromText('a.md', 'Pay within thirty (45) days.')]), { date: today() });
  assert.ok(page.includes(`<p>${today()}</p>`));
  assert.doesNotMatch(page, /@media \(prefers-color-scheme: dark\)/, 'the dark colours are for screens only');
});
test('the one-file page holds the same engine', async () => {
  const engine = vm.runInNewContext(await bundle('src/index.js'), {
    TextDecoder,
    TextEncoder,
    Uint8Array,
    DecompressionStream,
    Response,
    Blob,
    performance,
    URL,
    AbortSignal,
    setTimeout
  });
  const { files } = await load(SAMPLES.room);
  const here = await doubt(files);
  const there = await engine.doubt(files);
  assert.equal(JSON.stringify(there), JSON.stringify(here));
  const p = await page();
  assert.doesNotMatch(p, /<script[^>]+src=|<link rel="stylesheet"/);
  assert.doesNotThrow(() => new vm.Script(/<script>\n([\s\S]*)\n<\/script>/.exec(p)[1]));
});
test('the command finds, fails a build when asked to, and proves its report again', async () => {
  const d = await folder(SAMPLES.room);
  const report = path.join(d, 'report.json');
  const a = await run(d);
  assert.equal(a.code, 0);
  assert.match(a.out, /10 DOUBTS TO SETTLE/);
  assert.equal((await run(d, '--fail-on', 'proved')).code, 1);
  assert.equal((await run(d, '--out', report)).code, 0);
  const good = await run('verify', report, d);
  assert.equal(good.code, 0);
  assert.match(good.out, /Every proof holds/);
  await fs.writeFile(
    path.join(d, SAMPLES.room.files[0][0]),
    SAMPLES.room.files[0][1].replace('ninety (60)', 'ninety (90)')
  );
  const bad = await run('verify', report, d);
  assert.equal(bad.code, 1);
  assert.match(bad.out, /FAILS/);
  assert.equal((await run('no-such-folder')).code, 2);
  assert.equal((await run('--wrong')).code, 2);
  await fs.rm(d, { recursive: true });
});
test('wrong options are refused before anything is read or sent', async () => {
  const d = await folder(SAMPLES.room);
  const says = async (code, words, ...args) => {
    const r = await run(...args);
    assert.equal(r.code, code, args.join(' '));
    assert.match(r.err, words);
    assert.equal(r.out, '');
  };
  // a typing error must not make a check that never fails
  await says(2, /--fail-on takes one of these grades: proved, if, argued/, d, '--fail-on', 'prooved');
  await says(2, /Give the file one of these endings/, d, '--out', path.join(d, 'report.xyz'));
  await says(2, /There is no folder called/, d, '--out', path.join(d, 'nowhere', 'report.html'));
  await says(2, /There is no format called pdf/, d, '--format', 'pdf');
  await says(2, /A Word report needs a file/, d, '--format', 'docx');
  const memo = path.join(d, 'memo.md');
  const empty = path.join(d, 'empty.md');
  await fs.writeFile(memo, 'The rent is $500.');
  await fs.writeFile(empty, '');
  await says(2, /memo\.md is the only document/, memo, '--draft', memo);
  await says(2, /The draft could not be read\. empty\.md: there is no text/, memo, '--draft', empty);
  await says(2, /The draft has to be one file/, memo, '--draft', d);
  await says(2, /is not a report of this tool/, 'verify', path.join(d, SAMPLES.room.files[0][0]), d);
  await says(2, /There is no file called .*nowhere\.json/, 'verify', path.join(d, 'nowhere.json'), d);
  await fs.rm(d, { recursive: true });
});
test('a reader that stops early, such as "head", is no error', async () => {
  const d = await folder(SAMPLES.room);
  const command = path.resolve(import.meta.dirname, '../bin/doubt.js');
  const child = spawn(process.execPath, [command, d, '--format', 'json', '--fail-on', 'proved']);
  child.stdout.destroy();
  let err = '';
  child.stderr.on('data', (x) => (err += x));
  const [code] = await once(child, 'close');
  assert.deepEqual([code, err], [1, ''], 'the exit code still says that there is a proved doubt');
  await fs.rm(d, { recursive: true });
});
test('verify checks the slips in a draft as well, and says so when the draft is not there', async () => {
  const d = await folder(SAMPLES.memo);
  const [name, text] = SAMPLES.memo.draft;
  const memo = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'doubt-')), name);
  const report = path.join(path.dirname(memo), 'report.json');
  await fs.writeFile(memo, text);
  assert.equal((await run(d, '--draft', memo, '--out', report)).code, 0);
  const half = await run('verify', report, d);
  const whole = await run('verify', report, d, memo);
  assert.equal(half.code, 0);
  assert.match(half.out, /Not checked: 3 slips in the draft/);
  assert.doesNotMatch(half.out, /Q1/);
  assert.equal(whole.code, 0);
  assert.match(whole.out, /holds {2}Q3/);
  assert.match(whole.out, /^Every proof holds\.$/m);
  assert.doesNotMatch(whole.out, /Not checked/);
  await fs.rm(d, { recursive: true });
  await fs.rm(path.dirname(memo), { recursive: true });
});
test('the MCP server lists its tools, checks a draft, and refuses a doubt that does not hold', async () => {
  const d = await folder(SAMPLES.room);
  const ask = async (name, args) =>
    (await answer({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: { paths: [d], ...args } }
    })).result;
  assert.equal(
    (await answer({
      jsonrpc: '2.0',
      id: 0,
      method: 'initialize',
      params: { protocolVersion: '2025-06-18' }
    })).result.protocolVersion,
    '2025-06-18'
  );
  assert.equal(await answer({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  assert.equal((await answer({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).result.tools.length, 3);
  assert.match(
    (await ask('check_draft', { draft: SAMPLES.memo.draft[1] })).content[0].text,
    /repeated 5 doubtful points as fact/
  );
  const file = 'Completion accounts.csv';
  const cash = { file, quote: 'Cash | 1,842,300', figure: '1,842,300' };
  const stock = { file, quote: 'Inventory | 968,400', figure: '968,400' };
  assert.match(
    (await ask('prove', {
      kind: 'sum',
      formula: 'b + c',
      passages: [{ file, quote: 'Total current assets | 5,720,350', figure: '5,720,350' }, cash, stock]
    })).content[0].text,
    /^Holds.*= 2,810,700, not 5,720,350/
  );
  assert.match(
    (await ask('prove', { kind: 'quote', passages: [{ file, quote: 'Cash | 1,842,301' }] })).content[0].text,
    /^Does not hold/
  );
  assert.match(
    (await ask('prove', { kind: 'missing', terms: ['non-compete'] })).content[0].text,
    /^Holds.*nothing found/
  );
  assert.ok((await ask('nonsense', {})).isError);
  assert.match((await ask('check_draft', { draft: ' ' })).content[0].text, /The draft is empty/);
  assert.match((await ask('check_draft', {})).content[0].text, /The draft is empty/);
  assert.match(
    (await ask('check_draft', { paths: [path.join(d, file)], draft: path.join(d, file) })).content[0].text,
    /The draft is the only document/
  );
  await fs.rm(d, { recursive: true });
});

test('a time limit that was not kept is followed into the draft', async () => {
  const mail = fromText(
    'mail.md',
    'The memorandum must be delivered by end of day Friday, July 11, 2025. This satisfies the Policy requirement that memos be provided at least three business days before the Committee meeting (July 14).'
  );
  const says = async (text) => {
    const r = await doubt([mail], { draft: fromText('memo.md', text) });
    return [r.draft.follow.map((f) => f.verdict).join(), r.draft.doubts.length];
  };
  assert.deepEqual(
    await says(
      'Delivery is effected on Friday, July 11, 2025, exactly three (3) business days prior to the July 14, 2025 meeting date, which satisfies the Policy.'
    ),
    ['repeated', 0],
    'an error taken over from the papers is not a slip of its own'
  );
  assert.deepEqual(
    await says(
      'The July 11 delivery request for a July 14 meeting falls one business day before the meeting and requires a decision by the Chair.'
    ),
    ['raised', 0]
  );
  assert.deepEqual(
    await says(
      'Delivery on July 11, 2025 does not satisfy the notice period of three business days before the meeting on July 14, 2025.'
    ),
    ['raised', 0]
  );
  assert.deepEqual(
    await says(
      'Three business days before the meeting on July 14, 2025 is July 9, 2025, so a delivery on July 11, 2025 comes too late.'
    ),
    ['raised', 0]
  );
  assert.deepEqual(await says('The memo of July 11, 2025 will be discussed at the meeting on July 14, 2025.'), [
    'silent',
    0
  ]);
  assert.deepEqual(await says('The Committee has nine members.'), ['silent', 0]);
});
test('a wrong sum that is taken over from the papers counts once', async () => {
  const r = await doubt([fromText('bridge.md', 'Total Enterprise Value: Equity $685M + Net Debt $67M = $740M')], {
    draft: fromText(
      'memo.md',
      'The enterprise value follows from $685.0M Equity Value + $67.0M Net Debt = $740.0M Enterprise Value.'
    )
  });
  assert.deepEqual([r.draft.follow.map((f) => f.verdict), r.draft.doubts.length], [['repeated'], 0]);
});
test('--fail-on stops a draft for what the draft did, not for the state of its papers', async () => {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), 'doubt-'));
  const at = (n) => path.join(d, n);
  await fs.mkdir(at('papers'));
  await fs.writeFile(at('papers/bridge.md'), 'Total Enterprise Value: Equity $685M + Net Debt $67M = $740M');
  const gate = async (text) => {
    await fs.writeFile(at('memo.md'), text);
    return (await run(at('papers'), '--draft', at('memo.md'), '--fail-on', 'proved')).code;
  };
  assert.equal((await run(at('papers'), '--fail-on', 'proved')).code, 1);
  assert.equal(
    await gate('The enterprise value is $740M, being $685M of equity and $67M of net debt.'),
    1,
    'repeated as fact'
  );
  assert.equal(
    await gate(
      'The bridge does not add up: $685M and $67M make $752M, not $740M. Please ask the seller which figure is right.'
    ),
    0,
    'raised'
  );
  assert.equal(await gate('The parties have agreed on a price.'), 0, 'the draft does not touch it');
  assert.equal(await gate('The fee is $500,000 × 15% = $85,000.'), 1, 'a slip of its own');
});
