import test from 'node:test';
import assert from 'node:assert/strict';
import { fromText } from '../src/read/index.js';
import { examine } from '../src/examine.js';
import { dice } from './helpers.js';

const rules = (...sources) => examine(sources.map((s, i) => fromText(`f${i}.md`, s))).doubts.map((d) => d.rule);
const table = (rows) => rows.map((r) => `| ${r.join(' | ')} |`).join('\n');

// Each planted error comes with a repaired twin that must stay silent.
const PAIRS = [
  ['words and digits', 'words-digits', 'Pay within thirty (45) days.', 'Pay within thirty (30) days.'],
  [
    'words and digits, money',
    'words-digits',
    'A sum of Four Hundred Thousand Dollars ($750,000).',
    'A sum of Seven Hundred Fifty Thousand Dollars ($750,000).'
  ],
  [
    'words and digits, percent',
    'words-digits',
    'Interest at fifteen percent (5.0%) per annum.',
    'Interest at fifteen percent (15.0%) per annum.'
  ],
  [
    'words and digits, shares',
    'words-digits',
    'Sixty Five Thousand (6,500) shares.',
    'Six Thousand Five Hundred (6,500) shares.'
  ],
  ['weekday', 'weekday', 'The hearing is on Thursday, March 14, 2025.', 'The hearing is on Friday, March 14, 2025.'],
  [
    'impossible date',
    'no-such-date',
    'Payment falls due on February 30, 2025.',
    'Payment falls due on February 28, 2025.'
  ],
  [
    'empty range',
    'empty-range',
    'Notice of not less than 60 nor more than 30 days is required.',
    'Notice of not less than 30 nor more than 60 days is required.'
  ],
  [
    'length of a term',
    'date-shift',
    'A term of three (3) years commencing on January 1, 2020 and ending on December 31, 2023.',
    'A term of four (4) years commencing on January 1, 2020 and ending on December 31, 2023.'
  ],
  [
    'two definitions',
    'defined-twice',
    '"Business Day" means any day other than a Saturday or a Sunday.\n\n"Business Day" means a day on which banks in London are open for general business.',
    '"Business Day" means any day other than a Saturday or a Sunday.\n\n"Holiday" means a day on which banks in London are closed for general business.'
  ],
  [
    'total',
    'formula',
    table([['Item', 'Cost'], ['Rent', '$5,000'], ['Power', '$700'], ['Water', '$300'], ['Total', '$6,100']]),
    table([['Item', 'Cost'], ['Rent', '$5,000'], ['Power', '$700'], ['Water', '$300'], ['Total', '$6,000']])
  ],
  [
    'price times quantity',
    'formula',
    table([
      ['Item', 'Units', 'Price', 'Amount'],
      ['A', '12', '$40', '$480'],
      ['B', '7', '$90', '$630'],
      ['C', '15', '$20', '$300'],
      ['D', '9', '$55', '$595']
    ]),
    table([
      ['Item', 'Units', 'Price', 'Amount'],
      ['A', '12', '$40', '$480'],
      ['B', '7', '$90', '$630'],
      ['C', '15', '$20', '$300'],
      ['D', '9', '$55', '$495']
    ])
  ],
  [
    'blank',
    'blank',
    'The fee shall be paid on [●] of each year without deduction.',
    'The fee shall be paid on 1 March of each year without deduction.'
  ]
];
for (const [name, rule, wrong, right] of PAIRS)
  test(`${name}: finds the error and passes the repaired twin`, () => {
    assert.deepEqual(rules(wrong), [rule]);
    assert.deepEqual(rules(right), []);
  });

const SILENT = [
  'one-half of one percent (0.50%)',
  'six point two percent (6.2%)',
  'five years and six months (5.5 years)',
  'during the first year (2025)',
  'seventeen (20.2%) of the stores',
  'sixty-six and two-thirds percent (66.67%)',
  'one hundred and twenty (120) days',
  'fifty percent (50%)',
  'less than one-fourth (23.3%) of the value',
  'the nearest 1/16th of one percent (0.0625%)',
  'a fee of Forty OneThousand Five Hundred and No/100 ($41,500.00) Dollars',
  'FIFTY ONE MILLION EIGHT HUNDRED AND ONE THOUNSAND ONE HUNDRED AND SIXTY TWO (51,801,162) shares',
  'within two 9 and one-half percent (2.5%) of each other',
  'about two-thirds (65%) of the staff',
  'twenty-five hundredths of one percent (0.25%)',
  'two and one-half (2.5) times',
  'Twelve Million Dollars (US$12,000,000.00)',
  'three (3) or four (4) copies',
  'ninety(90) days',
  'five (5%) percent',
  'Forty-Three Thousand and 00/100 Dollars ($43,000.00)'
];
for (const s of SILENT)
  test(`stays silent on "${s}"`, () => assert.deepEqual(rules(`The parties agree on ${s} for this purpose.`), []));

test('1,000 random tables: every clean one passes, every changed total is caught', () => {
  const r = dice(7);
  const money = (n) => `$${n.toLocaleString('en-US')}`;
  for (let i = 0; i < 500; i++) {
    const rows = 3 + Math.floor(r() * 8);
    const cols = 1 + Math.floor(r() * 3);
    const body = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 100 + Math.floor(r() * 90000)));
    const sums = body[0].map((_, c) => body.reduce((n, x) => n + x[c], 0));
    const show = (t) =>
      table([
        ['Item', ...sums.map((_, c) => `Year ${c + 1}`)],
        ...body.map((x, k) => [`Line ${'abcdefghijklm'[k]}`, ...x.map(money)]),
        ['Total', ...t.map(money)]
      ]);
    assert.deepEqual(rules(show(sums)), [], show(sums));
    const bad = [...sums];
    const at = Math.floor(r() * cols);
    bad[at] += (r() < 0.5 ? -1 : 1) * (1 + Math.floor(r() * bad[at] * 0.2));
    assert.deepEqual(rules(show(bad)), ['formula'], show(bad));
  }
});
test('subtotals, a grand total and a line outside the subtotals', () => {
  const t = (grand) =>
    table([
      ['Item', 'Amount'],
      ['Audit', '100'],
      ['Training', '250'],
      ['Total compliance', '350'],
      ['Fine', '900'],
      ['Costs', '75'],
      ['Total penalties', '975'],
      ['Interest', '40'],
      ['Grand total', grand]
    ]);
  assert.deepEqual(rules(t('1,365')), []);
  assert.deepEqual(rules(t('1,325')), ['formula']);
});
test('names the line a total leaves out', () => {
  const { doubts: [d] } = examine(
    [
      fromText(
        't.md',
        table([
          ['Trade', 'Fee'],
          ['T-1', '1,000'],
          ['T-2', '3,500'],
          ['T-3', '2,250'],
          ['T-4', '4,000'],
          ['Totals', '7,250']
        ])
      )
    ]
  );
  assert.match(d.title, /leaves out "T-2" \(3,500\)/);
});
test('one name in two spellings across documents', () =>
  assert.deepEqual(
    rules(
      'Margaret Holloway signed. Margaret Holloway paid. Margaret Holloway left.',
      'The transfer went to Margaret Holoway.'
    ),
    ['two-spellings']
  ));
test('a reference to a section that does not exist', () => {
  const body = Array
    .from({ length: 14 }, (_, i) => `Section ${i + 1}. This part follows Section ${Math.max(1, i)} and applies.`)
    .join('\n\n');
  assert.deepEqual(rules(`${body}\n\nThe cap is subject to Section 23 at all times.`), ['no-such-part']);
  assert.deepEqual(rules(`${body}\n\nThe cap is subject to Section 13 at all times.`), []);
  assert.deepEqual(rules(`${body}\n\nThe cap is subject to Section 23 of the Lease at all times.`), []);
});
test('terms and end dates in the many ways people write them', () => {
  const wrong = [
    'The term begins on January 1, 2025 and continues for three (3) years, ending on December 31, 2028.',
    'The lease began on 1 July 2023 and runs for a term of five (5) years, ending on 30 June 2027.',
    'a three-year term commencing on March 1, 2020 and ending on February 28, 2025',
    'from January 1, 2020 to December 31, 2021 (36 months)',
    'It remains in effect for two years from June 1, 2020 until May 31, 2024.'
  ];
  const right = [
    'The term begins on January 1, 2025 and continues for three (3) years, ending on December 31, 2027.',
    'the full 17.5-month period from October 2, 2023 through March 14, 2025',
    'a period of approximately ten weeks, from August 19, 2024, through October 15, 2024',
    'from January 1, 2020 to December 31, 2022 (36 months)',
    'The term began on 1 July 2023 for five years, unless terminated earlier, ending on 30 June 2027.',
    'The option may be used for two years after the term from June 1, 2020 to May 31, 2030 has ended.'
  ];
  for (const t of wrong)
    assert.equal(rules(t).filter((r) => r === 'date-shift').length, t.startsWith('It remains') ? 0 : 1, t);
  for (const t of right) assert.ok(!rules(t).includes('date-shift'), t);
});
test('days that no calendar has, written either way round', () => {
  for (const t of ['on 31 April 2026', 'on the 31st day of June, 2024', 'by February 30, 2024', 'on 29 February 2023'])
    assert.ok(rules(`Payment is due ${t}.`).includes('no-such-date'), t);
  for (const t of [
    'February 30+ DPD was 8.2%',
    'February 30 DPD was 8.2%',
    'April 31-60 days past due',
    'June 90 days'
  ])
    assert.ok(!rules(`${t}.`).includes('no-such-date'), t);
  for (const t of ['on 30 April 2026', 'on 29 February 2024', 'vol. 31 April 2020', 'between 31 and 45 June workers'])
    assert.ok(!rules(`Payment is due ${t}.`).includes('no-such-date'), t);
});
test('one company under two names', () => {
  const found = (...s) =>
    examine(s.map((x, i) => fromText(`f${i}.md`, x)))
      .doubts.filter((d) => d.rule === 'two-spellings')
      .map((d) => d.title);
  assert.deepEqual(
    found(
      'Trident Manufacturing Group, LLC is the Borrower. Trident Manufacturing Group, LLC signs below.',
      'Agreement with Trident Manufacturing Group, Inc. dated today.'
    ),
    ['"Trident Manufacturing Group, LLC" is also called "Trident Manufacturing Group, Inc."']
  );
  assert.deepEqual(
    found(
      'Argo Medical Ltd., a company organized under the law of Israel, sells.',
      'Argo Medical, Inc., a Delaware corporation, buys.'
    ),
    [],
    'introduced as two companies'
  );
  assert.deepEqual(
    found('Reynolds Holdings Limited owns the Company.\n\nReynolds Holdings Inc. provides the services.'),
    [],
    'one file that uses both names knows two companies'
  );
  assert.deepEqual(
    found(
      'Hydron Best Defense Player is a title. Hydron Defensive Player is another. The Defensive Player award is made. The Defense Player award is new.'
    ),
    [],
    'two words with one stem'
  );
  for (const [a, b] of [
    ['Note Registrar', 'Note Register'],
    ['Corporate Guarantor', 'Corporate Guarantee'],
    ['Assignor Lender', 'Assignee Lender'],
    ['Terminating Financial', 'Terminating Financing'],
    ['Domestic Guarantors', 'Domestic Grantors'],
    ['Released Releasors', 'Released Releasees']
  ])
    assert.deepEqual(
      found(`The ${a} signs. The ${a} pays. The ${b} signs. The ${b} pays. The ${a} leaves.`),
      [],
      `${a} / ${b}`
    );
  assert.equal(found('Noel Doheny signs. Noel Doheny pays. Noel Deheny signs. Noel Doheny leaves.').length, 1);
  assert.deepEqual(
    found(
      'Paid to Zenith Petrochemical. Invoice of Zenith Petrochemical. Zenith Petrochemical again.',
      'Beneficiary: Zenith Petrochem'
    ),
    ['"Zenith Petrochemical" is also written "Zenith Petrochem"']
  );
  assert.deepEqual(
    found(
      'Thornfield Funding I Ltd. as Issuer and Thornfield Funding I LLC as Co-Issuer.',
      'Thornfield Funding I Ltd. pays. Thornfield Funding I LLC does not.'
    ),
    [],
    'named side by side'
  );
  assert.deepEqual(
    found('Acme Tools, Inc. sells. Acme Tools Incorporated delivers. Acme Tools Inc is paid.'),
    [],
    'one form, written three ways'
  );
  assert.deepEqual(
    found(
      'Sites in North America and North America. North American sales. Justice Thomas wrote. Justice Thomas agreed. Justices Thomas and Alito.',
      'Crescendo Orlando is open. Crescendo Orlando pays. Crescendo Orland Park Place is not.'
    ),
    [],
    'endings and longer names'
  );
  assert.deepEqual(
    found(
      'A Delaware Limited Partnership',
      'A Delaware Limited Liability Company',
      'Whitmore Fund IV, LP and Whitmore Fund IV Co-Invest'
    ),
    []
  );
});
test('a share followed by its number is no contradiction', () => {
  const found = (s) => examine([fromText('a.md', s)]).doubts.map((d) => d.rule);
  assert.deepEqual(
    found('Reduce the quorum to One-Third (27,466,667 shares) and pay one-third ($666,666.67) now.'),
    []
  );
  assert.deepEqual(
    found(
      'At least two-thirds (66.7%), two-thirds (67%), two-thirds (66%), one-half (50%), one-third (33 1/3%) or in one quarter (12%).'
    ),
    []
  );
  assert.deepEqual(found('At least two-thirds (76.7%) of the directors.'), ['words-digits']);
});
test('a total may leave out what its own name leaves out', () => {
  const found = (s) => examine([fromText('a.md', s)]).doubts.map((d) => d.title);
  assert.deepEqual(
    found(
      '| Item | 2024 | 2025 |\n|---|---|---|\n| Interest | 1,200 | 1,100 |\n| Principal | 5,000 | 5,000 |\n| Voluntary prepayment | 2,000 | 700 |\n| Total Scheduled Debt Service | 6,200 | 6,100 |'
    ),
    []
  );
  assert.deepEqual(
    found(
      '| Source | Tonnes |\n|---|---|\n| Scope 1 | 1,210 |\n| Scope 2 (location-based) | 2,340 |\n| Scope 2 (market-based) | 1,980 |\n| Total | 3,550 |'
    ),
    []
  );
  assert.equal(
    found(
      '| Item | 2024 |\n|---|---|\n| Rent | 1,210 |\n| Travel | 2,340 |\n| Software | 1,980 |\n| Total | 3,550 |'
    ).length,
    1
  );
});
test('a draft may mention exhibits of other papers', () => {
  const r = examine([fromText('a.md', 'The price is $5,000,000. '.repeat(3))], {
    draft: fromText(
      'memo',
      '1. Terms\n\nThe price is $5,000,000, see Exhibit Q attached to the side letter and Section 14.2.'
    )
  });
  assert.deepEqual(r.draft, []);
});

const plainTable = (...rows) =>
  fromText(
    't.md',
    rows.map((x) => `| ${x.join(' | ')} |`).toSpliced(1, 0, `|${'---|'.repeat(rows[0].length)}`).join('\n')
  );
const sums = (...rows) => examine([plainTable(...rows)]).doubts.filter((d) => d.rule === 'formula');
test('presumption of innocence: harmless reasons why a total differs from its lines', () => {
  const fine = (why, ...rows) => assert.deepEqual(sums(...rows).map((d) => d.title), [], why);
  fine(
    'a line stands above its own breakdown',
    ['Component', 'Amount'],
    ['Civil penalty', '$4,800,000'],
    ['Projects', '$1,000,000'],
    ['Injunctive relief', '$2,530,000'],
    ['— Audit', '$480,000'],
    ['— Training', '$250,000'],
    ['— Monitor', '$1,800,000'],
    ['Total settlement cost', '$8,330,000']
  );
  fine(
    'a net line stands below the lines it is made of',
    ['Line', 'Amount'],
    ['Cash', '$3,420,000'],
    ['Plant (gross)', '$62,400,000'],
    ['Less: accumulated depreciation', '($28,750,000)'],
    ['Net plant', '$33,650,000'],
    ['Other assets', '$6,120,000'],
    ['Total assets', '$43,190,000']
  );
  fine(
    'a subset line is not added',
    ['Income', 'Amount'],
    ['Wages', '$231,750'],
    ['Ordinary dividends', '$4,560'],
    ['Qualified dividends (subset of ordinary)', '$3,220'],
    ['Total income', '$236,310']
  );
  fine(
    'the next total includes what this one leaves out',
    ['Fee', 'Amount', 'Status'],
    ['Origination fee', '$26,400', 'at closing'],
    ['Recording fee', '$113', 'at closing'],
    ['Appraisal', '$4,500', 'already paid'],
    ['Total at closing', '$26,513', ''],
    ['Total including fees already paid', '$31,013', '']
  );
  fine(
    'the amount left out is shown below',
    ['Investor', 'Amount'],
    ['Triton', '60,000,000'],
    ['Nordvest', '50,000,000'],
    ['The general partner', '11,550,000'],
    ['Subtotal: limited partners', '110,000,000'],
    ['Subtotal: general partner', '11,550,000'],
    ['Total', '121,550,000']
  );
  fine(
    'a rounded total',
    ['Tenant', 'Rent'],
    ['Aequitas', '$1,746,000'],
    ['Veridian', '$485,850'],
    ['Palomar', '$251,563'],
    ['Total', '$2,483,000']
  );
  fine(
    'statistics have no totals',
    ['Item', 'Ours', 'Low', 'Median', 'High'],
    ['Audit', '$220,000', '$220,000', '$900,000', '$2,640,000'],
    ['Training', '$180,000', '$180,000', '$1,125,000', '$4,400,000'],
    ['Total', '$400,000', '$350,000', '$2,025,000', '$7,040,000']
  );
  fine(
    'a summary of selected figures',
    ['Item', 'Value'],
    ['Cash', '$84.3'],
    ['Total current assets', '$561.6'],
    ['Total assets', '$1,537.8'],
    ['Total current liabilities', '$293.3'],
    ['Long-term debt', '$585.0'],
    ['Total liabilities', '$1,010.9'],
    ['Total equity', '$526.9']
  );
  fine(
    'percentages are rounded',
    ['Seller', 'Share'],
    ['Axiom', '24.47%'],
    ['Pinnacle', '16.31%'],
    ['Others', '59.16%'],
    ['Total', '100.00%']
  );
  fine(
    'a dash before the currency is a minus',
    ['Year', 'Minimum', 'Actual', 'Variance'],
    ['1', '€3,200,000', '€3,470,000', '+€270,000'],
    ['2', '€3,800,000', '€4,020,000', '+€220,000'],
    ['3', '€4,500,000', '€4,650,000', '+€150,000'],
    ['4', '€4,500,000', '€4,100,000', '–€400,000']
  );
  fine(
    'a row of totals with fewer cells than the lines',
    ['Grant', 'Granted', 'Vested', 'Unvested', 'Exercised', 'Outstanding'],
    ['Plan 283', '18,975', '690', '18,285', '0', '18,975'],
    ['Plan 284', '244,025', '10,268', '233,757', '0', '244,025'],
    ['Plan 012', '502,658', '502,658', '0', '13,997', '488,661'],
    ['Plan 013', '50,974', '20,000', '30,974', '0', '50,974'],
    ['Plan 014', '30,000', '10,000', '20,000', '0', '30,000'],
    ['Total', '543,616', '303,016', '13,997', '832,635']
  );
  fine(
    'one total over two columns',
    ['Holder', 'Shares', 'Warrants', 'Price'],
    ['Huei Hong', '10,000,000', '0', '10,100,000'],
    ['Yuan Hong', '13,024,000', '0', '13,200,000'],
    ['Yi Tai', '6,000,000', '20,400,000', '26,700,000'],
    ['Total', '49,424,000', '50,000,000']
  );
  fine(
    'footnote marks in a column of their own',
    ['Loan', 'Note', 'Amount'],
    ['Revolver', '1)', '43,000,000'],
    ['Term loan', '', '300,000,000'],
    ['Second loan', '2)', '100,000,000'],
    ['Total', '443,000,000', '']
  );
  fine(
    'rows that differ by one amount follow another rule',
    ['Well', 'Depth', 'Top', 'Length'],
    ...[[35, 15], [34, 14], [32, 12], [33, 13], [36, 16], [30, 10], [90, 65], [85, 60], [31, 11]].map(([d, s], i) => [
      `MW-${i}`,
      d,
      s > 50 ? s - 5 : s,
      s > 50 ? 25 : 20
    ])
  );
});
test('and what no harmless reason explains', () => {
  const found = (...rows) => sums(...rows).map((d) => [d.shown, d.hint]);
  assert.deepEqual(
    found(['Item', 'Amount'], ['Cash', '58,000'], ['Loans', '42,500'], ['Leases', '14,200'], ['Total', '125,500']),
    [['58,000 + 42,500 + 14,200 = 114,700, not 125,500', undefined]]
  );
  assert.deepEqual(
    found(
      ['Item', '2022'],
      ['Payables', '53,000'],
      ['Current portion of the loan', '5,000'],
      ['Total current liabilities', '58,000'],
      ['Loan, net of current portion', '42,500'],
      ['Equipment loans', '14,200'],
      ['Total funded debt', '61,700'],
      ['Other', '5,800'],
      ['Total liabilities', '125,500'],
      ['Equity', '105,500'],
      ['Total liabilities and equity', '231,000']
    ),
    [
      [
        '58,000 + 42,500 + 14,200 + 5,800 = 120,500, not 125,500',
        'The total is right only if "Current portion of the loan" (5,000) is counted twice.'
      ]
    ]
  );
  assert.deepEqual(
    found(
      ['Holder', 'Shares'],
      ['Founder', '4,200,000'],
      ['Investors', '5,000,000'],
      ['Option pool', '800,000'],
      ['Total shares (fully diluted)', '10,800,000'],
      ['Total common shares', '10,000,000']
    ),
    [['4,200,000 + 5,000,000 + 800,000 = 10,000,000, not 10,800,000', undefined]]
  );
  assert.deepEqual(
    found(
      ['Year', 'A', 'B', 'A less B'],
      ['1', '$1,281,280', '$873,600', '$407,680'],
      ['2', '$1,332,531', '$908,544', '$423,987'],
      ['3', '$1,385,832', '$944,886', '$440,946'],
      ['4', '$1,558,873', '$1,062,868', '$495,005'],
      ['5', '$1,621,228', '$1,105,383', '$515,845'],
      ['Total', '$7,179,744', '$4,895,281', '$2,284,463']
    ),
    [
      [
        '$1,558,873 - $1,062,868 = $496,005, not $495,005',
        'The total of the column fits the corrected figure, so the slip is probably in this row.'
      ]
    ]
  );
});

test('limits counted from two events are no contradiction', () => {
  assert.ok(
    !rules(
      'Notice is given not less than 15 days prior to the closing and not more than 5 days after the signing of the agreement.'
    ).includes('empty-range')
  );
  assert.ok(
    rules('Notice is given not less than 15 days and not more than 5 days before the closing.').includes('empty-range')
  );
  assert.ok(
    !rules(
      'You qualify if you are at least (i) age 65, (ii) age 62 with one or more full years of service, or (iii) age 55 with 10 or more full years.'
    ).includes('empty-range'),
    'a list of ways to qualify'
  );
});
test('two definitions with different figures are a doubt about the deal', async () => {
  const { doubt } = await import('../src/index.js');
  const two = (a, b) =>
    doubt(
      [fromText('a.md', `"Build-Up Period" means ${a}\n\nThe Borrower shall comply.\n\n"Build-Up Period" means ${b}`)]
    );
  const figures = await two(
    'the period through the last day of the third full fiscal quarter following the Closing Date.',
    'the period commencing on the Closing Date and ending on the last day of the first fiscal quarter thereafter.'
  );
  assert.deepEqual(
    [figures.doubts.map((d) => d.title), figures.housekeeping.length],
    [['"Build-Up Period" is defined twice, with different figures'], 0]
  );
  const words = await two(
    'the period in which the Borrower builds the plant and commissions it.',
    'any time during which construction of the plant is under way.'
  );
  assert.deepEqual(
    [words.doubts.length, words.housekeeping.map((d) => d.title)],
    [0, ['"Build-Up Period" is defined twice, in different words']]
  );
});

test('a missing section is reported only when its number stands nowhere else', () => {
  const contract = (...more) =>
    fromText(
      'c.md',
      [
        ...[1, 2, 3, 4, 5, 6, 7].flatMap((n) => [
          `${n}. Article ${n}`,
          `${n}.1 General. Each party shall act in good faith under Section ${n % 7 + 1}.1 at all times and in every case.`,
          `${n}.2 Costs. Each party bears its own costs as set out in Section ${n % 7 + 1}.2 above.`
        ]),
        ...more
      ].join('\n\n')
    );
  const parts = (...more) =>
    examine([contract(...more)]).doubts.filter((d) => d.rule === 'no-such-part').map((d) => d.title);
  assert.deepEqual(
    parts('8. The Affiliate pays the Exit Fee as defined in section 7.6(c) below.'),
    ['It relies on section 7.6, which does not exist']
  );
  assert.deepEqual(
    parts(
      '8. Payment follows Section 7.6.',
      'The fee is due on the date of the invoice. 7.6 Exit Fee. The Affiliate pays the fee within ten days of the end of this Agreement and without any deduction.'
    ),
    [],
    'the heading stands inside a paragraph'
  );
  assert.deepEqual(
    parts(
      '8. Payment follows Section 7.6.',
      'The auditors bear the cost of such audit. 7.6 Exit Fee.',
      'The Affiliate pays the fee.'
    ),
    [],
    'the heading stands at the end of a paragraph'
  );
  assert.deepEqual(
    parts(
      '8. The Master Lease applies, but Section 7.6 has no effect.',
      '8.1 Section 7.7 shall be deemed amended as follows.',
      '8.2 The reference to Section 7.8 means the deposit.'
    ),
    [],
    'sections of another paper that this one changes'
  );
  assert.deepEqual(
    parts(
      '8. THIS IS A "MAJOR TRANSACTION" AS DEFINED BY SECTION 7.60 OF THE TEXAS CIVIL PRACTICE AND REMEDIES CODE.',
      '8.1 FITNESS UNDER THE UNIFORM COMMERCIAL CODE\u2014SALES SECTION 2.314 OR SECTION 2.315 IS EXCLUDED.'
    ),
    [],
    'a statute in capitals'
  );
  assert.deepEqual(
    parts(
      '8. Payment follows Section 7.6.',
      'No set-off is allowed, except as provided in Section 7.1. SECTION 7.6.',
      'Release. The Executive releases no claims.'
    ),
    [],
    'the heading ends a paragraph and its title follows'
  );
  assert.deepEqual(
    parts(
      '8. Years of service pursuant to Section 7.6 of this Plan, for which an employee shall be deemed to have worked, count.'
    ),
    ['It relies on Section 7.6, which does not exist']
  );
  assert.deepEqual(
    parts(
      '8. Survival. Sections 7.6 and 7.7 of the License Agreement apply, and so does Section 7.8 or 7.9(d) thereof.'
    ),
    [],
    'the words after the list say whose sections they are'
  );
  assert.deepEqual(
    parts(
      '8. Payment follows Section 7.6.',
      'The fee is due. 7.6 Exit Fee. Subject to Section 2.1, the Affiliate pays the fee within ten days of the end of this Agreement.'
    ),
    [],
    'a heading followed by a reference is not a table of contents'
  );
  assert.deepEqual(parts('8. Payment follows Section 7.02.'), [], '7.02 and 7.2 are one number');
  assert.deepEqual(
    parts(
      '8. Payment follows Section 7.6.',
      'Telephone: 404 504 7783 PROPERTY: Section 7.6 The distribution facility located in the park.'
    ),
    [],
    'a heading with the word Section'
  );
  assert.deepEqual(
    parts('8. A breach of Section 7.6 ofany other agreement is a default.'),
    [],
    'a section of another agreement, with a slip of the keyboard'
  );
  assert.deepEqual(
    parts('[DELETED: Section 7.5 - Disclaimer] [ADDED: Section 7.6 - Exit Fee]', '8. Payment follows Section 7.6.'),
    [],
    'a marked-up heading'
  );
  assert.deepEqual(parts('8. Payment follows Section 7.1.4.'), [], 'the parts of 7.1 carry no numbers');
  assert.deepEqual(
    parts('7.8 Notices. Notices are sent by courier to the address below.', '8. Payment follows Section 7.6.', '[***]'),
    [],
    'the gap may be a part that was blacked out'
  );
  assert.deepEqual(
    parts('7.6 Exit Fee 41 7.7 Notices 42 7.8 Waiver 43', '8. Payment follows Section 7.7.'),
    ['It relies on Section 7.7, which does not exist'],
    'a table of contents is not the section'
  );
});
test('number words that are easily misread', () => {
  const found = (t) => examine([fromText('a.txt', t)]).doubts.map((d) => d.title);
  assert.deepEqual(found('Interest runs at the rate of one and a half percent (1.5%) per month.'), []);
  assert.deepEqual(
    found(
      'Interest runs at the rate of one and                 one-half (1.5%) per month, calculated from the date such payment                 is due until the date on which such payment is made'
    ),
    [],
    'a wrapped line with wide gaps'
  );
  assert.deepEqual(found('Support is given within the first (30) days after the Effective Date.'), []);
  assert.deepEqual(
    found('Interest runs at the rate of two and a half percent (2.25%) per month.'),
    ['The words say two and a half percent, the digits say 2.25%']
  );
  assert.deepEqual(found('Commercial in Confidence Page 33 May 2004'), []);
  assert.deepEqual(
    found(
      'The Company shall issue seven hundred fifty thousand (750.000) common shares and eight thousand (8.000) preferred shares.'
    ),
    [],
    'European separators'
  );
  assert.deepEqual(found('Common stock, par value one ten-thousandth of one dollar ($0.0001) per share.'), []);
  assert.deepEqual(
    found('The Manager is paid a fee at the rate of two percent (3.0%) of Gross Operating Revenues.'),
    ['The words say two percent, the digits say 3.0%']
  );
});

test('what a sample of real contracts taught: columns out of line, numbers cut in two, limits on two things', () => {
  const none = (why, ...lines) =>
    assert.deepEqual(examine([fromText('c.md', lines.join('\n\n'))]).doubts.map((d) => d.title), [], why);
  none(
    'a number that starts on the line above',
    'for the sum of forty-one thousand',
    'and seventy-one (41,071);',
    'within one hundred',
    'and eighty (180) days in any year',
    'no more than one hundred',
    'twenty one (121) days have passed'
  );
  none(
    'two limits on two things',
    'The price consists of at least 75% cash and no more than 25% of publicly traded securities.'
  );
  none('a price before a date', 'the difference between the $37 March 11 exercise price and the $47 price');
  none(
    'years and months',
    'The term is extended for a further period of 5 years and 8 months commencing February 1, 2023 and expiring September 30, 2028.',
    'an additional 12 month period relative to the period commencing on December 31, 2017 and ending December 31, 2022'
  );
  const fine = (why, ...rows) => assert.deepEqual(sums(...rows).map((d) => d.title), [], why);
  fine(
    'a line without the percent sign',
    ['Lender', 'Commitment', 'Share'],
    ['Bank A', '$50,000,000', '50.0%'],
    ['Bank B', '$30,000,000', '30.0%'],
    ['Bank C', '$20,000,000', '20.0'],
    ['Total', '$100,000,000', '100.0%']
  );
  fine(
    'an amount behind three dashes',
    ['Bank', 'A', 'B', 'C'],
    ['First Bank', '$150,000', '$147,500', '$75,000'],
    ['Second Bank', '$150,000', '$147,500', '-'],
    ['Third Bank', '---$75,000', '', ''],
    ['Total', '$300,000', '$295,000', '$150,000']
  );
});

test('a mistake a memo makes itself is reported, even when its dates stand in the sources', () => {
  const source = fromText(
    'contract.md',
    'Milestone 7 fell due on 10 July 2023.\n\nThe Supplier gave notice on 1 October 2023.\n\nThe Supplier may suspend if an amount remains unpaid for more than ninety (90) days after its due date.'
  );
  const memo = fromText(
    'memo.md',
    'As Milestone 7 remained unpaid in excess of 90 days after its 10 July 2023 due date, the Supplier lawfully gave notice on 1 October 2023.'
  );
  const r = examine([source], { draft: memo });
  assert.deepEqual(
    [r.doubts.length, r.draft.map((d) => d.title)],
    [0, ['1 October 2023 is less than 90 days after 10 July 2023']]
  );
  const copy = examine([fromText('letter.md', memo.blocks[0].text)], { draft: memo });
  assert.deepEqual([copy.doubts.length, copy.draft.length], [1, 0], 'what is copied from a source is reported there');
});

test('a period counted out in days is counted again', () => {
  const found = (s) => examine([fromText('a.md', s)]).doubts.filter((d) => d.rule === 'date-shift').map((d) => d.title);
  assert.equal(
    found(
      'The job order was active from August 5, 2024 through September 3, 2024. The job order was posted for a total of 31 days.'
    )[0],
    '5 August 2024 to 3 September 2024 is 30 days, not 31'
  );
  for (const n of [29, 30])
    assert.deepEqual(
      found(`The job order was active from August 5, 2024 through September 3, 2024. The job order was posted for a total of ${n} days.`),
      [],
      'counted with or without the last day'
    );
  assert.deepEqual(
    found(
      'He was employed from August 5, 2024 through September 3, 2025. He is entitled to a total of 31 days of leave.'
    ),
    []
  );
});

test('a likely slip in one line is named, when one line alone explains the difference', () => {
  const hint = (...rows) => sums(...rows)[0]?.hint;
  // Lionbridge Korea, 2009: the instalments miss the total by 45,000.
  assert.match(
    hint(
      ['Instalment', 'Amount'],
      ['First', '20,000,000'],
      ['Second', '81,738,877'],
      ['Third', '15,219,468'],
      ['Total', '117,003,345']
    ),
    /Two swapped digits in "Second" would explain it: 81,783,877 instead of 81,738,877/
  );
  assert.equal(
    hint(
      ['Instalment', 'Amount'],
      ['First', '20,000,000'],
      ['Second', '81,738,877'],
      ['Third', '15,216,468'],
      ['Total', '117,000,345']
    ),
    undefined,
    'two lines would explain it, so neither is named'
  );
  // SEACOR, 2017: the last column of the same row has the right figure.
  assert.match(
    hint(
      ['Item', 'Parent', 'Others', 'Group'],
      ['Stock', '360', '10', '390'],
      ['Paid-in capital', '1,596,642', '352,742', '1,949,384'],
      ['Retained earnings', '515,581', '103,051', '618,632'],
      ['Total', '2,112,613', '455,803', '2,568,406']
    ),
    /The total is right if "Stock" is 390, a figure that stands in the same row/
  );
  assert.equal(
    hint(['Item', 'Amount'], ['Rent', '4,100'], ['Staff', '7,300'], ['Tax', '950'], ['Total', '12,650']),
    undefined
  );
});
