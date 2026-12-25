// Checks the arithmetic of every table: totals against their lines, and rows against the rule their table follows.
import { show } from '../quantity.js';
import { readTable, range, said } from './table/read.js';
import { totals } from './table/totals.js';
import { columnRules } from './table/rules.js';
import { rates } from './table/rates.js';
import { priced } from './table/priced.js';
import { lineBelow, averages } from './table/below.js';
import { growth } from './table/growth.js';
import { bridges } from './table/bridge.js';
import { adjusted, shares } from './table/adjusted.js';
import { limits } from './table/limits.js';
import { results, ofLines, inNames, percentages } from './table/statement.js';
import { stacked } from './table/vertical.js';
import { across } from './table/across.js';
import { steady } from './table/steady.js';
import { ratios } from './table/ratio.js';
import { days } from './table/days.js';

const LONGEST = 20000; // rows of a table that is checked

export function* tableArithmetic(file, files, tally) {
  const tables = new Map();
  for (const b of file.blocks) if (b.cells) (tables.get(b.table) ?? tables.set(b.table, []).get(b.table)).push(b);
  let before = [];
  for (const own of tables.values()) {
    if (own.length < 2) continue;
    if (own.length > LONGEST) {
      tally.unchecked.push({ file: file.name, what: `a table of ${own.length.toLocaleString('en-US')} rows` });
      continue;
    }
    const below = lineBelow(file, own);
    const rows = below ? [...own, below] : own;
    const t = { ...readTable(file, rows), tally, lead: heading(file, own), tail: notes(file, own) };
    const done = new Set();
    const excused = new Map();
    // A difference with a harmless explanation is no doubt. The report still says that it was seen, and why it was let
    // go.
    t.excuse = (r, c, gives, why) =>
      excused.set(`${r},${c}`, {
        file: file.name,
        at: rows[r].at,
        what: `"${t.label(r, c)}" says ${said(t.grid[r][c])}, its lines give ${show(gives, t.grid[r][c].kind, t.grid[r][c].raw)}`,
        why
      });
    const sums = rows.length > 2 ? totals(t, done, before.flat()) : [];
    const rules = rows.length > 2 ? columnRules(t, done) : [];
    for (const d of rules) {
      // The total of the column may already contain the right figure. Then it is a witness, not a second doubt.
      const same = sums.findIndex(
        (s) => s.c === d.c && s.r > d.r && Math.abs(s.gap + d.gap) <= Math.max(0.02 * Math.abs(d.gap), s.slack)
      );
      if (same >= 0) {
        d.hint = 'The total of the column fits the corrected figure, so the slip is probably in this row.';
        sums.splice(same, 1);
      }
    }
    const more = [
      ...bridges(t, done),
      ...adjusted(t, done),
      ...shares(t, done),
      ...results(t, done),
      ...ofLines(t, done),
      ...inNames(t, done),
      ...percentages(t, done),
      ...stacked(t, done),
      ...across(t, done),
      ...priced(t, done, rules),
      ...steady(file, t, done, rules),
      ...ratios(t, done),
      ...days(t, done),
      ...limits(t, done),
      ...averages(file, own, t, done),
      ...growth(file, t, done),
      ...rates(t, done)
    ];
    for (const d of sums) for (const key of excused.keys()) if (key.startsWith(`${d.r},`)) excused.delete(key);
    tally.excused.push(...excused.values());
    for (const { r, c, slack, ...d } of [...sums, ...rules, ...more]) yield { ...d, gap: Math.abs(d.gap) };
    const closing = range(0, rows.length).flatMap((r) =>
      range(0, t.width).filter((c) => t.grid[r][c] && t.isTotal(r, c)).map((c) => t.grid[r][c].value));
    // The lines of a table without a total are often counted by the total of the next one.
    before = [
      ...before.slice(-1),
      closing.length
        ? closing
        : range(0, t.width)
            .map((c) => t.grid.map((g) => g[c]).filter(Boolean))
            .filter((q) => q.length)
            .map((q) => q.reduce((n, x) => n + x.value, 0))
    ];
  }
}

/** The lines right below a table, where its notes stand. */
function notes(file, rows) {
  const at = file.blocks.indexOf(rows.at(-1));
  const out = [];
  for (const b of file.blocks.slice(at + 1, at + 4)) {
    if (b.cells) break;
    out.push(b.text);
  }
  return out.join('\n').slice(0, 1500);
}

/** What stands above a table: the paragraph before it, or a first row that is only a title. */
function heading(file, rows) {
  const above = file.blocks[file.blocks.indexOf(rows[0]) - 1];
  return [above && !above.cells ? above.text : '', rows[0].cells.length < 3 ? rows[0].text : ''].join(' ').slice(-300);
}
