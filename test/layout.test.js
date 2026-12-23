import test from 'node:test';
import assert from 'node:assert/strict';
import { doubt } from '../src/index.js';
import { read } from '../src/read/index.js';
import { dice, line, pdf } from './helpers.js';
import { anyTable, blocks, cells, LOOKS, print, rule, say, texts } from './tables.js';

// ---- Tables come back cell by cell, however they are printed

const WAYS = {
  'on one page after the other': {},
  'with rows that go on over a page break': { cut: true },
  'with a heading on every page': { cut: true, head: 1 },
  'with centred cells': { middle: true }
};
for (const look of LOOKS)
  for (const [way, options] of Object.entries(WAYS))
    test(`100 random tables, printed with ${look}, ${way}`, async () => {
      for (let seed = 1; seed <= 100; seed++) {
        const { widths, rows } = anyTable(seed);
        assert.deepEqual(cells(await blocks(print(rows, { widths, look, ...options }))), rows, `table ${seed}`);
      }
    });

const BUDGET = [
  ['Item', '2025', '2026'],
  'Income',
  ['Rent', '$120,000', '$126,000'],
  ['Parking', '$8,000', '$8,400'],
  ['Total income', '$128,000', '$134,400'],
  null,
  'Costs',
  ['Insurance', '$14,500', '$15,100'],
  ['Repair of the roof and the other works that the landlord has to carry out', '$31,000', '$4,000'],
  ['Total costs', '$45,500', '$19,100']
];
const WIDTHS = [180, 80, 80];
/** The rows as they should come back: the lines of a cell are joined. */
const inOneLine = (rows) => rows.map((r) => r.map((c) => c.replace(/\n/g, ' ')));
/** The rows as they should come back: a title stands in the first column, and empty rows are gone. */
const whole = (rows) => rows.filter(Boolean).map((r) => (typeof r === 'string' ? [r, '', ''] : r));

for (const look of LOOKS)
  test(`titles and empty rows inside a table, with ${look}, wherever the page ends`, async () => {
    for (let y = 740; y > 100; y -= 6) {
      const all = (await blocks(print(BUDGET, { widths: WIDTHS, look, y }))).filter((b) => b.cells);
      assert.deepEqual(cells(all), whole(BUDGET), `from ${y}`);
      assert.deepEqual(new Set(all.map((b) => b.table)).size, 1, `one table, from ${y}`);
    }
  });
test('an empty row counts, so that the address of a row is the one on the page', async () => {
  const all = (await blocks(print(BUDGET, { widths: WIDTHS, look: 'boxes' }))).filter((b) => b.cells);
  assert.deepEqual(all.map((b) => b.row), [1, 2, 3, 4, 5, 7, 8, 9, 10]);
  assert.equal(all[5].at, 'page 1, table 1, row 7');
});
test('the same heading below a total begins another table', async () => {
  const rows = [
    ...[['Item', 'Amount'], ['Rent', '$100'], ['Parking', '$20'], ['Total', '$120']],
    ...[['Item', 'Amount'], ['Water', '$30'], ['Heating', '$40'], ['Total', '$70']]
  ];
  for (const look of LOOKS) {
    const all = await blocks(print(rows, { widths: [150, 80], look }));
    assert.deepEqual(cells(all), rows, look);
    assert.deepEqual(
      all.map((b) => `${b.table} ${b.row}`),
      ['p1 1', 'p1 2', 'p1 3', 'p1 4', 'p2 1', 'p2 2', 'p2 3', 'p2 4'],
      look
    );
  }
});
test('a wrong total is found in a table that goes on over a page break', async () => {
  // $47,800 in all
  const items = Array.from({ length: 40 }, (_, i) => [`Item number ${i + 1}`, `$${1000 + 10 * i}.00`]);
  for (const look of LOOKS) {
    const pages = print([['Item', 'Amount'], ...items, ['Total', '$47890.00']], { widths: [150, 80], look, head: 1 });
    assert.equal(pages.length, 2);
    const { doubts } = await doubt([await read('budget.pdf', pdf(pages))]);
    assert.equal(doubts.length, 1, look);
    assert.equal(doubts[0].gap, 90, look);
    const [total, first] = doubts[0].exhibits;
    assert.deepEqual([total.at, first.at], ['page 2, table 1, row 42', 'page 1, table 1, row 2'], look);
  }
});

// ---- Cells

test('a "$" or a ")" at a place of its own belongs to its figure', async () => {
  const row = (y, name, sign, figure, end = '') =>
    say(40, y, name) +
    (sign && say(200, y, sign)) +
    say(260 - 5 * figure.length, y, figure) +
    (end && say(261, y, end));
  const page =
    row(700, 'Income', '$', '1,250') +
    row(686, 'Rent', '', '(400', ')') +
    row(672, 'Water', '', '(50', ')') +
    row(658, 'Net', '$', '800');
  assert.deepEqual(cells(await blocks([page])), [
    ['Income', '$1,250'],
    ['Rent', '(400)'],
    ['Water', '(50)'],
    ['Net', '$800']
  ]);
});
test('columns that nearly touch each other are told apart by the lines around them', async () => {
  const rows = [
    ['Insurance of the building', '4,100'],
    ['Rent', '12,000'],
    ['Repair of roof and walls', '900']
  ];
  const at = (x) => rows.map(([a, b], i) => say(40, 700 - 14 * i, a) + say(x, 700 - 14 * i, b)).join('');
  // 10 points behind the longest name, less than two letters high
  assert.deepEqual(cells(await blocks([at(175)])), rows);
});
test('a heading over two columns, and a cell over several rows', async () => {
  const y = [700, 684, 668, 652];
  const page =
    y.map((v) => rule(40, v, 340, v)).join('') +
    [40, 160, 340].map((x) => rule(x, 700, x, 652)).join('') +
    rule(250, 684, 250, 652) + // the heading has no line in the middle
    say(45, 689, 'Party') +
    say(165, 689, 'Share of the costs') +
    say(45, 673, 'Buyer') +
    say(165, 673, '60%') +
    say(255, 673, '$600') +
    say(45, 657, 'Seller') +
    say(165, 657, '40%') +
    say(255, 657, '$400');
  assert.deepEqual(cells(await blocks([page])), [
    ['Party', 'Share of the costs', ''],
    ['Buyer', '60%', '$600'],
    ['Seller', '40%', '$400']
  ]);
});

// ---- What is no table

test('two tables of the same width under each other stay two, with or without text between them', async () => {
  const [deal, plan] = [
    [['Field', 'Detail'], ['Buyer', 'Alder LLC'], ['Price', '$5,000,000']],
    [['Quarter', 'Base', 'High', 'Low'], ['Q1 2026', '780', '920', '610'], ['Q2 2026', '1,180', '1,410', '890']]
  ];
  for (const between of ['', 'Subscribers in thousands:']) {
    const [above] = print(deal, { widths: [120, 200], look: 'pieces' });
    const [below] = print(plan, { widths: [140, 60, 60, 60], look: 'pieces', y: 640 });
    const all = await blocks([above + say(40, 655, between) + below]);
    assert.deepEqual(cells(all), [...deal, ...plan], between);
    assert.deepEqual(all.filter((b) => !b.cells).map((b) => b.text), between ? [between] : []);
  }
});
test('a title right above a heading without a line is no part of it', async () => {
  const rows = [['Paper', 'Should be'], ['$740M', '$752M'], ['$98,020', '$110,500'], ['$1,050,000', '$1,042,500']];
  const [page] = print(rows, { widths: [160, 100], look: 'pieces' });
  const open = page.split('\n').filter((l) => !/ 740 m /.test(l)).join('\n'); // no line above the heading
  const all = await blocks([say(45, 749, 'Two more') + open]);
  assert.deepEqual([all[0].text, cells(all)], ['Two more', rows]);
});
test('the last row, alone on a page, has the distances of the rows before it', async () => {
  const deals = Array.from({ length: 9 }, (_, i) => [
    `${i + 1}`,
    `Licence of the patents and of the know-how for product ${i + 1}, worldwide`,
    `$${60 + i} million`,
    `Royalties fall by half once a competing product has ${i + 20}% of the market in the country`
  ]);
  const summary = ['All', 'Nine\ndeals', 'Mean:\n$64\nmillion', 'With a fall:\nnine of nine\nWithout:\nnone'];
  const rows = [['No.', 'Deal', 'Payment', 'Terms'], ...deals, summary];
  for (let low = 60; low < 420; low += 12) {
    const pages = print(rows, { widths: [40, 130, 90, 140], look: 'space', low, cut: true });
    if (!pages.at(-1).includes('(All)')) continue; // nobody could tell that a lone "none" belongs to it
    assert.deepEqual(cells(await blocks(pages)), inOneLine(rows), `down to ${low}`);
  }
});
test('few rows with many lines each are told apart by their distances', async () => {
  const gap = (what) =>
    `No procedure for ${what} was written down or used before the inquiry began in March, and nobody asked for one ` +
    'in the three audits before it, although the auditors had named this risk each time';
  const step = (what) =>
    `Write a procedure for ${what}, train everybody who works with it, and test it twice a year. Owner:\nthe head of ` +
    'compliance, who reports to the board and answers for every delay. Money:\n$40,000 for the first year, then half ' +
    'of it, which the audit committee has already approved';
  const rows = ['new suppliers', 'gifts and travel', 'payments abroad', 'complaints'].map((what, i) => [
    `${i + 1}. Rules for ${what}`,
    gap(what),
    step(what)
  ]);
  assert.deepEqual(cells(await blocks(print(rows, { widths: [100, 130, 130], look: 'space' }))), inOneLine(rows));
});
test('two long rows that nearly touch each other are told apart by their figures', async () => {
  const text = (n) =>
    `Tenant ${n} pays for the repair of the roof, of the lift and of all pipes that run through a unit, and gives ` +
    'notice of every fault that it finds there.\nException:\nnormal wear';
  const rows = Array.from({ length: 6 }, (_, i) => [`${i + 1}A`, text(i + 1), `$1,${i + 1}00`]);
  const at = { widths: [40, 120, 80], look: 'space' };
  const [above] = print(rows.slice(0, 2), at);
  const last = Math.min(...[...above.matchAll(/ (\d+) Tm/g)].map((m) => +m[1]));
  const [below, ...more] = print(rows.slice(2), { ...at, y: last + 0.7 }); // 12.3 points further, in a cell 12
  assert.deepEqual(cells(await blocks([above + below, ...more])), inOneLine(rows));
});
/** A page with these lines, 12 points apart or as far as `step` says. */
const typed = (lines, step = 12) => lines.map((t, i) => say(40, 740 - step * i, t)).join('');
const TERMS = [
  'The Buyer shall pay the price within ten days after the closing, and the Seller shall hand over',
  'all keys and papers on the same day. Each party bears the costs of its own advisers, and the fee',
  'of the escrow agent is shared in equal parts between the two parties, whatever the result may be',
  'of the audit that follows the closing. The rest of this agreement stays as it is after that day.'
];
test('the lines of a form are paragraphs of their own, however alike their distances are', async () => {
  const form = ['Quarter Covered: Q2', 'Report Date: June 1', 'Shipping Method: Air', 'Delivery Point: Oslo'];
  const all = [
    ...form,
    'Prepared By: Ann Lee',
    'Checked By: Bo Berg',
    'Unit Price: $1,200',
    'Units: 14',
    'Notes: none'
  ];
  const text = [...TERMS, 'No other terms apply.'];
  assert.deepEqual(await texts([typed(text), typed(all, 19)]), [text.join(' '), ...all]);
});
test('at the top of a page only the text tells whether the paragraph above goes on', async () => {
  const ended = TERMS.at(-1);
  const open = 'of the audit, or when either of the two parties ends this agreement before that day under Article';
  const loud = 'WITHOUT ANY WARRANTY OF ANY KIND BY THE SELLER OR BY ANY OTHER PERSON THAT ACTS FOR IT, WHETHER';
  const cases = [
    [ended, 'The keys of the garage are handed over later.', 1],
    [ended, '"Fee" means the fee of the escrow agent.', 2],
    [ended, '10.4 Duration. This clause ends after two years.', 2],
    [ended, 'TABLE OF CONTENTS', 2],
    [open, '13.4 or under the law of the State.', 1],
    [open, 'Section 13.2: Termination by the Buyer', 2],
    [open, 'Step 6: Comparison of the two prices', 2],
    [loud, 'EXPRESS OR IMPLIED.', 1],
    [loud, 'Notices go to the address below.', 2]
  ];
  for (const [last, next, n] of cases)
    assert.equal((await texts([typed([...TERMS.slice(0, 3), last]), typed([next])])).length, n, next);
});
test('a number that ends a sentence in the last line of a page, or in the first, is no page number', async () => {
  const open = [
    ...TERMS.slice(0, 2),
    'of the escrow agent, unless this agreement ends before that day in accordance with this Article'
  ];
  const next = ['Section 13.2: Notices', 'All notices are sent by registered mail.'];
  for (const pages of [[[...open, '13.'], next], [open, ['13.', '', ...next]]]) {
    const [first] = await texts(pages.map((p) => typed(p)));
    assert.ok(first.endsWith('with this Article 13.'), first.slice(-40));
  }
  const pages = [typed([...open, '13.']) + say(300, 40, '12'), typed(next) + say(300, 40, '13')];
  assert.ok((await texts(pages)).every((t) => !/ 1[23]$/.test(t))); // these are page numbers
});
test('"Appendix B" and "Attachment 2" begin a paragraph at the top of a page, as "Exhibit A" does', async () => {
  const list = ['Exhibit A: Map of the site', 'Appendix B: Names of the owners', 'Attachment 2: Form of the notice'];
  assert.deepEqual(await texts(list.map((t) => say(40, 740, t))), list);
});
test('notes below a table and a box around a paragraph are no rows', async () => {
  const table = print([['Item', 'Amount'], ['Rent', '$100'], ['Parking', '$20'], ['Total', '$120']], {
    widths: [150, 80],
    look: 'boxes'
  })[0];
  const box = rule(40, 560, 400, 560) + rule(40, 500, 400, 500) + rule(40, 560, 40, 500) + rule(400, 560, 400, 500);
  const all = await blocks(
    [
      table +
        say(40, 640, '* Not audited. The figures come from the management accounts.') +
        box +
        say(50, 540, 'This box holds a notice that the parties have to read before') +
        say(50, 528, 'they sign the agreement.')
    ]
  );
  assert.equal(all.filter((b) => b.cells).length, 4);
  assert.deepEqual(all.filter((b) => !b.cells).map((b) => b.text), [
    '* Not audited. The figures come from the management accounts.',
    'This box holds a notice that the parties have to read before they sign the agreement.'
  ]);
});
test('lines that divide a page make no table: each box is read on its own', async () => {
  const side = (x, name) =>
    Array
      .from({ length: 45 }, (_, i) => say(x, 730 - 14 * i, `${name} column, line number ${i + 1} of the leaflet`))
      .join('');
  const frame =
    [745, 90].map((y) => rule(30, y, 580, y)).join('') +
    [30, 305, 580].map((x) => rule(x, 90, x, 745)).join('');
  const all = await blocks([frame + side(40, 'Left') + side(315, 'Right')]);
  assert.ok(all.every((b) => !b.cells));
  const text = all.map((b) => b.text).join(' ');
  assert.ok(text.lastIndexOf('Left column') < text.indexOf('Right column'));
});
test('a margin line down the page parts no cells, as on a legal pad or on the paper of a court', async () => {
  const margin = [62, 65].map((x) => rule(x, 20, x, 780)).join('');
  const edges = [760, 400, 60].map((y) => rule(20, y, 590, y)).join('');
  const terms = [
    'The buyer pays the price in three parts, each within ten days after delivery.',
    'The seller keeps the goods insured until the buyer has taken them over.',
    'Either party may end this agreement with a notice of ninety days.'
  ];
  const rows = [['Item', 'Amount'], ['Rent', '$100'], ['Parking', '$20'], ['Total', '$120']];
  const [table] = print(rows, { widths: [150, 80], look: 'boxes', x: 80, y: 380 });
  const all = await blocks([margin + edges + terms.map((t, i) => say(80, 720 - 40 * i, t)).join('') + table]);
  assert.deepEqual(all.filter((b) => !b.cells).map((b) => b.text), terms);
  assert.deepEqual(cells(all), rows);
});
test('a column stays a column on a page where it is empty', async () => {
  // Below the page break stand many rows, a single one, or a few with many lines.
  for (const [count, named, lines, width] of [[44, 22, 2, 25], [24, 23, 2, 25], [8, 5, 10, 100]]) {
    const terms = Array.from({ length: lines }, (_, i) => `line ${i + 1} of the terms`).join('\n');
    const rows = Array.from({ length: count }, (_, i) => [i < named ? `${i + 1}` : '', terms, `$${100 + i}`]);
    const pages = print(rows, { widths: [width, 200, 80], look: 'boxes', y: 770, low: 20 });
    assert.equal(pages.length, 2);
    assert.deepEqual(cells(await blocks(pages)), inOneLine(rows));
  }
});

// ---- Paragraphs

test('the lines below a contract stay lines of their own', async () => {
  const page =
    say(72, 700, 'IN WITNESS WHEREOF, the parties have signed this agreement on the date that is written above.') +
    say(72, 672, 'By: ______________________') +
    say(72, 660, 'Name: Ann Example') +
    say(72, 648, 'Title: Director') +
    say(72, 620, 'EXHIBIT C') +
    say(72, 608, 'Form of the promissory note');
  assert.deepEqual(await texts([page]), [
    'IN WITNESS WHEREOF, the parties have signed this agreement on the date that is written above.',
    'By: ______________________',
    'Name: Ann Example',
    'Title: Director',
    'EXHIBIT C',
    'Form of the promissory note'
  ]);
});
test('a hyphen at the end of a line cuts a word or belongs to it', async () => {
  const lines = [
    'The agreement about the long-term lease of the premises can only be changed by another agree-',
    'ment in writing. The parties have agreed on a long-',
    'term lease because the invest-',
    'ment takes ten years.'
  ];
  const [text] = await texts([lines.map((t, i) => line(72, 700 - 12 * i, t)).join('')]);
  assert.match(text, /by another agreement in writing/);
  assert.match(text, /on a long-term lease/);
  assert.match(text, /the investment takes ten years/);
});

// ---- Numbers of the lines

const HEARING = [
  'Q.  Please state your name.',
  'A.  My name is Ann Example.',
  'Q.  When did you receive the money?',
  'A.  I received it on March 3, 2024. It came by wire from the',
  'account of the company.',
  'Q.  Did you return any part of it?',
  'A.  No, I did not.'
];
const SAID = [...HEARING.slice(0, 3), `${HEARING[3]} ${HEARING[4]}`, ...HEARING.slice(5)].map((t) =>
  t.replace('  ', ' '));
const fill = (lines, n) => [...lines, ...Array(n).fill('')].slice(0, n);
const places = (all) => all.map((b) => `${b.at.replace('page ', 'p')} | ${b.text}`);

/** Lines with their numbers beside them. `digits` draws every digit on its own. */
function numbered(lines, { first = 1, by = 1, x = 90, step = 24, digits = false } = {}) {
  let page = '';
  lines.forEach((text, i) => {
    const [n, y] = [String(first + i), 700 - step * i];
    const at = x - 5 * n.length;
    if (text) page += say(x + 25, y, text);
    if ((first + i) % by) return;
    page += digits ? [...n].map((d, k) => say(at + 5 * k, y, d)).join('') : say(at, y, n);
  });
  return page;
}

test('the lines of a hearing are cited by page and line, as courts do', async () => {
  const at = [1, 2, 3, 4, 6, 7];
  for (const digits of [false, true]) {
    const page = numbered(fill(HEARING, 25), { digits });
    const all = await blocks([page + say(300, 50, '11'), page + say(300, 50, '12')]);
    assert.deepEqual(places(all), [1, 2].flatMap((p) => SAID.map((t, i) => `p${p}, line ${at[i]} | ${t}`)));
  }
});
test('the paper of a court, with a double line beside the numbers, is recognized on a single page', async () => {
  const page = numbered(fill(HEARING, 28)) + [95, 98, 560].map((x) => rule(x, 30, x, 770)).join('');
  const all = places(await blocks([page]));
  assert.deepEqual(all.slice(0, 2), [
    'p1, line 1 | Q. Please state your name.',
    'p1, line 2 | A. My name is Ann Example.'
  ]);
});
test('a draft may count on from page to page, and may number only every fifth line', async () => {
  const text = Array.from({ length: 5 }, () => HEARING).flat(); // 35 lines
  const said = Array.from({ length: 5 }, () => SAID).flat();
  const draft = (by) => [
    numbered(text.slice(0, 28), { by, step: 14 }),
    numbered(text.slice(28), { by, first: 29, step: 14 })
  ];
  const every = await blocks(draft(1));
  assert.deepEqual(every.map((b) => b.text), said);
  assert.equal(every.at(-1).at, 'page 2, line 35');
  const fifth = await blocks(draft(5)); // here the lines in between would have to be guessed
  assert.deepEqual(fifth.map((b) => b.text), said);
  assert.equal(fifth.at(-1).at, 'page 2, paragraph 6');
});
test('four small pages on one sheet lose their numbers too', async () => {
  const lines = fill(HEARING.map((t) => t.slice(0, 40)), 25);
  const all = await blocks([numbered(lines, { x: 60, step: 12 }) + numbered(lines, { x: 340, step: 12 })]);
  assert.equal(all.map((b) => b.text).join(' ').replace(/March 3, 2024/g, '').replace(/\D/g, ''), '');
  assert.ok(all.every((b) => /paragraph/.test(b.at)), 'a line number would be there twice');
});
test('a table that counts its rows keeps the numbers', async () => {
  const items = Array.from({ length: 60 }, (_, i) => [`${i + 1}`, `Item ${i + 1}`, `$${100 + i}`]);
  const rows = [['No.', 'Item', 'Amount'], ...items];
  for (const look of LOOKS)
    for (const head of [0, 1])
      assert.deepEqual(cells(await blocks(print(rows, { widths: [40, 200, 80], look, head }))), rows, look);
});
test('so does a table whose heading stands to the left of its numbers', async () => {
  const wells = (from) =>
    Array.from({ length: 24 }, (_, i) => {
      const [n, y] = [String(from + i), 690 - 24 * i];
      return say(68 - 5 * n.length, y, n) + say(82, y, `Dusty Creek ${n}`) + say(200, y, `${5000 + 10 * i}`);
    }).join('');
  const heading = say(43, 714, 'Well') + say(82, 714, 'Name') + say(200, 714, 'Depth');
  const all = cells(await blocks([heading + wells(1), wells(25)]));
  assert.deepEqual(all.slice(1).map((c) => c[0]), Array.from({ length: 48 }, (_, i) => String(i + 1)));
});
test('and one whose heading stands far above them, over a title', async () => {
  const task = (i) => [
    `${i + 1}`,
    `Task ${i + 1}`,
    i % 9 ? 'Associate' : 'Partner and associate, or one of them',
    '$300'
  ];
  const rows = [
    ['No.', 'Task', 'Who', 'Fee'],
    'Part one',
    null,
    null,
    ...Array.from({ length: 55 }, (_, i) => task(i))
  ];
  const back = cells(await blocks(print(rows, { widths: [40, 90, 120, 60], look: 'space', pad: 3 })));
  assert.deepEqual(back.filter((c) => /^Task/.test(c[1])).map((c) => c[0]), rows.slice(4).map((r) => r[0]));
});
test('numbers on a single page can be anything', async () => {
  const all = await blocks([numbered(fill(HEARING, 25))]);
  assert.equal(all[0].text, '1 Q. Please state your name.');
});

// ---- Whatever is on the page

test('no letter gets lost or doubled, wherever text and lines stand', async () => {
  const letters = (text) => [...text.replace(/[^\p{L}\p{N}]/gu, '')].sort().join('');
  const words = [
    'rent of the', 'Tenant shall', '$1,200 a month', 'by-law agree-', 'ment (a)', 'Section 4', 'Total', 'Name: ____',
    '3/4/2025 —'
  ];
  for (let seed = 1; seed <= 300; seed++) {
    const next = dice(seed);
    const pick = (n) => Math.floor(next() * n);
    const grid = [1, 4, 12][pick(3)]; // places that agree look like columns
    const at = (max) => grid * pick(max / grid);
    const said = new Map(
      Array.from({ length: 1 + pick(140) }, (_, i) => [
        `${at(560)} ${at(760)}`,
        `${words[pick(words.length)]} no. ${i}`
      ])
    );
    const drawn = Array.from({ length: pick(80) }, () => {
      const [x, y] = [at(600), at(780)];
      return next() < 0.5 ? rule(x, y, x, at(780)) : rule(x, y, at(600), y);
    });
    const page = [...said].map(([place, text]) => say(...place.split(' '), text));
    const back = await texts([page.join('') + drawn.join('')]);
    assert.equal(letters(back.join('')), letters([...said.values()].join('')), `page ${seed}`);
  }
});

// ---- Time

test('a page with thousands of lines and words is read in a moment', async () => {
  const dots = Array.from({ length: 6000 }, (_, i) =>
    rule(40 + (i % 97) * 5, 60 + (i % 131) * 5, 44 + (i % 97) * 5, 60 + (i % 131) * 5));
  const words = Array.from({ length: 4000 }, (_, i) => say(40 + (i % 20) * 26, 740 - 3.4 * Math.floor(i / 20), 'word'));
  const start = performance.now();
  await blocks([dots.join('') + words.join('')]);
  assert.ok(performance.now() - start < 4000);
});
