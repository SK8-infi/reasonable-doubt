// "EBITDA" is the operating income plus the depreciation in four years of a table, and in the fifth it is not. This is
// src/checks/table/rules.js turned on its side: a rule between lines that holds in the other columns.
import { show } from '../../quantity.js';
import { range, letter, meets, add, said, slipped, proposal } from './read.js';

const NEAR = 9; // lines between the parts of one rule
const LONGEST = 90; // lines of a table that is read this way
const FIT = 3; // columns that have to follow a rule
// Lines depend on each other in accounts, whose columns are years or months. In a list of countries or of people, two
// lines may add up to a third one by luck.
const PERIOD =
  /\b(?:[FC]Y\s?'?\d{2,4}\w?|Q[1-4]|H[12]|(?:19|20)\d\d\w?|(?:year|yr|month|week|quarter|period)\s*\d+|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*'?\d{2,4})\b/i;
const ALL = /^\W*(?:grand\s+)?totals?\W*$|\btotals?\W*$/i;
// a column that is not made like the others
const OWN = /\b(?:pro\s?-?forma|pf|adjust\w*|adj|ltm|ttm|at\s+closing|varian\w*|change|growth|delta|cagr|average|avg|note|plan|budget)\b|%/i;
const RESULT =
  /\b(?:income|profit|loss|ebitda?|ebit|ebitdar|noi|net|total|subtotal|balance|ending|closing|margin|cash|flow|equity|proceeds|surplus|deficit|available|outstanding|gross|earnings|excess)\b/i;
const minus = (q) => ({ value: -q.value, lo: -q.hi, hi: -q.lo });

export function across(t, done) {
  const { grid, rows, width } = t;
  if (rows.length > LONGEST || width < FIT + 2) return [];
  const usable = (q) => q && q.kind !== 'percent' && q.kind !== 'multiple';
  const first = Math.max(1, grid.findIndex((g) => g.some(usable)));
  const head = (c) => range(0, Math.min(first, 4)).map((r) => t.textAt(r, c)).join(' ').trim();
  const cols = range(1, width).filter(
    (c) =>
      !t.statistic[c] &&
      grid.filter((g) => usable(g[c])).length > 2 &&
      !OWN.test(head(c)) &&
      (PERIOD.test(head(c)) || ALL.test(head(c)))
  );
  const lines = range(1, rows.length).filter((r) => cols.filter((c) => usable(grid[r][c])).length > FIT);
  if (cols.length <= FIT || lines.length < 3) return [];
  const spread = (r) => {
    const v = cols.map((c) => grid[r][c]).filter(usable).map((q) => q.value);
    return Math.max(...v) - Math.min(...v);
  };
  const kinds = (r) => grid[r].find(usable).kind;
  const broken = new Map(); // by column and by the lines involved: the rule that most columns follow
  const tried = lines.length * NEAR * NEAR;
  for (const k of lines)
    for (const i of lines)
      for (const j of lines) {
        // every rule once, as "the largest line is the sum of the other two"
        if (i >= j || i === k || j === k || Math.max(i, j, k) - Math.min(i, j, k) > NEAR) continue;
        if (kinds(i) !== kinds(k) || kinds(j) !== kinds(k)) continue;
        const good = [];
        const bad = [];
        for (const c of cols) {
          const [x, a, b] = [grid[k][c], grid[i][c], grid[j][c]];
          if (!usable(x) || !usable(a) || !usable(b) || !x.value || !a.value || !b.value) continue;
          // "Less: tax (120)" and "Less: tax 120"
          const ways = [[a, b], [a, minus(b)], [minus(a), b]];
          const way = ways.findIndex((w) => meets(add(w), x));
          (way >= 0 ? good : bad).push({ c, way });
          if (bad.length > 1) break;
        }
        const way = good[0]?.way;
        if (bad.length !== 1 || good.length < FIT || good.some((g) => g.way !== way)) continue;
        const luck = good.reduce((s, { c }) => {
          const room = grid[k][c].hi - grid[k][c].lo + grid[i][c].hi - grid[i][c].lo + grid[j][c].hi - grid[j][c].lo;
          return s + Math.log10(Math.min(1, room / Math.max(spread(k), 1e-9)));
        }, Math.log10(tried));
        if (luck > -4) continue;
        const [{ c }] = bad;
        // a total over the years counts only if the three lines have figures in the same years
        const filled = (r) => cols.map((x) => (usable(grid[r][x]) && grid[r][x].value ? 1 : 0)).join('');
        if (!PERIOD.test(head(c)) && new Set([k, i, j].map(filled)).size > 1) continue;
        const [last, first, second] = [k, i, j].sort((p, q) => q - p);
        const old = broken.get(c) ?? [];
        old.push({ k, i, j, way, good: good.length, last, lines: [last, first, second] });
        broken.set(c, old);
      }
  const out = [];
  for (const [c, rules] of broken) {
    // several rules fail in one column when one figure is wrong: the line that most of them share
    const count = new Map();
    for (const r of rules) for (const y of r.lines) count.set(y, (count.get(y) ?? 0) + 1);
    const best = rules.sort((a, b) => b.good - a.good || a.last - b.last)[0];
    const { k, i, j, way, good } = best;
    const parts = way === 1 ? [[i, 1], [j, -1]] : way === 2 ? [[j, 1], [i, -1]] : [[i, 1], [j, 1]];
    // people expect the result below its parts: "gross profit = revenue - costs"
    let stated = k;
    let terms = parts;
    if (k < Math.max(i, j)) {
      stated = Math.max(i, j);
      const other = stated === i ? j : i;
      const [own] = parts.filter(([r]) => r === stated);
      const [rest] = parts.filter(([r]) => r === other);
      terms = own[1] > 0 ? [[k, 1], [other, -rest[1]]] : [[other, 1], [k, -1]];
    }
    if (!RESULT.test(t.name(stated))) continue;
    const sum = add(terms.map(([r, s]) => (s < 0 ? minus(grid[r][c]) : grid[r][c])));
    const total = grid[stated][c];
    const gap = sum.value - total.value;
    const share = Math.abs(gap / total.value);
    if ([stated, ...terms.map(([r]) => r)].some((r) => done.has(`${r},${c}`)) || share < 0.001 || share > 0.35) continue;
    // a line that has an entry only here, or that makes up for the difference
    const room = (sum.hi - sum.lo + total.hi - total.lo) / 2;
    if (
      range(1, rows.length).some(
        (r) =>
          usable(grid[r][c]) &&
          grid[r][c].value &&
          ![k, i, j].includes(r) &&
          Math.abs(Math.abs(grid[r][c].value) - Math.abs(gap)) <= room
      )
    )
      continue;
    done.add(`${stated},${c}`);
    const formula = terms.map(([, s], n) => `${s < 0 ? '-' : '+'}${letter(n + 1)}`).join('').replace(/^\+/, '');
    const when = head(c);
    out.push({
      r: stated,
      c,
      gap,
      ...proposal(t, [stated, c], terms.map(([r]) => [r, c]), formula, {
        title: `"${t.name(stated)}"${when && when.length < 30 ? ` in ${when}` : ''} breaks the rule of the other columns: it says ${said(total)}, the lines above give ${show(sum.value, total.kind, total.raw)}`,
        premise: `The rule holds in ${good} other columns of the same table.`,
        ask: 'Which of these figures is wrong?',
        weight: 82,
        loose: !slipped(total, sum.value) && share > 0.1
      })
    });
  }
  return out;
}
