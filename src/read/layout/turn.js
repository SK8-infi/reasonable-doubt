// What stands at the top of a page can belong to the table at the end of the page before.
//
// `items` are the lines and tables of the new page. What belongs to the old table is taken out of them.
import { alike, columnsOf, split, within } from './columns.js';
import { isFigure, isRow, isTotal } from './line.js';
import { rowsOf, widths } from './rows.js';
import { under } from './spaced.js';

/** Does the table at the end of a page go on in this one at the top of the next page? */
export function continues(table, next) {
  // A shaded heading has walls too. Below other rows it can belong to the table after this one.
  const k = next.bands.findIndex((b) => b.walls.length);
  if (k > 0 && next.bands.slice(0, k).some((b) => !b.title)) next = { ...next, bands: next.bands.slice(0, k) };
  const walls = (bands) => bands.map((b) => b.walls).sort((a, b) => b.length - a.length)[0];
  const [a, b] = [table.bands, next.bands].map(walls).sort((x, y) => x.length - y.length);
  if (a.length) return a.length >= 0.6 * b.length && a.every((w) => b.some((v) => Math.abs(v - w) < 4));
  if (Math.min(table.end, next.end) - Math.max(table.x, next.x) < 0.5 * (table.end - table.x)) return false;
  return alike(table.bands, next.bands);
}

/** How close to each other do the lines of a cell stand? */
function tightOf(lines) {
  const steps = lines
    .slice(1)
    .map((l, i) => lines[i].y - l.y)
    .filter((s) => s > 0.8 * lines[0].size)
    .sort((a, b) => a - b);
  return steps[Math.floor(0.05 * steps.length)] ?? 0;
}

/**
 * How many lines at the top of a page are the rest of the last row of a table without drawn lines? They stand under the
 * text of its cells, as close to each other as the lines of a cell, and the first column is empty.
 */
function restOfRow(table, columns, items) {
  const own = table.bands.at(-1).lines;
  const above = { cells: own.slice(-3).flatMap((l) => l.cells) };
  const cut = own.map((l) => split(l, columns, []));
  const rows = rowsOf(cut, widths(cut, columns));
  const last = rows.at(-1).flatMap((l) => [...l.parts.values()].map((c) => c.x));
  const start = Math.max(columns[0]?.from, Math.min(...last) + 1.5 * own[0].size);
  const fits = (l) => l && !l.bands && l.x > start && within(columns, l) && under(l, above);
  if (!fits(items[0]) || isTotal(items[0].text) || items[0].cells.every((c) => isFigure(c.text))) return 0;
  const near = tightOf(own) + 1;
  const close = (k) => items[k] && !items[k].bands && items[k - 1].y - items[k].y < near;
  let n = 1;
  while (fits(items[n]) && close(n)) n++;
  // Where rows stand further apart than the lines of a cell, a row that follows closely has begun with these lines: its
  // cells are centred.
  const apart = rows.slice(1).every((r, i) => rows[i].at(-1).page !== r[0].page || rows[i].at(-1).y - r[0].y > near);
  return apart && close(n) ? 0 : n;
}

/**
 * The last row of a table without drawn lines can stand alone at the top of a page. If it holds no figure, only the
 * places of its cells tell that it is one.
 */
function aloneOnTop(table, items) {
  const [first] = items;
  if (first.bands || !isRow(first)) return 0;
  const rows = table.bands.flatMap((b) => b.lines.filter(isRow));
  const known = (c) => rows.filter((l) => l.cells.some((o) => Math.abs(o.x - c.x) < 2)).length > 2;
  if (!first.cells.every(known)) return 0;
  const near = tightOf(table.bands.at(-1).lines) + 1;
  let n = 1;
  while (items[n] && !items[n].bands && under(items[n], first) && items[n - 1].y - items[n].y < near) n++;
  return n;
}

/** The page before ended inside a row, which goes on here down to the highest drawn line. */
export function takeRest(table, items, line) {
  if (!items[0] || items[0].bands) return;
  const columns = columnsOf(table.bands);
  const last = table.bands.at(-1);
  if (last.cut) {
    const below = items.findIndex((l) => l.bands || l.y < line);
    const n = below < 0 && line > 0 ? items.length : below;
    if (n > 0 && items.slice(0, n).every((l) => within(columns, l)))
      table.bands.push({ lines: items.splice(0, n), walls: [], one: true, cut: true });
  } else if (!last.one) {
    const n = restOfRow(table, columns, items);
    if (n) table.bands.push({ lines: items.splice(0, n), walls: [], rest: true });
  }
}

/** The last row of a table without drawn lines, at the top of a page: its first cell can go on below the others. */
export function takeFirstCell(table, items) {
  const top = items.findIndex((l) => l.bands);
  if (top < 0 || top >= 15) return;
  const own = items[top].bands.at(-1);
  if (own.one || !continues(table, items[top])) return;
  const first = { cells: own.lines[0].cells.slice(0, 1) };
  const end = columnsOf(table.bands)[0]?.from + 1;
  const near = tightOf(table.bands.at(-1).lines) + 1;
  const fits = (l) => l && !l.bands && l.end < end && under(l, first) && own.lines.at(-1).y - l.y < near;
  while (fits(items[top + 1])) own.lines.push(...items.splice(top + 1, 1));
}

/** Lines above the first table of a page: the text of a cell can go on in them, and so can the last row of a table. */
export function takeTop(table, items) {
  const alone = items.length && !table.bands.at(-1).one ? aloneOnTop(table, items) : 0;
  if (alone) table.bands.push({ lines: items.splice(0, alone), walls: [] });
  const top = items.findIndex((l) => l.bands);
  if (top < 1 || top >= 15) return;
  const columns = columnsOf(table.bands);
  const lines = items.slice(0, top);
  if (!lines.every((l) => within(columns, l))) return;
  const band = { lines, walls: [] };
  if (continues(table, items[top])) items.splice(0, top + 1, { ...items[top], bands: [band, ...items[top].bands] });
  else if (lines.some((l) => isRow(l) && l.cells.some((c) => isFigure(c.text)))) {
    table.bands.push(band);
    items.splice(0, top);
  }
}
