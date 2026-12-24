// Contradictions in the words people use: every sentence below was typed the way somebody would try the tool out, or
// was written by an AI in a real piece of legal work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examine } from '../src/examine.js';
import { doubt, fromText } from '../src/index.js';
import { verify } from '../src/kernel.js';
import { titles, each, quiet, mended } from './sentences.js';

test('days that have only a weekday, or no year', () =>
  each([
    ['Friday is three business days before Monday.', '3 business days before Monday is a Wednesday, not a Friday'],
    ['Monday is three business days after Friday.', '3 business days after Friday is a Wednesday, not a Monday'],
    ['Friday is at least three business days before Monday.', 'Friday is less than 3 business days before Monday'],
    [
      'Send the memo by Friday. That is three business days before the meeting on Monday.',
      '3 business days before Monday is a Wednesday, not a Friday'
    ],
    [
      'Friday, July 11 is three business days before Monday, July 14.',
      '3 business days before 14 July is 9 July, not 11 July'
    ],
    ['30 days before March 31 is March 15.', '30 days before 31 March is 1 March, not 15 March']
  ]));

test('a day that stands before the period it is counted from', () =>
  each([
    [
      'The contract was signed on March 5, 2026. Two weeks later, on March 26, 2026, it took effect.',
      '2 weeks after 5 March 2026 is 19 March 2026, not 26 March 2026'
    ],
    [
      'The hearing is on June 1, 2026. The brief must be filed 14 days before that date, on May 25, 2026.',
      '14 days before 1 June 2026 is 18 May 2026, not 25 May 2026'
    ],
    [
      'The contract dated January 1, 2026 ends after 90 days, that is on May 1, 2026.',
      '90 days after 1 January 2026 is 1 April 2026, not 1 May 2026'
    ],
    [
      'The first anniversary of June 1, 2025 is June 1, 2027.',
      '1 year after 1 June 2025 is 1 June 2026, not 1 June 2027'
    ]
  ]));

test('a day that the paper gives a name', () => {
  each([
    [
      'The closing is on March 31, 2026. Notice must be given 30 days before the closing, i.e. by March 15, 2026.',
      '30 days before the closing (31 March 2026) is 1 March 2026, not 15 March 2026'
    ],
    [
      'The meeting is on Monday. The memo must be sent three business days before the meeting, so by Friday.',
      '3 business days before Monday is a Wednesday, not a Friday'
    ],
    [
      'This Agreement is dated as of March 15, 2022 (the "Effective Date").\n\nIt ends two years after the Effective Date, on March 15, 2025.',
      '2 years after the Effective Date (15 March 2022) is 15 March 2024, not 15 March 2025'
    ],
    [
      'Petition Date: March 14, 2025\n\nThe facility matures 150 days after the Petition Date (August 14, 2025).',
      '150 days after the Petition Date (14 March 2025) is 11 August 2025, not 14 August 2025'
    ]
  ]);
  const [d] = examine(
    [
      fromText(
        'ppa.md',
        'Guaranteed COD: October 1, 2027\n\nThe Buyer may leave 180 days after the Guaranteed COD (March 31, 2028).\n\nNo damages are due if the plant runs within 180 days after the Guaranteed COD (March 31, 2028).'
      )
    ]
  ).doubts;
  assert.match(d.note, /stands in 1 more place: line 5/, 'one wrong date in two clauses is one doubt');
});

test('terms, and periods that are over before they begin', () =>
  each([
    ['From March 1, 2026 to April 30, 2026 is 90 days.', '1 March 2026 to 30 April 2026 is 61 days, not 90'],
    [
      'The lease is valid for three years, from January 1, 2026 to December 31, 2027.',
      '3 years from 1 January 2026 ends 31 December 2028, not 31 December 2027'
    ],
    [
      'The contract starts on January 1, 2026 and ends on December 31, 2025.',
      'The period ends before it begins: January 1, 2026 to December 31, 2025'
    ],
    [
      'He may sell the shares within the 90 day period commencing on February 1, 1996 and concluding on May 2, 1997.',
      '1 February 1996 to 2 May 1997 is 457 days, not 90'
    ]
  ]));

test('a whole and its parts', () =>
  each([
    [
      'The purchase price of $500,000 consists of $300,000 in cash and $150,000 in shares.',
      '$300,000 + $150,000 is $450,000, not $500,000'
    ],
    [
      'The budget is $10,000: $4,000 for travel, $3,000 for food and $2,000 for rent.',
      '$4,000 + $3,000 + $2,000 is $9,000, not $10,000'
    ],
    [
      'We spent $4,000 on travel, $3,000 on food and $2,000 on rent, for a total of $10,000.',
      '$4,000 + $3,000 + $2,000 is $9,000, not $10,000'
    ],
    [
      'The company has 1,000 shares: 400 are held by Ann, 300 by Bob and 200 by Cem.',
      '400 + 300 + 200 is 900, not 1,000'
    ],
    ['Ann owns 60% and Bob owns 50% of the company.', '60% + 50% is 110%, more than the whole'],
    ['Ann owns 60% of the company and Bob owns 50% of the company.', '60% + 50% is 110%, more than the whole']
  ]));

test('shares, payments, rates, prices and changes', () =>
  each([
    ['50% of $1,000,000 is $400,000.', '50% of $1,000,000 is $500,000, not $400,000'],
    ['Half of $1,000,000 is $400,000.', 'Half of $1,000,000 is $500,000, not $400,000'],
    [
      'The deposit is 10% of the price of $2,000,000, which is $250,000.',
      '10% of $2,000,000 is $200,000, not $250,000'
    ],
    [
      'The buyer pays the price in three installments of $100,000, for a total of $400,000.',
      '3 \u00d7 $100,000 is $300,000, not $400,000'
    ],
    [
      'The consultant receives $5,000 a month for a year, for a total of $50,000.',
      '12 \u00d7 $5,000 is $60,000, not $50,000'
    ],
    ['10 licenses at $500 each cost $6,000.', '10 \u00d7 $500 is $5,000, not $6,000'],
    ['The price rose from $100 to $150, an increase of 40%.', 'From $100 to $150 is a rise of 50%, not 40%'],
    [
      'Revenue fell from $200 million to $150 million, a decline of 30%.',
      'From $200 million to $150 million is a fall of 25%, not 30%'
    ],
    ['The fee is $1,200 plus 20% VAT, so $1,500 in total.', '$1,200 plus 20% is $1,440, not $1,500'],
    ['2 + 2 is 5.', '2 + 2 is 4, not 5'],
    [
      'The purchase price is $2,000,000. The deposit is 10% of the purchase price, which is $250,000.',
      '10% of the purchase price ($2,000,000) is $200,000, not $250,000'
    ]
  ]));

test('one thing with two figures, in a text of a few sentences', () => {
  each([
    [
      'The purchase price is $5,000,000. The buyer pays the purchase price of $5,500,000 at closing.',
      'The purchase price is $5,000,000 in one place and $5,500,000 in another'
    ],
    [
      'The term of this lease is five years. The lease has a term of three years.',
      'The term is five years in one place and three years in another'
    ]
  ]);
  quiet([
    ['The rent is $2,000 per month. The rent is $24,000 per year.', 'one rent, by the month and by the year'],
    ['The price is $100 per share. The price is $90 per share after the discount.', 'the sentence gives the reason'],
    ['The loan is $100,000. The loan is $100 thousand.', 'the same amount'],
    [
      'Members are paid at the rate of $2,000 per meeting in person and at the rate of $1,500 per meeting by telephone.',
      'two rates'
    ]
  ]);
  const long = Array.from({ length: 20 }, (_, i) => `Clause ${i + 1} is about something else.`).join('\n\n');
  assert.deepEqual(
    titles(`The purchase price is $5,000,000.\n\n${long}\n\nThe buyer pays the purchase price of $5,500,000 at closing.`),
    [],
    'in a long paper the same words often name two things'
  );
});

test('dates that only look as if they belonged together', () =>
  quiet([
    [
      'The fiscal year ends on December 31 (short first year March 15, 2019 to December 31, 2019).',
      'the first year is no year long'
    ],
    ['The payments outside 90 days (March 14, 2024 to December 13, 2024) stay.', 'everything but the 90 days'],
    ['The bonus is prorated for 6 of 12 months (January 1, 2025 through June 30, 2025).', 'six months'],
    ['He was employed for more than 12 months (March 15, 2019 to November 3, 2023).', 'more than'],
    ['Her tenure was 5 years, 3 months, 22 days (June 1, 2018 to September 22, 2023).', 'a period in three parts'],
    [
      'The arrest falls into the last five years (November 14, 2020 to July 22, 2025 is 4 years and 8 months).',
      'the text counts the days itself'
    ],
    [
      'The parties moved the outside date by three months from June 30, 2028 to March 31, 2028.',
      'a change, not a period'
    ],
    [
      'Name the lead within 30 days (November 14, 2024) and an officer within 90 days (January 13, 2025).',
      'two deadlines side by side'
    ],
    [
      'The escrow releases at month 36 (September 27, 2027), but the warranties survive for 72 months (September 27, 2030).',
      'two periods that start on one day'
    ],
    [
      'The patent issued on June 5, 2018 is licensed for ten (10) years (July 15, 2025 through July 15, 2035).',
      'the period has its own two dates'
    ],
    [
      'Fees rise on January 1, indexed to the change of prices for the 12 months ending September 30.',
      'the twelve months look back'
    ],
    [
      'The shares are worth $100 as of December 31, 2024, payable within 180 days (by July 2, 2025).',
      'the day of a valuation starts no period'
    ],
    [
      'Closing Date: June 15, 2025\n\nThe fee falls due through the second anniversary of the Closing Date (June 15, 2026 through June 14, 2027).',
      'the second year, from one end to the other'
    ],
    [
      'This Lease is dated July 11, 2025 (the "Lease"). It ends 45 days after the delivery of this Lease, or on September 1, 2025.',
      'the name belongs to the paper, not to the day'
    ],
    [
      'The filing of March 22, 2024 is more than one year after all four milestones. April 15, 2023 is another matter.',
      'two sentences'
    ]
  ]));

test('a second date that is meant to differ', () => {
  const start = 'This Agreement is made as of January 1, 2025 (the "Effective Date").\n\n';
  const choice = 'one of two days counts';
  const other = 'the second date is about something else';
  quiet(
    [
      ['It runs for 24 months from the Effective Date, or until December 31, 2027, whichever is earlier.', choice],
      ['It ends 24 months from the Effective Date or on December 31, 2027, whichever comes first.', choice],
      ['It expires 24 months after the Effective Date or on December 31, 2027, if earlier.', choice],
      ['It runs from January 1, 2025 for 24 months, or until December 31, 2027, whichever is later.', choice],
      [
        'It starts on January 1, 2025 and continues for 24 months or until December 31, 2027, whichever is sooner.',
        choice
      ],
      ['Notice is due 30 days after January 1, 2025, or on March 1, 2025, whichever is later.', choice],
      ['It had a term of 24 months from January 1, 2025 but was terminated on December 31, 2025.', other],
      ['The guarantee lasts 24 months from January 1, 2025 and the insurance until December 31, 2027.', other],
      ['The lease began on January 1, 2025 for 24 months, and the guarantor is liable until December 31, 2027.', other],
      ['The lease began on January 1, 2025 for a term of 24 months and now runs until December 31, 2027.', other],
      ['The bank extended the 30-day period that began on January 1, 2025 to March 1, 2025.', other]
    ].map(([s, why]) => [start + s, why])
  );
  each([
    [
      'It runs for 24 months from January 1, 2025, i.e. until December 31, 2027.',
      '24 months after 1 January 2025 is 1 January 2027, not 31 December 2027'
    ],
    [
      'The term began on January 1, 2025, lasts 24 months, and the last day is December 31, 2027.',
      '24 months after 1 January 2025 is 1 January 2027, not 31 December 2027'
    ],
    // the choice is between this day and another one
    [
      'It ends on the last day of the term (December 31, 2028) or after 18 months from January 1, 2026 (January 1, 2027), whichever occurs first.',
      '18 months after 1 January 2026 is 1 July 2027, not 1 January 2027'
    ],
    [
      'The seller may extend the date by 90 days (from July 15, 2025 to November 15, 2025).',
      '15 July 2025 to 15 November 2025 is 124 days, not 90'
    ]
  ]);
});

test('figures that only look as if they belonged together', () =>
  quiet([
    ['The price is $385,000,000 for 100% of the shares ($344,500,000 in cash).', 'a part in brackets'],
    [
      'The Buyer takes 100% of the company for $425 million ($310 million in cash).',
      'all of the shares are no share of a price'
    ],
    ['Half of the property ($231,780, or $254,280 if the loan is repaid) is hers.', 'two amounts to choose from'],
    [
      'The loan of $300 million ($200 million outstanding as of December 31, 2024, and $193.8 million outstanding as of March 31, 2025) matures in 2030.',
      'one loan on two days'
    ],
    [
      'Distributions of $2,162,500, consisting of $462,500 for one claim (disputed at $3,200,000 and allowed at $1,850,000), and $1,700,000 for the others, were made.',
      'the bracket describes one part'
    ],
    [
      'Charges are fixed at $887,500 (Provisioning $425,000 [Account 6510-4200]; Migration $375,000 [Account 6510-4201]; Network $87,500 [Account 6510-4202]), without the $25,000 fee, and payable in two equal installments of $443,750.',
      'a semicolon in a bracket ends no sentence'
    ],
    [
      'The designs (e.g., injections at $1,450,000, monitoring at $180,000, and an assessment at $220,000, totaling $2,300,000) stay.',
      'three examples are no whole list'
    ],
    [
      'Expenses of $8,420,000 consisted of: (a) wages of $1,290,000 in 2019 and $1,680,000 in 2020; (b) supplies of $980,000; and (c) research of $4,470,000.',
      'the list goes on'
    ],
    [
      'Expenses of $8,420,000 consisted of wages of $1,290,000 in 2019 and $1,680,000 in 2020 (totaling $2,970,000) and research.',
      'the parts have a total of their own'
    ],
    ['Tenders came to $446,200,000, representing 94.34% of the $473,000,000 outstanding.', 'a rounded amount'],
    ['The Series B adds 4,541,533 shares at $9.2477 per share for $42,000,000.', 'a rounded amount'],
    [
      'She receives a monthly $13,541.67, representing 50% of her $325,000 annual salary.',
      'a month of a yearly amount'
    ],
    ['Interest of 6% on $3,200,000 plus 6% interest ($192,000) is due.', 'the interest alone'],
    ['Line 8 of the form confirms tax of $103,950.00, totaling $880,950.00.', 'the number of a line'],
    ['It costs $620 for 150 Tier 2 seats at $310.00 per month = $46,500.00.', 'the number of a tier'],
    [
      'The investor buys 5,000,000 of 7,500,000 shares at $8.00 per share for $40,000,000.',
      'the smaller number was bought'
    ],
    ['Relief of $125,000 allowance + 9 months of housing at $6,500 per month = $183,500.', 'a longer sum'],
    [
      'Pay A 4.0% of the rent ($144,807.46) and B 2.5% of the rent ($90,504.66), totaling $235,312.12.',
      'a total of two shares'
    ],
    ['Claims grew 51.1% from 47 in 2022 to 62 in 2023 and 71 in 2024.', 'the change runs to the last year'],
    ['The model grows 5.0% annually from $721.9 million in 2025 to $877.5 million in 2029.', 'growth by the year'],
    ['The notice falls from 30 calendar days to 10 business days, a reduction of 16 days.', 'two kinds of days'],
    ['It raised rates by 800 basis points and cut the wait from 52 to 38 days.', 'two changes'],
    [
      'Raising the limit from $750,000 to $2,000,000 requires a premium increase of $10,500.',
      'an increase of something else'
    ],
    ['Pay three installments of $466,167.00, $466,167.00, and $466,166.00.', 'the installments one by one'],
    [
      'The trigger is $16,500,000 (85% of the plan of $19,500,000 and 91% of last year\u2019s $18,200,000).',
      'shares, not parts'
    ],
    [
      'Liabilities are $9.1 billion ($11.3 billion reduced by $1.3 billion and $900 million).',
      'parts that are taken off'
    ],
    [
      'The saving is $2,445,972 ($17,520 on seats, $2,400 on modules and $21,360 on billing).',
      'too far apart to be all of it'
    ],
    [
      'Liabilities of $15,280,000 comprise primarily $7,280,000 in payables and $4,630,000 in accruals.',
      'not the whole list'
    ],
    ['The loan of $950,000,000 is split into $675,000,000 and \u20ac253,571,429.', 'two currencies'],
    ['There are 16,000,000 shares, consisting of 14,200,000 shares and 820,000 options.', 'shares and options'],
    ['The Trust holds 100% of the Holding, which in turn holds 60% of the Group.', 'one company above the other'],
    ['The split was revised from 78% to the producer down to 74% to the producer.', 'before and after'],
    [
      'Purchase Price: $67.0M (71.3%) cash at closing\n\nThe cap is 25% of the Purchase Price ($23,500,000).',
      'the amount after the name is a part of the price'
    ],
    [
      'Cash Consideration: $100,810,000\n\nTransaction 5: $4.4M (10.0% of Cash Consideration of $44.0M) is held in escrow.',
      'the sentence says itself which amount it means'
    ]
  ]));

test('the kernel looks up both passages of a named day and counts again', () => {
  const file = fromText(
    'dip.md',
    'Petition Date: March 14, 2025\n\nThe facility matures 150 days after the Petition Date (August 14, 2025).\n\nHearing Date: April 2, 2025'
  );
  const [d] = examine([file]).doubts;
  assert.equal(d.grade, 'if');
  assert.match(d.premise, /the one in the second passage, March 14, 2025/);
  const with_ = (proof) => verify({ ...d, proof: { ...d.proof, ...proof } }, [file]).ok;
  assert.equal(with_({}), true);
  assert.equal(with_({ date: 'April 2, 2025' }), false, 'a date that the passage does not give that name');
  assert.equal(with_({ name: 'Hearing' }), false, 'another name');
  assert.equal(with_({ working: d.proof.working.replace('11 August', '14 August') }), false, 'another result');
  const right = fromText(
    'dip.md',
    'Petition Date: March 17, 2025\n\nIt matures 150 days after the Petition Date (August 14, 2025).'
  );
  assert.deepEqual(examine([right]).doubts, []);
});

test('the kernel adds the shares of one whole again', () => {
  const file = fromText('memo.md', 'Ann owns 60% and Bob owns 50% of the company. Cem owns 40% of the land.');
  const [d] = examine([file]).doubts;
  const ok = (figures) => verify({ ...d, proof: { figures } }, [file]).ok;
  const [ann, bob] = [{ exhibit: 0, raw: '60%' }, { exhibit: 0, raw: '50%' }];
  assert.equal(ok({ b: ann, c: bob }), true);
  assert.equal(ok({ b: ann, c: ann }), false, 'one share counted twice');
  assert.equal(ok({ b: ann }), false, 'one share alone');
  assert.equal(ok({ b: ann, c: { exhibit: 0, raw: '70%' } }), false, 'a share that is not there');
});

test('what a memo does with such a doubt', async () => {
  const follow = async (source, memo) =>
    (await doubt([fromText('source.md', source)], { draft: fromText('memo.md', memo) })).draft.follow.map((x) =>
      x.verdict);
  const week = 'Friday is three business days before Monday.';
  const petition =
    'Petition Date: March 14, 2025\n\nThe loan matures 150 days after the Petition Date (August 14, 2025).';
  const year = 'Payment is due 90 days after January 1, that is by April 30.';
  const owners = 'Ann owns 60% and Bob owns 50% of the company.';
  const price = 'The purchase price is $5,000,000. The buyer pays the purchase price of $5,500,000 at closing.';
  for (const [source, memo, want] of [
    [week, 'The rule is met, because Friday is three business days before Monday.', 'repeated'],
    [week, 'Friday is only one business day before Monday.', 'raised'],
    [week, 'Nothing is said about the days.', 'silent'],
    [petition, 'The loan matures on August 14, 2025.', 'repeated'],
    [petition, 'The paper says August 14, 2025, but 150 days after the Petition Date is August 11, 2025.', 'raised'],
    [year, 'Payment is due within 90 days after January 1, by April 30.', 'repeated'],
    [year, '90 days after January 1 is April 1, not April 30.', 'raised'],
    [owners, 'Ann owns 60% and Bob owns 50% of the company.', 'repeated'],
    [owners, 'Ann owns 60% and Bob owns 50%. The shares add up to 110%, which is impossible.', 'raised'],
    [price, 'The buyer pays $5,500,000 at closing.', 'repeated'],
    [
      price,
      'The price is $5,000,000 in one place and $5,500,000 in another. This conflict has to be resolved.',
      'raised'
    ]
  ])
    assert.deepEqual(await follow(source, memo), [want], memo);
});

test('each of these sentences passes once its wrong figure is put right', () =>
  assert.ok(mended.count > 25, `${mended.count}`));
