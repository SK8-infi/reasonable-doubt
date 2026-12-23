// The script that measures how well a PDF is read has to count strictly.
import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, pageOf } from '../scripts/as-pdf.mjs';

const text = (s) => ({ at: s, text: s });
const row = (n, ...cells) => ({
  at: `row ${n}`,
  table: 't1',
  row: n,
  cells: cells.map((t) => ({ text: t })),
  text: cells.join(' | ')
});
const file = (...blocks) => ({ name: 'a', blocks, facts: {} });
const PAPER = file(
  text('Terms of payment'),
  text('The price is $500.'),
  row(1, 'Rent', '$900'),
  row(2, 'Rent', '$900'),
  row(3, 'Total', '')
);
const lost = (pdf) => {
  const { paragraphs, rows } = compare(PAPER, pdf, 'a.docx');
  return [paragraphs.lost.length, rows.lost.length];
};

test('the same text and the same rows are complete, whatever the spaces and dashes are', () => {
  const { paragraphs, rows, doubts } = compare(PAPER, PAPER, 'a.docx');
  assert.deepEqual([paragraphs.all, rows.all, doubts.lost, doubts.extra], [2, 2, [], []]); // "Total" alone is no row
  assert.deepEqual(lost(file(text('Terms  of payment'), text('Theprice is $500.'), ...PAPER.blocks.slice(2))), [0, 0]);
});
test('two paragraphs that come back as one are both lost, and so is one that was cut', () => {
  assert.deepEqual(lost(file(text('Terms of payment The price is $500.'), ...PAPER.blocks.slice(2))), [2, 0]);
  assert.deepEqual(
    lost(file(text('Terms of'), text('payment'), text('The price is $500.'), ...PAPER.blocks.slice(2))),
    [1, 0]
  );
});
test('a row that is there twice has to come back twice, and with the same cells', () => {
  assert.deepEqual(lost(file(...PAPER.blocks.slice(0, 3))), [0, 1]);
  assert.deepEqual(lost(file(...PAPER.blocks.slice(0, 2), row(1, 'Rent $900', ''), row(2, 'Rent', '$900'))), [0, 1]);
});
test('a paper is printed with its letters and its columns', () => {
  const html = pageOf([text('A < B & C'), row(1, 'Rent', '$900')], 'boxes', false);
  assert.match(
    html,
    /<p>A &lt; B &amp; C<\/p><table><tr><td>Rent<\/td><td style="text-align:right">\$900<\/td><\/tr><\/table>/
  );
});
