// "The Per-Share Price is $22.175", and a table of shares and proceeds below it. Two rows follow this price to the
// dollar and a third one does not. The price stands outside the table, so src/checks/table/rules.js cannot know it.
import { quantities, show } from '../../quantity.js';
import { excerpt } from '../../excerpt.js';
import { range, said, slipped, proposal } from './read.js';

const THING = '(?:shares?|units?|ads|warrants?|options?|hours?|square\\s+f(?:oo|ee)t|acres?|tons?|barrels?|bushels?|mwh|kwh|members?|employees?|seats?|licen[cs]es?)';
const EACH = [
  new RegExp(`^\\s*(?:[a-z]+\\s+){0,2}?(?:/|per|an?|each|for\\s+each)\\s*(?:[\\w-]+\\s+){0,2}?${THING}\\b`, 'i'),
  new RegExp(`\\b(?:per[\\s-]${THING}|${THING.replace('?:', '?:unit|')})\\s+(?:[\\w-]+\\s+){0,2}?(?:price|consideration|value|rate|cost)s?\\b[^.;$]{0,40}$`, 'i')
];
const COUNT = new RegExp(`\\b${THING}\\b|\\bquantity\\b|\\bqty\\b|\\bnumber\\s+of\\b`, 'i');
const NEAR = 2; // passages above and below the table that may name the price

/** The prices for one piece that the passages around a table and its headings name, as { q, block }. */
function prices(file, rows) {
  const [first, last] = [file.blocks.indexOf(rows[0]), file.blocks.indexOf(rows.at(-1))];
  const around = [
    ...file.blocks.slice(Math.max(0, first - NEAR), first),
    ...file.blocks.slice(last + 1, last + 1 + NEAR)
  ].filter((b) => !b.cells);
  const out = [];
  for (const block of [...around, rows[0]])
    for (const q of quantities(block.text)) {
      if (q.kind !== 'money' || q.rough || q.value <= 0) continue;
      const before = block.text.slice(Math.max(0, q.start - 90), q.start);
      const after = block.text.slice(q.end, q.end + 50);
      const each = EACH[0].test(after) || EACH[1].test(before);
      if (each && !out.some((p) => p.q.value === q.value)) out.push({ q, block });
    }
  return out;
}

export function steady(file, t, done, found) {
  const { rows, grid, width } = t;
  const heads = range(0, width).map((c) => t.textAt(0, c));
  const counts = range(1, width).filter((c) => COUNT.test(heads[c]) && !/%|percent|price|value|proceeds/i.test(heads[c]));
  if (!counts.length || rows.length < 4) return [];
  const all = prices(file, rows);
  // two prices around one table: each may belong to some of the rows
  if (all.length !== 1) return [];
  const [{ q: price, block }] = all;
  const out = [];
  for (const n of counts)
    for (const k of range(n + 1, width)) {
      const good = [];
      const bad = [];
      for (const r of range(1, rows.length)) {
        const [x, y] = [grid[r][n], grid[r][k]];
        if (!x?.value || !y?.value || x.kind !== 'number' || y.kind !== 'money' || /\btotals?\b/i.test(t.name(r))) continue;
        const exact = x.value * price.value;
        (Math.abs(exact - y.value) <= Math.max(1, (y.hi - y.lo) / 2) ? good : bad).push({ r, exact });
      }
      // rows that differ widely are sold at another price
      if (good.length < 2 || !bad.length || bad.length > good.length / 2 + 0.5) continue;
      for (const { r, exact } of bad) {
        const stated = grid[r][k];
        const gap = exact - stated.value;
        const share = Math.abs(gap / stated.value);
        if (done.has(`${r},${k}`) || found.some((d) => d.r === r) || share < 0.0005 || (share > 0.1 && !slipped(stated, exact)))
          continue;
        done.add(`${r},${k}`);
        const d = proposal(t, [r, k], [[r, n]], 'b*c', {
          title: `${said(grid[r][n])} × ${price.raw.trim()} is ${show(exact, stated.kind, stated.raw)}, not ${said(stated)}`,
          premise: `Every line has the same price, as ${good.length} other lines do.`,
          ask: 'Which of these figures is wrong?',
          weight: 86
        });
        const e = excerpt(file, block, price.start, price.end, 90);
        d.exhibits.push(e);
        const nth = quantities(e.quote).filter((q) => q.raw.trim() === price.raw.trim())
          .findIndex((q) => q.start === e.mark[0][0]);
        d.proof.figures.c = { exhibit: d.exhibits.length - 1, raw: price.raw.trim(), ...(nth > 0 && { nth }) };
        out.push({ r, c: k, gap, ...d });
      }
    }
  return out;
}
