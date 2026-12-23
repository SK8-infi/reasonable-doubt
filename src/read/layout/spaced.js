// Tables that show their columns only by empty space.
import { alike, columnsOf, split, strips } from './columns.js';
import { isFigure, isRow } from './line.js';
import { rowsOf, widths } from './rows.js';

/** Does the text of a line only go on in the cells of the line above it? */
export const under = (line, above) => line.cells.every((c) => above.cells.some((o) => Math.abs(o.x - c.x) < 2));

/**
 * The lines that come next, as far as they may be one table: { lines, first }. The text of a cell can go on in a line
 * that stands alone. If not, it may be a title. A wide gap may be the end.
 */
function ahead(items, start, usual, tight) {
  const lines = [];
  for (let k = start; k < items.length && !items[k].bands && lines.length < 8; k++) {
    const step = items[k - 1].y - items[k].y;
    const on = under(items[k], items[k - 1]) && step < tight + 0.8;
    if (lines.some(isRow) && (step > 1.25 * usual || (items[k].cells.length === 1 && !on))) break;
    lines.push(items[k]);
  }
  return { lines, first: lines.find(isRow) };
}

/** A single row with a figure, and the lines in which its cells go on. How many lines are that? */
function singleRow(lines) {
  if (!/[$€£₹%]|\d[\d,.]*$/.test(lines[0].text)) return 0;
  const [first, second] = lines[0].cells;
  const goesOn = (l) => under(l, lines[0]) && (l.x > first.x + 2 || l.cells[0].end < second.x - 0.5 * l.size);
  let n = 1;
  while (n < lines.length && goesOn(lines[n]) && lines[n - 1].y - lines[n].y < 1.7 * lines[n].size) n++;
  return n;
}

/** How many lines from here on form a table without drawn lines? */
function lengthOf(items, start) {
  if (!isRow(items[start])) return 0;
  const lines = [items[start]];
  const free = (line) => strips([...lines.filter((l) => !l.title), line], 0.5 * items[start].size).length;
  const steps = []; // from line to line, sorted
  let rows = 1;
  let good = 1; // how many of the lines are sure to belong to the table
  let idle = 0; // lines since the last row that do not just go on in the same column
  for (let i = start + 1; i < items.length && idle < 12; i++) {
    const l = items[i];
    const prev = items[i - 1];
    const step = prev.y - l.y;
    const usual = steps[steps.length >> 1] ?? 0;
    const tight = steps[Math.floor(0.05 * steps.length)];
    if (l.bands || prev.bands || step < 0 || step > Math.max(3.2 * l.size, 2.6 * usual)) break;
    const alone = l.cells.length === 1;
    const empty = step > 3.2 * l.size; // as if an empty row stood here
    if (empty && rows < 2) break;
    steps.push(step);
    steps.sort((a, b) => a - b);
    // Another table can follow closely. A wider gap shows where it may begin.
    if (step > 1.25 * usual && rows > 1) {
      const next = ahead(items, alone ? i + 1 : i, usual, tight);
      // After an empty row a table goes on with figures. A new one begins with a heading.
      if (empty && !next.first?.cells.some((c) => isFigure(c.text))) break;
      if (next.first && !alike([{ lines: lines.slice(-40), walls: [] }], [{ lines: next.lines, walls: [] }])) break;
    }
    if (!free(l)) {
      // A heading or a note inside the table runs over its columns. Right below it the rows go on.
      let k = i + 1;
      while (k < i + 5 && items[k] && !items[k].bands && !(isRow(items[k]) && free(items[k]))) k++;
      if (k === i + 5 || !items[k] || items[k].bands) break;
      const close = items.slice(i, k + 1).every((x, j) => items[i + j - 1].y - x.y < 1.25 * usual);
      if (!close && (k > i + 1 || !alone)) break;
      l.title = true;
    }
    lines.push(l);
    if (isRow(l)) {
      rows++;
      good = lines.length;
      idle = 0;
    } else if (!alone || !under(l, prev) || step > 1.1 * usual) idle++;
  }
  if (rows < 2) return singleRow(lines);
  // Lines below the last row belong to it only if its text goes on in them.
  const columns = columnsOf([{ lines: lines.slice(0, good), walls: [] }]);
  const cut = lines.map((l) => split(l, columns, []));
  let n = 0;
  for (const r of rowsOf(cut, widths(cut, columns))) if (n < good) n += r.length;
  // So does a line that stands closely under a cell of that row other than the first.
  const tight = steps[Math.floor(0.05 * steps.length)];
  const [above, next] = [() => lines[n - 1], () => lines[n]];
  while (next() && next().x > lines[0].x + 2 && under(next(), above()) && above().y - next().y < tight + 0.8) n++;
  return n;
}

/**
 * Is this line above a table its heading? In a heading the gaps can be nearly as narrow as those between words. But
 * every part of it begins, or ends, where a column does.
 */
function isHeading(line, lines) {
  if (line.bands || line.y - lines[0].y > 2.2 * line.size || line.cells.length > 1) return false;
  const columns = columnsOf([{ lines, walls: [] }]);
  const rows = lines.map((l) => split(l, columns, []).parts);
  const { parts } = split(line, columns, []);
  const near = (a, b) => Math.abs(a - b) < 2;
  const fits = ([k, c]) => rows.some((r) => r.has(k) && (near(r.get(k).x, c.x) || near(r.get(k).end, c.end)));
  return columns.length > 0 && parts.size === columns.length + 1 && [...parts].every(fits);
}

/** Finds the tables among the lines of a page and puts them in the place of their lines. */
export function withSpaced(items) {
  const out = [];
  for (let i = 0; i < items.length;) {
    const n = items[i].bands ? 0 : lengthOf(items, i);
    if (!n) {
      out.push(items[i++]);
      continue;
    }
    const own = items.slice(i, i + n);
    if (out.length && isHeading(out.at(-1), own)) own.unshift(out.pop());
    out.push({
      bands: [{ lines: own, walls: [] }],
      y: own[0].y + own[0].size,
      low: own.at(-1).y,
      x: Math.min(...own.map((l) => l.x)),
      end: Math.max(...own.map((l) => l.end))
    });
    i += n;
  }
  return out;
}
