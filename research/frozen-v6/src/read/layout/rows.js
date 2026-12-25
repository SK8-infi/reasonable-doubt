// The rows of a table. Long text in a cell goes on in the next line, so that a line is not always a row, and a row can
// go on at the top of the next page.
import { columnsOf, split } from './columns.js';
import { covered, firstWord, isFigure, isLabel, isTotal, isWhole } from './line.js';
import { flow } from './words.js';

const up = (a, b) => a - b;

/** How wide the text of each column is, apart from lines that run into the next one. */
export function widths(lines, columns) {
  const out = [];
  for (const l of lines)
    for (const [k, c] of l.parts) if (!(c.end > columns[k]?.from + 1)) out[k] = Math.max(out[k] ?? 0, c.end - c.x);
  return Array.from({ length: columns.length + 1 }, (_, k) => out[k] ?? 0);
}

/** How much room is left in a line of a cell after the first word of the next line? Below zero, the line was full. */
const spare = (cell, next, room, size) => room - (cell.end - cell.x) - 0.25 * size - firstWord(next, size);

/** Are these two figures? Not if they are the two ends of a period: "06/15/2019", "– 11/15/2019". */
const twoFigures = (a, b) =>
  isWhole(a) &&
  isWhole(b) &&
  !/^\W+$/.test(a) &&
  !/^\W+$/.test(b) &&
  !/[–—-]$/.test(a) &&
  !/^[–—-]\s*\d+\/\d/.test(b);

/** Do two figures stand under each other, or two numbers of rows? */
const clash = (above, parts) =>
  parts.some(([k, c]) => {
    const old = above.get(k)?.text;
    return old && (twoFigures(old, c.text) || (!k && parts.length > 1 && isLabel(old) && isLabel(c.text)));
  });

/**
 * Does one of these cells go on in the middle of a sentence? At the top of a page only this tells the rest of a row
 * from the next row. `above(k)` is the text of the cell above.
 */
const OPEN = /(?:[—–×+=/,&(-]|\b(?:an?|and|at|by|for|from|in|of|on|or|the|to|with))$/i;
const midway = (parts, above) => parts.some(([k, c]) => /^["“‘']?\p{Ll}/u.test(c.text) || OPEN.test(above(k) ?? ''));

/** The distances from each line to the next one with text in the same column. */
function stepsInCells(lines) {
  const last = [];
  const steps = [];
  for (const l of lines)
    for (const k of l.parts.keys()) {
      if (last[k] && last[k].page === l.page) steps.push(last[k].y - l.y);
      last[k] = l;
    }
  return steps.sort(up);
}

/**
 * Joins lines to rows. `tight` is the distance of the lines in one cell, and `slack` how much further a line may stand
 * from the one above it and still belong to its row. Without it only the text decides. Counts what speaks against it.
 */
function joined(lines, room, { tight, loose, slack }) {
  const rows = [];
  let row = null;
  let clashes = 0;
  let on = 0; // lines that go on in the cells of the line before
  let early = 0; // ... although the next word would still have fitted into the line before
  let full = 0; // ... with text in as many columns as the first line of the row
  let torn = 0; // rows that look as if they went on in the cells of the row before
  const goesOn = (l) => {
    const parts = [...l.parts];
    const two = clash(row.parts, parts);
    const fits = ([k, c]) => row.parts.has(k) && !c.over && spare(row.parts.get(k), c, room[k], l.size) < 0.2 * l.size;
    const title = parts.length === 1 && !parts[0][0] && /:$|^[–—*=-]+ .*[–—*=-]$/.test(parts[0][1].text);
    const follows = !two && !title && parts.length < row.width && parts.every(fits);
    if (row.page !== l.page) return follows && midway(parts, (k) => row.parts.get(k).text);
    const gap = row.y - l.y;
    if (gap < 0.8 * tight) return !two; // beside the line above it, as in cells that are centred
    if (gap > tight + (slack || loose)) {
      torn += follows;
      return false;
    }
    if (!slack) return follows;
    clashes += two;
    on++;
    full += parts.length >= row.width;
    early += parts.some(([k, c]) => row.parts.has(k) && spare(row.parts.get(k), c, room[k], l.size) > l.size);
    return !two;
  };
  for (const l of lines) {
    if (row && goesOn(l)) row.lines.push(l);
    else rows.push((row = { lines: [l], parts: new Map(), width: l.parts.size }));
    row.y = l.y;
    row.page = l.page;
    for (const [k, c] of l.parts) row.parts.set(k, c);
  }
  return {
    rows: rows.map((r) => r.lines),
    clashes: clashes / rows.length,
    torn: torn / rows.length,
    early: early / (on || 1),
    full: full / (on || 1)
  };
}

/**
 * Which lines of a table form one row? Returns { rows, tight, slack } with lists of lines and the distances that
 * decided. `known` are such results for other parts of the same table: one row alone does not show how far rows stand
 * apart.
 */
function sorted(lines, room, known = []) {
  const steps = stepsInCells(lines);
  if (!steps.length) return { rows: lines.map((l) => [l]) };
  const tight = steps[Math.floor(0.05 * steps.length)];
  const loose = Math.max(1.1, 0.1 * lines[0].size); // so much can the distance of the lines in one cell differ
  const attempt = (slack) => joined(lines, room, { tight, loose, slack });
  // Do rows stand further apart than the lines of a cell? Then there is a gap between these two distances. A wrong one
  // would put two figures into one cell. The widest gap is tried first. A narrow one can come from rounded places, so
  // that it has to be certain.
  const near = lines
    .slice(1)
    .map((l, i) => (l.page === lines[i].page ? lines[i].y - l.y : 0))
    .filter((s) => s > tight - 0.8 && s < tight + 0.6 * lines[0].size)
    .sort((a, b) => b - a);
  const gaps = near.slice(1).map((s, i) => ({ wide: near[i] - s, slack: (near[i] + s) / 2 - tight }));
  const widest = gaps.reduce((best, g) => (g.wide > best.wide ? g : best), { wide: 0.9 });
  const narrow = gaps.filter((g) => g !== widest && g.wide > 0.4 && g.slack < loose);
  // Among long rows two can nearly touch each other. Then only the figures under each other part them.
  const one = (a) =>
    a.rows.length > 5 &&
    Math.round(a.clashes * a.rows.length) <= 1 &&
    lines.length > 5 * a.rows.length;
  const good = (a) => (a.clashes <= 0.1 || one(a)) && a.early < 0.5;
  const clean = (a) => !a.clashes && a.early < 0.2 && a.torn < 0.1;
  const sure = (a) => clean(a) && a.full < 0.2;
  for (const [slack, fits] of [[widest.slack, good], [loose, good], ...narrow.map((g) => [g.slack, sure])]) {
    const far = slack > 0 ? steps.filter((s) => s > tight + slack).length : 0;
    if (!far) continue;
    const found = attempt(slack);
    if (fits(found) && (far >= 0.15 * steps.length || clean(found))) return { rows: found.rows, tight, slack };
  }
  const same = known.find((x) => x.slack && Math.abs(x.tight - tight) < 0.4);
  const found = same && attempt(same.slack);
  return { rows: found && found.clashes <= 0.1 && found.torn < 0.1 ? found.rows : attempt(0).rows, tight };
}

export const rowsOf = (lines, room) => sorted(lines, room).rows;

/**
 * Do several rows stand between two drawn lines? Then figures stand under each other, and beside them names that did
 * not have to end where they end. In one row with long text every line but the last is full.
 */
function severalRows(lines, room) {
  const above = new Map();
  let two = 0;
  let named = 0;
  for (const l of lines) {
    const parts = [...l.parts];
    if (clash(above, parts)) {
      two++;
      const early = ([k, c]) =>
        above.has(k) &&
        !isWhole(c.text) &&
        spare(above.get(k), c, room[k], l.size) > 0.5 * l.size;
      named += parts.some(early);
    }
    for (const [k, c] of parts) above.set(k, c);
  }
  return named > 0 && named >= 0.5 * two;
}

/**
 * Sorts the lines of all bands into rows: [{ lines, band }]. Between drawn lines stands one row. Other lines, also
 * those of several pages, are sorted by their distances. Such a row gets a band of its own that only says whether an
 * empty row stands above it.
 */
function rowsOfBands(bands, cut, room) {
  const groups = [];
  bands.forEach((band, i) => {
    if (band.rest || (band.one && !severalRows(cut[i], room))) groups.push({ band, lines: cut[i] });
    else if (groups.length && !groups.at(-1).band) groups.at(-1).lines.push(...cut[i]);
    else groups.push({ lines: [...cut[i]] });
  });
  const open = groups.filter((g) => !g.band);
  const known = open.map((g) => sorted(g.lines, room));
  for (const [i, g] of open.entries()) {
    g.rows = (known[i].slack ? known[i] : sorted(g.lines, room, known)).rows;
    g.steps = g.rows.map(([l], i) => {
      const above = g.rows[i - 1];
      return above?.[0].page === l.page ? above.at(-1).y - l.y : 0;
    });
  }
  const steps = open.flatMap((g) => g.steps).filter((s) => s > 0).sort(up);
  // how far two rows stand apart that have no empty row between them
  const usual = steps[Math.floor(0.3 * steps.length)];
  return groups.flatMap(
    (g) =>
      g.band
        ? [{ lines: g.lines, band: g.band }]
        : g.rows.map((lines, i) => ({ lines, band: { blank: g.steps[i] > 1.8 * usual } }))
  );
}

/** Collects the rows of a table over all its pages. */
class Rows {
  all = []; // { page, cells, lines, blank, first }
  first = 0; // where the heading of the table stands
  before = {}; // the drawn band of the row before
  constructor(bands, columns, room, words) {
    Object.assign(this, { width: columns.length + 1, room, words });
    this.heading = { page: bands[0].lines[0].page, rows: 0 }; // what has been printed again of the heading on this page
    this.lined = bands.filter((b) => b.top).length > 1;
  }

  add(lines, band) {
    const cells = Array.from({ length: this.width }, (_, k) => {
      const texts = lines.map((l) => l.parts.get(k)?.text).filter(Boolean);
      return texts.length ? flow(texts, this.words) : '';
    });
    if (band.rest) this.goOn(cells, lines);
    else if (this.isHeading(cells, lines[0].page)) return;
    else if (this.first && this.first === this.all.length) this.begin(cells, lines);
    else this.put(cells, lines, band);
    if (band.lines) this.before = band;
  }

  /** The text goes on in the cells of the last row. */
  goOn(cells, lines) {
    const old = this.all.at(-1);
    old.cells = old.cells.map((t, k) => (t && cells[k] ? flow([t, cells[k]], this.words) : t || cells[k]));
    old.lines.push(...lines);
  }

  /**
   * The heading of a table is often printed again on every page. In the middle of a page, or after a total, the same
   * heading begins another table: every sheet of a workbook has its own page.
   */
  isHeading(cells, page) {
    const { all, first } = this;
    if (page !== this.heading.page) this.heading = { page, rows: 0, open: true };
    const { heading } = this;
    const again = (k) => cells.join('|') === all[first + k]?.cells.join('|');
    if (heading.open && heading.rows < 3 && again(heading.rows)) {
      heading.rows++;
      if (heading.rows > 1 || !isTotal(all.at(-1).cells.find(Boolean))) return true;
      this.first = all.length;
    } else if (all.length > first + 1 && cells.filter(Boolean).length > 1 && !cells.some(isFigure) && again(0))
      this.first = all.length;
    return false;
  }

  /** Another table with the same heading begins here, or with the title above it. */
  begin(cells, lines) {
    const old = this.all.at(-1);
    const title = old.cells.filter(Boolean).length === 1 && !old.first;
    if (title) old.first = true;
    this.heading.open = false;
    this.all.push({ page: lines[0].page, cells, lines, first: !title });
  }

  /**
   * The page before ended inside a row: does this belong to its cells? A figure in the middle of its cell stands on
   * only one of the two pages. If lines close the row on both pages, the text has to show that it goes on.
   */
  isRest(cells, lines, band) {
    const { all, before, heading, lined, room } = this;
    if (!heading.open) return false;
    const old = all.at(-1);
    const parts = [...lines[0].parts];
    const full = ([k, c]) => {
      const above = old.lines.findLast((l) => l.parts.has(k));
      return above && spare(above.parts.get(k), c, room[k], above.size) < 0.2 * above.size;
    };
    const fewer = parts.length < old.cells.filter(Boolean).length;
    const cut = before.cut && (band.cut || heading.rows > 0);
    const goes = !cells[0] || (fewer && midway(parts, (k) => old.cells[k]));
    if (!cut && !(goes && parts.every(full))) return false;
    return cells.every((t, k) => !t || (old.cells[k] ? !twoFigures(old.cells[k], t) : cut && lined));
  }

  put(cells, lines, band) {
    const { all, heading } = this;
    if (this.isRest(cells, lines, band)) this.goOn(cells, lines);
    else {
      // An empty row between two pages cannot be seen. It is assumed above a grand total and above a title.
      const alone = cells[0] && !cells.slice(1).some(Boolean);
      const hidden = heading.open && (/^\W*grand\s+total/i.test(cells[0]) || alone);
      all.push({ page: lines[0].page, cells, lines, blank: (band.blank || hidden) && all.length > 0 });
    }
    heading.open = false;
  }
}

/**
 * Dashes on the left and figures on the right of one column look like two columns. But no row has both, and there is
 * only one heading.
 */
function joinHalves(rows, columns, lines) {
  const texts = lines.flatMap(covered);
  for (let k = columns.length - 1; k >= 0; k--) {
    if (rows.some((cells) => cells[k] && cells[k + 1])) continue;
    const from = (columns[k - 1]?.to ?? -Infinity) - 3;
    const to = (columns[k + 1]?.from ?? Infinity) + 3;
    const above = texts.some(([a, b]) => a > from && a < columns[k].from + 1 && b > columns[k].to - 1 && b < to);
    const signs = [k, k + 1].some((j) => rows.every((cells) => /^\W*$/.test(cells[j])));
    const one = rows.length > 2 && !rows[0][k] !== !rows[0][k + 1];
    if (above || signs || one) for (const cells of rows) cells.splice(k, 2, cells[k] || cells[k + 1]);
  }
}

/** Joins columns that hold only "$" or ")" with the figures beside them, and takes out columns without any text. */
function joinSigns(rows) {
  const drop = (k) => rows.forEach((cells) => cells.splice(k, 1));
  const lone = (k, sign) => rows.some((cells) => sign.test(cells[k]));
  for (let k = rows[0].length - 2; k >= 0; k--)
    if (lone(k, /^[$€£₹(]+$/) && rows.every((r) => !r[k] || !r[k + 1] || /^[$€£₹(]+$/.test(r[k]))) {
      for (const cells of rows) cells[k + 1] = cells[k] + cells[k + 1];
      drop(k);
    }
  for (let k = rows[0].length - 1; k > 0; k--)
    if (lone(k, /^[)%*]+$/) && rows.every((r) => !r[k] || !r[k - 1] || /^[)%*]+$/.test(r[k]))) {
      for (const cells of rows) cells[k - 1] += cells[k];
      drop(k);
    }
  for (let k = rows[0].length - 1; k >= 0; k--) if (rows.every((cells) => !cells[k])) drop(k);
}

/**
 * Makes the rows of a table: [{ page, cells, blank, first }]. `blank` says that an empty row stands above, and `first`
 * that another table with the same heading begins.
 */
export function rowsOfTable(bands, words) {
  const columns = columnsOf(bands);
  const cut = bands.map((b) => b.lines.map((l) => split(l, columns, b.walls, b.soft)));
  const room = widths(cut.filter((_, i) => !bands[i].title).flat(), columns);
  const rows = new Rows(bands, columns, room, words);
  for (const { lines, band } of rowsOfBands(bands, cut, room)) rows.add(lines, band);
  const cells = rows.all.map((r) => r.cells);
  joinHalves(cells, columns, bands.flatMap((b) => b.lines));
  joinSigns(cells);
  return rows.all;
}
