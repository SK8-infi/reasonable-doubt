// Presumption of innocence. Before a total or a row is called wrong, this file looks for a harmless explanation.
// Every function returns a short reason when it finds one, or null.
import { range, meets, add } from './read.js';

/** Totals that say they leave something out. */
export const PARTIAL = /\b(?:excl\w*|basic|net\s+of|other\s+than|without|before|only|existing|if\s+any|per|end\s+of|beginning|balance|average|remaining|available|cap)\b/i;
const CHOICE = [/\b(?:mandatory|scheduled|required|committed|recurring|fixed)\b/i, /\b(?:voluntary|optional|discretionary|unscheduled|uncommitted|non-?recurring|one-time|variable)\b/i];
const DEDUCTED = /\b(?:less|treasury|accumulated|contra|deduct\w*|discount|allowance|depreciation|amorti[sz]ation|reduction|credit)\b/i;
const MAX_GROUPS = 8;

/** True when some of the amounts add up to `gap`. */
function some(amounts, gap, slack) {
  const list = amounts.slice(0, MAX_GROUPS);
  for (let bits = 1; bits < 1 << list.length; bits++) if (Math.abs(list.reduce((s, a, i) => s + (bits & (1 << i) ? a : 0), 0) - gap) <= slack) return true;
  return false;
}

/** Amounts that stand in the table twice: a line and, right above or below it, the lines it is made of. */
function repeated(values) {
  const out = [];
  for (let i = 0; i < values.length; i++) for (const step of [1, -1]) {
    let sum = 0, n = 0;
    for (let k = i + step; k >= 0 && k < values.length; k += step) {
      sum += values[k].value; if (values[k].value) n++;
      if (n > 1 && values[i].value && Math.abs(sum - values[i].value) <= 1e-9 * Math.abs(sum) + (values[i].hi - values[i].lo) / 2) { out.push(values[i].value); break; }
    }
  }
  return [...new Set(out)];
}

/**
 * A total that does not match its lines.
 *   parts   the lines [row, column] that were added up,   sum    what they add up to
 *   memo    lines that were left aside because they repeat others
 *   off     earlier totals of this column that do not match their own lines
 *   before  totals of the tables just before this one
 */
export function totalExplained(t, r, c, { parts, sum, memo = [], off = [], before = [] }) {
  const total = t.grid[r][c], gap = sum.value - total.value, slack = (sum.hi - sum.lo) / 2 + (total.hi - total.lo) / 2 + 1e-9 * Math.abs(total.value), near = (a, b) => Math.abs(a - b) <= slack;
  if (total.kind === 'percent' && Math.abs(gap) < 0.0015) return 'percentages are rounded';
  if (some(repeated(parts.map(([y]) => t.grid[y][c])), gap, slack)) return 'a line is listed together with its own breakdown';
  if (some(memo.filter((y) => t.grid[y][c]).map((y) => t.grid[y][c].value), -gap, slack)) return 'the total includes a memo line';
  if (some(off.filter((o) => o.c === c).map((o) => o.gap), gap, slack)) return 'it carries an earlier total forward';
  if (gap < 0 && before.some((b) => near(b, -gap))) return 'it includes a total of the table before';
  // A row of totals with fewer cells than the lines stands under the wrong columns, and one total may cover two columns.
  const beside = range(0, t.width).filter((k) => k !== c).map((k) => parts.map(([y]) => t.grid[y][k]).filter((q) => q?.kind === total.kind)).filter((q) => q.length > 1).map((q) => add(q).value);
  if (beside.some((b) => near(b, total.value))) return 'it fits the lines of another column';
  const cells = (y) => t.rows[y].cells.length, uneven = parts.filter(([y]) => cells(y) !== cells(parts[0][0])).length, same = t.grid[r].some((q, k) => k !== c && q?.kind === total.kind && near(q.value, sum.value));
  if (same && cells(r) !== cells(parts[0][0])) return 'the row of totals stands under the wrong columns';
  if (uneven > 0.2 * parts.length && new Set(parts.map(([y]) => cells(y))).size > 1 && t.width > 3) return 'cells are missing, so the columns do not line up';
  const first = Math.min(...parts.map(([y]) => y));
  if (range(first, r).some((y) => t.grid[y][c]?.value && t.grid[y][c].kind !== total.kind && (total.kind === 'percent' || t.grid[y][c].kind === 'percent'))) return 'some lines are written without the percent sign';
  if (beside.some((b) => b && near(b, -gap))) return 'it covers two columns';
  // The rows right below a smaller total often show the full one, or the amount that was set apart.
  if (gap > 0 && range(r + 1, Math.min(t.rows.length, r + 5)).map((y) => t.grid[y][c]).some((q) => q && (near(q.value, sum.value) || near(q.value, gap)))) return 'the rows below show what was left out';
  return null;
}

/** One line whose absence, or whose sign, would make the total right: is there a reason for it in the names? */
export function lineExplained(t, r, c, y, others, flipped) {
  const name = t.name(y), label = t.label(r, c);
  if (flipped) return DEDUCTED.test(t.label(y, c)) ? 'a line that is meant to be taken off' : null;
  if (CHOICE[0].test(label) && CHOICE[1].test(name)) return 'the total names a narrower group';
  // "Scope 2 (location-based)" and "Scope 2 (market-based)" are two measures of one thing. A total uses one of them.
  const base = (k) => { const [, a, b] = /^(.{3,}?)\s*[([\u2013\u2014:-]\s*(.+?)\W*$/.exec(t.name(k)) ?? []; return b && a.toLowerCase(); }, mine = base(y);
  return mine && others.some((k) => k !== y && base(k) === mine) ? 'two measures of one thing' : null;
}

/** A row that breaks the rule of its table. `bad` and `good` are lists of rows with { r, x: what the rule gives }. */
export function rowExplained(t, k, parts, { r, x }, good, bad) {
  const total = t.grid[r][k], gap = x.value - total.value, half = (x.hi - x.lo) / 2;
  if (Math.abs(gap) - half - (total.hi - total.lo) / 2 < half / 4) return 'only the rounding differs';
  if (bad.filter((b) => b.r !== r && Math.abs(b.x.value - t.grid[b.r][k].value - gap) <= 1e-6 * Math.abs(gap)).length) return 'other rows differ by the same amount, so they follow another rule';
  // An entry in a column that is empty wherever the rule holds means the rule was never tested on such a row.
  const filled = (y, c) => !!t.grid[y][c]?.value;
  if (range(0, t.width).some((c) => c !== k && t.grid[r][c]?.kind === total.kind && filled(r, c) && t.rows.length > 4 && good.every((g) => !filled(g.r, c)))) return 'it has an entry the other rows do not have';
  // Another span of columns gives the stated figure.
  return range(0, k - 1).some((a) => { const wide = add(range(a, k).map((c) => t.grid[r][c]).filter((v) => v?.kind === total.kind)); return meets(wide, total) || meets({ lo: -wide.hi, hi: -wide.lo }, total); }) ? 'another span of columns explains it' : null;
}
