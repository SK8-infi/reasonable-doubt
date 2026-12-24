// Bills and lists as people type them: a name and an amount on every line, a tax with its rate, a total at the end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examine } from '../src/examine.js';
import { read, fromText, verify } from '../src/index.js';
import { quantities } from '../src/quantity.js';
import { entry } from '../src/entry.js';
import { titles, quiet } from './sentences.js';

/** The wrong text raises exactly this doubt, and the right one none. */
const pairs = (cases) => {
  for (const [wrong, right, title] of cases) {
    assert.deepEqual(titles(wrong), [title], wrong);
    assert.deepEqual(titles(right), [], right);
  }
};

test('a typed list of amounts is added up', () => {
  const list = (total, line = (name, n) => `${name}: ${n}`) =>
    [
      ['Rent', '$2,000'],
      ['Power', '$300'],
      ['Water', '$150'],
      ['Total', total]
    ].map((x) => line(...x)).join('\n');
  const title = 'The lines add up to $2,450, but "Total" says $2,540';
  for (const line of [
    undefined,
    (name, n) => `- ${name}: ${n}`,
    (name, n) => `* **${name}** - ${n}`,
    (name, n) => `${name} ....... ${n}`,
    (name, n) => `${name}\t${n}`,
    (name, n) => `${name} = ${n}`,
    (name, n) => `**${name}:** ${n}`,
    (name, n) => `${name}: ${n}\n`
  ]) {
    assert.deepEqual(titles(list('$2,540', line)), [title], line?.('Rent', '$2,000'));
    assert.deepEqual(titles(list('$2,450', line)), []);
  }
  pairs([
    [
      '2022: $1.2 million\n2023: $1.4 million\n2024: $1.6 million\nTotal: $4.4 million',
      '2022: $1.2 million\n2023: $1.4 million\n2024: $1.6 million\nTotal: $4.2 million',
      '$1.2 million + $1.4 million + $1.6 million is $4,200,000, not $4.4 million'
    ],
    [
      'Rent: $2,000\nPower: $300\nTotal: $2,300\nFood: $400\nFun: $100\nTotal: $500\nGrand total: $2,900',
      'Rent: $2,000\nPower: $300\nTotal: $2,300\nFood: $400\nFun: $100\nTotal: $500\nGrand total: $2,800',
      'The lines add up to $2,800, but "Grand total" says $2,900'
    ]
  ]);
});

test('a tax, a tip or a discount is worked out on the amount above it, and the total with it', () => {
  pairs([
    [
      'Fee: ₹85,000\nGST (18%): ₹13,500\nTotal: ₹98,500',
      'Fee: ₹85,000\nGST (18%): ₹15,300\nTotal: ₹1,00,300',
      '18% of ₹85,000 is ₹15,300, not ₹13,500'
    ],
    [
      'Fee: ₹1,00,000\nTDS (10%): ₹10,000\nPayable: ₹95,000',
      'Fee: ₹1,00,000\nTDS @10%: ₹10,000\nNet payable: ₹90,000',
      '₹1,00,000 - ₹10,000 is ₹90,000, not ₹95,000'
    ],
    [
      'Subtotal: $9,000\nDiscount (10%): -$1,900\nTotal: $7,100',
      'Subtotal: $9,000\nDiscount (10%): -$900\nTotal: $8,100',
      '10% of $9,000 is $900, not $1,900'
    ],
    [
      'Dinner: $80\nTip (20%): $18\nTotal: $98',
      'Dinner: $80\nTip (20%): $16\nTotal: $96',
      '20% of $80 is $16, not $18'
    ],
    ['Fee: $4,000\nVAT (20%): $900', 'Fee: $4,000\nVAT (20%): $800', '20% of $4,000 is $800, not $900'],
    // one line, and a few sentences
    [
      'Subtotal $80, tip 20% $18, total $98',
      'Subtotal $80, tip 20% $16, total $96',
      '20% of $80 is $16, not $18'
    ],
    [
      'The net price is $4,000. VAT at 20% is $900. The total is $4,900.',
      'The net price is $4,000. VAT at 20% is $800. The total is $4,800.',
      '20% of $4,000 is $800, not $900'
    ],
    [
      'The net price is $4,000. VAT at 20% is $800. The total is $4,900.',
      'The net price is $4,000. VAT at 20% is $800. The total is $4,800.',
      '$4,000 + $800 is $4,800, not $4,900'
    ],
    [
      'The price is ₹50,000 plus 18% GST of ₹8,000.',
      'The price is ₹50,000 plus 18% GST of ₹9,000.',
      '18% of ₹50,000 is ₹9,000, not ₹8,000'
    ],
    [
      'The price is ₹50,000 plus GST at 18%, ₹8,000.',
      'The price is ₹50,000 plus GST at 18%, ₹9,000.',
      '18% of ₹50,000 is ₹9,000, not ₹8,000'
    ],
    [
      'The price is ₹50,000 plus 18% GST (₹8,000).',
      'The price is ₹50,000 plus 18% GST (₹59,000).',
      '18% of ₹50,000 is ₹9,000, not ₹8,000'
    ],
    [
      'The total is $1,100 including 20% VAT on $1,000.',
      'The total is $1,200 including 20% VAT on $1,000.',
      '$1,000 plus 20% is $1,200, not $1,100'
    ],
    [
      'A 10% discount on $9,000 is $1,900.',
      'A 10% discount on $9,000 is $900.',
      '10% of $9,000 is $900, not $1,900'
    ],
    [
      'The list price is $9,000. After a 10% discount the price is $8,000.',
      'The list price is $9,000. After a 10% discount the price is $8,100.',
      '$9,000 less 10% is $8,100, not $8,000'
    ]
  ]);
});

test('a tax in a table is checked against the total that confirms its base', async () => {
  const bill = async (tax, total, more = '') => {
    const row = (...cells) => `<tr>${cells.map((x) => `<td>${x}</td>`).join('')}</tr>`;
    const page = `<table>${row('Item', 'Amount')}${row('Consulting', '$8,000')}${row('Travel', '$1,000')}${row('Subtotal', '$9,000')}${row(`Sales tax 8%${more}`, tax)}${row('Total', total)}</table>`;
    return examine([await read('bill.html', new TextEncoder().encode(page))]).doubts.map((d) => d.title);
  };
  assert.deepEqual(await bill('$900', '$9,900'), ['8% of $9,000 is $720, not $900']);
  assert.deepEqual(await bill('$720', '$9,720'), []);
  // the travel is not taxed
  assert.deepEqual(await bill('$640', '$9,640'), []);
  assert.deepEqual(await bill('$700', '$9,700', ' (estimated)'), []);
});

test('twelve hours at $250 are $3,000, however the line is written', () => {
  const title = '12 × $250 is $3,000, not $3,200';
  for (const line of [
    'Drafting, 12 hours @ $250/hour: $3,200',
    '12 hours at $250 = $3,200',
    'Drafting: 12 hours at $250 = $3,200',
    'Drafting (12 hours at $250): $3,200',
    '12 hrs @ $250 - $3,200',
    'Drafting 12 x $250 $3,200',
    '12 hours at $250/hour, $3,200',
    'We billed 12 hours at $250 per hour ($3,200).',
    '12 hours at $250 comes to $3,200.',
    'Quantity: 12\nUnit price: $250\nTotal: $3,200',
    'The project covers 200 sites.\n\nQuantity: 12\nUnit price: $250\nTotal: $3,200',
    'Hours: 12\nRate: $250\nAmount: $3,200',
    '| Item | Qty | Rate | Amount |\n|---|---|---|---|\n| Drafting | 12 | $250 | $3,200 |'
  ]) {
    assert.deepEqual(titles(line), [title], line);
    assert.deepEqual(titles(line.replace('3,200', '3,000')), [], line);
  }
});

test('a bill that is right, or has a reason of its own, is left alone', () => {
  quiet([
    ['Fee: ₹1,00,000\nGST (18%): ₹18,000\nTDS (10%): ₹10,000\nPayable: ₹1,08,000', 'the TDS is taken on the fee'],
    ['Fee: ₹1,00,000\nGST (18%): ₹18,000\nTDS (10%): ₹11,800\nPayable: ₹1,06,200', 'the TDS is taken on both'],
    ['Subtotal: $1,000\nDiscount (10%): $100\nTax (8%): $72\nTotal: $972', 'the tax comes after the discount'],
    ['Subtotal: $1,000\nDiscount (10%): ($100)\nTax (8%): $80\nTotal: $980', 'the tax comes before the discount'],
    ['Subtotal: $100.00\nGST (5%): $5.00\nPST (7%): $7.35\nTotal: $112.35', 'a tax on a tax'],
    [
      'Food: ₹2,000\nService charge (10%): ₹200\nCGST (2.5%): ₹55\nSGST (2.5%): ₹55\nTotal: ₹2,310',
      'the taxes count the service'
    ],
    ['Fee: $1,253\nTax (8%): $101\nTotal: $1,354', 'rounded up'],
    [
      'Cost base: ₹2,381.8M\nMarkup (10.0%): ₹241.7M (₹238.2M)\nTotal: ₹2,623.5M',
      'the right amount stands beside it, rounded'
    ],
    ['Books: $100\nFood: $50\nVAT (20%): $10\nTotal: $160', 'only the food is taxed'],
    ['Price: ₹1,180\nGST (18%): ₹180\nTotal: ₹1,180', 'the price contains the tax'],
    ['Principal: $10,000\nInterest (5%): $250\nTotal: $10,250', 'half a year'],
    ['Loan: $100,000\nOrigination fee (2%): $2,000\nCash to borrower: $98,000', 'no total'],
    ['Revenue: $500 million\nEBITDA: $120 million\nTotal debt: $300 million', 'three figures of a company'],
    ['Hours: 12\nRate: $250\nDiscount: 10%\nAmount: $2,700', 'less the discount'],
    ['Quantity: 12\nUnit price: $250\nTotal: $3,540\nGST: 18%', 'with the tax'],
    ['Quantity: 12\nUnit price: $250\nShipping: $40\nTotal: $3,040', 'with the shipping'],
    ['Rent: $2,000 per month\nParking: $100 per month\nTotal for the year: $25,200', 'twelve months'],
    ['12 hours at $250/hour, capped at $2,500', 'a cap'],
    ['12 hours at $250/hour plus $200 travel: $3,200', 'with the travel'],
    ['About 12 hours at $250: $3,200', 'nobody counted the hours'],
    ['10-12 hours at $250: $2,500 to $3,000', 'a range'],
    ['3 chairs at $120 and 2 desks at $300: $960', 'two prices'],
    ['3 chairs at $120 and 2 chairs at $300 = $960', 'two prices'],
    ['3 chairs at $120, 2 chairs at $300: $960', 'two prices, and a comma'],
    ['$15,500 is 18% of $85,000.', 'a share that somebody describes is rounded'],
    [
      "Last year's revenue was $100,000. The company cut its workforce by 20%. After the reduction, this year's revenue is $70,000.",
      'the workforce was reduced, not the revenue'
    ],
    ['Room 12 @ $250 $500', 'the number of a room'],
    ['45,000 units × 365 days × $0.32 = $5,256,000', 'a longer product'],
    ['The deposit is 50% of $1,000, which is $500. The total is $1,000.', 'the deposit is a part of it'],
    ['The price is $4,800, which includes 20% VAT of $800.', 'the price contains the tax'],
    ['Income: $5,000\nRent: $2,000\nFood: $600\nTotal expenses: $2,600\nLeft: $2,400', 'income is no expense'],
    ['Opening balance: $5,000\nDeposits: $1,000\nWithdrawals: $500\nClosing balance: $5,500', 'an account'],
    ['1. Drafting $3,000\n2. Filing $500\n3. Total $3,500', 'the numbers of the lines'],
    [
      'Services:\n1. Total cost base: $6.2 million\n- Germany: $4.3 million\n- France: $2.1 million\nTotal cost base: $6.2 million',
      'a base is no sum'
    ]
  ]);
});

test('a credit note is a bill with every sign turned', () => {
  for (const sign of ['($1)', '-$1']) {
    const turn = (s) => s.replace(/(?<=: )(\S+)$/gm, sign);
    pairs([
      [
        turn('Fee: ₹85,000\nGST (18%): ₹13,500\nTotal: ₹98,500'),
        turn('Fee: ₹85,000\nGST (18%): ₹15,300\nTotal: ₹1,00,300'),
        '18% of ₹85,000 is ₹15,300, not ₹13,500'
      ],
      [
        turn('Fee: $1,000\nTax (10%): $100\nTotal: $1,200'),
        turn('Fee: $1,000\nTax (10%): $100\nTotal: $1,100'),
        '-$1,000 - $100 is -$1,100, not -$1,200'
      ]
    ]);
  }
  const f = fromText('a.txt', 'Subtotal: $1,000\nDiscount: ($100)\nTotal: $950');
  const [d] = examine([f]).doubts;
  assert.equal(verify(d, [f]).shown, '$1,000 + ($100) = $900, not $950');
});

test('a heading between two lines of a list belongs to neither', () => {
  const list = (total) => `Rent: $100\nUtilities\nPower: $100\nWater: $100\nTotal: $${total}`;
  pairs([[list(350), list(300), '$100 + $100 + $100 is $300, not $350']]);
});

test('several bills in a row each have a total of their own', () => {
  const bill = (n, tax, total) => `Fee: $${n}\nGST (18%): $${tax}\nTotal: $${total}`;
  for (const between of ['\n', '\n\n', '\n\nNext bill\n']) {
    const all = (x) => [bill('1,000', 180, '1,180'), x, bill('3,000', 540, '3,540')].join(between);
    assert.deepEqual(titles(all(bill('2,000', 360, '2,360'))), []);
    assert.deepEqual(titles(all(bill('2,000', 380, '2,380'))), ['18% of $2,000 is $360, not $380']);
  }
  // more lines than one list may have
  const many = Array.from({ length: 300 }, (_, i) =>
    bill(1000 + 50 * i, 180 + 9 * i, 1180 + 59 * i + (i === 200 ? 90 : 0)));
  assert.equal(titles(many.join('\n')).length, 1);
});

test('a dash between a name and an amount is no minus', () => {
  assert.deepEqual(
    titles('Rent - $2,000\nPower - $450\nTotal - $2,550'),
    [
      'The lines add up to $2,450, but "Total" says $2,550'
    ]
  );
  quiet([
    ['Rent - $2,000\nPower - $450\nTotal - $2,450', 'right'],
    ['Sales: $2,000\nReturns: -$450\nTotal: $1,550', 'a minus']
  ]);
  const values = (s) => quantities(s).map((q) => q.value);
  assert.deepEqual(values('Power - $450'), [450]);
  assert.deepEqual(values('The balance is - $450'), [-450]);
});

test('a line of a list is a name and one amount, and a sentence is none', () => {
  const is = (line) => {
    const e = entry(line);
    return e && [e.name, e.amount];
  };
  assert.deepEqual(is('- **Rent:** $2,000'), ['Rent', '$2,000']);
  assert.deepEqual(is('3) Filing fee ..... $350.00'), ['Filing fee', '$350.00']);
  assert.deepEqual(is('Rent (May) - ₹25,000/-'), ['Rent (May)', '₹25,000/-']);
  assert.deepEqual(is('Q3 2024: $2.4 million'), ['Q3 2024', '$2.4 million']);
  assert.equal(entry('Travel: $300 (two trips)').note, ' (two trips)');
  for (const line of [
    'The rent is $2,000',
    'We paid $2,000',
    'A fee of $2,000',
    'The tenant shall pay a monthly rent of $2,000',
    'Rent: $2,000 per month',
    'Section 5.2',
    '$2,000',
    `Rent${' '.repeat(200)}$2,000`
  ])
    assert.equal(is(line), null, line);
});
