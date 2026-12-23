// Checks the arithmetic of every table: totals against their lines, and rows against the rule their table follows.
import { readTable, range } from './table/read.js';
import { totals } from './table/totals.js';
import { columnRules } from './table/rules.js';

export function* tableArithmetic(file, files, tally) {
  const tables = new Map();
  for (const b of file.blocks) if (b.cells) (tables.get(b.table) ?? tables.set(b.table, []).get(b.table)).push(b);
  let before = [];
  for (const rows of tables.values()) {
    if (rows.length < 2 || rows.length > 600) continue;
    const t = { ...readTable(file, rows), tally }, done = new Set(), sums = rows.length > 2 ? totals(t, done, before.flat()) : [], rules = rows.length > 2 ? columnRules(t, done) : [];
    for (const d of rules) {
      // The total of the column may already contain the right figure. Then it is a witness, not a second doubt.
      const same = sums.findIndex((s) => s.c === d.c && s.r > d.r && Math.abs(s.gap + d.gap) <= Math.max(0.02 * Math.abs(d.gap), rows.length / 2));
      if (same >= 0) { d.hint = `The total of the column fits the corrected figure, so the slip is probably in this row.`; sums.splice(same, 1); }
    }
    for (const { r, c, ...d } of [...sums, ...rules]) yield { ...d, gap: Math.abs(d.gap) };
    before = [...before.slice(-1), range(0, rows.length).flatMap((r) => range(0, t.width).filter((c) => t.grid[r][c] && t.isTotal(r, c)).map((c) => t.grid[r][c].value))];
  }
}
