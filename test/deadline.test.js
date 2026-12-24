import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deadlines } from '../src/deadline.js';
import { reach, holidays, shift } from '../src/calendar.js';
import { day, showDate } from '../src/quantity.js';
import { examine } from '../src/examine.js';
import { fromText } from '../src/index.js';
import { verify } from '../src/kernel.js';
import { titles } from './sentences.js';

const wrong = (t) => deadlines(t).filter((e) => !e.ok || e.holiday).map((e) => e.title);
test('the calendar', () => {
  assert.equal(showDate(shift(day(2024, 1, 31), 1, 'month')), '29 February 2024');
  assert.equal(showDate(shift(day(2024, 2, 29), 1, 'year')), '28 February 2025');
  assert.deepEqual([...holidays(2025)].filter((n) => n < day(2026, 1, 1)).sort((a, b) => a - b).map(showDate), [
    '1 January 2025', '20 January 2025', '17 February 2025', '26 May 2025', '19 June 2025', '4 July 2025',
    '1 September 2025', '13 October 2025', '11 November 2025', '27 November 2025', '25 December 2025'
  ]);
  assert.equal(
    showDate(reach(day(2025, 1, 22), 20, 'day', true).want),
    '20 February 2025',
    'Presidents\u2019 Day is no business day'
  );
  assert.equal(showDate(reach(day(2025, 7, 17), -10, 'day', true).want), '2 July 2025', 'nor is the 4th of July');
  assert.equal(showDate(reach(day(2024, 12, 31), 60, 'day').hi), '3 March 2025', 'a Saturday moves to Monday');
});
test('dates that a sentence works out are counted again', () => {
  for (const [text, title] of [
    [
      'Proposals must arrive no later than **December 8, 2025** (120 calendar days prior to April 10, 2026, the anniversary of the mailing date).',
      '120 days before 10 April 2026 is 11 December 2025, not 8 December 2025'
    ],
    [
      'When the invoice remained unpaid in excess of 90 days after its 10 July 2023 due date, the supplier issued formal notice on 1 October 2023 and stopped work.',
      '1 October 2023 is less than 90 days after 10 July 2023'
    ],
    [
      'On 1 October 2023 the supplier stopped work, more than ninety (90) days after the 10 July 2023 due date.',
      '1 October 2023 is less than 90 days after 10 July 2023'
    ],
    [
      'The answer is due within 21 days after February 3, 2025, i.e., by March 3, 2025.',
      '21 days after 3 February 2025 is 24 February 2025, not 3 March 2025'
    ],
    [
      'The deadline runs 30 days from March 4, 2025 and expires on April 13, 2025.',
      '30 days after 4 March 2025 is 3 April 2025, not 13 April 2025'
    ],
    [
      'Maturity is five (5) years from the Closing Date (expected June 30, 2031, assuming a closing on June 30, 2025).',
      '5 years after 30 June 2025 is 30 June 2030, not 30 June 2031'
    ],
    [
      'Submission is due July 3, 2025 (10 business days before July 17, 2025).',
      '3 July 2025 is 10 business days before 17 July 2025 only if a public holiday counts as a business day'
    ]
  ])
    assert.deepEqual(wrong(text), [title], text);
});
test('a sentence that vouches for the date before it is counted as well', () => {
  const mail = (
    d,
    m,
    how = 'at least three business days before'
  ) => `The memorandum must be delivered by end of day ${d}. This satisfies the Policy requirement that memos be provided ${how} the scheduled Committee meeting (${m}).`;
  assert.deepEqual(
    wrong(mail('Friday, July 11, 2025', 'July 14')),
    ['11 July 2025 is less than 3 business days before 14 July 2025']
  );
  assert.deepEqual(
    wrong(mail('Friday, July 11, 2025', 'July 14, 2025')),
    ['11 July 2025 is less than 3 business days before 14 July 2025']
  );
  assert.deepEqual(
    wrong(mail('December 31, 2025', '2 January', 'no fewer than ten (10) days before')),
    [],
    'too far apart to belong together'
  );
  assert.deepEqual(
    wrong(mail('December 29, 2025', '5 January', 'no fewer than ten (10) days before')),
    ['29 December 2025 is less than 10 days before 5 January 2026']
  );
  for (const text of [
    mail('Wednesday, July 9, 2025', 'July 14'),
    mail('Friday, July 11, 2025', 'July 17'),
    mail('July 11, 2025', 'July 14', 'at least three days before'),
    'The memo of July 11, 2025 was late. The Committee said that this satisfies nobody. At least three business days before the meeting (July 14) are needed.',
    'The parties met on July 11, 2025. They agreed to send papers at least three business days before the next meeting (July 14).',
    'The first draft came on July 11, 2025 and was short. This satisfies the rule that drafts arrive at least three business days before the meeting (July 14).'
  ])
    assert.deepEqual(wrong(text), [], text);
});
test('dates that are right, rounded or about something else are left alone', () => {
  for (const text of [
    'The Form 10-K is due March 3, 2025 (60 calendar days following December 31, 2024).',
    'The term runs seven (7) years from July 1, 2025 through June 30, 2032.',
    'The response is due July 14, 2025 (91 days from the date of this notice, April 14, 2025).',
    'The 10-Q was filed May 8, 2025 (within 45 days of March 31, 2025).',
    'Consent is due February 19, 2025 (twenty (20) Business Days following execution on January 22, 2025).',
    'Notice is due at least forty-five (45) days prior to May 31, 2025 (i.e., no later than April 16, 2025).',
    'The clearance takes an additional 30 to 60 days following July 15, 2025, so until September 15, 2025.',
    'The statements were sent on May 14, 2024, approximately 134 days after December 31, 2023.',
    'It was published in November 2009, more than six years prior to the March 14, 2016 filing date.',
    'Submitted July 3, 2025, satisfying the rule to submit no fewer than ten (10) business days prior to the signing on July 25, 2025, and discussed at the meeting on July 17, 2025.',
    'The lease ends ten (10) years following commencement, projected as January 28, 2036 based on the October 1, 2025 delivery and the January 29, 2026 commencement.',
    'The database is locked within thirty (30) days of the last visit (target: November 1, 2027 to December 15, 2027).',
    'The fee was paid on January 15, 2025, six weeks prior to the March 1, 2025 start.',
    'Termination takes effect the later of 30 days after January 5, 2025 or on March 31, 2025.',
    'The parties met on March 1, 2025. Within 30 days of June 5, 2025 they met again.'
  ])
    assert.deepEqual(wrong(text), [], text);
});
test('a date in a clause of its own does not end a period, the last day does', () => {
  const period = 'The premiums are paid for ten weeks from September 1, 2001';
  assert.deepEqual(
    titles(`${period} and the employee shall be given the forms prior to November 1, 2001.`),
    [],
    'from a contract of 2001'
  );
  for (const end of [
    'and end on November 1, 2001.',
    'and it shall end on November 1, 2001.',
    'and the final day shall be November 1, 2001.',
    'and the term’s final day shall be no later than November 1, 2001.',
    'and the term will end no later than November 1, 2001.'
  ])
    assert.deepEqual(
      titles(`${period} ${end}`),
      ['10 weeks after 1 September 2001 is 10 November 2001, not 1 November 2001'],
      end
    );
});
test('the kernel counts again and accepts no other dates', () => {
  const text = 'Proposals must arrive no later than December 8, 2025 (120 calendar days prior to April 10, 2026).';
  const file = fromText('a.md', text);
  const [d] = examine([file]).doubts;
  assert.deepEqual([d.rule, d.grade], ['deadline', 'proved']);
  assert.ok(verify(d, [file]).ok);
  assert.ok(!verify(d, [fromText('a.md', text.replace('8, 2025', '11, 2025'))]).ok);
  assert.ok(!verify({ ...d, proof: { working: 'x' } }, [file]).ok);
  const [w] = examine(
    [
      fromText(
        'b.md',
        'As the bill was unpaid for more than 90 days after 10 July 2023, notice was given on 1 October 2023.'
      )
    ]
  ).doubts;
  assert.deepEqual(
    [w.rule, w.grade, w.premise],
    ['time-limit', 'if', 'The period and the two dates speak of the same event.']
  );
  assert.ok(
    !verify({ ...w, rule: 'deadline' }, [fromText('b.md', w.exhibits[0].quote)]).ok,
    'a doubt that rests on a premise cannot pass as proved'
  );
});
