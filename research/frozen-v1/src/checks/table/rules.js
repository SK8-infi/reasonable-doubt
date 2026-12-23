// Finds rows that break a rule the rest of their table obeys, such as quantity x price = amount.
// At least three rows must obey it, at most a quarter may break it, and the fit must not be luck.
import { show } from '../../quantity.js';
import { TOTAL, STATISTIC, NOTHING, range, letter, meets, add, rounded, proposal } from './read.js';
import { rowExplained } from './innocent.js';

// Round percentages by age and service often lie a step apart, so one percentage is only the difference of two others when its heading says so.
const DIFFERENCE = /\b(?:differ|varia|chang|net\b|spread|increas|decreas|reduc|gap|remain|margin|delta|excess|unvest|balance|less\b|after|left\b)/i;

export function columnRules(t, done) {
  const { rows, grid, width } = t, cols = range(0, width).filter((c) => grid.filter((g) => g[c]).length >= 4);
  if (cols.length < 3 || cols.length > 16) return [];
  const broken = new Map(), kind = (c) => grid.map((g) => g[c]?.kind).find(Boolean), special = rows.map((x, r) => x.cells.some((k, c) => !grid[r][c] && STATISTIC.test(k.text.slice(0, 60))));
  const learn = (k, parts, op, f, trivial = () => false) => {
    let good = [], bad = [];
    for (let r = 0; r < rows.length; r++) {
      const total = grid[r][k], q = parts.map((c) => grid[r][c]);
      if (!total || !total.value || (special[r] && (op !== '+' || !TOTAL.test(t.name(r)))) || q.some((x, i) => !x && !(op === '+' && NOTHING.test(t.textAt(r, parts[i]))))) continue;
      const have = parts.filter((_, i) => q[i]?.value);
      if (have.length < 2 || trivial(...q) || (op !== '*' && q.some((v) => v?.value && Math.abs(v.value) <= total.hi - total.lo))) continue; // a part too small to matter proves nothing
      const x = f(q.map((v) => v ?? { lo: 0, hi: 0, value: 0 }));
      (meets(x, total) || (op === '*' && rounded(total, x, q)) ? good : bad).push({ r, x, have, coarse: x.hi - x.lo > 0.06 * Math.abs(x.value), exact: Math.abs(x.value - total.value) <= (total.hi - total.lo) / 2 + 1e-9 * Math.abs(total.value) });
    }
    // Small whole numbers may be rounded. They count only where the other rows fit to the last digit.
    if (good.filter((g) => g.exact).length < Math.max(3, 0.75 * good.length)) { good = good.filter((g) => !g.coarse); bad = bad.filter((g) => !g.coarse); }
    if (good.length < 3 || !bad.length || bad.length > Math.max(1, good.length / 4) || new Set(good.map((g) => grid[g.r][k].value)).size < 3) return;
    // Among many columns of small numbers some will fit a rule by luck. Work out how likely that is, and leave such rules alone.
    const all = grid.map((g) => g[k]?.value).filter((v) => v !== undefined), spread = Math.max(...all) - Math.min(...all), tried = cols.length ** 3;
    const luck = good.reduce((s, g) => { const total = grid[g.r][k]; return s + Math.log10(Math.min(1, ((g.coarse ? 0 : g.x.hi - g.x.lo) + total.hi - total.lo) / spread)); }, Math.log10(tried));
    if (luck > -3) return;
    for (const { r, x, have } of bad) {
      if (op !== '*' && !grid.slice(0, r).some((g) => g[k])) continue; // the first period of a schedule often opens with its own entries
      const total = grid[r][k], old = broken.get(r), gap = x.value - total.value, share = Math.abs(gap / total.value);
      if (done.has(`${r},${k}`) || share > 0.9 || share < 0.001 || (old && (old.good > good.length || (old.good === good.length && Math.abs(old.gap) <= Math.abs(gap)))) || rowExplained(t, k, parts, { r, x }, good, bad)) continue;
      broken.set(r, { r, k, op, x, have, gap, good: good.length });
    }
  };
  const corners = (a, b, f) => { const p = [f(a.lo, b.lo), f(a.lo, b.hi), f(a.hi, b.lo), f(a.hi, b.hi)]; return { lo: Math.min(...p), hi: Math.max(...p), value: f(a.value, b.value) }; };
  for (const k of cols) {
    for (let from = 0; from < k - 1; from++) { const parts = range(from, k).filter((c) => cols.includes(c) && kind(c) === kind(k)); if (parts.length > 1) learn(k, parts, '+', add); }
    for (const i of cols) for (const j of cols) {
      if (i === k || j === k || i === j) continue;
      if (kind(i) === kind(k) && kind(j) === kind(k) && (kind(k) !== 'percent' || DIFFERENCE.test(`${t.textAt(0, k)} ${t.textAt(1, k)}`))) learn(k, [i, j], '-', ([a, b]) => corners(a, b, (x, y) => x - y));
      if (i < j && !(kind(i) === kind(j) && kind(i) !== 'number') && (kind(k) !== 'percent' || kind(i) === 'percent' || kind(j) === 'percent')) learn(k, [i, j], '*', ([a, b]) => corners(a, b, (x, y) => x * y), (a, b) => a.value === 1 || b.value === 1);
    }
  }
  return [...broken.values()].map(({ r, k, op, x, have, gap, good }) => ({ r, c: k, gap, ...proposal(t, [r, k], have.map((c) => [r, c]), have.map((_, i) => letter(i + 1)).join(op), {
    title: `"${t.name(r)}" breaks the rule the rest of its table follows: it says ${grid[r][k].raw.trim()}, its own figures give ${show(x.value, grid[r][k].kind)}`,
    premise: `The rule holds in ${good} other rows of the same table.`, ask: 'Which of these figures is wrong?',
    weight: op !== '*' && (grid.findIndex((g) => g[k]) >= r - 1 || grid.findLastIndex((g) => g[k]) === r) ? 50 : 80, // first and last rows often carry opening or closing entries
  }) }));
}
