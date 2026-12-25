// "Total Vehicles and Boats (Net Equity): $141,700", typed as a line of its own right below the table that it adds up.
// The line is read as the last row of the table. Everything else is left to the checks for totals.
import { quantities } from '../../quantity.js';
import { range, plainHeading, readTable, AMOUNT } from './read.js';

const NAME = /\b(?:sub-?)?totals?\b/i;
// "Total number of claims" and "Total term" count something else than the amounts of the table
const OTHER =
  /\b(?:number|count|term|average|avg|rate|ratio|percent\w*|maximum|minimum|cap|limit|budget\w*|estimat\w*|approx\w*|per|exceed\w*|remaining|outstanding|available|after|before|net\s+of|excl\w*|less|plus)\b/i;
const LONGEST = 140;
const BARE = /^\W*\d[\d,. ]*\W*$/; // "Row 8" is no number of things
const words = (s) =>
  new Set(
    (s.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter(
      (w) => !/^(?:totals?|subtotals?|amounts?|values?|this|that|with|from|under|above|below|table)$/.test(w)
    )
  );

const CLOSE = 0.1; // a slip leaves a small gap
/**
 * The column that the line adds up: the only one with amounts, the one it names, the one headed "Amount", or the only
 * one that comes close.
 */
function columnOf(t, label, { kind, value }) {
  const cols = range(1, t.width).filter(
    (c) =>
      c !== t.counter &&
      !t.statistic[c] &&
      t.grid.filter((g, r) => g[c]?.value && g[c].kind === kind && (kind === 'money' || BARE.test(t.textAt(r, c)))).length > 1
  );
  if (cols.length < 2) return cols[0];
  const mine = words(label);
  const shared = cols.map((c) => [...words(t.textAt(0, c))].filter((w) => mine.has(w)).length);
  const most = Math.max(...shared);
  const named = most ? cols.filter((_, i) => shared[i] === most) : [];
  if (named.length === 1) return named[0];
  const amounts = cols.filter((c) => AMOUNT.test(plainHeading(t.textAt(0, c))));
  if (amounts.length === 1) return amounts[0];
  const near = cols.filter((c) => {
    const sum = t.grid.reduce((s, g) => s + (g[c]?.kind === kind ? g[c].value : 0), 0);
    return Math.abs(sum - value) <= CLOSE * Math.abs(value);
  });
  return near.length === 1 ? near[0] : undefined;
}

/** The line below a table that gives its total, as one more row, or nothing. */
export function lineBelow(file, rows) {
  const b = file.blocks[file.blocks.indexOf(rows.at(-1)) + 1];
  if (!b || b.cells || b.text.length > LONGEST || !NAME.test(b.text)) return null;
  const all = quantities(b.text, { table: true });
  const [q] = all;
  if (all.length !== 1 || !['money', 'number'].includes(q.kind) || q.rough || !q.value) return null;
  const label = b.text.slice(0, q.start).replace(/[\s*_:=\u2010-\u2015-]+$/, '').trim();
  if (!NAME.test(label) || OTHER.test(label) || /[.;?!]\s/.test(label) || /[\p{L}\d]/u.test(b.text.slice(q.end)))
    return null;
  // a sentence about a total is not the last line of a table
  if (!/[:=\u2010-\u2015-]\W*$/.test(b.text.slice(0, q.start)) && !/\btotals?\W*$/i.test(label)) return null;
  const t = readTable(file, rows);
  const c = columnOf(t, label, q);
  if (!c || range(rows.length - 2, rows.length).some((r) => r > 0 && t.grid[r][c] && t.isTotal(r, c))) return null;
  const cells = range(0, t.width).map((k) => ({ text: k === 0 ? label : k === c ? q.raw.trim() : '' }));
  return { ...b, cells, table: rows[0].table, row: (rows.at(-1).row ?? rows.length) + 1 };
}
