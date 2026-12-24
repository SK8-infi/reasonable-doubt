// An amount is the same amount in every currency and in every way of writing it: "$1,250,000", "US$ 1,250,000",
// "Rs. 12,50,000/-", "₹12.5 lakhs". A result is shown in the currency of the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quantities, show } from '../src/quantity.js';
import { read as readFile } from '../src/index.js';
import { examine } from '../src/examine.js';
import { titles, each, quiet } from './sentences.js';

const read = (text) => quantities(text).map((q) => [q.kind, q.value, show(q.value, q.kind, q.raw)]);

test('an amount is read in every usual way of writing it', () => {
  for (const [text, value, shown] of [
    ['US$ 5,000', 5000, '$5,000'],
    ['$ 5,000', 5000, '$5,000'],
    ['USD 5 million', 5e6, '$5,000,000'],
    ['€ 1,250,000', 1.25e6, '€1,250,000'],
    ['£250k', 250000, '£250,000'],
    ['HK$5,000', 5000, 'HK$5,000'],
    ['CHF 5,000', 5000, 'CHF 5,000'],
    ['RMB 5,000,000', 5e6, 'RMB 5,000,000'],
    ['₹ 12,50,000', 1250000, '₹12,50,000'],
    ['Rs.12,50,000/-', 1250000, '₹12,50,000'],
    ['Rs. 12,50,000.50', 1250000.5, '₹12,50,000.50'],
    ['INR 1,250,000', 1250000, '₹1,250,000'],
    ['Rs 5 Lakhs', 500000, '₹5,00,000'],
    ['Rs. 5 lac', 500000, '₹5,00,000'],
    ['₹50L', 5e6, '₹50,00,000'],
    ['₹1.2 Cr', 1.2e7, '₹1,20,00,000'],
    ['₹1.25 crores', 1.25e7, '₹1,25,00,000'],
    ['Rs. 1 crore 25 lakhs', 1.25e7, '₹1,25,00,000'],
    ['Rs. 1 crore and 25 lakhs', 1.25e7, '₹1,25,00,000'],
    ['₹4.2 Lacs payable', 420000, '₹4,20,000']
  ])
    assert.deepEqual(read(text), [['money', value, shown]], text);
});

test('"Cr" beside a debit is a credit, and two amounts with "and" stay two', () => {
  assert.equal(read('Opening balance ₹45,000.00 Cr')[0][1], 45000);
  assert.deepEqual(read('₹800 Dr and ₹45,000 Cr').map((q) => q[1]), [800, 45000]);
  assert.deepEqual(read('₹45,000 Cr | rs. 800 Dr').map((q) => q[1]), [45000, 800]);
  assert.deepEqual(read('Sales came to ₹5 Cr. The bank shows ₹10,000 Dr.').map((q) => q[1]), [5e7, 10000]);
  assert.deepEqual(read('Rs. 1 crore and Rs. 25 lakhs').map((q) => q[1]), [1e7, 2.5e6]);
});

const indian = (n) => Number(n.replace(/,/g, '')).toLocaleString('en-IN');
const WAYS = {
  '$ ': '$',
  'US$': '$',
  'US$ ': '$',
  'USD ': '$',
  '€': '€',
  '€ ': '€',
  'EUR ': '€',
  '£': '£',
  'GBP ': '£',
  'CHF ': 'CHF ',
  '₹': '₹',
  '₹ ': '₹',
  'Rs ': '₹',
  'Rs. ': '₹',
  'Rs.': '₹',
  'INR ': '₹'
};
// "$" stands for the way of writing, "#" for the sign of a result
const SLIPS = [
  ['The fee is $300 per hour. For 10 hours that is $3,500.', '10 × $300 is #3,000, not $3,500'],
  ['I saved $100 in January and $200 in February, total savings $400.', '$100 + $200 is #300, not $400'],
  [
    'The price of $1,500,000 consists of $900,000 in cash and $500,000 in shares.',
    '$900,000 + $500,000 is #1,400,000, not $1,500,000'
  ],
  ['The fee is $500,000 × 15% = $85,000.', '$500,000 × 15% is #75,000, not $85,000'],
  [
    'The loan is Two Hundred Fifty Thousand ($2,500,000).',
    'The words say two hundred fifty thousand, the digits say $2,500,000'
  ]
];
test('a slip is found in every currency, and the result is shown in it', () => {
  for (const [way, sign] of Object.entries(WAYS)) {
    const write = (s) =>
      (sign === '₹' ? s.replace(/\d[\d,]*\d/g, indian) : s).replaceAll('$', () => way).replace('#', () => sign);
    for (const [text, title] of SLIPS) assert.deepEqual(titles(write(text)), [write(title)], write(text));
  }
});

test('sentences about rupees', () => {
  each([
    [
      'The rent is Rs. 25,000/- per month. For 11 months that is Rs. 2,85,000/-.',
      '11 × Rs. 25,000/- is ₹2,75,000, not Rs. 2,85,000/-'
    ],
    [
      'The deposit is Rs. 2 lakhs and the advance is Rs. 50,000. Together that is Rs. 3 lakhs.',
      'Rs. 2 lakhs + Rs. 50,000 is ₹2,50,000, not Rs. 3 lakhs'
    ],
    [
      'He paid Rs. 75 lakh and Rs. 50 lakh, Rs. 1 crore 35 lakhs in total.',
      'Rs. 75 lakh + Rs. 50 lakh is ₹1,25,00,000, not Rs. 1 crore 35 lakhs'
    ],
    [
      'Revenue rose from ₹800 Cr to ₹1,000 Cr, an increase of 20%.',
      'From ₹800 Cr to ₹1,000 Cr is a rise of 25%, not 20%'
    ]
  ]);
  quiet([
    ['The rent is Rs. 25,000/- per month. For 11 months that is Rs. 2,75,000/-.', 'eleven times 25,000'],
    ['He paid Rs. 75 lakh and Rs. 50 lakh, Rs. 1 crore 25 lakhs in total.', '125 lakh'],
    ['The deposit is Rs. 2 lakhs and the advance is Rs. 50,000. Together that is Rs. 2.5 lakhs.', '2,50,000'],
    ['the difference between the Rs. 37 March 11 exercise price and the Rs. 47 price', 'a price, not a day in March']
  ]);
});

test('"30 (sixty) days": the digits stand first', () => {
  each([
    ['The notice period is 30 (sixty) days.', 'The digits say 30, the words say sixty'],
    ['The interest rate is 5% (six percent) per year.', 'The digits say 5%, the words say six percent'],
    [
      'The rate is 4.25% (four hundred twenty basis points).',
      'The digits say 4.25%, the words say four hundred twenty basis points'
    ],
    ['A fine of $5,000 (fifty dollars) is due.', 'The digits say $5,000, the words say fifty'],
    [
      'A sum of Rs. 5,00,000/- (Rupees Fifty Lakhs Only) is payable.',
      'The digits say Rs. 5,00,000, the words say fifty lakhs'
    ],
    ['Rupees Five Lakh Only (₹50,00,000) is payable.', 'The words say five lakh, the digits say ₹50,00,000'],
    ['Payment is due on the 21st (thirty-first) day.', 'The digits say 21st, the words say thirty-first'],
    ['He pays 5,000 euros (five hundred euros).', 'The digits say 5,000, the words say five hundred'],
    ['The price is ¥5,000 (four thousand yen).', 'The digits say ¥5,000, the words say four thousand'],
    ['Each copy costs $0.50 (sixty cents).', 'The digits say $0.50, the words say sixty cents'],
    ['Each copy costs $1.50 (one cent).', 'The digits say $1.50, the words say one cent']
  ]);
  quiet([
    ['The notice period is 30 (thirty) days.', 'the same number'],
    ['Each copy costs $0.50 (fifty cents).', 'the same amount'],
    ['A fee of HK$5,000 (five thousand Hong Kong dollars) is due.', 'the same amount'],
    ['A sum of Rs. 5,00,000/- (Rupees Five Lakhs Only) is payable.', 'the same amount'],
    ['Rupees Five Lakh Only (₹5,00,000/-) is payable.', 'the same amount'],
    ['The rate is 4.25% (four hundred twenty-five basis points).', 'the same rate'],
    ['He owns 25% (one quarter) of the shares.', 'the same share'],
    ['The price is $1.23 million (one million two hundred thirty-four thousand dollars).', 'a rounded amount'],
    ['The fee is EUR 5.000 (in words: five thousand euro).', 'the points of thousands'],
    ['He pays EUR 258,492.30 (two hundred fifty-eight thousand four hundred ninety-two euros).', 'cents left out']
  ]);
});

test('a bracket behind a figure may say something else', () => {
  quiet([
    ['The term runs from January 1, 2026 through December 31, 2030 (five years).', 'the length of the term'],
    ['The survival period is 36 months (three years).', 'the same in years'],
    ['Payment within 28 calendar days (twenty business days).', 'two kinds of days'],
    ['Revenue recognized through exit is $21,600,000 (ten quarters).', 'a period'],
    ['An 18-month (six-quarter) grace period applies.', 'a period'],
    ['Item 4 (five thousand dollars) is still open.', 'the number of an item'],
    ['Article 6 (one) applies.', 'the number of an article'],
    ['The hearing is at 5:00 (five).', 'a time of day'],
    ['Fines of $5,000 (two) were paid.', 'a count'],
    ['Neon tubing shall be fifteen (15mm) millimeters.', 'a size'],
    ['The deal grew from a smaller one ($67.5M) to a larger one ($145.0M).', '"one" is a deal here']
  ]);
});

test('a tax is added, a discount is taken off', () => {
  each([
    [
      'VAT at 20% on $250,000 is $50,000, for a total of $295,000.',
      '$250,000 + $50,000 is $300,000, not $295,000'
    ],
    [
      'GST at 18% on ₹2,50,000 is ₹45,000, so the total is ₹2,75,000.',
      '₹2,50,000 + ₹45,000 is ₹2,95,000, not ₹2,75,000'
    ],
    ['A 10% discount on $500 is $50, so you pay $460.', '$500 - $50 is $450, not $460'],
    [
      'VAT at 20% on $1,000 is $200, for a total of $1,300 after 30 days.',
      '$1,000 + $200 is $1,200, not $1,300'
    ],
    [
      'VAT at 20% on $1,000 is $200, for a total of $1,300 after one year.',
      '$1,000 + $200 is $1,200, not $1,300'
    ],
    [
      'Interest at 5% on $10,000 is $500 per year. Over 3 years the total is $1,800.',
      '3 × $500 is $1,500, not $1,800'
    ]
  ]);
  quiet([
    ['The tax of 30% on $1,000 is $300, so you keep $720.', 'a tax on an income, and nobody knows what else came off'],
    ['The deposit is 50% of $1,000, which is $500. The total is $1,000.', 'the deposit is a part of it']
  ]);
});

test('a fee of 2% is 2%, and a share of 3% may be rounded', () => {
  each(
    [
      [
        'The sale price is $15,000,000. A brokerage of 2% comes to $350,000.',
        '2% of $15,000,000 is $300,000, not $350,000'
      ]
    ]
  );
  quiet([['3% of our 1,150 customers, which is 40 people, left.', '40 of 1,150 are 3.48%']]);
});

test('a rent for a month and the same rent for a year', () => {
  each([
    ['The rent is $45,000 per month. The yearly rent is $560,000.', '$45,000 × 12 is $540,000, not $560,000'],
    ['The annual salary is $120,000. The monthly salary is $12,000.', '$120,000 / 12 is $10,000, not $12,000'],
    ['The annual salaries are $120,000. The monthly salaries are $12,000.', '$120,000 / 12 is $10,000, not $12,000'],
    [
      'The rent is $2,000 per month. The special committee met. The yearly rent is $26,000.',
      '$2,000 × 12 is $24,000, not $26,000'
    ]
  ]);
  quiet([
    ['The base salary is $10,000 per month. The yearly salary is $130,000.', 'the year may bring a bonus'],
    [
      'The rent is $45,000 per month. The first two months are free. The yearly rent is $450,000.',
      'ten months are paid'
    ],
    ['The fee is $20 per month. The yearly fee is $200.', 'a year at once is cheaper'],
    ['The rent is $2,000 per month. The promotional yearly rent is $20,000.', 'a special price']
  ]);
});

test('a currency with a cell of its own belongs to the amount beside it', async () => {
  for (const [sign, shown] of [
    ['Rs.', '₹'],
    ['NZ$', 'NZ$'],
    ['₹', '₹'],
    ['US$', '$'],
    ['CHF', 'CHF ']
  ]) {
    const row = (name, n) => `<tr><td>${name}</td><td>${sign}</td><td>${n}</td></tr>`;
    const page = `<table>${row('Rent', '25,000')}${row('Power', '3,500')}${row('Water', '1,500')}${row('Total', '32,000')}</table>`;
    const [d, ...more] = examine([await readFile('bill.html', new TextEncoder().encode(page))]).doubts;
    assert.deepEqual(more, [], sign);
    assert.ok(d.title.startsWith(`The lines add up to ${shown}30,000, but "Total" says ${sign}`), d.title);
    assert.ok(d.title.endsWith('32,000'), d.title);
  }
});
