// A slip in plain words is the same slip in the middle of a long memo. And a line full of notes, such as "Cap: 5% (or
// $29,166)", is no slip at all: only its writer knows how the figures belong together. Most of the notes below were
// written by AIs in real pieces of legal work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { titles, each, quiet } from './sentences.js';

const FILL = [
  'The parties have read this memo and agree with it.',
  'Nothing in it limits any right that a party has under the law of the place.',
  'The team will meet again when the new draft is ready.',
  'Counsel has gone through the file and has no further remarks on the wording.',
  'Please send comments to the office in the usual way.'
];
const inParagraph = (t) => `${FILL[0]} ${FILL[1]} ${FILL[3]} ${t} ${FILL[2]} ${FILL[4]}`;
const inMemo = (t) => [...Array(5).fill(FILL).flat(), t, ...Array(3).fill(FILL).flat()].join('\n\n');
const PLACES = {
  alone: (t) => t,
  'in a paragraph': inParagraph,
  'in a memo': inMemo,
  'in a paragraph of a memo': (t) => inMemo(inParagraph(t))
};

const SLIPS = [
  ['The fee is $300 per hour. For 10 hours that is $3,500.', '10 × $300 is $3,000, not $3,500', '$3,000'],
  [
    'The rent is $2,000 per month. Over 12 months, the total is $26,000.',
    '12 × $2,000 is $24,000, not $26,000',
    '$24,000'
  ],
  ['She has 5 brothers and 3 sisters, so she has 9 siblings.', '5 + 3 is 8, not 9', '8 siblings'],
  [
    'The tablet core weight is 187.5 mg; the film coat adds 7.5 mg for a total tablet weight of 190.0 mg.',
    '187.5 + 7.5 is 195, not 190.0',
    '195.0 mg'
  ],
  [
    'The meeting starts at 9 am and ends at 10 am, so it lasts two hours.',
    'From 9 am to 10 am is 1 hour, not 2',
    'one hour'
  ],
  [
    'The board has seven members: three from A, two from B and one independent.',
    '3 + 2 + 1 is 6, not seven',
    'six members'
  ]
];
const right = ([text, title, good]) => {
  const wrong = { '9': '9 siblings', '190.0': '190.0 mg', '2': 'two hours', seven: 'seven members' };
  const said = title.split(', not ')[1];
  return text.replace(wrong[said] ?? said, () => good);
};

for (const [name, put] of Object.entries(PLACES)) {
  test(`a slip in plain words is found ${name}`, () => {
    for (const [text, title] of SLIPS) assert.deepEqual(titles(put(text)), [title], text);
  });
  test(`the same sentences put right are not doubted ${name}`, () => {
    for (const slip of SLIPS) {
      assert.notEqual(right(slip), slip[0]);
      assert.deepEqual(titles(put(right(slip))), [], right(slip));
    }
  });
}

test('a statement goes over three sentences at most', () => {
  const [a, b] = ['The fee is $300 per hour.', 'For 10 hours that is $3,500.'];
  assert.equal(titles(inParagraph(`${a} ${FILL[2]} ${b}`)).length, 1);
  assert.equal(titles(inParagraph(`${a} ${FILL[2]} ${FILL[4]} ${b}`)).length, 0);
});

test('another figure of the paragraph may explain a result', () => {
  const slip = 'The fee is $300 per hour. For 10 hours that is $3,500.';
  quiet([
    [inParagraph(`A filing fee of $500 is due on top. ${FILL[2]} ${slip}`), 'the filing fee stands before it'],
    [inParagraph(`${slip} ${FILL[2]} ${FILL[4]} The filing fee of $500 is part of it.`), 'and here behind it']
  ]);
  each([[inParagraph(`${slip} ${FILL[2]} A deposit of $900 was paid in May.`), '10 × $300 is $3,000, not $3,500']]);
});

test('figures of a note belong together as its writer knows, and nobody else', () =>
  quiet([
    ['5% Safe Harbor Year 1: $23,178 (or $29,166)', 'one or the other'],
    ['Threshold (80% target = $540,000): $270,000', 'half of the target'],
    ['APR 6.42%; original term 68 months; remaining term 55 months;', 'the rate takes nothing off the months'],
    ['APR: 6.42%. Original Term: 68 months. Remaining Term: 55 months.', 'the same in sentences'],
    ['Transition Period: 180 days mandatory + one 90-day optional extension (270 days total).', 'one of 90 days'],
    ['The noncompliance is restricted to two 6-minute intervals (12 minutes total).', 'two times six'],
    ['Emergency: 1 hr notice or 30 min post-commencement', 'one or the other'],
    ['The board score is 6 out of 10 within an overall score of 8 (Section 4: Audit).', 'marks on a scale'],
    ['Called at 2:50 AM, departed at 3:00 AM for trauma surgery (6.25 hrs);', 'the surgery took longer'],
    ['Cash deposits ($8,351,000 at $18.70 per share) total $10,691,000 (see Option Grants).', 'other parts, too'],
    ['Preserving the 12:00 AM – 6:00 AM window without a 4-hour cap helps the team', 'the cap is not the window'],
    ['Data is refreshed in 4 hours during business hours (6:00 AM to 10:00 PM) and 12 hours otherwise.', 'two limits'],
    [
      'Upsize the revolver to $100,000,000, the draw to $40,000,000 (+$15.0M), the rest by equity ($172,000,000 total).',
      'the draw is a part of the revolver'
    ],
    ['Aggregate variance across Rows 9 and 10: +$11,300,000 versus the aggregate of $7,500,000.', 'numbers of rows'],
    ['5-year initial term with three 5-year renewal terms (20 years total potential occupancy)', 'three of five years'],
    [
      'Deposits of $214,300.00 and withdrawals of $82,199.67, leaving a balance of $139,423.33 (Q4 Totals).',
      'there was a balance before'
    ]
  ]));

test('the same goes for whole sentences', () => {
  const cases = [
    [
      'The company reports revenue of $110,000,000, EBITDA of $22,500,000, and total funded debt of $137,250,000.',
      'three things, and none is the sum'
    ],
    [
      'The cure period is 30 days for money and 60 days for the rest, extendable to 120 days in total.',
      'the longest of them'
    ],
    ['The audit pillar has a score of 6 out of 10 within an overall score of 8.', 'marks on a scale'],
    [
      'Deposits were $214,300.00 and withdrawals $82,199.67, leaving a closing balance of $139,423.33.',
      'nobody names the opening balance'
    ],
    [
      'The lease has a 5-year term with three 5-year renewal terms, so the total is 20 years.',
      'five, and three times five'
    ]
  ];
  quiet(cases);
  quiet(cases.map(([text, why]) => [inMemo(text), why]));
  each([
    [
      'The lease has a 5-year term with three 5-year renewal terms, so the total is 25 years.',
      '5 + 3 × 5 is 20, not 25'
    ],
    ['We made two $598,500 payments, a total of $1,297,000.', '2 × $598,500 is $1,197,000, not $1,297,000']
  ]);
});

test('a source behind a sentence, or a signature below it, changes nothing', () => {
  const slip = 'The fee is $300 per hour. For 10 hours that is $3,500.';
  const title = '10 × $300 is $3,000, not $3,500';
  for (const t of [
    `${slip} (Source: engagement-letter.docx, Section 4.2)`,
    `\u201c${slip}\u201d (Section 4.2)`,
    `${slip}\n\nTom Weber\nPartner | Weber & Partners LLP\n+1 212 555 0143`,
    `(a) ${slip}`
  ])
    assert.deepEqual(titles(t), [title], t);
});

test('parts of a whole are told from what a list says about them', () =>
  quiet([
    ['The tablets are supplied at two strengths: 5 mg and 15 mg.', 'two is the number of the strengths'],
    [
      'The board will consist of five members: two B designees, one A designee, the CEO, and one independent.',
      'the CEO is one, too'
    ],
    [
      'Claims: 24 total — three independent claims (Claims 1, 7, and 15) and twenty-one dependent claims.',
      'numbers of claims'
    ],
    [
      'The board goes from 5 (to 7 seats: 2 common, 1 series A, 1 series B, 1 CEO, 2 independent) and elects (Sections 4.3, 5.1).',
      'the bracket ends the list'
    ],
    [
      'Each donee received a gift of $34,000.00 ($102,000.00 total to children, and $238,000.00 total to grandchildren).',
      'a part is no greater than the whole'
    ],
    [
      'Short-term coverage at 60% of base salary for 26 weeks, long-term coverage at 60% of base salary, payable to age 65.',
      'two rates'
    ],
    [
      'Ownership is indicated on each arrow, held at 100% for wholly-owned subsidiaries and 51% for the joint venture.',
      'two companies'
    ]
  ]));

test('two days and a period that have nothing to do with each other', () =>
  quiet([
    [
      'Review all claims from January 1, 2021 through December 31, 2023, and remit restitution within 120 days.',
      'a deadline of its own'
    ],
    ['Deliver the reports within 60 days of June 30 and December 31.', 'counted from each of the two'],
    [
      'Reports are due on January 31 and July 31 of each year for the duration of the thirty (30)-year period.',
      'two days of every year'
    ],
    [
      'Support is paid for sixty (60) consecutive months, commencing April 1, 2024, and terminating on March 1, 2029.',
      'the first and the last of sixty payments'
    ],
    [
      'Balance sheets for each of the twelve (12) months in the period from January 31, 2024 through December 31, 2024.',
      'twelve ends of months'
    ],
    [
      'The hearing window runs from October 6 through October 17, 2025 (the full two-week period).',
      'from Monday to the Friday after next'
    ]
  ]));

test('hours that are no time between two times of day', () =>
  quiet([
    [
      'Buyer has a 4-hour window expiring at 2:00 PM. The bank processes the exchange prior to 2:30 PM.',
      'the window ends then'
    ],
    [
      'Twenty-four hours notice to the office is required. Testing will be done between 6:00 pm and 6:00 am.',
      'a notice'
    ]
  ]));

test('100,000 shares a year for three years (300,000 shares) are no contradiction', () => {
  quiet([['He gets 100,000 shares per year for three years (300,000 shares).', 'the years are not the shares']]);
  each([['The term is three (4) years.', 'The words say three, the digits say 4']]);
});

test('the marks of a redline are no blanks', () => {
  quiet([
    [
      'The affected party shall give notice [INSERTED: in any event within 48 hours of the occurrence] of the event.',
      'an insertion'
    ],
    [
      'Major deviations shall be reported [INSERT: in writing within forty-eight (48) hours of the finding] to the sponsor.',
      'an insertion'
    ]
  ]);
  each(
    [
      [
        'The agreement is made as of [insert the date of the closing] between the parties named below.',
        'A blank was never filled in'
      ]
    ]
  );
});

test('one clause by itself is cut from a contract, and its exhibits stay there', () => {
  const clause = 'The transfer is governed by the Data Processing Agreement attached hereto as Exhibit D.';
  quiet([[clause, 'only a clause']]);
  assert.deepEqual(titles(inMemo(clause)), ['Exhibit D is mentioned, but it is not here']);
});
