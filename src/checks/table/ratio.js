// "Total Net Debt $251,200,000 | Consolidated EBITDA $68,300,000 | Leverage Ratio 3.72x": the ratio stands right below
// the two amounts it is made of.
import { range, meets, said, proposal } from './read.js';
import { show } from '../../quantity.js';

const NAME = /\b(?:ratio|coverage|leverage|multiple)\b/i;
const LIMIT = /\b(?:maximum|minimum|required|covenant|permitted|threshold|limit|level|test|headroom|cushion|target|prior|previous)\b|[<>\u2264\u2265]/i;
const NEAR = 0.12; // a ratio further away is made of other figures
const LEAST = 0.002; // and a last digit that is off by one says nothing
/** What a ratio of this name is made of: the amount above the line, and the one below it. */
const MADE_OF = [
  [/leverage|\bdebt\b/i, /\b(?:debt|indebtedness|borrowings?|loans?|liabilities)\b/i, /\b(?:ebitda|earnings|cash\s+flow|income|net\s+worth|equity|assets)\b/i],
  [/coverage/i, /\b(?:ebitda|earnings|cash\s+flow|income|noi|available)\b/i, /\b(?:interest|charges?|debt\s+service|payments?|expense)\b/i],
  [/current\s+ratio/i, /current\s+assets/i, /current\s+liabilities/i],
  [/revenue/i, /\b(?:enterprise\s+value|ev)\b/i, /revenue|sales/i],
  [/ebitda|multiple/i, /\b(?:enterprise\s+value|ev)\b/i, /ebitda/i]
];
// "$110,000,000 / $61,500,000" next to the ratio says what it is made of
const WORKED = /\d[^|]{0,12}\s?[/\u00f7]\s?[^|]{0,6}\d/;

export function ratios(t, done) {
  const out = [];
  for (const c of range(1, t.width))
    for (const r of range(2, t.rows.length)) {
      const q = t.grid[r][c];
      if (q?.kind !== 'multiple' || !NAME.test(t.label(r, c)) || LIMIT.test(t.rows[r].text.slice(0, 160))) continue;
      const above = range(0, r).filter((y) => t.grid[y][c]).slice(-2);
      if (above.length < 2 || above[0] < r - 4) continue;
      const [a, b] = above.map((y) => t.grid[y][c]);
      if (a.kind !== 'money' || b.kind !== 'money' || a.value <= 0 || b.value <= 0) continue;
      const names = above.map((y) => t.name(y));
      const named = /\bnumerator\b/i.test(names[0]) && /\bdenominator\b/i.test(names[1]);
      if (WORKED.test(t.rows[r].text)) continue;
      if (!named && !MADE_OF.some(([of, x, y]) => of.test(t.label(r, c)) && x.test(names[0]) && y.test(names[1]))) continue;
      const x = { value: a.value / b.value, lo: a.lo / b.hi, hi: a.hi / b.lo };
      t.tally.sums++;
      const gap = x.value - q.value;
      if (meets(x, q) || Math.abs(gap) > NEAR * q.value || Math.abs(gap) < LEAST * q.value || done.has(`${r},${c}`))
        continue;
      done.add(`${r},${c}`);
      out.push({
        r,
        c,
        gap,
        ...proposal(t, [r, c], above.map((y) => [y, c]), 'b/c', {
          title: `${said(a)} ÷ ${said(b)} is ${show(x.value, 'multiple', q.raw)}, not ${said(q)}`,
          premise: named
            ? 'The two amounts are named as the numerator and the denominator.'
            : `"${t.label(r, c)}" is the first amount above it divided by the second.`,
          ask: 'Which of the three figures is wrong?',
          weight: 84,
          loose: !named && Math.abs(gap) > 0.05 * q.value
        })
      });
    }
  return out;
}
