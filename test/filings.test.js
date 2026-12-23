// False alarms found by hand in contracts filed with the SEC, one test for each cause. Every harmless text has a twin
// that must still be caught.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fromText } from '../src/read/index.js';
import { html } from '../src/read/html.js';
import { examine } from '../src/examine.js';

const titles = (file) => examine([file]).doubts.map((d) => d.title);
const said = (s) => titles(fromText('a.md', s)).length;
const pair = (name, harmless, wrong) =>
  test(`filings: ${name}`, () => {
    assert.equal(said(harmless), 0, harmless);
    assert.equal(said(wrong), 1, wrong);
  });

pair(
  'a fraction sign before "of one percent"',
  'The fee is \u00bd of one percent (0.50%) a year.',
  'The fee is one percent (0.50%) a year.'
);
pair(
  'a fraction in brackets before "of one percent"',
  'The fee is one-sixteenth (1/16th) of one percent (0.0625%) a month.',
  'The fee is one percent (0.0625%) a month.'
);
pair(
  'brackets inside brackets',
  'Notice is given [forty[five (45)]] days before the closing.',
  'Notice is given [five (45)] days before the closing.'
);
pair(
  'dollars and cents apart',
  'The price is Two Dollars and Seventy Nine (US$2.79) a share.',
  'The price is Seventy Nine (US$2.79) a share.'
);
pair(
  'the word "dollars" in the middle of the amount',
  'The loan is Twelve Million Dollars Two Hundred Fifty Thousand ($12,250,000.00).',
  'The loan is Two Hundred Fifty Thousand ($12,250,000.00).'
);
pair(
  'a missing space before a number',
  'The rate is found by addingfour and one-half percentage points (4.5%) to the prime rate.',
  'The rate is found by adding one-half percentage points (4.5%) to the prime rate.'
);
pair(
  'dashes inside a number',
  'The loan is FOUR HUNDRED ------- TWENTY FIVE THOUSAND ($425,000.00).',
  'The loan is TWENTY FIVE THOUSAND ($425,000.00).'
);
pair(
  'the number of a clause after an ordinal',
  'The deed is governed under clause second (2.2) of the by-laws.',
  'The buyer pays a second percent (2.2%) of the price.'
);
pair(
  'years, months and days',
  'The term of three (3) years, seven (7) months and twenty-two (22) days runs from August 10, 1995 to March 31, 1999.',
  'The term of three (3) years runs from August 10, 1995 to March 31, 1999.'
);

test('filings: a page break inside a number', () => {
  const page = (first) =>
    html(`<p>Payment is made on the ${first}</p><p>10</p><p>ninth (29th) day after the closing.</p>`);
  assert.deepEqual(titles(page('twenty-')), []);
  assert.deepEqual(titles(page('next')), ['The words say ninth, the digits say 29']);
});

// Tables: rows as they stand in a web page, with their empty cells.
const page = (...rows) =>
  html(`<table>${rows.map((r) => `<tr>${r.map((c) => (Array.isArray(c) ? `<td colspan="${c[1]}">${c[0]}</td>` : `<td>${c}</td>`)).join('')}</tr>`).join('')}</table>`);
const both = (name, rows, wrong, title) =>
  test(`filings: ${name}`, () => {
    assert.deepEqual(titles(page(...rows)), []);
    assert.deepEqual(titles(page(...wrong)), [title]);
  });
const change = (rows, from, to) => rows.map((r) => r.map((c) => (c === from ? to : c)));

const budget = [
  ['Item', 'No.', 'Amount', 'Change', 'Revised'],
  ['Land', '1', '$', '2,727,089', '', '', '$', '2,727,089'],
  ['Registration', '2', '$', '99,000', '$', '18,430', '$', '117,430'],
  ['Building', '3', '$', '11,650,312', '', '', '$', '11,650,312'],
  ['Pits', '4', '$', '133,000', '', '', '$', '133,000'],
  ['Total', '', '$', '14,609,401', '$', '18,430', '$', '14,627,831']
];
budget[0] = ['Item', 'No.', ['Amount', 2], ['Change', 2], ['Revised', 2]];
both(
  'empty cells keep their place in a row',
  budget,
  change(budget, '14,627,831', '14,672,831'),
  'The lines add up to $14,627,831, but "Total" says $14,672,831'
);

const banks = [
  ['', 'Lender', 'Revolver', 'Letters of credit', 'Swingline'],
  ['1', 'First Bank', '$45,000,000', '$15,000,000', 'n/a'],
  ['2', 'Second Bank', '$42,000,000', '$15,000,000', '$40,000,000'],
  ['3', 'Third Bank', '$31,000,000', 'n/a', 'n/a'],
  ['', 'Total', '$118,000,000', '$30,000,000', '$40,000,000']
];
both(
  'a row of totals that begins with an empty cell',
  banks,
  change(banks, '$118,000,000', '$188,000,000'),
  'The lines add up to $118,000,000, but "Total" says $188,000,000'
);

const nothing = [
  ['Holder', 'Capital', 'Premium', 'Total'],
  ['Parent', '300,000', '-', '300,000'],
  ['Partner', '125,000', '7,553,125', '7,678,125'],
  ['Fund', '50,000', '12,623,333', '12,673,333'],
  ['Total', '475,000', '20,176,458', '20,651,458']
];
both(
  'a dash is an empty amount, not a minus sign',
  nothing,
  change(nothing, '20,651,458', '20,615,458'),
  'The lines add up to 20,651,458, but "Total" says 20,615,458'
);

const sheet = (label, equity) => [
  ['Item', 'Amount'],
  ['Land', '2,900,000'],
  ['Inventory', '235,056'],
  ['Total Assets', '3,135,056'],
  ['Notes', '1,531,700'],
  ['Loans', '861,751'],
  ['Total Liabilities', '2,393,451'],
  [label, equity]
];
both(
  'equity is what is left of the assets',
  sheet('Total Equity', '741,605'),
  sheet('Total Equity', '5,582,507'),
  'The lines add up to 5,528,507, but "Total Equity" says 5,582,507'
);

const owed = [
  ['Item', 'Amount'],
  ['Principal', '$4,550,000.00'],
  ['Interest', '$1,608,083.04'],
  ['Late charges', '$11,318.13'],
  ...[1, 2, 3, 4].map((n) => [`Returned payment ${n}`, '$2,886.88']),
  ['Demand fee', '$50.00'],
  ['Legal fees', '$25,635.00'],
  ['(Less trust account balance', '$32,395.37)'],
  ['TOTAL', '$6,174,238.32']
];
both(
  'a line that is taken off, in a long list',
  owed,
  change(owed, '$6,174,238.32', '$6,147,238.32'),
  'The lines add up to $6,239,029.06, but "TOTAL" says $6,147,238.32'
);

const flows = (total) => [
  ['Week', '1', '2'],
  ['Total Inflows', '4,070,847', '3,565,668'],
  ['Payroll', '3,069,432', '3,167,996'],
  ['Rent', '500,000', '500,000'],
  ['Total Operating Outflows', '3,569,432', '3,667,996'],
  ['Net Operating Cash', '501,415', '(102,328)'],
  ['Interest', '45,000', '581,632'],
  ['Fees', '10,600', '145,000'],
  ['Total Other Outflows', '55,600', '726,632'],
  ['Total Cash Outflows', '3,625,032', total]
];
test('filings: a total of two totals, with a net figure between them', () => {
  assert.deepEqual(titles(page(...flows('4,394,628'))), []);
});

const numbered = [
  ['Line', 'Item', 'Amount'],
  ...['Transport', 'Tools', 'Moving'].map((x, i) => [`${i + 24}`, x, `$${i + 1}4,000`]),
  ['27', 'Air lines (Total)', '$125,000'],
  ['28', 'Oven', '$75,000'],
  ['29', 'Hoist', '$25,000'],
  ['', 'Total', '$297,000']
];
both(
  'a numbered line whose name ends in "(Total)"',
  numbered,
  change(numbered, '$297,000', '$279,000'),
  'The lines add up to $297,000, but "Total" says $279,000'
);

test('filings: dashes of empty cells that ran together with an amount', () => {
  const text = (total) =>
    fromText(
      't.md',
      [
        ['Item', 'Week 1', 'Week 2', 'All'],
        ['---', '---', '---', '---'],
        ['Sales', '$12,000', '$14,000', '$26,000'],
        ['Settlement', '-----------15,590'],
        ['Feed', '$3,000', '$2,000', '$5,000'],
        ['Total', '$15,000', '$16,000', total]
      ].map((r) => `| ${r.join(' | ')} |`).join('\n')
    );
  assert.deepEqual(titles(text('$46,590')), []);
});

test('filings: a point where the other amounts have a comma', () => {
  const trips = (warehouse) =>
    page(
      ['Use', 'Trips'],
      ['Office', '19,964'],
      ['Retail', '13,984'],
      ['Homes', '5,919'],
      ['Warehouse', warehouse],
      ['TOTAL', '46,440']
    );
  assert.deepEqual(titles(trips('6.573')), []);
  assert.deepEqual(titles(trips('6,537')), ['The lines add up to 46,404, but "TOTAL" says 46,440']);
});

// Sections. The text has to be long enough for the check to trust its own reading of the numbers.
const contract = (extra, skip = '') =>
  fromText(
    'c.md',
    [1, 2, 3, 4]
      .flatMap((a) => [
        `ARTICLE ${a}`,
        ...[1, 2, 3, 4]
          .map((n) => `${a}.${n}`)
          .filter((n) => n !== skip)
          .map((n) => `${n} Duties. Each party does what Section ${a}.3 and Section ${a}.4 ask for.`)
      ])
      .concat(extra)
      .join('\n\n')
  );
const missing = (extra, skip) => titles(contract(extra, skip)).filter((x) => /does not exist/.test(x));
test('filings: sections of other papers', () => {
  assert.deepEqual(
    missing('The parties rely on Section 4.9 for this.'),
    ['It relies on Section 4.9, which does not exist']
  );
  for (const s of [
    'The provisions of Section 4.8 (Accounts) and Section 4.9 (Certificates) of the Common Terms Agreement apply.',
    'Buyer waives its rights under Texas\' DTPA Section 4.42(c) to the extent it may.',
    'The deed of 2018 between the Company and its lenders binds the buyer, including Section 4.9 thereto.',
    'See Disclosure Schedule Section 4.9(u) for the list.',
    'The servicer acts pursuant to Sections 4.8, 4.9 and 4.12, as applicable, of the Servicing Agreement.',
    'The date is specified in Sections 4.8(d) p.51 and 4.9(b) p.53 of the Plan.',
    'Vehicles are covered to the extent required by Section 4.9 and Article VIII of the Credit Agreement.',
    'The line runs north along the west line of said section 4.35 feet to a stake.',
    'The grant is made to the Section 16 Officers of the Company.'
  ])
    assert.deepEqual(missing(s), [], s);
});
test('filings: the number of a first section was lost', () => {
  assert.deepEqual(missing('The parties rely on Section 4.1 for this.', '4.1'), []);
  assert.deepEqual(
    missing('The parties rely on Section 4.2 for this.', '4.2'),
    ['It relies on Section 4.2, which does not exist']
  );
});
test('filings: a page number between a reference and a heading', () => {
  assert.deepEqual(
    missing(
      'This does not limit the liability of any person under Section 4.4. -27- 4.6 Notices. Every notice is sent to the address set forth in Section 4.6.'
    ),
    []
  );
});
