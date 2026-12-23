import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from '../src/read/index.js';
import { dice, line, pdf } from './helpers.js';

// A PDF has no tables. It has text at places, and sometimes drawn lines. Here tables are printed in three looks and have
// to come back cell by cell: with a box around every cell, with lines only between the rows, and without any lines.
const LOOKS = ['boxes', 'lines', 'space'];
const STEP = 12; // from line to line in a cell, with letters 10 high and 5 wide
const rule = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S\n`;
const say = (x, y, text) => line(x, y, text.replace(/[()]/g, (c) => `\\${c}`));

function wrap(text, width) {
  const out = [];
  for (const word of text.split(' '))
    if (out.length && 5 * (out.at(-1).length + 1 + word.length) <= width) out[out.length - 1] += ` ${word}`;
    else out.push(word);
  return out;
}

/**
 * Prints the rows of a table and returns its pages. A row is a list of cells, a title that runs over all columns, or
 * null for an empty row. `head` rows are printed again on every page, `cut` lets a page end inside a row, and `middle`
 * puts the text of a cell in the middle of its height.
 */
function print(rows, { widths, look, x = 40, y = 740, low = 60, pad = 5, head = 0, cut = false, middle = false, above = '' }) {
  const pages = [];
  const sides = widths.reduce((all, w) => [...all, all.at(-1) + w], [x]);
  const end = sides.at(-1);
  let page = above;
  let top = y;
  const draw = (cells, title, from, count, size) => {
    const last = from + count === size;
    const height = count * STEP + (last ? 2 * pad - 2 : pad);
    cells.forEach((own, k) => {
      const drop = middle ? Math.max(0, Math.floor((size - own.length) / 2)) : 0;
      own.forEach((text, i) => {
        const at = i + drop - from;
        if (at >= 0 && at < count) page += say(sides[k] + pad, top - pad - 8 - at * STEP, text);
      });
    });
    if (look !== 'space' && !from) page += rule(x, top, end, top);
    if (look !== 'space' && last) page += rule(x, top - height, end, top - height);
    if (look === 'boxes') for (const at of title ? [x, end] : sides) page += rule(at, top, at, top - height);
    top -= height;
  };
  const put = (row) => {
    const title = typeof row === 'string';
    let cells = widths.map((w, k) => (row?.[k] && !title ? wrap(row[k], w - 2 * pad) : []));
    if (title) cells = [wrap(row, end - x - 2 * pad)];
    const size = Math.max(1, ...cells.map((c) => c.length));
    for (let from = 0; from < size;) {
      const room = Math.max(0, Math.floor((top - low - 2 * pad) / STEP));
      const count = cut ? Math.min(size - from, room) : room < size ? 0 : size;
      if (count) draw(cells, title, from, count, size);
      from += count;
      if (from === size) break;
      pages.push(page);
      page = '';
      top = 740;
      rows.slice(0, head).forEach(put);
    }
  };
  rows.forEach(put);
  return [...pages, page];
}
const back = async (pages) => (await read('a.pdf', pdf(pages))).blocks;
const cellsOf = (blocks) => blocks.filter((b) => b.cells).map((b) => b.cells.map((c) => c.text));
/** What should come back: a title stands in the first column, and empty rows are gone. */
const whole = (rows, widths) => rows.filter(Boolean).map((r) => (typeof r === 'string' ? [r, ...widths.slice(1).map(() => '')] : r));

const WORDS =
  'rent parking service charge insurance deposit legal costs repair of the roof annual escrow account senior notes due under section and interest on late payment'.split(' ');
function anyTable(seed) {
  const next = dice(seed);
  const pick = (n) => Math.floor(next() * n);
  const words = (n) => {
    const text = Array.from({ length: n }, () => WORDS[pick(WORDS.length)]).join(' ');
    return text[0].toUpperCase() + text.slice(1);
  };
  const kinds = Array.from({ length: 2 + pick(3) }, () => pick(4));
  const fill = [
    () => `$${(1000 + pick(9e6)).toLocaleString('en-US')}`,
    () => `${(100 * next()).toFixed(1)}%`,
    () => `${1 + pick(12)}/${1 + pick(28)}/202${pick(10)}`,
    () => words(1 + pick(14))
  ];
  const widths = [150, ...kinds.map((k) => (k === 3 ? 130 : 75))];
  const rows = [['Item', ...kinds.map((k, i) => `${['Amount', 'Share', 'Date', 'Note'][k]} ${i + 1}`)]];
  for (let i = 0, n = 4 + pick(20); i < n; i++)
    rows.push([words(1 + pick(6)), ...kinds.map((k) => (next() < 0.1 ? '' : fill[k]()))]);
  return { widths, rows };
}

export { anyTable, back, cellsOf, LOOKS, print, whole };
