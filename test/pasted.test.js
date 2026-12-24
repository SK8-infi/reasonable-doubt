// What people paste: a clause with its number, an answer in Markdown, an e-mail, a table from Excel or from Word.
// Nothing that stands around a passage may change what the checks say about it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examine } from '../src/examine.js';
import { fromText } from '../src/index.js';
import { quantities, lead } from '../src/quantity.js';
import { titles } from './sentences.js';

const WRONG = [
  ['The filing fee is $350. I am filing 4 documents, so the total cost is $1,050.', '4 × $350 is $1,400, not $1,050'],
  ['She has 5 brothers and 3 sisters, so she has 9 siblings.', '5 + 3 is 8, not 9'],
  ['We own 60% of the shares and the buyer owns 50% of the shares.', '60% + 50% is 110%, more than the whole'],
  [
    'The price of $500,000 consists of $300,000 in cash and $150,000 in shares.',
    '$300,000 + $150,000 is $450,000, not $500,000'
  ],
  ['The buyer shall pay within sixty (30) days.', 'The words say sixty, the digits say 30'],
  ['The hearing is on Monday, March 4, 2025.', 'March 4, 2025 was not a Monday']
];
const RIGHT = [
  'The property is a 3-bedroom house, but the listing says it has four bedrooms total.',
  'There were 14 attendees in total, and 5 of them were new.',
  'Deliver 3 copies to the office and 2 to the client by June 5, 2026.'
];
const wrap = (text, width) => text.replace(new RegExp(`(.{1,${width}})(?: |$)`, 'g'), '$1\n').trim();
const WAYS = {
  'the number of a clause': (t) => `4.2 ${t}`,
  'its number with a point': (t) => `4.2. ${t}`,
  'one number': (t) => `12. ${t}`,
  'one number without a point': (t) => `3 ${t}`,
  'a letter': (t) => `(a) ${t}`,
  'two numbers': (t) => `4.2 (b) ${t}`,
  'a Roman number': (t) => `(iii) ${t}`,
  'its name': (t) => `Section 4.2 ${t}`,
  'the sign for it': (t) => `§ 5 ${t}`,
  'a heading': (t) => `4.2 Payment. ${t}`,
  'a heading on a line of its own': (t) => `4.2 Payment\n${t}`,
  'its number on a line of its own': (t) => `4.2\n${t}`,
  'another clause before it': (t) => `4.1 The parties agree as follows.\n4.2 ${t}`,
  'a bullet': (t) => `• ${t}`,
  'quotation marks': (t) => `“${t}”`,
  'a request': (t) => `Please check this clause: "${t}"`,
  'a question before it': (t) => `Is this correct? ${t}`,
  'a question behind it': (t) => `${t} Is this right?`,
  'bold letters': (t) => `**${t}**`,
  'a bold number': (t) => `**4.2** ${t}`,
  'a bold heading': (t) => `**4.2 Fees.** ${t}`,
  'the mark of a source': (t) => `${t} [1]`,
  'the marks of two sources': (t) => `${t} [2, 14]`,
  'a source in brackets': (t) => `${t} (Source: engagement-letter.docx, Section 4.2)`,
  'the foot of a page': (t) => `Page 3 of 9\n${t}`,
  'lines of 40 characters': (t) => wrap(t, 60),
  'a message somebody answers': (t) => `On Tue, 3 Dec 2024 at 10:14, Ann Weber wrote:\n${wrap(t, 70).replace(/^/gm, '> ')}`,
  'a greeting and a signature': (t) => `Dear Ms. Miller,\n\n${t}\n\nKind regards,\nAnn Weber\nPartner | Weber & Partners LLP\n350 Fifth Avenue, Suite 4200\nNew York, NY 10118\n+1 212 555 0143`
};

for (const [name, way] of Object.entries(WAYS))
  test(`a clause says the same with ${name}`, () => {
    for (const [text, title] of WRONG) assert.deepEqual(titles(way(text)), [title], way(text));
    for (const text of RIGHT) assert.deepEqual(titles(way(text)), [], way(text));
  });

test('where the text of a paragraph begins', () => {
  const begins = (t) => t.slice(lead(t));
  for (const t of [
    '4.2 The fee', '4.2. The fee', '4.2.1 The fee', '4.2(b) The fee', '12. The fee', '(a) The fee', '(a)(i) The fee',
    '4.2 (a) The fee', 'IV. The fee', 'Section 4.2 The fee', 'Clause 7: The fee', '§ 5 The fee', '3 The fee',
    '3 – The fee', '• The fee', '- The fee', '“The fee', '**4.2** The fee', '## 5. The fee', '  The fee'
  ])
    assert.equal(begins(t), 'The fee', t);
  for (const t of [
    '10 days after closing',
    '4.2 Million shares',
    '3 May 2026 is the day',
    '1.5 times the rate',
    '12 Months'
  ])
    assert.equal(begins(t), t, `${t}: this number is a figure`);
});

test('the mark of a source and a phone number are no figures', () => {
  const raw = (t) => quantities(t).map((q) => q.raw.trim());
  assert.deepEqual(raw('Revenue was $12 million [14] and costs were $9 million [15, 16].'), [
    '$12 million',
    '$9 million'
  ]);
  assert.deepEqual(raw('Call +1 212 555 0143 or (212) 555-0143 about the $500 fee.'), ['$500']);
  // a blank somebody has filled in
  assert.deepEqual(raw('The notice period is [30] days.'), ['30']);
});

// cells as Excel and Word put them on the clipboard
const rows = (lines) => lines.map((r) => r.join('\t')).join('\n');
const table = (text) => fromText('table.txt', text).blocks.filter((b) => b.cells);
const cells = (text) => table(text).map((b) => b.cells.map((c) => c.text));

test('an empty cell of a copied table keeps its place', () => {
  const fees = [
    ['Item', 'Budget', 'Paid', 'Open'],
    ['Counsel', '500', '', '500'],
    ['Experts', '300', '300', ''],
    ['Filing', '100', '100', ''],
    ['Total', '950', '400', '500']
  ];
  assert.deepEqual(cells(rows(fees)), fees);
  assert.deepEqual(titles(rows(fees)), ['The lines add up to 900, but "Total" says 950']);
});
test('a row with a long description belongs to the table', () => {
  const long =
    'Review of the disclosure schedules and of the credit agreement, with a memorandum about the consents that the lenders have to give';
  const costs = (total) =>
    rows([['Work', 'Fee'], [long, '$4,000'], ['Research', '$1,500'], ['Drafting', '$2,500'], ['Total', total]]);
  assert.equal(table(costs('$8,000')).length, 5);
  assert.deepEqual(titles(costs('$8,000')), []);
  assert.deepEqual(titles(costs('$8,500')), ['The lines add up to $8,000, but "Total" says $8,500']);
});
test('an empty row and a heading do not end a copied table', () => {
  const sheet = (total) => `Assets\t\nCash\t$200\nStock\t$300\n\nTotal assets\t$500\nLIABILITIES\nLoan\t$100\nTaxes\t$150\nTotal liabilities\t${total}`;
  assert.equal(new Set(table(sheet('$250')).map((b) => b.table)).size, 1);
  assert.deepEqual(titles(sheet('$250')), []);
  assert.deepEqual(titles(sheet('$260')), ['The lines add up to $250, but "Total liabilities" says $260']);
});
test('the names of new columns begin another table', () => {
  const two =
    rows([['Quarter', 'Fees'], ['Q1', '$100'], ['Q2', '$200']]) +
    '\n\n' +
    rows([['Quarter', 'Costs'], ['Q1', '$50'], ['Q2', '$60']]);
  assert.equal(new Set(table(two).map((b) => b.table)).size, 2);
});
test('an empty line behind every row is no empty row', () => {
  const lines = [
    '| Item | Fee |', '|---|---|', '| Counsel | $500 |', '| Experts | $300 |', '| Filing | $100 |', '| Total | $1,000 |'
  ];
  const title = ['The lines add up to $900, but "Total" says $1,000'];
  assert.deepEqual(titles(lines.join('\n')), title);
  assert.deepEqual(titles(lines.join('\n\n')), title);
  const tabs = lines.filter((l) => !l.includes('---')).map((l) => l.replace(/^\| | \|$/g, '').replaceAll(' | ', '\t'));
  assert.deepEqual(titles(tabs.join('\n')), title);
  assert.deepEqual(titles(tabs.join('\n\n')), title);
});
test('a tab behind the number of a paragraph makes no table', () => {
  const word = '4.1\tThe fee is $300 per hour.\n4.2\tFor 10 hours that is $3,500.\n(a)\tNotices must be in writing.';
  assert.deepEqual(table(word), []);
  assert.deepEqual(fromText('a.txt', word).blocks.map((b) => b.text), [
    '4.1 The fee is $300 per hour.',
    '4.2 For 10 hours that is $3,500.',
    '(a) Notices must be in writing.'
  ]);
});
test('several tabs in a row can be one border', () => {
  const typed = 'Rent\t\t\t$1,000\nElectricity\t$200\nWater\t\t\t$100\nTotal\t\t\t$1,400';
  assert.deepEqual(cells(typed)[1], ['Electricity', '$200']);
  assert.deepEqual(titles(typed), ['The lines add up to $1,300, but "Total" says $1,400']);
});

test('a clause begins on a line of its own', () => {
  const texts = (t) => fromText('a.txt', t).blocks.map((b) => b.text);
  assert.deepEqual(texts('4.1 The seller delivers the goods.\n4.2 The buyer pays them.'), [
    '4.1 The seller delivers the goods.',
    '4.2 The buyer pays them.'
  ]);
  assert.deepEqual(
    texts('The buyer pays the fee that is set out in Section\n4.2 Payment of this agreement.'),
    [
      'The buyer pays the fee that is set out in Section 4.2 Payment of this agreement.'
    ]
  );
  assert.deepEqual(
    texts('The buyer pays the fee\nPage 3 of 9\nwithin ten days.'),
    ['The buyer pays the fee within ten days.']
  );
});
test('a quoted passage is found where it stands', () => {
  const file = fromText('mail.txt', 'See below.\n> The fee is due within sixty (30) days.\nIs that right?');
  const [doubt] = examine([file]).doubts;
  assert.equal(doubt.exhibits[0].at, 'line 2');
  assert.ok(file.blocks.some((b) => b.text.includes(doubt.exhibits[0].quote)));
});
