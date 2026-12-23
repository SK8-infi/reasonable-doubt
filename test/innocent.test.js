// The false alarms of the first sealed test, one by one. Each harmless case has a twin with a real slip that must still
// be caught.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fromText } from '../src/read/index.js';
import { examine } from '../src/examine.js';

const table = (rows, lead = '') =>
  fromText(
    't.md',
    `${lead && `${lead}\n\n`}${rows.map((x) => `| ${x.join(' | ')} |`).toSpliced(1, 0, `|${'---|'.repeat(rows[0].length)}`).join('\n')}`
  );
const look = (file) => {
  const r = examine([file]);
  return { titles: r.doubts.map((d) => d.title), why: r.checked.excused.map((x) => x.why) };
};
/** `why` is the reason the engine has to write down, or null when there is nothing to excuse. */
const harmless = (name, why, rows, twin, lead) =>
  test(`harmless: ${name}`, () => {
    const a = look(table(rows, lead));
    assert.deepEqual(a.titles, []);
    if (why) assert.ok(a.why.some((w) => w.includes(why)), `reason given: ${a.why.join('; ') || 'none'}`);
    if (twin)
      assert.equal(look(table(twin.rows ?? twin, twin.lead ?? lead)).titles.length, 1, 'the twin has a real slip');
  });
const swap = (rows, from, to) => rows.map((r) => r.map((c) => (c === from ? to : c)));

const metrics = [
  ['Metric', 'Value'],
  ['Equity invested', '$410,000,000'],
  ['Follow-on capital', '$188,000,000'],
  ['Number of investments', '14'],
  ['Total invested capital', '$571,000,000']
];
harmless(
  'a table that mixes amounts with counts',
  'different kinds of things',
  metrics,
  metrics.filter((r) => r[1] !== '14')
);

const gas = [
  ['Component', 'Unit', 'Result'],
  ['Methane', 'mol%', '94.10'],
  ['Ethane', 'mol%', '3.40'],
  ['Nitrogen', 'mol%', '2.50'],
  ['Hydrogen sulfide', 'ppm', '1.80'],
  ['Total', 'mol%', '100.00']
];
harmless('one line in another unit', 'another unit', gas, swap(gas, '94.10', '91.10'));

const income = [
  ['Item', '2024', '2023'],
  ['Translation', '624', '511'],
  ['Pension', '(83)', '40'],
  ['Hedges', '0', '12'],
  ['Total other comprehensive income', '541', '563']
];
harmless('a figure in brackets is a deduction', null, income, swap(income, '541', '581'));

const people = (total) => [
  ['Date', 'Name', 'Hours', 'Amount'],
  ['3 May', 'R. Tanaka', '2.0', '900.00'],
  ['4 May', 'B. Osei', '3.0', '1,650.00'],
  ['5 May', 'R. Tanaka', '4.0', '1,800.00'],
  ['6 May', 'B. Osei', '1.0', '550.00'],
  ['', 'Subtotal \u2014 R. Tanaka', '6.0', total],
  ['', 'Subtotal \u2014 B. Osei', '4.0', '2,200.00'],
  ['', 'Total', '10.0', '4,900.00']
];
harmless(
  'a subtotal for one person counts only the lines of this person',
  null,
  people('2,700.00'),
  people('2,300.00').slice(0, -1)
);

const groups = (total) => [
  ['Name', 'Class', 'Pay'],
  ['Ann', 'FT', '4,100'],
  ['Bo', 'PT', '1,300'],
  ['Cy', 'FT', '3,900'],
  ['Di', 'FT', '4,400'],
  ['Ed', 'PT', '1,150'],
  ['Subtotal \u2014 all FT employees (3)', '', total]
];
harmless('a subtotal that names a mark and a number of lines', null, groups('12,400'), groups('12,900'));

const classes = (total) => [
  ['Holder', 'Class', 'Shares'],
  ['Founder', 'Common Stock', '4,500,000'],
  ['Staff', 'Common Stock (Options)', '3,100,000'],
  ['Angels', 'Common Stock', '1,000,000'],
  ['Subtotal \u2014 Common Stock', '', total],
  ['Fund', 'Series A Preferred', '2,175,000'],
  ['Others', 'Series A Preferred', '2,143,000'],
  ['Subtotal \u2014 Series A Preferred', '', '4,318,000']
];
harmless('a class of shares includes its options', null, classes('8,600,000'), classes('8,900,000'));

const stages = (second) => [
  ['Line', 'Task', 'Amount'],
  ['1', 'Survey', '$32,500'],
  ['2', 'Sampling', '$28,750'],
  ['', 'PA SUBTOTAL', '$61,250'],
  ['3', 'Drilling', '$138,500'],
  ['4', 'Laboratory', '$112,500'],
  ['5', 'Report', '$87,500'],
  ['', 'SI SUBTOTAL', second],
  ['6', 'Raw preparation \u2014 design', '$62,000'],
  ['7', 'Raw preparation \u2014 plan', '$85,000'],
  ['8', 'Oversight', '$13,000'],
  ['', 'RAW PREPARATION SUBTOTAL', '$160,000'],
  ['', 'GRAND TOTAL', '$559,750']
];
harmless('a subtotal does not count the subtotal before it', null, stages('$338,500'), stages('$318,500').slice(0, -1));

const chosen = [
  ['Item', 'Amount'],
  ['Cash', '$84,000'],
  ['Receivables', '$121,000'],
  ['Inventory', '$139,609'],
  ['Total assets', '$372,809']
];
harmless(
  'a table of selected items',
  'selection',
  chosen,
  { rows: chosen, lead: 'Balance sheet at 31 December 2024' },
  'Selected balance sheet items at 31 December 2024'
);

const hires = [
  ['Position', 'Cost'],
  ['Engineers', '$611,666'],
  ['Analysts', '$450,000'],
  ['Interim staffing costs', '$90,000'],
  ['Total \u2014 all new hires', '$1,061,666']
];
harmless(
  'the name of the total says what it covers',
  'its name or a note says what it covers',
  hires,
  swap(hires, '$1,061,666', '$1,091,666')
);

const pool = [
  ['Line', 'Shares'],
  ['Granted', '1,500,000'],
  ['Available', '456,250'],
  ['Exercised', '43,750'],
  ['Forfeited and returned', '30,000'],
  ['Total plan', '2,000,000']
];
harmless(
  'a note says which line is counted elsewhere',
  'its name or a note says what it covers',
  pool.map((r, i) => [...r, i === 0 ? 'Notes' : i === 4 ? 'already part of the shares that are available again' : '']),
  swap(pool, '2,000,000', '2,040,000')
);

const invoice = (note) => [
  ['Service', 'Amount', 'Remarks'],
  ['Hosting', '$21,000.00', ''],
  ['Data feed', '$39,000.00', ''],
  ['Module for two seats', '$3,500.00', ''],
  ['Terminal', '$78,000.00', ''],
  ['Total', '$138,000.00', note]
];
harmless(
  'a note next to the total names the difference',
  'names the difference',
  invoice('The module of $3,500 is part of the annual price of the terminal and is not counted twice.'),
  swap(invoice('Paid by bank transfer.'), '$138,000.00', '$136,000.00')
);

const worked = (note) => [
  ['Item', 'Amount', 'How'],
  ['Set-up fee', '$1,200,000', ''],
  ['Base fee, first year', '$2,710,000', ''],
  ['Support', '$310,500', ''],
  ['Total contract value', '$14,750,000', note]
];
harmless(
  'the table says how the total is worked out',
  'how the total is worked out',
  worked('Set-up fee + five years of the base fee = $1,200,000 + $13,550,000')
);

const reserves = [
  ['Line', 'Share'],
  ['Proved developed', '61.4%'],
  ['Proved undeveloped', '35.3%'],
  ['Subtotal, probable', '3.3%'],
  ['Total', '100.0%']
];
harmless('a line calls itself a subtotal', null, reserves, swap(reserves, '35.3%', '33.1%'));

const option = [
  ['Holder', 'Shares'],
  ['Founders', '12,000,000'],
  ['Investors', '7,000,000'],
  ['Option pool', '3,000,000'],
  ['Granted', '(1,900,000)'],
  ['Available', '(1,100,000)'],
  ['Total, fully diluted', '22,000,000']
];
harmless(
  'a line followed by its breakdown, written as deductions',
  'own breakdown',
  option,
  swap(option, '22,000,000', '23,000,000')
);

const lab = [
  ['Parameter', 'Outfall 1', 'Outfall 2'],
  ['Oil and grease', '2.10', '3.40'],
  ['Ammonia', '5.84', '4.41'],
  ['Total suspended solids', '11.30', '14.20'],
  ['Total phosphorus', '1.20', '2.45']
];
harmless('"total suspended solids" is measured, not added up', null, lab);

const moved = [
  ['Item', 'Parent', 'Subsidiaries', 'Eliminations', 'Group'],
  ['Cash', '373,339', '25,772', '(962)', '398,149'],
  ['Plant', '382,447', '463,998', '65', '846,510'],
  ['Joint ventures', '97,601', '59,285', '0', '156,886'],
  ['Goodwill', '32,101', '607', '0', '32,708'],
  ['Other assets', '8,210', '102', '8,312'],
  ['Total assets', '893,698', '549,764', '(897)', '1,442,565']
];
harmless(
  'a line with fewer cells stands under the wrong columns',
  'wrong columns',
  moved,
  moved.map(
    (r) =>
      r[0] === 'Other assets'
        ? ['Other assets', '8,210', '102', '0', '8,312']
        : r[0] === 'Total assets'
          ? [...r.slice(0, 4), '1,454,565']
          : r
  )
);

const cash = (label) => [
  ['Item', 'Week 1', 'Week 2'],
  ['Receipts', '1,669', '1,640'],
  ['Payroll', '375', '43'],
  ['Insurance', '20', '67'],
  ['Total recurring payments', '395', '110'],
  [label, '2,383', '1,560']
];
harmless(
  'a second total without lines of its own',
  'its own lines are not in the table',
  cash('Total non-recurring payments'),
  cash('Total')
);

const schedule = (from) => [
  ['No.', 'Due', 'Payment'],
  ...[0, 1, 2, 3, 4].map((i) => [`${from + i}`, `${i + 1} September 2014`, '$933,875.60']),
  ['', 'Total', '$4,900,000.00']
];
harmless('a schedule that begins with payment 20', 'starts at line 20', schedule(20), schedule(1));

test('harmless: a total that also counts the lines of the table before it', () => {
  const notes = (total) =>
    fromText(
      't.md',
      `Series A Notes\n\n| Holder | Amount |\n|---|---|\n| Canada Life | $500,000 |\n| Canada Life | $1,000,000 |\n| Canada Life | $3,500,000 |\n\nSeries B Notes\n\n| Holder | Amount |\n|---|---|\n| Pacific Life | $8,000,000 |\n| Pacific Annuity | $7,000,000 |\n| Massachusetts Mutual | $10,000,000 |\n| Total | ${total} |`
    );
  assert.deepEqual(look(notes('$30,000,000')), { titles: [], why: ['it includes a total of the table before'] });
  assert.equal(look(notes('$27,000,000')).titles.length, 1);
});

test('harmless: a rate that was cut off instead of rounded', () => {
  const rows = (last) =>
    table([
      ['Period', 'Price', 'Share', 'Amount'],
      ['Base', '$200,000,000', '30.0%', '$60,000,000'],
      ['Second', '$210,000,000', '25.0%', '$52,500,000'],
      ['Third', '$180,000,000', '20.0%', '$36,000,000'],
      ['Fourth', '$190,000,000', '40.0%', '$76,000,000'],
      ['Fifth', '$225,000,000', '24.9%', last]
    ]);
  assert.deepEqual(look(rows('$56,200,000')).titles, []);
  assert.equal(look(rows('$65,200,000')).titles.length, 1);
});

test('harmless: another column explains the row', () => {
  const rows = (upkeep, rent) =>
    table([
      ['Month', 'Scheduled hours', 'Downtime hours', 'Maintenance hours', 'Net hours'],
      ['December', '744', '9', '0', '735'],
      ['January', '744', '4', '0', '740'],
      ['February', '696', '12', '0', '684'],
      ['March', '744', '31', '0', '713'],
      ['April', '720', '9', '0', '711'],
      ['May', '744', '22', '0', '722'],
      ['June', '720', '6', upkeep, rent],
      ['July', '744', '17', '0', '727'],
      ['August', '744', '3', '0', '741']
    ]);
  assert.deepEqual(look(rows('4', '710')).titles, []);
  assert.equal(look(rows('0', '690')).titles.length, 1);
});

test('a heading row that stands under the wrong columns does not hide a slip', () => {
  const rows = (share) =>
    table([
      ['Item', 'Agreed price', 'Owner share', 'Operator share'],
      ['1', 'Food coupon', '6', '4.5', '1.5'],
      ['2', 'Fresh coffee', '3', '2.25', '0.75'],
      ['3', 'Spa', '50', '37.50', '12.50'],
      ['4', 'Room', '200', '150', '50'],
      ['5', 'Office space', '2700', '2025', '675'],
      ['6', 'Housekeeping', '320', '240', share],
      ['7', 'Laundry', '80', '60', '20']
    ]);
  assert.deepEqual(look(rows('80')).titles, []);
  assert.equal(look(rows('60')).titles.length, 1);
});

test('harmless: written-out sums with deductions in brackets, rounded figures and products', () => {
  const said = (s) => look(fromText('a.md', s)).titles.length;
  assert.equal(said('Net debt: $3,528,000 + $12,050,000 + ($882,000) + $6,094,000 = $20,790,000.'), 0);
  assert.equal(said('Net debt: $3,528,000 + $12,050,000 + ($882,000) + $6,094,000 = $27,790,000.'), 1);
  assert.equal(said('Shares: 52.0M + 35.4M + 15.0M = 102,416,667.'), 0);
  assert.equal(said('Shares: 52.0M + 35.4M + 15.0M = 104,416,667.'), 1);
  assert.equal(said('Leverage is $251,200,000 / $68,300,000 = 3.6765x.'), 0);
  assert.equal(said('Leverage is $251,200,000 / $68,300,000 = 3.8765x.'), 1);
  assert.equal(said('The margin moved by ($18.7M \u2212 $18.8M) / $18.7M = \u22120.5%.'), 0);
});

test('harmless: dates and periods that only look as if they belonged together', () => {
  const said = (s) => look(fromText('a.md', s)).titles.length;
  assert.equal(said('The filing is due 91 days after September 30, 2025, in place of November 30, 2025.'), 0);
  assert.equal(said('The filing is due on November 30, 2025 (91 days after September 30, 2025).'), 1);
  assert.equal(
    said(
      'During any twelve (12) month period commencing on January 1, 2018 and continuing through December 31, 2019, royalties exceed the floor.'
    ),
    0
  );
  assert.equal(
    said(
      'The twelve (12) month period commencing on January 1, 2018 and continuing through December 31, 2019 is the first royalty year.'
    ),
    1
  );
  assert.equal(
    said(
      'The Company delivers two years of audited statements for the periods ending December 31, 2014 and December 31, 2015.'
    ),
    0
  );
});

test('harmless: number words that begin elsewhere or were scanned badly', () => {
  const said = (...s) => look(fromText('a.md', s.join('\n\n'))).titles.length;
  assert.equal(said('Production starts within twenty', 'four (24) months after the plant opens.'), 0);
  assert.equal(said('Production starts within twenty', 'days. Four (24) months later the plant opens.'), 1);
  assert.equal(
    said(
      'a rate of Two Hundred IBM CONFIDENTIAL Know-How License 12-18-2000 Page 23 of 36 and Fifty ($250.00) dollars per hour'
    ),
    0
  );
  assert.equal(
    said(
      'a rate of Two Hundred IBM CONFIDENTIAL Know-How License 12-18-2000 Page 23 of 36 and Fifty ($290.00) dollars per hour'
    ),
    1
  );
  assert.equal(said('Twenty\u00b7Five Thousand Dollars ($25,000.00) on the first of June'), 0);
  assert.equal(said('\u00b7 Five Thousand Dollars ($25,000.00) on the first of June'), 1);
  assert.equal(said('Interest runs at the rate of Nineteen/One Hundred Percent (0.19%) per annum.'), 0);
  assert.equal(said('a margin of seven and ninety-five thousand seven hundred fiftieths of one percent (7.95750%)'), 0);
  assert.equal(said('damage to the extent of fifty (5096) percent or more of the value'), 0);
  assert.equal(said('damage to the extent of fifty percent (59%) or more of the value'), 1);
  assert.equal(said('NINE MILLION ONE HUNDRED FORTY THOUSAND AND NO/100 DOLLARS (59,140,000.00) as damages'), 0);
  assert.equal(said('NINE MILLION ONE HUNDRED FORTY THOUSAND AND NO/100 DOLLARS ($59,140,000.00) as damages'), 1);
  assert.equal(said('no later than two and one-half (22) months after the end of the year'), 0);
  assert.equal(said('The plan vests in five to seven years ($1,800,000 in total).'), 0);
});

test('harmless: words that a markup crosses out', () => {
  const said = (s) => look(fromText('a.md', s)).titles.length;
  assert.equal(
    said('The deposit is Two Hundred ~~Twelve Thousand Dollars ($212,000)~~ Forty-Two Thousand Dollars ($242,000).'),
    0
  );
  assert.equal(said('The deposit is Two Hundred Twelve Thousand Dollars ($242,000).'), 1);
});

test('harmless: sections of another paper, of a law, and numbers that a scan spoiled', () => {
  const contract = (...more) =>
    fromText(
      'c.md',
      [
        ...[1, 2, 3, 4, 5, 6, 7].flatMap((n) => [
          `${n}. Article ${n}`,
          `${n}.1 General. Each party shall act in good faith under Section ${(n % 7) + 1}.1 at all times and in every case.`,
          `${n}.2 Costs. Each party bears its own costs as set out in Section ${(n % 7) + 1}.2 above.`
        ]),
        ...more
      ].join('\n\n')
    );
  const parts = (...more) => examine([contract(...more)]).doubts.filter((d) => d.rule === 'no-such-part').length;
  for (const s of [
    '8. Notices are served as provided IN SECTION 7.6.1. OF THE LOAN AGREEMENT.',
    '8. Amounts owed pursuant to Section 7.6 (Indemnification) of the Purchase Agreement are paid first.',
    '8. The parties signed a Release dated May 28, 2015, Section 7.6 of which limits the claim.',
    '8. Mortgages are recorded within five years, as required by Section 95.281.',
    '8. The Supplier meets the levels in Attachment A, section 7.6.',
    '8. The Borrower is liable under Section 7.0l(e) of this Agreement.',
    '8. The fee follows Section 7A.'
  ])
    assert.equal(parts(s), 0, s);
  // The section is there, but its heading is typed in another way.
  for (const [head, s] of [
    ['7.06 Set-off. No party may set off.', '8. The Borrower pays under Section 7.6 at once.'],
    ['7.6 Set-off. No party may set off.', '8. The Borrower pays under Section 7.06 at once.'],
    ['Section 7. 6 . Set-off . No party may set off.', '8. The Borrower pays under Section 7.6 at once.'],
    ['7.3. ** 7.4. ** 7.5. ** 7.6. ** 7.7. **', '8. The Borrower pays under Section 7.6 at once.'],
    [
      '7.5 Release of Financial Institutions Section 7.6 . Notwithstanding anything to the contrary, no party may set off.',
      '8. The Borrower pays under Section 7.6 at once.'
    ],
    [
      'Words in the singular include the plural. SECTION 7.6. SET-OFF. No party may set off.',
      '8. The Borrower pays under Section 7.6 at once.'
    ],
    [
      '7.6 UPDATED SCHEDULES 7.6.1 Buyer agrees that Seller may change them.',
      '8. The Borrower pays under Section 7.6.1 at once.'
    ],
    ['A new panel is installed.', '8. The Tenant removes 1 section 40 breaker panel.'],
    [
      'FOURTH AMENDMENT TO CREDIT AGREEMENT',
      '8. The assets of the businesses referred to in Section 7.6 may be bought.'
    ]
  ])
    assert.equal(parts(head, s), 0, head);
  assert.equal(parts('7.3 Set-off. No party may set off.', '8. The Borrower pays under Section 7.6 at once.'), 1);
  assert.equal(
    parts(
      'Exhibit I | Form of First Amendment to the Security Agreement',
      '8. The Borrower pays under Section 7.6 at once.'
    ),
    1
  );
  for (const s of [
    '8. Notices are served as provided IN SECTION 7.6 OF THIS AGREEMENT.',
    '8. Amounts owed pursuant to Section 7.6 (Indemnification) are paid first.',
    '8. The Borrower is liable under Section 7.6(e) of this Agreement.',
    '8. The non-competition duty in Section 7.6 survives.'
  ])
    assert.equal(parts(s), 1, s);
});

// ---- The false alarms of the second sealed test.

const debt = [
  ['Line', 'Amount'],
  ['Term loan', '$275,000,000'],
  ['Second-lien loan', '$75,000,000'],
  ['Total debt', '$350,000,000'],
  ['Cash', ''],
  ['Cash at closing', '$18,500,000'],
  ['Cap on cash', '$25,000,000'],
  ['Cash offset', '$18,500,000'],
  ['First-lien net debt', '$256,500,000'],
  ['Total net debt', '$331,500,000']
];
harmless(
  'net debt is a difference',
  'worked out from an earlier total',
  debt,
  swap(debt, '$350,000,000', '$360,000,000')
);

const cascade = [
  ['Tier', 'Case A', 'Case B'],
  ['Preferred return, first member', '$1,100,000', '$1,100,000'],
  ['Preferred return, second member', '$900,000', '$900,000'],
  ['Total preferred return', '$2,000,000', '$2,000,000'],
  ['Residual split', '', ''],
  ['Cash after the preferred return', '$3,000,000', '$8,000,000'],
  ['Applied to capital', '$3,000,000', '$8,000,000'],
  ['Residual pool', '$0', '$0'],
  ['Total distributions', '$5,000,000', '$10,000,000']
];
harmless(
  'a running balance is no line of the total',
  'worked out from an earlier total',
  cascade,
  swap(cascade, '$900,000', '$800,000')
);

const parcels = [
  ['Parcel', 'Width', 'Length', 'Area'],
  ['1', '50', '1,800', '90,000'],
  ['2', '55', '2,400', '132,000'],
  ['3', '40', '1,600', '64,000'],
  ['4', '60', '2,000', '120,000'],
  ['5', '55', '1,950', '107,250'],
  ['SUMMARY', 'Avg: 52', 'Avg: 1,950', 'Avg: 102,650']
];
harmless('a row of averages does not follow the rule of its table', null, parcels, swap(parcels, '107,250', '170,250'));

const served = (label) => [
  ['Programme', 'People served'],
  ['Food', '1,480'],
  ['Housing', '820'],
  ['Legal aid', '440'],
  [label, '2,310']
];
harmless('an unduplicated total', null, served('Total (unduplicated)'), served('Total'));

const minimum = [
  ['Year', 'Revenue', 'Owner share at 65%', 'Effective share', 'Effective amount'],
  ['1', '$6,250,000', '$4,062,500', '60.0%', '$3,750,000'],
  ['2', '$9,000,000', '$5,850,000', '65.0%', '$5,850,000'],
  ['3', '$12,000,000', '$7,800,000', '65.0%', '$7,800,000'],
  ['4', '$15,000,000', '$9,750,000', '65.0%', '$9,750,000'],
  ['5', '$17,500,000', '$11,375,000', '65.0%', '$11,375,000']
];
harmless(
  'a column with a fixed share of its own',
  null,
  minimum,
  swap(minimum, '60.0%', '65.0%').map(
    (r) =>
      r[0] === '1' ? [...r.slice(0, 4), '$4,062,500'] : r[0] === '3' ? [r[0], r[1], '$8,700,000', ...r.slice(3)] : r
  )
);

const tasks = (count) => [
  ['Workstream', 'Commitments', 'Actions', 'Budget', 'Budget per commitment'],
  ['WS1', '9', '9', '\u00a31,850,400', '\u00a3205,600'],
  ['WS2', '5', '5', '\u00a3320,000', '\u00a364,000'],
  ['WS3', count, '5', '\u00a3480,000', '\u00a380,000'],
  ['WS4', '6', '6', '\u00a3270,000', '\u00a345,000'],
  ['WS5', '4', '4', '\u00a3410,000', '\u00a3102,500'],
  ['WS6', '8', '8', '\u00a3190,000', '\u00a323,750']
];
harmless('the factor stands in another column', null, tasks('6'), tasks('5'));

const cases = [
  ['Item', 'Draft, base', 'Markup, base', 'Change', 'Markup, low'],
  ['Enterprise value', '$1,300.00', '$1,300.00', '$0.00', '$1,100.00'],
  ['Term loan', '($595.00)', '($655.00)', '($60.00)', '($655.00)'],
  ['Roll-up', '($75.00)', '($175.00)', '($100.00)', '($175.00)'],
  ['Fees', '($22.50)', '($15.00)', '$7.50', '($15.00)'],
  ['Reserve', '($31.00)', '($39.75)', '($8.75)', '($39.75)'],
  ['Claims', '($12.00)', '($18.00)', '($6.00)', '($18.00)'],
  ['Equity value', '$564.50', '$397.25', '($167.25)', '$197.25']
];
harmless('two columns that only the last row tells apart', null, cases, swap(cases, '$397.25', '$379.25'));

const tiers = [
  ['Metric', 'January', 'April'],
  ['Patent families', '18', '23'],
  ['Families with a match', '14', '19'],
  ['Total high-relevance mappings (Tier 1 + Tier 2)', '31', '47'],
  ['Tier 1 mappings', '12', '18'],
  ['Tier 2 mappings', '19', '29'],
  ['Tier 3 mappings', '22', '34'],
  ['Total mappings', '53', '81']
];
harmless('the lines stand below their total', null, tiers, swap(tiers, '81', '87'));

const fees = [
  ['Fee', 'Amount'],
  ['Audit', '$310,000'],
  ['Tax', '$145,000'],
  ['Advice', '$96,000'],
  ['Total*', '$511,000']
];
test('harmless: a footnote or a paragraph below the table explains the total', () => {
  const below = (tail) =>
    look(
      fromText('t.md', `${fees.map((x) => `| ${x.join(' | ')} |`).toSpliced(1, 0, '|---|---|').join('\n')}\n\n${tail}`)
    ).titles.length;
  assert.equal(below('\\* The total reflects a credit agreed in March.'), 0);
  assert.equal(below('The lines differ from the total by $40,000, a credit agreed in March.'), 0);
  assert.equal(below('All fees are paid in March.'), 1);
});

const assets = (total) => [
  ['Asset', 'Value'],
  ['Real property', '$1,410,000'],
  ['Retirement accounts', '$1,625,000'],
  ['Brokerage accounts', '$1,275,000'],
  ['Liquid assets (retirement + brokerage)', '$2,900,000'],
  ['Bank accounts', '$227,000'],
  ['Total assets', total]
];
harmless('a line that puts two others together', 'own breakdown', assets('$4,537,000'), assets('$4,562,000'));
test('a line and its breakdown are counted once', () => {
  assert.match(
    look(table(assets('$4,562,000'))).titles[0],
    /^The lines add up to \$4,537,000, but "Total assets" says \$4,562,000/
  );
});

const plan = (total, revolver = '$95,000') => [
  ['Item', 'Amount'],
  ['Debt after the plan', '$420,000'],
  ['\u2014 Term loan', '$300,000'],
  ['\u2014 Revolver', revolver],
  ['Cash', '$30,000'],
  ['Total', total]
];
harmless(
  'lines with a dash are parts of the line above',
  'own breakdown',
  plan('$450,000'),
  plan('$480,000', '$120,000')
);
test('a line that begins with a dash can be a line of its own', () => {
  // From the schedule of an earn-out. Leaving out the last line brings the sum closer to the wrong subtotal, but
  // explains nothing.
  const rows = [
    ['Customer', 'Revenue'],
    ['Alder Foods', '5,120,000'],
    ['Brill Marine', '7,260,000'],
    ['\u2014 Insurance Settlement Proceeds', '215,000'],
    ['SUBTOTAL', '11,980,000']
  ];
  const r = examine([table(rows)]).doubts;
  assert.match(r[0].title, /^The lines add up to 12,595,000, but "SUBTOTAL" says 11,980,000/);
  assert.match(r[0].premise, /Lines that begin with a dash count like the others/);
  assert.deepEqual(look(table(swap(rows, '11,980,000', '12,595,000'))).titles, []);
  assert.deepEqual(
    look(table(swap(rows, '11,980,000', '12,380,000'))).titles,
    [],
    'here the dash line is left out on purpose'
  );
});

test('a wrong subtotal is reported once, and next to empty cells too', () => {
  const rows = [
    ['Component', 'Assessed', 'Settled', 'Worst case'],
    ['Tax', '$899,040', '$647,147', '$899,040'],
    ['Penalties', '$357,379', '$127,834', '$357,379'],
    ['Total federal', '$1,256,419', '$774,981', '$1,256,419'],
    ['Oregon', '$0', 'TBD', '$1,400,000'],
    ['Washington', '$0', '$0', '$490,000'],
    ['Penalties, states', '$0', '$0', '$461,231'],
    ['Subtotal: states', '$0', 'TBD', '$2,351,231'],
    ['Counsel', '$0', 'N/A', '$450,000'],
    ['Experts', '$0', 'N/A', '$180,000'],
    ['State counsel', '$0', 'N/A', '$100,000'],
    ['Subtotal: defence', '$0', 'N/A', '$680,000'],
    ['Total exposure', '$1,256,419', '$774,981', '$4,287,650']
  ];
  assert.deepEqual(look(table(rows)).titles, ['The lines add up to $730,000, but "Subtotal: defence" says $680,000']);
});

test('harmless: written-out sums that only seem complete', () => {
  const said = (s) => look(fromText('a.md', s)).titles.length;
  assert.equal(said('Equity value is $480,000,000 less exit debt ($85,000,000 + $175,000,000) = $220,000,000.'), 0);
  assert.equal(said('Exit debt is $85,000,000 + $175,000,000 = $220,000,000.'), 1);
  assert.equal(said('The ratio is the sum of $280,000 and $95,000 divided by $473,000 = 79.3%.'), 0);
  assert.equal(said('The ratio is $375,000 divided by $473,000 = 97.3%.'), 1);
  assert.equal(said('Buyers (A at $300M, B at $250M, C at $200M, plus D at $175M = $925M) have confirmed.'), 0);
  assert.equal(said('Buyers (C at $200M plus D at $175M = $395M) have confirmed.'), 1);
  assert.equal(said('A 60.1% - 65.0% loss ratio = 17.0% commission.'), 0);
  assert.equal(said('The rest is 80.0% - 65.0% = 17.0%.'), 1);
  assert.equal(said('$$\\$80\\text{M} + \\$20\\text{M} = \\$100\\text{M}$$'), 0);
  assert.equal(said('$$\\$80\\text{M} + \\$20\\text{M} = \\$110\\text{M}$$'), 1);
  assert.equal(said('The interests are 32.50% + 5.50% = 86.36% of the interests of the other owners.'), 0);
  assert.equal(said('The interests are 32.50% + 5.50% = 36.00%.'), 1);
  assert.equal(said('The plan costs $19.99 per month or $199.99 per year.'), 0);
  assert.equal(said('The plan costs $19.99 per month, which is $199.99 per year.'), 1);
  assert.equal(said('The buyer owes 199 days \u00d7 $1,435.37/day = $285,638.63.'), 0);
  assert.equal(said('The buyer owes 199 days \u00d7 $1,435.37/day = $285,888.58.'), 1);
});

test('harmless: periods and dates that belong to something else in the sentence', () => {
  const said = (s) => look(fromText('a.md', s)).titles.length;
  assert.equal(said('The lease has a term of 5 years and 10 months from March 1, 2020 to December 31, 2025.'), 0);
  assert.equal(said('The lease has a term of 5 years from March 1, 2020 to December 31, 2025.'), 1);
  assert.equal(
    said(
      'Notice was served on November 20, 2024 (42 days after the October 5, 2024 breach was found on October 9, 2024).'
    ),
    0
  );
  assert.equal(
    said(
      'Notice was served on November 28, 2024 (42 days after the October 5, 2024 breach was found on October 9, 2024).'
    ),
    1
  );
});

test('harmless: more ways to write a number in words', () => {
  const said = (s) => look(fromText('a.md', s)).titles.length;
  assert.equal(said('The member holds forty and six-hundredths percent (40.06%) of the units.'), 0);
  assert.equal(said('The member holds forty and six-hundredths percent (46.06%) of the units.'), 1);
  assert.equal(said('The fee is one and seventy one-hundredths percent (1.70%) a year.'), 0);
  assert.equal(said('First, the escrow is released. Second ($96,800,000), the remaining cash is paid.'), 0);
  assert.equal(said('Ninety-Six Million Dollars ($96,800,000) is the remaining cash.'), 1);
});
