import { test } from 'node:test';
import assert from 'node:assert/strict';
import { equations } from '../src/equation.js';
import { examine } from '../src/examine.js';
import { fromText } from '../src/index.js';
import { verify } from '../src/kernel.js';

const wrong = (t) => equations(t).filter((e) => !e.ok).map((e) => e.shown);
const doubts = (t) => examine([fromText('memo.md', t)]).doubts.filter((d) => ['equation', 'formula'].includes(d.rule));

test('working that a text writes out is worked out again', () => {
  for (const [text, shown] of [
    ['The total is $2,560,000 ($1,360,000 + $940,000).', '$1,360,000 + $940,000 = $2,300,000, not $2,560,000'],
    ['5,500 square feet x $28.56 = $147,962 per year.', '5,500 × $28.56 = $157,080, not $147,962'],
    ['twelve (12) months x $4,000 = $44,000', '12 × $4,000 = $48,000, not $44,000'],
    ['24 months x $5,000 for a total of $110,000', '24 × $5,000 = $120,000, not $110,000'],
    ['One resale is expected at $245,000 × 1.5% resale fee = $36,750.', '$245,000 × 1.5% = $3,675, not $36,750'],
    ['The shortfall is ($5,000 - $2,000) × 35% = $1,150', '($5,000 - $2,000) × 35% = $1,050, not $1,150'],
    [
      'back pay at $1,497,600.00 ($12.50 premium $\\times 8 \\times 52 \\times 3 \\times 24$), and',
      '$12.50 × 8 × 52 × 3 × 24 = $374,400, not $1,497,600.00'
    ],
    [
      'Legal costs: $40,314.00 ($22,375.00 conveyance tax + $3,850.00 title policy + $1,250.00 title exam + $250.00 search + $339.00 recording + $12,500.00 legal fees)',
      '$22,375.00 + $3,850.00 + $1,250.00 + $250.00 + $339.00 + $12,500.00 = $40,564, not $40,314.00'
    ],
    ['The yearly saving is $112,500 ($125M × 0.15%).', '$125M × 0.15% = $187,500, not $112,500'],
    [
      '24 Team Leads × 8 overtime hours/week × $12.50 overtime premium × 52 weeks × 3 years = $1,497,600 in overtime back pay',
      '24 × 8 × $12.50 × 52 × 3 = $374,400, not $1,497,600'
    ],
    ['200 hours + 150 hours = 360 billable hours', '200 + 150 = 350, not 360'],
    [
      '$1.2 million plus $0.5 million equals $1.95 million',
      '$1.2 million + $0.5 million = $1,700,000, not $1.95 million'
    ]
  ])
    assert.deepEqual(wrong(text), [shown], text);
});

test('working that is right, rounded or in other units is left alone', () => {
  for (const text of [
    '5,500 sq. ft. × $28.56 per square foot = $157,080',
    '50% of $100 + $20 = $70',
    'LTV = $100 / $200 = 50%',
    '($100 + $50) × 2 = $300',
    '$80 ($100 less $20)',
    '$2.5 million x 4.5x = $11.25 million',
    '$1,200 + $300 = $1,500 + $200 = $1,700',
    '8.33% × $1,200,000 = $100,000',
    '$416,667 × 2 = $833,333',
    '19,824 ÷ 485,000 = 4.088%',
    '2,614 ÷ 5,776 = 45.2%',
    '$500 per day × 3 weeks = $10,500',
    '5,500 square feet × $28.56 = $13,090 per month',
    '$25 per hour × 40 hours = $52,000 per year for 52 weeks',
    '$90,000 × 2 years = $15,000 a month',
    '$100 + $50 × 2 = $300',
    'an average bonus of $83,500 ($87,500 + $72,000 + $91,000 over the last three years)',
    'Load factor: 15.07% (28,400 RSF ÷ 24,680 USF)',
    'average monthly hours are 1,704 (30,667 ÷ 18)',
    '$28.1 + $6.5 = $34.6M',
    '25.99 + 15.30 + 16.76 + 11.50 + 7.00 + 4.94 + 18.50 = 99.99%',
    '66⅔% × $185,000,000 = $123,333,333'
  ])
    assert.deepEqual(wrong(text), [], text);
});

test('what only looks like arithmetic', () => {
  for (const [text, why] of [
    ['a fee of $50,000 ($10,000 plus expenses of up to $5,000)', 'a limit, not a working'],
    ['a balance of $71,250,000 ($75,000,000 original less two $1,875,000 quarterly payments)', 'a number in words'],
    ['130 employees (85 hourly / 45 salaried)', 'a slash that separates'],
    ['an increase of 100 bps per tier (5.5% / 7.0% / 8.5%)', 'a list'],
    ['a floor of 3% ($18,600,000 / $18.6M)', 'one amount written twice'],
    ['Building A is 485,000 sq. ft., about 970 ft × 500 ft (296 m × 152 m), and 40 ft high.', 'dimensions'],
    ['a 4 × 1 combined-cycle configuration totaling 1,360 MW', 'a kind of power plant'],
    ['a 48-month sunset (May 2025 + 48 months = May 2029)', 'dates'],
    ['Fri 5 PM – Sun 5 PM plus Wed overnight = 4 overnights', 'hours of the day'],
    ['the period 2019 - 2020 = 1 year', 'years'],
    ['Combined Scope 1 + Scope 2 emissions = 379,820 mt', 'names with numbers'],
    ['Tranche 1 ($30.00 – $8.00) has a value of $22.00', 'a number that is part of a name'],
    ['5% of first-year spend = $28,800,000 × 5% = $1,440,000', 'the first figure belongs to a sentence'],
    ['Basin A (5.1 Ac) + Basin B (3.5 Ac) = 2.8 MG capacity', 'different units'],
    [
      '2 vacation weeks (14 nights) + about 4.5 weekends (9 nights) + about 5.5 overnights = 28.5 nights',
      'part of the working could not be read'
    ],
    [
      'Combining the base estimate ($8,700,000) + 25% contingency ($2,175,000) + the midpoint ($1,750,000) = $12,625,000.',
      'a rate and its amount'
    ],
    [
      'the base is $1.87 billion 23 multiplied by 11%, which equals approximately $205.7 24 million',
      'line numbers of a transcript'
    ],
    ['Meeting 4 (Cambridge, $3,200 fee + $1,520 travel), totaling $12,800 in fees', 'a total of a longer list'],
    ['$\\frac{6,420}{1 - 0.30} = 9,171$ objections', 'a fraction set in type'],
    [
      'If revenue is $7,000,000, the payment = ($8,500,000 − $7,000,000) × 35% = $525,000',
      'the example stands before the working'
    ]
  ])
    assert.deepEqual(wrong(text), [], `${why}: ${text}`);
});

test('the kernel reads the passage again and accepts nothing else', () => {
  const file = fromText(
    'memo.md',
    'The total is $2,560,000 ($1,360,000 + $940,000). The other total is $30 ($10 + $20).'
  );
  const [d] = examine([file]).doubts;
  assert.equal(d.grade, 'proved');
  assert.deepEqual(verify(d, [file]).ok, true);
  assert.equal(
    verify({ ...d, proof: { working: '$1,360,000 + $940,000 = $2,400,000, not $2,560,000' } }, [file]).ok,
    false,
    'another working'
  );
  assert.equal(
    verify(
      {
        ...d,
        proof: { working: '$10 + $20 = $30, not $30' },
        exhibits: [{ ...d.exhibits[0], quote: 'The other total is $30 ($10 + $20).' }]
      },
      [file]
    ).ok,
    false,
    'a working that is right'
  );
  assert.equal(
    verify(d, [fromText('memo.md', 'The total is $2,300,000 ($1,360,000 + $940,000).')]).ok,
    false,
    'another text'
  );
});

test('rent, payments and prices that a sentence states in two ways', () => {
  const one = (t) => doubts(t).map((d) => `${d.grade}: ${d.title}`);
  assert.deepEqual(
    one('Base rent is $120,000 per year, payable in equal monthly installments of $10,500.'),
    ['if: 12 × $10,500 is $126,000, not $120,000']
  );
  assert.deepEqual(
    one('The Buyer purchases 1,000,000 shares at $2.00 per share for an aggregate purchase price of $2,500,000.'),
    ['if: 1,000,000 × $2.00 is $2,000,000, not $2,500,000']
  );
  assert.deepEqual(
    one('The fee is 10% of $2,000,000, or $250,000.'),
    ['if: 10% of $2,000,000 is $200,000, not $250,000']
  );
  assert.deepEqual(
    one('The loan is repaid in twenty-four (24) equal monthly installments of $5,000 each, for a total of $100,000.'),
    ['if: 24 × $5,000 is $120,000, not $100,000']
  );
  for (const fine of [
    'Base rent is $120,000 per year, payable in equal monthly installments of $10,000.',
    'The fee is the greater of 10% of $2,000,000 or $250,000.',
    'The loan of $100,000 is repaid in 24 equal monthly installments of $5,000, plus interest.',
    'Executive receives an annual salary of $300,000 and a car allowance of $1,000 per month.',
    'Rent is $36,517.14 per month / $438,205.68 annually in Year 6; $37,612.65 per month / $451,351.80 annually in Year 7.',
    'The tenant moves from $3,500.00 per month ($42,000.00 per year) to $3,700.00 per month ($44,400.00 per year).',
    'A rent of $3,850.00 per month at 3.50% compounded gives an annual rent of $53,015.00 in Year 5.'
  ])
    assert.deepEqual(one(fine), [], fine);
});
