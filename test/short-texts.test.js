// A text of a few sentences, such as somebody types to try the tool out. The units of its figures say what belongs
// together. Most of the harmless sentences are taken from real papers, where an earlier version doubted them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examine } from '../src/examine.js';
import { fromText } from '../src/index.js';
import { measured } from '../src/units.js';
import { each, quiet, mended } from './sentences.js';

test('a rate, a number and a price', () =>
  each([
    ['The fee is $300 per hour. For 10 hours that is $3,500.', '10 × $300 is $3,000, not $3,500'],
    ['She works 8 hours a day, 5 days a week, so she works 45 hours a week.', '5 × 8 is 40, not 45'],
    ['The filing fee is $350. I am filing 4 documents, so the total cost is $1,050.', '4 × $350 is $1,400, not $1,050'],
    [
      'The invoice lists 3 chairs at $120 each and 2 desks at $300 each, for a total of $1,060.',
      '3 × $120 + 2 × $300 is $960, not $1,060'
    ],
    [
      'I billed 6 hours at $200 per hour and 3 hours at $100 per hour. Total: $1,900.',
      '6 × $200 + 3 × $100 is $1,500, not $1,900'
    ],
    ['We ordered 3 pizzas with 8 slices each, 20 slices total.', '3 × 8 is 24, not 20'],
    ['The bill was $450 for 6 people, so each owes $80.', '$450 / 6 is $75, not $80'],
    ['I typed 45 pages for the brief. At 15 pages per hour that took me 4 hours.', '45 / 15 is 3, not 4'],
    [
      'Our burn is $60,000 per month and we have $720,000 in the bank, so we have 10 months of runway.',
      '$720,000 / $60,000 is 12, not 10'
    ]
  ]));
test('sums, and what is left', () =>
  each([
    ['I saved $100 in January and $200 in February, total savings $400.', '$100 + $200 is $300, not $400'],
    ['She has 5 brothers and 3 sisters, so she has 9 siblings.', '5 + 3 is 8, not 9'],
    ['I read 20 pages on Saturday and 30 pages on Sunday, so I read 60 pages.', '20 + 30 is 50, not 60'],
    [
      'She filed 12 motions last month and 9 this month. That makes 22 motions over two months.',
      '12 + 9 is 21, not 22'
    ],
    [
      'The invoice is for $1,250.00. I already paid $800.00. The remaining balance is $500.00.',
      '$1,250.00 - $800.00 is $450, not $500.00'
    ],
    ['I get 20 vacation days per year and I have taken 15, so I have 8 days left.', '20 - 15 is 5, not 8'],
    ['We have 100 dollars and spend 30, so we have 80 left.', '100 - 30 is 70, not 80'],
    [
      'The board has seven members: three from Investor A, two from Investor B and one independent.',
      '3 + 2 + 1 is 6, not seven'
    ],
    ['I have 6 invoices: 4 from clients and 3 from vendors.', '4 + 3 is 7, not 6']
  ]));
test('shares of one whole', () =>
  each([
    [
      'The buyer pays 20% upfront, 30% on delivery and 60% on completion.',
      '20% + 30% + 60% is 110%, more than the whole'
    ],
    [
      'Founders keep 60%, investors get 30% and the option pool is 15%.',
      '60% + 30% + 15% is 105%, more than the whole'
    ],
    ['My share of the utilities is one third. The bill was $210, so I owe $80.', 'one third of $210 is $70, not $80'],
    ['He is entitled to one half (1/3) of the estate.', 'The words say one half, the digits say 1/3']
  ]));
test('one length of time in two ways', () =>
  each([
    ['The lease term is 24 months, i.e. 3 years.', '24 / 12 is 2, not 3'],
    ['The salary is $60,000 per year, or $6,000 per month.', '$60,000 / 12 is $5,000, not $6,000'],
    ['The meeting starts at 9 am and ends at 10 am, so it lasts two hours.', 'From 9 am to 10 am is 1 hour, not 2'],
    ['The film starts at 6 pm and is 90 minutes long, so it ends at 7 pm.', 'From 6 pm to 7 pm is 60 minutes, not 90'],
    [
      'My holiday starts on Monday and ends on Friday, so I am away for 7 days.',
      '7 days after Monday is a Monday, not a Friday'
    ],
    [
      'The lease term is 5 years. It starts on January 1, 2025 and ends on December 31, 2030.',
      '5 years after 1 January 2025 is 1 January 2030, not 31 December 2030'
    ],
    [
      'Notice must be given at least 60 days before the end of the term on December 31, 2026, which means by November 15, 2026.',
      '60 days before 31 December 2026 is 1 November 2026, not 15 November 2026'
    ],
    ['He was born in 1990 and is 40 years old in 2025.', '2025 - 1990 is 35, not 40'],
    ['The company was founded in 2010 and celebrates its 20th anniversary in 2025.', '2025 - 2010 is 15, not 20'],
    ['On October 3, 2023, a Friday, I was called into the office.', 'October 3, 2023 was not a Friday'],
    [
      'Payment is due in 30 days. Payment is due in 60 days.',
      'One sentence says 30 days, the same sentence says 60 days'
    ]
  ]));
test('figures that only look as if they had to fit', () =>
  quiet([
    [
      'The board will move to 12 months of base salary ($385,000) within the overall $600,000 ceiling.',
      'a ceiling is no result'
    ],
    [
      'Of the 142 total contracts, the buyer has flagged 12 for review. Please send an update on those 12.',
      'a few of many'
    ],
    ['Verdantis moved from 0.4× to 0.5×, and its cap is 1.0× of the total payments.', 'the steps of a negotiation'],
    [
      'The case involved a total of 13 counts — the highest count among the five cases and the only one with three statutes.',
      'other counts'
    ],
    [
      'Tax Year 2019: $2,600,000 Tax Year 2020: $2,950,000 Tax Year 2021: $3,200,000 Total: $8,750,000',
      'the total stands behind its name'
    ],
    ['Total Purchase Price: $121,125,000 + $14,250,000 + $7,125,000 = $142,500,000.', 'the total stands last'],
    [
      'The company operates two stations (one in Jefferson and one in Belmont) and one yard in Wheeling.',
      'the bracket is closed'
    ],
    [
      'Depreciation totaled $87.2 million, capital expenditures totaled $78.3 million and revenue totaled $187.3 million.',
      'three totals side by side'
    ],
    [
      'The annual retainer is, for the chair of the audit committee — $3,000, for the chair of the pay committee — $2,000, and for the chair of the ethics committee — $2,000.',
      'the first fee is one of the list'
    ],
    [
      'Total lease obligations were $48.3 million, of which $8.7 million is current. Lease assets totaled $44.6 million.',
      'a part of the first, and another total'
    ],
    [
      'The shares: 22 million authorized shares, consisting of 12 million common and 10 million preferred, of which 5 million are Series A.',
      'a part of a part'
    ],
    ['There are 16,000 shares, consisting of 14,200 shares and 820 options.', 'shares and options'],
    ['Total emissions of Scope 1 and Scope 2 were 379,820 tons.', 'the numbers of scopes'],
    [
      'All inverters, with an aggregate output of 2,150 MW, comply with IEEE 1547 and UL 1741.',
      'the numbers of standards'
    ],
    ['Turbine 4 is missing, Turbine 3 stands still, so we have 8 idle workers.', 'the numbers of turbines'],
    ['The positions on Sections 4.02, 7.05, 9.03, and 12.01 remain as they were.', 'the numbers of sections'],
    ['The offer of $436,045 in total is above the range of $205,000-$350,000.', 'a range'],
    [
      'The company is worth $114,000,000 before and $150,000,000 after the round, with shares outstanding of 12,500,000.',
      'shares are no dollars'
    ],
    [
      'There are 15 families in waveguides and 12 in photonics, with the remaining 4 families in modulation.',
      'nobody says how many there are in all'
    ],
    [
      'The draft allocates 50% of the losses to the buyer, versus a playbook that wants 100% borne by the seller.',
      'two positions'
    ],
    ['The company holds 67% in Oregon, 71% in Washington and 58% in Idaho.', 'shares of three markets'],
    ['The proposal received 91% of votes cast in 2021 and 89% of votes cast in 2022.', 'two votes'],
    [
      'The Supply Agreement, dated January 15, 2023, has a five-year term expiring December 31, 2027.',
      'a contract need not begin on its date'
    ],
    [
      'The license is effective March 1, 2021 through February 28, 2026, with automatic renewal for 2-year periods.',
      'the length of a renewal'
    ],
    [
      'The hearing starts on April 8, 2024, six days from the date of this ruling, and continues through April 11, 2024.',
      'counted from another day'
    ],
    [
      'The payments run for 60 months from April 1, 2024 until March 1, 2029.',
      'the last of 60 payments falls due a month before the end'
    ],
    ['The plan costs $20 per month or $200 per year.', 'a year for the price of ten months'],
    ['We have 5 cooks and 3 waiters, so we have 2 cooks for every table.', 'a rate of its own'],
    ['The rent is $1,000 and the deposit is $2,000, which is $500 more than last year.', 'more than something else'],
    ['I bought a pen for $2. I bought a pen for $3.', 'two pens'],
    ['My trip is from Monday to Friday, so it lasts five days.', 'both ends count'],
    ['The interview started at 10:00 AM and ended at 12:15 PM. It lasted 2 hours and 15 minutes.', 'hours and minutes'],
    ['I work from 9 AM to 5 PM with a break, so I work 7 hours a day.', 'a break'],
    ['The flight leaves at 2 PM and lands at 4 PM, so it takes 5 hours.', 'two time zones'],
    ['He was born in 1990 and is 34 years old in 2025.', 'before his birthday'],
    ['The parties shall each bear one-half (50/50) of the filing fee.', 'a split, no fraction'],
    [
      'Current liabilities amount to $15,280,000, comprising primarily $7,280,000 in payables and $4,630,000 in accruals.',
      'only the largest parts'
    ],
    [
      'Revenue grew from $22.1 million in 2021 to $73.4 million in 2023. The total across these years is $140 million.',
      'the year between is not named'
    ],
    ['A $100 product costs $80 after a discount of 20%.', 'right']
  ]));
test('a figure is read with what it counts, and for what', () => {
  const read = (t) => measured(t).map(({ kind, value, nouns, per }) => [kind, value, nouns.at(-1), per]);
  assert.deepEqual(read('The fee is $300 per hour. For 10 hours that is $3,500.'), [
    ['money', 300, undefined, 'hour'],
    ['number', 10, 'hour', undefined],
    ['money', 3500, undefined, undefined]
  ]);
  assert.deepEqual(read('We ordered 3 pizzas with 8 slices each.'), [
    ['number', 3, 'pizza', undefined],
    ['number', 8, 'slice', 'pizza']
  ]);
  assert.deepEqual(read('The crew at Turbine 4 and Section 12 went home.'), []);
});
test('one figure too many, and nothing is said', () => {
  const doubts = (t) => examine([fromText('memo.md', t)]).doubts.length;
  assert.equal(doubts('The fee is $300 per hour. For 10 hours that is $3,500.'), 1);
  assert.equal(doubts('The fee is $300 per hour, and travel is $500. For 10 hours that is $3,500.'), 0);
});
test('what fits is counted as checked', () => {
  const { doubts, checked } = examine([fromText('memo.md', 'The fee is $300 per hour. For 10 hours that is $3,000.')]);
  assert.equal(doubts.length, 0);
  assert.equal(checked.sums, 1);
});
test('each of these sentences passes once its wrong figure is put right', () =>
  assert.ok(mended.count > 20, `${mended.count}`));
