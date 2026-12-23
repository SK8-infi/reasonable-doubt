// Prints tables as PDF pages, for the tests of the reader. A PDF has no tables. It has text at places, and sometimes
// drawn lines.
import { read } from '../src/read/index.js';
import { dice, line, pdf } from './helpers.js';

/** With a box around every cell, with lines between the rows, in one stroke or cell by cell, and without any lines. */
export const LOOKS = ['boxes', 'lines', 'pieces', 'space'];
const STEP = 12; // from line to line in a cell, with letters 10 high and 5 wide
export const rule = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S\n`;
export const say = (x, y, text) => line(x, y, text.replace(/[()]/g, (c) => `\\${c}`));

export const blocks = async (pages) => (await read('a.pdf', pdf(pages))).blocks;
export const texts = async (pages) => (await blocks(pages)).map((b) => b.text);
export const cells = (all) => all.filter((b) => b.cells).map((b) => b.cells.map((c) => c.text));

function wrap(text, width) {
  if (text.includes('\n')) return text.split('\n').flatMap((part) => wrap(part, width));
  const out = [];
  for (const word of text.split(' '))
    if (out.length && 5 * (out.at(-1).length + 1 + word.length) <= width) out[out.length - 1] += ` ${word}`;
    else out.push(word);
  return out;
}

/**
 * Prints the rows of a table and returns its pages. A row is a list of cells, a title that runs over all columns, or
 * null for an empty row. A cell can hold line breaks. `head` rows are printed again on every page, `cut` lets a page
 * end inside a row, and `middle` puts the text of a cell in the middle of its height.
 */
export function print(
  rows,
  { widths, look, x = 40, y = 740, low = 60, pad = 5, head = 0, cut = false, middle = false }
) {
  const pages = [];
  const sides = widths.reduce((all, w) => [...all, all.at(-1) + w], [x]);
  const end = sides.at(-1);
  let page = '';
  let top = y;
  const draw = (own, title, from, count, size) => {
    const ends = look === 'pieces' && !title ? sides : [x, end];
    const level = (at) => ends.slice(1).map((to, k) => rule(ends[k], at, to, at)).join('');
    const last = from + count === size;
    const height = count * STEP + (last ? 2 * pad - 2 : pad);
    own.forEach((lines, k) => {
      const drop = middle ? Math.floor((size - lines.length) / 2) : 0;
      lines.forEach((text, i) => {
        const at = i + drop - from;
        if (at >= 0 && at < count) page += say(sides[k] + pad, top - pad - 8 - at * STEP, text);
      });
    });
    if (look !== 'space' && !from) page += level(top);
    if (look !== 'space' && last) page += level(top - height);
    if (look === 'boxes') for (const at of title ? [x, end] : sides) page += rule(at, top, at, top - height);
    top -= height;
  };
  const put = (row) => {
    const title = typeof row === 'string';
    const own = title
      ? [wrap(row, end - x - 2 * pad)]
      : widths.map((w, k) => (row?.[k] ? wrap(row[k], w - 2 * pad) : []));
    const size = Math.max(1, ...own.map((c) => c.length));
    for (let from = 0; from < size;) {
      const room = Math.max(0, Math.floor((top - low - 2 * pad) / STEP));
      const count = cut ? Math.min(size - from, room) : room < size ? 0 : size;
      if (count) draw(own, title, from, count, size);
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

const WORDS = [
  ...['rent', 'parking', 'service', 'charge', 'insurance', 'deposit', 'legal', 'costs', 'repair', 'of', 'the', 'roof'],
  ...['annual', 'escrow', 'account', 'senior', 'notes', 'due', 'under', 'section', 'and', 'interest', 'on', 'late']
];

/** A table with two to five columns: figures or dates behind the first one, and after them also text. */
export function anyTable(seed) {
  const next = dice(seed);
  const pick = (n) => Math.floor(next() * n);
  const words = (n) => {
    const text = Array.from({ length: n }, () => WORDS[pick(WORDS.length)]).join(' ');
    return text[0].toUpperCase() + text.slice(1);
  };
  const fill = [
    () => `$${(1000 + pick(9e6)).toLocaleString('en-US')}`,
    () => `${(100 * next()).toFixed(1)}%`,
    () => `${1 + pick(12)}/${1 + pick(28)}/202${pick(10)}`,
    () => words(1 + pick(14))
  ];
  const kinds = [pick(3), ...Array.from({ length: pick(4) }, () => pick(4))];
  const widths = [150, ...kinds.map((k) => (k === 3 ? 130 : 75))];
  const rows = [['Item', ...kinds.map((k, i) => `${['Amount', 'Share', 'Date', 'Note'][k]} ${i + 1}`)]];
  for (let i = 0, n = 4 + pick(20); i < n; i++)
    rows.push([words(1 + pick(6)), ...kinds.map((k, i) => (i && next() < 0.1 ? '' : fill[k]()))]);
  return { widths, rows };
}
