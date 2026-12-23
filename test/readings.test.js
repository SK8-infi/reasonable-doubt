// The false alarms of the third sealed round, one by one. Each harmless passage has a twin with a real slip that must
// still be caught.
import test from 'node:test';
import assert from 'node:assert/strict';
import { read, fromText } from '../src/read/index.js';
import { examine } from '../src/examine.js';
import { doubt } from '../src/index.js';
import { quantities } from '../src/quantity.js';
import { wordsToNumber } from '../src/words.js';
import { equations } from '../src/equation.js';
import { slipped, TOTAL } from '../src/checks/table/read.js';

const say = (text) => examine([fromText('t.md', text)]).doubts.map((d) => d.title);
const grid = (rows) =>
  rows.map((x) => `| ${x.join(' | ')} |`).toSpliced(1, 0, `|${'---|'.repeat(rows[0].length)}`).join('\n');
/** `twin` is the same passage with a real slip in it. */
const harmless = (name, text, twin) =>
  test(`read right: ${name}`, () => {
    assert.deepEqual(say(text), []);
    if (twin)
      assert.equal(say(twin).length, 1, `the twin has a real slip: ${say(twin).join(' | ') || 'nothing found'}`);
  });
const swap = (rows, from, to) => rows.map((r) => r.map((c) => (c === from ? to : c)));

const noted = [
  ['Item', 'Amount'],
  ['Loan A', '$300,000,000'],
  ['Loan B', '$170,500,000(1)'],
  ['Fees', '$34,860 (2)'],
  ['Total', '$470,534,860']
];
harmless('an amount with the mark of a footnote', grid(noted), grid(swap(noted, '$470,534,860', '$470,543,860')));
test('the mark of a footnote is no figure', () => {
  assert.deepEqual(quantities('$34,860(1)', { table: true }).map((q) => q.value), [34860]);
  assert.deepEqual(quantities('$34,860 (1) | 5', { table: true }).map((q) => q.value), [34860, 5]);
});

harmless(
  'a small raised figure is an exponent',
  '$250,000.00 × 1.03⁵ = $289,818.00',
  '$250,000.00 × 1.03 = $289,818.00'
);
harmless(
  'percent signs of a formula',
  'The rate is 25.0\\% \\times (1 - 10.0\\%) = 22.5\\%.',
  'The rate is 25.0\\% \\times (1 - 10.0\\%) = 23.5\\%.'
);
harmless('a factor given in words', 'Limit = 2.14 ÷ 0.2096 × adjustment = 4.5 mg/L');
harmless(
  'an amount taken off in words',
  'Income ($2,800,000) + depreciation ($3,140,000) − stock compensation = approximately $5,200,000',
  'Income ($2,800,000) + depreciation ($3,140,000) = $5,200,000'
);
harmless('a range of factors', 'He owes between 1.4 and 2.1 times $285,000 + $95,000 = $380,000');
harmless(
  'a side remark in brackets',
  'It secures $15,000,000 in cash ($562,500 for the fund) plus $10,000,000 = $25,000,000 in all.',
  'It secures $15,000,000 in cash plus $10,000,000 = $26,000,000 in all.'
);
harmless(
  'a yearly amount behind a plus',
  'The cost is $1,260,000 plus $285,000/year totaling $855,000.',
  'The cost is $1,260,000 plus $285,000 totaling $1,575,000.'
);
harmless('a count between two measured amounts', '52 updates totaling 624 GB plus 4 refreshes totaling 1,920 GB');
harmless('two cells of a table that ran together', 'NAV equals $1,280,000,000 ($1.28B x 0.6).');
harmless('two currencies', '$584,000 + CAD $98,400 = $656,816', '$584,000 + $98,400 = $656,816');
harmless('a year before an amount', 'He sold it in 2024 less $410,000 = $870,000.');
harmless('model years', '1994+ Tier 1 < OR = 3750 LVW 1 21 41');
harmless(
  'a drop written as a product',
  'a floor of $1,057,000,000 (30% × $1.51B)',
  'a floor of $1,097,000,000 (30% × $3.51B)'
);
harmless(
  'a multiple in words before the bracket',
  '2x base salary ($485,000) plus target bonus ($242,500), totaling $1,455,000'
);
harmless(
  '"approaching" is no equals sign',
  '$485,000 + $312,000 = approaching $800,000',
  '$485,000 + $312,000 = $800,000'
);
harmless(
  'a figure that counts for each of several',
  'Atlas and Brightmark lease 7,100 NRS each plus Lakeside at 2,844 NRS, totaling 17,044 NRS.',
  'Atlas leases 7,100 NRS plus Lakeside at 2,844 NRS, totaling 17,044 NRS.'
);
harmless('two limits beside each other', 'the factor is 120% ($12,960,000 / $9.48M)');
harmless('ranges of percentages and their rates', '60.1\\% - 65.0\\% = 17\\%');
test('a factor stands before a bracket', () => {
  assert.equal(equations('2x ($485,000 + $242,500) = $1,455,000')[0]?.ok, true);
  assert.equal(equations('2x ($485,000 + $242,500) = $1,465,000')[0]?.ok, false);
});

harmless(
  'a markup in the middle of a number',
  'at least ninety-nine and ~~one-half percent (99.5%)~~ <u>nine-tenths percent (99.9%)</u>',
  'at least ~~one-half percent (0.5%)~~ <u>nine-tenths percent (99.9%)</u>'
);
harmless('words that round the digits', 'it took nearly eight (7.8) hours', 'it took nearly eight (9.8) hours');
harmless(
  '"approximately" excuses no other figure',
  'approximately seven hundred and eighty (780) square feet',
  'approximately seven hundred and eighty (740) square feet'
);
harmless('a period and an amount', 'for seven quarters ($456,975)');
harmless(
  'hundredths counted by one',
  'thirty one hundredths of one percent (0.30%)',
  'thirty one hundredths of one percent (0.50%)'
);
harmless('"eleven and half percent"', 'at eleven and half percent (11.5%)', 'at eleven and half percent (12.5%)');
test('number words', () => {
  assert.equal(wordsToNumber('eleven and half'), 11.5);
  assert.equal(wordsToNumber('thirty hundredths'), 0.3);
  assert.equal(wordsToNumber('one half'), 0.5);
});

harmless(
  'two lower limits',
  'holders of at least 70% in amount and more than 50% in number',
  'holders of not less than 70% and not more than 50% of the shares'
);
harmless(
  'a date by which replies are due',
  'Sent on June 5, 2025, seven (7) calendar days prior to the meeting date, requesting replies by June 10, 2025.',
  'Sent on June 5, 2025, seven (7) calendar days prior to the meeting date of June 10, 2025.'
);
harmless(
  'what remains of a term',
  'The term runs from 15 March 2021 through 14 March 2026 (13 months remaining).',
  'The term runs from 15 March 2021 through 14 March 2026 (48 months).'
);
harmless(
  'a month of 30 days and a year of 365',
  'The rent is $1,071,600 per month and $13,037,800 per year.',
  'The rent is $1,071,600 per month and $13,859,200 per year.'
);

const lab = [
  ['Substance', 'Homes', 'Industry'],
  ['Arsenic', '12', '60'],
  ['Lead', '400', '800'],
  ['Free Cyanide', '1,100', '1,900'],
  ['Total Cyanide', '1,500', '2,700']
];
harmless(
  'a substance that is called total',
  grid(lab),
  grid(swap(swap(lab, 'Total Cyanide', 'Total'), '1,500', '1,712'))
);
const years = (last) => [
  ['Year', 'Fees'],
  ['FY2019', '4,100'],
  ['FY2020', '4,200'],
  ['FY2021', '4,250'],
  ['FY2022', '4,250'],
  ['FY2023', '3,800'],
  [last, '16,800']
];
harmless('a total that names its years', grid(years('TOTAL FY2019–FY2022')), grid(years('TOTAL FY2019–FY2023')));
const months = (last) => [
  ['Year', 'Month', 'Steel', 'Zinc'],
  ['2023', 'January', '230', '105'],
  ['2023', 'February', '245', '108'],
  ['2023', 'March', '210', '89'],
  ['2024', 'January', '215', '90'],
  ['2024', 'February', '220', '95'],
  ['2024', 'March', '235', '100'],
  ['', '', '', ''],
  ['2023', 'SUBTOTAL', '685', '302'],
  ['2024', 'SUBTOTAL', last, '285']
];
harmless('subtotals by the year in the first column', grid(months('670')), grid(months('680')));
const tiers = (mid, all) => [
  ['Account', 'Client', 'Tier', 'Fee'],
  ['1', 'Ames', '<$5M', '4,200'],
  ['2', 'Bell', '>$5M', '8,075'],
  ['3', 'Cole', '<$5M', '5,000'],
  ['4', 'Dunn', '>$5M', '7,565'],
  ['5', 'Egan', '>$5M', '7,650'],
  ['', '', '', ''],
  ['SUBTOTAL', '2 accounts', '<$5M', '9,200'],
  ['SUBTOTAL', '3 accounts', '>$5M', mid],
  ['', '', '', ''],
  ['GRAND TOTAL', '5 accounts', 'All', all]
];
harmless(
  'subtotals by a tier in a column of its own',
  grid(tiers('23,290', '32,490')),
  grid(tiers('24,540', '33,740'))
);
test('a grand total under nothing but subtotals adds them up, also in the middle of a table', () =>
  assert.deepEqual(
    say(grid([...tiers('23,290', '38,490'), ['', '', '', ''], ['Note', 'Q2 and Q3', 'All', '2']])),
    ['The lines add up to 32,490, but "GRAND TOTAL" says 38,490']
  ));
const land = (mark, total) => [
  ['Lease', 'Lessor', 'County', 'Rent'],
  ['1', 'Roth', 'Bexar', '4,560'],
  ['2', 'Phelan', 'Bexar', '15,360'],
  ['3', 'Sanchez', mark, '8,580'],
  ['4', 'Stockton', 'Comal', '16,640'],
  ['5', 'Halverson', 'Comal', '20,200'],
  ['', '', '', ''],
  ['SUBTOTAL', 'Leases 1 to 3', 'Bexar', total],
  ['SUBTOTAL', 'Leases 4 and 5', 'Comal', '36,840']
];
harmless(
  'a line that belongs to two groups',
  grid(land('Bexar / Comal', '28,500')),
  grid(land('Bexar (part)', '28,900'))
);
const trades = (label, total) => [
  ['Side', 'Shares'],
  ['Buy', '12,000'],
  ['Sell', '7,500'],
  ['Buy', '9,000'],
  [label, total]
];
harmless(
  'a total of purchases over purchases and sales',
  grid(trades('Total Shares Purchased', '21,000')),
  grid(trades('Total Shares', '28,000'))
);
const plug = (note) => [
  ['Week', 'Fees'],
  ['1', '1,050'],
  ['2', '1,000'],
  ['3', '1,090'],
  [note, ''],
  ['TOTALS', '3,200']
];
harmless(
  'a remark above the total that names the difference',
  grid(plug('NOTE: a rounding adjustment of $60 was allocated to reach the total')),
  grid(plug('NOTE: all fees are subject to approval by the court'))
);
harmless(
  'a line "included in above"',
  grid([
    ['Item', 'Amount'],
    ['Wages', '$14,200,000'],
    ['Benefits', '$5,200,000'],
    ['Rent', '$1,840,000'],
    ['Total Payroll (included in above)', '$19,400,000'],
    ['Total Expenses', '$21,240,000']
  ])
);
harmless(
  '"$10.00 + interest" is no figure',
  grid([
    ['Transaction', 'Fee', 'Flat', 'Sum'],
    ['Wire', '$10.00', '$5.00', '$15.00'],
    ['Transfer', '$11.00', '$6.00', '$17.00'],
    ['Check', '$12.00', '$7.00', '$19.00'],
    ['Card', '$14.00', '$9.00', '$23.00'],
    ['Cash', '$10.00', '$5.00', '$10.00 + int.']
  ])
);
const group = (total) => [
  ['Name', 'Rate', 'Due'],
  ['Note 1', '6%', '$2,000'],
  ['Note 2', '8%', '$500,250'],
  ['', '', '$502,250'],
  ['Short term', '', '$300,000'],
  ['Long term', '', '$202,250'],
  ['Note 3', '9%', '$298,000'],
  ['Note 4', '9%', '$320,000'],
  ['', '', '$618,000'],
  ['Grand Total', '', total]
];
harmless('groups that end in a sum without a name', grid(group('$1,120,250')));

test('the first line of a list is not left out because small figures round into a match', () => {
  const rows = [
    ['Site', 'Patients', 'Budget'],
    ...[
      ['Boston', 15],
      ['Atlanta', 12],
      ['Chicago', 14],
      ['Tampa', 13],
      ['Denver', 11],
      ['Dallas', 14],
      ['Miami', 12]
    ].map(([a, n]) => [a, String(n), String(n * 14200).replace(/\B(?=(\d{3})+$)/g, ',')]),
    ['TOTALS', '79', '1,150,200']
  ];
  assert.deepEqual(say(grid(rows)), ['The lines add up to 1,292,200, but "TOTALS" says 1,150,200']);
});

test('an exact match of small figures shows where a block begins', () => {
  const block = (q, a, b, total) => [[q, 'North', a[0], b[0]], [q, 'South', a[1], b[1]], [q, 'TOTAL', ...total]];
  const rows = [
    ['Quarter', 'Region', 'Wells', 'Volume'],
    ...block('Q1', ['31', '27'], ['36,000', '44,000'], ['58', '80,000']),
    ...block('Q2', ['32', '28'], ['36,500', '44,500'], ['60', '81,000']),
    ...block('Q3', ['36', '32'], ['38,000', '46,000'], ['68', '81,500'])
  ];
  assert.deepEqual(say(grid(rows)), ['The lines add up to 84,000, but "TOTAL" says 81,500']);
});

// References to sections that do exist, or that belong to another paper.
const lease = (extra, skip = '') =>
  fromText(
    'lease.txt',
    [
      ...['Parties', 'Premises', 'Term', 'Rent', 'Taxes', 'Repairs', 'Insurance', 'Default', 'Notices']
        .flatMap((t, i) => [
          `${i + 1}. ${t.toUpperCase()}`,
          ...['Scope', 'Limits', 'Records'].map(
            (u, j) => `${i + 1}.${j + 1} ${u}. The parties shall follow the rules on ${t.toLowerCase()} set out here and in Section ${i + 1}.${(j + 1) % 3 + 1}.`
          )
        ])
        .filter((x) => !skip || !x.startsWith(`${skip} `)),
      extra
    ].join('\n\n')
  );
const dead = (extra, skip) =>
  examine([lease(extra, skip)]).doubts.filter((d) => d.rule === 'no-such-part').map((d) => d.title);
test('a section that exists or belongs to another paper is no dead reference', () => {
  assert.deepEqual(
    dead('10. GENERAL. A default under Section 8.7 ends this lease.'),
    ['It relies on Section 8.7, which does not exist'],
    'the plain case'
  );
  assert.deepEqual(
    dead('10. GENERAL. The Tenant gives the notice required by Section 8.7 the Security Agreement.'),
    [],
    'a missing "of"'
  );
  assert.deepEqual(
    dead('10. GENERAL. The price rises as provided in Section 8.7 "Inflation Adjustment" of the UG-CSA.'),
    [],
    'a title behind the number'
  );
  assert.deepEqual(
    dead('10. GENERAL. The original Section 8.2 shall be renumbered as Section 8.7.'),
    [],
    'a new number'
  );
  assert.deepEqual(
    dead(
      '10. GENERAL. Each of these ends the lease: 8.7 INSOLVENCY. The Tenant becomes insolvent; 8.8 ATTACHMENT. Any asset is seized. A default under Section 8.7 or 8.8 ends this lease.'
    ),
    [],
    'short sections inside one paragraph'
  );
  assert.equal(
    dead(
      '10. GENERAL. A default under Section 8.7 ends this lease. CONTENTS 8.7 Insolvency . . . . 38 8.8 Attachment . . . . 39 8.9 Guaranty . . . . 40'
    ).length,
    1,
    'an entry in a table of contents is no section'
  );
  assert.deepEqual(
    dead(`10. GENERAL. ${[4, 5, 6, 7, 8, 9].map((n) => `Reports follow Section 8.${n}.`).join(' ')} ${'The rules of Section 1.1 apply. '.repeat(20)}`),
    [],
    'a paper that lists the sections of another one'
  );
});

// What the engine thinks of its own finds: "loose" ones are worth a look, the others are strong.
test('a slip of the pen is strong, a wide gap in a short list is only worth a look', () => {
  const q = (raw, value) => ({ raw, value });
  assert.equal(slipped(q('$1,211,982,596', 1211982596), 1211982896), true, 'one digit');
  assert.equal(slipped(q('54,320', 54320), 53420), true, 'two neighbours swapped');
  assert.equal(slipped(q('54,320', 54320), 51420), false);
  assert.equal(slipped(q('$740M', 740e6), 752e6), false, 'two digits that are not swapped');
  const list = (total) =>
    examine(
      [fromText('t.md', grid([['Item', 'Amount'], ['Roof', '$40,000'], ['Doors', '$25,000'], ['Total', total]]))]
    ).doubts;
  assert.equal(list('$61,500')[0].loose, true, 'two lines, and the gap is no slip of the pen');
  assert.equal(list('$56,000')[0].loose ?? false, false, 'two neighbours swapped');
  assert.equal(list('$75,000')[0].loose ?? false, false, 'one digit');
});
test('"Sub Total" with a space is a subtotal', () => {
  for (const s of ['Sub Total', 'Sub-Total', 'Subtotal', 'SUB TOTAL (A)']) assert.match(s, TOTAL);
});
test('strong doubts come first, whatever their weight', async () => {
  const r = await doubt(
    [
      fromText(
        't.md',
        `${grid([['Item', 'Amount'], ['Roof', '$40,000'], ['Doors', '$25,000'], ['Total', '$61,500']])}\n\nPayment is due within sixty (30) days.\n`
      )
    ]
  );
  assert.deepEqual(r.doubts.map((d) => !!d.loose), [false, true]);
  assert.equal(r.doubts[0].id, 'D1');
});
test('the web reader gives the same answer as the text reader', async () => {
  const html = `<table>${noted.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
  assert.deepEqual(examine([await read('t.htm', new TextEncoder().encode(html))]).doubts, []);
});
test('letters that a PDF joins into one character are read as two', () => {
  assert.equal(say('The fee is \ufb01fteen thousand dollars ($15,000,000).').length, 1);
  assert.deepEqual(say('The fee is \ufb01fteen thousand dollars ($15,000).'), []);
});
test('an amount in brackets after its words is not shown as negative', () => {
  const [d] = examine(
    [fromText('t.md', '| Item | Amount |\n| --- | --- |\n| Fee | fifteen thousand dollars ($15,000,000) |')]
  ).doubts;
  assert.equal(d.shown, 'words: $15,000; digits: $15,000,000');
});
