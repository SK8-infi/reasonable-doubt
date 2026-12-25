// "Total Sources $543.0" and "Total Uses $585.0": two totals that are the same amount by what they are.
import { quantities } from '../quantity.js';
import { range, single, meets, said } from './table/read.js';

const PAIRS = [
  {
    a: /^\W*totals?\s+(?:sources?|cash\s+sources|sources\s+of\s+(?:funds|cash|capital))\W*$/i,
    b: /^\W*totals?\s+(?:uses?|cash\s+uses|uses\s+of\s+(?:funds|cash|capital))\W*$/i,
    premise: 'Sources and uses are two sides of the same money.'
  },
  {
    a: /^\W*totals?\s+assets\W*$/i,
    b: /^\W*totals?\s+liabilities\s*(?:and|&|\+|plus)\s*(?:(?:share|stock)holders['\u2019]?\s+|members['\u2019]?\s+|partners['\u2019]?\s+|owners?['\u2019]?s?\s+|net\s+)?(?:equity|deficit|capital|assets)(?:\s+\(deficit\))?\W*$/i,
    premise: 'Both sides of a balance sheet are equal.'
  }
];
// the paper knows about the difference
const KNOWN = /\b(?:shortfall|deficit|gap|surplus|excess|unfunded|out\s+of\s+balance|difference|variance|to\s+be\s+funded)\b/i;
const NEAR = 40; // rows between the two totals

/** Two totals that have to be equal and are not. */
export function* balanced(file, files, tally) {
  const rows = file.blocks.filter((b) => b.cells);
  const nameOf = (b) => (b.cells.find((x) => /\p{L}{2}/u.test(x.text))?.text ?? '').replace(/\([^)]*\)/g, ' ').trim();
  for (const { a, b, premise } of PAIRS) {
    const [as, bs] = [a, b].map((re) => rows.filter((x) => re.test(nameOf(x))));
    // several balance sheets in one file: each side belongs to the next one
    for (const x of as) {
      const at = file.blocks.indexOf(x);
      const y = bs.find((z) => file.blocks.indexOf(z) > at && file.blocks.indexOf(z) - at <= NEAR) ??
        bs.find((z) => at > file.blocks.indexOf(z) && at - file.blocks.indexOf(z) <= NEAR);
      if (!y || as.some((z) => z !== x && between(file, z, x, y))) continue;
      if (x.cells.length !== y.cells.length) continue;
      const amount = (r, i) => {
        const v = single(r.cells[i]);
        return v && ['money', 'number'].includes(v.kind) && v.value ? v : null;
      };
      const pairs = range(1, x.cells.length).map((i) => [amount(x, i), amount(y, i), i]).filter(([u, v]) => u && v);
      if (!pairs.length) continue;
      const near = file.blocks.slice(Math.min(at, file.blocks.indexOf(y)), Math.max(at, file.blocks.indexOf(y)) + 4);
      for (const [u, v, i] of pairs) {
        tally.sums++;
        if (meets(u, v)) continue;
        const share = Math.abs(u.value - v.value) / Math.max(Math.abs(u.value), Math.abs(v.value));
        if (share > 0.2 || share < 0.0005 || near.some((z) => KNOWN.test(z.text))) continue;
        const nth = (r, q) =>
          quantities(r.cells.slice(0, i).map((k) => k.text).join(' | '), { table: true })
            .filter((w) => w.raw.trim() === q.raw.trim()).length;
        const [m, n] = [nth(x, u), nth(y, v)];
        yield {
          rule: 'same-quantity',
          weight: 86,
          title: `"${nameOf(x)}" says ${said(u)}, but "${nameOf(y)}" says ${said(v)}`,
          exhibits: [x, y].map((z) => ({ file: file.name, at: z.at, quote: z.text, mark: [] })),
          proof: {
            figures: {
              a: { exhibit: 0, raw: u.raw.trim(), ...(m && { nth: m }) },
              b: { exhibit: 1, raw: v.raw.trim(), ...(n && { nth: n }) }
            }
          },
          premise,
          ask: 'What is missing on one side?'
        };
        break;
      }
    }
  }
}
const between = (file, z, x, y) => {
  const [i, j, k] = [z, x, y].map((b) => file.blocks.indexOf(b));
  return i > Math.min(j, k) && i < Math.max(j, k);
};
