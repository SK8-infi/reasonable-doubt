// Presumption of innocence. Before a total or a row is called wrong, this file looks for a harmless explanation.
// Every function returns a short reason when it finds one, or null.
import { quantities } from '../../quantity.js';
import { range, meets, add } from './read.js';

/** Totals that say they leave something out. */
export const PARTIAL = /\b(?:excl\w*|basic|net\s+of|other\s+than|without|before|only|existing|if\s+any|per|end\s+of|beginning|balance|average|remaining|available|cap)\b/i;
const CHOICE = [/\b(?:mandatory|scheduled|required|committed|recurring|fixed)\b/i, /\b(?:voluntary|optional|discretionary|unscheduled|uncommitted|non-?recurring|one-time|variable)\b/i];
const DEDUCTED = /\b(?:less|treasury|accumulated|contra|deduct\w*|discount|allowance|depreciation|amorti[sz]ation|reduction|credit)\b/i;
const MAX_GROUPS = 8;
// "Number of investments: 14" is no line of a sum of money, and "Selected items" are not all the items.
const COUNTED = /^\W*(?:number|no\.|nos\.|#|count|average|avg|median|vintage|years?|rate|ratio|term|duration|tenor|multiple|age)\b(?!\s*\d)/i;
const SELECTION = /\b(?:select(?:ed|ion)?|excerpts?|extracts?|highlights?|key|principal|main|certain|top\s+(?:\d+|\w+))\b(?=[^.|]{0,40}\b(?:items?|figures?|metrics?|lines?|accounts?|balances?|data|terms|financials?|information|customers|holdings|tenants|assets)\b)|\bselected\b/i;

/** True when some of the amounts add up to `gap`. */
function some(amounts, gap, slack) {
  const list = amounts.slice(0, MAX_GROUPS);
  for (let bits = 1; bits < 1 << list.length; bits++) if (Math.abs(list.reduce((s, a, i) => s + (bits & (1 << i) ? a : 0), 0) - gap) <= slack) return true;
  return false;
}

/** Amounts that stand in the table twice: a line and, right above or below it, the lines it is made of. They may be written as deductions. */
function repeated(values) {
  const out = [];
  for (let i = 0; i < values.length; i++) for (const step of [1, -1]) {
    const line = values[i], same = (s) => Math.abs(Math.abs(s) - Math.abs(line.value)) <= 1e-9 * Math.abs(s) + (line.hi - line.lo) / 2;
    let sum = 0, size = 0, n = 0;
    for (let k = i + step; k >= 0 && k < values.length; k += step) {
      sum += values[k].value; size += Math.abs(values[k].value); if (values[k].value) n++;
      if (n > 1 && line.value && (same(sum) || same(size))) { out.push(sum); break; }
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
 *   closers earlier totals that match nothing above them
 */
export function totalExplained(t, r, c, { parts, sum, memo = [], off = [], before = [], closers = [] }) {
  const total = t.grid[r][c], gap = sum.value - total.value, slack = (sum.hi - sum.lo) / 2 + (total.hi - total.lo) / 2 + 1e-9 * Math.abs(total.value), near = (a, b) => Math.abs(a - b) <= slack;
  if (total.kind === 'percent' && Math.abs(gap) < 0.0015) return 'percentages are rounded';
  if (some(repeated(parts.map(([y]) => t.grid[y][c])), gap, slack)) return 'a line is listed together with its own breakdown';
  if (some(memo.filter((y) => t.grid[y][c]).map((y) => t.grid[y][c].value), -gap, slack)) return 'the total includes a memo line';
  if (some(off.filter((o) => o.c === c).map((o) => o.gap), gap, slack)) return 'it carries an earlier total forward';
  if (gap < 0 && before.some((b) => near(b, -gap))) return 'it includes a total of the table before';
  if (closers.some((k) => k.r < r && t.grid[k.r][c] && near(t.grid[k.r][c].value, -gap))) return 'a line calls itself a subtotal';
  if (r && t.isTotal(r - 1, c) && /\b(?:non|other|remaining)\b/i.test(t.label(r, c))) return 'its own lines are not in the table';
  const notes = t.rows[r].cells.filter((x, k) => !t.grid[r][k]).map((x) => x.text).filter((x) => (x.match(/\p{L}{2,}/gu) ?? []).length > 5).join(' | ');
  if (quantities(notes, { table: true }).some((q) => q.value && near(Math.abs(q.value), Math.abs(gap)))) return 'a note next to the total names the difference';
  const from = startsAt(t);
  if (from) return `the list starts at line ${from}, so its first lines stand elsewhere`;
  if (total.kind === 'money' && parts.some(([y]) => COUNTED.test(t.name(y)))) return 'the rows are different kinds of things';
  if (SELECTION.test(t.lead) && !t.agrees) return 'the table shows a selection of the items';
  if (otherUnit(t, c, parts, total)) return 'one line is measured in another unit';
  if (worked(t, r, total, parts.map(([y]) => t.grid[y][c].value))) return 'the table says how the total is worked out';
  // A row of totals with fewer cells than the lines stands under the wrong columns, and one total may cover two columns.
  const beside = range(0, t.width).filter((k) => k !== c).map((k) => parts.map(([y]) => t.grid[y][k]).filter((q) => q?.kind === total.kind)).filter((q) => q.length > 1).map((q) => add(q).value);
  if (beside.some((b) => near(b, total.value))) return 'it fits the lines of another column';
  // Every cell of a spreadsheet or a CSV file has its address, so there an empty cell moves nothing.
  const cells = (y) => (/^[sc]\d+$/.test(t.rows[y].table) ? t.width : t.rows[y].cells.length), uneven = parts.filter(([y]) => cells(y) !== cells(parts[0][0])).length, same = t.grid[r].some((q, k) => k !== c && q?.kind === total.kind && near(q.value, sum.value));
  if (same && cells(r) !== cells(parts[0][0])) return 'the row of totals stands under the wrong columns';
  if (uneven > 0.2 * parts.length && new Set(parts.map(([y]) => cells(y))).size > 1 && t.width > 3) return 'cells are missing, so the columns do not line up';
  const first = Math.min(...parts.map(([y]) => y));
  if (range(first, r).some((y) => cells(y) < cells(r) && t.grid[y].some((q) => q?.value && near(Math.abs(q.value), Math.abs(gap))))) return 'a line with fewer cells than the others stands under the wrong columns';
  if (range(first, r).some((y) => t.grid[y][c]?.value && t.grid[y][c].kind !== total.kind && (total.kind === 'percent' || t.grid[y][c].kind === 'percent'))) return 'some lines are written without the percent sign';
  if (beside.some((b) => b && near(b, -gap))) return 'it covers two columns';
  // The rows right below a smaller total often show the full one, or the amount that was set apart.
  if (gap > 0 && range(r + 1, Math.min(t.rows.length, r + 5)).map((y) => t.grid[y][c]).some((q) => q && (near(q.value, sum.value) || near(q.value, gap)))) return 'the rows below show what was left out';
  return null;
}

/** The number of the first line of a schedule of payments that begins in the middle, such as with payment 20 on 1 September. */
function startsAt(t) {
  const lines = range(0, t.rows.length).filter((y) => /^\W*\d{1,3}\W*$/.test(t.textAt(y, 0))), n = lines.map((y) => Number(t.textAt(y, 0).replace(/\D/g, '')));
  return n.length > 2 && n[0] > 2 && n.every((x, k) => x === n[0] + k) && lines.every((y) => quantities(t.textAt(y, 1))[0]?.kind === 'date') ? n[0] : 0;
}

/** A column such as "mol%, mol%, ppm": leaves out the lines that are measured in something else, and looks whether the rest fits. */
function otherUnit(t, c, parts, total) {
  return range(0, t.width).some((k) => {
    const units = parts.map(([y]) => (t.grid[y][k] ? '' : t.textAt(y, k).trim())), most = units.filter((u) => u && u.length <= 14).sort((a, b) => units.filter((u) => u === b).length - units.filter((u) => u === a).length)[0];
    if (k === c || !most || units.filter((u) => u === most).length < 0.6 * units.length) return false;
    const same = parts.filter((_, n) => units[n] === most);
    return same.length > 1 && same.length < parts.length && meets(add(same.map(([y]) => t.grid[y][c])), total);
  });
}

/**
 * "Implementation fee + 5 years at the base rate = $1,200,000 + $13,550,000", written next to the total. A note that adds up the
 * lines of the table itself, with one of them changed, explains nothing: then the note and the table disagree.
 */
function worked(t, r, total, lines) {
  const note = t.rows[r].cells.map((x) => x.text).filter((x) => x.includes('+')).join(' | '), q = quantities(note, { table: true }).map((x) => (x.value < 0 ? { ...x, value: -x.value, lo: -x.hi, hi: -x.lo } : x)); // "PA ($87,500) + SI ($1,245,000)"
  for (let a = 0; a < q.length; a++) {
    const run = [q[a]];
    for (let b = a + 1; b < q.length && /^[^+|;=]{0,45}\+[^+|;=\d]{0,25}$/.test(note.slice(q[b - 1].end, q[b].start)); b++) { run.push(q[b]); if (meets(add(run), total)) return run.filter((x) => lines.includes(x.value)).length < Math.max(2, 0.6 * run.length); }
  }
  return false;
}

/** One line whose absence, or whose sign, would make the total right: is there a reason for it in the names? */
export function lineExplained(t, r, c, y, others, flipped) {
  const name = t.name(y), label = t.label(r, c);
  if (flipped) return DEDUCTED.test(t.label(y, c)) ? 'a line that is meant to be taken off' : null;
  if (CHOICE[0].test(label) && CHOICE[1].test(name)) return 'the total names a narrower group';
  if (/\b(?:pro\s?forma|to\s+be\s+issued|new\s+money|post-?(?:closing|money)|proposed|hypothetical|if\s+exercised|as[-\s]converted)\b/i.test(name)) return 'the line belongs to a later state of things';
  // "Scope 2 (location-based)" and "Scope 2 (market-based)" are two measures of one thing. A total uses one of them.
  const base = (k) => { const [, a, b] = /^(.{3,}?)\s*[([\u2013\u2014:-]\s*(.+?)\W*$/.exec(t.name(k)) ?? []; return b && a.toLowerCase(); }, mine = base(y);
  return mine && others.some((k) => k !== y && base(k) === mine) ? 'two measures of one thing' : null;
}

/** A row that breaks the rule of its table. `bad` and `good` are lists of rows with { r, x: what the rule gives }. */
export function rowExplained(t, k, parts, { r, x }, good, bad, op) {
  const total = t.grid[r][k], gap = x.value - total.value, half = (x.hi - x.lo) / 2;
  if (Math.abs(gap) - half - (total.hi - total.lo) / 2 < half / 4) return 'only the rounding differs';
  if (bad.filter((b) => b.r !== r && Math.abs(b.x.value - t.grid[b.r][k].value - gap) <= 1e-6 * Math.abs(gap)).length) return 'other rows differ by the same amount, so they follow another rule';
  // An entry in a column that is empty wherever the rule holds means the rule was never tested on such a row.
  const filled = (y, c) => !!t.grid[y][c]?.value;
  if (range(0, t.width).some((c) => c !== k && t.grid[r][c]?.kind === total.kind && filled(r, c) && t.rows.length > 4 && good.every((g) => !filled(g.r, c)))) return 'it has an entry the other rows do not have';
  // One more column makes this row fit, and the rows that fit already still do: "scheduled hours - maintenance - downtime".
  const with_ = (y, v, c, s) => { const g = t.grid[y][c]; return g ? { lo: v.lo + (s > 0 ? g.lo : -g.hi), hi: v.hi + (s > 0 ? g.hi : -g.lo), value: v.value + s * g.value } : v; };
  if (op !== '*' && range(0, t.width).some((c) => c !== k && !parts.includes(c) && t.grid[r][c]?.value && t.grid[r][c].kind === total.kind && [1, -1].some((s) => meets(with_(r, x, c, s), total) && good.every((g) => meets(with_(g.r, g.x, c, s), t.grid[g.r][k]))))) return 'another column explains it';
  // 24.97% written as 24.9%: the last digit was cut off instead of rounded.
  if (op === '*' && parts.some((c) => t.grid[r][c]?.kind === 'percent') && Math.abs(gap) <= 2.2 * half) return 'a percentage was cut off instead of rounded';
  // A row right next to it shows the difference, such as a transfer between two classes of assets.
  if (range(Math.max(0, r - 3), Math.min(t.rows.length, r + 4)).some((y) => y !== r && t.grid[y].filter(Boolean).length <= 2 && t.grid[y].some((q) => q && Math.abs(Math.abs(q.value) - Math.abs(gap)) <= 1e-6 * Math.abs(gap)))) return 'the difference is shown next to it';
  // Another span of columns gives the stated figure.
  return range(0, k - 1).some((a) => { const wide = add(range(a, k).map((c) => t.grid[r][c]).filter((v) => v?.kind === total.kind)); return meets(wide, total) || meets({ lo: -wide.hi, hi: -wide.lo }, total); }) ? 'another span of columns explains it' : null;
}
