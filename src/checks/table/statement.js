// What the names of the lines say about their figures: income less expenses is the net income, "Contingency (5% of Direct
// Costs)" is 5% of that line, and "Shares ($42,000,000 / $8.034)" is what the working in the name gives.
import { quantities, show } from '../../quantity.js';
import { range, meets, rounded, said, slipped, proposal, TOTAL } from './read.js';

const INCOME =
  /^\W*(?:(?:total|gross|net|effective|aggregate|operating)\s+){0,3}(?:revenues?|income|receipts|sales|inflows?)(?:\s+(?:collected|received|earned))?\W*$/i;
const EXPENSES =
  /^\W*(?:less:?\s+)?(?:total|aggregate)\s+(?:(?:operating|cash|project|property|other|annual|monthly)\s+){0,2}(?:expenses?|expenditures?|costs?|disbursements|outflows?|deductions)\W*$/i;
const NET =
  /^\W*(?:net\s+(?:operating\s+|cash\s+)?(?:income|profit|loss|earnings|flow|surplus)|noi|surplus|operating\s+(?:income|profit)|(?:excess|deficiency)\s+of\s+(?:revenues?|receipts)\s+over\s+(?:expenses?|expenditures?|disbursements))(?:\s*\/?\s*\((?:noi|loss|deficit|shortfall)\))?\W*$/i;
const GROSS = /^\W*(?:gross\s+(?:profit|margin|income)|net\s+(?:revenue|sales))\b/i;
const COST = /\b(?:costs?\s+of|cogs|depreciation|amortization|interest|tax(?:es)?|debt\s+service)\b/i;
const CHANGE = /\b(?:varian\w*|change|diff\w*|vs\.?|versus|delta)\b|%/i;
const FAR = 0.35;
/** The words of a name without its notes: "Direct Construction Costs (Hard Costs)" is "direct construction costs". */
const bare = (s) => s.toLowerCase().replace(/\([^()]*\)?/g, ' ').replace(/[^\p{L}\p{N}&/ ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const plain = (s) => s.replace(/\((?:noi|loss|deficit|shortfall)\)/gi, '').trim();

/** "Total revenue $12,984,000 | Total expenses $6,592,000 | Net operating income $6,384,000" */
export function results(t, done) {
  const out = [];
  const names = range(0, t.rows.length).map((r) => t.name(r));
  for (const c of range(1, t.width)) {
    if (t.statistic[c]) continue;
    const rows = range(0, t.rows.length).filter((r) => t.grid[r][c]);
    for (const [i, r] of rows.entries()) {
      if (i < 2 || !NET.test(plain(names[r])) || !EXPENSES.test(names[rows[i - 1]]) || done.has(`${r},${c}`)) continue;
      const by = rows[i - 1];
      // the last income above the expenses that is a total, or the only one
      const above = rows.slice(0, i - 1).filter((y) => INCOME.test(names[y]));
      const from = above.findLast((y) => /\b(?:total|gross|effective|net)\b/i.test(names[y])) ?? above.at(-1);
      if (from === undefined || CHANGE.test(t.textAt(0, c))) continue;
      // "Total Revenue | Cost of Goods | Gross Profit | Total Operating Expenses | Operating Income"
      const between = rows.slice(0, i - 1).filter((y) => y > from);
      const gross = between.findLast((y) => GROSS.test(names[y]));
      if (gross !== undefined ? between.at(-1) >= gross && between.some((y) => y > gross && COST.test(names[y])) : between.some((y) => COST.test(names[y])))
        continue;
      const first = gross ?? from;
      const [a, b, x] = [first, by, r].map((y) => t.grid[y][c]);
      if ([a, b].some((q) => q.kind !== x.kind) || !x.value || ['percent', 'multiple'].includes(x.kind)) continue;
      if (a.value <= 0) continue; // the changes of a year
      const cost = Math.abs(b.value);
      const half = (b.hi - b.lo) / 2;
      const right = { value: a.value - cost, lo: a.lo - cost - half, hi: a.hi - cost + half };
      t.tally.sums++;
      if (meets(right, x) || meets(right, { lo: -x.hi, hi: -x.lo }) || rounded(x, right, [a, b])) continue;
      const gap = right.value - x.value;
      const share = Math.abs(gap / x.value);
      if (share < 0.0005 || (share > FAR && !slipped(x, right.value))) continue;
      done.add(`${r},${c}`);
      const sign = b.value < 0 ? '+' : '-';
      out.push({
        r,
        c,
        gap,
        ...proposal(t, [r, c], [[first, c], [by, c]], `b${sign}c`, {
          title: `${said(a)} less ${said(b).replace(/^-/, '')} is ${show(right.value, x.kind, x.raw)}, not ${said(x)}`,
          premise: `"${t.name(r)}" is "${t.name(first)}" less "${t.name(by)}".`,
          ask: 'Which of the three figures is wrong, or is something else added or taken off?',
          weight: 84
        })
      });
    }
  }
  // when no column comes out, the lines mean something else
  const columns = range(1, t.width).filter((c) => rowsOf(t, c).length > 2).length;
  return out.length > 1 && out.length >= columns ? [] : out;
}
const rowsOf = (t, c) => range(0, t.rows.length).filter((r) => t.grid[r][c]);

const OF_LINE = /(?<p>\d{1,2}(?:\.\d{1,3})?\s?%)\s+of\s+(?:the\s+|total\s+)?(?<b>\p{L}[^()|%$]{3,60}?)\s*\)?\W*$/iu;
/** "Contractor Contingency (5% of Direct Construction Costs)", where the table has a line with that name. */
export function ofLines(t, done) {
  const out = [];
  const names = range(0, t.rows.length).map((r) => bare(t.name(r)));
  for (const r of range(1, t.rows.length)) {
    const { p, b } = OF_LINE.exec(t.name(r))?.groups ?? {};
    if (!p || /\b(?:up\s+to|max\w*|min\w*|approx\w*|about|estimated)\b|~/i.test(t.name(r))) continue;
    const lines = range(0, names.length).filter((y) => y !== r && [bare(b), `total ${bare(b)}`].includes(names[y]));
    if (lines.length !== 1) continue;
    const rate = quantities(p)[0];
    for (const c of range(1, t.width)) {
      const [x, base] = [t.grid[r][c], t.grid[lines[0]][c]];
      if (!x?.value || !base?.value || x.kind !== base.kind || x.kind === 'percent' || done.has(`${r},${c}`)) continue;
      const right = { value: base.value * rate.value, lo: base.lo * rate.value, hi: base.hi * rate.value };
      t.tally.sums++;
      if (meets(right, x) || rounded(x, right, [base]) || Math.abs(right.value - Math.abs(x.value)) < 1) continue;
      const gap = right.value - x.value;
      const share = Math.abs(gap / x.value);
      if (share < 0.001 || (share > FAR && !slipped(x, right.value))) continue;
      done.add(`${r},${c}`);
      const d = proposal(t, [r, c], [[lines[0], c]], 'c*b', {
        title: `${p.trim()} of ${said(base)} is ${show(right.value, x.kind, x.raw)}, not ${said(x)}`,
        premise: `The line says that it is ${p.replace(/\s/g, '')} of "${t.name(lines[0])}".`,
        ask: 'Which figure is wrong, the share or the amount?',
        weight: 84
      });
      d.proof.figures.c = { exhibit: 0, raw: p.trim() };
      d.proof.whole = ['c'];
      d.proof.rate = true;
      const at = d.exhibits[0].quote.indexOf(p.trim());
      d.exhibits[0].mark.push([at, at + p.trim().length]);
      out.push({ r, c, gap, ...d });
    }
  }
  return out;
}

const SIGN = { '\u00f7': '/', '/': '/', '\u00d7': '*', x: '*', '*': '*', '+': '+' };
/** "Aggregate Series B Shares ($42,000,000 / $8.034): 5,228,279": the name writes out how the figure comes about. */
export function inNames(t, done) {
  const out = [];
  for (const r of range(0, t.rows.length)) {
    const stated = range(1, t.width).filter((c) => t.grid[r][c]);
    if (stated.length !== 1 || TOTAL.test(t.name(r))) continue;
    const [c] = stated;
    const label = t.rows[r].cells.slice(0, c).map((x) => x.text).join(' | ');
    const x = t.grid[r][c];
    const all = quantities(label, { table: true });
    if (all.length !== 2 || label.includes('=') || done.has(`${r},${c}`)) continue;
    const [a, b] = all;
    const op = SIGN[/^\s*(\u00f7|\/|\u00d7|x|\*|\+)\s*$/i.exec(label.slice(a.end, b.start))?.[1].toLowerCase()];
    if (!op || /[\p{L}\d]/u.test(label.slice(b.end)) || a.kind === 'date' || b.kind === 'date' || !b.value) continue;
    // "$183,500 + 3%"
    const onTop = op === '+' && b.kind === 'percent' && a.kind !== 'percent';
    const f = onTop ? (u, v) => u * (1 + v) : { '/': (u, v) => u / v, '*': (u, v) => u * v, '+': (u, v) => u + v }[op];
    const ends = [f(a.lo, b.lo), f(a.lo, b.hi), f(a.hi, b.lo), f(a.hi, b.hi)];
    const right = { value: f(a.value, b.value), lo: Math.min(...ends), hi: Math.max(...ends) };
    t.tally.sums++;
    if (meets(right, x) || rounded(x, right, [a, b])) continue;
    const gap = right.value - x.value;
    const share = Math.abs(gap / x.value);
    // "2.70x" for 2.705 is cut off, and not wrong
    if (share < 0.00005 || share > FAR || Math.abs(gap) <= 1.5 * (x.hi - x.lo)) continue;
    done.add(`${r},${c}`);
    const { text, at } = t.rows[r];
    const mark = (q) => [text.indexOf(q.raw.trim()), text.indexOf(q.raw.trim()) + q.raw.trim().length];
    out.push({
      r,
      c,
      gap,
      rule: 'formula',
      exhibits: [{ file: t.file.name, at, quote: text, mark: [mark(x), mark(a), mark(b)] }],
      proof: {
        stated: 'a',
        formula: onTop ? 'b*(1+c)' : `b${op}c`,
        figures: Object.fromEntries(Object.entries({ a: x, b: a, c: b }).map(([n, q]) => [n, { exhibit: 0, raw: q.raw.trim() }]))
      },
      title: `${said(a)} ${op === '*' ? '\u00d7' : op === '/' ? '\u00f7' : op} ${said(b)} is ${show(right.value, x.kind, x.raw)}, not ${said(x)}`,
      premise: 'The figure is what the working in the name of its line gives.',
      ask: 'Which of the three figures is wrong?',
      weight: 86
    });
  }
  return out;
}

const signOf = (q) => /[$\u20ac\u00a3\u20b9\u00a5]/.exec(q.raw)?.[0];
const FEW = 4; // lines that have to agree on the whole
const EXACT = 0.03; // and how closely they have to name it
/** "400,000 shares | 3.9%": the other lines of the column show how much 100% is. */
export function percentages(t, done) {
  const best = new Map(); // by column of percentages
  for (const p of range(1, t.width))
    for (const v of range(1, t.width)) {
      const lines = range(0, t.rows.length).flatMap((r) => {
        const [x, y] = [t.grid[r][v], t.grid[r][p]];
        if (!r || y?.kind !== 'percent' || !['number', 'money'].includes(x?.kind) || !(x.value > 0) || !(y.lo > 0)) return [];
        if (y.value > 1.0001) return [];
        return [{ r, x, y, lo: x.lo / y.hi, hi: x.hi / y.lo }];
      });
      if (lines.length < FEW + 1 || new Set(lines.map((l) => l.x.kind)).size > 1) continue;
      let fit = [];
      for (const { x, y } of lines) {
        const whole = x.value / y.value;
        const same = lines.filter((l) => l.lo <= whole && whole <= l.hi);
        if (same.length > fit.length) fit = same;
      }
      const [lo, hi] = [Math.max(...fit.map((l) => l.lo)), Math.min(...fit.map((l) => l.hi))];
      const odd = lines.filter((l) => !fit.includes(l) && !(l.lo <= hi && lo <= l.hi));
      if (fit.length < FEW || !(hi >= lo) || (hi - lo) / lo > EXACT) continue;
      if (new Set(fit.map((l) => l.x.value)).size < FEW || odd.length > Math.max(1, fit.length / 5)) continue;
      // figures that all lie close together fit any whole, and so does one percentage for all
      const sizes = fit.map((l) => l.x.value);
      if (Math.max(...sizes) < 2 * Math.min(...sizes) || new Set(fit.map((l) => l.y.value)).size < FEW - 1) continue;
      if (fit.length < FEW + 2 && !lines.some((l) => l.y.value === 1 && l.x.value >= lo && l.x.value <= hi)) continue;
      const was = best.get(p);
      if (!was || fit.length > was.fit.length) best.set(p, { p, v, fit, odd, lo, hi });
    }
  return [...best.values()].flatMap(({ p, v, fit, odd, lo, hi }) =>
    odd.flatMap(({ r, x, y }) => {
      t.tally.sums++;
      const total = range(0, t.rows.length).find((k) => t.grid[k][v] && t.grid[k][v].value >= lo && t.grid[k][v].value <= hi);
      const ref = fit.reduce((a, b) => ((b.hi - b.lo) / b.lo < (a.hi - a.lo) / a.lo ? b : a));
      const right = (2 * x.value) / (lo + hi);
      const share = Math.abs(right / y.value - 1);
      // a total that is wrong is the business of the sums
      if (t.isTotal(r, v) || done.has(`${r},${v}`) || done.has(`${r},${p}`)) return [];
      if (share < 0.01 || (share > 0.5 && !slipped(y, right * 100))) return [];
      const spare = (y.hi - y.lo) / 2;
      // rounded another way, a total of its own, or a rough figure
      if (Math.abs(right - y.value) <= 3 * spare || y.value === 1 || ((x.rough || y.rough) && share < 0.2)) return [];
      // "31 (of 46 agreements) | 68%": the percentage is a share of another figure of its line
      const own = quantities(t.rows[r].text, { table: true }).filter((q) => q.kind !== 'percent' && Math.abs(q.value) > x.value);
      if (own.some((q) => Math.abs(x.value / Math.abs(q.value) - y.value) <= 1.5 * spare)) return [];
      // "5.9% (of assets)", "0.70% (cap reached)", and a sum in another currency
      if (/\bof\b/i.test(t.textAt(r, p)) || /\bcap(?:ped)?\b/i.test(t.rows[r].text)) return [];
      if (signOf(x) !== signOf(ref.x)) return [];
      // the line has a second share, of another whole
      if (t.grid[r].some((q, c) => c !== p && q?.kind === 'percent' && Math.abs(q.value - right) <= (q.hi - q.lo) / 2 + 1e-9)) return [];
      done.add(`${r},${p}`);
      const [parts, formula] = total === undefined ? [[[r, v], [ref.r, p], [ref.r, v]], 'b*c/d'] : [[[r, v], [total, v]], 'b/c'];
      return [
        {
          r,
          c: p,
          gap: right - y.value,
          ...proposal(t, [r, p], parts, formula, {
            title: `${said(x)} is ${show(right, 'percent', y.raw)} of the whole, not ${said(y)}`,
            premise: `The percentages of ${fit.length} other lines are shares of the same whole.`,
            ask: 'Which figure is wrong, the percentage or the amount?',
            weight: 80,
            loose: /\b(?:other|adjust\w*|rounding)\b/i.test(t.name(r))
          })
        }
      ];
    })
  );
}
