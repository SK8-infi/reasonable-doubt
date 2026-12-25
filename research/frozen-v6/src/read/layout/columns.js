// The columns of a table. Where no upright lines are drawn, only the empty strips show them that run down between the
// cells.
//
// A table is kept as a list of bands until all its pages are known. A band is what stands between two drawn lines, or a
// part of the page without such lines: { lines, walls, one, title, cut }. `walls` are the places of upright lines.
// `one` says that drawn lines enclose the band, so that it should be one row. `cut` says that the page ended inside of
// it.
import { cellsOf, covered, isRow, middle, runsOf } from './line.js';

/** Goes over all stretches from left to right and notes where no more than `may` of them lie above each other. */
function sweep(stretches, least, may) {
  const ends = stretches.flatMap(([a, b]) => [[a, 1], [b, -1]]).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const free = [];
  let deep = 0;
  let first = null; // where the text of the columns begins that most rows have
  let last = null; // where it ends
  for (const [x, step] of ends) {
    if (step > 0 && deep === may) {
      if (last !== null && x - last >= least) free.push({ from: last, to: x });
      first ??= x;
      last = null;
    }
    deep += step;
    if (step < 0 && deep === may) last = x;
  }
  return { free, first, last };
}

/** Text that only reaches into a strip makes it narrower, and text in the middle of it is a column of its own. */
function narrowed(strip, stretches, least) {
  const own = stretches
    .filter(([a, b]) => b > strip.from && a < strip.to && (a > strip.from || b < strip.to))
    .sort((a, b) => a[0] - b[0]);
  const parts = [];
  let end = strip.from;
  for (const [a, b] of [...own, [strip.to, strip.to]]) {
    if (a - end >= least) parts.push({ from: end, to: a });
    end = Math.max(end, b);
  }
  return parts.length || own.some(([a, b]) => a > strip.from && b < strip.to) ? parts : [strip];
}

/** The empty strips between stretches of text. A stretch is [from, to, number of its line]. */
function between(stretches, least, may = 0) {
  const { free, first, last } = sweep(stretches, least, may);
  if (!may) return free;
  if (first === null) return between(stretches, least);
  // The first and the last columns can have text in only a few rows. Such text stands beside that of the next column.
  // If not, it is a heading above figures that keep to the other side of their column.
  const beside = (own, from, to) => own.some(([, , i]) => stretches.some(([a, b, j]) => i === j && a < to && b > from));
  const before = stretches.filter(([, b]) => b <= first - least);
  const after = stretches.filter(([a]) => a >= last + least);
  const start = beside(before, first, free[0]?.from ?? last)
    ? [...between(before, least), { from: Math.max(...before.map(([, b]) => b)), to: first }]
    : [];
  const end = beside(after, free.at(-1)?.to ?? first, last)
    ? [{ from: last, to: Math.min(...after.map(([a]) => a)) }, ...between(after, least)]
    : [];
  return [...start, ...free.flatMap((s) => narrowed(s, stretches, least)), ...end];
}

/**
 * The empty strips that run down through all these lines, as { from, to }. Up to `may` lines may run over a strip, as
 * the text of a cell does that is joined with its neighbours.
 */
export const strips = (lines, least, may) =>
  between(lines.flatMap((l, i) => covered(l).map(([a, b]) => [a, b, i])), least, may);

/** Lines without those that may be titles: text that stands alone can run over the columns. */
const inCells = (lines) => (lines.filter(isRow).length > 1 ? lines.filter((l) => l.cells.length > 1) : lines);

/** Does a strip lie at this upright line? */
export const at = (strip, wall) => strip.from <= wall + 2 && strip.to >= wall - 2;

/** Does this band have upright lines between its cells? */
export const isWalled = (band) => band.walls.length > 0 && !band.soft;

/** The strips between the columns of a table. */
export function columnsOf(bands) {
  const size = bands[0].lines[0].size;
  const open = inCells(bands.filter((b) => !isWalled(b) && !b.title).flatMap((b) => b.lines.filter((l) => !l.title)));
  const rows = open.filter(isRow).length;
  const free = strips(open, 0.4 * size, rows < 4 ? 0 : Math.ceil(rows / 12));
  const walls = [];
  for (const w of bands.flatMap((b) => b.walls)) if (!walls.some((v) => Math.abs(v - w) < 3)) walls.push(w);
  // Rows without upright lines can leave several columns empty beside each other. The lines of other rows part them.
  const own = (s) => walls.filter((w) => at(s, w));
  const one = free.filter((s) => own(s).length < 2);
  const rest = walls.filter((w) => !one.some((s) => own(s).includes(w))).map((w) => ({ from: w - 1, to: w + 1 }));
  return [...one, ...rest].sort((a, b) => a.from - b.from);
}

// ---- Does this line, or this other table, have these columns?

/** Does the text of a line run over a strip? */
const over = (strip, line) => covered(line).some(([a, b]) => a < strip.from + 1 && b > strip.to - 1);
/** How many of these lines run over a strip? */
export const crossed = (strip, lines) => lines.filter((l) => over(strip, l)).length;
/** Does the text of a line stay inside the columns? In a table with many columns not every strip has to be real. */
export const within = (columns, line) => columns.filter((s) => over(s, line)).length <= columns.length / 8;
/** Are the upright lines at the same places? */
export const sameWalls = (a, b) => a.length === b.length && a.every((w, k) => Math.abs(w - b[k]) < 4);

/** Do these two groups of bands have the same columns, so that they can be one table? */
export function alike(a, b) {
  const [p, q] = [a, b].map((bands) => ({
    strips: columnsOf(bands),
    lines: bands.flatMap((x) => x.lines).filter((l) => !l.title)
  }));
  // The text of one leaves the columns of the other free, and has no column of its own between them.
  const keeps = (x, y) => {
    const few = y.lines.length / 4;
    const rich = x.strips.length >= y.strips.length && x.lines.filter(isRow).length > 2;
    const inside = (s) => y.lines.filter((l) => covered(l).some(([c, d]) => c > s.from + 3 && d < s.to - 3)).length;
    const good = x.strips.filter((s) => crossed(s, y.lines) <= few && !(rich && inside(s) > few));
    return good.length >= (y.lines.length < 4 ? 0.4 : 0.7) * x.strips.length;
  };
  return keeps(p, q) && keeps(q, p) && !loses(p.lines, q.lines);
}

/** Would the rows of two groups of lines lose cells if both had the same columns? Then they are two tables. */
function loses(a, b) {
  const size = a[0].size;
  const both = strips([a, b].flatMap(inCells), 0.5 * size);
  const cells = (line, columns) =>
    new Set(covered(line).map(([x, y]) => columns.filter((s) => s.from + s.to < x + y).length)).size;
  return [a, b].some((lines) => {
    const own = strips(inCells(lines), 0.8 * size);
    const lost = lines.map((l) => cells(l, own) - cells(l, both)).filter((n, i) => n > 0 || isRow(lines[i]));
    return lost.length > 1 && lost.reduce((n, x) => n + x, 0) > 0.6 * lost.length;
  });
}

// ---- The cells of a line

/**
 * Sorts the text of a line into the columns of a table: { y, size, page, parts: Map of column to cell }. `over` says
 * that the text of a cell runs over the strip behind it.
 */
export function split(line, columns, walls, soft) {
  const parts = new Map();
  const own = runsOf(line);
  const put = (c, k) => {
    const old = parts.get(k);
    const over = c.end > (columns[k]?.to ?? Infinity) - 1;
    parts.set(k, old ? { ...old, end: c.end, over, text: `${old.text} ${c.text}` } : { ...c, over });
  };
  const open = !walls.length || soft;
  const apart = (gap, end, x) => open && gap > 0.3 * line.size && columns.some((s) => s.from < x && s.to > end);
  const strip = (w) => columns.findIndex((s) => at(s, w));
  for (let i = 0; i <= walls.length; i++) {
    const cell = own.filter((r) => walls.filter((w) => w < middle(r)).length === i);
    // the first and the last column between these two walls
    const from = i && strip(walls[i - 1]) + 1;
    const to = !open ? from : i < walls.length ? strip(walls[i]) : columns.length;
    for (const c of cellsOf(cell, line.size, apart)) {
      const k = columns.filter((s) => (s.from + s.to) / 2 < c.x + 1).length;
      put(c, Math.max(from, Math.min(to, k)));
    }
  }
  return { y: line.y, size: line.size, page: line.page, parts };
}
