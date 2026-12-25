// Finds rows that break a rule the rest of their table obeys, such as quantity x price = amount.
// At least three rows must obey it, at most a quarter may break it, and the fit must not be luck.
import { show } from '../../quantity.js';
import { TOTAL, STATISTIC, NOTHING, range, letter, meets, add, rounded, said, slipped, proposal } from './read.js';
import { rowExplained } from './innocent.js';

// Round percentages by age and service often lie a step apart, so one percentage is only the difference of two others
// when its heading says so.
const DIFFERENCE =
  /\b(?:differ|varia|chang|net\b|spread|increas|decreas|reduc|gap|remain|margin|delta|excess|unvest|balance|less\b|after|left\b)/i;

// Any two columns can lie a third apart by custom, as a yearly fee does under a three-year total and a cap of twice the
// fee.
const RELATED =
  /\b(?:net|gross|balanc|open|clos|begin|end|chang|vari|diff|delta|\u0394|vs\b|versus|compar|cumul|remain|unvest|vest|less|after|before|total|credit|debit|deduct|reduc|paid|due|outstanding|avail|draw|used|retain|withh|adjust|surplus|deficit|margin|profit|cost|revenue|income|expens|increas|decreas|excess|gain|loss|basis|proceeds|spread|headroom|cushion|hours|discount|rebate|allowance|price|rent|tax|exempt|current|prior|non-?|un)/i;

const MANY = 16; // among more columns of figures, some product or difference of two always fits by luck
const ENOUGH = 100; // rows that show whether a rule is worth following any further

export function columnRules(t, done) {
  const { rows, grid, width } = t;
  const cols = range(0, width).filter((c) => grid.filter((g) => g[c]).length >= 4);
  if (cols.length < 3) return [];
  const broken = new Map();
  const kinds = range(0, width).map((c) => grid.find((g) => g[c])?.[c].kind);
  const kind = (c) => kinds[c];
  const special = rows.map((x, r) => x.cells.some((k) => STATISTIC.test(k.text.slice(0, 60))));
  const titles = range(0, rows.length).findIndex((r) => grid[r].some(Boolean));
  const heads = range(0, Math.max(1, Math.min(4, titles)));
  // A heading row with fewer cells than the table has columns stands under the wrong ones. Then all its words count for
  // every column.
  const title = (c) =>
    heads.map((r) => (rows[r].cells.length < width ? rows[r].text : grid[r][c] ? '' : t.textAt(r, c))).join(' ');
  const related = (...list) => {
    const s = list.map(title).join(' ');
    return !/[A-Za-z]{2}/.test(s) || RELATED.test(s);
  };
  // Factors close to one, under headings that are years or ages, fit each other by luck. A running total follows no
  // price.
  const factors = (...list) =>
    !/[A-Za-z]{2}/.test(list.map(title).join(' ')) &&
    list.every((c) =>
      grid.every(
        (g) => !g[c] || (g[c].kind === 'number' && Math.abs(g[c].value) <= 1.5 || /^\s*\d{1,3}\s*$/.test(g[c].raw))
      ));
  const learn = (k, parts, op, f, trivial = () => false) => {
    if (factors(k, ...parts) || (op === '*' && /\bcumulative|\brunning\b|\bto\s+date\b/i.test(title(k)))) return;
    let good = [];
    let bad = [];
    for (let r = 0; r < rows.length; r++) {
      if (bad.length > good.length && good.length + bad.length >= ENOUGH) return;
      const total = grid[r][k];
      const q = parts.map((c) => grid[r][c]);
      if (
        !total ||
        !total.value ||
        (special[r] && (op !== '+' || !TOTAL.test(t.name(r)))) ||
        q.some((x, i) => !x && !(op === '+' && NOTHING.test(t.textAt(r, parts[i]))))
      )
        continue;
      const have = parts.filter((_, i) => q[i]?.value);
      // a part too small to matter proves nothing
      if (
        have.length < 2 ||
        trivial(...q) ||
        (op !== '*' && q.some((v) => v?.value && Math.abs(v.value) <= total.hi - total.lo))
      )
        continue;
      const x = f(q.map((v) => v ?? { lo: 0, hi: 0, value: 0 }));
      (meets(x, total) || (op === '*' && rounded(total, x, q)) ? good : bad).push({
        r,
        x,
        have,
        coarse: x.hi - x.lo > 0.06 * Math.abs(x.value),
        exact: Math.abs(x.value - total.value) <= (total.hi - total.lo) / 2 + 1e-9 * Math.abs(total.value)
      });
    }
    // Small whole numbers may be rounded. They count only where the other rows fit to the last digit.
    if (good.filter((g) => g.exact).length < Math.max(3, 0.75 * good.length)) {
      good = good.filter((g) => !g.coarse);
      bad = bad.filter((g) => !g.coarse);
    }
    if (
      good.length < 3 ||
      !bad.length ||
      bad.length > Math.max(1, good.length / 4) ||
      new Set(good.map((g) => grid[g.r][k].value)).size < 3
    )
      return;
    // Among many columns of small numbers some will fit a rule by luck. Work out how likely that is, and leave such
    // rules alone. In "scheduled hours - incidents = uptime" the incidents hardly matter, so the column that moves
    // least decides how much each row proves.
    const reach = (c) => {
      const all = (parts.length > 2 || op === '*' ? grid : good.map((g) => grid[g.r]))
        .map((g) => g[c]?.value)
        .filter((v) => v !== undefined);
      return Math.max(...all) - Math.min(...all);
    };
    const spread = Math.min(...(parts.length > 2 || op === '*' ? [k] : [k, ...parts]).map(reach));
    const tried = cols.length ** 3;
    const luck = good.reduce((s, g) => {
      const total = grid[g.r][k];
      return s + Math.log10(Math.min(1, ((g.coarse ? 0 : g.x.hi - g.x.lo) + total.hi - total.lo) / spread));
    }, Math.log10(tried));
    if (luck > -3) return;
    for (const { r, x, have } of bad) {
      // the first period of a schedule often opens with its own entries
      if (op !== '*' && !grid.slice(0, r).some((g) => g[k])) continue;
      if ((grid[r][k].kind === 'percent') !== (kind(k) === 'percent')) continue; // a rate among amounts follows no sum
      const total = grid[r][k];
      const old = broken.get(r);
      const gap = x.value - total.value;
      const share = Math.abs(gap / total.value);
      if (
        [k, ...have].some((c) => done.has(`${r},${c}`)) ||
        share > 0.9 ||
        share < 0.001 ||
        (old && (old.good > good.length || (old.good === good.length && Math.abs(old.gap) <= Math.abs(gap))))
      )
        continue;
      if (rowExplained(t, k, parts, { r, x }, good, bad, op)) continue;
      broken.set(r, { r, k, op, x, have, gap, good: good.length });
    }
  };
  const corners = (a, b, f) => {
    const p = [f(a.lo, b.lo), f(a.lo, b.hi), f(a.hi, b.lo), f(a.hi, b.hi)];
    return { lo: Math.min(...p), hi: Math.max(...p), value: f(a.value, b.value) };
  };
  // Running sums across, one table for each kind of figure. A stretch of columns that adds up to the next one in fewer
  // than three rows is dismissed at a glance.
  const running = new Map();
  for (const x of new Set(cols.map(kind))) {
    const mine = range(0, width).map((c) => cols.includes(c) && kind(c) === x);
    running.set(
      x,
      grid.map((g) => {
        let sum = { lo: 0, hi: 0 };
        return g.map((q, c) => {
          const before = sum;
          if (q && mine[c]) sum = { lo: sum.lo + q.lo, hi: sum.hi + q.hi };
          return before;
        });
      })
    );
  }
  const hopeful = (from, k) => {
    const fits = (s, r) => grid[r][k] && meets({ lo: s[k].lo - s[from].lo, hi: s[k].hi - s[from].hi }, grid[r][k]);
    return running.get(kind(k)).filter(fits).length > 2;
  };
  for (const k of cols) {
    for (let from = 0; from < k - 1; from++) {
      if (!hopeful(from, k)) continue;
      const parts = range(from, k).filter((c) => cols.includes(c) && kind(c) === kind(k));
      if (parts.length > 1) learn(k, parts, '+', add);
    }
    if (cols.length > MANY) continue;
    for (const i of cols)
      for (const j of cols) {
        if (i === k || j === k || i === j) continue;
        if (
          kind(i) === kind(k) &&
          kind(j) === kind(k) &&
          (kind(k) !== 'percent' || DIFFERENCE.test(`${t.textAt(0, k)} ${t.textAt(1, k)}`)) &&
          related(i, j, k)
        )
          learn(k, [i, j], '-', ([a, b]) => corners(a, b, (x, y) => x - y));
        if (
          i < j &&
          !(kind(i) === kind(j) && kind(i) !== 'number') &&
          (kind(k) !== 'percent' || kind(i) === 'percent' || kind(j) === 'percent')
        )
          learn(k, [i, j], '*', ([a, b]) => corners(a, b, (x, y) => x * y), (a, b) => a.value === 1 || b.value === 1);
      }
  }
  return [...broken.values()].map((b) => {
    const { r, k, op, x, have, gap, good } = natural(b);
    const stated = grid[r][k];
    return {
      r,
      c: k,
      gap,
      ...proposal(t, [r, k], have.map((c) => [r, c]), have.map((_, i) => letter(i + 1)).join(op), {
        title:
          `"${t.name(r)}" breaks the rule the rest of its table follows: ` +
          `it says ${said(stated)}, its own figures give ${show(x, stated.kind, stated.raw)}`,
        premise: `The rule holds in ${good} other rows of the same table.`,
        ask: 'Which of these figures is wrong?',
        loose: !slipped(stated, x),
        // first and last rows often carry opening or closing entries
        weight: op !== '*' && (grid.findIndex((g) => g[k]) >= r - 1 || grid.findLastIndex((g) => g[k]) === r) ? 50 : 80
      })
    };
  });

  /**
   * "Opening = closing - change" says the same as "opening + change = closing". People expect the result on the right.
   */
  function natural({ r, k, op, x, have, gap, good }) {
    const v = (c) => grid[r][c].value;
    const [i, j] = have;
    if (op === '-' && have.length === 2 && i > k && i > j)
      return { r, k: i, op: '+', have: [k, j], x: v(k) + v(j), gap: v(k) + v(j) - v(i), good };
    if (op === '-' && have.length === 2 && j > k && j > i)
      return { r, k: j, op: '-', have: [i, k], x: v(i) - v(k), gap: v(i) - v(k) - v(j), good };
    return { r, k, op, x: x.value, have, gap, good };
  }
}
